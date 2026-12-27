//! Two players by rules of thumb, without search and without learning. Neither knocks or ever says Kontra or Re.
//!
//! The plain player (`choose`) is the yardstick every network is measured by, so it does not change. The careful one (`choose_carefully`)
//! bids the same and plays without its four worst habits: leading the Zehn or Sau of trumps while higher trumps are out; keeping points back
//! or trumping when the trick is its own side's already; throwing Ober and Unter away to keep a König; and holding a Sau back when its suit
//! is led for the first time, or spending an Ober or Unter on a trick without points. It is the better opponent, and a second yardstick.

use crate::cards::*;
use crate::game::*;
use crate::rules::*;

pub fn choose(game: &Game, rng: &mut Rng) -> usize {
    decide(game, rng, false)
}

pub fn choose_carefully(game: &Game, rng: &mut Rng) -> usize {
    decide(game, rng, true)
}

fn decide(game: &Game, rng: &mut Rng, careful: bool) -> usize {
    match game.phase {
        Phase::Say => {
            let wish = wish(game, rng).map(|name| Contract::named(name).class());
            if wish.is_some() && game.next_class().is_some_and(|class| wish >= Some(class)) {
                PLAY
            } else {
                PASS
            }
        }
        Phase::Name => {
            let open = |name: &usize| game.legal() >> (NAME + name) & 1 == 1;
            NAME + wish(game, rng).filter(open).or_else(|| (0..NAMES).find(open)).expect("a game can always be named")
        }
        Phase::Play => card(game, careful),
        _ => PASS,
    }
}

/// Whether nobody at a table would call a Sau with this hand: with three trumps or fewer, or with four and no Ober.
pub fn is_too_thin(hand: u32) -> bool {
    let trumps = Contract { kind: Kind::Ruf(EICHEL), tout: false }.trumps();
    match (hand & trumps).count_ones() {
        0..=3 => true,
        4 => hand & OBERS == 0,
        _ => false,
    }
}

/// The game this hand is good for, if any.
fn wish(game: &Game, rng: &mut Rng) -> Option<usize> {
    let hand = game.hands[game.turn];
    let count = |set: u32| (hand & set).count_ones() as i32;
    let (obers, unters) = (count(OBERS), count(UNTERS));

    // A Solo: long in trumps, with high ones among them, and little to lose beside them.
    let solo = |suit: u8| {
        let trumps = Contract { kind: Kind::Solo(suit), tout: false }.trumps();
        let tens = (0..4).filter(|s| *s != suit && count(bit(s * 8 + 6)) == 1 && count(bit(s * 8 + SAU)) == 0).count() as i32;
        let plain = hand & suit_mask(suit) & !(OBERS | UNTERS) != 0;
        (plain && count(trumps) >= 6 && obers >= 1)
            .then(|| 4 * count(trumps) + 3 * obers + unters + 3 * count(SAUS & !trumps) + count(bit(OBER)) - 2 * tens)
    };
    if let Some((score, suit)) = (0..4).filter_map(|suit| Some((solo(suit)?, suit))).max() {
        if score >= 36 {
            return Some(9 + suit as usize);
        }
    }

    // A Wenz: Unter that draw the others, and Sauen with their tens behind them.
    let pairs = (0..4).filter(|suit| count(0xc0 << (8 * suit)) == 2).count() as i32;
    if unters >= 2 && 3 * unters + count(bit(UNTER)) + 2 * count(SAUS) + pairs >= 13 {
        return Some(3);
    }

    // A Ruf: enough trumps, with something high among them, and the suit called in which one is shortest.
    let trumps = Contract::named(0).trumps();
    if count(trumps) >= 5 && obers + unters >= 2 || count(trumps) == 4 && obers >= 2 && count(SAUS & !trumps) >= 1 {
        let plain = |suit: u8| count(suit_mask(suit) & !trumps);
        let callable = [EICHEL, GRAS, SCHELLEN].into_iter().enumerate();
        let callable: Vec<(usize, u8)> = callable.filter(|(_, suit)| plain(*suit) > 0 && count(bit(suit * 8 + SAU)) == 0).collect();
        let least = callable.iter().map(|(_, suit)| plain(*suit)).min()?;
        let shortest: Vec<usize> = callable.iter().filter(|(_, suit)| plain(*suit) == least).map(|(name, _)| *name).collect();
        return Some(shortest[rng.below(shortest.len())]);
    }
    None
}

fn card(game: &Game, careful: bool) -> usize {
    let seat = game.turn;
    let contract = game.contract.expect("a game is named before a card is played");
    let (hand, open, trumps) = (game.hands[seat], game.legal() as u32, contract.trumps());
    let unseen = !game.played & !hand;
    let ours = game.declares(seat);
    let shown = game.called().is_none_or(|sau| game.played & bit(sau) != 0);
    // Who is known to be on the same side: the declarer to its partner at once, everybody when the called Sau has fallen.
    let friend = |other: usize| {
        if shown {
            game.declares(other) == ours
        } else {
            ours && Some(other) == game.declarer
        }
    };
    let power = |card: &Card| contract.power(*card) as i32;
    let worth = |card: &Card| points(*card) as i32;
    let is_trump = |card: &Card| trumps & bit(*card) != 0;
    let court = |card: &Card| trumps & (OBERS | UNTERS) & bit(*card) != 0;
    // The card one misses least: few points, no trump, low.
    let cost = |card: &Card| worth(card) + if is_trump(card) { 5 } else { 0 } + if careful && court(card) { 4 } else { 0 };
    let least = |set: u32| cards(set).min_by_key(|card| (cost(card), power(card))).expect("a card is open") as usize;

    if game.on_table == 0 {
        if ours && unseen & trumps != 0 {
            // The declarers draw trumps from the top; the careful player not with a Zehn or Sau that others are still above.
            let top = cards(open & trumps).max_by_key(power);
            let beaten = |card: &Card| cards(unseen & trumps).any(|other| power(&other) > power(card));
            let lead = match top {
                Some(top) if careful && worth(&top) >= 10 && beaten(&top) => cards(open & trumps).filter(|card| worth(card) < 10).min_by_key(power),
                top => top,
            };
            if let Some(card) = lead {
                return card as usize;
            }
        }
        if let (false, false, Some(sau)) = (ours, game.sought, game.called()) {
            // The others look for the called Sau.
            let suit = open & contract.group(sau);
            if suit != 0 {
                return least(suit);
            }
        }
        let bound = game.called().filter(|_| !game.sought).map_or(0, bit);
        let saus = open & SAUS & !trumps & !bound;
        if let Some(sau) = cards(saus).min_by_key(|sau| (hand & contract.group(*sau)).count_ones()) {
            return sau as usize;
        }
        return least(if open & !trumps != 0 { open & !trumps } else { open });
    }

    let (holder, above) = game.best().expect("a card lies there");
    let trick = &game.tricks[game.trick];
    let last = game.on_table == 3;
    // The most points, and of equals the weakest card.
    let most = |set: u32| cards(set).max_by_key(|card| (4 * worth(card) - power(card), *card)).expect("a card is open");
    // Nobody can take the trick any more, or, as the careful player sees, nobody who still plays wants to.
    let mut still_to_play = (1..4 - game.on_table).map(|step| (seat + step) % 4);
    if friend(holder) && (last || unseen & above == 0 || careful && still_to_play.all(friend)) {
        return most(open) as usize;
    }
    let plain_sau = |card: Card| SAUS & !trumps & bit(card) != 0;
    if careful && friend(holder) && trick.cards[holder].is_some_and(plain_sau) {
        return least(open);
    }
    let winning = open & above;
    if winning != 0 {
        let there: i32 = trick.cards.iter().flatten().map(worth).sum();
        if last {
            let taking = most(winning);
            return if careful && there == 0 && court(&taking) { least(open) } else { taking as usize };
        }
        // On the first round of a suit its Sau mostly goes through.
        let led = |trick: &Trick| trick.cards[trick.leader].map(|card| contract.group(card));
        let first_round = game.tricks[..game.trick].iter().all(|other| led(other) != led(trick));
        if let (true, true, Some(sau)) = (careful, first_round, cards(winning).find(|card| plain_sau(*card))) {
            return sau as usize;
        }
        let top = cards(winning).max_by_key(power).expect("a card wins");
        let stands = cards(unseen & above).all(|other| power(&other) < power(&top));
        if stands && (there >= 4 || !is_trump(&top)) {
            return top as usize;
        }
        if there >= 10 {
            return cards(winning).min_by_key(|card| power(card) + worth(card)).expect("a card wins") as usize;
        }
    }
    least(open)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Cards as RULES.md writes them: E G H S, then A 10 K O U 9 8 7.
    fn set(text: &str) -> u32 {
        let rank = |name: &str| ["7", "8", "9", "U", "O", "K", "10", "A"].iter().position(|rank| *rank == name).expect("a rank") as u8;
        text.split_whitespace().map(|name| bit("EGHS".find(&name[..1]).expect("a suit") as u8 * 8 + rank(&name[1..]))).sum()
    }

    #[test]
    fn a_hand_is_too_thin_to_call_with_three_trumps_or_four_without_an_ober() {
        for (hand, thin) in [
            ("EA GA E10 G10 EK GK E9 G9", true),
            ("H9 H8 H7 E8 GK G8 S10 S7", true),
            ("EO GO HO E8 GK G8 S10 S7", true),
            ("EU GU HA H10 E8 GK S10 S7", true),
            ("SO GU H8 H7 E8 GK S10 S7", false),
            ("EU HA H10 H8 H7 GK S10 S7", false),
        ] {
            assert_eq!(is_too_thin(set(hand)), thin, "{hand}");
        }
    }
}

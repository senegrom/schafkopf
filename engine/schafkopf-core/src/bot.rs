//! The plain player: rules of thumb, no search and no learning. It is an opponent for the app and the yardstick every network is measured
//! by, so it does not change; a better one gets a name of its own. It never knocks and never says Kontra or Re.

use crate::cards::*;
use crate::game::*;
use crate::rules::*;

pub fn choose(game: &Game, rng: &mut Rng) -> usize {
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
        Phase::Play => card(game),
        _ => PASS,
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

fn card(game: &Game) -> usize {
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
    // The card one misses least: few points, no trump, low.
    let least =
        |set: u32| cards(set).min_by_key(|card| (worth(card) + if is_trump(card) { 5 } else { 0 }, power(card))).expect("a card is open") as usize;

    if game.on_table == 0 {
        if ours && unseen & trumps != 0 {
            // The declarers draw trumps from the top.
            if let Some(top) = cards(open & trumps).max_by_key(power) {
                return top as usize;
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
    let last = game.on_table == 3;
    // The most points, and of equals the weakest card.
    let most = |set: u32| cards(set).max_by_key(|card| (4 * worth(card) - power(card), *card)).expect("a card is open") as usize;
    if friend(holder) && (last || unseen & above == 0) {
        return most(open);
    }
    let winning = open & above;
    if winning != 0 {
        if last {
            return most(winning);
        }
        let there: i32 = game.tricks[game.trick].cards.iter().flatten().map(worth).sum();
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

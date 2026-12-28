//! What one seat knows, as input for a network: planes over the 32 cards on one line, the suits side by side. The seats are counted from
//! the one that looks: 0 itself, 1 the next to play, 2 opposite, 3 the last. A byte of 255 is a one.

use crate::cards::*;
use crate::game::*;
use crate::rules::*;

pub const CARDS: usize = 32;
/// New ones are added at the end alone: a network from before them reads those it learned from, and plays as it did.
pub const PLANES: usize = 238;
/// The other three hands, for the judge in training alone.
pub const ORACLE: usize = 3;
/// The points with which a side is out of Schneider, has won, and has won with Schneider (R46): the declarers, and the others.
const GOALS: [[u32; 3]; 2] = [[31, 61, 91], [30, 60, 90]];

struct Planes<'a> {
    out: &'a mut [u8],
    at: usize,
}

impl Planes<'_> {
    fn set(&mut self, set: u32) {
        for card in cards(set) {
            self.out[self.at * CARDS + card as usize] = 255;
        }
        self.at += 1;
    }

    fn all(&mut self, value: f32) {
        self.each(|_| value);
    }

    fn flag(&mut self, on: bool) {
        self.set(if on { u32::MAX } else { 0 });
    }

    fn each(&mut self, value: impl Fn(Card) -> f32) {
        for card in 0..CARDS {
            self.out[self.at * CARDS + card] = (value(card as Card).clamp(0.0, 1.0) * 255.0).round() as u8;
        }
        self.at += 1;
    }

    fn one_of(&mut self, n: usize, which: Option<usize>) {
        for i in 0..n {
            self.flag(which == Some(i));
        }
    }

    /// A class of the auction, from 1; none for 0.
    fn class(&mut self, class: u8) {
        self.one_of(CLASSES as usize, (class as usize).checked_sub(1));
    }
}

/// The cards that each of the other three may still hold, from the next to play on, by all that `seat` can conclude. Beside who has not followed
/// and who may hold the called Sau (`Game::may_hold`) it counts: whoever has as many cards left as he may hold has them all, and nobody else has
/// one of them; and whoever alone may hold as many cards as he has left has no others.
fn whereabouts(game: &Game, seat: usize) -> [u32; 3] {
    let others = [1, 2, 3].map(|step| (seat + step) % 4);
    let left = others.map(|other| game.hands[other].count_ones());
    let mut may = others.map(|other| game.may_hold(seat, other));
    // Asked to knock, a seat has four cards that it has not seen itself, and those that are out are not all with the others.
    if (may[0] | may[1] | may[2]).count_ones() != left.iter().sum() {
        return may;
    }
    loop {
        let before = may;
        for one in 0..3 {
            let (next, last) = ((one + 1) % 3, (one + 2) % 3);
            let alone = may[one] & !may[next] & !may[last];
            if alone.count_ones() == left[one] {
                may[one] = alone;
            }
            if may[one].count_ones() == left[one] {
                may[next] &= !may[one];
                may[last] &= !may[one];
            }
        }
        if may == before {
            return may;
        }
    }
}

/// Writes what `seat` knows into `out`: `PLANES * CARDS` bytes that are zero.
pub fn observe(game: &Game, seat: usize, out: &mut [u8]) {
    let mut planes = Planes { out, at: 0 };
    let seats: [usize; 4] = std::array::from_fn(|step| (seat + step) % 4);
    let from = |other: usize| (other + 4 - seat) % 4;
    let playing = matches!(game.phase, Phase::Kontra | Phase::Re | Phase::Tout | Phase::Play);

    planes.set(game.own_cards(seat));
    planes.set(if game.phase == Phase::Play && game.turn == seat { game.legal() as u32 } else { 0 });

    // Every card by who played it, then trick by trick, and the card that each trick was led with.
    let by = |other: usize| game.tricks.iter().filter_map(|trick| trick.cards[other]).map(bit).sum::<u32>();
    for other in seats {
        planes.set(by(other));
    }
    for trick in &game.tricks {
        for other in seats {
            planes.set(trick.cards[other].map_or(0, bit));
        }
    }
    for trick in &game.tricks {
        planes.set(trick.cards[trick.leader].map_or(0, bit));
    }

    // The trick on the table: its cards, who led it, who holds it, what would beat it and what it is worth.
    let trick = if playing { game.tricks[game.trick] } else { Trick::default() };
    let open = playing && game.on_table > 0;
    let best = if open { game.best() } else { None };
    for other in seats {
        planes.set(trick.cards[other].map_or(0, bit));
    }
    planes.one_of(4, open.then(|| from(trick.leader)));
    planes.all(game.on_table as f32 / 3.0);
    planes.one_of(4, best.map(|(holder, _)| from(holder)));
    planes.set(best.map_or(0, |(_, above)| above));
    planes.all(trick.cards.iter().flatten().map(|card| points(*card) as f32).sum::<f32>() / 40.0);

    // The game: its trumps, and the strength and the points of every card.
    planes.set(game.contract.map_or(0, Contract::trumps));
    planes.each(|card| game.contract.map_or(0.0, |contract| contract.power(card) as f32 / 47.0));
    planes.each(|card| points(card) as f32 / 11.0);
    planes.one_of(NAMES, game.name);
    planes.one_of(4, game.declarer.map(from));

    // What each of the others may still hold.
    for other in &seats[1..] {
        planes.set(game.may_hold(seat, *other));
    }

    // The called Sau, whether its suit has been led, and who holds it as far as this seat can know.
    planes.set(game.called().map_or(0, bit));
    planes.flag(game.sought);
    planes.one_of(4, game.known_partner(seat).map(from));

    // The auction: how far each seat went, who has passed, who holds the game against whom, and what "I play" would say now.
    for other in seats {
        planes.class(game.auction.said[other]);
    }
    for other in seats {
        planes.flag(game.auction.passed[other]);
    }
    planes.one_of(4, game.auction.holder.map(from));
    planes.one_of(4, game.auction.challenger.map(from));
    planes.class(if game.phase == Phase::Say { game.next_class().unwrap_or(0) } else { 0 });

    // What is asked for, and who has doubled the deal.
    for phase in [Phase::Knock, Phase::Say, Phase::Name, Phase::Kontra, Phase::Re, Phase::Tout] {
        planes.flag(game.phase == phase);
    }
    for other in seats {
        planes.flag(game.knocked[other]);
    }
    planes.one_of(4, game.kontra.map(from));
    planes.one_of(4, game.re.map(from));
    for on in [game.kontra_before_lead, game.re_before_lead, game.made_tout] {
        planes.flag(on);
    }
    planes.all((game.stake() as f32).log2() / 6.0);

    // Where this seat sits, which trick this is, and what each seat has taken.
    planes.one_of(4, Some(from(0)));
    planes.one_of(8, playing.then_some(game.trick));
    for other in seats {
        planes.all(game.taken[other] as f32 / 120.0);
    }
    for other in seats {
        planes.all(game.won[other] as f32 / 8.0);
    }

    // What the table has agreed on.
    let rules = game.rules;
    for on in [rules.farbwenz, rules.geier, rules.kontra, rules.kontra && rules.partner_re, rules.klopfen] {
        planes.flag(on);
    }
    planes.all(rules.ruf as f32 / rules.solo as f32);

    // Added up, as far as this seat knows who plays with whom: what its side has taken, what the other has, and what lies with seats that
    // may be on either.
    let partner = game.known_partner(seat);
    let plays = |other: usize| game.declarer == Some(other) || partner == Some(other);
    let is_open = |other: usize| other != seat && partner.is_none() && game.called().is_some() && game.may_be_partner(other);
    let side = |other: usize| if is_open(other) { 2 } else { usize::from(plays(other) != plays(seat)) };
    let of = |which: usize| (0..4).filter(move |other| side(*other) == which);
    let taken: [u32; 3] = std::array::from_fn(|which| of(which).map(|other| game.taken[other]).sum());
    for points in taken {
        planes.all(points as f32 / 120.0);
    }
    for which in 0..2 {
        planes.all(of(which).map(|other| game.won[other]).sum::<u8>() as f32 / 8.0);
    }

    // What either side still lacks to each of its goals, and with which card the trick on the table would bring it there, if it took it.
    // In a Tout and a Sie no points count.
    let counts = game.contract.is_some_and(|contract| !contract.tout && contract.kind != Kind::Sie);
    let goals = |which: usize| GOALS[usize::from(plays(seat) == (which == 1))].map(|goal| goal.saturating_sub(taken[which]));
    for lacking in (0..2).flat_map(goals) {
        planes.all(if counts { lacking as f32 / 120.0 } else { 0.0 });
    }
    let lying = trick.cards.iter().flatten().map(|card| points(*card) as u32).sum::<u32>();
    for lacking in (0..2).flat_map(goals) {
        planes.set((0..CARDS as Card).filter(|card| counts && lying + points(*card) as u32 >= lacking).map(bit).sum());
    }

    // What is still out: the points with the others and in this hand, the trumps, and for every card how many of its kind, the trumps or
    // the plain cards of its suit, the others hold, and how many of those are above it.
    let own = game.own_cards(seat);
    let out = !game.played & !own;
    for set in [out, own] {
        planes.all(cards(set).map(|card| points(card) as u32).sum::<u32>() as f32 / 120.0);
    }
    let trumps = game.contract.map_or(0, Contract::trumps);
    planes.all((out & trumps).count_ones() as f32 / 14.0);
    planes.all((own & trumps).count_ones() as f32 / 8.0);
    let kind = |card: Card| game.contract.map_or(0, |contract| contract.group(card)) & out;
    planes.each(|card| kind(card).count_ones() as f32 / 14.0);
    planes.each(|card| {
        cards(kind(card)).filter(|other| game.contract.is_some_and(|contract| contract.power(*other) > contract.power(card))).count() as f32 / 14.0
    });

    // Where every card is that is not in this hand: played, or with which of the others it may be, by all that can be concluded.
    planes.set(game.played);
    for set in whereabouts(game, seat) {
        planes.set(set);
    }

    // Who of the others is surely with this seat, and who surely against it: at once where one plays alone, and else once this seat knows who
    // holds the called Sau, or that somebody does not.
    for other in &seats[1..] {
        for which in 0..2 {
            planes.flag(game.contract.is_some() && side(*other) == which);
        }
    }
    debug_assert_eq!(planes.at, PLANES);
}

/// What the other three hold, into `ORACLE * CARDS` bytes that are zero.
pub fn oracle(game: &Game, seat: usize, out: &mut [u8]) {
    let mut planes = Planes { out, at: 0 };
    for step in 1..4 {
        planes.set(game.hands[(seat + step) % 4]);
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bot;

    fn seen(game: &Game, seat: usize) -> Vec<u8> {
        let mut out = vec![0; PLANES * CARDS];
        observe(game, seat, &mut out);
        out
    }

    /// The same deal as this seat knows it, with the cards it has not seen dealt anew, and every move made again; none if one of the moves
    /// could not have been made then.
    fn another_world(game: &Game, seat: usize, moves: &[usize], rng: &mut Rng) -> Option<Game> {
        let mut unseen: Vec<Card> = cards(!game.played & !game.own_cards(seat)).collect();
        for i in (1..unseen.len()).rev() {
            unseen.swap(i, rng.below(i + 1));
        }
        let by = |other: usize| game.tricks.iter().filter_map(|trick| trick.cards[other]).map(bit).sum::<u32>();
        let packets = std::array::from_fn(|other| {
            let known = by(other) | if other == seat { game.own_cards(seat) } else { 0 };
            let hand = (known.count_ones()..8).fold(known, |hand, _| hand | bit(unseen.pop().expect("enough cards")));
            // Asked to knock, a seat knows which four came first; nobody ever knows it of the others.
            let first = if other == seat { game.first[seat] } else { cards(hand).take(4).map(bit).sum() };
            [first, hand & !first]
        });
        let mut world = Game::with(game.rules, packets);
        for action in moves {
            if world.legal() >> action & 1 == 0 {
                return None;
            }
            world.apply(*action);
        }
        Some(world)
    }

    /// R38: wherever the hidden cards could lie otherwise, the planes and the open moves are the same.
    #[test]
    fn the_planes_tell_nothing_that_a_seat_cannot_know() {
        let rules = Rules { farbwenz: true, geier: true, kontra: true, klopfen: true, ..Rules::default() };
        let mut rng = Rng(3);
        let (mut worlds, mut other_partner) = (0, 0);
        for seed in 0..400 {
            let mut game = Game::new(if seed % 2 == 0 { rules } else { Rules::default() }, seed);
            let mut moves = vec![];
            while game.phase != Phase::Over {
                for seat in 0..4 {
                    let Some(world) = another_world(&game, seat, &moves, &mut rng) else { continue };
                    assert_eq!((world.phase, world.turn), (game.phase, game.turn));
                    assert_eq!(seen(&game, seat), seen(&world, seat), "seat {seat} after {moves:?}");
                    assert!(seat != game.turn || world.legal() == game.legal());
                    worlds += 1;
                    other_partner += usize::from(world.partner != game.partner);
                }
                // The plain player for the auction, and chance for the rest, so that Kontra, Re and running away come up.
                let open: Vec<usize> = (0..ACTIONS).filter(|action| game.legal() >> action & 1 == 1).collect();
                let plain = matches!(game.phase, Phase::Say | Phase::Name);
                let action = if plain { bot::choose(&game, &mut rng) } else { open[rng.below(open.len())] };
                game.apply(action);
                moves.push(action);
            }
        }
        assert!(worlds > 5_000 && other_partner > 500, "{worlds} worlds, in {other_partner} of them another partner");
    }

    /// A position worked out by hand, plane by plane: the third trick of a Ruf on the Gras-Sau that seat 0 plays with seat 1, seen by seat 2.
    #[test]
    fn every_plane_says_what_it_is_for() {
        let set = |text: &str| {
            let rank = |name: &str| ["7", "8", "9", "U", "O", "K", "10", "A"].iter().position(|rank| *rank == name).expect("a rank") as u8;
            text.split_whitespace().map(|name| bit("EGHS".find(&name[..1]).expect("a suit") as u8 * 8 + rank(&name[1..]))).sum::<u32>()
        };
        let hands = ["EO HO SO SU HA H10 G7 E7", "GA G10 E9 E8 S7 S8 S9 SK", "GO HU H9 H8 EA SA G9 G8", "EU EK E10 GU GK H7 HK S10"];
        let packets = hands.map(set).map(|hand| {
            let first: u32 = cards(hand).take(4).map(bit).sum();
            [first, hand & !first]
        });
        let mut game = Game::with(Rules::default(), packets);
        let card = |name: &str| set(name).trailing_zeros() as usize;
        // Seat 0 plays; seat 3 says Kontra before the lead, and seat 0 Re when the first card lies.
        for action in [PLAY, PASS, PASS, PASS, NAME + 1, PASS, PASS, PASS, KONTRA, PASS, PASS, PASS, PASS, card("E7"), KONTRA] {
            game.apply(action);
        }
        for name in "E9 EA E10 SA S10 SU SK H10 S7".split_whitespace() {
            game.apply(card(name));
        }
        assert_eq!((game.turn, game.trick, game.on_table), (2, 2, 2));
        let bytes = seen(&game, 2);
        let mut at = 0;
        let mut next = |planes: usize| {
            at += planes;
            bytes[(at - planes) * CARDS..at * CARDS].chunks(CARDS)
        };
        let whole = |plane: &[u8]| plane.iter().enumerate().filter(|(_, byte)| **byte == 255).map(|(card, _)| 1u32 << card).sum::<u32>();
        let mut sets = |planes: usize| next(planes).map(whole).collect::<Vec<_>>();
        // Seen from seat 2 the seats come in the order 2, 3, 0, 1. A plane that is all ones stands for yes.
        let which = |planes: Vec<u32>| planes.iter().enumerate().filter(|(_, plane)| **plane == u32::MAX).map(|(i, _)| i).collect::<Vec<_>>();
        assert_eq!(sets(1), [set("GO HU H9 H8 G9 G8")], "its own cards");
        assert_eq!(sets(1), [set("GO HU H9 H8")], "what it may play");
        assert_eq!(sets(4), [set("EA SA"), set("E10 S10"), set("E7 SU H10"), set("E9 SK S7")], "what each has played");
        let tricks = [["EA", "E10", "E7", "E9"], ["SA", "S10", "SU", "SK"], ["", "", "H10", "S7"]];
        assert_eq!(sets(12), tricks.concat().iter().map(|name| set(name)).collect::<Vec<_>>(), "trick by trick");
        assert_eq!(sets(20), [0; 20], "the five tricks to come");
        assert_eq!(sets(8), [set("E7"), set("SA"), set("H10"), 0, 0, 0, 0, 0], "what each trick was led with");
        assert_eq!(sets(4), [0, 0, set("H10"), set("S7")], "the trick on the table");
        assert_eq!(which(sets(4)), [2], "seat 0 led it");
        assert_eq!(next_value(&mut next), 170, "two of three cards lie there");
        let mut sets = |planes: usize| next(planes).map(whole).collect::<Vec<_>>();
        assert_eq!(which(sets(4)), [2], "and seat 0 holds it");
        assert_eq!(sets(1), [set("EO GO HO SO EU GU HU SU HA")], "what would beat the Zehn of trumps");
        assert_eq!(next_value(&mut next), 64, "ten of forty points");
        let mut sets = |planes: usize| next(planes).map(whole).collect::<Vec<_>>();
        assert_eq!(sets(1), [OBERS | UNTERS | suit_mask(HERZ)], "the trumps");
        let strengths: Vec<u8> = next(1).flatten().copied().collect();
        assert!(strengths[card("EO")] == 255 && strengths[card("SU")] > strengths[card("HA")] && strengths[card("H7")] > strengths[card("EA")]);
        let worth: Vec<u8> = next(1).flatten().copied().collect();
        assert_eq!([worth[card("EA")], worth[card("G10")], worth[card("HK")], worth[card("S9")]], [255, 232, 93, 0]);
        let mut sets = |planes: usize| next(planes).map(whole).collect::<Vec<_>>();
        assert_eq!(which(sets(NAMES)), [1], "the Gras-Sau is called");
        assert_eq!(which(sets(4)), [2], "by seat 0");
        // Seat 3 said Kontra, so the Sau is with seat 1, which has no trump; seat 0 has shown to have no Schellen left.
        let unseen = !set("EA SA E10 S10 E7 SU H10 E9 SK S7 GO HU H9 H8 G9 G8");
        let trumps = OBERS | UNTERS | suit_mask(HERZ);
        let schellen = suit_mask(SCHELLEN) & !trumps;
        assert_eq!(sets(3), [unseen & !set("GA"), unseen & !set("GA") & !schellen, unseen & !trumps], "what the others may hold");
        assert_eq!(sets(1), [set("GA")], "the called Sau");
        assert_eq!(which(sets(1)), [0usize; 0], "which nobody has looked for");
        assert_eq!(which(sets(4)), [3], "and which seat 1 must hold");
        let nine = CLASSES as usize;
        assert_eq!(which(sets(4 * nine)), [2 * nine], "seat 0 said the first class, and nobody else a word");
        assert_eq!(which(sets(4)), [0, 1, 3], "the others have passed");
        assert_eq!((which(sets(4)), which(sets(4))), (vec![2], vec![]), "seat 0 holds the game, and nobody is against it any more");
        assert_eq!(which(sets(nine)), [0usize; 0], "nothing is to be said");
        assert_eq!(which(sets(6)), [0usize; 0], "nor asked");
        assert_eq!(which(sets(4)), [0usize; 0], "nobody has knocked");
        assert_eq!((which(sets(4)), which(sets(4))), (vec![1], vec![2]), "Kontra by seat 3, Re by seat 0");
        assert_eq!(which(sets(3)), [0], "the Kontra before the lead, the Re after it");
        assert_eq!(next_value(&mut next), 85, "doubled twice, of six times");
        let mut sets = |planes: usize| next(planes).map(whole).collect::<Vec<_>>();
        assert_eq!(which(sets(4)), [2], "seat 0 spoke first, two seats after this one");
        assert_eq!(which(sets(8)), [2], "the third trick");
        assert_eq!(
            [next_value(&mut next), next_value(&mut next), next_value(&mut next), next_value(&mut next)],
            [45, 0, 57, 0],
            "21 points here, 27 for seat 0"
        );
        assert_eq!([next_value(&mut next), next_value(&mut next), next_value(&mut next), next_value(&mut next)], [32, 0, 32, 0], "and a trick each");
        let mut sets = |planes: usize| next(planes).map(whole).collect::<Vec<_>>();
        assert_eq!(which(sets(5)), [2, 3], "Kontra is played, and the partner may say Re");
        assert_eq!(next_value(&mut next), 102, "a Ruf is 20 and a Solo 50");
        let mut values = |planes: usize| {
            next(planes).map(|plane| plane.iter().all(|byte| *byte == plane[0]).then_some(plane[0]).expect("one value")).collect::<Vec<_>>()
        };
        assert_eq!(values(3), [45, 57, 0], "21 points for this side, 27 for the declarers, and nobody is unknown");
        assert_eq!(values(2), [32, 32], "a trick each");
        assert_eq!(values(6), [19, 83, 147, 9, 72, 136], "9, 39 and 69 lack to 30, 60 and 90, and the declarers 4, 34 and 64 to 31, 61 and 91");
        assert_eq!(values(6), [255, 0, 0, 255, 0, 0], "with the ten points that lie there either is out of Schneider, and no card makes more of it");
        assert_eq!(values(4), [121, 11, 146, 128], "57 points are out and 5 in hand, 8 trumps out and 4 in hand");
        let mut each =
            |names: &str| next(1).flat_map(|plane| names.split_whitespace().map(|name| plane[card(name)]).collect::<Vec<_>>()).collect::<Vec<_>>();
        assert_eq!(each("GO H7 G9 E7 S8"), [146, 146, 73, 36, 36], "8 trumps, 4 Gras, 2 Eichel and 2 Schellen are out");
        assert_eq!(
            each("EO GO HU H9 GA G9 E7 S9"),
            [0, 18, 91, 128, 0, 55, 36, 0],
            "above the Gras-Ober one, above the Herz-Unter five, above the Herz-Neun seven"
        );
        let mut sets = |planes: usize| next(planes).map(whole).collect::<Vec<_>>();
        assert_eq!(sets(1), [set("EA SA E10 S10 E7 SU H10 E9 SK S7")], "what has been played");
        assert_eq!(
            sets(3),
            [unseen & !set("GA"), unseen & !set("GA") & !schellen, unseen & !trumps],
            "where the others may be: here counting tells no more"
        );
        assert_eq!(which(sets(6)), [0, 3, 5], "seat 3 is with this one, the seats 0 and 1 are against it");
        assert_eq!(at, PLANES);
    }

    /// What is added up, against another way to come to it: the leader of a trick has taken the one before, and who plays with whom is asked
    /// of every deal of the hidden cards that still fits.
    #[test]
    fn the_sums_are_those_of_the_sides_that_a_seat_can_know() {
        let first = 205;
        let (mut rng, mut unknown, mut reached) = (Rng(11), 0, 0);
        for seed in 0..300 {
            let mut game = Game::new(Rules::default(), seed);
            while game.phase != Phase::Over {
                if game.phase == Phase::Play {
                    let leader = |trick: usize| if trick == game.trick && game.on_table == 0 { game.turn } else { game.tricks[trick].leader };
                    let worth = |trick: usize| game.tricks[trick].cards.iter().flatten().map(|card| points(*card) as u32).sum::<u32>();
                    let taken = |seat: usize| (0..game.trick).filter(|trick| leader(trick + 1) == seat).map(worth).sum::<u32>();
                    let lying = worth(game.trick);
                    for seat in 0..4 {
                        let bytes = seen(&game, seat);
                        let value = |plane: usize| bytes[(first + plane) * CARDS];
                        let byte = |points: u32| (points as f32 / 120.0 * 255.0).round() as u8;
                        // Everybody who holds the Sau in some deal that fits is a partner that may be.
                        let sure = match game.called() {
                            Some(sau) if game.known_partner(seat).is_none() => {
                                (0..4).filter(|other| *other != seat && game.may_hold(seat, *other) & bit(sau) != 0).collect()
                            }
                            _ => vec![],
                        };
                        let mine =
                            (0..4).filter(|other| !sure.contains(other) && game.declares(*other) == game.declares(seat)).map(taken).sum::<u32>();
                        let theirs =
                            (0..4).filter(|other| !sure.contains(other) && game.declares(*other) != game.declares(seat)).map(taken).sum::<u32>();
                        let open = sure.iter().map(|other| taken(*other)).sum::<u32>();
                        assert_eq!([value(0), value(1), value(2)], [mine, theirs, open].map(byte), "seat {seat} of deal {seed}");
                        unknown += usize::from(open > 0);
                        let contract = game.contract.expect("a game is played");
                        if contract.tout {
                            assert!(bytes[(first + 5) * CARDS..(first + 17) * CARDS].iter().all(|byte| *byte == 0), "no points count in a Tout");
                            continue;
                        }
                        let [won, lost] = if game.declares(seat) { [61, 60] } else { [60, 61] };
                        assert_eq!([value(6), value(9)], [byte(won.max(mine) - mine), byte(lost.max(theirs) - theirs)]);
                        for card in 0..CARDS {
                            let with = lying + points(card as Card) as u32;
                            let flags = [12, 15].map(|plane| bytes[(first + plane) * CARDS + card] == 255);
                            assert_eq!(flags, [mine + with >= won, theirs + with >= lost]);
                            reached += usize::from(flags[0] != (mine + lying >= won));
                        }
                    }
                }
                let action = if matches!(game.phase, Phase::Say | Phase::Name) { bot::choose(&game, &mut rng) } else { nth(game.legal(), &mut rng) };
                game.apply(action);
            }
        }
        assert!(unknown > 500 && reached > 100, "{unknown} times points lay with a seat of unknown side, {reached} times a card made the difference");
    }

    fn nth(open: u64, rng: &mut Rng) -> usize {
        let open: Vec<usize> = (0..ACTIONS).filter(|action| open >> action & 1 == 1).collect();
        open[rng.below(open.len())]
    }

    /// Every way to share out the cards that are out, `left` to each of the three who `may` hold them; what each of them holds in any.
    fn in_some_way(out: &[Card], may: [u32; 3], left: [u32; 3], held: [u32; 3], found: &mut [u32; 3]) {
        let Some((card, rest)) = out.split_first() else {
            for one in 0..3 {
                found[one] |= held[one];
            }
            return;
        };
        for one in 0..3 {
            if may[one] & bit(*card) != 0 && left[one] > 0 {
                let (mut less, mut more) = (left, held);
                less[one] -= 1;
                more[one] |= bit(*card);
                in_some_way(rest, may, less, more, found);
            }
        }
    }

    /// Where the others' cards may be, against every way in which they can lie; and who is with whom, against who holds the Sau in any of them.
    #[test]
    fn a_card_may_be_with_whoever_holds_it_in_some_way_that_fits_and_with_nobody_else() {
        let first = PLANES - 10;
        let (mut rng, mut sharper, mut sure, mut alone) = (Rng(23), 0, 0, 0);
        for seed in 0..400 {
            let mut game = Game::new(Rules::default(), 40_000 + seed);
            while game.phase != Phase::Over {
                for seat in 0..4 {
                    let bytes = seen(&game, seat);
                    let set =
                        |plane: usize| (0..CARDS).filter(|card| bytes[(first + plane) * CARDS + card] == 255).map(|card| 1u32 << card).sum::<u32>();
                    let others = [1, 2, 3].map(|step| (seat + step) % 4);
                    let may = [set(1), set(2), set(3)];
                    assert_eq!(set(0), game.played);
                    for one in 0..3 {
                        assert_eq!(game.hands[others[one]] & !may[one], 0, "what a seat holds it may hold");
                        assert_eq!(may[one] & !game.may_hold(seat, others[one]), 0, "counting only takes away");
                    }
                    if game.trick >= 4 {
                        let known = others.map(|other| game.may_hold(seat, other));
                        let (out, mut found): (Vec<Card>, _) = (cards(known[0] | known[1] | known[2]).collect(), [0; 3]);
                        in_some_way(&out, known, others.map(|other| game.hands[other].count_ones()), [0; 3], &mut found);
                        assert_eq!(may, found, "seat {seat} of deal {seed}, trick {}", game.trick);
                        sharper += usize::from(may != known);
                    }
                    for (one, other) in others.into_iter().enumerate() {
                        let (with, against) = (set(4 + 2 * one) != 0, set(5 + 2 * one) != 0);
                        assert!(!(with && against));
                        let Some(contract) = game.contract else {
                            assert!(!with && !against, "nobody is with anybody before a game is named");
                            continue;
                        };
                        let is_with = game.declares(other) == game.declares(seat);
                        assert!((!with || is_with) && (!against || !is_with), "what is sure is so");
                        if !matches!(contract.kind, Kind::Ruf(_)) {
                            assert!(with || against, "where one plays alone all is open");
                            alone += 1;
                        } else if game.known_partner(seat).is_some() || Some(other) == game.declarer {
                            assert!(with || against);
                            sure += 1;
                        }
                    }
                }
                let action = if matches!(game.phase, Phase::Say | Phase::Name) { bot::choose(&game, &mut rng) } else { nth(game.legal(), &mut rng) };
                game.apply(action);
            }
        }
        assert!(
            sharper > 200 && sure > 1000 && alone > 1000,
            "{sharper} times counting told more, {sure} times the sides of a Ruf were known, {alone} times somebody played alone"
        );
    }

    /// The number that fills the next plane.
    fn next_value<'a>(next: &mut impl FnMut(usize) -> std::slice::Chunks<'a, u8>) -> u8 {
        let plane = next(1).next().expect("a plane");
        assert!(plane.iter().all(|byte| *byte == plane[0]));
        plane[0]
    }

    #[test]
    fn asked_to_knock_a_seat_sees_four_cards_and_nothing_tells_of_the_rest() {
        let game = Game::new(Rules { klopfen: true, ..Rules::default() }, 5);
        assert_eq!(seen(&game, 0)[..CARDS].iter().filter(|byte| **byte == 255).count(), 4);
        let mut other = game.clone();
        let (mine, theirs) = (game.dealt[0] & !game.first[0], game.dealt[1] & !game.first[1]);
        (other.dealt[0], other.dealt[1]) = (game.first[0] | theirs, game.first[1] | mine);
        other.hands = other.dealt;
        assert_eq!(seen(&game, 0), seen(&other, 0));
    }
}

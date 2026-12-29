//! What a player can keep count of while a deal goes on: which cards are still out, who can have them, what somebody has none of, and the Augen of both
//! sides. All of it follows from the rules, from his own cards and from what everybody has said and played (R38), and nothing here is how one usually plays.
//! It is found by asking for deals in which all of that can have been (`real`): what is so in every one of them is certain, and nothing else is called that.

use std::cell::RefCell;

use crate::cards::*;
use crate::game::*;
use crate::real::Real;
use crate::rules::*;

/// Whether somebody has any of the trumps, or of a plain suit.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Has {
    /// He has none.
    Free,
    /// He has one at least.
    Has,
    /// Both can be.
    May,
}

/// The trumps, for which there is no suit, or the plain cards of one, as far as they are out.
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Sort {
    pub suit: Option<u8>,
    pub out: u32,
    /// By seat.
    pub has: [Has; 4],
}

/// Those who play together, and the Augen in their tricks. `lacks` is how many they still need: to win, and once the others have won, to be out of Schneider (R46).
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Side {
    pub seats: Vec<usize>,
    pub points: u32,
    pub lacks: u32,
    pub won: bool,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Tally {
    /// Neither played nor in his own hand.
    pub out: u32,
    /// The trumps, then the plain suits that there are in this game.
    pub sorts: Vec<Sort>,
    /// By seat: what of that he can still have, how many cards he has left, and of what he surely has none. Of whoever has played his last card this goes without
    /// saying, and there it is what was certain of him before that one.
    pub may: [u32; 4],
    pub left: [u32; 4],
    pub free: [Vec<Option<u8>>; 4],
    /// The Augen in the tricks of each seat; none in a Tout, where nobody counts them (R54).
    pub taken: Option<[u32; 4]>,
    /// His own side and the other one, none as long as he cannot know who plays with whom, and in a Tout.
    pub sides: Option<[Side; 2]>,
    /// Who can have the called Sau; none if none was called, if she was played, or if she is his own.
    pub sau: Option<Vec<usize>>,
}

/// All that one seat can conclude, from the first card on and until the deal is over.
pub struct Known {
    seat: usize,
    real: Real,
    /// The hands in some of the deals that fit, by which most questions are answered.
    found: RefCell<Vec<[u32; 4]>>,
    may: [u32; 4],
    /// Who can have been dealt the called Sau.
    partners: [bool; 4],
}

impl Known {
    /// `moves` are all that led to this deal. None before a card lies and while something is asked, in a Sie, and if nobody played.
    pub fn of(game: &Game, seat: usize, moves: &[usize]) -> Option<Known> {
        let is_on = matches!(game.phase, Phase::Play | Phase::Over) && game.played != 0;
        let real = if is_on { Real::seen(game, seat, moves)? } else { return None };
        let mut known = Known { seat, found: RefCell::new(vec![real.game().hands]), real, may: [0; 4], partners: [false; 4] };
        for other in known.others() {
            known.may[other] = cards(known.out()).map(bit).filter(|card| known.can(only(other, *card))).sum();
        }
        known.may[seat] = game.hands[seat];
        known.partners = match known.hidden_sau() {
            0 => std::array::from_fn(|other| game.called().is_some() && known.game().partner == Some(other)),
            sau => std::array::from_fn(|other| known.may[other] & sau != 0),
        };
        Some(known)
    }

    /// One of the deals that fit: what everybody has seen of it is so, and how the hidden cards lie in it is made up.
    fn game(&self) -> &Game {
        self.real.game()
    }

    fn others(&self) -> [usize; 3] {
        [1, 2, 3].map(|step| (self.seat + step) % 4)
    }

    pub fn out(&self) -> u32 {
        !self.game().played & !self.game().hands[self.seat]
    }

    /// The called Sau as long as she is out, and else nothing.
    fn hidden_sau(&self) -> u32 {
        self.game().called().map_or(0, bit) & self.out()
    }

    /// Whether there is a deal that fits in which nobody has one of these cards, by seat.
    fn can(&self, not: [u32; 4]) -> bool {
        let fits = |hands: &[u32; 4]| (0..4).all(|seat| hands[seat] & not[seat] == 0);
        if self.found.borrow().iter().any(fits) {
            return true;
        }
        let found = self.real.imagined_without(not);
        self.found.borrow_mut().extend(found.iter().map(|game| game.hands));
        found.is_some()
    }

    /// What this seat can still have.
    pub fn may_hold(&self, other: usize) -> u32 {
        self.may[other]
    }

    /// Who plays with the declarer, once he can be no other.
    fn partner(&self) -> Option<usize> {
        let mut those = (0..4).filter(|seat| self.partners[*seat]);
        those.next().filter(|_| those.next().is_none())
    }

    /// Whether another seat is on the side of this one, if that is certain.
    pub fn same_side(&self, other: usize) -> Option<bool> {
        let (declarer, is_alone) = (self.game().declarer?, self.game().called().is_none());
        let declares = |seat: usize| match self.partner() {
            _ if seat == declarer => Some(true),
            Some(partner) => Some(seat == partner),
            None => (is_alone || !self.partners[seat]).then_some(false),
        };
        Some(declares(self.seat)? == declares(other)?)
    }

    /// Which of the cards `above` this seat can have, and could play now to a trick to which these are `led`, if he is `with` this one, or against him, or either.
    pub fn could_play(&self, other: usize, led: u32, above: u32, with: Option<bool>) -> u32 {
        let (game, sau) = (self.game(), self.hidden_sau());
        let mut side = [0; 4];
        match (with, self.same_side(other)) {
            (Some(with), Some(is_with)) if with != is_with => return 0,
            // Only who has her decides it.
            (Some(with), None) if with == (game.declarer == Some(self.seat)) => side = only(other, sau),
            (Some(_), None) => side[other] = sau,
            _ => {}
        }
        let ran_away = self.ran_away();
        let could = |card: &u32| {
            let mut not = side;
            for (not, only) in not.iter_mut().zip(only(other, *card)) {
                *not |= only;
            }
            if led & card == 0 {
                not[other] |= led;
            } else if led & sau != 0 && *card != sau && !ran_away {
                not[other] |= sau;
            }
            self.can(not)
        };
        cards(self.may[other] & above).map(bit).filter(could).sum()
    }

    /// Whether her suit was led before, and the called Sau did not come: so whoever has her has run away, and is free to play what he likes (R37).
    fn ran_away(&self) -> bool {
        let (game, sau) = (self.game(), self.hidden_sau());
        game.tricks[..game.trick].iter().any(|trick| trick.cards[trick.leader].is_some_and(|card| self.contract().group(card) & sau != 0))
    }

    /// The called Sau, if she still has to come to this trick, to which these are `led`, from somebody who is against this seat (R35): whoever can have her has yet to play.
    /// She is with whoever plays, so she is against all others but him.
    pub fn sau_to_come(&self, led: u32) -> Option<Card> {
        let (game, sau) = (self.game(), self.hidden_sau());
        let still_plays = |seat: usize| game.tricks[game.trick].cards[seat].is_none();
        let comes =
            sau & led != 0 && game.declarer != Some(self.seat) && !self.ran_away() && (0..4).all(|seat| !self.partners[seat] || still_plays(seat));
        game.called().filter(|_| comes)
    }

    fn contract(&self) -> Contract {
        self.game().contract.expect("a game is named before a card is played")
    }

    fn has(&self, seat: usize, sort: u32) -> Has {
        let mut not = [0; 4];
        not[seat] = sort;
        match self.may[seat] & sort {
            0 => Has::Free,
            _ if seat == self.seat || !self.can(not) => Has::Has,
            _ => Has::May,
        }
    }

    pub fn tally(&self) -> Tally {
        let (game, contract, trumps) = (self.game(), self.contract(), self.contract().trumps());
        let plain = (EICHEL..=SCHELLEN).map(|suit| (Some(suit), suit_mask(suit) & !trumps)).filter(|(_, cards)| *cards != 0);
        let sorts: Vec<(Option<u8>, u32)> = [(None, trumps)].into_iter().chain(plain).collect();
        let last = |seat: usize| game.tricks[7].cards[seat].map_or(0, |card| contract.group(card));
        let free = |seat: usize| {
            let is_free = |(_, sort): &&(Option<u8>, u32)| self.may[seat] & sort == 0 && last(seat) != *sort;
            sorts.iter().filter(is_free).map(|(suit, _)| *suit).collect()
        };
        Tally {
            out: self.out(),
            sorts: sorts
                .iter()
                .map(|(suit, sort)| Sort { suit: *suit, out: self.out() & sort, has: std::array::from_fn(|seat| self.has(seat, *sort)) })
                .collect(),
            may: self.may,
            left: game.hands.map(u32::count_ones),
            free: std::array::from_fn(|seat| if seat == self.seat { vec![] } else { free(seat) }),
            taken: (!contract.tout).then_some(game.taken),
            sides: if contract.tout { None } else { self.sides() },
            sau: (self.hidden_sau() != 0).then(|| (0..4).filter(|seat| self.partners[*seat]).collect()),
        }
    }

    fn sides(&self) -> Option<[Side; 2]> {
        let game = self.game();
        let with: Vec<bool> = (0..4).map(|other| self.same_side(other)).collect::<Option<_>>()?;
        let of = |ours: bool| (0..4).filter(|seat| with[*seat] == ours).collect::<Vec<usize>>();
        let both = [of(true), of(false)].map(|seats| {
            let plays = seats.iter().any(|seat| game.declarer == Some(*seat));
            (seats.iter().map(|seat| game.taken[*seat]).sum::<u32>(), plays, seats)
        });
        let has_won = |(points, plays, _): &(u32, bool, Vec<usize>)| *points >= if *plays { 61 } else { 60 };
        let is_won = both.iter().any(has_won);
        Some(both.map(|side| {
            let won = has_won(&side);
            let (points, plays, seats) = side;
            let goal = u32::from(plays) + if is_won { 30 } else { 60 };
            Side { seats, points, lacks: if won { 0 } else { goal.saturating_sub(points) }, won }
        }))
    }
}

/// That nobody but this seat has one of these cards, for `Known::can`.
fn only(seat: usize, set: u32) -> [u32; 4] {
    std::array::from_fn(|other| if other == seat { 0 } else { set })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::facts::{self, About};
    use crate::real::tests::{a_world_of_every_sort, alike, enter_all, every_world, of_a_shown_partner, of_every_kind};

    fn set(names: &str) -> u32 {
        let rank = |name: &str| ["7", "8", "9", "U", "O", "K", "10", "A"].iter().position(|rank| *rank == name).expect("a rank") as u8;
        names.split_whitespace().map(|name| bit("EGHS".find(&name[..1]).expect("a suit") as u8 * 8 + rank(&name[1..]))).sum()
    }

    /// A deal of four hands after these moves.
    fn after(hands: [&str; 4], words: &[usize], played: &str) -> (Game, Vec<usize>) {
        let mut game = Game::with(Rules::default(), hands.map(|hand| [set(hand), 0]));
        let moves: Vec<usize> = words.iter().copied().chain(played.split_whitespace().map(|name| set(name).trailing_zeros() as usize)).collect();
        moves.iter().for_each(|action| game.apply(*action));
        (game, moves)
    }

    /// The position of the planes in `observe`, worked out by hand: the third trick of a Ruf on the Gras-Sau that seat 0 plays with seat 1, seen by seat 2. Seat 3
    /// has said Kontra, and seat 1 has thrown a plain card on trump.
    #[test]
    fn a_position_is_counted_as_a_player_counts_it() {
        let hands = ["EO HO SO SU HA H10 G7 E7", "GA G10 E9 E8 S7 S8 S9 SK", "GO HU H9 H8 EA SA G9 G8", "EU EK E10 GU GK H7 HK S10"];
        let e7 = set("E7").trailing_zeros() as usize;
        let words = [PLAY, PASS, PASS, PASS, NAME + 1, PASS, PASS, PASS, KONTRA, PASS, PASS, PASS, PASS, e7, KONTRA];
        let (game, moves) = after(hands, &words, "E9 EA E10 SA S10 SU SK H10 S7");
        let Tally { out, sorts, may, left, free, taken, sides, sau } = Known::of(&game, 2, &moves).unwrap().tally();
        let (trumps, plain) = (set("EO HO SO EU GU HA HK H7"), set("E8 EK GA G10 GK G7 S8 S9"));
        assert_eq!((out, left), (trumps | plain, [5, 5, 6, 6]));
        assert_eq!(may, [trumps | set("E8 EK G10 GK G7"), plain, set("GO HU H9 H8 G9 G8"), trumps | plain & !set("GA")]);
        // Five plain cards are with seat 1, and one Gras is with seat 0, who has called there: so both of the others have trumps for certain.
        let expected = [
            (None, trumps, [Has::Has, Has::Free, Has::Has, Has::Has]),
            (Some(EICHEL), set("E8 EK"), [Has::May, Has::May, Has::Free, Has::May]),
            (Some(GRAS), set("GA G10 GK G7"), [Has::Has, Has::Has, Has::Has, Has::May]),
            (Some(SCHELLEN), set("S8 S9"), [Has::Free, Has::May, Has::Free, Has::May]),
        ];
        assert_eq!(sorts, expected.map(|(suit, out, has)| Sort { suit, out, has }));
        assert_eq!(free, [vec![Some(SCHELLEN)], vec![None], vec![], vec![]]);
        assert_eq!((taken, sau), (Some([27, 0, 21, 0]), Some(vec![1])));
        let side = |seats: [usize; 2], points, lacks| Side { seats: seats.to_vec(), points, lacks, won: false };
        assert_eq!(sides, Some([side([2, 3], 21, 39), side([0, 1], 27, 34)]));
    }

    /// Once the game is won there is still Schneider, with 31 Augen for whoever plays and with 30 for the others.
    #[test]
    fn a_side_has_won_with_61_or_60_and_the_other_counts_on_to_schneider() {
        let (mut ways, mut found) = ([0; 4], 0);
        for (seed, deal) in of_every_kind(200) {
            enter_all(&deal, seed as usize % 4, |real, game, _| {
                let Some(known) = Known::of(game, seed as usize % 4, real.moves()) else { return };
                let Some(sides) = known.tally().sides else { return };
                let points = sides.iter().map(|side| side.seats.iter().map(|seat| game.taken[*seat]).sum::<u32>()).collect::<Vec<_>>();
                let plays = sides.iter().map(|side| side.seats.contains(&game.declarer.unwrap())).collect::<Vec<_>>();
                for (one, other) in [(0, 1), (1, 0)] {
                    let Side { points: told, lacks, won, .. } = sides[one];
                    let (goal, out) = if plays[one] { (61, 31) } else { (60, 30) };
                    let other_won = points[other] >= if plays[one] { 60 } else { 61 };
                    let expected = if points[one] >= goal {
                        0
                    } else if other_won {
                        out.max(points[one]) - points[one]
                    } else {
                        goal - points[one]
                    };
                    assert_eq!((told, lacks, won), (points[one], expected, points[one] >= goal), "deal {seed}");
                    ways[usize::from(won) * 2 + usize::from(other_won)] += 1;
                }
                found += 1;
            });
        }
        assert!(found > 1_000 && ways[0] > 500 && ways[1] > 200 && ways[2] > 200 && ways[3] == 0, "{ways:?} of {found}");
    }

    /// How often each thing that can be concluded was so.
    #[derive(Default, Debug)]
    struct Seen {
        positions: usize,
        /// Beyond what `Game::may_hold` finds.
        sharper: usize,
        has: usize,
        free: usize,
        partners: [usize; 4],
        sure: usize,
        open: usize,
        cards: usize,
        comes: usize,
        robs: usize,
    }

    /// Holds a tally, and what is said of each card, to the deals that fit: what is certain is so in all of them, and what is so in all of them is certain. Of `worlds`
    /// each stands for all those too in which cards that are `alike` have changed places.
    fn assert_exact(game: &Game, seat: usize, moves: &[usize], worlds: &[Game], alike: impl Fn(Card) -> u32, seen: &mut Seen, how: &str) {
        let known = Known::of(game, seat, moves).unwrap();
        let (tally, out) = (known.tally(), !game.played & !game.hands[seat]);
        let every = |set: u32| cards(set).fold(0, |all, card| all | alike(card) & out);
        assert!(!worlds.is_empty(), "{how}");
        assert_eq!((tally.out, tally.left), (out, game.hands.map(u32::count_ones)), "{how}");
        for other in (0..4).filter(|other| *other != seat) {
            let held = every(worlds.iter().fold(0, |held, world| held | world.hands[other]));
            assert_eq!(tally.may[other], held, "seat {other}, {how}");
            seen.sharper += usize::from(held != game.may_hold(seat, other));
            for Sort { suit, has, .. } in &tally.sorts {
                let contract = game.contract.unwrap();
                let sort = suit.map_or(contract.trumps(), |suit| suit_mask(suit) & !contract.trumps());
                let with = worlds.iter().filter(|world| world.hands[other] & sort != 0).count();
                let expected = if with == 0 {
                    Has::Free
                } else if with == worlds.len() {
                    Has::Has
                } else {
                    Has::May
                };
                assert_eq!(has[other], expected, "{suit:?} of seat {other}, {how}");
                seen.has += usize::from(expected == Has::Has);
                let was_last = game.tricks[7].cards[other].is_some_and(|card| sort & bit(card) != 0);
                assert_eq!(tally.free[other].contains(suit), with == 0 && !was_last, "{suit:?} of seat {other}, {how}");
                seen.free += usize::from(with == 0);
            }
            // Whoever has not followed is free of that suit for good.
            assert!(game.lacks[other] & tally.may[other] == 0, "{how}");
        }
        // Who can have the called Sau, and who plays with whom.
        let sau = game.called().map_or(0, bit) & out;
        let holders: Vec<usize> = (0..4).filter(|other| worlds.iter().any(|world| world.hands[*other] & sau != 0)).collect();
        seen.partners[holders.len()] += 1;
        assert_eq!(tally.sau, (sau != 0).then_some(holders), "{how}");
        for other in 0..4 {
            let with = worlds.iter().filter(|world| world.declares(other) == world.declares(seat)).count();
            let expected = if with == 0 { Some(false) } else { (with == worlds.len()).then_some(true) };
            assert_eq!(known.same_side(other), expected, "seat {other}, {how}");
        }
        let is_tout = game.contract.unwrap().tout;
        assert_eq!(
            (tally.taken, tally.sides.is_some()),
            ((!is_tout).then_some(game.taken), !is_tout && (0..4).all(|other| known.same_side(other).is_some())),
            "{how}"
        );

        // Who can go over a card, whoever he is with.
        if game.turn != seat || game.phase != Phase::Play {
            return;
        }
        let contract = game.contract.unwrap();
        for card in cards(game.legal() as u32) {
            let trick = &game.tricks[game.trick];
            let led = contract.group(trick.cards[trick.leader].unwrap_or(card));
            let above =
                |card: Card| cards(contract.trumps() | led).filter(|other| contract.power(*other) > contract.power(card)).map(bit).sum::<u32>();
            let to_beat = game.best().map_or(0, |(_, above)| above);
            // What everybody after him could play there, and with whom he is then.
            let answers: Vec<Vec<(bool, u32)>> = (1..4 - game.on_table)
                .map(|step| {
                    let answer = |world: &Game| {
                        let mut next = world.clone();
                        next.rules.kontra = false;
                        next.apply(card.into());
                        let other = (seat + step) % 4;
                        next.turn = other;
                        (world.declares(other) == world.declares(seat), next.legal() as u32)
                    };
                    worlds.iter().map(answer).collect()
                })
                .collect();
            let could = |step: usize, with: Option<bool>| {
                every(answers[step - 1].iter().filter(|(is_with, _)| with.is_none_or(|with| with == *is_with)).fold(0, |all, (_, legal)| all | legal))
            };
            for (step, with) in (1..4 - game.on_table).flat_map(|step| [Some(true), Some(false), None].map(|with| (step, with))) {
                for above in [above(card), to_beat] {
                    assert_eq!(
                        known.could_play((seat + step) % 4, led, above, with),
                        could(step, with) & above,
                        "card {card}, {step} on, with {with:?}, {how}"
                    );
                }
            }
            let facts::Facts { about, who, .. } = facts::of_card_known(game, card, &known).unwrap();
            let against = |above: u32| {
                (1..4 - game.on_table).filter(|step| could(*step, Some(false)) & above != 0).map(|step| (seat + step) % 4).collect::<Vec<_>>()
            };
            let goes_over = to_beat & bit(card) != 0;
            seen.robs += usize::from(about == Some(About::Robs) && !who.is_empty());
            // In every deal that fits somebody who is against him has the called Sau, and can play nothing else.
            let over = if goes_over { above(card) } else { to_beat };
            let brings = |sau: Card| (0..worlds.len()).all(|at| answers.iter().any(|by| !by[at].0 && by[at].1 == bit(sau)));
            let sau_comes = game.on_table > 0 && about != Some(About::Misses) && game.called().is_some_and(|sau| over & bit(sau) != 0 && brings(sau));
            assert_eq!(game.on_table > 0 && about == Some(About::Comes), sau_comes, "card {card}, {how}");
            seen.comes += usize::from(sau_comes);
            match about {
                Some(About::Safe | About::Takes) => assert!(against(above(card)).is_empty(), "card {card}, {how}"),
                Some(About::Open | About::Robs | About::Top) => assert_eq!(who, against(above(card)), "card {card}, {how}"),
                Some(About::Ours | About::OursOpen) => assert_eq!((who, goes_over), (against(to_beat), false), "card {card}, {how}"),
                Some(About::Ruffed | About::Higher | About::Under) | None => {
                    assert!(!against(above(card)).is_empty(), "card {card}, {how}")
                }
                Some(About::Comes) if sau_comes => {
                    let over_her = above(game.called().unwrap());
                    let with = (1..4 - game.on_table)
                        .filter(|step| could(*step, Some(true)) & over_her != 0)
                        .map(|step| (seat + step) % 4)
                        .collect::<Vec<_>>();
                    assert_eq!(who, with, "card {card}, {how}")
                }
                Some(About::Comes | About::Misses) => {}
            }
            seen.cards += 1;
            seen.sure += usize::from(matches!(about, Some(About::Safe | About::Takes | About::Ours)));
            seen.open += usize::from(matches!(about, Some(About::Open | About::OursOpen)));
        }
    }

    /// From the sixth trick on all the ways can be gone through in which the cards can lie; every third deal, from one seat after another.
    #[test]
    fn what_is_certain_is_so_in_every_deal_that_fits_and_nothing_certain_is_missing() {
        let mut seen = Seen::default();
        for (seed, deal) in of_every_kind(400).into_iter().chain(of_a_shown_partner(9_000)) {
            let seat = seed as usize / 4 % 4;
            enter_all(&deal, seat, |real, game, _| {
                let is_over = game.phase == Phase::Over && game.played == u32::MAX;
                if game.phase == Phase::Play && game.trick >= 5 || is_over {
                    let how = format!("seat {seat} of deal {seed} after {:?}", real.moves());
                    assert_exact(game, seat, real.moves(), &every_world(real), bit, &mut seen, &how);
                    seen.positions += 1;
                }
            });
        }
        let Seen { positions, sharper, has, free, partners, sure, open, cards, robs, .. } = &seen;
        assert!(
            *positions > 5_000 && *sharper > 1_000 && *has > 5_000 && *free > 5_000 && *cards > 3_000 && *sure > 1_000 && *open > 200 && *robs > 20,
            "{seen:?}"
        );
        assert!(partners[1] > 200 && partners[2] > 30 && partners[3] > 10, "{seen:?}");
    }

    /// Before that there are too many, but by the sorts of the cards mostly some thousands.
    #[test]
    fn in_the_first_tricks_too_nothing_certain_is_missing() {
        let (mut rng, mut seen, mut tricks) = (Rng(8), Seen::default(), [0; 5]);
        for (seed, deal) in of_every_kind(300).into_iter().chain(of_a_shown_partner(6_000)) {
            let seat = seed as usize / 4 % 4;
            enter_all(&deal, seat, |real, game, _| {
                if game.phase != Phase::Play || game.played == 0 || game.trick > 4 || rng.below(if game.turn == seat { 12 } else { 60 }) != 0 {
                    return;
                }
                let Some(worlds) = a_world_of_every_sort(real) else { return };
                let how = format!("seat {seat} of deal {seed} after {:?}", real.moves());
                assert_exact(game, seat, real.moves(), &worlds, |card| alike(real, card), &mut seen, &how);
                seen.positions += 1;
                tricks[game.trick] += 1;
            });
        }
        assert!(
            tricks.iter().all(|count| *count > 20)
                && seen.cards > 500
                && seen.sure > 100
                && seen.open > 50
                && seen.sharper > 20
                && seen.comes > 4
                && seen.robs > 3,
            "{tricks:?} by trick, {seen:?}"
        );
    }

    /// R38: with the hidden cards dealt otherwise the same is told, in every state of a deal; and there is nothing to tell while something is asked.
    #[test]
    fn nothing_that_is_told_hangs_on_how_the_hidden_cards_lie() {
        let (mut told, mut worlds, mut rng) = (0, 0, Rng(12));
        for (_, deal) in of_every_kind(150) {
            for seat in 0..4 {
                enter_all(&deal, seat, |real, game, _| {
                    let tally = |game: &Game| Known::of(game, seat, real.moves()).map(|known| known.tally());
                    let mine = tally(game);
                    let is_on = game.played != 0 && (game.phase == Phase::Play || game.played == u32::MAX);
                    assert_eq!(mine.is_some(), is_on);
                    if !is_on {
                        return;
                    }
                    told += 1;
                    for (other, set) in mine.as_ref().unwrap().may.into_iter().enumerate() {
                        assert_eq!(game.hands[other] & !set, 0, "what is there is never ruled out");
                    }
                    let mut unseen: Vec<Card> = cards(!game.played & !game.hands[seat]).collect();
                    for at in (1..unseen.len()).rev() {
                        unseen.swap(at, rng.below(at + 1));
                    }
                    let mut rest = unseen.into_iter();
                    let hands = std::array::from_fn(|other| match game.hands[other] {
                        own if other == seat => own,
                        hand => rest.by_ref().take(hand.count_ones() as usize).map(bit).sum(),
                    });
                    let Some(world) = game.with_hands(hands).filter(|_| game.phase == Phase::Play) else { return };
                    // Somebody with a Sie would have laid it open, and the deal made anew does not ask that of what was dealt.
                    assert_eq!(tally(&world), mine);
                    worlds += 1;
                });
            }
        }
        assert!(told > 10_000 && worlds > 3_000, "{told} states, {worlds} other deals");
    }
}

//! The last tricks, counted out. A network plays them by what it has learned from other deals and does not count: it leaves a trump out that it
//! could draw, or trumps where it should throw its only loser away, and loses games that are won. So in the last tricks its card is held against
//! the others that are open. A few of the deals that fit all that its player knows are drawn, and each is played to its end by everybody at his
//! best, with all hands open. Another card goes in place of the network's only if over these deals it pays more; or if it pays as much and
//! brings more points, since a network that learns from payments alone gives points away where they no longer count, and people see that.

use std::cmp::Reverse;

use crate::cards::*;
use crate::game::*;
use crate::rules::*;

/// From this trick on, counted from 0: with four cards in every hand a deal is counted out in a moment, on a phone too.
const FROM: usize = 4;
/// So many deals are counted out, if so many can be drawn, and fewer than the second number say nothing.
const DEALS: usize = 16;
const TOO_FEW: usize = 4;
/// What another card has to bring more than the network's in one of them on average: in what is paid, or in points if it pays as much.
const MORE_PAID: i32 = 2;
const MORE_POINTS: i32 = 3;

/// The card to be played in place of `card`, which a network has chosen for the seat whose turn it is; mostly that card itself. The same position
/// always has the same answer, and what its player cannot know has no part in it (R38).
pub fn counted(game: &Game, card: Card) -> Card {
    let open: Vec<Card> = if game.phase == Phase::Play { cards(game.legal() as u32).collect() } else { vec![] };
    let (Some(mine), Some(contract)) = (open.iter().position(|other| *other == card), game.contract) else { return card };
    if game.trick < FROM || open.len() < 2 {
        return card;
    }
    let seat = game.turn;
    let mut rng = Rng(u64::from(game.played) << 32 | u64::from(game.hands[seat]));
    let (unseen, mut table) = (Unseen::new(game), Table::new(contract));
    let (mut paid, mut points, mut deals) = (vec![0; open.len()], vec![0; open.len()], 0);
    for _ in 0..8 * DEALS {
        let Some(deal) = game.with_hands(unseen.draw(&mut rng)) else { continue };
        table.lay(&deal);
        for (at, other) in open.iter().enumerate() {
            let (taken, tricks) = table.after(&deal, *other);
            paid[at] += deal.paid(seat, taken, tricks);
            points[at] += (if deal.declares(seat) { taken } else { 120 - taken }) as i32;
        }
        deals += 1;
        if deals == DEALS {
            break;
        }
    }
    if deals < TOO_FEW {
        return card;
    }
    let more = |of: &[i32], at: usize| of[at] - of[mine];
    let pays = (0..open.len()).max_by_key(|at| (paid[*at], points[*at])).expect("two cards are open");
    if more(&paid, pays) >= MORE_PAID * deals as i32 {
        return open[pays];
    }
    let brings = (0..open.len()).filter(|at| more(&paid, *at) >= 0).max_by_key(|at| points[*at]).expect("the card itself is one of them");
    if more(&points, brings) >= MORE_POINTS * deals as i32 {
        return open[brings];
    }
    card
}

/// The cards that the seat to move has not seen, and all the ways in which the other three may hold them as far as it can conclude.
struct Unseen {
    cards: u32,
    /// The seat that looks and its hand, then the other three, how many cards each has left and which it may hold.
    seat: usize,
    own: u32,
    others: [usize; 3],
    count: [u32; 3],
    may: [u32; 3],
    /// Every hand that the first of the three may have, each with the number of ways that there are up to here to deal the rest to the other two.
    hands: Vec<(usize, u32)>,
}

impl Unseen {
    fn new(game: &Game) -> Unseen {
        let (seat, own) = (game.turn, game.hands[game.turn]);
        let others = [1, 2, 3].map(|step| (seat + step) % 4);
        let cards = !game.played & !own;
        let (count, may) = (others.map(|other| game.hands[other].count_ones()), others.map(|other| game.may_hold(seat, other)));
        let mut unseen = Unseen { cards, seat, own, others, count, may, hands: vec![] };
        let mut ways = 0;
        for hand in chosen(cards & may[0], count[0]) {
            let (needed, free) = unseen.left_for_the_second(hand);
            let more = needed.map_or(0, |needed| choices(free.count_ones(), needed));
            if more > 0 {
                ways += more;
                unseen.hands.push((ways, hand));
            }
        }
        unseen
    }

    /// If the first of the three has this hand: how many the second still needs, beside the cards that only he may hold, of those that he or the
    /// third may; none if the two cannot hold what is left.
    fn left_for_the_second(&self, first: u32) -> (Option<u32>, u32) {
        let rest = self.cards & !first;
        let fixed = (rest & !self.may[2]).count_ones();
        let free = rest & self.may[1] & self.may[2];
        let fits = rest & !self.may[1] & !self.may[2] == 0 && (rest & !self.may[1]).count_ones() <= self.count[2];
        (self.count[1].checked_sub(fixed).filter(|_| fits), free)
    }

    /// The four hands of one of these deals, each of them as likely as any other.
    fn draw(&self, rng: &mut Rng) -> [u32; 4] {
        let nth = rng.below(self.hands.last().expect("the cards lie somehow").0);
        let first = self.hands[self.hands.partition_point(|(ways, _)| *ways <= nth)].1;
        let (needed, free) = self.left_for_the_second(first);
        let rest = self.cards & !first;
        let mut second = rest & !self.may[2];
        let (mut needed, mut left) = (needed.expect("only such hands are listed") as usize, free.count_ones() as usize);
        for card in cards(free) {
            if rng.below(left) < needed {
                second |= bit(card);
                needed -= 1;
            }
            left -= 1;
        }
        let mut hands = [0; 4];
        hands[self.seat] = self.own;
        for (seat, hand) in self.others.into_iter().zip([first, second, rest & !second]) {
            hands[seat] = hand;
        }
        hands
    }
}

/// In how many ways one can choose `k` of `n`.
fn choices(n: u32, k: u32) -> usize {
    (0..k).fold(1, |ways, i| ways * (n - i) as usize / (i + 1) as usize)
}

/// Every choice of so many cards out of a set.
fn chosen(from: u32, count: u32) -> Vec<u32> {
    let all: Vec<Card> = cards(from).collect();
    (0..1u32 << all.len()).filter(|some| some.count_ones() == count).map(|some| cards(some).map(|at| bit(all[at as usize])).sum()).collect()
}

/// What has happened in a deal so far, as bits beside the seat that leads, as far as it counts for the rest: the called suit has been led, by the
/// holder of its Sau low; and the declarers, or the others, have a trick.
const SOUGHT: u8 = 4;
const RAN: u8 = 8;
const OURS: u8 = 16;
const THEIRS: u8 = 32;

/// How far a deal goes for the declarers: 0 without a trick, 122 with all of them, and else one more than their points.
const ALL: i32 = 122;

/// The trick that is being played: whose turn it is, how many cards lie, which ones, what has to follow the first, which holds the trick for whom,
/// and what they are worth.
#[derive(Clone, Copy, Default)]
struct Lying {
    turn: usize,
    count: usize,
    cards: u32,
    follow: u32,
    best: Card,
    by: usize,
    points: i32,
}

/// A position that has been counted out before: the cards left, who leads and what has happened, for which deal; and between which numbers its
/// value lies.
#[derive(Clone, Copy, Default)]
struct Known {
    left: u32,
    marks: u8,
    deal: u8,
    least: u8,
    most: u8,
}
/// The table of those has room for so many, as a power of two.
const ROOM: u32 = 13;

/// One deal with all four hands open. Its cards have numbers of their own: the trumps from the highest down, then suit by suit, so that a card
/// beats every one of its own kind that has a higher number.
struct Table {
    number: [Card; 32],
    points: [i32; 32],
    /// The cards that follow each card.
    kind: [u32; 32],
    trumps: u32,
    sau: u32,
    /// The four hands as they are when the counting begins, and which seats are the declarers'.
    hands: [u32; 4],
    ours: [bool; 4],
    deal: u8,
    known: Vec<Known>,
}

impl Table {
    fn new(contract: Contract) -> Table {
        let mut order: [Card; 32] = std::array::from_fn(|card| card as Card);
        order.sort_by_key(|card| (contract.trumps() & bit(*card) == 0, contract.group(*card), Reverse(contract.power(*card))));
        let mut number = [0; 32];
        for (at, card) in order.iter().enumerate() {
            number[*card as usize] = at as Card;
        }
        let mut table = Table {
            number,
            points: order.map(|card| i32::from(points(card))),
            kind: [0; 32],
            trumps: 0,
            sau: 0,
            hands: [0; 4],
            ours: [false; 4],
            deal: 0,
            known: vec![Known::default(); 1 << ROOM],
        };
        table.kind = order.map(|card| table.numbered(contract.group(card)));
        table.trumps = table.numbered(contract.trumps());
        table.sau = match contract.kind {
            Kind::Ruf(suit) => table.numbered(bit(suit * 8 + SAU)),
            _ => 0,
        };
        table
    }

    fn numbered(&self, set: u32) -> u32 {
        cards(set).map(|card| bit(self.number[card as usize])).sum()
    }

    /// Lays the hands of a deal open. What is known of the last one is of no use for it.
    fn lay(&mut self, deal: &Game) {
        self.hands = deal.hands.map(|hand| self.numbered(hand));
        self.ours = std::array::from_fn(|seat| deal.declares(seat));
        self.deal += 1;
    }

    /// The points and tricks that the declarers come to if the seat to move plays this card, and from then on everybody at his best. Of the tricks
    /// only none and all of them are told from the rest.
    fn after(&mut self, deal: &Game, card: Card) -> (u32, u8) {
        let of = |ours: bool| (0..4).filter(move |seat| deal.declares(*seat) == ours);
        let (has, others_have) = (of(true).any(|seat| deal.won[seat] > 0), of(false).any(|seat| deal.won[seat] > 0));
        let marks = [(deal.sought, SOUGHT), (deal.ran_away.is_some(), RAN), (has, OURS), (others_have, THEIRS)];
        let marks = marks.into_iter().filter(|(is_so, _)| *is_so).map(|(_, mark)| mark).sum();
        let trick = &deal.tricks[deal.trick];
        let mut lying = Lying { turn: deal.turn, ..Lying::default() };
        if deal.on_table > 0 {
            lying.turn = trick.leader;
            for step in 0..deal.on_table {
                let card = trick.cards[(trick.leader + step) % 4].expect("so many cards lie there");
                lying = self.laid(lying, self.number[card as usize]);
            }
        }
        let taken: u32 = of(true).map(|seat| deal.taken[seat]).sum();
        let left = self.hands.iter().sum();
        let reached = taken as i32 + i32::from(has) + self.play(left, lying, marks, self.number[card as usize], 0, ALL);
        match reached {
            0 => (0, 0),
            ALL => (120, 8),
            points => (points as u32 - 1, 4),
        }
    }

    /// What the declarers still get from the start of a trick, by the numbers of `ALL`. As long as that is above `low` and below `high` it is exact;
    /// otherwise it is only on the right side of them.
    fn lead(&mut self, left: u32, marks: u8, mut low: i32, mut high: i32) -> i32 {
        // Who has no trick yet gets one more for the first; and so does whoever leaves none to the others, once all is played.
        let (first, last) = (i32::from(marks & OURS == 0), i32::from(marks & THEIRS == 0));
        if left == 0 {
            return last;
        }
        let most = cards(left).map(|card| self.points[card as usize]).sum::<i32>() + first + last;
        if most <= low {
            return most;
        }
        let at = (left.wrapping_mul(0x9e37_79b1) ^ u32::from(marks).wrapping_mul(0x85eb_ca77)) >> (32 - ROOM);
        let is_same = |known: &Known| (known.left, known.marks, known.deal) == (left, marks, self.deal);
        let mut known = Some(self.known[at as usize]).filter(is_same).unwrap_or(Known { left, marks, deal: self.deal, least: 0, most: most as u8 });
        (low, high) = (low.max(known.least.into()), high.min(known.most.into()));
        if low >= high {
            return if i32::from(known.least) >= high { known.least } else { known.most }.into();
        }
        let value = self.follow(left, Lying { turn: usize::from(marks & 3), ..Lying::default() }, marks, low, high);
        if value > low {
            known.least = value as u8;
        }
        if value < high {
            known.most = value as u8;
        }
        self.known[at as usize] = known;
        value
    }

    /// The same in the middle of a trick: whoever has the turn tries his cards, the best for his side first.
    fn follow(&mut self, left: u32, lying: Lying, marks: u8, mut low: i32, mut high: i32) -> i32 {
        let (hand, ours) = (self.hands[lying.turn] & left, self.ours[lying.turn]);
        let elsewhere = left & !hand | lying.cards;
        let (mut tried, mut count, mut before) = ([(Reverse(0), 0); 8], 0, None);
        for card in cards(self.open(hand, lying.follow, marks)) {
            // Of cards that are worth as much, with none of anybody else between them, one stands for all.
            let is_same = |other: Card| {
                let between = (bit(card) - 1) & !((bit(other) << 1) - 1);
                self.kind[other as usize] & bit(card) != 0 && self.points[other as usize] == self.points[card as usize] && elsewhere & between == 0
            };
            if !before.replace(card).is_some_and(is_same) {
                tried[count] = (Reverse(self.promise(card, &lying, ours)), card);
                count += 1;
            }
        }
        tried[..count].sort_unstable();
        let mut best = if ours { 0 } else { ALL };
        for (_, card) in &tried[..count] {
            let value = self.play(left, lying, marks, *card, low, high);
            if ours {
                best = best.max(value);
                low = low.max(value);
            } else {
                best = best.min(value);
                high = high.min(value);
            }
            if low >= high {
                break;
            }
        }
        best
    }

    /// The same once this card is played.
    fn play(&mut self, left: u32, lying: Lying, mut marks: u8, card: Card, low: i32, high: i32) -> i32 {
        let left = left & !bit(card);
        if lying.count == 0 && self.kind[card as usize] & self.sau != 0 {
            marks |= SOUGHT;
            // Whoever leads its suit low while he holds the called Sau runs away (R34).
            if self.hands[lying.turn] & left & self.sau != 0 {
                marks |= RAN;
            }
        }
        let lying = self.laid(lying, card);
        if lying.count < 4 {
            return self.follow(left, lying, marks, low, high);
        }
        let gain = if self.ours[lying.by] { lying.points + i32::from(marks & OURS == 0) } else { 0 };
        marks = marks & !3 | lying.by as u8 | if self.ours[lying.by] { OURS } else { THEIRS };
        gain + self.lead(left, marks, low - gain, high - gain)
    }

    /// The trick with this card of whoever has the turn.
    fn laid(&self, lying: Lying, card: Card) -> Lying {
        let takes = lying.count == 0 || self.beats(card, lying.best);
        Lying {
            turn: (lying.turn + 1) % 4,
            count: lying.count + 1,
            cards: lying.cards | bit(card),
            follow: if lying.count == 0 { self.kind[card as usize] } else { lying.follow },
            best: if takes { card } else { lying.best },
            by: if takes { lying.turn } else { lying.by },
            points: lying.points + self.points[card as usize],
        }
    }

    /// Whether this card takes a trick from the best one so far.
    fn beats(&self, card: Card, best: Card) -> bool {
        if self.kind[best as usize] & bit(card) != 0 {
            card < best
        } else {
            self.trumps & bit(card) != 0
        }
    }

    /// What may be played from this hand, as `Game::legal_cards` has it; `follow` is what has to follow the first card, or nothing before it.
    fn open(&self, hand: u32, follow: u32, marks: u8) -> u32 {
        let sau = hand & self.sau;
        if follow == 0 {
            let suit = if sau == 0 { 0 } else { hand & self.kind[sau.trailing_zeros() as usize] };
            let may_run = marks & SOUGHT == 0 && suit.count_ones() >= 4;
            return if may_run { hand } else { hand & !(suit & !sau) };
        }
        match (hand & follow, sau != 0 && marks & RAN == 0) {
            (0, true) if hand != sau => hand & !sau,
            (0, _) => hand,
            (_, true) if follow & sau != 0 => sau,
            (follow, _) => follow,
        }
    }

    /// How soon a card is tried, the highest first. It changes no result, and the sooner the best one comes, the less has to be tried after it.
    fn promise(&self, card: Card, lying: &Lying, ours: bool) -> i32 {
        let worth = self.points[card as usize];
        match lying.count {
            0 => -i32::from(card),
            _ if self.beats(card, lying.best) => 100 + if lying.count == 3 { worth } else { -i32::from(card) },
            _ if self.ours[lying.by] == ours => 40 + worth,
            _ => -worth,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bot;

    /// Cards as RULES.md writes them: E G H S, then A 10 K O U 9 8 7.
    fn card(name: &str) -> Card {
        let rank = ["7", "8", "9", "U", "O", "K", "10", "A"].iter().position(|rank| *rank == &name[1..]).expect("a rank");
        ("EGHS".find(&name[..1]).expect("a suit") * 8 + rank) as Card
    }

    /// A deal by its seed after these moves: "-" is no or "Weiter", "+" is "Ich spiele", a number the game that is named, and the rest are cards.
    fn after(seed: u64, moves: &str) -> Game {
        let mut game = Game::new(Rules::default(), seed);
        for word in moves.split_whitespace() {
            game.apply(match word {
                "-" => PASS,
                "+" => PLAY,
                _ => word.parse().map_or_else(|_| card(word).into(), |name: usize| NAME + name),
            });
        }
        game
    }

    /// Every turn from this trick on where there is a choice, in deals played by chance in all games there are, and as many played by the careful
    /// player, in which one side has all tricks now and then. Whoever can run away does.
    fn late(deals: u64, from: usize, mut look: impl FnMut(&Game, &mut Rng)) {
        let mut rng = Rng(5);
        for seed in 0..deals {
            let mut game = Game::new(Rules { farbwenz: true, geier: true, ..Rules::default() }, seed);
            while game.phase != Phase::Over {
                if game.phase == Phase::Play && game.trick >= from && game.legal().count_ones() > 1 {
                    look(&game, &mut rng);
                }
                let open: Vec<usize> = (0..ACTIONS).filter(|action| game.legal() >> action & 1 == 1).collect();
                game.apply(match game.called().and_then(|sau| runs_away(&game, sau)) {
                    Some(card) => card.into(),
                    _ if seed % 2 == 0 => bot::choose_carefully(&game, &mut rng),
                    _ if open[0] == PASS && rng.below(4) > 0 => PASS,
                    _ => open[rng.below(open.len())],
                });
            }
        }
    }

    /// The card with which the seat to move could run away.
    fn runs_away(game: &Game, sau: Card) -> Option<Card> {
        let leads = game.phase == Phase::Play && game.on_table == 0 && game.hands[game.turn] & bit(sau) != 0;
        let suit = game.contract?.group(sau) & !bit(sau);
        cards(game.legal() as u32 & suit).next().filter(|_| leads)
    }

    /// How far the declarers come from here with everybody at his best, by the numbers of `ALL`: every line played out in the engine itself.
    fn by_playing(game: &Game) -> i32 {
        if let Some(bill) = game.bill() {
            return match bill.tricks[0] {
                0 => 0,
                8 => ALL,
                _ => bill.points[0] as i32 + 1,
            };
        }
        let reached = cards(game.legal() as u32).map(|card| {
            let mut next = game.clone();
            next.apply(card.into());
            by_playing(&next)
        });
        let best = if game.declares(game.turn) { reached.max() } else { reached.min() };
        best.expect("a card is open")
    }

    #[test]
    fn a_deal_is_counted_out_as_by_playing_every_line() {
        let (mut counted, mut without, mut whole, mut ran) = (0, 0, 0, 0);
        late(1_600, 5, |game, _| {
            let mut table = Table::new(game.contract.unwrap());
            table.lay(game);
            for card in cards(game.legal() as u32) {
                let mut next = game.clone();
                next.apply(card.into());
                let reached = by_playing(&next);
                let expected = match reached {
                    0 => (0, 0),
                    ALL => (120, 8),
                    points => (points as u32 - 1, 4),
                };
                assert_eq!(table.after(game, card), expected, "card {card} in {game:?}");
                counted += 1;
                without += i32::from(reached == 0);
                whole += i32::from(reached == ALL);
                ran += i32::from(game.ran_away.is_some());
            }
        });
        assert!(
            counted > 5_000 && without > 20 && whole > 20 && ran > 20,
            "{counted} cards, {without} without a trick, {whole} with all, {ran} after running away"
        );
    }

    #[test]
    fn every_deal_that_fits_is_drawn_and_all_as_often() {
        let (mut positions, mut most) = (0, 0);
        late(60, 5, |game, rng| {
            let unseen = Unseen::new(game);
            // By trying all: the first of the three takes any cards of the unseen, the second any of the rest.
            let [a, b, c] = unseen.others.map(|seat| (game.may_hold(game.turn, seat), game.hands[seat].count_ones()));
            let mut all = std::collections::HashMap::new();
            for first in chosen(unseen.cards, a.1) {
                for second in chosen(unseen.cards & !first, b.1) {
                    let third = unseen.cards & !first & !second;
                    if first & !a.0 == 0 && second & !b.0 == 0 && third & !c.0 == 0 {
                        all.insert([first, second, third], 0);
                    }
                }
            }
            assert_eq!(unseen.hands.last().unwrap().0, all.len());
            assert!(all.contains_key(&unseen.others.map(|seat| game.hands[seat])), "the deal itself is one of them");
            for _ in 0..60 * all.len() {
                let hands = unseen.draw(rng);
                assert_eq!(hands[game.turn], game.hands[game.turn]);
                *all.get_mut(&unseen.others.map(|seat| hands[seat])).expect("only deals that fit") += 1;
            }
            assert!(all.values().all(|times| (15..=110).contains(times)), "{:?}", all.values().collect::<Vec<_>>());
            positions += 1;
            most = most.max(all.len());
        });
        assert!(positions > 100 && most > 300, "{positions} positions with up to {most} deals");
    }

    /// R38.
    #[test]
    fn what_a_seat_cannot_know_has_no_part_in_its_card() {
        let (mut changed, mut worlds) = (0, 0);
        late(500, FROM, |game, rng| {
            let open: Vec<Card> = cards(game.legal() as u32).collect();
            let card = open[rng.below(open.len())];
            let better = counted(game, card);
            assert!(open.contains(&better));
            changed += i32::from(better != card);
            let Some(world) = game.with_hands(Unseen::new(game).draw(rng)) else { return };
            assert_eq!(counted(&world, card), better, "card {card} in {game:?}");
            worlds += 1;
        });
        assert!(changed > 300 && worlds > 1_000, "{changed} cards changed, {worlds} worlds");
    }

    #[test]
    fn the_first_tricks_and_a_single_card_are_left_as_they_are() {
        let mut early = 0;
        late(100, 0, |game, _| {
            if game.trick < FROM {
                assert!(cards(game.legal() as u32).all(|card| counted(game, card) == card));
                early += 1;
            }
        });
        assert!(early > 500);
        let game = after(
            9_000_000_000_056,
            "- + - - 3 - - - - SA - - - - GU S8 S7 HA H7 HK H8 GK G8 GA GO SO S10 H9 S9 E9 EA E7 E8 EU H10 HU SU G10 EO HO G9 G7",
        );
        assert_eq!(cards(game.legal() as u32).collect::<Vec<_>>(), [card("E10")]);
        assert_eq!(counted(&game, card("E10")), card("E10"));
    }

    /// Cards of a network that lost a deal, or gave points away: whoever counts finds a better one.
    #[test]
    fn whoever_counts_wins_what_the_network_lost() {
        for (seed, moves, network, better) in [
            // A Wenz with EU G10 G7 to lead, while two Unter are out: first they are drawn.
            (56, "- + - - 3 - - - - SA - - - - GU S8 S7 HA H7 HK H8 GK G8 GA GO SO S10 H9 S9 E9 EA E7 E8", "G10", "EU"),
            // A Solo with HU H7 G7, last in a trick of 4 points: the G7 is its only loser, and goes.
            (973, "+ - - - 11 - - - - HO - - - - H9 E9 H8 GO HK E8 GU EU SO G10 GA S7 SA SK HA SU EO S10 EA EK G8 E7", "H7", "G7"),
            // A Wenz with a trump and the SO: a trick without points is not worth the trump.
            (130, "- + - - 3 - - - - HA - - - - GU H10 H9 EU E8 S9 G9 SA S8 E7 S7 E10 EA EO EK G8 GO GA G7 H8", "SU", "SO"),
        ] {
            let game = after(9_000_000_000_000 + seed, moves);
            assert_eq!(counted(&game, card(network)), card(better), "deal {seed}");
            assert_eq!(counted(&game, card(better)), card(better), "deal {seed}");
        }
        // Last in a trick that the other side has, with SA SK S7, where the payment is the same whatever he plays: not the Sau.
        let game = after(9_000_000_000_203, "- + - - 0 - - - - GA - - - - H10 G9 G7 H7 HU H8 GU G8 E7 SO G10 EA E8 E9 HK SU S8 EU HA E10 EK S10");
        assert_ne!(counted(&game, card("SA")), card("SA"));
    }
}

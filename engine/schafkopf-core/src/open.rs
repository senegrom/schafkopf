//! With open cards: what a card comes to if from there on everybody plays his best and sees all four hands. It is counted out and not guessed. The
//! last tricks at the table rest on it (`endgame`), and so does whoever looks back on a deal that is over, from its first card on (`reached`).

use std::cmp::Reverse;

use crate::cards::*;
use crate::game::*;
use crate::rules::*;

/// What a card comes to for the declarers. Of the tricks only none and all of them are told from the rest, which stand here as 4.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Reached {
    pub card: Card,
    pub points: u32,
    pub tricks: u8,
}

/// The table for a whole deal has room for so many positions, as a power of two: two megabytes. A small one gives the same and takes longer.
const ROOM: u32 = 18;

/// What each open card of the seat to move comes to; none where no card is to be played, or where that takes more than `most` positions in which
/// somebody has to play one.
pub fn reached(game: &Game, most: u32) -> Option<Vec<Reached>> {
    Table::new(game.contract?, ROOM, most).each(game)
}

/// What has happened in a deal so far, as bits beside the seat that leads, as far as it counts for the rest: the called suit has been led, by the
/// holder of its Sau low; and the declarers, or the others, have a trick.
const SOUGHT: u8 = 4;
const RAN: u8 = 8;
const OURS: u8 = 16;
const THEIRS: u8 = 32;

/// How far a deal goes for the declarers: 0 without a trick, 122 with all of them, and else one more than their points.
const ALL: i32 = 122;

/// From these numbers on more is paid: for the first trick, for getting out of Schneider, for winning, for the Schneider of the others, and for all the
/// tricks. A Tout is paid for all of them alone.
const STEPS: [i32; 5] = [1, 32, 62, 92, ALL];
/// So many steps there are at most, and before the first one.
pub(crate) const STAGES: usize = STEPS.len() + 1;

/// How many of its steps a card is known to come to, as far as that has been asked.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(crate) struct Comes {
    pub(crate) least: usize,
    pub(crate) most: usize,
}

/// Cards of one kind that follow one another and are worth the same: the four Ober, or the 9, 8 and 7 of a suit. Which of them are left counts only for who
/// has the higher ones.
#[derive(Clone, Copy, Default)]
struct Run {
    first: usize,
    /// As many bits as there are cards.
    all: usize,
    /// For each set of them the highest cards of the same players in the same order.
    as_good: [u32; 16],
}

impl Run {
    fn deal_out(&mut self, hands: &[u32; 4]) {
        let first = self.first;
        let whose: [_; 4] = std::array::from_fn(|at| (0..4).find(|seat| hands[*seat] >> first >> at & 1 == 1));
        self.as_good = std::array::from_fn(|left| {
            let (mut good, mut next) = (0, 0);
            for at in (0..4).filter(|at| left & self.all & 1 << at != 0) {
                // The next card down of the same player, at the latest this one itself.
                while whose[next] != whose[at] {
                    next += 1;
                }
                good |= 1 << (first + next);
                next += 1;
            }
            good
        });
    }
}

/// The points and the tricks of such a number.
fn told(value: i32) -> (u32, u8) {
    match value {
        0 => (0, 0),
        ALL => (120, 8),
        points => (points as u32 - 1, 4),
    }
}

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

/// Where the counting begins: the cards that are left in the four hands, what lies on the table, what has happened, and what the declarers have.
#[derive(Clone, Copy)]
pub(crate) struct Start {
    left: u32,
    lying: Lying,
    marks: u8,
    before: i32,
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

/// One deal with all four hands open. Its cards have numbers of their own: the trumps from the highest down, then suit by suit, so that a card
/// beats every one of its own kind that has a higher number.
pub(crate) struct Table {
    /// The number of each card, and the card of each number.
    number: [Card; 32],
    order: [Card; 32],
    points: [i32; 32],
    /// The cards that are worth something, the richest first.
    rich: [(i32, u32); 5],
    /// The cards that follow each card.
    kind: [u32; 32],
    trumps: u32,
    sau: u32,
    /// What is paid in this game, by the numbers of `STEPS`, and how many of these steps the last card has come to.
    steps: &'static [i32],
    guess: usize,
    /// The four hands as they are when the counting begins, and which seats are the declarers'.
    hands: [u32; 4],
    ours: [bool; 4],
    /// The runs of cards that follow one another and are worth the same, and the cards that are in none.
    runs: [Run; 6],
    single: u32,
    deal: u8,
    known: Vec<Known>,
    /// How far a number is shifted to be a place among those.
    shift: u32,
    /// How many positions have been looked at, and how many may be. Beyond that whatever is said here is wrong, and soon said.
    looked: u32,
    limit: u32,
    /// For each number of tricks that are left, when each card was the last to settle a position by being led.
    settled: [[i32; 32]; 9],
}

impl Table {
    pub(crate) fn new(contract: Contract, room: u32, limit: u32) -> Table {
        // How far down a card stands. Its number is how many stand above it: the library's way to sort them would take 5 kB of the page's module.
        let depth: [i32; 32] = std::array::from_fn(|card| {
            let kind = if contract.trumps() & bit(card as Card) != 0 { 0 } else { 1 + card as i32 / 8 };
            100 * kind - i32::from(contract.power(card as Card))
        });
        let number = depth.map(|own| depth.iter().filter(|other| **other < own).count() as Card);
        let mut order = [0; 32];
        for (card, number) in number.iter().enumerate() {
            order[*number as usize] = card as Card;
        }
        let mut table = Table {
            number,
            order,
            points: order.map(|card| i32::from(points(card))),
            rich: [(0, 0); 5],
            kind: [0; 32],
            trumps: 0,
            sau: 0,
            steps: if contract.tout { &STEPS[4..] } else { &STEPS },
            guess: 2,
            hands: [0; 4],
            ours: [false; 4],
            runs: [Run::default(); 6],
            single: 0,
            deal: 0,
            known: vec![Known::default(); 1 << room],
            shift: 32 - room,
            looked: 0,
            limit,
            settled: [[0; 32]; 9],
        };
        table.rich = [11, 10, 4, 3, 2].map(|worth| (worth, (0..32).filter(|at| table.points[*at as usize] == worth).map(bit).sum()));
        table.kind = order.map(|card| table.numbered(contract.group(card)));
        table.trumps = table.numbered(contract.trumps());
        table.sau = match contract.kind {
            Kind::Ruf(suit) => table.numbered(bit(suit * 8 + SAU)),
            _ => 0,
        };
        let (mut at, mut run) = (0, 0);
        while at < 32 {
            let is_same = |other: &usize| table.points[*other] == table.points[at] && table.kind[*other] == table.kind[at];
            let wide = (at..32).take_while(is_same).count();
            if wide > 1 {
                table.runs[run] = Run { first: at, all: (1 << wide) - 1, ..Run::default() };
                run += 1;
            } else {
                table.single |= 1 << at;
            }
            at += wide;
        }
        table
    }

    fn numbered(&self, set: u32) -> u32 {
        cards(set).map(|card| bit(self.number[card as usize])).sum()
    }

    /// Lays the hands of a deal open. What is known of one deal is of no use for another, so each has a number of its own, from 1 on, by which it can be
    /// laid once more.
    pub(crate) fn lay(&mut self, deal: &Game, number: u8) -> Start {
        self.hands = deal.hands.map(|hand| self.numbered(hand));
        self.ours = std::array::from_fn(|seat| deal.declares(seat));
        self.deal = number;
        for run in &mut self.runs {
            run.deal_out(&self.hands);
        }
        let of = |ours: bool| (0..4).filter(move |seat| deal.declares(*seat) == ours);
        let (has, others_have) = (of(true).any(|seat| deal.won[seat] > 0), of(false).any(|seat| deal.won[seat] > 0));
        let marks = [(deal.sought, SOUGHT), (deal.ran_away.is_some(), RAN), (has, OURS), (others_have, THEIRS)];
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
        Start {
            left: self.hands.iter().sum(),
            lying,
            marks: marks.into_iter().filter(|(is_so, _)| *is_so).map(|(_, mark)| mark).sum(),
            before: taken as i32 + i32::from(has),
        }
    }

    /// Whether that was too much, and what was said last is worth nothing.
    pub(crate) fn is_over(&self) -> bool {
        self.looked > self.limit
    }

    /// From now on so many more positions may be looked at.
    pub(crate) fn allow(&mut self, more: u32) {
        self.limit = self.looked.saturating_add(more);
    }

    #[cfg(test)]
    pub(crate) fn looked(&self) -> u32 {
        self.looked
    }

    /// Nothing asked yet.
    pub(crate) fn unknown(&self) -> Comes {
        Comes { least: 0, most: self.steps.len() }
    }

    /// Asks whether the declarers come to this step, from 1 on, if the seat to move plays this card, and from then on everybody at his best. So narrow a
    /// question is settled much sooner than the one how far they come.
    pub(crate) fn ask(&mut self, start: Start, card: Card, step: usize, comes: &mut Comes) {
        let Start { left, lying, marks, before } = start;
        let high = self.steps[step - 1] - before;
        if high <= 0 || self.play(left, lying, marks, self.number[card as usize], high - 1, high) >= high {
            comes.least = comes.least.max(step);
        } else {
            comes.most = comes.most.min(step - 1);
        }
    }

    /// Asks on until it is known to how many steps they come. What the last card has come to is a good first guess.
    pub(crate) fn settle(&mut self, start: Start, card: Card, comes: &mut Comes) -> usize {
        while comes.least < comes.most {
            let step = self.guess.clamp(comes.least + 1, comes.most);
            self.ask(start, card, step, comes);
            self.guess = if comes.least == step { step + 1 } else { step - 1 };
        }
        self.guess = comes.least;
        comes.least
    }

    /// The fewest points and tricks with which the declarers come to so many steps. Whatever is between them and the next step is paid the same.
    pub(crate) fn at_least(&self, steps: usize) -> (u32, u8) {
        told(if steps == 0 { 0 } else { self.steps[steps - 1] })
    }

    /// The same for every open card, or none if it takes too long.
    fn each(&mut self, deal: &Game) -> Option<Vec<Reached>> {
        if deal.phase != Phase::Play {
            return None;
        }
        let start = self.lay(deal, 1);
        let hand = self.hands[deal.turn];
        let elsewhere = start.left & !hand | start.lying.cards;
        let (mut all, mut before) = (vec![], None);
        for card in cards(self.open(hand, start.lying.follow, start.marks)) {
            // What the card before it comes to is a good first guess.
            let value = match before {
                Some((other, value)) if self.are_alike(other, card, elsewhere) => value,
                _ => self.exactly(start, card, before.map_or(ALL / 2, |(_, value)| value)),
            };
            if self.looked > self.limit {
                return None;
            }
            let (points, tricks) = told(start.before + value);
            all.push(Reached { card: self.order[card as usize], points, tricks });
            before = Some((card, value));
        }
        Some(all)
    }

    /// What the declarers still get with this card. It is only ever asked whether that is less than some number, from a first guess on, and each
    /// answer brings the next question closer. So narrow a question is settled much sooner than the one how much it is.
    fn exactly(&mut self, start: Start, card: Card, guess: i32) -> i32 {
        let Start { left, lying, marks, .. } = start;
        let (mut least, mut most, mut value) = (0, ALL, guess);
        while least < most {
            let high = value.max(least + 1);
            value = self.play(left, lying, marks, card, high - 1, high);
            if value < high {
                most = value;
            } else {
                least = value;
            }
        }
        value
    }

    /// What the declarers still get from the start of a trick, by the numbers of `ALL`. As long as that is above `low` and below `high` it is exact;
    /// otherwise it is only on the right side of them.
    fn lead(&mut self, left: u32, marks: u8, mut low: i32, mut high: i32) -> i32 {
        // Who has no trick yet gets one more for the first; and so does whoever leaves none to the others, once all is played.
        let (first, last) = (i32::from(marks & OURS == 0), i32::from(marks & THEIRS == 0));
        match left.count_ones() {
            0 => return last,
            4 => return self.last_trick(left, usize::from(marks & 3)).map_or(0, |points| points + first + last),
            _ => {}
        }
        let all = self.richest(left, 32);
        let (mut least, mut most) = (0, all + first + last);
        if most <= low {
            return most;
        }
        let (holder, sure) = self.sure(left, usize::from(marks & 3));
        if sure != 0 {
            // Into the tricks that are not taken with these the other side gets the richest of the other cards, at most.
            let others = left.count_ones() - 4 * sure.count_ones();
            let theirs = self.richest(left & !sure, others);
            if self.ours[holder] {
                least = all - theirs + first + if others == 0 { last } else { 0 };
            } else {
                most = theirs + if others == 0 { 0 } else { first };
            }
        }
        // One and the same comes of all positions in which the cards that are left are as good.
        let left_as_good = self.as_good(left);
        let at = (left_as_good.wrapping_mul(0x9e37_79b1) ^ u32::from(marks).wrapping_mul(0x85eb_ca77)) >> self.shift;
        let is_same = |known: &Known| (known.left, known.marks, known.deal) == (left_as_good, marks, self.deal);
        let fresh = Known { left: left_as_good, marks, deal: self.deal, least: least as u8, most: most as u8 };
        let mut known = Some(self.known[at as usize]).filter(is_same).unwrap_or(fresh);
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

    /// The highest cards of the same players that beat the same others and are worth as much as these.
    fn as_good(&self, left: u32) -> u32 {
        self.runs.iter().fold(left & self.single, |good, run| good | run.as_good[left as usize >> run.first & run.all])
    }

    /// The points of the last trick if the declarers take it. In it nobody has a choice.
    fn last_trick(&self, left: u32, leader: usize) -> Option<i32> {
        let mut lying = Lying { turn: leader, ..Lying::default() };
        for _ in 0..4 {
            lying = self.laid(lying, (self.hands[lying.turn] & left).trailing_zeros() as Card);
        }
        self.ours[lying.by].then_some(lying.points)
    }

    /// The same in the middle of a trick: whoever has the turn tries his cards, the best for his side first.
    fn follow(&mut self, left: u32, lying: Lying, marks: u8, mut low: i32, mut high: i32) -> i32 {
        self.looked += 1;
        if self.looked > self.limit {
            return 0;
        }
        let (hand, ours, tricks) = (self.hands[lying.turn] & left, self.ours[lying.turn], left.count_ones() as usize / 4);
        let elsewhere = left & !hand | lying.cards;
        let (mut tried, mut count, mut before) = ([(Reverse(0), 0); 8], 0, None);
        for card in cards(self.open(hand, lying.follow, marks)) {
            // Of cards that come to the same one stands for all. Of those that are led the one comes first that was the last to settle a position.
            if !before.replace(card).is_some_and(|other| self.are_alike(other, card, elsewhere)) {
                let promise = if lying.count == 0 { self.settled[tricks][card as usize] } else { self.promise(card, &lying, ours) };
                tried[count] = (Reverse(promise), card);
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
                if lying.count == 0 {
                    self.settled[tricks][*card as usize] = self.looked as i32;
                }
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

    /// Whether these two cards of a hand, the higher one first, come to the same: they are worth as much, and nobody else has one between them.
    fn are_alike(&self, one: Card, other: Card, elsewhere: u32) -> bool {
        let between = (bit(other) - 1) & !((bit(one) << 1) - 1);
        self.kind[one as usize] & bit(other) != 0 && self.points[one as usize] == self.points[other as usize] && elsewhere & between == 0
    }

    /// How soon a card is tried that is added to a trick, the highest first. It changes no result, and the sooner the best one comes, the less has to
    /// be tried after it.
    fn promise(&self, card: Card, lying: &Lying, ours: bool) -> i32 {
        let worth = self.points[card as usize];
        if self.beats(card, lying.best) {
            100 + if lying.count == 3 { worth } else { -i32::from(card) }
        } else if self.ours[lying.by] == ours {
            40 + worth
        } else {
            -worth
        }
    }

    /// Before a trick: who holds the highest trumps, down to the first that somebody else has, and which cards those are. Each of them takes a trick,
    /// whatever anybody does. If he leads, and draws the last trump of the other side with them, so does each highest card of a plain suit, and these
    /// are added: the called Sau too, before the others of her suit. His partner may have to trump one of them, but only with nothing left but
    /// trumps, or that Sau beside them, and then he takes all the rest.
    fn sure(&self, left: u32, leader: usize) -> (usize, u32) {
        let trumps = left & self.trumps;
        let highest = trumps.isolate_lowest_one();
        let holder = (0..4).find(|seat| self.hands[*seat] & highest != 0).unwrap_or(leader);
        let hand = self.hands[holder] & left;
        // Of these cards all that are above the first that somebody else has.
        let top = |of: u32| {
            let others = of & !hand;
            of & others.isolate_lowest_one().wrapping_sub(1)
        };
        let mut sure = top(trumps);
        let draws = |seat: usize| self.ours[seat] == self.ours[holder] || (self.hands[seat] & trumps).count_ones() <= sure.count_ones();
        if holder == leader && (0..4).all(draws) {
            let mut plain = hand & !self.trumps;
            while plain != 0 {
                let suit = self.kind[plain.trailing_zeros() as usize];
                sure |= top(left & suit);
                plain &= !suit;
            }
        }
        (holder, sure)
    }

    /// What so many of these cards are worth at most.
    fn richest(&self, set: u32, mut many: u32) -> i32 {
        let mut sum = 0;
        for (worth, those) in self.rich {
            let some = many.min((set & those).count_ones());
            sum += worth * some as i32;
            many -= some;
        }
        sum
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::endgame::tests::{dealt_anew, late};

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

    /// What each open card comes to in the same way, by the points and the tricks of the declarers.
    fn all_by_playing(game: &Game) -> Vec<(Card, (u32, u8))> {
        let after = |card: Card| {
            let mut next = game.clone();
            next.apply(card.into());
            (card, told(by_playing(&next)))
        };
        cards(game.legal() as u32).map(after).collect()
    }

    /// To how many of the steps of the payment this comes in such a game.
    fn steps_of(game: &Game, (points, tricks): (u32, u8)) -> usize {
        let all: &[(u32, u8)] = &[(0, 1), (31, 1), (61, 1), (91, 1), (120, 8)];
        let steps = if game.contract.unwrap().tout { &all[4..] } else { all };
        steps.iter().filter(|(least, whole)| points >= *least && tricks >= *whole).count()
    }

    /// The same position as if all tricks so far had gone to the declarers, or all to the others.
    fn all_taken(game: &Game, by_declarers: bool) -> Game {
        let taker = (0..4).find(|seat| game.declares(*seat) == by_declarers).expect("each side has a seat");
        let mut deal = game.clone();
        (deal.taken, deal.won) = ([0; 4], [0; 4]);
        (deal.taken[taker], deal.won[taker]) = (game.taken.iter().sum(), game.won.iter().sum());
        deal
    }

    /// In the last three tricks of many deals and in the last two of many more, both ways: all cards of one deal to the point, as for whoever looks
    /// back, and one card after another in several deals of the same cards as far as it is paid, as at the table; also where one side has no trick yet.
    /// The table of the positions has room for no more than four, so that they are taken for one another as soon as anything is wrong with telling them
    /// apart.
    #[test]
    fn a_deal_is_counted_out_as_by_playing_every_line() {
        let (mut counted, mut without, mut whole, mut ran, mut others) = (0, 0, 0, 0, 0);
        for (deals, from) in [(1_600, 5), (12_000, 6)] {
            late(deals, from, |game, rng| {
                let mut table = Table::new(game.contract.unwrap(), 2, u32::MAX);
                let expected = all_by_playing(game);
                let mut all = table.each(game).unwrap();
                all.sort_by_key(|reached| reached.card);
                assert_eq!(all.iter().map(|reached| (reached.card, (reached.points, reached.tricks))).collect::<Vec<_>>(), expected, "{game:?}");
                let same_cards =
                    [Some(game.clone()), Some(all_taken(game, true)), Some(all_taken(game, false)), dealt_anew(game, rng), dealt_anew(game, rng)];
                let deals: Vec<(Game, _)> = same_cards.into_iter().flatten().map(|deal| (deal.clone(), all_by_playing(&deal))).collect();
                // Each is laid again after all the others, and what is known of it by then still holds.
                for (number, (deal, reached)) in deals.iter().enumerate().chain(deals.iter().enumerate()) {
                    let start = table.lay(deal, number as u8 + 2);
                    for (card, reached) in reached {
                        let (mut comes, steps) = (table.unknown(), steps_of(deal, *reached));
                        assert_eq!(
                            told(start.before + table.exactly(start, table.number[*card as usize], ALL / 2)),
                            *reached,
                            "card {card} in {deal:?}"
                        );
                        assert_eq!(
                            (table.settle(start, *card, &mut comes), comes),
                            (steps, Comes { least: steps, most: steps }),
                            "card {card} in {deal:?}"
                        );
                        // Whatever is asked by itself only narrows what is known.
                        let (step, mut comes) = (1 + rng.below(table.steps.len()), table.unknown());
                        table.ask(start, *card, step, &mut comes);
                        let all = table.unknown().most;
                        assert_eq!(comes, if steps >= step { Comes { least: step, most: all } } else { Comes { least: 0, most: step - 1 } });
                        // And so many steps are paid what the points and tricks are paid.
                        let paid = |(points, tricks)| deal.paid(deal.turn, points, tricks);
                        assert_eq!(paid(table.at_least(steps)), paid(*reached), "card {card} in {deal:?}");
                    }
                    others += i32::from(deal != game);
                }
                for (_, (_, tricks)) in expected {
                    counted += 1;
                    without += i32::from(tricks == 0);
                    whole += i32::from(tricks == 8);
                    ran += i32::from(game.ran_away.is_some());
                }
            });
        }
        assert!(
            counted > 50_000 && without > 200 && whole > 200 && ran > 200 && others > 20_000,
            "{counted} cards, {without} without a trick, {whole} with all, {ran} after running away, {others} other deals"
        );
    }

    /// From the first trick on nobody can play every line out. But a card comes to what the best card of whoever has a choice after it comes to, and
    /// so on down to the tricks in which that can be done.
    #[test]
    fn a_card_comes_to_what_the_best_card_after_it_comes_to() {
        let (mut before, mut steps) = (None::<(Game, Vec<Reached>)>, [0; 8]);
        late(60, 0, |game, _| {
            let large = Table::new(game.contract.unwrap(), ROOM, 1_000_000).each(game);
            let small = Table::new(game.contract.unwrap(), 13, 4_000_000).each(game);
            let Some(all) = large else {
                before = None;
                return;
            };
            assert!(small.is_none_or(|small| small == all), "a small table gives the same in {game:?}");
            if let Some((last, reached)) = before.take().filter(|(last, _)| last.dealt == game.dealt) {
                let card = game.tricks[last.trick].cards[last.turn].unwrap();
                let (points, tricks) = reached.iter().find(|reached| reached.card == card).map(|reached| (reached.points, reached.tricks)).unwrap();
                let far = |reached: &Reached| (reached.tricks, reached.points);
                let best = if game.declares(game.turn) {
                    all.iter().max_by_key(|reached| far(reached))
                } else {
                    all.iter().min_by_key(|reached| far(reached))
                };
                assert_eq!(best.map(|best| (best.points, best.tricks)), Some((points, tricks)), "after {card} in {last:?}");
                steps[last.trick] += 1;
            }
            before = Some((game.clone(), all));
        });
        assert!(steps[..7].iter().all(|times| *times > 60), "{steps:?} from trick to trick");
    }

    /// What it says is right or nothing at all, however soon it has to stop; and then it does stop.
    #[test]
    fn whoever_runs_out_of_positions_says_nothing() {
        let (mut none, mut some) = (0, 0);
        late(30, 2, |game, rng| {
            let with = |limit: u32| {
                let mut table = Table::new(game.contract.unwrap(), 13, limit);
                (table.each(game), table.looked)
            };
            let (all, needed) = with(u32::MAX);
            assert_eq!(with(needed), (all.clone(), needed));
            for limit in [0, needed / 2, needed.saturating_sub(1), rng.below(2 * needed as usize + 1) as u32] {
                let (reached, looked) = with(limit);
                assert_eq!(reached, all.clone().filter(|_| limit >= needed), "{limit} of {needed}");
                assert!(looked < limit + 500, "{looked} positions, and {limit} were allowed");
                none += i32::from(limit < needed);
                some += i32::from(limit >= needed);
            }
        });
        assert!(none > 100 && some > 100, "{none} times none, {some} times some");
    }

    /// Whoever looks back at a deal waits for this. If the number grows, a phone takes so much longer.
    #[test]
    fn a_whole_deal_is_counted_out_from_its_first_card_with_so_many_positions() {
        let (mut looked, mut positions) = (0, 0);
        late(40, 0, |game, _| {
            if game.trick == 0 && game.on_table == 0 {
                let mut table = Table::new(game.contract.unwrap(), ROOM, 20_000_000);
                assert!(table.each(game).is_some());
                looked += table.looked;
                positions += 1;
            }
        });
        assert!(positions > 20 && looked < 27_000_000, "{looked} positions for {positions} first cards");
    }

    #[test]
    fn where_no_card_is_to_be_played_nothing_is_counted() {
        let (mut game, mut rng, mut played) = (Game::new(Rules::default(), 5), Rng(5), 0);
        while game.phase != Phase::Over {
            let is_counted = reached(&game, 20_000_000).is_some();
            assert_eq!(is_counted, game.phase == Phase::Play, "{game:?}");
            played += i32::from(is_counted);
            game.apply(crate::bot::choose_carefully(&game, &mut rng));
        }
        assert_eq!((played, reached(&game, 20_000_000)), (32, None));
    }
}

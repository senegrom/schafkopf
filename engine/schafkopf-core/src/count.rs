//! A card counted out by nothing else than what is paid, from some trick on, with as much effort as one likes, and with a guess at who holds which card
//! if one has it. So play the strong opponents of the page and its tips, and so does the training.

use std::cmp::Reverse;

use crate::cards::*;
use crate::endgame::Unseen;
use crate::game::*;
use crate::observe::CARDS;
use crate::open::{Comes, Table, STAGES};

/// From which trick on, counted from 0, and over how many deals; at most `MOST`, as the table of positions tells no more of them apart. Some cards take a
/// hundred times as long as others, so there is an end once so many `positions` have been looked at: for half of them deals are laid open, as many as
/// come to an end, and for the other half it is found out what is still to be known of these. That is the same on every machine, and with it the card
/// that comes of it, as it would not be with a time. `sure`: that another card is paid more has to be more than chance, and else the first one stands.
#[derive(Clone, Copy)]
pub struct Effort {
    pub from: usize,
    pub deals: usize,
    pub positions: u32,
    pub sure: bool,
}

pub const MOST: usize = 200;
/// What the engine on the page itself counts for a network that says who holds which card, where the one in the worker does not come: from the fourth
/// trick on, which a slow phone counts out in a moment too. Another card that leads over so few deals often does so by chance, and so more of them decide.
const AT_THE_TABLE: Effort = Effort { from: 3, deals: 16, positions: 500_000, sure: false };
const TO_BE_SURE: Effort = Effort { deals: 64, sure: true, ..AT_THE_TABLE };
/// Fewer deals than that say nothing.
const TOO_FEW: i32 = 4;
/// What another card has to be paid more than the first in one of them on average.
const MORE: i32 = 2;
/// So many deals are looked at for each that is counted out, as some do not fit; and so many where the likelier ones are taken.
const LOOKS: usize = 8;
const LOOKS_BY_ODDS: usize = 64;
/// The table of the positions has room for so many, as a power of two: a quarter of a megabyte.
const ROOM: u32 = 15;

/// Whether the card that is to be played now is one that is counted out.
pub fn is_late(game: &Game, effort: Effort) -> bool {
    game.phase == Phase::Play && game.trick >= effort.from
}

/// The best of `order`, which are the open cards in the order in which a network likes them: the first of them, unless another is paid more over the
/// deals that are drawn; of several the one that the network likes best. `odds` are, for each of the other three from the next to play on and for each
/// card, the logarithm of how likely it is there.
pub fn best(game: &Game, order: &[Card], effort: Effort, odds: Option<&[f32]>) -> Card {
    Counted::of(game, order, effort, odds).and_then(|mut counted| counted.in_place_of(0)).map_or(order[0], |best| order[best])
}

/// The same on the page itself.
pub fn at_the_table(game: &Game, order: &[Card], odds: &[f32]) -> Card {
    let leads = best(game, order, AT_THE_TABLE, Some(odds));
    if leads == order[0] {
        leads
    } else {
        best(game, order, TO_BE_SURE, Some(odds))
    }
}

/// The best card, and the second of the order if it would stand as well, had it come first: for whoever tells of a second choice where the first one
/// stands.
pub fn best_and_second(game: &Game, order: &[Card], effort: Effort, odds: Option<&[f32]>) -> (Card, Option<Card>) {
    let Some(mut counted) = Counted::of(game, order, effort, odds) else { return (order[0], order.get(1).copied()) };
    let best = counted.in_place_of(0).unwrap_or(0);
    (order[best], (best == 0 && counted.in_place_of(1) == Some(1)).then(|| order[1]))
}

/// The same card, and what each of the order is paid on average over the deals that are drawn, for a network that learns from it. It takes longer than to find
/// the card alone, as that has to be known of every one in every deal. None where nothing can be counted, or not in time. What each is paid is the same
/// whether the choice has to be `sure` or not.
pub fn worths(game: &Game, order: &[Card], effort: Effort, odds: Option<&[f32]>) -> Option<(Card, Vec<f32>)> {
    let mut counted = Counted::of(game, order, effort, odds)?;
    for (number, Laid { deal, comes, .. }) in counted.laid.iter_mut().enumerate() {
        let start = counted.table.lay(deal, number as u8 + 1);
        for (card, comes) in order.iter().zip(comes) {
            counted.table.settle(start, *card, comes);
        }
    }
    let best = counted.in_place_of(0)?;
    let paid = |at: usize| counted.laid.iter().map(|laid| laid.times * laid.pays[laid.comes[at].least]).sum::<i32>();
    Some((order[best], (0..order.len()).map(|at| paid(at) as f32 / counted.deals as f32).collect()))
}

/// How much less a card is paid on average than another over so many deals, and the error of that; and in how much of them it is paid less, and more.
#[derive(Clone, Copy, PartialEq, Debug)]
pub struct Apart {
    pub less: f32,
    pub error: f32,
    pub worse: f32,
    pub better: f32,
    pub deals: i32,
}

/// How much less each of the others is paid than the first of `order`, for whoever asks what a card has cost him. The deals for it are drawn anew. For the
/// first card was often chosen as it leads over those that `best` draws, and there its lead is told as larger than it is; if it leads at all. None before the
/// time of counting, and where hardly any of the deals comes to an end.
pub fn apart(game: &Game, order: &[Card], effort: Effort, odds: Option<&[f32]>) -> Option<Vec<Apart>> {
    if !is_late(game, effort) {
        return None;
    }
    let Paid { laid, as_many } = Paid::of(Drawing::anew(game), order, effort, odds)?;
    let deals: i32 = laid.iter().map(|(_, times, _)| times).sum();
    let apart = |at: usize| {
        let mut lead = Lead::default();
        laid.iter().for_each(|(_, times, paid)| lead.add(paid[0] - paid[at], *times));
        let part = |is: fn(i32, i32) -> bool| {
            laid.iter().filter(|(.., paid)| is(paid[at], paid[0])).map(|(_, times, _)| times).sum::<i32>() as f32 / deals as f32
        };
        Apart { worse: part(|own, first| own < first), better: part(|own, first| own > first), ..lead.on_average(deals, as_many) }
    };
    (deals >= TOO_FEW).then(|| (1..order.len()).map(apart).collect())
}

/// Something that may be so of the cards that a player has not seen: one of the others has this card; or he has none of this suit, or of the trumps, for which
/// there is no suit.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Case {
    Has(usize, Card),
    Lacks(usize, Option<u8>),
}

impl Case {
    fn is_so(self, deal: &Game) -> bool {
        let trumps = deal.contract.map_or(0, |contract| contract.trumps());
        match self {
            Case::Has(seat, card) => deal.hands[seat] & bit(card) != 0,
            Case::Lacks(seat, None) => deal.hands[seat] & trumps == 0,
            Case::Lacks(seat, Some(suit)) => deal.hands[seat] & !trumps & suit_of(suit) == 0,
        }
    }

    /// All that is worth asking here: who has one of the highest trumps that are out, a Sau or a Zehn, and who has none of what there is still out.
    fn all(game: &Game) -> Vec<Case> {
        let Some(contract) = game.contract else { return vec![] };
        let (out, trumps) = (!game.played & !game.hands[game.turn], contract.trumps());
        let mut high: Vec<Card> = cards(out & trumps).collect();
        high.sort_by_key(|card| Reverse(contract.power(*card)));
        let wanted: Vec<Card> = high.into_iter().take(HIGH).chain(cards(out & !trumps).filter(|card| points(*card) >= 10)).collect();
        let suits = (0..4).filter(|suit| out & !trumps & suit_of(*suit) != 0).map(Some);
        let sorts: Vec<Option<u8>> = suits.chain((out & trumps != 0).then_some(None)).collect();
        let of = |seat: usize| wanted.iter().map(move |card| Case::Has(seat, *card)).chain(sorts.iter().map(move |sort| Case::Lacks(seat, *sort)));
        (1..4).flat_map(|step| of((game.turn + step) % 4)).collect()
    }
}

/// So many of the highest trumps that are out may make a case.
const HIGH: usize = 3;
/// What a card has to be paid more in a case, in how many different deals, and in how much of all of them.
const CLEARLY: f64 = 3.0;
const SEEN: usize = 6;
const PART: f64 = 0.04;
/// How many times its own error that has to be where the case is looked for, and where it has to show again.
const TO_BE_FOUND: f64 = 1.5;
const TO_BE_TOLD: f64 = 1.0;

/// The case in which the first of two cards would be paid more on average, though the other one is over all deals: for whoever asks when a card of his would
/// have been the better one after all. It is looked for in so many deals, where among dozens of cases some show by chance, and told only if it shows again in
/// as many others. None before the time of counting, and mostly there is none.
pub fn only_if(game: &Game, pair: [Card; 2], effort: Effort, odds: Option<&[f32]>) -> Option<Case> {
    if !is_late(game, effort) {
        return None;
    }
    let half = Effort { positions: effort.positions / 2, ..effort };
    let drawn = |nth: u64| Paid::of(Drawing::once_more(game, nth), &pair, half, odds);
    let shows = |lead: &(f64, f64), times: f64| lead.0 >= CLEARLY && lead.0 >= times * lead.1;
    let found = drawn(1)?;
    let leads = Case::all(game).into_iter().filter_map(|case| found.lead_if(case).map(|lead| (case, lead)));
    // Of an error of nought in a few deals nothing is known, so it is none that makes a case clearer than another.
    let clear = |lead: &(f64, f64)| lead.0 / lead.1.max(0.5);
    let (case, _) = leads.filter(|(_, lead)| shows(lead, TO_BE_FOUND)).max_by(|(_, one), (_, other)| clear(one).total_cmp(&clear(other)))?;
    drawn(2)?.lead_if(case).is_some_and(|lead| shows(&lead, TO_BE_TOLD)).then_some(case)
}

/// What each card of an order is paid in some deals that are drawn, each with how often it counts, and as many of them as come to an end; and how many that
/// are all as likely would tell as much as all that were drawn.
struct Paid {
    laid: Vec<(Game, i32, Vec<i32>)>,
    as_many: f64,
}

impl Paid {
    fn of(drawing: Drawing, order: &[Card], effort: Effort, odds: Option<&[f32]>) -> Option<Paid> {
        let game = drawing.game;
        let mut table = Table::new(game.contract?, ROOM, effort.positions);
        let (drawn, as_many) = drawing.drawn(effort.deals.clamp(TOO_FEW as usize, MOST), odds);
        let mut laid = vec![];
        for (number, (deal, times)) in drawn.into_iter().enumerate() {
            let start = table.lay(&deal, number as u8 + 1);
            let mut pays = |card: Card| {
                let mut comes = table.unknown();
                let steps = table.settle(start, card, &mut comes);
                let (points, tricks) = table.at_least(steps);
                deal.paid(game.turn, points, tricks)
            };
            let paid = order.iter().map(|card| pays(*card)).collect();
            if table.is_over() {
                break;
            }
            laid.push((deal, times, paid));
        }
        Some(Paid { laid, as_many })
    }

    /// What the first of two cards is paid more in this case, and the error of that. None where hardly any of the deals are of that kind.
    fn lead_if(&self, case: Case) -> Option<(f64, f64)> {
        let all: f64 = self.laid.iter().map(|(_, times, _)| f64::from(*times)).sum();
        let those: Vec<(f64, f64)> = self
            .laid
            .iter()
            .filter(|(deal, ..)| case.is_so(deal))
            .map(|(_, times, paid)| (f64::from(*times), f64::from(paid[0] - paid[1])))
            .collect();
        let weight: f64 = those.iter().map(|(times, _)| times).sum();
        if those.len() < SEEN || weight < PART * all {
            return None;
        }
        let mean = those.iter().map(|(times, more)| times * more).sum::<f64>() / weight;
        // A deal that counts three times is still only one that has been seen.
        let error = those.iter().map(|(times, more)| (times * (more - mean)).powi(2)).sum::<f64>().sqrt() / weight;
        Some((mean, error))
    }
}

/// The eight cards of a suit.
fn suit_of(suit: u8) -> u32 {
    0xff << (8 * suit)
}

/// The deal as the seat to move knows it, if its card is one that is counted out: the cards that it has not seen lie in one of the ways that fit, always
/// in the same one, and nothing tells how they do lie. What is counted in it is the same.
pub fn as_known(game: &Game, effort: Effort) -> Option<Game> {
    if !is_late(game, effort) || game.legal().count_ones() < 2 {
        return None;
    }
    let mut known = Drawing::new(game).fitting(effort.deals * LOOKS_BY_ODDS).next()?;
    // Nor does it tell which four cards the others had first.
    for seat in (0..4).filter(|seat| *seat != game.turn) {
        known.first[seat] = cards(known.dealt[seat]).take(4).map(bit).sum();
    }
    Some(known)
}

/// How likely each card is with each of the three, as logarithms, from the numbers that a network has for them, the next to play first. Only the distances
/// between the three of a card count. None if they are not as many, or no numbers.
pub fn odds(hands: &[f32]) -> Option<Vec<f32>> {
    if hands.len() != 3 * CARDS || !hands.iter().all(|number| number.is_finite()) {
        return None;
    }
    let mut odds = hands.to_vec();
    for card in 0..CARDS {
        let of = [0, 1, 2].map(|step| hands[step * CARDS + card]);
        let most = of.into_iter().fold(f32::NEG_INFINITY, f32::max);
        let all = most + of.iter().map(|number| (number - most).exp()).sum::<f32>().ln();
        for (step, number) in of.iter().enumerate() {
            odds[step * CARDS + card] = number - all;
        }
    }
    Some(odds)
}

/// Deals that fit what the seat to move knows, by chance, but always the same ones in the same position.
struct Drawing<'a> {
    game: &'a Game,
    unseen: Unseen,
    rng: Rng,
}

impl Drawing<'_> {
    fn new(game: &Game) -> Drawing<'_> {
        Drawing { game, unseen: Unseen::new(game), rng: Rng(u64::from(game.played) << 32 | u64::from(game.hands[game.turn])) }
    }

    /// Others than these, and always the same ones as well.
    fn anew(game: &Game) -> Drawing<'_> {
        let first = Drawing::new(game);
        Drawing { rng: Rng(!first.rng.0), ..first }
    }

    /// And others again, for each number.
    fn once_more(game: &Game, nth: u64) -> Drawing<'_> {
        let first = Drawing::new(game);
        Drawing { rng: Rng(first.rng.0 ^ nth.wrapping_mul(0x9e37_79b9_7f4a_7c15)), ..first }
    }

    /// Those that fit among so many.
    fn fitting(&mut self, looks: usize) -> impl Iterator<Item = Game> + '_ {
        (0..looks).filter_map(|_| self.game.with_hands(self.unseen.draw(&mut self.rng)))
    }

    /// So many of them, each with how often it counts: the likelier ones oftener.
    fn deals(self, wanted: usize, odds: Option<&[f32]>) -> Vec<(Game, i32)> {
        self.drawn(wanted, odds).0
    }

    /// The same, and how many deals that are all as likely would tell as much: few, where some are by far the likeliest, however often these count.
    fn drawn(mut self, wanted: usize, odds: Option<&[f32]>) -> (Vec<(Game, i32)>, f64) {
        let Some(odds) = odds else {
            let deals: Vec<_> = self.fitting(wanted * LOOKS).take(wanted).map(|deal| (deal, 1)).collect();
            let many = deals.len() as f64;
            return (deals, many);
        };
        let all: Vec<Game> = self.fitting(wanted * LOOKS_BY_ODDS).collect();
        likely(all, self.game.turn, odds, wanted, &mut self.rng)
    }
}

/// One of the deals that are counted out, and how often it counts.
struct Laid {
    deal: Game,
    times: i32,
    /// Whether the seat to move is one of the declarers in it, and what it is paid for each number of steps that these come to.
    ours: bool,
    pays: [i32; STAGES],
    /// What is known of each card of the order.
    comes: Vec<Comes>,
}

impl Laid {
    /// The most that a card can be paid more than the first, of which all is known.
    fn more(&self, at: usize, first: usize) -> i32 {
        let Comes { least, most } = self.comes[at];
        self.pays[least].max(self.pays[most]) - self.pays[self.comes[first].least]
    }
}

/// What a card is paid more than the first one over all the deals; and the same of the squares, which tells how much of it may be chance.
#[derive(Clone, Copy, Default)]
struct Lead {
    sum: i64,
    squares: i64,
}

impl Lead {
    fn add(&mut self, more: i32, times: i32) {
        let (more, times) = (i64::from(more), i64::from(times));
        self.sum += times * more;
        self.squares += times * more * more;
    }

    /// Whether it is at least one and a half times its own error, over so many deals.
    fn is_sure(&self, deals: i64) -> bool {
        4 * self.sum * self.sum * (deals - 1) >= 9 * (deals * self.squares - self.sum * self.sum)
    }

    /// Over so many deals, which tell no more than `as_many` that are all as likely.
    fn on_average(&self, deals: i32, as_many: f64) -> Apart {
        let of = f64::from(deals);
        let (mean, squares) = (self.sum as f64 / of, self.squares as f64 / of);
        Apart {
            worse: 0.0,
            better: 0.0,
            less: mean as f32,
            error: ((squares - mean * mean).max(0.0) / (as_many.min(of) - 1.0).max(1.0)).sqrt() as f32,
            deals,
        }
    }
}

/// The cards of an order in all these deals, as far as it had to be asked what they come to.
struct Counted<'a> {
    order: &'a [Card],
    table: Table,
    laid: Vec<Laid>,
    /// How many deals these count for.
    deals: i32,
    /// Whether what another card is paid more has to be more than chance.
    sure: bool,
}

impl Counted<'_> {
    fn of<'a>(game: &Game, order: &'a [Card], effort: Effort, odds: Option<&[f32]>) -> Option<Counted<'a>> {
        if order.len() < 2 || !is_late(game, effort) {
            return None;
        }
        let drawn = Drawing::new(game).deals(effort.deals.clamp(TOO_FEW as usize, MOST), odds);
        let mut counted = Counted { order, table: Table::new(game.contract?, ROOM, effort.positions / 2), laid: vec![], deals: 0, sure: effort.sure };
        for (deal, times) in drawn {
            let unknown = counted.table.unknown();
            let mut pays = [0; STAGES];
            for (steps, pays) in pays.iter_mut().enumerate().take(unknown.most + 1) {
                let (points, tricks) = counted.table.at_least(steps);
                *pays = deal.paid(game.turn, points, tricks);
            }
            counted.laid.push(Laid { ours: deal.declares(game.turn), deal, times, pays, comes: vec![unknown; order.len()] });
            counted.compare(counted.laid.len() - 1, 0);
            if counted.table.is_over() {
                counted.laid.pop();
                break;
            }
            counted.deals += times;
        }
        counted.table.allow(effort.positions / 2);
        (counted.deals >= TOO_FEW).then_some(counted)
    }

    /// Finds out what the first card comes to in one of the deals, and of each other card only whether it is worth more: mostly none is, and there is
    /// nothing else to be known of it.
    fn compare(&mut self, number: usize, first: usize) {
        let Laid { deal, ours, comes, .. } = &mut self.laid[number];
        let start = self.table.lay(deal, number as u8 + 1);
        let steps = self.table.settle(start, self.order[first], &mut comes[first]);
        // The declarers are paid more from the next step on, and the others where it does not even come to this one.
        let step = steps + usize::from(*ours);
        for at in (0..self.order.len()).filter(|at| *at != first) {
            if comes[at].least < step && step <= comes[at].most {
                self.table.ask(start, self.order[at], step, &mut comes[at]);
            }
        }
    }

    /// Which card is played in place of this one, if it came first: itself, unless others are paid enough more over all the deals, and then the first of
    /// those that are paid best, if that has to be and is more than chance. A card is only looked at for as long as it can still be that one. None if that
    /// takes too long.
    fn in_place_of(&mut self, first: usize) -> Option<usize> {
        for number in 0..self.laid.len() {
            self.compare(number, first);
        }
        if self.table.is_over() {
            return None;
        }
        let (mut best, mut most) = (first, MORE * self.deals - 1);
        for at in (0..self.order.len()).filter(|at| *at != first) {
            let mut more: i32 = self.laid.iter().map(|laid| laid.times * laid.more(at, first)).sum();
            for number in 0..self.laid.len() {
                if more <= most {
                    break;
                }
                let hoped = self.laid[number].more(at, first);
                let Laid { deal, comes, .. } = &mut self.laid[number];
                let start = self.table.lay(deal, number as u8 + 1);
                self.table.settle(start, self.order[at], &mut comes[at]);
                if self.table.is_over() {
                    return None;
                }
                more += self.laid[number].times * (self.laid[number].more(at, first) - hoped);
            }
            if more > most {
                (best, most) = (at, more);
            }
        }
        Some(if self.sure && !self.lead(best, first).is_sure(i64::from(self.deals)) { first } else { best })
    }

    /// Of a card that has been looked at to the end all is known, as of the first one.
    fn lead(&self, at: usize, first: usize) -> Lead {
        let mut lead = Lead::default();
        self.laid.iter().for_each(|laid| lead.add(laid.more(at, first), laid.times));
        lead
    }
}

/// `wanted` of these deals, each as often as it is likely beside the others; and how many that are all as likely would tell as much.
fn likely(deals: Vec<Game>, seat: usize, odds: &[f32], wanted: usize, rng: &mut Rng) -> (Vec<(Game, i32)>, f64) {
    let weight = |deal: &Game| {
        let of = |step: usize| cards(deal.hands[(seat + 1 + step) % 4]).map(|card| odds[step * 32 + card as usize]).sum::<f32>();
        (0..3).map(of).sum::<f32>()
    };
    let weights: Vec<f32> = deals.iter().map(weight).collect();
    let highest = weights.iter().copied().fold(f32::NEG_INFINITY, f32::max);
    let weights: Vec<f64> = weights.iter().map(|weight| f64::from(weight - highest).exp()).collect();
    let (all, squares) = (weights.iter().sum::<f64>(), weights.iter().map(|weight| weight * weight).sum::<f64>());
    let step = all / wanted as f64;
    // One draw for all, at even distances: every deal comes as often as its weight says, give or take one.
    let (mut next, mut sum, mut out) = (step * (rng.below(1 << 20) as f64 + 0.5) / f64::from(1 << 20), 0.0, vec![]);
    for (deal, weight) in deals.into_iter().zip(weights) {
        sum += weight;
        let mut times = 0;
        while next < sum {
            times += 1;
            next += step;
        }
        if times > 0 {
            out.push((deal, times));
        }
    }
    (out, all * all / squares)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bot;
    use crate::endgame::tests::{dealt_anew, late as every_choice};
    use crate::open::{reached, Reached};
    use crate::rules::Rules;

    /// Every choice of a card from this trick on, in all games there are, with the open cards in the order in which some network may like them.
    fn late(deals: u64, from: usize, mut see: impl FnMut(&Game, &[Card], &mut Rng)) {
        every_choice(deals, from, |game, rng| {
            let mut order: Vec<Card> = cards(game.legal() as u32).collect();
            for i in (1..order.len()).rev() {
                order.swap(i, rng.below(i + 1));
            }
            see(game, &order, rng);
        });
    }

    const USUAL: Effort = Effort { from: 4, deals: 16, positions: u32::MAX, sure: false };

    /// What some network may say of the other hands: now and then it is as good as sure.
    fn read(rng: &mut Rng) -> Vec<f32> {
        let sure = [0.0, 1.0, 4.0, 20.0][rng.below(4)];
        odds(&std::array::from_fn::<f32, 96, _>(|_| sure * rng.below(1_000) as f32 / 1_000.0)).expect("three numbers for each card")
    }

    /// What each card of the order is paid in each of these deals, as often as it counts, with every one of them counted out to the last point.
    fn paid(deals: &[(Game, i32)], order: &[Card]) -> Vec<Vec<i32>> {
        let mut paid = vec![vec![]; order.len()];
        for (deal, times) in deals {
            for Reached { card, points, tricks } in reached(deal, u32::MAX).expect("a card is to be played") {
                let paid = &mut paid[order.iter().position(|other| *other == card).expect("an open one")];
                paid.extend((0..*times).map(|_| deal.paid(deal.turn, points, tricks)));
            }
        }
        paid
    }

    /// What each card is paid on average over these deals.
    fn mean(paid: &[Vec<i32>]) -> Vec<f32> {
        paid.iter().map(|paid| paid.iter().sum::<i32>() as f32 / paid.len() as f32).collect()
    }

    /// Which card goes in place of this one by what they are paid: the first of the best, if it is paid enough more, and, where one has to be sure, by one
    /// and a half times the error of that at least.
    fn in_place_of(first: usize, paid: &[Vec<i32>], sure: bool) -> usize {
        let sums: Vec<i32> = paid.iter().map(|paid| paid.iter().sum()).collect();
        let (deals, most) = (paid[0].len(), *sums.iter().max().unwrap());
        if most < sums[first] + MORE * deals as i32 {
            return first;
        }
        let best = sums.iter().position(|sum| *sum == most).unwrap();
        let more: Vec<f64> = paid[best].iter().zip(&paid[first]).map(|(best, first)| f64::from(best - first)).collect();
        let mean = more.iter().sum::<f64>() / deals as f64;
        let error = (more.iter().map(|more| (more - mean).powi(2)).sum::<f64>() / (deals * (deals - 1)) as f64).sqrt();
        if sure && mean + 1e-9 < 1.5 * error {
            first
        } else {
            best
        }
    }

    /// Only what the choice needs is asked, and it comes to the same as if everything were known.
    #[test]
    fn the_best_card_is_the_one_that_is_paid_most_over_all_the_deals() {
        let (mut stood, mut changed, mut second_fell, mut by_odds, mut by_chance) = (0, 0, 0, 0, 0);
        late(75, 2, |game, order, rng| {
            let (read, sure) = ((rng.below(4) > 0).then(|| read(rng)), rng.below(2) > 0);
            let effort = Effort { from: 2, deals: if game.trick == 2 { 6 } else { 24 }, positions: u32::MAX, sure };
            let deals = Drawing::new(game).deals(effort.deals, read.as_deref());
            let (all, count): (_, i32) = (paid(&deals, order), deals.iter().map(|(_, times)| times).sum());
            let choose = |first| if count < TOO_FEW { first } else { in_place_of(first, &all, sure) };
            let (first, second) = (choose(0), choose(1));
            let expected = (order[first], (first == 0 && second == 1).then(|| order[1]));
            assert_eq!(best_and_second(game, order, effort, read.as_deref()), expected, "{all:?} for {order:?} in {game:?}");
            assert_eq!(best(game, order, effort, read.as_deref()), expected.0);
            assert_eq!(worths(game, order, effort, read.as_deref()), (count >= TOO_FEW).then(|| (expected.0, mean(&all))), "in {game:?}");
            stood += i32::from(first == 0 && second == 1);
            second_fell += i32::from(first == 0 && second != 1);
            changed += i32::from(first != 0);
            by_odds += i32::from(read.is_some());
            by_chance += i32::from(sure && count >= TOO_FEW && first != in_place_of(0, &all, false));
        });
        assert!(
            stood > 300 && changed > 100 && second_fell > 80 && by_odds > 400 && by_chance > 10,
            "{stood} times both stood, {second_fell} times only the first, {changed} times another card went, {by_odds} times by odds, and {by_chance} times \
             its lead may have been chance"
        );
    }

    /// Over deals of its own, and as many of them as come to an end.
    #[test]
    fn cards_are_as_far_apart_as_they_are_paid_over_deals_that_are_drawn_anew() {
        let (mut all, mut fewer, mut none, mut other_deals, mut few) = (0, 0, 0, 0, 0);
        late(60, 2, |game, order, rng| {
            let (read, is_short) = ((rng.below(4) > 0).then(|| read(rng)), rng.below(2) == 0);
            let effort = Effort { from: 2, deals: 24, positions: if is_short { 1 + rng.below(4_000) as u32 } else { u32::MAX }, sure: true };
            let (drawn, as_many) = Drawing::anew(game).drawn(effort.deals, read.as_deref());
            other_deals += i32::from(drawn != Drawing::new(game).deals(effort.deals, read.as_deref()));
            let Some(told) = apart(game, order, effort, read.as_deref()) else {
                assert!(is_short || drawn.iter().map(|(_, times)| times).sum::<i32>() < TOO_FEW, "in {game:?}");
                none += 1;
                return;
            };
            // The first of them, in their order, up to where there was an end to it.
            let (mut count, mut laid) = (0, 0);
            while count < told[0].deals {
                count += drawn[laid].1;
                laid += 1;
            }
            assert!(
                told.len() == order.len() - 1 && count == told[0].deals && count >= TOO_FEW && (is_short || laid == drawn.len()),
                "{laid} deals in {game:?}"
            );
            let paid = paid(&drawn[..laid], order);
            few += i32::from(as_many < f64::from(count) / 2.0);
            for (told, paid_for_it) in told.iter().zip(&paid[1..]) {
                let part =
                    |is: fn(&i32, &i32) -> bool| paid_for_it.iter().zip(&paid[0]).filter(|(own, first)| is(own, first)).count() as f32 / count as f32;
                assert!(
                    (told.worse - part(|own, first| own < first)).abs() < 1e-5 && (told.better - part(|own, first| own > first)).abs() < 1e-5,
                    "{told:?} in {game:?}"
                );
                let less: Vec<f64> = paid[0].iter().zip(paid_for_it).map(|(first, other)| f64::from(first - other)).collect();
                let of = f64::from(count);
                let mean = less.iter().sum::<f64>() / of;
                let error = (less.iter().map(|less| (less - mean).powi(2)).sum::<f64>() / of / (of.min(as_many) - 1.0).max(1.0)).sqrt();
                assert!(
                    (f64::from(told.less) - mean).abs() < 1e-3 && (f64::from(told.error) - error).abs() < 1e-3,
                    "{told:?}, and it is {mean} +- {error} in {game:?}"
                );
            }
            *if laid < drawn.len() { &mut fewer } else { &mut all } += 1;
        });
        assert!(
            all > 300 && fewer > 50 && none > 20 && other_deals > 400 && few > 50,
            "{all} times over all deals, {fewer} times over fewer, {none} times not at all; {other_deals} times over others than the choice, and {few} times over few that are likely"
        );
    }

    /// Held to a thousand deals that nobody has looked at for it, a case that is told is one: there the card is paid more on average, and else less.
    #[test]
    fn a_case_in_which_the_other_card_would_be_better_is_one_in_other_deals_too() {
        let (mut looked, mut told, mut wrong, mut lacks, mut has) = (0, 0, 0, 0, 0);
        late(260, 2, |game, order, rng| {
            let read = (rng.below(4) > 0).then(|| read(rng));
            let effort = Effort { from: 2, deals: 200, positions: u32::MAX, sure: true };
            let Some(apart) = apart(game, order, Effort { deals: 64, ..effort }, read.as_deref()) else { return };
            // The card that costs least of those that cost something.
            let dear = (0..apart.len()).filter(|at| apart[*at].less > 3.0 && apart[*at].less > 1.5 * apart[*at].error);
            let Some(at) = dear.min_by(|one, other| apart[*one].less.total_cmp(&apart[*other].less)) else { return };
            looked += 1;
            let pair = [order[at + 1], order[0]];
            let Some(case) = only_if(game, pair, effort, read.as_deref()) else { return };
            assert!(Case::all(game).contains(&case), "{case:?} in {game:?}");
            *if matches!(case, Case::Has(..)) { &mut has } else { &mut lacks } += 1;
            let (mut so, mut else_) = (vec![], vec![]);
            for nth in 10..15 {
                let Paid { laid, .. } = Paid::of(Drawing::once_more(game, nth), &pair, effort, read.as_deref()).unwrap();
                for (deal, times, paid) in laid {
                    (if case.is_so(&deal) { &mut so } else { &mut else_ }).extend((0..times).map(|_| f64::from(paid[0] - paid[1])));
                }
            }
            let mean = |of: &[f64]| of.iter().sum::<f64>() / of.len().max(1) as f64;
            told += 1;
            wrong += i32::from(mean(&so) <= 0.0 || mean(&else_) >= mean(&so));
        });
        assert!(
            looked > 200 && told > 15 && has > 3 && lacks > 3,
            "{told} cases for {looked} cards, {has} times who has a card, {lacks} times who has none of a suit"
        );
        assert!(20 * wrong <= told, "{wrong} of {told} cases are none in other deals");
    }

    /// The error that is told is the one that there is: what is told over other deals of the same kind lies about as far away as it says.
    #[test]
    fn what_is_told_over_other_deals_is_as_far_away_as_its_error_says() {
        let (mut squares, mut looked) = (0.0, 0);
        late(120, 3, |game, order, rng| {
            let read = (rng.below(3) > 0).then(|| read(rng));
            let effort = Effort { from: 3, deals: 64, positions: u32::MAX, sure: true };
            let (Some(one), Some((_, other))) = (apart(game, order, effort, read.as_deref()), worths(game, order, effort, read.as_deref())) else {
                return;
            };
            let one = one[0];
            if one.error > 0.5 {
                squares += (one.less - (other[0] - other[1])).powi(2) / (2.0 * one.error.powi(2));
                looked += 1;
            }
        });
        let far = squares / looked as f32;
        assert!(looked > 300 && (0.3..1.3).contains(&far), "{far} times the square of the error in {looked} choices");
    }

    /// R38, also of the second choice, of what each card brings, and of the deal that goes to whoever counts elsewhere.
    #[test]
    fn what_a_seat_cannot_know_has_no_part_in_what_is_counted_for_it() {
        let (mut worlds, mut partners, mut changed) = (0, 0, 0);
        late(130, 1, |game, order, rng| {
            let (effort, read) = (Effort { from: 1, deals: 8, positions: 100_000, sure: rng.below(2) > 0 }, read(rng));
            let counted = |game: &Game| {
                let case = only_if(game, [order[1], order[0]], Effort { deals: 40, ..effort }, Some(&read));
                (
                    best_and_second(game, order, effort, Some(&read)),
                    worths(game, order, effort, Some(&read)),
                    apart(game, order, effort, Some(&read)),
                    case,
                )
            };
            let told = |game: &Game| (counted(game), as_known(game, effort));
            let (all, known) = told(game);
            let known = known.expect("some deal fits");
            assert_eq!((known.hands[game.turn], known.first[game.turn], known.legal()), (game.hands[game.turn], game.first[game.turn], game.legal()));
            assert_eq!(told(&known), (all.clone(), Some(known.clone())), "in {game:?}");
            changed += i32::from(all.0 .0 != order[0]);
            let Some(mut world) = dealt_anew(game, rng) else { return };
            // Nor does the seat know which four cards the others had first.
            for seat in (0..4).filter(|seat| *seat != game.turn) {
                world.first[seat] = cards(world.dealt[seat]).skip(4).map(bit).sum();
            }
            assert_eq!(told(&world), (all, Some(known)), "in {game:?}");
            worlds += 1;
            partners += i32::from(world.partner != game.partner);
        });
        assert!(worlds > 600 && partners > 25 && changed > 200, "{worlds} worlds, {partners} with another partner, {changed} cards changed");
    }

    #[test]
    fn nothing_is_counted_before_its_time_or_where_there_is_no_choice() {
        let (mut early, mut single, effort) = (0, 0, Effort { from: 2, deals: 8, positions: u32::MAX, sure: false });
        let mut rng = Rng(3);
        for seed in 0..40 {
            let mut game = Game::new(Rules::default(), seed);
            while game.phase != Phase::Over {
                let open = (0..ACTIONS).filter(|action| game.legal() >> action & 1 == 1).count();
                let is_counted = game.phase == Phase::Play && game.trick >= 2 && open > 1;
                assert_eq!(as_known(&game, effort).is_some(), is_counted, "{game:?}");
                early += i32::from(!is_counted && open > 1);
                single += i32::from(open == 1);
                if game.phase == Phase::Play && !is_counted {
                    let order: Vec<Card> = cards(game.legal() as u32).collect();
                    assert_eq!(best_and_second(&game, &order, effort, None), (order[0], order.get(1).copied()));
                }
                game.apply(bot::choose_carefully(&game, &mut rng));
            }
        }
        assert!(early > 300 && single > 300, "{early} choices before that, {single} moves without one");
    }

    /// The same deals in the same order, only fewer of them; and there is an end to what is asked of these too.
    #[test]
    fn whatever_takes_too_long_is_counted_over_fewer_deals() {
        let (mut fewer, mut all, mut too_few, mut ended, mut each_known, mut each_unknown) = (0, 0, 0, 0, 0, 0);
        late(40, 2, |game, order, rng| {
            let read = read(rng);
            let effort = Effort { from: 2, deals: 24, positions: 2 * (200 + rng.below(20_000) as u32), sure: rng.below(2) > 0 };
            let deals = Drawing::new(game).deals(24, Some(&read));
            let (card, second) = best_and_second(game, order, effort, Some(&read));
            let Some(mut counted) = Counted::of(game, order, effort, Some(&read)) else {
                too_few += 1;
                return assert_eq!((card, second), (order[0], Some(order[1])));
            };
            let laid = counted.laid.len();
            assert!(counted.laid.iter().zip(&deals).all(|(laid, (deal, times))| laid.deal == *deal && laid.times == *times), "{game:?}");
            *if laid < deals.len() { &mut fewer } else { &mut all } += 1;
            let (paid, count): (_, i32) = (paid(&deals[..laid], order), deals[..laid].iter().map(|(_, times)| times).sum());
            assert!(count >= TOO_FEW, "{count} deals say nothing");
            let best = counted.in_place_of(0).expect("the other half was enough");
            assert_eq!((best, order[best]), (in_place_of(0, &paid, effort.sure), card), "{laid} deals in {game:?}");
            // What each card brings is more to ask. It is known of all of them over these very deals, or not said at all.
            match worths(game, order, effort, Some(&read)) {
                None => each_unknown += 1,
                Some(told) => {
                    assert_eq!(told, (card, mean(&paid)), "{laid} deals in {game:?}");
                    each_known += 1;
                }
            }
            // Neither half goes far beyond what it was given, whatever else is asked.
            ended += i32::from((1..order.len()).any(|first| counted.in_place_of(first).is_none()));
            assert!(counted.table.looked() < effort.positions + 1_000, "{} positions for {}", counted.table.looked(), effort.positions);
        });
        assert!(
            fewer > 50 && all > 50 && too_few > 10 && ended > 10 && each_known > 50 && each_unknown > 10,
            "{fewer} times fewer deals, {all} times all of them, {too_few} times too few, {ended} times an end to what was asked of them; {each_known} times \
             it was known what each card brings, {each_unknown} times not"
        );
    }

    /// Whatever is still to be known of the deals once they are laid open, and cannot be found out in time, changes nothing.
    #[test]
    fn what_is_not_known_in_time_is_not_said() {
        let (mut known, mut unknown) = (0, 0);
        late(40, 2, |game, order, rng| {
            let effort = Effort { from: 2, deals: 16, positions: u32::MAX, sure: true };
            let mut counted = Counted::of(game, order, effort, None).expect("so many deals fit");
            let deals: Vec<(Game, i32)> = counted.laid.iter().map(|laid| (laid.deal.clone(), laid.times)).collect();
            counted.table.allow(rng.below(400) as u32);
            match counted.in_place_of(0) {
                None => unknown += 1,
                Some(best) => {
                    assert_eq!(best, in_place_of(0, &paid(&deals, order), true), "in {game:?}");
                    known += 1;
                }
            }
        });
        assert!(known > 100 && unknown > 20, "{known} times known, {unknown} times not");
    }

    #[test]
    fn the_odds_of_each_card_add_up_to_one_and_only_the_differences_count() {
        let hands: Vec<f32> = (0..96).map(|at| (at * 7 % 13) as f32 / 3.0 - 2.0).collect();
        let shifted: Vec<f32> = hands.iter().enumerate().map(|(at, number)| number + (at % 32) as f32).collect();
        assert!([&hands[1..], &[f32::NAN; 96], &[f32::INFINITY; 96]].iter().all(|wrong| odds(wrong).is_none()));
        let odds = [odds(&hands).unwrap(), odds(&shifted).unwrap()];
        for card in 0..32 {
            let sum: f32 = (0..3).map(|step| odds[0][step * 32 + card].exp()).sum();
            assert!((sum - 1.0).abs() < 1e-6, "{sum} for card {card}");
            for step in 0..3 {
                let [one, other] = [0, 1].map(|at| odds[at][step * 32 + card]);
                assert!((one - other).abs() < 1e-5 && (one - odds[0][card] - hands[step * 32 + card] + hands[card]).abs() < 1e-5);
            }
        }
    }

    /// With the effort of the table it chooses the card of the table.
    #[test]
    fn it_counts_as_the_table_does() {
        let (mut first, mut other) = (0, 0);
        late(300, 0, |game, order, _| {
            let card = best(game, order, USUAL, None);
            assert_eq!(card, crate::endgame::counted(game, order), "in {game:?}");
            *if card == order[0] { &mut first } else { &mut other } += 1;
        });
        assert!(first > 3_000 && other > 200, "{first} times the first card, {other} times another");
    }

    /// Who sees nothing more than its own hand and the table has the same answer however the other cards lie; and with everything known it is right.
    #[test]
    fn more_effort_and_better_odds_come_closer_to_what_open_cards_pay() {
        let (mut lost, mut looked) = ([0i64; 5], 0);
        late(250, 4, |game, order, _| {
            let paid: Vec<i64> = paid(&[(game.clone(), 1)], order).into_iter().map(|paid| i64::from(paid[0])).collect();
            let of = |card: Card| paid[order.iter().position(|other| *other == card).unwrap()];
            let most = *paid.iter().max().unwrap();
            // Whoever knows where every card lies draws that deal alone.
            let mut sure = [-50.0f32; 96];
            for step in 0..3 {
                for card in cards(game.hands[(game.turn + 1 + step) % 4]) {
                    sure[step * 32 + card as usize] = 0.0;
                }
            }
            let cards = [
                order[0],
                best(game, order, USUAL, None),
                best(game, order, Effort { deals: 64, ..USUAL }, None),
                best(game, order, USUAL, Some(&sure)),
                best(game, order, Effort { from: 4, ..TO_BE_SURE }, None),
            ];
            for (lost, card) in lost.iter_mut().zip(cards) {
                *lost += most - of(card);
            }
            looked += 1;
        });
        assert!(looked > 1_200, "{looked}");
        assert!(lost[1] * 2 < lost[0] && lost[2] <= lost[1] + lost[1] / 20, "{lost:?} points lost in {looked} choices");
        assert!(lost[3] * 2 < lost[1], "{lost:?}: for whoever knows where the cards lie, as far as such a deal is drawn");
        // The first card is any here, and so another one mostly better. Whoever has to be sure of that finds nearly as many all the same.
        assert!((lost[0] - lost[4]) * 20 > (lost[0] - lost[1]) * 19, "{lost:?}");
    }

    /// The first card is the best over 200 deals here. So whatever takes its place over 16 of them does by chance.
    #[test]
    fn a_card_that_leads_by_chance_alone_takes_no_place_where_one_has_to_be_sure() {
        let (mut looked, mut by_chance, mut sure) = (0, 0, 0);
        late(80, 3, |game, order, rng| {
            let odds = odds(&std::array::from_fn::<f32, 96, _>(|_| rng.below(1_000) as f32 / 500.0)).unwrap();
            let first = best(game, order, Effort { deals: MOST, positions: u32::MAX, ..AT_THE_TABLE }, Some(&odds));
            let order: Vec<Card> = [first].into_iter().chain(order.iter().copied().filter(|card| *card != first)).collect();
            looked += 1;
            by_chance += i32::from(best(game, &order, AT_THE_TABLE, Some(&odds)) != first);
            sure += i32::from(at_the_table(game, &order, &odds) != first);
        });
        assert!(
            looked > 500 && by_chance > 20 && 3 * sure < by_chance,
            "{by_chance} of {looked} fell by chance, and {sure} where one had to be sure"
        );
    }

    /// How much more a card is paid in how many of ten deals.
    #[test]
    fn a_lead_is_sure_from_one_and_a_half_times_its_error_on() {
        let lead = |paid: &[(i32, i32)]| {
            let mut lead = Lead::default();
            paid.iter().for_each(|(more, times)| lead.add(*more, *times));
            lead.is_sure(paid.iter().map(|(_, times)| i64::from(*times)).sum())
        };
        // 40 in one of them is 4 on average, with an error of 4; in two 8 and 5.3; in three 12 and 6.1.
        assert_eq!([1, 2, 3].map(|times| lead(&[(40, times), (0, 10 - times)])), [false, true, true]);
        // Where it is the same in every deal there is no chance in it, and where it loses as much as it wins nothing else.
        assert_eq!([lead(&[(2, 10)]), lead(&[(40, 6), (-40, 4)]), lead(&[(40, 8), (-40, 2)])], [true, false, true]);
    }
}

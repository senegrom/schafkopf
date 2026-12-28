//! The last tricks counted out as at the table (`endgame`), but by nothing else than what is paid, with as much effort as one likes, and if one has it
//! with a guess at who holds which card. For the training, and to find out what more of it would bring.

use crate::cards::*;
use crate::endgame::Unseen;
use crate::game::*;
use crate::open::Table;

/// From which trick on, counted from 0, and over how many deals; at most `MOST`, as the table of positions tells no more of them apart. `sure`: that another
/// card is paid more has to be more than chance, and as long as that is open as many deals are drawn again, up to `AGAIN` times in all.
#[derive(Clone, Copy)]
pub struct Effort {
    pub from: usize,
    pub deals: usize,
    pub sure: bool,
}

pub const MOST: usize = 200;
const AGAIN: usize = 4;
/// What the page takes for a network that says who holds which card: from the fourth trick on, which a slow phone counts out in a moment too. Of the cards that
/// 16 deals alone put in place of the first one in nine was worse than it over 1,200 of them. Where that has to be sure it was one in forty-five, for one or two
/// deals more on average, and all of them together won as much.
pub const AT_THE_TABLE: Effort = Effort { from: 3, deals: 16, sure: true };
/// Fewer deals than that say nothing.
const TOO_FEW: usize = 4;
/// What another card has to be paid more than the first in one of them on average.
const MORE: i64 = 2;
/// So many deals are looked at for each that is counted out, as some do not fit; and so many where the likelier ones are taken.
const LOOKS: usize = 8;
const LOOKS_BY_ODDS: usize = 64;

/// Whether the card that is to be played now is one that is counted out.
pub fn is_late(game: &Game, effort: Effort) -> bool {
    game.phase == Phase::Play && game.trick >= effort.from
}

/// The best of `order`, which are the open cards in the order in which a network likes them: the first of them, unless another is paid more over the
/// deals that are drawn; of several the one that the network likes best. `odds` are, for each of the other three from the next to play on and for each
/// card, the logarithm of how likely it is there.
pub fn best(game: &Game, order: &[Card], effort: Effort, odds: Option<&[f32]>) -> Card {
    if order.len() < 2 || !is_late(game, effort) {
        return order[0];
    }
    let seat = game.turn;
    let mut rng = Rng(u64::from(game.played) << 32 | u64::from(game.hands[seat]));
    let unseen = Unseen::new(game);
    let deals = effort.deals.clamp(TOO_FEW, MOST);
    let room = if game.trick < 4 { 16 } else { 13 };
    let mut table = Table::new(game.contract.expect("a game is played"), room, u32::MAX);
    let (mut leads, mut counted) = (vec![Lead::default(); order.len()], 0);
    for _ in 0..if effort.sure { AGAIN.min(MOST / deals) } else { 1 } {
        for (deal, times) in drawn(game, &unseen, &mut rng, deals, odds) {
            let start = table.lay(&deal);
            let mut paid = |card: Card| {
                let (points, tricks) = table.after(start, card);
                deal.paid(seat, points, tricks)
            };
            let first = paid(order[0]);
            for (lead, card) in leads[1..].iter_mut().zip(&order[1..]) {
                lead.add(paid(*card) - first, times);
            }
            counted += i64::from(times);
        }
        let most = leads.iter().map(|lead| lead.sum).max().expect("two are open");
        if counted < TOO_FEW as i64 || most < MORE * counted {
            break;
        }
        let best = leads.iter().position(|lead| lead.sum == most).expect("one of them");
        if !effort.sure || leads[best].is_sure(counted) {
            return order[best];
        }
    }
    order[0]
}

/// What a card is paid more than the first one over all deals that are drawn; and the same of the squares, which tells how much of it may be chance.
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
}

/// So many deals that fit, each with how often it counts.
fn drawn(game: &Game, unseen: &Unseen, rng: &mut Rng, deals: usize, odds: Option<&[f32]>) -> Vec<(Game, i32)> {
    let looks = deals * if odds.is_some() { LOOKS_BY_ODDS } else { LOOKS };
    let fitting = (0..looks).filter_map(|_| game.with_hands(unseen.draw(rng)));
    match odds {
        None => fitting.take(deals).map(|deal| (deal, 1)).collect(),
        Some(odds) => likely(fitting.collect(), game.turn, odds, deals, rng),
    }
}

/// The odds of a network, whose numbers for each card count beside each other alone: 3 x 32 of them, the next to play first.
pub fn odds(hands: &[f32]) -> Option<Vec<f32>> {
    if hands.len() != 96 || hands.iter().any(|number| !number.is_finite()) {
        return None;
    }
    let mut odds = hands.to_vec();
    for card in 0..32 {
        let most = (0..3).map(|other| hands[other * 32 + card]).fold(f32::NEG_INFINITY, f32::max);
        let all: f32 = (0..3).map(|other| (hands[other * 32 + card] - most).exp()).sum();
        for other in 0..3 {
            odds[other * 32 + card] = hands[other * 32 + card] - most - all.ln();
        }
    }
    Some(odds)
}

/// `wanted` of these deals, each as often as it is likely beside the others.
fn likely(deals: Vec<Game>, seat: usize, odds: &[f32], wanted: usize, rng: &mut Rng) -> Vec<(Game, i32)> {
    let weight = |deal: &Game| {
        let of = |step: usize| cards(deal.hands[(seat + 1 + step) % 4]).map(|card| odds[step * 32 + card as usize]).sum::<f32>();
        (0..3).map(of).sum::<f32>()
    };
    let weights: Vec<f32> = deals.iter().map(weight).collect();
    let highest = weights.iter().copied().fold(f32::NEG_INFINITY, f32::max);
    let weights: Vec<f64> = weights.iter().map(|weight| f64::from(weight - highest).exp()).collect();
    let step = weights.iter().sum::<f64>() / wanted as f64;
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
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bot;
    use crate::rules::Rules;

    /// Every choice of a card from this trick on in some deals of the plain player.
    fn late(deals: u64, from: usize, mut see: impl FnMut(&Game, &[Card], &mut Rng)) {
        let mut rng = Rng(77);
        for seed in 0..deals {
            let mut game = Game::new(Rules::default(), 900_000 + seed);
            while game.phase != Phase::Over {
                if game.phase == Phase::Play && game.trick >= from && game.legal().count_ones() > 1 {
                    let mut order: Vec<Card> = cards(game.legal() as u32).collect();
                    for i in (1..order.len()).rev() {
                        order.swap(i, rng.below(i + 1));
                    }
                    see(&game, &order, &mut rng);
                }
                let action = bot::choose(&game, &mut rng);
                game.apply(action);
            }
        }
    }

    const USUAL: Effort = Effort { from: 4, deals: 16, sure: false };

    /// With the effort of the table it chooses the card of the table.
    #[test]
    fn it_counts_as_the_table_does() {
        let (mut first, mut other) = (0, 0);
        late(300, 0, |game, order, _| {
            let card = best(game, order, USUAL, None);
            assert_eq!(card, crate::endgame::counted(game, order), "in {game:?}");
            *if card == order[0] { &mut first } else { &mut other } += 1;
        });
        assert!(first > 4_000 && other > 400, "{first} times the first card, {other} times another");
    }

    /// Of the three numbers for a card only the distances count, and as odds they add up to one.
    #[test]
    fn the_odds_of_a_card_add_up_to_one() {
        let hands: Vec<f32> = (0..96).map(|at| ((at * 37) % 23) as f32 / 3.0 - 2.0).collect();
        let odds = odds(&hands).unwrap();
        for card in 0..32 {
            let all: f32 = (0..3).map(|other| odds[other * 32 + card].exp()).sum();
            assert!((all - 1.0).abs() < 1e-5);
            assert!((odds[card] - odds[32 + card] - hands[card] + hands[32 + card]).abs() < 1e-5);
        }
        assert!(super::odds(&hands[1..]).is_none() && super::odds(&[f32::NAN; 96]).is_none());
    }

    /// Who sees nothing more than its own hand and the table has the same answer however the other cards lie; and with everything known it is right.
    #[test]
    fn more_effort_and_better_odds_come_closer_to_what_open_cards_pay() {
        let (mut lost, mut looked) = ([0i64; 5], 0);
        late(250, 4, |game, order, _| {
            let mut table = Table::new(game.contract.unwrap(), 13, u32::MAX);
            let start = table.lay(game);
            let paid: Vec<i64> =
                order.iter().map(|card| table.after(start, *card)).map(|(points, tricks)| game.paid(game.turn, points, tricks).into()).collect();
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
                best(game, order, Effort { sure: true, ..USUAL }, None),
            ];
            for (lost, card) in lost.iter_mut().zip(cards) {
                *lost += most - of(card);
            }
            looked += 1;
        });
        assert!(looked > 1_500, "{looked}");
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
            let first = best(game, order, Effort { deals: MOST, sure: false, ..AT_THE_TABLE }, Some(&odds));
            let order: Vec<Card> = [first].into_iter().chain(order.iter().copied().filter(|card| *card != first)).collect();
            looked += 1;
            by_chance += i32::from(best(game, &order, Effort { sure: false, ..AT_THE_TABLE }, Some(&odds)) != first);
            sure += i32::from(best(game, &order, AT_THE_TABLE, Some(&odds)) != first);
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

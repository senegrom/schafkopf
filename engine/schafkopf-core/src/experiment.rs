//! How often counting takes a worse card, by different rules for when another card is taken. Only to measure, and part of nothing.
use std::time::Instant;

use crate::cards::*;
use crate::count::{likely, odds};
use crate::endgame::Unseen;
use crate::game::*;
use crate::open::Table;
use crate::rules::Rules;

struct Position {
    game: Game,
    order: Vec<Card>,
    odds: Vec<f32>,
    now: Card,
}

fn read(text: &str) -> Vec<Position> {
    let mut all = vec![];
    for line in text.lines() {
        let parts: Vec<&str> = line.split('|').collect();
        let ints = |at: usize| parts[at].split(' ').map(|one| one.parse::<usize>().unwrap()).collect::<Vec<_>>();
        let dealt = ints(0);
        let packet = |at: usize| dealt[at..at + 4].iter().map(|card| bit(*card as Card)).sum();
        let mut game = Game::with(Rules::default(), std::array::from_fn(|seat| [packet(8 * seat), packet(8 * seat + 4)]));
        for action in ints(1) {
            game.apply(action);
        }
        let hands: Vec<f32> = parts[3].split(' ').map(|one| one.parse().unwrap()).collect();
        all.push(Position { game, order: ints(2).into_iter().map(|card| card as Card).collect(), odds: odds(&hands).unwrap(), now: ints(4)[0] as Card });
    }
    all
}

type Deals = Vec<(i32, Vec<i32>)>;

/// So many likely deals out of so many that fit, each with how often it counts, and what each card of the order is paid there.
fn batch(position: &Position, unseen: &Unseen, rng: &mut Rng, wanted: usize, looks: usize) -> Deals {
    let game = &position.game;
    let fitting: Vec<Game> = (0..looks).filter_map(|_| game.with_hands(unseen.draw(rng))).collect();
    let drawn = likely(fitting, game.turn, &position.odds, wanted, rng);
    let mut out = vec![];
    for some in drawn.chunks(200) {
        let mut table = Table::new(game.contract.unwrap(), if game.trick < 4 { 16 } else { 13 }, u32::MAX);
        for (deal, times) in some {
            let start = table.lay(deal);
            let paid = position.order.iter().map(|card| {
                let (points, tricks) = table.after(start, *card);
                deal.paid(game.turn, points, tricks)
            });
            out.push((*times, paid.collect()));
        }
    }
    out
}

/// The lead of a card over the first, on average, and its error.
fn lead(deals: &[(i32, Vec<i32>)], card: usize) -> (f64, f64) {
    let n: f64 = deals.iter().map(|(times, _)| f64::from(*times)).sum();
    let mean = deals.iter().map(|(times, paid)| f64::from(times * (paid[card] - paid[0]))).sum::<f64>() / n;
    let spread = deals.iter().map(|(times, paid)| f64::from(*times) * (f64::from(paid[card] - paid[0]) - mean).powi(2)).sum::<f64>() / (n - 1.0).max(1.0);
    (mean, (spread / n).sqrt())
}

fn best(deals: &[(i32, Vec<i32>)]) -> usize {
    let cards = deals[0].1.len();
    let sum = |card: usize| deals.iter().map(|(times, paid)| times * paid[card]).sum::<i32>();
    let most = (0..cards).map(sum).max().unwrap();
    (0..cards).find(|card| sum(*card) == most).unwrap()
}

/// The highest that any other card can still be ahead, by two errors.
fn hope(deals: &[(i32, Vec<i32>)]) -> f64 {
    (1..deals[0].1.len()).map(|card| lead(deals, card)).map(|(mean, error)| mean + 2.0 * error).fold(f64::NEG_INFINITY, f64::max)
}

#[derive(Default, Clone)]
struct Tally {
    changed: usize,
    worse: usize,
    clearly: usize,
    gain: f64,
    lost: f64,
    deals: usize,
}

const NAMES: [&str; 24] = [
    "16, 2 points (now)",
    "16, 2 points and 1 error",
    "16, 2 points and 2 errors",
    "until 2 errors, 64 at most, else the first",
    "until 2 errors, 64 at most, else as it stands",
    "until 1.5 errors, 64 at most, else the first",
    "until 1 error, 64 at most, else the first",
    "until 2 errors, 32 at most, else the first",
    "64, 2 points",
    "64, 2 points and 1 error",
    "64, 2 points and 2 errors",
    "until 2.5 errors, 64 at most, else the first",
    "until 2 errors, 64 at most, else 1 error",
    "64, 0 points",
    "32, 2 points",
    "until 2 errors, 48 at most, else the first",
    "64, 1 point",
    "open both ways, 64 at most, else the first",
    "open both ways, 64 at most, else as it stands",
    "until 1.5 errors, 64 at most, else 1 error",
    "until 1.5 errors, 48 at most, else the first",
    "64, 2 points and 1.5 errors",
    "64, 1 point and 1 error",
    "64, 1 point and 1.5 errors",
];

struct Seen {
    trick: usize,
    same: bool,
    times: (u128, u128),
    /// For each rule: whether another card is taken, what it is worth more, its error, and how many batches it took.
    of: Vec<(bool, f64, f64, usize)>,
}

fn look(number: usize, position: &Position) -> Option<Seen> {
    let game = &position.game;
    let begun = Instant::now();
    let unseen = Unseen::new(game);
    let mut rng = Rng(u64::from(game.played) << 32 | u64::from(game.hands[game.turn]));
    let mut deals = batch(position, &unseen, &mut rng, 16, 1024);
    let one = begun.elapsed().as_micros();
    let mut ends = vec![deals.len()];
    for _ in 0..3 {
        deals.extend(batch(position, &unseen, &mut rng, 16, 1024));
        ends.push(deals.len());
    }
    let four = begun.elapsed().as_micros();
    if deals[..ends[0]].iter().map(|(times, _)| times).sum::<i32>() < 4 {
        return None;
    }
    let mut other = Rng(0x5851_f42d_4c95_7f2d ^ (number as u64) << 7);
    let truth = batch(position, &unseen, &mut other, 1200, 40_000);
    let fixed = |some: &[(i32, Vec<i32>)], points: f64, errors: f64| {
        let card = best(some);
        let (mean, error) = lead(some, card);
        if mean >= points && mean >= errors * error { card } else { 0 }
    };
    // 0 the first card, 1 as it stands, 2 one error, where the last word is still open.
    let until = |errors: f64, batches: usize, open: usize, both: bool| {
        for (at, end) in ends[..batches].iter().enumerate() {
            let some = &deals[..*end];
            let card = best(some);
            let (mean, error) = lead(some, card);
            if mean >= 2.0 && mean >= errors * error {
                return (card, at + 1);
            }
            if mean < 2.0 && (!both || hope(some) < 2.0) {
                return (0, at + 1);
            }
        }
        let some = &deals[..ends[batches - 1]];
        let card = best(some);
        let (mean, error) = lead(some, card);
        (if open == 1 && mean >= 2.0 || open == 2 && mean >= error.max(2.0) { card } else { 0 }, batches)
    };
    let all = &deals[..];
    let choices = [
        (fixed(&deals[..ends[0]], 2.0, 0.0), 1),
        (fixed(&deals[..ends[0]], 2.0, 1.0), 1),
        (fixed(&deals[..ends[0]], 2.0, 2.0), 1),
        until(2.0, 4, 0, false),
        until(2.0, 4, 1, false),
        until(1.5, 4, 0, false),
        until(1.0, 4, 0, false),
        until(2.0, 2, 0, false),
        (fixed(all, 2.0, 0.0), 4),
        (fixed(all, 2.0, 1.0), 4),
        (fixed(all, 2.0, 2.0), 4),
        until(2.5, 4, 0, false),
        until(2.0, 4, 2, false),
        (fixed(all, 0.01, 0.0), 4),
        (fixed(&deals[..ends[1]], 2.0, 0.0), 2),
        until(2.0, 3, 0, false),
        (fixed(all, 1.0, 0.0), 4),
        until(2.0, 4, 0, true),
        until(2.0, 4, 1, true),
        until(1.5, 4, 2, false),
        until(1.5, 3, 0, false),
        (fixed(all, 2.0, 1.5), 4),
        (fixed(all, 1.0, 1.0), 4),
        (fixed(all, 1.0, 1.5), 4),
    ];
    let of = choices.iter().map(|(card, batches)| {
        let (mean, error) = lead(&truth, *card);
        (*card != 0, mean, error, *batches)
    });
    Some(Seen { trick: game.trick, same: position.order[choices[0].0] == position.now, times: (one, four), of: of.collect() })
}

#[test]
fn experiment() {
    let positions = read(include_str!("positions.txt"));
    let workers = std::thread::available_parallelism().map_or(4, |all| all.get());
    let all: Vec<Seen> = std::thread::scope(|scope| {
        let positions = &positions;
        let tasks: Vec<_> = (0..workers)
            .map(|worker| scope.spawn(move || positions.iter().enumerate().filter(|(at, _)| at % workers == worker).filter_map(|(at, one)| look(at, one)).collect::<Vec<_>>()))
            .collect();
        tasks.into_iter().flat_map(|task| task.join().unwrap()).collect()
    });
    let mut ones: Vec<u128> = all.iter().map(|seen| seen.times.0).collect();
    let mut fours: Vec<u128> = all.iter().map(|seen| seen.times.1).collect();
    ones.sort_unstable();
    fours.sort_unstable();
    let at = |some: &[u128], part: f64| some[((some.len() - 1) as f64 * part) as usize];
    println!(
        "{} positions, {} with the card of the page; microseconds for 16 deals: half {} , 99 of 100 {}, at most {}; for 64: {} , {}, {}",
        all.len(),
        all.iter().filter(|seen| seen.same).count(),
        at(&ones, 0.5),
        at(&ones, 0.99),
        at(&ones, 1.0),
        at(&fours, 0.5),
        at(&fours, 0.99),
        at(&fours, 1.0)
    );
    for trick in [None, Some(3), Some(4), Some(5), Some(6)] {
        let some: Vec<&Seen> = all.iter().filter(|seen| trick.is_none_or(|trick| seen.trick == trick)).collect();
        println!("--- {}, {} positions", trick.map_or("all".into(), |trick| format!("trick {}", trick + 1)), some.len());
        for (rule, name) in NAMES.iter().enumerate() {
            let mut tally = Tally::default();
            for seen in &some {
                let (is_other, mean, error, batches) = seen.of[rule];
                tally.deals += 16 * batches;
                if is_other {
                    tally.changed += 1;
                    tally.gain += mean;
                    tally.worse += usize::from(mean < 0.0);
                    tally.lost += (-mean).max(0.0);
                    tally.clearly += usize::from(mean < -2.0 * error);
                }
            }
            let Tally { changed, worse, clearly, gain, lost, deals } = tally;
            let n = some.len().max(1) as f64;
            println!(
                "{name:46} {changed:4} changed, {worse:3} worse ({:4.1} %), {clearly:3} clearly; {:6.2} points a change, {:6.3} a position, {:6.3} lost, {:5.1} deals",
                100.0 * worse as f64 / changed.max(1) as f64,
                gain / changed.max(1) as f64,
                gain / n,
                lost / n,
                deals as f64 / n
            );
        }
    }
}

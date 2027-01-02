//! How often it can be said when a dear card would have been the better one, and whether that is so in other deals.   only <part> <parts> <minutes> <sample>...
use schafkopf_core::count::{apart, held_to, odds, only_if, Case, Effort, Told};
use schafkopf_core::*;
const SCALE: [f32; 8] = [0.0, 0.7, 0.7, 0.7, 0.85, 0.85, 1.0, 1.0];
const NAMES: [&str; 8] = ["7", "8", "9", "U", "O", "K", "10", "A"];
fn main() {
    let args: Vec<String> = std::env::args().collect();
    let [part, parts, minutes] = [1, 2, 3].map(|at| args[at].parse::<usize>().expect("a number"));
    let begun = std::time::Instant::now();
    let lines: Vec<String> = args[4..].iter().flat_map(|file| std::fs::read_to_string(file).expect("the sample").lines().map(str::to_owned).collect::<Vec<_>>()).collect();
    for line in lines.iter().skip(part).step_by(parts) {
        if begun.elapsed().as_secs() > 60 * minutes as u64 {
            break;
        }
        let mut words = line.split(' ');
        let mut next = || words.next().expect("a word");
        let (seed, trick): (&str, usize) = (next(), next().parse().unwrap());
        let mut list = || {
            let many = next().parse().unwrap();
            (0..many).map(|_| next().parse().unwrap()).collect::<Vec<f32>>()
        };
        let (dealt, moves, order, hands) = (list(), list(), list(), list());
        let packet = |at: usize| dealt[at..at + 4].iter().map(|card| bit(*card as Card)).sum();
        let mut game = Game::with(Rules::default(), std::array::from_fn(|seat| [packet(8 * seat), packet(8 * seat + 4)]));
        for action in moves {
            game.apply(action as usize);
        }
        let (order, odds): (Vec<Card>, _) = (order.iter().map(|card| *card as Card).collect(), odds(&hands).expect("three numbers for each card"));
        let effort = Effort { from: 1, deals: 128, positions: 8_000_000, sure: true };
        let Some(all) = apart(&game, &order, effort, Some(&odds)) else { continue };
        for (card, its) in order[1..].iter().zip(all) {
            let costs = its.less * SCALE[trick];
            if costs < 2.0 || its.less < 1.5 * its.error {
                continue;
            }
            let pair = [*card, order[0]];
            let Some(told) = Told::of(&game, pair, 1, 200, 6_000_000, Some(&odds)) else { continue };
            let [worse, same, better] = told.parts();
            let at = std::time::Instant::now();
            let found = only_if(&game, pair, 200, 12_000_000, Some(&odds), 3.0, [1.5, 1.0]);
            let took = at.elapsed().as_millis();
            let mut line = format!("{seed} {trick} costs {costs:.1} worse {worse:.3} same {same:.3} better {better:.3} ms {took}");
            if let Some((case, its)) = found {
                let (so, not) = held_to(&game, pair, case, 5, 20_000_000, Some(&odds));
                let name = |card: Card| format!("{}{}", ["E", "G", "H", "S"][card as usize / 8], NAMES[card as usize % 8]);
                let of = |seat: usize| (seat + 4 - game.turn) % 4;
                let case = match case {
                    Case::Has(seat, card) => format!("has:{}:{}", of(seat), name(card)),
                    Case::Lacks(seat, suit) => format!("lacks:{}:{}", of(seat), suit.map_or("trump".into(), |suit| ["E", "G", "H", "S"][suit as usize].to_string())),
                };
                line += &format!(" | {case} told {:.1}+-{:.1} part {:.2} deals {} | held {:.1}+-{:.1} part {:.2} deals {} else {:.1}", its.more, its.error, its.part, its.deals, so.more, so.error, so.part, so.deals, not.more);
            }
            println!("{line}");
        }
    }
}

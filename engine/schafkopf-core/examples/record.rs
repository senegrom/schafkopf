//! Prints whole deals played by chance, one JSON object a line, for another program to follow and to compare: the two packets of every
//! hand, then every decision with whose turn it was, what was asked, the moves that were open and the one that was played, and in the end
//! what was paid.
//!
//!     cargo run --example record -- <deals> [farbwenz] [geier] [kontra] [declarer-re] [klopfen]
//!
//! Cards are written as in RULES.md, suit then rank; the other moves are pass, play, name:<game>, kontra and knock.

use schafkopf_core::*;

fn card(card: Card) -> String {
    let rank = ["7", "8", "9", "U", "O", "K", "10", "A"][card as usize & 7];
    format!("{}{rank}", &"EGHS"[card as usize / 8..][..1])
}

fn game(name: usize) -> String {
    let suit = |suit: u8| ["E", "G", "H", "S"][suit as usize];
    let contract = Contract::named(name);
    let tout = if contract.tout { "-tout" } else { "" };
    match contract.kind {
        Kind::Ruf(of) => format!("ruf-{}", suit(of)),
        Kind::Farbwenz(of) => format!("farbwenz-{}{tout}", suit(of)),
        Kind::Solo(of) => format!("solo-{}{tout}", suit(of)),
        Kind::Wenz => format!("wenz{tout}"),
        Kind::Geier => format!("geier{tout}"),
        Kind::Sie => unreachable!("a Sie is not named"),
    }
}

fn action(action: usize) -> String {
    match action {
        PASS => "pass".into(),
        PLAY => "play".into(),
        KONTRA => "kontra".into(),
        KNOCK => "knock".into(),
        0..32 => card(action as Card),
        _ => format!("name:{}", game(action - NAME)),
    }
}

fn list(items: impl Iterator<Item = String>) -> String {
    format!("[{}]", items.map(|item| format!("\"{item}\"")).collect::<Vec<_>>().join(","))
}

fn main() {
    let words: Vec<String> = std::env::args().skip(1).collect();
    let deals: u64 = words.first().and_then(|word| word.parse().ok()).expect("how many deals");
    let on = |name: &str| words.iter().any(|word| word == name);
    let known = ["farbwenz", "geier", "kontra", "declarer-re", "klopfen"];
    if let Some(word) = words[1..].iter().find(|word| !known.contains(&word.as_str())) {
        panic!("{word} is none of {known:?}");
    }
    let rules = Rules {
        farbwenz: on("farbwenz"),
        geier: on("geier"),
        kontra: on("kontra"),
        partner_re: !on("declarer-re"),
        klopfen: on("klopfen"),
        ..Rules::default()
    };
    let mut rng = Rng(11);
    for seed in 0..deals {
        let mut game = Game::new(rules, seed);
        let packet = |set: u32| list(cards(set).map(card));
        let hands: Vec<String> =
            game.dealt.iter().zip(game.first).map(|(hand, first)| format!("[{},{}]", packet(first), packet(hand & !first))).collect();
        let mut course = vec![];
        while game.phase != Phase::Over {
            let open: Vec<usize> = (0..ACTIONS).filter(|action| game.legal() >> action & 1 == 1).collect();
            // By chance alone somebody always goes higher; half of the time it passes, so that every game comes up.
            let chosen = if open[0] == PASS && rng.below(2) == 0 { PASS } else { open[rng.below(open.len())] };
            let asked = format!("{:?}", game.phase).to_lowercase();
            course.push(format!("[{},\"{asked}\",{},\"{}\"]", game.turn, list(open.iter().map(|open| action(*open))), action(chosen)));
            game.apply(chosen);
        }
        println!("{{\"seed\":{seed},\"hands\":[{}],\"course\":[{}],\"payment\":{:?}}}", hands.join(","), course.join(","), game.payment);
    }
}

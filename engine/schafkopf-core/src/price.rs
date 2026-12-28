//! What a game with real cards costs, by what those tell who have played it. No deal lies behind it for the engine to look at, so what cannot have been
//! is found here; and what it comes to says the one tariff there is (`bill_for`).

use std::ops::RangeInclusive;

use crate::game::{bill_for, Bill, Played};
use crate::rules::*;

/// A game as far as it has been told: none where nothing has been said yet.
#[derive(Clone, Copy, Default, PartialEq, Eq, Debug)]
pub struct Told {
    pub declarer: Option<usize>,
    /// Of which suit it was does not matter for its price.
    pub kind: Option<Kind>,
    pub partner: Option<usize>,
    /// What the declarers took. In a Tout nobody counts it.
    pub points: Option<u32>,
    /// The Laufende that count (R49), whichever side had them.
    pub runs: u8,
    pub tout: bool,
    /// One of the two sides took no trick.
    pub schwarz: bool,
    /// Whoever played a Tout took every trick, or did not.
    pub all: Option<bool>,
    pub knocks: u8,
    pub kontra: bool,
    pub re: bool,
}

/// The parts of `Told`.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Detail {
    Declarer,
    Kind,
    Partner,
    Points,
    Runs,
    Tout,
    Schwarz,
    All,
    Knocks,
    Kontra,
    Re,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Priced {
    /// This cannot be beside all the rest.
    Cannot(Detail),
    /// This has to be told first.
    Lacks(Detail),
    /// The bill, in which the tricks are only known where one side has all of them.
    Bill(Bill),
}

/// Neither none of the eight tricks nor all, and more does no price ask for.
const SOME: u8 = 4;

/// What comes of all that is told.
pub fn price(rules: &Rules, told: &Told) -> Priced {
    if let Some(detail) = refused(rules, told) {
        return Priced::Cannot(detail);
    }
    let Told { partner, runs, tout, schwarz, all, knocks, kontra, re, .. } = *told;
    let Some(declarer) = told.declarer else { return Priced::Lacks(Detail::Declarer) };
    let Some(kind) = told.kind else { return Priced::Lacks(Detail::Kind) };
    let (points, tricks) = match (kind, all, told.points) {
        (Kind::Ruf(_), ..) if partner.is_none() => return Priced::Lacks(Detail::Partner),
        // It is not played, and nobody has anything against it.
        (Kind::Sie, ..) => (120, 8),
        (_, None, _) if tout => return Priced::Lacks(Detail::All),
        (_, Some(all), _) if tout => (0, if all { 8 } else { SOME }),
        (.., None) => return Priced::Lacks(Detail::Points),
        (.., Some(points)) if !schwarz => (points, SOME),
        (.., Some(points)) => (points, if points > 0 { 8 } else { 0 }),
    };
    let contract = Contract { kind, tout };
    let runs = if kind == Kind::Sie { contract.trumps().count_ones() as u8 } else { runs };
    Priced::Bill(bill_for(
        rules,
        &Played { contract, declarer, partner, points: [points, 120 - points], tricks: [tricks, 8 - tricks], runs, knocks, kontra, re },
    ))
}

/// How many Laufende can be told of this game: from where on they count (R49) to all of its trumps (R51), of which a Solo leaves one to whoever plays it
/// (R12). The highest trump takes its trick, and has Augen: so whoever has all 120, or every trick of a Tout, had it himself, and with it the whole run,
/// for which one who plays alone has eight cards. None before a game is told, and for a Sie, which has its own.
pub fn laufende(told: &Told) -> Option<RangeInclusive<u8>> {
    let kind = told.kind.filter(|kind| *kind != Kind::Sie)?;
    let contract = Contract { kind, tout: false };
    let (all, has_all) = (contract.trumps().count_ones() as u8, if told.tout { told.all == Some(true) } else { told.points == Some(120) });
    let most = match kind {
        Kind::Ruf(_) => all,
        _ if has_all => all.min(8),
        Kind::Solo(_) => all - 1,
        _ => all,
    };
    Some(contract.runs_from()..=most)
}

/// The first of what is told that cannot be. What nobody has told is never refused.
fn refused(rules: &Rules, told: &Told) -> Option<Detail> {
    let Told { declarer, kind, partner, points, runs, tout, schwarz, knocks, kontra, re, .. } = *told;
    let (is_ruf, is_sie) = (matches!(kind, Some(Kind::Ruf(_))), kind == Some(Kind::Sie));
    let found = [
        (Detail::Kind, kind.is_some_and(|kind| !is_sie && !rules.offers(Contract { kind, tout: false }))),
        // Only whoever plays alone says it, and not with a Sie, which is laid open before anybody speaks (R5, R25).
        (Detail::Tout, tout && (is_ruf || is_sie)),
        // Nobody plays with himself, and two play together in a Ruf alone.
        (Detail::Partner, partner.is_some() && (partner == declarer || kind.is_some() && !is_ruf)),
        (Detail::Points, points.is_some_and(|points| points > 120)),
        // Whoever has every trick has every point as well; and in a Tout and a Sie it does not count (R54, R55).
        (Detail::Schwarz, schwarz && (tout || is_sie || !matches!(points, None | Some(0 | 120)))),
        // The eight of a Sie go without saying.
        (Detail::Runs, runs > 0 && kind.is_some() && !laufende(told).is_some_and(|counts| counts.contains(&runs))),
        (Detail::Knocks, knocks > if rules.klopfen { 4 } else { 0 }),
        (Detail::Kontra, kontra && (is_sie || !rules.kontra)),
        (Detail::Re, re && !kontra),
    ];
    found.into_iter().find(|(_, is_so)| *is_so).map(|(detail, _)| detail)
}

#[cfg(test)]
mod tests {
    use std::collections::HashSet;

    use super::*;
    use crate::bot;
    use crate::cards::*;
    use crate::game::*;

    const RUF: Kind = Kind::Ruf(GRAS);
    const SOLO: Kind = Kind::Solo(HERZ);

    /// Everything the engine can be asked to play.
    fn everything() -> Rules {
        Rules { farbwenz: true, geier: true, klopfen: true, ..Rules::default() }
    }

    /// Seat 0 has played this, in a Ruf with seat 1, and nothing more is told.
    fn begun(kind: Kind) -> Told {
        Told { declarer: Some(0), kind: Some(kind), partner: matches!(kind, Kind::Ruf(_)).then_some(1), ..Told::default() }
    }

    /// And they have taken so much.
    fn ended(kind: Kind, points: u32) -> Told {
        Told { points: Some(points), ..begun(kind) }
    }

    fn bill(rules: &Rules, told: Told) -> Bill {
        match price(rules, &told) {
            Priced::Bill(bill) => bill,
            other => panic!("{other:?} for {told:?}"),
        }
    }

    /// Examples 3 to 5 of RULES.md.
    #[test]
    fn a_game_that_is_told_costs_as_much_as_in_the_examples() {
        let (rules, two, one) = (everything(), |v: i32| [v, v, -v, -v], |v: i32| [3 * v, -v, -v, -v]);
        for (points, tricks, each) in
            [(120, 8, 40), (120, 7, 30), (91, 6, 30), (90, 6, 20), (61, 4, 20), (60, 4, -20), (31, 3, -20), (30, 3, -30), (0, 1, -30), (0, 0, -40)]
        {
            let told = Told { schwarz: [0, 8].contains(&tricks), ..ended(RUF, points) };
            assert_eq!(bill(&rules, told).paid, two(each), "{points} points in {tricks} tricks");
        }
        for (kind, run, adds) in
            [(RUF, 2, 0), (RUF, 3, 30), (RUF, 4, 40), (SOLO, 5, 50), (Kind::Wenz, 2, 20), (Kind::Wenz, 3, 30), (Kind::Wenz, 1, 0)]
        {
            let told = Told { runs: run, ..ended(kind, 61) };
            if adds == 0 {
                assert_eq!(price(&rules, &told), Priced::Cannot(Detail::Runs), "a run of {run} in {kind:?} is not told, as it does not count");
            } else {
                assert_eq!(bill(&rules, told).value - bill(&rules, ended(kind, 61)).value, adds, "{run} in {kind:?}");
            }
        }
        for (told, value, paid) in [
            (ended(RUF, 95), 30, two(30)),
            (Told { runs: 3, kontra: true, re: true, ..ended(RUF, 95) }, 240, two(240)),
            (Told { kontra: true, ..ended(RUF, 60) }, 40, two(-40)),
            (Told { runs: 3, kontra: true, ..ended(SOLO, 30) }, 180, one(-180)),
            (Told { runs: 4, schwarz: true, ..ended(Kind::Wenz, 0) }, 110, one(-110)),
            (Told { runs: 4, tout: true, all: Some(true), ..begun(SOLO) }, 180, one(180)),
            (Told { runs: 4, tout: true, all: Some(false), kontra: true, ..begun(SOLO) }, 360, one(-360)),
            (begun(Kind::Sie), 520, one(520)),
            (Told { runs: 3, kontra: true, knocks: 1, ..ended(RUF, 70) }, 200, two(200)),
            (Told { runs: 3, schwarz: true, knocks: 2, ..ended(SOLO, 120) }, 400, one(400)),
            (ended(Kind::Farbwenz(GRAS), 95), 60, one(60)),
        ] {
            let bill = bill(&rules, told);
            assert_eq!((bill.value, bill.paid), (value, paid), "{told:?}");
        }
    }

    /// What those who have played this deal would tell of it.
    fn told_of(game: &Game) -> Told {
        let (contract, Bill { points, tricks, .. }, run) = (game.contract.unwrap(), game.bill().unwrap(), game.runs());
        let (is_sie, counts) = (contract.kind == Kind::Sie, run >= contract.runs_from());
        let is_counted = !contract.tout && !is_sie;
        let told = Told {
            declarer: game.declarer,
            kind: Some(contract.kind),
            partner: game.partner,
            points: is_counted.then_some(points[0]),
            runs: if counts && !is_sie { run } else { 0 },
            tout: contract.tout,
            schwarz: is_counted && tricks.contains(&0),
            all: contract.tout.then_some(tricks[0] == 8),
            knocks: game.knocked.iter().filter(|knocked| **knocked).count() as u8,
            kontra: game.kontra.is_some(),
            re: game.re.is_some(),
        };
        assert!(is_sie || !counts || laufende(&told).unwrap().contains(&run), "a run of {run} in {contract:?}, {told:?}");
        told
    }

    /// 500 deals of the careful player at the table of the page, where only what he never says comes by chance; a Sie; and by chance alone every other
    /// game there is.
    #[test]
    fn every_deal_that_is_told_costs_what_the_engine_pays_for_it() {
        let rest: Vec<Card> = cards(!(OBERS | UNTERS)).collect();
        let hand = |at: usize| [rest[8 * at..][..8].iter().map(|card| bit(*card)).sum(), 0];
        let mut deals: Vec<(bool, Game)> = (0..500).map(|seed| (true, Game::new(Rules::default(), seed))).collect();
        deals.push((true, Game::with(Rules::default(), [[OBERS, UNTERS], hand(0), hand(1), hand(2)])));
        deals.extend((0..5_000).map(|seed| (false, Game::new(everything(), seed))));
        let (mut rng, mut bills, mut kinds, mut parts) = (Rng(3), [0; 2], HashSet::new(), HashSet::new());
        for (is_page, mut game) in deals {
            while game.phase != Phase::Over {
                if is_page && matches!(game.phase, Phase::Say | Phase::Name | Phase::Play) {
                    game.apply(bot::choose_carefully(&game, &mut rng));
                    continue;
                }
                let open: Vec<usize> = (0..ACTIONS).filter(|action| game.legal() >> action & 1 == 1).collect();
                game.apply(if open[0] == PASS && rng.below(4) > 0 { PASS } else { open[rng.below(open.len())] });
            }
            let Some(expected) = game.bill() else { continue };
            let told = bill(&game.rules, told_of(&game));
            assert_eq!((told.won, &told.parts, told.value, told.paid), (expected.won, &expected.parts, expected.value, expected.paid), "{game:?}");
            bills[usize::from(is_page)] += 1;
            kinds.insert(format!("{:?}", game.contract.unwrap()));
            parts.extend(expected.parts.iter().map(|part| format!("{:?}", part.what)));
        }
        assert!(bills[0] > 1_500 && bills[1] > 300, "{bills:?} bills");
        assert_eq!((kinds.len(), parts.len()), (NAMES + 1, 9), "every game and every part of a price: {kinds:?}, {parts:?}");
    }

    #[test]
    fn what_cannot_be_is_refused_by_its_name() {
        let table = Rules::default();
        let (ruf, solo, sie) = (ended(RUF, 71), ended(SOLO, 71), begun(Kind::Sie));
        for (told, detail) in [
            (ended(Kind::Farbwenz(GRAS), 71), Detail::Kind),
            (ended(Kind::Geier, 71), Detail::Kind),
            (Told { tout: true, ..ruf }, Detail::Tout),
            (Told { tout: true, ..sie }, Detail::Tout),
            (Told { partner: Some(0), ..ruf }, Detail::Partner),
            (Told { partner: Some(0), kind: None, ..ruf }, Detail::Partner),
            (Told { partner: Some(1), ..solo }, Detail::Partner),
            (Told { partner: Some(1), ..sie }, Detail::Partner),
            (Told { points: Some(121), ..ruf }, Detail::Points),
            (Told { schwarz: true, ..ruf }, Detail::Schwarz),
            (Told { schwarz: true, points: Some(1), ..ruf }, Detail::Schwarz),
            (Told { schwarz: true, points: Some(119), ..solo }, Detail::Schwarz),
            (Told { schwarz: true, points: Some(120), tout: true, ..solo }, Detail::Schwarz),
            (Told { schwarz: true, ..sie }, Detail::Schwarz),
            (Told { runs: 8, ..sie }, Detail::Runs),
            (Told { runs: 9, schwarz: true, ..ended(SOLO, 120) }, Detail::Runs),
            (Told { runs: 9, tout: true, all: Some(true), ..begun(SOLO) }, Detail::Runs),
            (Told { knocks: 1, ..ruf }, Detail::Knocks),
            (Told { kontra: true, ..sie }, Detail::Kontra),
            (Told { re: true, ..ruf }, Detail::Re),
        ] {
            assert_eq!(price(&table, &told), Priced::Cannot(detail), "{told:?}");
        }
        assert_eq!(price(&Rules { kontra: false, ..table }, &Told { kontra: true, ..ruf }), Priced::Cannot(Detail::Kontra));
        assert_eq!(price(&everything(), &Told { knocks: 5, ..ruf }), Priced::Cannot(Detail::Knocks));
        // Before anybody has said how it went one side may well have been Schwarz.
        assert_eq!(price(&table, &Told { schwarz: true, points: None, ..ruf }), Priced::Lacks(Detail::Points));
    }

    #[test]
    fn a_game_has_no_more_laufende_than_trumps_for_them() {
        for (kind, from, most, own) in
            [(RUF, 3, 14, 14), (SOLO, 3, 13, 8), (Kind::Wenz, 2, 4, 4), (Kind::Geier, 2, 4, 4), (Kind::Farbwenz(HERZ), 3, 11, 8)]
        {
            // `own` is for whoever has shown that he had the highest trump himself.
            let mut told = vec![(ended(kind, 61), most), (ended(kind, 120), own)];
            told.extend([(0, most), (120, own)].map(|(points, most)| (Told { schwarz: true, ..ended(kind, points) }, most)));
            if kind != RUF {
                told.extend([(false, most), (true, own)].map(|(all, most)| (Told { tout: true, all: Some(all), ..begun(kind) }, most)));
            }
            for (told, most) in told {
                assert_eq!(laufende(&told), Some(from..=most), "{told:?}");
                for runs in 1..20 {
                    let is_refused = price(&everything(), &Told { runs, ..told }) == Priced::Cannot(Detail::Runs);
                    assert_eq!(is_refused, !(from..=most).contains(&runs), "{runs} in {told:?}");
                }
            }
        }
        assert_eq!([Told::default(), begun(Kind::Sie)].map(|told| laufende(&told)), [None, None]);
    }

    #[test]
    fn what_is_missing_is_asked_for_one_thing_after_another() {
        let nothing = Told::default();
        for (told, missing) in [
            (nothing, Detail::Declarer),
            (Told { declarer: None, ..ended(RUF, 71) }, Detail::Declarer),
            (Told { declarer: Some(2), ..nothing }, Detail::Kind),
            (Told { partner: None, ..begun(RUF) }, Detail::Partner),
            (begun(RUF), Detail::Points),
            (begun(SOLO), Detail::Points),
            (begun(Kind::Wenz), Detail::Points),
            (Told { tout: true, ..ended(SOLO, 120) }, Detail::All),
        ] {
            assert_eq!(price(&Rules::default(), &told), Priced::Lacks(missing), "{told:?}");
        }
        bill(&Rules::default(), begun(Kind::Sie));
        bill(&Rules::default(), ended(RUF, 0));
    }

    /// Whatever is told is refused, or something is missing, or the bill adds up; and whatever is refused is so no more once it is untold.
    #[test]
    fn everything_that_can_be_told_has_an_answer() {
        let (mut rng, mut answers, nothing) = (Rng(5), [0; 3], Told::default());
        for _ in 0..500_000 {
            let mut one_of = |numbers: &[u32]| numbers[rng.below(numbers.len())];
            let (is, seat) = ([true, false], [None, Some(0), Some(1), Some(2), Some(3)]);
            let kinds = [None, Some(RUF), Some(RUF), Some(Kind::Farbwenz(EICHEL)), Some(Kind::Geier), Some(Kind::Wenz), Some(SOLO), Some(Kind::Sie)];
            let points = one_of(&[0, 1, 30, 31, 60, 61, 90, 91, 119, 120, 121, 999]);
            let told = Told {
                declarer: seat[one_of(&[0, 1, 2, 3, 4]) as usize],
                kind: kinds[one_of(&[0, 1, 2, 3, 4, 5, 6, 7]) as usize],
                partner: seat[one_of(&[0, 0, 0, 1, 2, 3, 4]) as usize],
                points: Some(points).filter(|points| *points < 999),
                runs: one_of(&[0, 0, 0, 1, 2, 3, 4, 11, 13, 14, 15]) as u8,
                tout: is[one_of(&[0, 1, 1]) as usize],
                schwarz: is[one_of(&[0, 1, 1]) as usize],
                all: [None, Some(true), Some(false)][one_of(&[0, 1, 2]) as usize],
                knocks: one_of(&[0, 0, 0, 4, 5]) as u8,
                kontra: is[one_of(&[0, 1]) as usize],
                re: is[one_of(&[0, 1, 1]) as usize],
            };
            let rules = if one_of(&[0, 1]) == 0 { Rules::default() } else { everything() };
            match price(&rules, &told) {
                Priced::Cannot(detail) => {
                    let untold = match detail {
                        Detail::Kind => Told { kind: nothing.kind, ..told },
                        Detail::Partner => Told { partner: nothing.partner, ..told },
                        Detail::Points => Told { points: nothing.points, ..told },
                        Detail::Runs => Told { runs: nothing.runs, ..told },
                        Detail::Tout => Told { tout: nothing.tout, ..told },
                        Detail::Schwarz => Told { schwarz: nothing.schwarz, ..told },
                        Detail::Knocks => Told { knocks: nothing.knocks, ..told },
                        Detail::Kontra => Told { kontra: nothing.kontra, ..told },
                        Detail::Re => Told { re: nothing.re, ..told },
                        Detail::Declarer | Detail::All => panic!("{detail:?} is refused in {told:?}"),
                    };
                    assert_ne!(price(&rules, &untold), Priced::Cannot(detail), "{untold:?}");
                    answers[0] += 1;
                }
                Priced::Lacks(_) => answers[1] += 1,
                Priced::Bill(Bill { won, value, paid, .. }) => {
                    let (declarer, is_sie) = (told.declarer.unwrap(), told.kind == Some(Kind::Sie));
                    assert_eq!(won, is_sie || if told.tout { told.all == Some(true) } else { told.points >= Some(61) }, "{told:?}");
                    assert_eq!((paid.iter().sum::<i32>(), paid.map(i32::abs).into_iter().min()), (0, Some(value)), "{told:?}");
                    let is_theirs = |seat: usize| seat == declarer || Some(seat) == told.partner;
                    assert_eq!(paid.map(|paid| paid > 0), std::array::from_fn(|seat| is_theirs(seat) == won), "{told:?}");
                    answers[2] += 1;
                }
            }
        }
        assert!(answers.iter().all(|count| *count > 1_000), "{answers:?}");
    }
}

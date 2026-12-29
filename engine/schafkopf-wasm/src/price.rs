//! What a game with real cards costs, in the shapes of `web/src/lib/types.ts`. Who played it is told by place, as in a deal.

use schafkopf_core::price as engine;
use schafkopf_core::*;
use serde::{Deserialize, Serialize};

use crate::deal::{code, Item};

/// The games by the names that the page has for them. For the price nobody has to say which suit it was.
#[derive(Clone, Copy, PartialEq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Name {
    Ruf,
    Farbwenz,
    Geier,
    Wenz,
    Solo,
    Sie,
}

impl From<Name> for Kind {
    fn from(name: Name) -> Kind {
        match name {
            Name::Ruf => Kind::Ruf(EICHEL),
            Name::Farbwenz => Kind::Farbwenz(EICHEL),
            Name::Geier => Kind::Geier,
            Name::Wenz => Kind::Wenz,
            Name::Solo => Kind::Solo(EICHEL),
            Name::Sie => Kind::Sie,
        }
    }
}

impl From<Kind> for Name {
    fn from(kind: Kind) -> Name {
        match kind {
            Kind::Ruf(_) => Name::Ruf,
            Kind::Farbwenz(_) => Name::Farbwenz,
            Kind::Geier => Name::Geier,
            Kind::Wenz => Name::Wenz,
            Kind::Solo(_) => Name::Solo,
            Kind::Sie => Name::Sie,
        }
    }
}

#[derive(Clone, Copy, PartialEq, Debug, Serialize, Deserialize)]
pub struct Told {
    declarer: Option<usize>,
    kind: Option<Name>,
    partner: Option<usize>,
    points: Option<u32>,
    runs: u8,
    tout: bool,
    schwarz: bool,
    all: Option<bool>,
    #[serde(default, skip_serializing_if = "is_nought")]
    knocks: u8,
    kontra: bool,
    re: bool,
}

/// Where nobody has knocked nobody is told of it, as in most rounds there is no such thing.
fn is_nought(knocks: &u8) -> bool {
    *knocks == 0
}

impl Told {
    /// What the engine knows of a deal, in which it counts by seat.
    pub fn of(told: engine::Told, place: impl Fn(usize) -> usize) -> Told {
        let engine::Told { declarer, kind, partner, points, runs, tout, schwarz, all, knocks, kontra, re } = told;
        Told {
            declarer: declarer.map(&place),
            kind: kind.map(Name::from),
            partner: partner.map(&place),
            points,
            runs,
            tout,
            schwarz,
            all,
            knocks,
            kontra,
            re,
        }
    }
}

/// What of a bill hangs on no card.
#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct Price {
    won: bool,
    parts: Vec<Item>,
    value: i32,
    paid: [i32; 4],
}

#[derive(Clone, PartialEq, Debug, Default, Serialize)]
pub struct Priced {
    cannot: Option<String>,
    lacks: Option<String>,
    laufende: Option<[u8; 2]>,
    price: Option<Price>,
}

pub fn price(rules: Rules, told: Told) -> Result<Priced, String> {
    let Told { declarer, kind, partner, points, runs, tout, schwarz, all, knocks, kontra, re } = told;
    if let Some(place) = [declarer, partner].into_iter().flatten().find(|place| *place > 3) {
        return Err(format!("there is no place {place}"));
    }
    let told = engine::Told { declarer, kind: kind.map(Kind::from), partner, points, runs, tout, schwarz, all, knocks, kontra, re };
    let found = Priced { laufende: engine::laufende(&told).map(|counts| [*counts.start(), *counts.end()]), ..Priced::default() };
    Ok(match engine::price(&rules, &told) {
        engine::Priced::Cannot(detail) => Priced { cannot: Some(code(detail)), ..found },
        engine::Priced::Lacks(detail) => Priced { lacks: Some(code(detail)), ..found },
        engine::Priced::Bill(Bill { won, parts, value, paid, .. }) => {
            Priced { price: Some(Price { won, parts: parts.into_iter().map(Item::from).collect(), value, paid }), ..found }
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    const NOTHING: Told = Told {
        declarer: None,
        kind: None,
        partner: None,
        points: None,
        runs: 0,
        tout: false,
        schwarz: false,
        all: None,
        knocks: 0,
        kontra: false,
        re: false,
    };

    #[test]
    fn a_game_with_real_cards_is_answered_by_place_and_in_the_codes_of_the_page() {
        let asked = |told| price(Rules::default(), told).unwrap();
        let some = |code: &str| Some(String::from(code));
        assert_eq!(asked(NOTHING), Priced { lacks: some("declarer"), ..Priced::default() });
        let ruf = Told { declarer: Some(2), kind: Some(Name::Ruf), partner: Some(3), ..NOTHING };
        assert_eq!(asked(ruf), Priced { lacks: some("points"), laufende: Some([3, 14]), ..Priced::default() });
        assert_eq!(asked(Told { kind: Some(Name::Wenz), ..ruf }), Priced { cannot: some("partner"), laufende: Some([2, 4]), ..Priced::default() });
        let parts = [(Part::Game, 1, 20, 1), (Part::Laufende, 3, 30, 1), (Part::Kontra, 1, 0, 2)];
        let parts = parts.map(|(what, count, value, times)| Item::from(schafkopf_core::Item { what, count, value, times }));
        let bill = Price { won: true, parts: parts.into(), value: 100, paid: [-100, -100, 100, 100] };
        let whole = Told { points: Some(71), runs: 3, kontra: true, ..ruf };
        assert_eq!(asked(whole), Priced { laufende: Some([3, 14]), price: Some(bill), ..Priced::default() });
        let sie = asked(Told { declarer: Some(3), kind: Some(Name::Sie), ..NOTHING });
        assert_eq!((sie.laufende, sie.price.map(|price| price.paid)), (None, Some([-520, -520, -520, 1560])), "a Sie has all of its own");
        for (declarer, partner) in [(Some(4), None), (Some(0), Some(4))] {
            assert_eq!(price(Rules::default(), Told { declarer, partner, ..NOTHING }), Err("there is no place 4".into()));
        }
    }

    /// So nobody is asked for it.
    #[test]
    fn the_suit_does_not_matter_for_the_price() {
        for (name, kind) in [(Name::Ruf, Kind::Ruf as fn(u8) -> Kind), (Name::Farbwenz, Kind::Farbwenz), (Name::Solo, Kind::Solo)] {
            let rules = Rules { farbwenz: true, ..Rules::default() };
            let told = |kind| engine::Told {
                declarer: Some(0),
                kind: Some(kind),
                partner: matches!(kind, Kind::Ruf(_)).then_some(1),
                points: Some(95),
                runs: 3,
                ..Default::default()
            };
            let one = engine::price(&rules, &told(name.into()));
            assert!(matches!(one, engine::Priced::Bill(_)), "{one:?}");
            for suit in [GRAS, HERZ, SCHELLEN] {
                let other = told(kind(suit));
                assert_eq!((engine::price(&rules, &other), engine::laufende(&other)), (one.clone(), engine::laufende(&told(name.into()))));
            }
        }
    }
}

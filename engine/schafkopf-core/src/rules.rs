//! What can be played, and what a table can agree on. The numbers R1 to R61 and X1 to X3 in this crate are those of RULES.md.

use crate::cards::*;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Kind {
    /// With the Sau of this suit called.
    Ruf(u8),
    /// The Unter are trumps, and below them a suit (X2).
    Farbwenz(u8),
    /// The Ober alone are trumps (X3).
    Geier,
    /// The Unter alone are trumps.
    Wenz,
    Solo(u8),
    /// All Ober and all Unter in one hand: laid open and paid (R14, R25).
    Sie,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Contract {
    pub kind: Kind,
    /// Announced to take every trick.
    pub tout: bool,
}

/// The games that can be named: Ruf on Eichel, Gras and Schellen, Wenz, Geier, Farbwenz in four suits, Solo in four suits, and all but the
/// Ruf once more as Tout.
pub const NAMES: usize = 23;
const TOUT_FROM: usize = 13;
/// The classes of the auction that can be said, from 1 (`Contract::class`).
pub const CLASSES: u8 = 9;

impl Contract {
    pub fn named(name: usize) -> Contract {
        assert!(name < NAMES, "there is no game {name}");
        let (game, tout) = if name >= TOUT_FROM { (name - 10, true) } else { (name, false) };
        let kind = match game {
            0 => Kind::Ruf(EICHEL),
            1 => Kind::Ruf(GRAS),
            2 => Kind::Ruf(SCHELLEN),
            3 => Kind::Wenz,
            4 => Kind::Geier,
            5..=8 => Kind::Farbwenz(game as u8 - 5),
            _ => Kind::Solo(game as u8 - 9),
        };
        Contract { kind, tout }
    }

    /// Its class in the auction: a higher one beats a lower, whatever the suit (R15, X2, X3).
    pub fn class(self) -> u8 {
        match (self.kind, self.tout) {
            (Kind::Ruf(_), _) => 1,
            (Kind::Farbwenz(_), false) => 2,
            (Kind::Geier, false) => 3,
            (Kind::Wenz, false) => 4,
            (Kind::Solo(_), false) => 5,
            (Kind::Farbwenz(_), true) => 6,
            (Kind::Geier, true) => 7,
            (Kind::Wenz, true) => 8,
            (Kind::Solo(_), true) => CLASSES,
            (Kind::Sie, _) => CLASSES + 1,
        }
    }

    pub fn trumps(self) -> u32 {
        match self.kind {
            Kind::Ruf(_) => OBERS | UNTERS | suit_mask(HERZ),
            Kind::Solo(suit) => OBERS | UNTERS | suit_mask(suit),
            Kind::Farbwenz(suit) => UNTERS | suit_mask(suit),
            Kind::Wenz => UNTERS,
            Kind::Geier => OBERS,
            Kind::Sie => OBERS | UNTERS,
        }
    }

    /// The strength of a card: every trump is above every plain card, and of two plain cards only those of one suit compare.
    pub fn power(self, card: Card) -> u8 {
        if self.trumps() & bit(card) == 0 {
            return card & 7;
        }
        let (suit, rank) = (card >> 3, card & 7);
        let court = match self.kind {
            Kind::Wenz | Kind::Farbwenz(_) => rank == UNTER,
            Kind::Geier => rank == OBER,
            _ => rank == UNTER || rank == OBER,
        };
        if court {
            40 + 4 * u8::from(rank == OBER) + 3 - suit
        } else {
            20 + rank
        }
    }

    /// The cards that follow each other: the trumps, or the plain cards of one suit.
    pub fn group(self, card: Card) -> u32 {
        let trumps = self.trumps();
        if trumps & bit(card) != 0 {
            trumps
        } else {
            suit_mask(card >> 3) & !trumps
        }
    }

    /// From how many Laufende on they are paid (R49, X2, X3).
    pub fn runs_from(self) -> u8 {
        if matches!(self.kind, Kind::Wenz | Kind::Geier) {
            2
        } else {
            3
        }
    }
}

/// What a table agrees on. The defaults are the page [C] of RULES.md, and where it is silent the answers in its section 4.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Rules {
    pub farbwenz: bool,
    pub geier: bool,
    /// Kontra and Re.
    pub kontra: bool,
    /// Whether the partner may say Re, or the declarer alone (R40).
    pub partner_re: bool,
    pub klopfen: bool,
    pub ruf: i32,
    pub solo: i32,
    /// Schneider, Schwarz and every Laufende.
    pub extra: i32,
}

impl Default for Rules {
    fn default() -> Rules {
        Rules { farbwenz: false, geier: false, kontra: true, partner_re: true, klopfen: false, ruf: 20, solo: 50, extra: 10 }
    }
}

impl Rules {
    pub fn offers(&self, contract: Contract) -> bool {
        match contract.kind {
            Kind::Farbwenz(_) => self.farbwenz,
            Kind::Geier => self.geier,
            Kind::Sie => false,
            _ => true,
        }
    }

    /// The next class above this one that can be played, if there is one.
    pub fn above(&self, class: u8) -> Option<u8> {
        let classes = (0..NAMES).map(Contract::named).filter(|contract| self.offers(*contract)).map(Contract::class);
        classes.filter(|other| *other > class).min()
    }
}

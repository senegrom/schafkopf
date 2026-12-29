//! The rules of Schafkopf with the long deck, for the app and for training: one deal from the cards to the payment (`game`), what a seat
//! knows of it as input for a network (`observe`), players by rules of thumb (`bot`), the last tricks counted out (`endgame`, and
//! `count` with as much effort as one likes), what a card does as far as its player can know (`facts`), what it comes to with all
//! hands open (`open`), a deal with real cards, of which one knows a single hand (`real`), what one can keep count of and conclude
//! from that (`tally`), and what a game with real cards costs (`price`).

pub mod bot;
pub mod cards;
pub mod count;
pub mod endgame;
pub mod facts;
pub mod game;
pub mod observe;
pub mod open;
pub mod price;
pub mod real;
pub mod rules;
pub mod tally;

pub use cards::*;
pub use game::*;
pub use rules::*;

//! The rules of Schafkopf with the long deck, for the app and for training: one deal from the cards to the payment (`game`), what a seat
//! knows of it as input for a network (`observe`), players by rules of thumb (`bot`), the last tricks counted out (`endgame`, and
//! `count` for the training), and what a card comes to with all hands open (`open`).

pub mod bot;
pub mod cards;
pub mod count;
pub mod endgame;
pub mod game;
pub mod observe;
pub mod open;
pub mod rules;

pub use cards::*;
pub use game::*;
pub use rules::*;

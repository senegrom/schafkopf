//! The rules of Schafkopf with the long deck, for the app and for training: one deal from the cards to the payment (`game`), what a seat
//! knows of it as input for a network (`observe`), players by rules of thumb (`bot`), and the last tricks counted out (`endgame`).

pub mod bot;
pub mod cards;
pub mod endgame;
pub mod game;
pub mod observe;
pub mod rules;

pub use cards::*;
pub use game::*;
pub use rules::*;

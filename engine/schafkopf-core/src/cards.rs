//! The 32 cards of the long deck. A card is `suit * 8 + rank`, and a set of cards is a `u32` with one bit for each.

pub type Card = u8;

pub const EICHEL: u8 = 0;
pub const GRAS: u8 = 1;
pub const HERZ: u8 = 2;
pub const SCHELLEN: u8 = 3;

/// The ranks stand as a plain suit orders them: 7, 8, 9, Unter, Ober, König, 10, Sau.
pub const UNTER: u8 = 3;
pub const OBER: u8 = 4;
pub const SAU: u8 = 7;

pub const OBERS: u32 = 0x1010_1010;
pub const UNTERS: u32 = 0x0808_0808;
pub const SAUS: u32 = 0x8080_8080;

const POINTS: [u8; 8] = [0, 0, 0, 2, 3, 4, 10, 11];

pub const fn points(card: Card) -> u8 {
    POINTS[(card & 7) as usize]
}

pub const fn bit(card: Card) -> u32 {
    1 << card
}

pub const fn suit_mask(suit: u8) -> u32 {
    0xff << (8 * suit)
}

/// The cards of a set, lowest number first.
pub fn cards(mut set: u32) -> impl Iterator<Item = Card> {
    std::iter::from_fn(move || {
        (set != 0).then(|| {
            let card = set.trailing_zeros() as Card;
            set &= set - 1;
            card
        })
    })
}

/// A small generator of our own, so that a seed is the same deal on every machine and for good.
#[derive(Clone, Debug)]
pub struct Rng(pub u64);

impl Rng {
    pub fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        z ^ (z >> 31)
    }

    pub fn below(&mut self, n: usize) -> usize {
        (((self.next() >> 32) * n as u64) >> 32) as usize
    }
}

/// Four hands from a seed, each in its two packets of four: the first is what a player sees when asked to knock (X1).
pub fn deal(seed: u64) -> [[u32; 2]; 4] {
    let mut rng = Rng(seed.wrapping_mul(0xd134_2543_de82_ef95) ^ 0x5ca1_ab1e);
    let mut deck: [Card; 32] = std::array::from_fn(|i| i as Card);
    for i in (1..32).rev() {
        deck.swap(i, rng.below(i + 1));
    }
    let packet = |at: usize| deck[at..at + 4].iter().map(|card| bit(*card)).sum();
    std::array::from_fn(|seat| [packet(8 * seat), packet(8 * seat + 4)])
}

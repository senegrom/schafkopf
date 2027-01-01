//! Many deals at once for Python, through ctypes: nothing to install and nothing to depend on. `neural/arena.py` is the other side.

use std::ffi::{c_char, CString};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::OnceLock;

use schafkopf_core::count::{self, best, is_late, Effort};
use schafkopf_core::observe::{observe, oracle, CARDS, ORACLE, PLANES};
use schafkopf_core::*;

/// Who sits at a seat. Every other number is a network, which Python asks: 0 the one that learns, 3 a second one.
const PLAIN: u8 = 1;
const CHANCE: u8 = 2;
/// A network that plays its cards after the plain player has spoken and named for it.
const LED: u8 = 4;
/// The better of the two players by rules of thumb.
const CAREFUL: u8 = 5;

pub struct Arena {
    games: Vec<Game>,
    kinds: Vec<[u8; 4]>,
    rngs: Vec<Rng>,
}

/// Plays on until a network has a choice.
fn advance(game: &mut Game, kinds: &[u8; 4], rng: &mut Rng) {
    while game.phase != Phase::Over {
        let legal = game.legal();
        let kind = kinds[game.turn];
        let action = if legal.count_ones() == 1 {
            legal.trailing_zeros() as usize
        } else if kind == PLAIN || kind == LED && matches!(game.phase, Phase::Knock | Phase::Say | Phase::Name) {
            bot::choose(game, rng)
        } else if kind == CAREFUL {
            bot::choose_carefully(game, rng)
        } else if kind == CHANCE {
            let nth = rng.below(legal.count_ones() as usize);
            (0..ACTIONS).filter(|action| legal >> action & 1 == 1).nth(nth).expect("as many as counted")
        } else {
            return;
        };
        game.apply(action);
    }
}

/// What a table can agree on, by name and in the order of `sk_new`, with the engine's own defaults: "farbwenz=0 geier=0 ...". Python takes
/// both from here, so that nothing has to be kept in step by hand.
#[no_mangle]
pub extern "C" fn sk_rules() -> *const c_char {
    static TEXT: OnceLock<CString> = OnceLock::new();
    let text = || {
        let Rules { farbwenz, geier, kontra, partner_re, klopfen, ruf, solo, extra } = Rules::default();
        let on = |on: bool| i32::from(on);
        let (a, b, c, d, e) = (on(farbwenz), on(geier), on(kontra), on(partner_re), on(klopfen));
        CString::new(format!("farbwenz={a} geier={b} kontra={c} partner_re={d} klopfen={e} ruf={ruf} solo={solo} extra={extra}"))
            .expect("no nought in it")
    };
    TEXT.get_or_init(text).as_ptr()
}

/// `n` deals from `seed` on. `rules` are the numbers of `sk_rules`, and nothing is made if they are not as many; `kinds` are four a deal.
///
/// # Safety
/// The pointers are Python's own arrays, of the sizes named here and below.
#[no_mangle]
pub unsafe extern "C" fn sk_new(n: usize, seed: u64, rules: *const i32, numbers: usize, kinds: *const u8) -> *mut Arena {
    let [farbwenz, geier, kontra, partner_re, klopfen, ruf, solo, extra] = std::slice::from_raw_parts(rules, numbers) else {
        return std::ptr::null_mut();
    };
    let rules = Rules {
        farbwenz: *farbwenz != 0,
        geier: *geier != 0,
        kontra: *kontra != 0,
        partner_re: *partner_re != 0,
        klopfen: *klopfen != 0,
        ruf: *ruf,
        solo: *solo,
        extra: *extra,
    };
    let kinds: Vec<[u8; 4]> = std::slice::from_raw_parts(kinds, 4 * n).chunks(4).map(|k| [k[0], k[1], k[2], k[3]]).collect();
    let seeds = (0..n as u64).map(|i| seed.wrapping_add(i));
    let mut arena =
        Arena { games: seeds.clone().map(|seed| Game::new(rules, seed)).collect(), kinds, rngs: seeds.map(|seed| Rng(seed ^ 0xabcd)).collect() };
    for ((game, kinds), rng) in arena.games.iter_mut().zip(&arena.kinds).zip(&mut arena.rngs) {
        advance(game, kinds, rng);
    }
    Box::into_raw(Box::new(arena))
}

/// # Safety
/// An arena of `sk_new`, once.
#[no_mangle]
pub unsafe extern "C" fn sk_free(arena: *mut Arena) {
    drop(Box::from_raw(arena));
}

/// # Safety
/// Room for five numbers.
#[no_mangle]
pub unsafe extern "C" fn sk_sizes(out: *mut u32) {
    std::slice::from_raw_parts_mut(out, 5).copy_from_slice(&[PLANES as u32, ORACLE as u32, CARDS as u32, ACTIONS as u32, NAME as u32]);
}

/// The deals that wait for a network, whose turn it is there and who sits there. Returns how many.
///
/// # Safety
/// Each array has room for every deal.
#[no_mangle]
pub unsafe extern "C" fn sk_pending(arena: *const Arena, tables: *mut u32, seats: *mut u8, kinds: *mut u8) -> usize {
    let arena = &*arena;
    let waiting = arena.games.iter().enumerate().filter(|(_, game)| game.phase != Phase::Over);
    let mut n = 0;
    for (table, game) in waiting {
        *tables.add(n) = table as u32;
        *seats.add(n) = game.turn as u8;
        *kinds.add(n) = arena.kinds[table][game.turn];
        n += 1;
    }
    n
}

/// What the seat to move sees at each of `n` tables, what is hidden from it, and its open moves.
///
/// # Safety
/// `planes` holds `n * PLANES * CARDS` bytes, `hidden` `n * ORACLE * CARDS` and `mask` `n * ACTIONS`.
#[no_mangle]
pub unsafe extern "C" fn sk_observe(arena: *const Arena, tables: *const u32, n: usize, planes: *mut u8, hidden: *mut u8, mask: *mut u8) {
    let arena = &*arena;
    let tables = std::slice::from_raw_parts(tables, n);
    let planes = std::slice::from_raw_parts_mut(planes, n * PLANES * CARDS);
    let hidden = std::slice::from_raw_parts_mut(hidden, n * ORACLE * CARDS);
    let mask = std::slice::from_raw_parts_mut(mask, n * ACTIONS);
    let see = |tables: &[u32], planes: &mut [u8], hidden: &mut [u8], mask: &mut [u8]| {
        planes.fill(0);
        hidden.fill(0);
        let rows = planes.chunks_mut(PLANES * CARDS).zip(hidden.chunks_mut(ORACLE * CARDS)).zip(mask.chunks_mut(ACTIONS));
        for (table, ((planes, hidden), mask)) in tables.iter().zip(rows) {
            let game = &arena.games[*table as usize];
            observe(game, game.turn, planes);
            oracle(game, game.turn, hidden);
            let legal = game.legal();
            for (action, open) in mask.iter_mut().enumerate() {
                *open = (legal >> action & 1) as u8;
            }
        }
    };
    // Four threads once it is worth starting them.
    let each = if n < 256 { n.max(1) } else { n.div_ceil(4) };
    std::thread::scope(|scope| {
        let parts = tables.chunks(each).zip(planes.chunks_mut(each * PLANES * CARDS));
        let parts = parts.zip(hidden.chunks_mut(each * ORACLE * CARDS)).zip(mask.chunks_mut(each * ACTIONS));
        for (((tables, planes), hidden), mask) in parts {
            if n < 256 {
                see(tables, planes, hidden, mask);
            } else {
                scope.spawn(move || see(tables, planes, hidden, mask));
            }
        }
    });
}

/// Where a card of the last tricks is to be played, puts the one that counting finds best in place of a network's move. `likes` is how much the network
/// likes each card, `odds` how likely each card is with each of the other three, as logarithms, or null. `sure`: what a card is paid more has to be more
/// than chance, as in the page. After so many `positions` there is an end, as there, and `u32::MAX` is none. `late` says where it was counted.
///
/// # Safety
/// `actions` and `late` hold `n` numbers, `likes` `n * CARDS` and `odds` `n * 3 * CARDS`.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub unsafe extern "C" fn sk_count(
    arena: *const Arena,
    tables: *const u32,
    n: usize,
    likes: *const f32,
    odds: *const f32,
    from: usize,
    deals: usize,
    positions: u32,
    sure: bool,
    actions: *mut u8,
    late: *mut u8,
) {
    let effort = Effort { from, deals, positions, sure };
    count_out(
        &*arena,
        std::slice::from_raw_parts(tables, n),
        likes,
        odds,
        effort,
        actions,
        late,
        |game, order, odds| (best(game, order, effort, odds), ()),
        |_, _, ()| (),
    );
}

/// The same, and what each open card brings on average over the deals that are counted out, for a network that learns from it: `worths` gets that in the
/// units of the tariff, nought for every other card, and no number at all where nothing could be counted. `sure` changes only which card is chosen, and
/// nothing of what they bring.
///
/// # Safety
/// As with `sk_count`, and `worths` holds `n * CARDS` numbers.
#[no_mangle]
#[allow(clippy::too_many_arguments)]
pub unsafe extern "C" fn sk_worths(
    arena: *const Arena,
    tables: *const u32,
    n: usize,
    likes: *const f32,
    odds: *const f32,
    from: usize,
    deals: usize,
    positions: u32,
    sure: bool,
    actions: *mut u8,
    late: *mut u8,
    worths: *mut f32,
) {
    let effort = Effort { from, deals, positions, sure };
    let worths = std::slice::from_raw_parts_mut(worths, n * CARDS);
    worths.fill(0.0);
    let find = |game: &Game, order: &[Card], odds: Option<&[f32]>| match count::worths(game, order, effort, odds) {
        Some((card, paid)) => (card, Some(paid)),
        None => (order[0], None),
    };
    let write = |at: usize, order: &[Card], paid: Option<Vec<f32>>| {
        let row = &mut worths[at * CARDS..(at + 1) * CARDS];
        match paid {
            Some(paid) => order.iter().zip(paid).for_each(|(card, paid)| row[*card as usize] = paid),
            None => row.fill(f32::NAN),
        }
    };
    count_out(&*arena, std::slice::from_raw_parts(tables, n), likes, odds, effort, actions, late, find, write);
}

/// Asks `find` for the card, and for what else there is to know, wherever one of the last tricks is played, with four threads; `write` gets that.
///
/// # Safety
/// As with `sk_count`.
#[allow(clippy::too_many_arguments)]
unsafe fn count_out<More: Send>(
    arena: &Arena,
    tables: &[u32],
    likes: *const f32,
    odds: *const f32,
    effort: Effort,
    actions: *mut u8,
    late: *mut u8,
    find: impl Fn(&Game, &[Card], Option<&[f32]>) -> (Card, More) + Sync,
    mut write: impl FnMut(usize, &[Card], More),
) {
    let n = tables.len();
    let likes = std::slice::from_raw_parts(likes, n * CARDS);
    let odds = if odds.is_null() { None } else { Some(std::slice::from_raw_parts(odds, n * 3 * CARDS)) };
    let (actions, late) = (std::slice::from_raw_parts_mut(actions, n), std::slice::from_raw_parts_mut(late, n));
    let next = AtomicUsize::new(0);
    // Some take a thousand times as long as others, so each of the threads takes the next one that is left.
    let work = || {
        let mut found = vec![];
        loop {
            let at = next.fetch_add(1, Ordering::Relaxed);
            let Some(table) = tables.get(at) else { return found };
            let game = &arena.games[*table as usize];
            if !is_late(game, effort) {
                continue;
            }
            let of = |card: Card| likes[at * CARDS + card as usize];
            let mut order: Vec<Card> = cards(game.legal() as u32).collect();
            order.sort_by(|one, other| of(*other).total_cmp(&of(*one)));
            let (card, more) = find(game, &order, odds.map(|odds| &odds[at * 3 * CARDS..(at + 1) * 3 * CARDS]));
            found.push((at, card, order, more));
        }
    };
    late.fill(0);
    std::thread::scope(|scope| {
        let threads: Vec<_> = (0..4).map(|_| scope.spawn(work)).collect();
        for (at, card, order, more) in threads.into_iter().flat_map(|thread| thread.join().expect("a thread that counts does not fail")) {
            (actions[at], late[at]) = (card, 1);
            write(at, &order, more);
        }
    });
}

/// Plays one move at each of these tables, and on until a network has a choice again. Returns 0, or the number (from 1) of a move that is
/// not open or of a table that is not there; the moves before it have been played.
///
/// # Safety
/// `tables` and `actions` hold `n` numbers.
#[no_mangle]
pub unsafe extern "C" fn sk_step(arena: *mut Arena, tables: *const u32, actions: *const u8, n: usize) -> usize {
    let arena = &mut *arena;
    for i in 0..n {
        let (table, action) = (*tables.add(i) as usize, *actions.add(i) as usize);
        let Some(game) = arena.games.get_mut(table).filter(|game| action < ACTIONS && game.legal() >> action & 1 == 1) else {
            return i + 1;
        };
        game.apply(action);
        advance(game, &arena.kinds[table], &mut arena.rngs[table]);
    }
    0
}

/// Every deal's four payments, the game named (`NAMES` for a Sie, -1 for none, as when all passed), who named it, and the points and tricks of
/// its side.
///
/// # Safety
/// `payment` holds four numbers a deal, each of the others one.
#[no_mangle]
pub unsafe extern "C" fn sk_results(arena: *const Arena, payment: *mut i32, name: *mut i32, declarer: *mut i32, points: *mut i32, tricks: *mut i32) {
    for (i, game) in (*arena).games.iter().enumerate() {
        let side = || (0..4).filter(|seat| game.declares(*seat));
        for seat in 0..4 {
            *payment.add(4 * i + seat) = game.payment[seat];
        }
        let sie = game.contract.is_some_and(|contract| contract.kind == Kind::Sie);
        *name.add(i) = if sie { NAMES as i32 } else { game.name.map_or(-1, |name| name as i32) };
        *declarer.add(i) = game.declarer.map_or(-1, |seat| seat as i32);
        *points.add(i) = side().map(|seat| game.taken[seat] as i32).sum();
        *tricks.add(i) = side().map(|seat| game.won[seat] as i32).sum();
    }
}

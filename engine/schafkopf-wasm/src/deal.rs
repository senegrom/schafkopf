//! One deal as the person at one seat may know it, in the shapes of `web/src/lib/types.ts`. Places are counted from that seat: 0 the person, 1 the
//! next to play, 2 opposite, 3 the last.

use std::cmp::Reverse;
use std::fmt::Debug;

use schafkopf_core::count::{self, Case, Effort};
use schafkopf_core::facts::Does;
use schafkopf_core::observe::{observe, CARDS, PLANES};
use schafkopf_core::tally::{self, Known};
use schafkopf_core::{self as engine, *};
use serde::{Deserialize, Serialize};

/// What the strong opponents and the tips have counted out in the engine's worker: their cards from the second trick on, each over 64 deals, or over fewer
/// where these take more than so many positions, as with three in ten cards of the second trick. All of these are numbers and no time, so that the same
/// position has the same answer on every device; and with these no card takes two seconds where everything is six times as slow as on a desk.
const EFFORT: Effort = Effort { from: 1, deals: 64, positions: 2_500_000, sure: true };
/// From the third trick on a deal is counted out so much faster that there is time for three times as many, with the same end.
const LATER: Effort = Effort { deals: 192, ..EFFORT };
/// The same for what each open card would have brought on average, for whoever looks back: with more time, as nobody waits for that at the table and as
/// every card is counted to its end, and over as many deals in every trick.
const TO_LOOK_BACK: Effort = Effort { deals: 128, positions: 8_000_000, ..EFFORT };
/// And for the case in which a card of his would have been the better one: as many deals as can be told apart, twice, and only for two cards.
const TO_FIND_OUT_WHEN: Effort = Effort { deals: count::MOST, positions: 12_000_000, ..EFFORT };
/// What is wrong with other numbers than a network has for the other hands.
const NO_HANDS: &str = "those are not three numbers for each card";

/// What the table has agreed on, as the page writes it.
#[derive(Clone, PartialEq, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Agreed {
    farbwenz: bool,
    geier: bool,
    kontra: bool,
    partner_re: bool,
    klopfen: bool,
    // No bill of such prices is too large for the engine's numbers.
    ruf: u16,
    solo: u16,
    extra: u16,
}

impl From<Agreed> for Rules {
    fn from(agreed: Agreed) -> Rules {
        let Agreed { farbwenz, geier, kontra, partner_re, klopfen, ruf, solo, extra } = agreed;
        Rules { farbwenz, geier, kontra, partner_re, klopfen, ruf: ruf.into(), solo: solo.into(), extra: extra.into() }
    }
}

impl From<Rules> for Agreed {
    fn from(rules: Rules) -> Agreed {
        let Rules { farbwenz, geier, kontra, partner_re, klopfen, ruf, solo, extra } = rules;
        Agreed { farbwenz, geier, kontra, partner_re, klopfen, ruf: ruf as u16, solo: solo as u16, extra: extra as u16 }
    }
}

#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Word {
    Weiter,
    Spiele,
    Auch,
    Selbst,
    Haette,
    Game,
    Tout,
    Kontra,
    Re,
    Klopfe,
}

/// A game by its name: `Game` in types.ts.
#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
pub struct Named {
    kind: &'static str,
    suit: Option<u8>,
    tout: bool,
}

impl From<Contract> for Named {
    fn from(contract: Contract) -> Named {
        let (kind, suit) = match contract.kind {
            Kind::Ruf(suit) => ("ruf", Some(suit)),
            Kind::Farbwenz(suit) => ("farbwenz", Some(suit)),
            Kind::Geier => ("geier", None),
            Kind::Wenz => ("wenz", None),
            Kind::Solo(suit) => ("solo", Some(suit)),
            Kind::Sie => ("sie", None),
        };
        Named { kind, suit, tout: contract.tout }
    }
}

#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
pub struct Said {
    place: usize,
    word: Word,
    class: u8,
    game: Option<Named>,
}

#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
pub struct Trick {
    cards: [Option<Card>; 4],
    led: usize,
    best: usize,
}

#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
pub struct Yes {
    word: Word,
    class: u8,
    least: u8,
}

#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct View {
    phase: String,
    repeats: bool,
    dealer: usize,
    turn: Option<usize>,
    pub(super) hand: Vec<Card>,
    gap: usize,
    hidden: usize,
    trumps: Vec<Card>,
    said: Vec<Said>,
    holder: Option<usize>,
    promised: u8,
    yes: Option<Yes>,
    game: Option<Named>,
    declarer: Option<usize>,
    partner: Option<usize>,
    stake: i32,
    trick: Option<Trick>,
    last: Option<Trick>,
    won: [u8; 4],
    sie: Option<Vec<Card>>,
}

#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct Item {
    what: String,
    count: u8,
    value: i32,
    times: i32,
}

impl From<engine::Item> for Item {
    fn from(engine::Item { what, count, value, times }: engine::Item) -> Item {
        Item { what: code(what), count, value, times }
    }
}

#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
pub struct Counted {
    #[serde(flatten)]
    trick: Trick,
    points: u32,
}

#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct Bill {
    side: Vec<usize>,
    won: bool,
    points: [u32; 2],
    tricks: [u8; 2],
    parts: Vec<Item>,
    value: i32,
    paid: [i32; 4],
    all: Vec<Counted>,
}

#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
pub struct Why {
    pub(super) reason: &'static str,
    pub(super) suit: Option<u8>,
}

impl From<Refusal> for Why {
    fn from(refusal: Refusal) -> Why {
        let (reason, suit) = match refusal {
            Refusal::Trump => ("trump", None),
            Refusal::Suit(suit) => ("suit", Some(suit)),
            Refusal::Sought(suit) => ("sought", Some(suit)),
            Refusal::Stays(suit) => ("stays", Some(suit)),
            Refusal::Only(suit) => ("only", Some(suit)),
            Refusal::Own(suit) => ("own", Some(suit)),
            Refusal::Missing(suit) => ("missing", Some(suit)),
            Refusal::Less => ("less", None),
        };
        Why { reason, suit }
    }
}

#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct Sorted {
    hand: Vec<Card>,
    gap: usize,
    trumps: Vec<Card>,
}

#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct Record {
    pub(super) cards: Vec<usize>,
    pub(super) moves: Vec<usize>,
}

#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct Position {
    pub(super) rules: Agreed,
    pub(super) cards: Vec<usize>,
    pub(super) moves: Vec<usize>,
}

/// The card to be played, and a network's second choice where that would stand as well.
#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
pub struct Best {
    card: Card,
    second: Option<Card>,
}

/// How much less a card brings on average than another, and the error of that; and in how much of the deals it brings less, and more.
#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
pub struct Less {
    card: Card,
    less: f32,
    error: f32,
    worse: f32,
    better: f32,
}

/// When a card would have been the better one after all: if this place, counted from whoever had the turn, has this card; or, without one, if it has none of
/// this suit, or of the trumps where there is no suit either.
#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
pub struct Only {
    place: usize,
    card: Option<Card>,
    suit: Option<u8>,
}

/// Bytes that reach the page as one `Uint8Array`.
#[derive(PartialEq, Debug)]
pub struct Bytes(Vec<u8>);

impl Serialize for Bytes {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.serialize_bytes(&self.0)
    }
}

#[derive(PartialEq, Debug, Serialize)]
pub struct Question {
    planes: Bytes,
    mask: Bytes,
}

#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct Facts {
    about: Option<String>,
    who: Vec<usize>,
    count: u32,
    over: Option<Card>,
    ours: Option<bool>,
    there: u32,
    does: Vec<Deed>,
}

#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
pub struct Deed {
    what: &'static str,
    suit: Option<u8>,
    points: u8,
}

impl From<Does> for Deed {
    fn from(does: Does) -> Deed {
        let (what, suit, points) = match does {
            Does::Seeks(suit) => ("seeks", Some(suit), 0),
            Does::Draws => ("draws", None, 0),
            Does::Runs(suit) => ("runs", Some(suit), 0),
            Does::Smears(points) => ("smears", None, points),
            Does::Gives(points) => ("gives", None, points),
            Does::Adds(points) => ("adds", None, points),
            Does::Lowest => ("lowest", None, 0),
            Does::Least => ("least", None, 0),
            Does::Frees(suit) => ("frees", Some(suit), 0),
            Does::Fresh(suit) => ("fresh", Some(suit), 0),
        };
        Deed { what, suit, points }
    }
}

#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct Strength {
    trumps: u32,
    ober: u32,
    unter: u32,
    saus: u32,
    free: Vec<u8>,
}

/// What one can keep count of, by place.
#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct Tally {
    out: Vec<Card>,
    sorts: Vec<Sort>,
    may: [Vec<Card>; 4],
    left: [u32; 4],
    free: [Vec<Option<u8>>; 4],
    taken: Option<[u32; 4]>,
    sides: Option<[Side; 2]>,
    sau: Option<Vec<usize>>,
}

#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct Sort {
    suit: Option<u8>,
    out: Vec<Card>,
    has: [String; 4],
}

#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct Side {
    places: Vec<usize>,
    points: u32,
    lacks: u32,
    won: bool,
}

pub struct Deal {
    pub(super) game: Game,
    pub(super) seat: usize,
    moves: Vec<usize>,
    said: Vec<Said>,
    /// Who took each trick, by seat.
    takers: Vec<usize>,
}

impl Deal {
    pub fn fresh(rules: Rules, seat: usize, seed: u64) -> Result<Deal, String> {
        Deal::at(seat, Game::new(rules, seed))
    }

    /// The deal of a record. A record may come from an older version or a damaged store, so nothing in it is taken for granted.
    pub fn restore(rules: Rules, seat: usize, dealt: &[usize], moves: &[usize]) -> Result<Deal, String> {
        let once = (0..32).all(|card| dealt.contains(&card));
        if dealt.len() != 32 || !once {
            return Err("these are not the 32 cards".into());
        }
        let packet = |at: usize| dealt[at..at + 4].iter().map(|card| bit(*card as Card)).sum();
        let mut deal = Deal::at(seat, Game::with(rules, std::array::from_fn(|seat| [packet(8 * seat), packet(8 * seat + 4)])))?;
        for action in moves {
            deal.play(*action)?;
        }
        Ok(deal)
    }

    fn at(seat: usize, game: Game) -> Result<Deal, String> {
        if seat > 3 {
            return Err(format!("there is no seat {seat}"));
        }
        Ok(Deal { game, seat, moves: vec![], said: vec![], takers: vec![] })
    }

    pub fn record(&self) -> Record {
        Record { cards: dealt(&self.game), moves: self.moves.clone() }
    }

    pub fn play(&mut self, action: usize) -> Result<(), String> {
        if action >= ACTIONS || self.game.legal() >> action & 1 == 0 {
            return Err(format!("move {action} is not open"));
        }
        self.said.extend(self.words(action));
        self.moves.push(action);
        let trick = self.game.trick;
        self.game.apply(action);
        if self.game.trick > trick {
            // Who takes a trick leads to the next (R27).
            self.takers.push(self.game.turn);
        }
        Ok(())
    }

    /// What this move is as a word. A no to Klopfen, Kontra, Re or the late Tout is not heard.
    fn words(&self, action: usize) -> Option<Said> {
        let named = |word| {
            let contract = Contract::named(action - NAME);
            (word, contract.class(), Some(contract.into()))
        };
        let (word, class, game) = match (self.game.phase, action) {
            (Phase::Say, PASS) => (Word::Weiter, 0, None),
            (Phase::Say, _) => (self.yes_word(), self.game.next_class()?, None),
            (Phase::Name, _) => named(Word::Game),
            (Phase::Tout, NAME..KONTRA) => named(Word::Tout),
            (Phase::Kontra, KONTRA) => (Word::Kontra, 0, None),
            (Phase::Re, KONTRA) => (Word::Re, 0, None),
            (Phase::Knock, KNOCK) => (Word::Klopfe, 0, None),
            _ => return None,
        };
        Some(Said { place: self.place(self.game.turn), word, class, game })
    }

    /// How the seat to speak says that it plays (R18 to R20).
    fn yes_word(&self) -> Word {
        let auction = self.game.auction;
        match auction.holder {
            None => Word::Spiele,
            Some(holder) if holder == self.game.turn => Word::Selbst,
            _ if auction.challenger == Some(self.game.turn) => Word::Haette,
            _ => Word::Auch,
        }
    }

    pub fn view(&self) -> View {
        let game = &self.game;
        let Sorted { hand, gap, .. } = self.lying(self.order());
        let trumps = game.contract.map_or(vec![], |contract| in_order(contract.trumps(), contract));
        let is_sie = game.contract.is_some_and(|contract| contract.kind == Kind::Sie);
        View {
            phase: code(game.phase),
            repeats: self.repeats(),
            dealer: self.place(3),
            turn: self.next().map(|seat| self.place(seat)),
            hidden: game.hands[self.seat].count_ones() as usize - hand.len(),
            hand,
            gap,
            said: self.said.clone(),
            holder: game.auction.holder.map(|seat| self.place(seat)),
            promised: game.auction.holder.map_or(0, |seat| game.auction.said[seat]),
            yes: self.yes(),
            game: game.contract.map(Named::from),
            declarer: game.declarer.map(|seat| self.place(seat)),
            partner: game.partner.filter(|seat| self.is_open(*seat)).map(|seat| self.place(seat)),
            stake: game.stake(),
            trick: game.best().map(|(best, _)| self.seen(&game.tricks[game.trick], best)),
            last: self.takers.last().map(|taker| self.seen(&game.tricks[self.takers.len() - 1], *taker)),
            won: self.by_place(game.won),
            sie: is_sie.then(|| trumps.clone()),
            trumps,
        }
    }

    /// The game the hand is sorted for: a Ruf until one is named. A Sie lies open before anybody could sort for it.
    pub(super) fn order(&self) -> Contract {
        self.game.contract.filter(|contract| contract.kind != Kind::Sie).unwrap_or(Contract::named(0))
    }

    fn lying(&self, contract: Contract) -> Sorted {
        let (own, trumps) = (self.game.own_cards(self.seat), contract.trumps());
        Sorted { hand: in_order(own, contract), gap: (own & trumps).count_ones() as usize, trumps: in_order(trumps, contract) }
    }

    pub(super) fn place(&self, seat: usize) -> usize {
        (seat + 4 - self.seat) % 4
    }

    pub(super) fn by_place<T: Copy>(&self, by_seat: [T; 4]) -> [T; 4] {
        std::array::from_fn(|place| by_seat[(self.seat + place) % 4])
    }

    fn seen(&self, trick: &engine::Trick, best: usize) -> Trick {
        Trick { cards: self.by_place(trick.cards), led: self.place(trick.leader), best: self.place(best) }
    }

    /// Who speaks or plays next. The questions around the first card go to all four and nobody sees to whom, so there it is whoever plays the
    /// next card: seat 0 leads, and as many cards lie there as seats have played.
    fn next(&self) -> Option<usize> {
        match self.game.phase {
            Phase::Over => None,
            Phase::Kontra | Phase::Re | Phase::Tout => Some(self.game.on_table),
            _ => Some(self.game.turn),
        }
    }

    /// Whether what is asked now has been asked before the lead already: Kontra always, and Re if the Kontra came then (R43).
    fn repeats(&self) -> bool {
        self.game.on_table > 0 && (self.game.phase == Phase::Kontra || self.game.phase == Phase::Re && self.game.kontra_before_lead)
    }

    /// Whether the person sees that this seat holds the called Sau: it is their own, or it has been played, or its holder said Re (R38, R40).
    /// What could be concluded beyond that is left to them.
    fn is_open(&self, partner: usize) -> bool {
        let played = self.game.called().is_some_and(|sau| self.game.played & bit(sau) != 0);
        partner == self.seat || played || self.game.re == Some(partner)
    }

    fn is_asked(&self) -> bool {
        self.game.phase != Phase::Over && self.game.turn == self.seat
    }

    fn yes(&self) -> Option<Yes> {
        if !self.is_asked() || self.game.phase != Phase::Say {
            return None;
        }
        Some(Yes { word: self.yes_word(), class: self.game.next_class()?, least: self.game.least()? })
    }

    /// The deal after a no to Kontra or Re, if the person is asked and plays the next card: that card may be picked at once.
    fn after_no(&self) -> Option<Game> {
        let is_question = matches!(self.game.phase, Phase::Kontra | Phase::Re);
        if !self.is_asked() || !is_question || self.next() != Some(self.seat) {
            return None;
        }
        let mut game = self.game.clone();
        game.phase = Phase::Play;
        Some(game)
    }

    /// What the person may do now, the cards as they lie in the hand.
    pub fn choices(&self) -> Vec<usize> {
        if !self.is_asked() {
            return vec![];
        }
        let open = self.game.legal() | self.after_no().map_or(0, |game| game.legal());
        let hand = self.lying(self.order()).hand.into_iter().map(usize::from);
        (PASS..ACTIONS).chain(hand).filter(|action| open >> action & 1 == 1).collect()
    }

    pub fn why(&self, action: usize) -> Option<Why> {
        if !self.is_asked() {
            return None;
        }
        self.after_no().as_ref().unwrap_or(&self.game).refusal(action).map(Why::from)
    }

    /// The hand as it would lie in this game.
    pub fn sorted(&self, name: usize) -> Result<Sorted, String> {
        Ok(self.lying(contract(name)?))
    }

    /// What the hand is in this game.
    pub fn strength(&self, name: usize) -> Result<Strength, String> {
        let facts::Strength { trumps, ober, unter, saus, free } = facts::strength(self.game.own_cards(self.seat), contract(name)?);
        Ok(Strength { trumps, ober, unter, saus, free })
    }

    /// What the person can keep count of, from the first card on, but not while something is asked; and in the end what was certain by then.
    pub fn tally(&self) -> Option<Tally> {
        let tally::Tally { out, sorts, may, left, free, taken, sides, sau } = self.known()?.tally();
        let sorted = |set: u32| in_order(set, self.order());
        let places = |seats: Vec<usize>| (0..4).filter(|place| seats.contains(&((self.seat + place) % 4))).collect::<Vec<_>>();
        let mut free = free;
        free.rotate_left(self.seat);
        let sort = |tally::Sort { suit, out, has }| Sort { suit, out: sorted(out), has: self.by_place(has).map(code) };
        let side = |tally::Side { seats, points, lacks, won }| Side { places: places(seats), points, lacks, won };
        Some(Tally {
            out: sorted(out),
            sorts: sorts.into_iter().map(sort).collect(),
            may: self.by_place(may).map(sorted),
            left: self.by_place(left),
            free,
            taken: taken.map(|taken| self.by_place(taken)),
            sides: sides.map(|sides| sides.map(side)),
            sau: sau.map(places),
        })
    }

    fn known(&self) -> Option<Known> {
        Known::of(&self.game, self.seat, &self.moves)
    }

    /// What a card does that the person may play now, or may pick while Kontra is asked for; none for any other. `counts`: by all that can be concluded, as in
    /// `tally`, wherever there is one.
    pub fn facts(&self, card: usize, counts: bool) -> Option<Facts> {
        if !self.is_asked() || card >= PASS {
            return None;
        }
        let facts::Facts { about, who, count, over, ours, there, does } = match if counts { self.known() } else { None } {
            Some(known) => facts::of_card_known(&self.game, card as Card, &known)?,
            None => facts::of_card(self.after_no().as_ref().unwrap_or(&self.game), card as Card)?,
        };
        let who = who.into_iter().map(|seat| self.place(seat)).collect();
        Some(Facts { about: about.map(code), who, count, over, ours, there, does: does.into_iter().map(Deed::from).collect() })
    }

    /// Whom the engine waits for.
    pub fn turn(&self) -> Option<usize> {
        (self.game.phase != Phase::Over).then(|| self.place(self.game.turn))
    }

    /// What the better of the engine's two players by rules of thumb would do there.
    pub fn plain(&self, random: u64) -> Result<usize, String> {
        self.turn().ok_or("the deal is over")?;
        Ok(bot::choose_carefully(&self.game, &mut Rng(random)))
    }

    pub fn question(&self) -> Result<Question, String> {
        self.turn().ok_or("the deal is over")?;
        Ok(asked(&self.game))
    }

    /// What whoever has the turn would be asked next if he said that he plays and all the others passed: which game. None where he cannot say it.
    pub fn if_yes(&self) -> Option<Question> {
        facts::if_yes(&self.game).as_ref().map(asked)
    }

    /// What the person would be asked next if he said no to Kontra or Re and nobody else doubles either: which card. None where he cannot pick one yet.
    pub fn if_no(&self) -> Option<Question> {
        self.after_no().as_ref().map(asked)
    }

    /// Whether nobody at a table would say that he plays with the hand of whoever is asked: it is too thin for a Ruf, and nobody has the game yet.
    pub fn is_thin(&self) -> bool {
        self.game.phase == Phase::Say && self.game.auction.holder.is_none() && bot::is_too_thin(self.game.hands[self.game.turn])
    }

    /// The question to which whoever names his game now has last said that he plays, as it was asked. None where no game is being named.
    pub fn before_yes(&self) -> Option<Question> {
        if self.game.phase != Phase::Name {
            return None;
        }
        self.last_asked(|_, action| action == PLAY)
    }

    /// The question for Kontra or Re to which whoever is asked for it once more now has said no before the lead, as it was asked. None where nothing is asked again.
    pub fn before_lead(&self) -> Option<Question> {
        if !self.repeats() {
            return None;
        }
        self.last_asked(|game, _| game.phase == self.game.phase && game.on_table == 0)
    }

    /// Of all that whoever has the turn now was asked before, the last question that is meant, by the deal as it stood and what he answered.
    fn last_asked(&self, is_meant: impl Fn(&Game, usize) -> bool) -> Option<Question> {
        let Record { cards, moves } = self.record();
        let mut deal = Deal::restore(self.game.rules, self.seat, &cards, &[]).ok()?;
        let mut last = None;
        for action in moves {
            if deal.game.turn == self.game.turn && is_meant(&deal.game, action) {
                last = Some(asked(&deal.game));
            }
            deal.play(action).ok()?;
        }
        last
    }

    /// The move to be made in place of the first of these, which are the open ones in the order in which a network likes them: another card only in the
    /// last tricks, if counting finds that it is paid more. `hands` is who the network thinks holds each card, three numbers a card, if it says so: then the
    /// deals that are counted out are the likely ones, one trick more is counted, and what a card is paid more has to be more than chance.
    pub fn counted(&self, order: &[usize], hands: Option<&[f32]>) -> Result<usize, String> {
        let first = *order.first().ok_or("there is no move")?;
        let is_card = |action: &usize| self.game.phase == Phase::Play && *action < PASS && self.game.legal() >> *action & 1 == 1;
        let open: Vec<Card> = order.iter().filter(|action| is_card(action)).map(|card| *card as Card).collect();
        if !is_card(&first) {
            return Ok(first);
        }
        let Some(hands) = hands else { return Ok(endgame::counted(&self.game, &open).into()) };
        let odds = count::odds(hands).ok_or(NO_HANDS)?;
        Ok(count::at_the_table(&self.game, &open, &odds).into())
    }

    /// The deal for the engine in the worker, where a card of it is to be counted out, as whoever has the turn knows it: the cards that he has not seen lie
    /// in it as they may, and not as they do. None in the first trick, and where a single card may go.
    pub fn position(&self) -> Option<Position> {
        let game = count::as_known(&self.game, EFFORT)?;
        let known = Deal { game, seat: self.seat, moves: self.moves.clone(), said: vec![], takers: vec![] };
        let Record { cards, moves } = known.record();
        Some(Position { rules: self.game.rules.into(), cards, moves })
    }

    /// What counting makes of a card in such a position. `order` are the open cards in the order in which a network likes them, and `hands` what it says of
    /// the other hands: a number for each of the three and each card, the larger, the likelier. Without them all deals that fit are as likely.
    pub fn best(&self, order: &[usize], hands: Option<&[f32]>) -> Result<Best, String> {
        let (order, odds) = self.to_count(order, hands)?;
        let effort = if self.game.trick > EFFORT.from { LATER } else { EFFORT };
        let (card, second) = count::best_and_second(&self.game, &order, effort, odds.as_deref());
        Ok(Best { card, second })
    }

    /// How much less each of the others would bring than the first of `order` in such a position, on average over other deals than those over which `best`
    /// counts. None where that is not counted, or takes too long.
    pub fn apart(&self, order: &[usize], hands: Option<&[f32]>) -> Result<Option<Vec<Less>>, String> {
        let (order, odds) = self.to_count(order, hands)?;
        let apart = count::apart(&self.game, &order, TO_LOOK_BACK, odds.as_deref());
        Ok(apart.map(|apart| {
            order[1..]
                .iter()
                .zip(apart)
                .map(|(card, apart)| Less { card: *card, less: apart.less, error: apart.error, worse: apart.worse, better: apart.better })
                .collect()
        }))
    }

    /// When this card would have been better than that of the KI, `beside`, which brings more on average. None where there is no such case, which is mostly so,
    /// or where nothing is counted.
    pub fn only_if(&self, card: usize, beside: usize, hands: Option<&[f32]>) -> Result<Option<Only>, String> {
        let open = |card: usize| self.game.phase == Phase::Play && card < PASS && self.game.legal() >> card & 1 == 1;
        if card == beside || !open(card) || !open(beside) {
            return Err("these are not two open cards".into());
        }
        let odds = hands.map(|hands| count::odds(hands).ok_or(NO_HANDS)).transpose()?;
        let case = count::only_if(&self.game, [card as Card, beside as Card], TO_FIND_OUT_WHEN, odds.as_deref());
        // In a position that is counted elsewhere the seat is not told, but it is that of whoever has the turn.
        let place = |seat: usize| (seat + 4 - self.game.turn) % 4;
        Ok(case.map(|case| match case {
            Case::Has(seat, card) => Only { place: place(seat), card: Some(card), suit: None },
            Case::Lacks(seat, suit) => Only { place: place(seat), card: None, suit },
        }))
    }

    /// The open cards in this order, and what a network says of the other hands, as the engine takes them.
    fn to_count(&self, order: &[usize], hands: Option<&[f32]>) -> Result<(Vec<Card>, Option<Vec<f32>>), String> {
        let open: Vec<usize> = (0..PASS).filter(|card| self.game.phase == Phase::Play && self.game.legal() >> card & 1 == 1).collect();
        if order.is_empty() || order.len() != open.len() || !open.iter().all(|card| order.contains(card)) {
            return Err("these are not the open cards".into());
        }
        let odds = hands.map(|hands| count::odds(hands).ok_or(NO_HANDS)).transpose()?;
        Ok((order.iter().map(|card| *card as Card).collect(), odds))
    }

    /// The same for a network that needs the rules of thumb beside it: as the last to play also a card that gives the other side less or his own more,
    /// and of two trumps that are thrown away the lower.
    pub fn corrected(&self, action: usize) -> usize {
        if action < PASS {
            endgame::corrected(&self.game, action as Card).into()
        } else {
            action
        }
    }

    pub fn bill(&self) -> Option<Bill> {
        let engine::Bill { won, points, tricks, parts, value, paid } = self.game.bill()?;
        let side = [self.game.declarer, self.game.partner].into_iter().flatten().map(|seat| self.place(seat)).collect();
        let parts = parts.into_iter().map(Item::from).collect();
        Some(Bill { side, won, points, tricks, parts, value, paid: self.by_place(paid), all: self.tricks() })
    }

    /// The tricks that are whole, each with who took it and what it is worth.
    pub(super) fn tricks(&self) -> Vec<Counted> {
        let whole = self.game.tricks.iter().zip(&self.takers);
        whole.map(|(trick, taker)| self.counted_up(trick, *taker)).collect()
    }

    /// The one that lies on the table, with whoever has it so far.
    pub(super) fn begun(&self) -> Option<Counted> {
        let (best, _) = self.game.best()?;
        Some(self.counted_up(&self.game.tricks[self.game.trick], best))
    }

    fn counted_up(&self, trick: &engine::Trick, best: usize) -> Counted {
        let points = trick.cards.iter().flatten().map(|card| u32::from(engine::points(*card))).sum();
        Counted { trick: self.seen(trick, best), points }
    }
}

/// The 32 cards as a record holds them.
pub(super) fn dealt(game: &Game) -> Vec<usize> {
    let packets = (0..4).flat_map(|seat| [game.first[seat], game.dealt[seat] & !game.first[seat]]);
    packets.flat_map(cards).map(usize::from).collect()
}

/// What whoever has the turn knows, and which moves are open to him.
fn asked(game: &Game) -> Question {
    let mut planes = vec![0; PLANES * CARDS];
    observe(game, game.turn, &mut planes);
    let mask = (0..ACTIONS).map(|action| (game.legal() >> action & 1) as u8).collect();
    Question { planes: Bytes(planes), mask: Bytes(mask) }
}

/// The page's codes are the engine's names with a small first letter.
pub fn code(name: impl Debug) -> String {
    let mut code = format!("{name:?}");
    if let Some(first) = code.get_mut(..1) {
        first.make_ascii_lowercase();
    }
    code
}

fn contract(name: usize) -> Result<Contract, String> {
    if name < NAMES {
        Ok(Contract::named(name))
    } else {
        Err(format!("there is no game {name}"))
    }
}

/// The trumps, then Eichel, Gras, Herz and Schellen, each from the highest down. They are put in one by one, as the library's way to sort them would
/// take 15 kB of the module.
pub(super) fn in_order(set: u32, contract: Contract) -> Vec<Card> {
    let group = |card: Card| if contract.trumps() & bit(card) != 0 { 0 } else { 1 + (card >> 3) };
    let rank = |card: Card| (group(card), Reverse(contract.power(card)));
    let mut sorted = vec![];
    for card in cards(set) {
        sorted.insert(sorted.partition_point(|other| rank(*other) < rank(card)), card);
    }
    sorted
}

#[cfg(test)]
pub(super) mod tests {
    use std::collections::{HashMap, HashSet};

    use super::*;

    const RUF_GRAS: usize = NAME + 1;
    const WENZ: usize = NAME + 3;
    const FARBWENZ_GRAS: usize = NAME + 6;
    const SOLO_EICHEL: usize = NAME + 9;
    const TOUT: usize = 10;

    /// Everything the engine can be asked to play.
    pub(crate) fn everything() -> Rules {
        Rules { farbwenz: true, geier: true, klopfen: true, ..Rules::default() }
    }

    /// The engine's own player moves. It never says Klopfen, Kontra, Re or a late Tout, so those come by chance.
    pub(crate) fn next(deal: &Deal, rng: &mut Rng) -> usize {
        if matches!(deal.game.phase, Phase::Say | Phase::Name | Phase::Play) {
            return deal.plain(rng.draw()).unwrap();
        }
        let open: Vec<usize> = (0..ACTIONS).filter(|action| deal.game.legal() >> action & 1 == 1).collect();
        open[rng.below(open.len())]
    }

    /// Every state of 500 deals, from the first to the last, as each of the four sees it.
    fn every_state(mut look: impl FnMut(&[Deal; 4], &mut Rng)) {
        for seed in 0..500 {
            let rules = if seed % 2 == 0 { Rules::default() } else { everything() };
            let mut deals: [Deal; 4] = std::array::from_fn(|seat| Deal::fresh(rules, seat, seed).unwrap());
            let mut rng = Rng(seed);
            look(&deals, &mut rng);
            while deals[0].turn().is_some() {
                let action = next(&deals[0], &mut rng);
                for deal in &mut deals {
                    deal.play(action).unwrap();
                }
                look(&deals, &mut rng);
            }
        }
    }

    /// Cards as RULES.md writes them: E G H S, then A 10 K O U 9 8 7.
    pub(crate) fn set(text: &str) -> u32 {
        let rank = |name: &str| ["7", "8", "9", "U", "O", "K", "10", "A"].iter().position(|rank| *rank == name).expect("a rank");
        text.split_whitespace().map(|name| 1 << ("EGHS".find(&name[..1]).expect("a suit") * 8 + rank(&name[1..]))).sum()
    }

    pub(crate) fn names(hand: &[Card]) -> String {
        let name = |card: &Card| format!("{}{}", &"EGHS"[*card as usize / 8..][..1], ["7", "8", "9", "U", "O", "K", "10", "A"][*card as usize & 7]);
        hand.iter().map(name).collect::<Vec<_>>().join(" ")
    }

    /// The hands named, and the rest dealt out in order to the seats that have too few, as a record holds them.
    pub(crate) fn table(hands: [&str; 4]) -> Vec<usize> {
        let hands = hands.map(set);
        let mut rest = cards(!hands.iter().fold(0u32, |all, hand| all | hand));
        let mut dealt = vec![];
        for hand in hands {
            let missing = 8 - hand.count_ones() as usize;
            dealt.extend(cards(hand).chain(rest.by_ref().take(missing)).map(usize::from));
        }
        dealt
    }

    /// The same deal as the person knows it, with every card they have not seen dealt anew; none if one of the moves could not have been made then.
    fn another_world(deal: &Deal, rng: &mut Rng) -> Option<Deal> {
        let (game, me) = (&deal.game, deal.seat);
        let mut unseen: Vec<Card> = cards(!game.played & !game.own_cards(me)).collect();
        for i in (1..unseen.len()).rev() {
            unseen.swap(i, rng.below(i + 1));
        }
        let mut dealt = vec![];
        for seat in 0..4 {
            let played = game.tricks.iter().filter_map(|trick| trick.cards[seat]).map(bit).sum::<u32>();
            // Asked for Klopfen the person knows which four came first; nobody ever knows it of the others.
            let (first, known) = if seat == me { (game.first[me], played | game.own_cards(me)) } else { (0, played) };
            let missing = 8 - known.count_ones() as usize;
            dealt.extend(cards(first).chain(cards(known & !first)).chain(unseen.drain(..missing)).map(usize::from));
        }
        Deal::restore(game.rules, me, &dealt, &deal.moves).ok()
    }

    /// R38: wherever the hidden cards may lie, the person is shown the same.
    #[test]
    fn nothing_shown_tells_what_the_person_cannot_know() {
        let (mut worlds, mut other_partner) = (0, 0);
        every_state(|deals, rng| {
            for deal in deals {
                let Some(world) = another_world(deal, rng) else { continue };
                assert_eq!(world.view(), deal.view(), "seat {} after {:?}", deal.seat, deal.moves);
                assert_eq!((world.choices(), world.turn(), world.bill()), (deal.choices(), deal.turn(), deal.bill()));
                assert!((0..ACTIONS).all(|action| (world.why(action), world.facts(action, false)) == (deal.why(action), deal.facts(action, false))));
                assert_eq!(world.tally(), deal.tally(), "seat {} after {:?}", deal.seat, deal.moves);
                if deal.is_asked() && deal.moves.len() % 4 == 0 {
                    assert!((0..PASS).all(|card| world.facts(card, true) == deal.facts(card, true)), "seat {} after {:?}", deal.seat, deal.moves);
                }
                assert!((0..NAMES).all(|name| (world.sorted(name), world.strength(name)) == (deal.sorted(name), deal.strength(name))));
                // Nor would another player at that seat, who is asked and corrected as here.
                if deal.is_asked() {
                    assert_eq!((world.question(), world.if_yes(), world.before_yes()), (deal.question(), deal.if_yes(), deal.before_yes()));
                    assert_eq!((world.before_lead(), world.if_no()), (deal.before_lead(), deal.if_no()));
                    assert_eq!((world.is_thin(), world.position()), (deal.is_thin(), deal.position()));
                    assert!((0..ACTIONS).all(|action| world.corrected(action) == deal.corrected(action)));
                    let order = deal.choices();
                    assert!((0..order.len()).all(|at| world.counted(&order[at..], None) == deal.counted(&order[at..], None)));
                    // What a network thinks of the hidden hands changes the answer, and where they really lie does not.
                    let hands: Vec<f32> = (0..96).map(|_| rng.below(1000) as f32 / 200.0).collect();
                    if deal.moves.len() % 3 == 0 {
                        assert_eq!(world.counted(&order, Some(&hands)), deal.counted(&order, Some(&hands)));
                    }
                }
                worlds += 1;
                other_partner += usize::from(world.game.partner != deal.game.partner);
            }
        });
        assert!(worlds > 10_000 && other_partner > 1_000, "{worlds} worlds, in {other_partner} of them another partner");
    }

    /// The engine in the worker gets another deal than the one on the table, and finds the same card for it.
    #[test]
    fn a_position_is_counted_out_elsewhere_as_it_would_be_at_the_table() {
        let (mut positions, mut other_hands, mut counted, mut changed, mut without, mut when) = (0, 0, 0, 0, 0, 0);
        every_state(|deals, rng| {
            let deal = &deals[0];
            let open: Vec<usize> = (0..PASS).filter(|card| deal.game.phase == Phase::Play && deal.game.legal() >> card & 1 == 1).collect();
            let position = deal.position();
            assert_eq!(position.is_some(), open.len() > 1 && deal.game.trick >= 1, "after {:?}", deal.moves);
            let Some(Position { rules, cards, moves }) = position else { return };
            let known = Deal::restore(rules.into(), 0, &cards, &moves).unwrap();
            assert_eq!((known.question(), known.game.rules), (deal.question(), deal.game.rules));
            positions += 1;
            other_hands += usize::from(known.game.hands != deal.game.hands);
            // To count takes a moment, so that is done with one of some.
            if rng.below(40) > 0 {
                return;
            }
            let order = [&open[1..], &open[..1]].concat();
            let hands: Vec<f32> = (0..96).map(|_| rng.below(100) as f32 / 25.0).collect();
            for hands in [Some(&hands[..]), None] {
                let best = deal.best(&order, hands).unwrap();
                assert_eq!(known.best(&order, hands), Ok(best));
                assert!(
                    open.contains(&best.card.into())
                        && best.second.is_none_or(|second| (usize::from(best.card), usize::from(second)) == (order[0], order[1]))
                );
                counted += 1;
                changed += usize::from(usize::from(best.card) != order[0]);
                without += usize::from(best.second.is_none());
                // So is what a card has cost, and when it would have been the better one. The seats are counted from whoever has the turn, wherever he sits.
                let first = usize::from(best.card);
                let order: Vec<usize> = [first].into_iter().chain(order.iter().copied().filter(|card| *card != first)).collect();
                let apart = deal.apart(&order, hands).unwrap();
                assert_eq!(known.apart(&order, hands), Ok(apart.clone()));
                let Some(dearest) = apart.and_then(|all| all.into_iter().max_by(|one, other| one.less.total_cmp(&other.less))) else { continue };
                assert!(dearest.worse + dearest.better <= 1.0001 && (dearest.less <= 0.0 || dearest.worse > 0.0), "{dearest:?}");
                let only = deal.only_if(dearest.card.into(), first, hands).unwrap();
                assert_eq!(known.only_if(dearest.card.into(), first, hands), Ok(only));
                let Some(Only { place, card, suit }) = only else { continue };
                let unseen = !deal.game.played & !deal.game.hands[deal.game.turn];
                assert!((1..4).contains(&place) && card.is_none_or(|card| unseen & bit(card) != 0 && suit.is_none()), "{only:?}");
                when += 1;
            }
            assert!(deal.only_if(open[0], open[0], None).is_err() && deal.only_if(open[0], PASS, None).is_err(), "two open cards are needed");
        });
        assert!(positions > 5_000 && other_hands > 4_000, "{positions} positions, in {other_hands} of them the others hold other cards");
        assert!(counted > 200 && changed > 40 && without > changed, "{counted} counted, {changed} changed, {without} without a second choice");
        assert!(when > 5, "{when} times it is told when another card would have been better");
    }

    #[test]
    fn whoever_can_say_that_he_plays_is_asked_ahead_for_his_game() {
        let (mut thin, mut good, mut others) = (0, 0, 0);
        every_state(|deals, _| {
            let deal = &deals[0];
            let can_say_it = deal.game.phase == Phase::Say && deal.game.legal() >> PLAY & 1 == 1;
            assert_eq!(deal.before_yes().is_some(), deal.game.phase == Phase::Name);
            let Some(yes) = deal.if_yes() else {
                // Nor is a hand too thin for what nobody asks.
                assert!(!can_say_it && (deal.game.phase == Phase::Say || !deal.is_thin()));
                return;
            };
            assert!(can_say_it);
            // It is the question that comes if the others do pass.
            let mut played = Deal::restore(deal.game.rules, 0, &deal.record().cards, &deal.moves).unwrap();
            played.play(PLAY).unwrap();
            while played.game.phase == Phase::Say {
                played.play(PASS).unwrap();
            }
            assert_eq!((played.game.phase, played.game.turn), (Phase::Name, deal.game.turn));
            assert_eq!(yes, played.question().unwrap());
            // And as he names it, what he has said yes to is still known.
            assert_eq!(played.before_yes(), deal.question().ok());
            let is_first = deal.game.auction.holder.is_none();
            let is_thin = deal.is_thin();
            assert_eq!(is_thin, is_first && bot::is_too_thin(deal.game.hands[deal.game.turn]));
            thin += usize::from(is_thin);
            good += usize::from(is_first && !is_thin);
            others += usize::from(!is_first);
        });
        assert!(thin > 200 && good > 200 && others > 200, "{thin} thin, {good} good, {others} against somebody");
    }

    /// A card says what it does wherever the person may play or pick it, and nowhere else; and with 500 deals everything has been said.
    #[test]
    fn every_open_card_says_what_it_does() {
        let (mut abouts, mut deeds) = (HashSet::new(), HashSet::new());
        every_state(|deals, _| {
            for deal in deals {
                let choices = deal.choices();
                for card in 0..ACTIONS {
                    let facts = deal.facts(card, false);
                    assert_eq!(facts.is_some(), card < PASS && choices.contains(&card), "{card} at seat {} after {:?}", deal.seat, deal.moves);
                    let Some(Facts { about, who, does, .. }) = facts else { continue };
                    // Nobody is told of himself, and the others come in the order in which they play.
                    assert!(who.iter().all(|place| (1..4).contains(place)) && who.windows(2).all(|two| two[0] < two[1]));
                    abouts.extend(about);
                    deeds.extend(does.iter().map(|deed| deed.what));
                }
            }
        });
        let codes = ["comes", "safe", "higher", "ruffed", "under", "top", "takes", "open", "misses", "ours", "oursOpen", "robs"];
        assert_eq!(abouts, codes.map(String::from).into());
        assert_eq!(deeds, HashSet::from(["seeks", "draws", "runs", "smears", "gives", "adds", "lowest", "least", "frees", "fresh"]));
    }

    /// The third trick of a Ruf on the Gras-Sau, which seat 1 has: the one who plays sits at seat 0, and seat 3 comes before him.
    #[test]
    fn what_a_card_does_is_told_by_place() {
        let hands = ["GO SO EU HU H9 E10 E7 G8", "HK H7 EA E8 GA G7 SK S7", "HA EK E9 GK G9 SA S10 S8", "EO HO GU SU H10 H8 G10 S9"];
        let cards = |names: &str| names.split_whitespace().map(|name| set(name).trailing_zeros() as usize).collect::<Vec<_>>();
        let before =
            [vec![PLAY, PASS, PASS, PASS, RUF_GRAS, PASS, PASS, PASS, PASS], cards("GO"), vec![PASS, PASS, PASS, KONTRA], vec![PASS; 4]].concat();
        let moves = [before, cards("H7 HA EO G10 G8 GA G9 HK S10")].concat();
        let deal = Deal::restore(Rules::default(), 3, &table(hands), &moves).unwrap();
        let facts = |name: &str| deal.facts(cards(name)[0], false);
        let expected = Facts { about: Some("open".into()), who: vec![1], count: 0, over: None, ours: Some(false), there: 16, does: vec![] };
        assert_eq!(facts("GU"), Some(expected));
        let least = Deed { what: "least", suit: None, points: 0 };
        assert_eq!(
            facts("H8"),
            Some(Facts { about: Some("misses".into()), who: vec![], count: 0, over: None, ours: Some(false), there: 14, does: vec![least] })
        );
        assert_eq!(
            (facts("S9"), facts("EO"), deal.facts(PASS, true), deal.facts(usize::MAX, false)),
            (None, None, None, None),
            "closed, played, and no cards"
        );
        let expected = Strength { trumps: 5, ober: 1, unter: 2, saus: 0, free: vec![EICHEL, GRAS] };
        assert_eq!(deal.strength(RUF_GRAS - NAME), Ok(expected), "what is left of the hand");
        assert!(deal.strength(NAMES).is_err());

        // The same position counted: four trumps are out, and seat 2, the last by place, has none.
        let Tally { out, sorts, may, left, free, taken, sides, sau } = deal.tally().unwrap();
        assert_eq!(names(&out), "SO EU HU H9 EA E10 EK E9 E8 E7 GK G7 SA SK S8 S7");
        let told = |Sort { suit, out, has }: &Sort| (*suit, names(out), has.join(" "));
        let expected = [
            (None, "SO EU HU H9", "has may may free"),
            (Some(EICHEL), "EA E10 EK E9 E8 E7", "free may may may"),
            (Some(GRAS), "GK G7", "free may may may"),
            (Some(SCHELLEN), "SA SK S8 S7", "has may may may"),
        ];
        assert_eq!(sorts.iter().map(told).collect::<Vec<_>>(), expected.map(|(suit, out, has)| (suit, out.into(), has.into())));
        assert_eq!(
            may.each_ref().map(|cards| names(cards)),
            ["HO GU SU H10 H8 S9", &names(&out), &names(&out), "EA E10 EK E9 E8 E7 GK G7 SA SK S8 S7"]
        );
        assert_eq!((left, free, taken, sau), ([6, 6, 5, 5], [vec![], vec![], vec![], vec![None]], Some([17, 0, 21, 0]), None));
        let side = |places: [usize; 2], points, lacks| Side { places: places.to_vec(), points, lacks, won: false };
        assert_eq!(sides, Some([side([0, 3], 17, 43), side([1, 2], 21, 40)]));
        // While a Kontra is asked for there is nothing to keep count of, nor before a card lies.
        for moves in [&moves[..9], &moves[..10], &moves[..5]] {
            assert_eq!(Deal::restore(Rules::default(), 3, &table(hands), moves).unwrap().tally(), None);
        }
    }

    #[test]
    fn only_a_card_is_changed_and_only_for_an_open_one() {
        let (mut kept, mut changed) = (0, 0);
        every_state(|deals, _| {
            let deal = &deals[0];
            for action in 0..ACTIONS {
                // After this one a network likes all the others, whether they are open or not.
                let order: Vec<usize> = [action].into_iter().chain(0..ACTIONS).collect();
                let thinks = [1.0; 96];
                let hands = (action % 7 == deal.moves.len() % 7).then_some(&thinks[..]);
                for better in [deal.corrected(action), deal.counted(&order, None).unwrap(), deal.counted(&order, hands).unwrap()] {
                    if better == action {
                        kept += 1;
                        continue;
                    }
                    let open = deal.game.legal();
                    assert!(action < PASS && open >> action & 1 == 1 && open >> better & 1 == 1, "{action} becomes {better} after {:?}", deal.moves);
                    changed += 1;
                }
            }
        });
        assert!(kept > 100_000 && changed > 1_000, "{kept} kept, {changed} changed");
    }

    #[test]
    fn every_closed_card_and_game_has_a_reason() {
        let mut reasons = HashSet::new();
        every_state(|deals, _| {
            for deal in deals {
                let (choices, hand) = (deal.choices(), deal.view().hand);
                let plays_a_card = choices.iter().any(|action| *action < PASS);
                for action in 0..ACTIONS {
                    let is_question = match action {
                        0..PASS => plays_a_card && hand.contains(&(action as Card)),
                        NAME..KONTRA => deal.is_asked() && deal.game.phase == Phase::Name && deal.game.rules.offers(Contract::named(action - NAME)),
                        _ => false,
                    };
                    let why = deal.why(action);
                    assert_eq!(why.is_some(), is_question && !choices.contains(&action), "{action} at seat {} after {:?}", deal.seat, deal.moves);
                    reasons.extend(why.map(|why| why.reason));
                }
            }
        });
        assert_eq!(reasons, HashSet::from(["trump", "suit", "sought", "stays", "only", "own", "missing", "less"]));
    }

    /// What the bill is made of: what adds up by its value, what multiplies by its factor, and how many there are if it is more than one.
    fn made_of(bill: &Bill) -> String {
        let line = |part: &Item| {
            let count = if part.count > 1 { format!("{} ", part.count) } else { String::new() };
            let amount = if part.times > 1 { format!("x{}", part.times) } else { part.value.to_string() };
            format!("{count}{} {amount}", part.what)
        };
        bill.parts.iter().map(line).collect::<Vec<_>>().join(", ")
    }

    /// The bill for seat 0, which plays this game: the deal over, with these points and tricks for its side, and doubled by these.
    fn billed(hands: [&str; 4], name: usize, points: u32, tricks: u8, doubled: &str) -> Bill {
        let has = |word: &str| doubled.split(", ").any(|other| other == word);
        let knocks = [has("one knock") || has("two knocks"), has("two knocks"), false, false];
        let first = knocks.map(|knocks| if knocks { KNOCK } else { PASS });
        let moves: Vec<usize> = first.into_iter().chain([PLAY, PASS, PASS, PASS, name]).collect();
        let mut deal = Deal::restore(everything(), 0, &table(hands), &moves).unwrap();
        let game = &mut deal.game;
        (game.kontra, game.re) = (has("Kontra").then_some(3), has("Re").then_some(0));
        (game.taken, game.won) = ([points, 0, 120 - points, 0], [tricks, 0, 8 - tricks, 0]);
        game.phase = Phase::Over;
        deal.bill().unwrap()
    }

    /// The declarers of a Rufspiel with the Gras-Sau, whose run ends after 1, 2 or 3.
    const RUN_1: [&str; 4] = ["EO HO SO SU HA H10 H9 G7", "GA G10 SA S10 S7 S8 S9 E7", "GO", ""];
    const RUN_2: [&str; 4] = ["EO GO SO SU HA H10 H9 G7", "GA G10 SA S10 S7 S8 S9 E7", "HO", ""];
    const RUN_3: [&str; 4] = ["EO GO HO SU HA H10 H9 G7", "GA G10 SA S10 S7 S8 S9 E7", "SO", ""];

    /// Example 3 of RULES.md.
    #[test]
    fn schneider_and_schwarz_are_billed_to_the_point() {
        let (game, schneider, schwarz) = ("game 20", "game 20, schneider 10", "game 20, schneider 10, schwarz 10");
        for (points, tricks, each, parts) in [
            (120, 8, 40, schwarz),
            (120, 7, 30, schneider),
            (91, 6, 30, schneider),
            (90, 6, 20, game),
            (61, 4, 20, game),
            (60, 4, -20, game),
            (31, 3, -20, game),
            (30, 3, -30, schneider),
            (0, 1, -30, schneider),
            (0, 0, -40, schwarz),
        ] {
            let bill = billed(RUN_1, RUF_GRAS, points, tricks, "");
            let expected = (parts.into(), each > 0, i32::abs(each), [each, each, -each, -each]);
            assert_eq!((made_of(&bill), bill.won, bill.value, bill.paid), expected, "{points} points in {tricks} tricks");
            assert_eq!((bill.side, bill.points, bill.tricks), (vec![0, 1], [points, 120 - points], [tricks, 8 - tricks]));
        }
    }

    /// Example 4 of RULES.md.
    #[test]
    fn the_laufenden_are_billed_from_two_or_three_on() {
        for (hands, name, run) in [
            (["EO GO SO H7 G7 S7 E7 E8", "GA G10 GK G9 G8 S8 S9 SK", "", ""], RUF_GRAS, 0),
            (["SO H7 H8 H9 G7 S7 E7 E8", "GA G10 GK G9 G8 S8 S9 SK", "", ""], RUF_GRAS, 3),
            (["EO HO H7 H8 G7 S7 E7 E8", "GA GO SO S8 S9 SK S10 SA", "EU", ""], RUF_GRAS, 4),
            (["EO GO HO SO EU HU E7 E8", "", "", ""], SOLO_EICHEL, 5),
            (["EU GU SU E7 E8 E9 G7 G8", "", "", ""], WENZ, 2),
            (["SU E7 E8 E9 G7 G8 G9 H7", "", "", ""], WENZ, 3),
            (["GU HU SU E7 E8 E9 G7 G8", "", "", ""], WENZ, 0),
        ] {
            let price = if name == RUF_GRAS { 20 } else { 50 };
            let laufende = if run > 0 { format!(", {run} laufende {}", 10 * run) } else { String::new() };
            let bill = billed(hands, name, 61, 4, "");
            assert_eq!((made_of(&bill), bill.value), (format!("game {price}{laufende}"), price + 10 * run), "{hands:?}");
        }
    }

    /// Example 5 of RULES.md.
    #[test]
    fn every_price_is_billed_as_in_the_examples() {
        let alone = |hand| [hand, "", "", ""];
        for (hands, name, points, tricks, doubled, parts, paid) in [
            (RUN_1, RUF_GRAS, 95, 7, "", "game 20, schneider 10", [30, 30, -30, -30]),
            (RUN_3, RUF_GRAS, 95, 7, "Kontra, Re", "game 20, schneider 10, 3 laufende 30, kontra x2, re x2", [240, 240, -240, -240]),
            (RUN_2, RUF_GRAS, 60, 4, "Kontra", "game 20, kontra x2", [-40, -40, 40, 40]),
            (
                alone("EO GO HO EU E7 E8 G7 S7"),
                SOLO_EICHEL,
                30,
                3,
                "Kontra",
                "game 50, schneider 10, 3 laufende 30, kontra x2",
                [-540, 180, 180, 180],
            ),
            (alone("EU GU HU SU G7 G8 S7 S8"), WENZ, 0, 0, "", "game 50, schneider 10, schwarz 10, 4 laufende 40", [-330, 110, 110, 110]),
            (alone("EO GO HO SO GU E7 E8 EA"), SOLO_EICHEL + TOUT, 120, 8, "", "game 50, 4 laufende 40, tout x2", [540, -180, -180, -180]),
            (
                alone("EO GO HO SO GU E7 E8 EA"),
                SOLO_EICHEL + TOUT,
                118,
                7,
                "Kontra",
                "game 50, 4 laufende 40, tout x2, kontra x2",
                [-1080, 360, 360, 360],
            ),
            (RUN_3, RUF_GRAS, 70, 5, "one knock, Kontra", "game 20, 3 laufende 30, klopfen x2, kontra x2", [200, 200, -200, -200]),
            (
                alone("EO GO HO EU E7 E8 EA E10"),
                SOLO_EICHEL,
                120,
                8,
                "two knocks",
                "game 50, schneider 10, schwarz 10, 3 laufende 30, 2 klopfen x4",
                [1200, -400, -400, -400],
            ),
            (alone("EU GU SU GA G10 GK EA SA"), FARBWENZ_GRAS, 95, 7, "", "game 50, schneider 10", [180, -60, -60, -60]),
        ] {
            let bill = billed(hands, name, points, tricks, doubled);
            assert_eq!((made_of(&bill).as_str(), bill.paid), (parts, paid), "{hands:?}");
        }
        // Seat 1 has all eight at once; seen from seat 2 it sits at the last place.
        let sie = Deal::restore(Rules::default(), 2, &table(["", "EO GO HO SO EU GU HU SU", "", ""]), &[]).unwrap();
        let bill = sie.bill().unwrap();
        assert_eq!((made_of(&bill).as_str(), bill.value, bill.paid), ("game 50, 8 laufende 80, sie x4", 520, [-520, -520, -520, 1560]));
        assert_eq!((bill.side, bill.won, bill.all), (vec![3], true, vec![]), "it is not played out");
    }

    #[test]
    fn the_bill_of_every_deal_is_what_the_engine_pays() {
        let (mut bills, mut thrown_in) = (0, 0);
        every_state(|deals, _| {
            for deal in deals {
                let Some(bill) = deal.bill() else {
                    assert!(deal.turn().is_some() || deal.game.contract.is_none(), "only a deal that was thrown in ends without one");
                    thrown_in += usize::from(deal.turn().is_none());
                    continue;
                };
                assert_eq!(bill.paid, deal.by_place(deal.game.payment));
                let sum: i32 = bill.parts.iter().map(|part| part.value).sum();
                assert_eq!(bill.value, sum * bill.parts.iter().map(|part| part.times).product::<i32>());
                assert_eq!(bill.paid.map(i32::abs).into_iter().min(), Some(bill.value), "what one pays another");
                assert_eq!(bill.paid.map(|paid| paid > 0), std::array::from_fn(|place| bill.side.contains(&place) == bill.won));
                let (side, all) = (&bill.side, &bill.all);
                let taken = |ours: bool| all.iter().filter(move |counted| side.contains(&counted.trick.best) == ours);
                assert_eq!(bill.points, [true, false].map(|ours| taken(ours).map(|counted| counted.points).sum()));
                assert_eq!(bill.tricks, [true, false].map(|ours| taken(ours).count() as u8));
                bills += 1;
            }
        });
        assert!(bills > 1_000 && thrown_in > 100, "{bills} bills, {thrown_in} thrown in");
    }

    #[test]
    fn a_record_gives_the_same_deal_after_every_move() {
        every_state(|deals, _| {
            for deal in deals {
                let Record { cards, moves } = deal.record();
                let again = Deal::restore(deal.game.rules, deal.seat, &cards, &moves).unwrap();
                assert_eq!((again.game == deal.game, again.view(), again.choices()), (true, deal.view(), deal.choices()));
                assert_eq!((again.record(), again.bill()), (deal.record(), deal.bill()));
            }
        });
    }

    #[test]
    fn what_cannot_be_is_an_error_and_no_panic() {
        let mut deal = Deal::fresh(Rules::default(), 1, 5).unwrap();
        let mut rng = Rng(5);
        while deal.turn().is_some() {
            deal.play(next(&deal, &mut rng)).unwrap();
        }
        let Record { cards, moves } = deal.record();
        let refused = |seat: usize, cards: &[usize], moves: &[usize]| Deal::restore(Rules::default(), seat, cards, moves).err();
        assert_eq!(refused(1, &cards, &moves), None);
        assert_eq!(refused(4, &cards, &moves), Some("there is no seat 4".into()));
        assert!(Deal::fresh(Rules::default(), 4, 5).is_err());
        let changed =
            |list: &[usize], at: usize, to: usize| list.iter().enumerate().map(|(i, old)| if i == at { to } else { *old }).collect::<Vec<_>>();
        for wrong in [vec![], cards[..31].to_vec(), [&cards[..], &[0]].concat(), changed(&cards, 3, cards[4]), changed(&cards, 31, 32)] {
            assert_eq!(refused(1, &wrong, &[]), Some("these are not the 32 cards".into()), "{wrong:?}");
        }
        assert_eq!(refused(1, &cards, &[&moves[..], &[PASS]].concat()), Some("move 32 is not open".into()), "the deal is over");
        assert_eq!(refused(1, &cards, &[usize::MAX]), Some(format!("move {} is not open", usize::MAX)));

        // Damaged anywhere by anything, a record is a deal or an error.
        for _ in 0..20_000 {
            let cards = if rng.below(2) == 0 { cards.clone() } else { changed(&cards, rng.below(32), rng.below(40)) };
            let moves = changed(&moves[..rng.below(moves.len() + 1)], rng.below(moves.len()), rng.below(70));
            let _ = Deal::restore(Rules::default(), rng.below(5), &cards, &moves);
        }

        // Nor is there anything to ask once the deal is over, and a move that was refused has changed nothing.
        assert!(deal.play(PASS).is_err() && deal.plain(1).is_err() && deal.question().is_err() && deal.sorted(NAMES).is_err());
        assert_eq!((deal.if_yes(), deal.is_thin(), deal.before_yes(), deal.before_lead(), deal.facts(5, false)), (None, false, None, None, None));
        assert_eq!(deal.position(), None);
        assert_eq!((deal.corrected(5), deal.corrected(usize::MAX)), (5, usize::MAX));
        let counted = |order: &[usize]| deal.counted(order, None);
        assert_eq!((counted(&[5, 6]), counted(&[usize::MAX]), counted(&[]).is_err()), (Ok(5), Ok(usize::MAX), true));
        assert_eq!((deal.record().moves, deal.choices(), deal.why(0)), (moves, vec![], None));
    }

    #[test]
    fn only_the_open_cards_are_counted_out_and_only_by_numbers() {
        let (mut rng, mut deal) = (Rng(9), Deal::fresh(Rules::default(), 0, 9).unwrap());
        assert!(deal.best(&[PASS, PLAY], None).is_err() && deal.best(&[], None).is_err(), "no card is to be played yet");
        while deal.position().is_none() {
            deal.play(next(&deal, &mut rng)).unwrap();
        }
        let open: Vec<usize> = (0..PASS).filter(|card| deal.game.legal() >> card & 1 == 1).collect();
        let closed = (0..PASS).find(|card| !open.contains(card)).unwrap();
        for order in [&open[1..], &[&open[1..], &[closed]].concat(), &[&open[..], &[closed]].concat(), &[&open[1..], &open[1..2]].concat(), &[]] {
            assert!(deal.best(order, None).is_err(), "{order:?} of {open:?}");
        }
        for hands in [vec![0.0; 95], vec![f32::NAN; 96], vec![f32::INFINITY; 96]] {
            assert!(deal.best(&open, Some(&hands)).is_err());
        }
        assert!(deal.best(&open, Some(&[0.0; 96])).is_ok());
    }

    /// Example 6 of RULES.md, whose seats count from 1.
    #[test]
    fn the_auction_is_heard_from_every_seat_as_in_the_example() {
        const RUF: u8 = 1;
        const WENZ: u8 = 4;
        const SOLO: u8 = 5;
        for (most, said, winner, promise) in [
            ([RUF, WENZ, 0, 0], "1 spiele, 2 auch 4, 1 weiter, 3 weiter, 4 weiter", 2, WENZ),
            ([WENZ, WENZ, 0, 0], "1 spiele, 2 auch 4, 1 selbst 4, 2 weiter, 3 weiter, 4 weiter", 1, WENZ),
            ([WENZ, SOLO, 0, 0], "1 spiele, 2 auch 4, 1 selbst 4, 2 haette 5, 1 weiter, 3 weiter, 4 weiter", 2, SOLO),
            ([SOLO, 0, SOLO, 0], "1 spiele, 2 weiter, 3 auch 4, 1 selbst 4, 3 haette 5, 1 selbst 5, 3 weiter, 4 weiter", 1, SOLO),
            ([0, RUF, WENZ, WENZ], "1 weiter, 2 spiele, 3 auch 4, 2 weiter, 4 weiter", 3, WENZ),
        ] {
            for seat in 0..4 {
                let mut deal = Deal::fresh(Rules::default(), seat, 1).unwrap();
                let number = |place: usize| (place + seat) % 4 + 1;
                while deal.game.phase == Phase::Say {
                    let view = deal.view();
                    assert_eq!(
                        (view.turn, view.yes.is_some(), !deal.choices().is_empty()),
                        (deal.turn(), view.turn == Some(0), view.turn == Some(0))
                    );
                    // A class that somebody else has claimed is not yet promised by whoever holds the game.
                    let heard = |place: usize| view.said.iter().filter(|said| said.place == place).map(|said| said.class).max();
                    assert_eq!(view.promised, view.holder.and_then(heard).unwrap_or(0));
                    let plays = deal.game.next_class().is_some_and(|class| most[deal.game.turn] >= class);
                    deal.play(if plays { PLAY } else { PASS }).unwrap();
                    if let Some(yes) = view.yes.filter(|_| plays) {
                        let last = deal.said.last().unwrap();
                        assert_eq!((last.word, last.class), (yes.word, yes.class), "what the button says is what is heard");
                    }
                }
                let view = deal.view();
                let heard = |said: &Said| {
                    let class = if said.class > 1 { format!(" {}", said.class) } else { String::new() };
                    format!("{} {}{class}", number(said.place), code(said.word))
                };
                assert_eq!(view.said.iter().map(heard).collect::<Vec<_>>().join(", "), said, "from seat {}", seat + 1);
                assert_eq!((view.holder.map(number), view.promised, view.turn.map(number)), (Some(winner), promise, Some(winner)));
            }
        }
    }

    /// Example 7 of RULES.md, whose seats count from 1: seat 3 plays a Ruf and seat 1 is its partner. K is the question for Kontra, R that
    /// for Re, + is yes.
    #[test]
    fn kontra_and_re_are_asked_and_heard_from_every_seat_as_in_the_example() {
        let mut picked = 0;
        let dealt = table(["GA G10 G8 EU HA S7 S8 S9", "", "GO HO SO GU HU H10 HK G9", ""]);
        for (lead, second, stake) in [
            ("K1- K2- K3- K4-", "K1- K2+ R1- R2- R3- R4-", 2),
            ("K1- K2+ R1- R2- R3- R4-", "R1+", 4),
            ("K1- K2- K3- K4+ R1- R2- R3+", "", 4),
            ("K1- K2- K3- K4-", "K1- K2- K3- K4-", 1),
        ] {
            for seat in 0..4 {
                let mut deal = Deal::restore(Rules::default(), seat, &dealt, &[PASS, PASS, PLAY, PASS, RUF_GRAS]).unwrap();
                let place = |other: usize| (other + 4 - seat) % 4;
                let mut heard = deal.view().said;
                let mut before = HashMap::new();
                assert_eq!(heard.len(), 5, "four words and the game");
                for (leads, questions) in [(0, lead), (1, second)] {
                    let mut if_no = None;
                    for question in questions.split_whitespace() {
                        let (asked, is_kontra) = (question[1..2].parse::<usize>().unwrap() - 1, question.starts_with('K'));
                        let may = if is_kontra { [1, 3] } else { [0, 2] }.contains(&asked);
                        let view = deal.view();
                        assert_eq!((view.phase.as_str(), view.turn), (if is_kontra { "kontra" } else { "re" }, Some(place(leads))));
                        // Whoever is asked once more was asked before the lead, and that question is still known.
                        assert_eq!(view.repeats, leads == 1 && before.contains_key(&question[..2]), "{lead} | {second}: {question}");
                        assert_eq!(deal.before_lead().as_ref(), before.get(&question[..2]).filter(|_| leads == 1), "{lead} | {second}: {question}");
                        if leads == 0 {
                            before.insert(&question[..2], deal.question().unwrap());
                        }
                        assert_eq!((&view.said, deal.turn()), (&heard, Some(place(asked))), "no \"no\" is heard, and nobody sees who is asked");
                        let choices = deal.choices();
                        let answers: Vec<usize> = choices.iter().copied().filter(|action| *action >= PASS).collect();
                        let expected = if asked != seat {
                            vec![]
                        } else if may {
                            vec![PASS, KONTRA]
                        } else {
                            vec![PASS]
                        };
                        assert_eq!(answers, expected, "{question} from seat {}", seat + 1);
                        assert_eq!(choices.len() > answers.len(), asked == seat && leads == seat, "whoever plays the next card may pick it");
                        assert_eq!(deal.if_no().is_some(), asked == seat && leads == seat, "and the network can be asked for it then");
                        let yes = question.ends_with('+');
                        if_no = deal.if_no().or(if_no).filter(|_| !yes);
                        deal.play(if yes { KONTRA } else { PASS }).unwrap();
                        if yes {
                            let word = if is_kontra { Word::Kontra } else { Word::Re };
                            heard.push(Said { place: place(asked), word, class: 0, game: None });
                        }
                    }
                    let view = deal.view();
                    assert_eq!((view.phase.as_str(), view.turn, view.repeats), ("play", Some(place(leads)), false), "nothing more is asked");
                    if let Some(if_no) = if_no {
                        assert_eq!(if_no, deal.question().unwrap(), "where nobody has doubled since, it is that very question: {lead} | {second}");
                        picked += 1;
                    }
                    // Seat 1 holds the called Sau, and by its Re everybody sees it (R40).
                    let shown = seat == 0 || view.said.contains(&Said { place: place(0), word: Word::Re, class: 0, game: None });
                    assert_eq!((view.declarer, view.partner), (Some(place(2)), shown.then_some(place(0))));
                    if leads == 0 {
                        deal.play(set("S7").trailing_zeros() as usize).unwrap();
                    }
                }
                assert_eq!(deal.view().stake, stake, "{lead} | {second}");
            }
        }
        assert_eq!(picked, 5);
    }

    /// R23.
    #[test]
    fn a_late_tout_is_asked_of_whoever_plays_alone() {
        let dealt = table(["EO GO HO SO EU GU EA E10", "", "", ""]);
        let moves = [PLAY, PASS, PASS, PASS, SOLO_EICHEL, PASS, KONTRA, PASS, PASS, PASS, PASS];
        let mut deal = Deal::restore(Rules::default(), 0, &dealt, &moves).unwrap();
        assert_eq!((deal.view().phase.as_str(), deal.view().turn, deal.choices()), ("tout", Some(0), vec![PASS, SOLO_EICHEL + TOUT]));
        let heard = deal.view().said;
        let mut quiet = Deal::restore(Rules::default(), 0, &dealt, &moves).unwrap();
        quiet.play(PASS).unwrap();
        assert_eq!(quiet.view().said, heard, "a no is not heard");
        deal.play(SOLO_EICHEL + TOUT).unwrap();
        let game = Named { kind: "solo", suit: Some(EICHEL), tout: true };
        assert_eq!((deal.view().said.last(), deal.view().game), (Some(&Said { place: 0, word: Word::Tout, class: 9, game: Some(game) }), Some(game)));
    }

    /// The hand lies by the game: as for a Ruf until one is named (R6 to R9).
    #[test]
    fn the_hand_is_sorted_for_the_game() {
        let mut deal = Deal::restore(Rules::default(), 1, &table(["", "EO GK GU SU HA H10 EA S9", "", ""]), &[PASS]).unwrap();
        let lies = |hand: &[Card], gap: usize| format!("{} | {}", names(&hand[..gap]), names(&hand[gap..]));
        let as_ruf = "EO GU SU HA H10 | EA GK S9";
        let view = deal.view();
        assert_eq!((lies(&view.hand, view.gap).as_str(), view.trumps), (as_ruf, vec![]), "no trumps before the game is named");
        for (name, order) in [(1, as_ruf), (3, "GU SU | EA EO GK HA H10 S9"), (9, "EO GU SU EA | GK HA H10 S9"), (6, "GU SU GK | EA EO HA H10 S9")] {
            let sorted = deal.sorted(name).unwrap();
            assert_eq!(lies(&sorted.hand, sorted.gap), order, "game {name}");
        }
        for action in [PLAY, PASS, PASS, WENZ] {
            deal.play(action).unwrap();
        }
        let (view, sorted) = (deal.view(), deal.sorted(3).unwrap());
        assert_eq!((view.hand, view.gap, &view.trumps), (sorted.hand, sorted.gap, &sorted.trumps));
        assert_eq!(names(&view.trumps), "EU GU HU SU");
    }

    #[test]
    fn a_sie_lies_open_and_the_other_hands_stay_as_they_were() {
        let all_eight = "EO GO HO SO EU GU HU SU";
        let view = Deal::restore(Rules::default(), 0, &table(["HA H10 EA E9 GK G7 SA S8", all_eight, "", ""]), &[]).unwrap().view();
        assert_eq!((names(&view.hand).as_str(), view.gap), ("HA H10 EA E9 GK G7 SA S8", 2), "sorted as for a Ruf");
        assert_eq!((view.sie.as_deref().map(names), names(&view.trumps)), (Some(all_eight.into()), all_eight.into()));
        assert_eq!((view.phase.as_str(), view.turn, view.declarer, view.holder, view.said), ("over", None, Some(1), None, vec![]));
    }

    #[test]
    fn asked_for_klopfen_one_sees_four_cards() {
        let mut deal = Deal::fresh(everything(), 0, 5).unwrap();
        let view = deal.view();
        assert_eq!((view.hand.len(), view.hidden, deal.choices()), (4, 4, vec![PASS, KNOCK]));
        deal.play(KNOCK).unwrap();
        for _ in 0..3 {
            deal.play(PASS).unwrap();
        }
        let view = deal.view();
        assert_eq!((view.hand.len(), view.hidden, view.stake), (8, 0, 2));
        assert_eq!(view.said, [Said { place: 0, word: Word::Klopfe, class: 0, game: None }]);
    }
}

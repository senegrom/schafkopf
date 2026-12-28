//! One deal, from the cards to the payment. Seat 0 speaks and leads first; seat 3 is the dealer. The numbers R1 to R61 and X1 to X3 are
//! those of RULES.md.

use crate::cards::*;
use crate::rules::*;

/// The moves: a card, or one of these. `PASS` is also "no" to knocking, to Kontra and to Re.
pub const PASS: usize = 32;
/// "I play", and at every later turn of the auction "I too": the next class above.
pub const PLAY: usize = 33;
/// The first of the games to name (`Contract::named`).
pub const NAME: usize = 34;
/// Kontra, and Re after one.
pub const KONTRA: usize = NAME + NAMES;
pub const KNOCK: usize = KONTRA + 1;
pub const ACTIONS: usize = KNOCK + 1;
/// The open moves are the bits of one number (`Game::legal`).
const _: () = assert!(ACTIONS <= 64);

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Phase {
    /// Each seat may knock after its first four cards, which doubles the deal (X1).
    Knock,
    /// The auction: who plays.
    Say,
    /// Whoever plays names the game.
    Name,
    /// Everybody is asked for Kontra and then for Re, also who may not say it, so that nobody is given away by not being asked: before the
    /// lead, and once more when the first card lies (R43).
    Kontra,
    Re,
    /// After a Kontra before the lead, whoever plays alone may still make it a Tout (R23): the move is the name of the game as Tout.
    Tout,
    Play,
    Over,
}

/// Who plays. The seats speak in turn; as soon as two want to, they settle it between them before the next one speaks. Nobody says more
/// than the class: which game it is comes at the end (R17 to R23).
#[derive(Clone, Copy, Default, PartialEq, Eq, Debug)]
pub struct Auction {
    /// Who would play as things stand, and who speaks against that.
    pub holder: Option<usize>,
    pub challenger: Option<usize>,
    /// The class promised so far (`Contract::class`); 0 while nobody plays.
    pub class: u8,
    /// The highest class each seat has said, and who has passed.
    pub said: [u8; 4],
    pub passed: [bool; 4],
    /// How many seats have had their say.
    spoken: usize,
}

#[derive(Clone, Copy, Default, PartialEq, Eq, Debug)]
pub struct Trick {
    pub leader: usize,
    /// By seat.
    pub cards: [Option<Card>; 4],
}

/// Why a card or a game is closed to whoever holds the hand.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Refusal {
    /// Trump was led, and it has some (R29).
    Trump,
    /// This suit was led, and it has some (R29).
    Suit(u8),
    /// The called Sau of this suit is sought and has to come (R35).
    Sought(u8),
    /// The called Sau may not be thrown away (R36).
    Stays(u8),
    /// Of this suit its holder leads the called Sau alone (R33).
    Only(u8),
    /// Nobody calls the Sau he holds (R11).
    Own(u8),
    /// It has no plain card of the suit called (R11), or no trump of the suit but Ober and Unter (R12).
    Missing(u8),
    /// More has been promised (R22).
    Less,
}

/// What a price is made of: first what adds up, then what multiplies the sum.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Part {
    Game,
    Schneider,
    Schwarz,
    Laufende,
    Tout,
    Sie,
    Klopfen,
    Kontra,
    Re,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Item {
    pub what: Part,
    /// How many Laufende or knocks; 1 for everything else.
    pub count: u8,
    pub value: i32,
    pub times: i32,
}

/// All that a game is paid by, whoever knows it: the engine of a deal of its own, or those who have played with real cards (`price`).
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Played {
    pub contract: Contract,
    pub declarer: usize,
    pub partner: Option<usize>,
    /// What the declarers took, and what the others took.
    pub points: [u32; 2],
    pub tricks: [u8; 2],
    /// The run of trumps from the highest down, whichever side had it (R48).
    pub runs: u8,
    /// How many have knocked (X1).
    pub knocks: u8,
    pub kontra: bool,
    pub re: bool,
}

/// What a deal comes to, and why.
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Bill {
    /// Whether the declarers have won.
    pub won: bool,
    /// What they took, and what the others took.
    pub points: [u32; 2],
    pub tricks: [u8; 2],
    pub parts: Vec<Item>,
    /// All values added, times every factor: what one pays another.
    pub value: i32,
    /// What each seat gets.
    pub paid: [i32; 4],
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Game {
    pub rules: Rules,
    /// The first four cards of each hand, the hands as dealt, and what is left of them.
    pub first: [u32; 4],
    pub dealt: [u32; 4],
    pub hands: [u32; 4],
    pub phase: Phase,
    pub turn: usize,
    pub knocked: [bool; 4],
    pub auction: Auction,
    /// The game, its number and who named it. A Sie has no number, and a deal that was thrown in has no game.
    pub contract: Option<Contract>,
    pub name: Option<usize>,
    pub declarer: Option<usize>,
    /// Who holds the called Sau. Not everybody knows it: see `known_partner`.
    pub partner: Option<usize>,
    /// Who said them, and whether before the lead already.
    pub kontra: Option<usize>,
    pub re: Option<usize>,
    pub kontra_before_lead: bool,
    pub re_before_lead: bool,
    /// The game was made a Tout after such a Kontra (R23).
    pub made_tout: bool,
    pub tricks: [Trick; 8],
    /// The trick being played, and how many cards lie in it.
    pub trick: usize,
    pub on_table: usize,
    pub taken: [u32; 4],
    pub won: [u8; 4],
    pub played: u32,
    /// The cards each seat has shown not to hold, by not following.
    pub lacks: [u32; 4],
    /// The called suit has been led; the trick, if any, to which the holder of its Sau led it low: running away; and who has shown not to
    /// hold the Sau, by not playing it when it was sought.
    pub sought: bool,
    pub ran_away: Option<usize>,
    pub cleared: [bool; 4],
    pub payment: [i32; 4],
}

impl Game {
    pub fn new(rules: Rules, seed: u64) -> Game {
        Game::with(rules, deal(seed))
    }

    /// From the two packets of each hand.
    pub fn with(rules: Rules, packets: [[u32; 2]; 4]) -> Game {
        let dealt = packets.map(|[first, second]| first | second);
        assert!(dealt.iter().all(|hand| hand.count_ones() == 8) && dealt.iter().fold(0, |all, hand| all | hand) == u32::MAX, "four hands of eight");
        let mut game = Game {
            rules,
            first: packets.map(|[first, _]| first),
            dealt,
            hands: dealt,
            phase: Phase::Knock,
            turn: 0,
            knocked: [false; 4],
            auction: Auction::default(),
            contract: None,
            name: None,
            declarer: None,
            partner: None,
            kontra: None,
            re: None,
            kontra_before_lead: false,
            re_before_lead: false,
            made_tout: false,
            tricks: Default::default(),
            trick: 0,
            on_table: 0,
            taken: [0; 4],
            won: [0; 4],
            played: 0,
            lacks: [0; 4],
            sought: false,
            ran_away: None,
            cleared: [false; 4],
            payment: [0; 4],
        };
        if !rules.klopfen {
            game.open_auction();
        }
        game
    }

    /// The Sau that was called.
    pub fn called(&self) -> Option<Card> {
        match self.contract?.kind {
            Kind::Ruf(suit) => Some(suit * 8 + SAU),
            _ => None,
        }
    }

    pub fn declares(&self, seat: usize) -> bool {
        Some(seat) == self.declarer || Some(seat) == self.partner
    }

    /// Whether this seat may hold the called Sau, by what everybody has heard and seen: not the declarer, nor whoever said Kontra, nor
    /// anybody who kept it back when it was sought.
    pub fn may_be_partner(&self, seat: usize) -> bool {
        Some(seat) != self.declarer && Some(seat) != self.kontra && !self.cleared[seat]
    }

    /// Who holds the called Sau, as far as this seat can conclude (R38): it holds it itself, or the Sau has been on the table, or its holder
    /// said Re, or nobody else is left. What only counting the cards of its suit would tell is left to whoever counts.
    pub fn known_partner(&self, seat: usize) -> Option<usize> {
        let partner = self.partner?;
        let shown = self.called().is_some_and(|sau| self.played & bit(sau) != 0);
        let only_one = (0..4).filter(|other| *other != seat && self.may_be_partner(*other)).count() == 1;
        (seat == partner || shown || self.re == Some(partner) || only_one).then_some(partner)
    }

    /// Whether another seat is on the side of this one, if this one can know it.
    pub fn same_side(&self, seat: usize, other: usize) -> Option<bool> {
        if self.partner.is_none() || self.known_partner(seat).is_some() {
            return Some(self.declares(seat) == self.declares(other));
        }
        // Who does not know the partner is not the partner itself, and so plays against the declarer or is the declarer.
        (Some(other) == self.declarer && seat != other).then_some(false)
    }

    /// What a seat sees of its own cards: only the first four when it is asked to knock.
    pub fn own_cards(&self, seat: usize) -> u32 {
        if self.phase == Phase::Knock {
            self.first[seat]
        } else {
            self.hands[seat]
        }
    }

    /// The cards another seat may still hold, as far as this one can conclude.
    pub fn may_hold(&self, seat: usize, other: usize) -> u32 {
        let unseen = !self.played & !self.own_cards(seat) & !self.lacks[other];
        let possible = self.known_partner(seat).map_or(self.may_be_partner(other), |partner| partner == other);
        match self.called() {
            Some(sau) if !possible => unseen & !bit(sau),
            _ => unseen,
        }
    }

    /// The cards this seat has played.
    fn played_by(&self, seat: usize) -> u32 {
        self.tricks.iter().filter_map(|trick| trick.cards[seat]).map(bit).sum()
    }

    /// The deal as it stands, once a game is named, if these were the cards left in the four hands: for whoever thinks of where those may lie that
    /// he has not seen. None if with them somebody could not have said or played what he did.
    pub fn with_hands(&self, hands: [u32; 4]) -> Option<Game> {
        let dealt = std::array::from_fn(|seat| hands[seat] | self.played_by(seat));
        // Named again by whoever plays, and played again from the first card on; nothing is asked on the way.
        let mut again = Game::with(Rules { kontra: false, klopfen: false, ..self.rules }, dealt.map(|hand| [hand, 0]));
        let was_sie = again.phase == Phase::Over;
        (again.phase, again.turn) = (Phase::Name, self.declarer?);
        if was_sie || again.game_refused(self.contract?, 0).is_some() {
            return None;
        }
        again.name(self.name?);
        if self.kontra.is_some_and(|seat| again.declares(seat)) || self.re.is_some_and(|seat| !again.declares(seat)) {
            return None;
        }
        for card in self.tricks.iter().flat_map(|trick| (0..4).map_while(|step| trick.cards[(trick.leader + step) % 4])) {
            if again.legal_cards() & bit(card) == 0 {
                return None;
            }
            again.play(card);
        }
        let Game { dealt, hands, partner, ran_away, cleared, .. } = again;
        Some(Game { dealt, hands, partner, ran_away, cleared, ..self.clone() })
    }

    /// What every knock, Kontra and Re make of the payment: each doubles it (R56, X1).
    pub fn stake(&self) -> i32 {
        let knocks = self.knocked.iter().filter(|knocked| **knocked).count();
        1 << (knocks + usize::from(self.kontra.is_some()) + usize::from(self.re.is_some()))
    }

    /// The class that "I play" stands for now, or none if nothing is above.
    pub fn next_class(&self) -> Option<u8> {
        match self.auction.holder {
            // Of equals the earlier seat has the right (R16).
            Some(holder) if holder == self.turn => Some(self.auction.class),
            _ => self.rules.above(self.auction.class),
        }
    }

    /// The lowest class that the seat to speak could name after "I play". Whoever can call no Sau would play more than a Ruf (R11, R18).
    pub fn least(&self) -> Option<u8> {
        let promised = self.next_class()?;
        (0..NAMES).map(Contract::named).filter(|contract| self.may_name(*contract, promised)).map(Contract::class).min()
    }

    /// The moves open to the seat whose turn it is, one bit each.
    pub fn legal(&self) -> u64 {
        let or_pass = |action: usize, open: bool| 1 << PASS | u64::from(open) << action;
        match self.phase {
            Phase::Knock => or_pass(KNOCK, true),
            Phase::Say => or_pass(PLAY, self.next_class().is_some()),
            Phase::Name => {
                let open = |name: &usize| self.may_name(Contract::named(*name), self.auction.class);
                (0..NAMES).filter(open).map(|name| 1 << (NAME + name)).sum()
            }
            Phase::Kontra => or_pass(KONTRA, !self.declares(self.turn)),
            Phase::Re => or_pass(KONTRA, Some(self.turn) == self.declarer || self.rules.partner_re && Some(self.turn) == self.partner),
            Phase::Tout => or_pass(NAME + self.as_tout().expect("asked only then"), true),
            Phase::Play => self.legal_cards() as u64,
            Phase::Over => 0,
        }
    }

    fn may_name(&self, contract: Contract, promised: u8) -> bool {
        self.rules.offers(contract) && self.game_refused(contract, promised).is_none()
    }

    /// What stands against this game for the seat to move, if it has promised that class.
    fn game_refused(&self, contract: Contract, promised: u8) -> Option<Refusal> {
        let hand = self.hands[self.turn];
        match contract.kind {
            _ if contract.class() < promised => Some(Refusal::Less),
            // A Sau that is not one's own (R11).
            Kind::Ruf(suit) if hand & bit(suit * 8 + SAU) != 0 => Some(Refusal::Own(suit)),
            // Of the suit called (R11) or made trump (R12) one holds a card besides Ober and Unter.
            Kind::Ruf(suit) | Kind::Solo(suit) if hand & suit_mask(suit) & !(OBERS | UNTERS) == 0 => Some(Refusal::Missing(suit)),
            _ => None,
        }
    }

    fn legal_cards(&self) -> u32 {
        let contract = self.contract.expect("a game is named before a card is played");
        let hand = self.hands[self.turn];
        let sau = self.called().filter(|sau| hand & bit(*sau) != 0);
        if self.on_table == 0 {
            let Some(sau) = sau else { return hand };
            // Its holder leads the suit with the Sau alone, or low with four cards of it before it was ever led: running away (R33, R34).
            let suit = hand & contract.group(sau);
            let may_run = !self.sought && suit.count_ones() >= 4;
            return if may_run { hand } else { hand & !(suit & !bit(sau)) };
        }
        let trick = &self.tricks[self.trick];
        let led = contract.group(trick.cards[trick.leader].expect("the leader has played"));
        // Whoever ran away plays the Sau like any other card (R37).
        match (hand & led, sau.filter(|_| self.ran_away.is_none())) {
            // Nothing to follow with: any card (R30), but the called Sau only as the last one (R36).
            (0, Some(sau)) if hand != bit(sau) => hand & !bit(sau),
            (0, _) => hand,
            // Its suit is led: the Sau comes (R35).
            (_, Some(sau)) if led & bit(sau) != 0 => bit(sau),
            (follow, _) => follow,
        }
    }

    /// Why this card or this game is closed to the seat whose turn it is. None for an open move, and for what is no question: a card it does not
    /// hold, or a game that the table does not play.
    pub fn refusal(&self, action: usize) -> Option<Refusal> {
        match (self.phase, action) {
            (Phase::Play, 0..PASS) => self.card_refused(action as Card),
            (Phase::Name, NAME..KONTRA) => {
                let contract = Contract::named(action - NAME);
                self.game_refused(contract, self.auction.class).filter(|_| self.rules.offers(contract))
            }
            _ => None,
        }
    }

    fn card_refused(&self, card: Card) -> Option<Refusal> {
        let hand = self.hands[self.turn];
        if hand & !self.legal_cards() & bit(card) == 0 {
            return None;
        }
        let trick = &self.tricks[self.trick];
        // Whoever leads may play everything but the low cards of a Sau that was called.
        let Some(led) = trick.cards[trick.leader] else { return Some(Refusal::Only(card >> 3)) };
        let contract = self.contract?;
        let follow = hand & contract.group(led);
        let sought = self.ran_away.is_none() && self.called().is_some_and(|sau| follow & bit(sau) != 0);
        Some(if follow == 0 {
            // Without a card to follow with, that Sau alone is closed.
            Refusal::Stays(card >> 3)
        } else if sought {
            Refusal::Sought(led >> 3)
        } else if contract.trumps() & bit(led) != 0 {
            Refusal::Trump
        } else {
            Refusal::Suit(led >> 3)
        })
    }

    pub fn apply(&mut self, action: usize) {
        assert!(action < ACTIONS && self.legal() >> action & 1 == 1, "move {action} is not open in {:?}", self.phase);
        match self.phase {
            Phase::Knock => {
                self.knocked[self.turn] = action == KNOCK;
                self.turn += 1;
                if self.turn == 4 {
                    self.open_auction();
                }
            }
            Phase::Say => self.say(action == PLAY),
            Phase::Name => self.name(action - NAME),
            Phase::Kontra | Phase::Re => self.answer(action == KONTRA),
            Phase::Tout => {
                if action != PASS {
                    self.name = Some(action - NAME);
                    self.contract = Some(Contract::named(action - NAME));
                    self.made_tout = true;
                }
                (self.phase, self.turn) = (Phase::Play, 0);
            }
            Phase::Play => self.play(action as Card),
            Phase::Over => unreachable!("no move is open"),
        }
    }

    /// The auction, or a Sie, which is laid open without one (R25).
    fn open_auction(&mut self) {
        (self.phase, self.turn) = (Phase::Say, 0);
        if let Some(seat) = self.dealt.iter().position(|hand| *hand == OBERS | UNTERS) {
            self.contract = Some(Contract { kind: Kind::Sie, tout: false });
            self.declarer = Some(seat);
            self.settle();
        }
    }

    fn say(&mut self, plays: bool) {
        let seat = self.turn;
        if !plays {
            self.auction.passed[seat] = true;
            if self.auction.holder == Some(seat) {
                self.auction.holder = self.auction.challenger;
            }
            self.auction.challenger = None;
            return self.next_speaker();
        }
        let class = self.next_class().expect("checked as legal");
        self.auction.class = class;
        self.auction.said[seat] = class;
        match (self.auction.holder, self.auction.challenger) {
            (None, _) => {
                self.auction.holder = Some(seat);
                self.next_speaker();
            }
            // Whoever held the game answers the other, and the other goes higher or passes (R20).
            (Some(holder), Some(challenger)) if holder == seat => self.turn = challenger,
            (Some(holder), _) => {
                self.auction.challenger = Some(seat);
                self.turn = holder;
            }
        }
    }

    fn next_speaker(&mut self) {
        self.auction.spoken += 1;
        if self.auction.spoken < 4 {
            self.turn = self.auction.spoken;
        } else if let Some(holder) = self.auction.holder {
            (self.phase, self.turn) = (Phase::Name, holder);
        } else {
            // Thrown in, and nobody pays (R24).
            self.phase = Phase::Over;
        }
    }

    fn name(&mut self, name: usize) {
        self.name = Some(name);
        self.contract = Some(Contract::named(name));
        self.declarer = Some(self.turn);
        self.partner = self.called().and_then(|sau| self.dealt.iter().position(|hand| hand & bit(sau) != 0));
        self.ask();
    }

    /// The questions before the lead and before the second card (R39 to R43): Kontra as long as nobody has said it, after that Re.
    fn ask(&mut self) {
        self.phase = match (self.kontra, self.re) {
            (None, _) if self.rules.kontra => Phase::Kontra,
            (Some(_), None) => Phase::Re,
            _ => Phase::Play,
        };
        // Seat 0 leads the first trick, so as many cards lie there as seats have played.
        self.turn = if self.phase == Phase::Play { self.on_table } else { 0 };
    }

    /// Kontra opens the round for Re. Re, or four times no, ends the questions.
    fn answer(&mut self, doubles: bool) {
        let seat = self.turn;
        self.turn += 1;
        if doubles && self.phase == Phase::Kontra {
            self.kontra = Some(seat);
            self.kontra_before_lead = self.on_table == 0;
            return self.ask();
        }
        if doubles {
            self.re = Some(seat);
            self.re_before_lead = self.on_table == 0;
        }
        if doubles || self.turn == 4 {
            let once_more = self.on_table == 0 && self.kontra.is_some() && self.as_tout().is_some();
            (self.phase, self.turn) = match self.declarer {
                Some(declarer) if once_more => (Phase::Tout, declarer),
                _ => (Phase::Play, self.on_table),
            };
        }
    }

    /// The name of the game played as a Tout, if it is a Solo or Wenz that is not one yet.
    fn as_tout(&self) -> Option<usize> {
        let contract = self.contract.filter(|contract| !contract.tout && !matches!(contract.kind, Kind::Ruf(_)))?;
        (0..NAMES).find(|name| Contract::named(*name) == Contract { tout: true, ..contract })
    }

    fn play(&mut self, card: Card) {
        let seat = self.turn;
        let contract = self.contract.expect("a game is named before a card is played");
        let group = contract.group(card);
        let trick = &mut self.tricks[self.trick];
        if self.on_table == 0 {
            trick.leader = seat;
        }
        trick.cards[seat] = Some(card);
        let led = contract.group(trick.cards[trick.leader].expect("the leader has played"));
        if group != led {
            self.lacks[seat] |= led;
        }
        if let (0, Some(sau)) = (self.on_table, self.called()) {
            if group & bit(sau) != 0 {
                self.sought = true;
                if card != sau && self.hands[seat] & bit(sau) != 0 {
                    self.ran_away = Some(self.trick);
                }
            }
        }
        // Whoever plays another card when the Sau is sought does not hold it, unless it is known by then to be with whoever ran away.
        if self.on_table > 0
            && self.called().is_some_and(|sau| led & bit(sau) != 0 && card != sau)
            && self.ran_away.is_none_or(|trick| trick == self.trick)
        {
            self.cleared[seat] = true;
        }
        self.hands[seat] &= !bit(card);
        self.played |= bit(card);
        self.on_table += 1;
        if self.on_table < 4 {
            self.turn = (seat + 1) % 4;
            if self.rules.kontra && self.trick == 0 && self.on_table == 1 {
                self.ask();
            }
            return;
        }
        let (winner, _) = self.best().expect("four cards lie there");
        self.taken[winner] += self.tricks[self.trick].cards.iter().flatten().map(|card| points(*card) as u32).sum::<u32>();
        self.won[winner] += 1;
        self.trick += 1;
        self.on_table = 0;
        self.turn = winner;
        if self.trick == 8 {
            self.settle();
        }
    }

    /// Who holds the trick on the table, and every card that would beat it (R31).
    pub fn best(&self) -> Option<(usize, u32)> {
        let contract = self.contract?;
        let trick = self.tricks.get(self.trick)?;
        let led = contract.group(trick.cards[trick.leader]?);
        let counts = |card: Card| (contract.trumps() | led) & bit(card) != 0;
        let lying = (0..4).filter_map(|seat| Some((seat, trick.cards[seat]?))).filter(|(_, card)| counts(*card));
        let (holder, card) = lying.max_by_key(|(_, card)| contract.power(*card))?;
        let above = (0..32).filter(|other| counts(*other) && contract.power(*other) > contract.power(card)).map(bit).sum();
        Some((holder, above))
    }

    /// The Laufenden: how many trumps, from the highest down and without a gap, were dealt to one side (R48).
    pub fn runs(&self) -> u8 {
        let Some(contract) = self.contract else { return 0 };
        let side = (0..4).filter(|seat| self.declares(*seat)).fold(0, |side, seat| side | self.dealt[seat]);
        let mut trumps: Vec<Card> = cards(contract.trumps()).collect();
        trumps.sort_by_key(|card| std::cmp::Reverse(contract.power(*card)));
        let ours = |card: &Card| side & bit(*card) != 0;
        let first = ours(&trumps[0]);
        trumps.iter().take_while(|card| ours(card) == first).count() as u8
    }

    /// What the deal comes to, once it is over (R44 to R58, X1). There is no bill for one that was thrown in.
    pub fn bill(&self) -> Option<Bill> {
        if self.phase != Phase::Over || self.contract.is_none() {
            return None;
        }
        let side = |ours: bool| (0..4).filter(move |seat| self.declares(*seat) == ours);
        let points = [true, false].map(|ours| side(ours).map(|seat| self.taken[seat]).sum::<u32>());
        let tricks = [true, false].map(|ours| side(ours).map(|seat| self.won[seat]).sum::<u8>());
        Some(bill_for(&self.rules, &self.played(points, tricks)))
    }

    /// What this seat gets if the declarers end with these points and tricks.
    pub fn paid(&self, seat: usize, points: u32, tricks: u8) -> i32 {
        bill_for(&self.rules, &self.played([points, 120 - points], [tricks, 8 - tricks])).paid[seat]
    }

    /// The deal as it is paid if the declarers and the others end with these points and tricks.
    fn played(&self, points: [u32; 2], tricks: [u8; 2]) -> Played {
        Played {
            contract: self.contract.expect("a game is named before it is counted"),
            declarer: self.declarer.expect("whoever has named it plays it"),
            partner: self.partner,
            points,
            tricks,
            runs: self.runs(),
            knocks: self.knocked.iter().filter(|knocked| **knocked).count() as u8,
            kontra: self.kontra.is_some(),
            re: self.re.is_some(),
        }
    }

    /// Ends the deal with what everybody gets.
    fn settle(&mut self) {
        self.phase = Phase::Over;
        self.payment = self.bill().expect("only a game that was played is settled").paid;
    }
}

/// What a game comes to (R44 to R58, X1). There is no other tariff, neither for a deal of the program nor for a game with real cards.
pub fn bill_for(rules: &Rules, played: &Played) -> Bill {
    let Played { contract, declarer, partner, points, tricks, .. } = *played;
    let won = if contract.tout { tricks[0] == 8 } else { contract.kind == Kind::Sie || points[0] >= 61 };
    // The declarers are out of Schneider with 31 points, the others with 30 (R46).
    let schneider = if won { points[0] >= 91 } else { points[0] <= 30 };
    let schwarz = if won { tricks[0] == 8 } else { tricks[0] == 0 };
    let parts = parts(rules, played, schneider, schwarz);
    let value = parts.iter().map(|part| part.value).sum::<i32>() * parts.iter().map(|part| part.times).product::<i32>();
    let each = if won { value } else { -value };
    let share = if partner.is_none() { 3 } else { 1 };
    let paid = std::array::from_fn(|seat| if seat == declarer || Some(seat) == partner { share * each } else { -each });
    Bill { won, points, tricks, parts, value, paid }
}

/// What the price of a game is made of.
fn parts(rules: &Rules, played: &Played, schneider: bool, schwarz: bool) -> Vec<Item> {
    let Rules { ruf, solo, extra, .. } = *rules;
    let Played { contract, runs, knocks, kontra, re, .. } = *played;
    let sie = contract.kind == Kind::Sie;
    // Neither counts in a Tout (R54), nor in a Sie, of which no card is played (R25).
    let counted = !contract.tout && !sie;
    let adds = |what, count: u8, each: i32| Item { what, count, value: i32::from(count) * each, times: 1 };
    let multiplies = |what, count: u8, times: i32| Item { what, count, value: 0, times };
    let parts = [
        (true, adds(Part::Game, 1, if matches!(contract.kind, Kind::Ruf(_)) { ruf } else { solo })),
        (counted && schneider, adds(Part::Schneider, 1, extra)),
        (counted && schwarz, adds(Part::Schwarz, 1, extra)),
        (runs >= contract.runs_from(), adds(Part::Laufende, runs, extra)),
        (contract.tout, multiplies(Part::Tout, 1, 2)),
        (sie, multiplies(Part::Sie, 1, 4)),
        (knocks > 0, multiplies(Part::Klopfen, knocks, 1 << knocks)),
        (kontra, multiplies(Part::Kontra, 1, 2)),
        (re, multiplies(Part::Re, 1, 2)),
    ];
    parts.into_iter().filter(|(applies, _)| *applies).map(|(_, part)| part).collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    const RUF_GRAS: usize = NAME + 1;
    const WENZ: usize = NAME + 3;
    const SOLO_EICHEL: usize = NAME + 9;
    const TOUT: usize = 10;
    const QUIET: Rules = Rules { farbwenz: false, geier: false, kontra: false, partner_re: true, klopfen: false, ruf: 20, solo: 50, extra: 10 };

    /// Cards as RULES.md writes them: E G H S, then A 10 K O U 9 8 7.
    fn set(text: &str) -> u32 {
        let rank = |name: &str| ["7", "8", "9", "U", "O", "K", "10", "A"].iter().position(|rank| *rank == name).expect("a rank") as u8;
        text.split_whitespace().map(|name| bit("EGHS".find(&name[..1]).expect("a suit") as u8 * 8 + rank(&name[1..]))).sum()
    }

    fn card(name: &str) -> usize {
        set(name).trailing_zeros() as usize
    }

    /// The hands named, and the rest dealt out in order to the seats that have none.
    fn table(hands: [&str; 4]) -> [[u32; 2]; 4] {
        let mut hands: [u32; 4] = hands.map(set);
        let mut rest = cards(!hands.iter().fold(0u32, |all, hand| all | hand));
        for hand in &mut hands {
            while hand.count_ones() < 8 {
                *hand |= bit(rest.next().expect("enough cards"));
            }
        }
        hands.map(|hand| {
            let first: u32 = cards(hand).take(4).map(bit).sum();
            [first, hand & !first]
        })
    }

    /// Seat 0 plays this game and nobody speaks against it.
    fn named(rules: Rules, hands: [&str; 4], name: usize) -> Game {
        let mut game = Game::with(rules, table(hands));
        for action in [PLAY, PASS, PASS, PASS, name] {
            game.apply(action);
        }
        game
    }

    fn names(open: u32) -> String {
        let name = |card: Card| format!("{}{}", &"EGHS"[card as usize / 8..][..1], ["7", "8", "9", "U", "O", "K", "10", "A"][card as usize & 7]);
        cards(open).map(name).collect::<Vec<_>>().join(" ")
    }

    #[test]
    fn the_trumps_stand_in_their_order() {
        let order = |name: usize| {
            let contract = Contract::named(name);
            let mut trumps: Vec<Card> = cards(contract.trumps()).collect();
            trumps.sort_by_key(|card| std::cmp::Reverse(contract.power(*card)));
            trumps.iter().map(|card| *card as usize).collect::<Vec<_>>()
        };
        let list = |text: &str| text.split_whitespace().map(card).collect::<Vec<_>>();
        assert_eq!(order(0), list("EO GO HO SO EU GU HU SU HA H10 HK H9 H8 H7"), "R6");
        assert_eq!(order(12), list("EO GO HO SO EU GU HU SU SA S10 SK S9 S8 S7"), "R7");
        assert_eq!(order(3), list("EU GU HU SU"), "R8");
        assert_eq!(order(4), list("EO GO HO SO"), "X3");
        assert_eq!(order(6), list("EU GU HU SU GA G10 GK GO G9 G8 G7"), "X2");
        let wenz = Contract::named(3);
        assert!(
            wenz.power(card("GK") as Card) > wenz.power(card("GO") as Card) && wenz.power(card("GO") as Card) > wenz.power(card("G9") as Card),
            "R9"
        );
        assert_eq!(cards(u32::MAX).map(|card| points(card) as u32).sum::<u32>(), 120);
    }

    #[test]
    fn the_classes_stand_in_their_order() {
        let all = Rules { farbwenz: true, geier: true, ..QUIET };
        let climb = |rules: Rules| std::iter::successors(rules.above(0), |class| rules.above(*class)).collect::<Vec<_>>();
        assert_eq!(climb(all), [1, 2, 3, 4, 5, 6, 7, 8, 9]);
        assert_eq!(climb(QUIET), [1, 4, 5, 8, 9], "Rufspiel, Wenz, Solo, Wenz-Tout, Solo-Tout");
    }

    /// Example 6 of RULES.md: what each would play at most, what is said, who wins and with which promise.
    #[test]
    fn the_auction_goes_as_in_the_examples() {
        const RUF: u8 = 1;
        const WENZ: u8 = 4;
        const SOLO: u8 = 5;
        /// What each would play at most, who says what, who wins and with which promise.
        type Example<'a> = ([u8; 4], &'a [(usize, bool)], usize, u8);
        let examples: [Example; 5] = [
            ([RUF, WENZ, 0, 0], &[(0, true), (1, true), (0, false), (2, false), (3, false)], 1, WENZ),
            ([WENZ, WENZ, 0, 0], &[(0, true), (1, true), (0, true), (1, false), (2, false), (3, false)], 0, WENZ),
            ([WENZ, SOLO, 0, 0], &[(0, true), (1, true), (0, true), (1, true), (0, false), (2, false), (3, false)], 1, SOLO),
            ([SOLO, 0, SOLO, 0], &[(0, true), (1, false), (2, true), (0, true), (2, true), (0, true), (2, false), (3, false)], 0, SOLO),
            ([0, RUF, WENZ, WENZ], &[(0, false), (1, true), (2, true), (1, false), (3, false)], 2, WENZ),
        ];
        for (most, said, winner, promise) in examples {
            let mut game = Game::new(QUIET, 1);
            let mut heard = vec![];
            while game.phase == Phase::Say {
                let (seat, plays) = (game.turn, game.next_class().is_some_and(|class| most[game.turn] >= class));
                heard.push((seat, plays));
                game.apply(if plays { PLAY } else { PASS });
            }
            assert_eq!(heard, said, "{most:?}");
            assert_eq!((game.phase, game.turn, game.auction.class), (Phase::Name, winner, promise));
            assert!((0..NAMES).all(|name| game.legal() >> (NAME + name) & 1 == 0 || Contract::named(name).class() >= promise), "R22");
        }
    }

    #[test]
    fn a_class_that_nothing_is_above_leaves_only_passing() {
        let mut game = Game::new(QUIET, 1);
        for _ in 0..9 {
            game.apply(PLAY);
        }
        assert_eq!((game.auction.class, game.turn, game.legal()), (9, 1, 1 << PASS));
    }

    #[test]
    fn all_passing_ends_the_deal_without_a_payment() {
        let mut game = Game::new(QUIET, 1);
        for _ in 0..4 {
            game.apply(PASS);
        }
        assert_eq!((game.phase, game.payment, game.contract, game.bill()), (Phase::Over, [0; 4], None, None));
    }

    #[test]
    fn a_sau_is_called_that_one_lacks_in_a_suit_one_has() {
        let mut game = Game::with(QUIET, table(["EA EK GK GO SU HA H9 H8", "", "", ""]));
        for action in [PLAY, PASS, PASS, PASS] {
            game.apply(action);
        }
        let open: Vec<usize> = (0..NAMES).filter(|name| game.legal() >> (NAME + name) & 1 == 1).collect();
        assert_eq!(open, [1, 3, 9, 10, 11, 13, 19, 20, 21], "Gras alone, and no Solo in Schellen, of which only the Unter is there");
        let closed: Vec<_> = (0..NAMES).filter_map(|name| Some((name, game.refusal(NAME + name)?))).collect();
        let missing = Refusal::Missing(SCHELLEN);
        assert_eq!(closed, [(0, Refusal::Own(EICHEL)), (2, missing), (12, missing), (22, missing)], "and the games not played here are no question");
    }

    #[test]
    fn a_seat_is_told_what_i_play_would_bind_it_to() {
        // Seat 0 holds three Sauen and can call none, seat 1 could call that of Eichel.
        let mut game = Game::with(QUIET, table(["EA GA SA E7 G7 S7 H7 H8", "E8 E9 G8 G9 S8 S9 EO GO", "", ""]));
        assert_eq!((game.next_class(), game.least()), (Some(1), Some(4)), "no Ruf, so at least a Wenz (R11, R18)");
        game.apply(PASS);
        assert_eq!((game.next_class(), game.least()), (Some(1), Some(1)));
        game.apply(PLAY);
        assert_eq!((game.next_class(), game.least()), (Some(4), Some(4)), "above a Ruf comes the Wenz (R19)");
        for action in [PLAY, PASS, PASS] {
            game.apply(action);
        }
        assert_eq!((game.phase, game.turn), (Phase::Name, 2));
        let refused = |name: usize| game.refusal(NAME + name);
        assert_eq!([refused(0), refused(1), refused(2), refused(3)], [Some(Refusal::Less), Some(Refusal::Less), Some(Refusal::Less), None], "R22");
    }

    /// Examples 1 and 2 of RULES.md: the Gras-Sau is called, seat 1 holds it; what may it play?
    #[test]
    fn the_called_sau_goes_as_in_the_examples() {
        let hand = "GA GK G9 EO SU HA S8 S7";
        let four = "GA G10 G8 G7 GO HK E10 E7";
        let examples = [
            // What seat 1 holds, the card that is led (or none, if it leads), whether it has run away before, what is open, and why the rest is
            // not.
            (hand, Some("G7"), false, "GA", Some(Refusal::Sought(GRAS))),
            (hand, Some("E9"), false, "GK G9 EO SU HA S8 S7", Some(Refusal::Stays(GRAS))),
            (hand, Some("H8"), false, "EO SU HA", Some(Refusal::Trump)),
            (hand, None, false, "GA EO SU HA S8 S7", Some(Refusal::Only(GRAS))),
            ("GA G9", Some("E9"), false, "G9", Some(Refusal::Stays(GRAS))),
            ("GA G9", None, false, "GA", Some(Refusal::Only(GRAS))),
            ("GA", Some("S9"), false, "GA", None),
            (four, None, false, four, None),
            ("GA G10 G8 GO HK E10 E9 E7", None, false, "GA GO HK E10 E9 E7", Some(Refusal::Only(GRAS))),
            ("GA G10 G8 GO HK E10 E7", Some("G9"), true, "GA G10 G8", Some(Refusal::Suit(GRAS))),
            ("GA G10 G8 HK E7", Some("S9"), true, "GA G10 G8 HK E7", None),
            ("GA G10 G8 HK E7", None, true, "GA HK E7", Some(Refusal::Only(GRAS))),
            ("GA HK E7", Some("GK"), true, "GA", Some(Refusal::Suit(GRAS))),
            // Not in the examples: a suit that is followed like any other.
            (hand, Some("S9"), false, "S8 S7", Some(Refusal::Suit(SCHELLEN))),
        ];
        for (holds, led, ran, open, refused) in examples {
            let mut game = Game::new(QUIET, 1);
            game.contract = Some(Contract::named(1));
            (game.declarer, game.partner, game.phase, game.turn) = (Some(0), Some(1), Phase::Play, 1);
            game.hands[1] = set(holds);
            game.trick = 8 - set(holds).count_ones() as usize;
            (game.sought, game.ran_away) = (ran, ran.then_some(0));
            if let Some(led) = led {
                game.tricks[game.trick] = Trick { leader: 0, cards: [Some(card(led) as Card), None, None, None] };
                game.on_table = 1;
            }
            assert_eq!(names(game.legal() as u32), names(set(open)), "{holds}, led {led:?}, ran away {ran}");
            for card in 0..32 {
                let closed = set(holds) & !set(open) & bit(card as Card) != 0;
                assert_eq!(game.refusal(card), refused.filter(|_| closed), "{holds}, led {led:?}, ran away {ran}: card {card}");
            }
        }
    }

    /// Who is on whose side is known to nobody before he can conclude it, and then it is so.
    #[test]
    fn a_seat_knows_its_own_side_as_far_as_it_knows_the_partner() {
        // Seat 0 has called the Gras-Sau, and seat 2 has it.
        let mut game = named(QUIET, ["GO HO SO GU HU H10 HK G9", "", "GA G10 G8 EU HA S7 S8 S9", ""], RUF_GRAS);
        let sides = |game: &Game| -> Vec<String> {
            let sign = |seat: usize, other: usize| match game.same_side(seat, other) {
                _ if seat == other => '.',
                Some(is_ours) => {
                    if is_ours {
                        '+'
                    } else {
                        '-'
                    }
                }
                None => '?',
            };
            (0..4).map(|seat| (0..4).map(|other| sign(seat, other)).collect()).collect()
        };
        assert_eq!(sides(&game), [".???", "-.??", "+-.-", "-??."], "the declarer knows nobody, the others know the declarer, and the partner all");
        for name in ["G9", "EA", "GA", "SA"] {
            // Whoever has nothing of the suit throws something away.
            let open = game.legal() as u32;
            game.apply(if open & bit(card(name) as Card) != 0 { card(name) } else { open.trailing_zeros() as usize });
        }
        assert_eq!(sides(&game), [".-+-", "-.-+", "+-.-", "-+-."], "the Sau has been played");
        let solo = named(QUIET, ["EO GO HO SO EU GU EA E10", "", "", ""], SOLO_EICHEL);
        assert_eq!(sides(&solo), [".---", "-.++", "-+.+", "-++."]);
    }

    /// R38: seat 1 runs away; seats 2 and 3 follow, and the declarer on seat 0 plays last.
    #[test]
    fn who_ran_away_is_known_as_soon_as_it_can_be_concluded() {
        let mut game = named(QUIET, ["GO HO SO GU HU H10 HK G9", "GA G10 G8 G7 EU HA S7 S8", "", ""], RUF_GRAS);
        let know = |game: &Game| (0..4).filter(|seat| game.known_partner(*seat) == Some(1)).collect::<Vec<_>>();
        assert_eq!(know(&game), [1]);
        game.turn = 1;
        game.apply(card("G7"));
        assert_eq!(know(&game), [1], "it looks like anybody's search");
        for known in [vec![1, 3], vec![0, 1, 2, 3], vec![0, 1, 2, 3]] {
            game.apply(game.legal().trailing_zeros() as usize);
            assert_eq!(know(&game), known, "with {} cards on the table", if game.on_table == 0 { 4 } else { game.on_table });
        }
    }

    /// Example 7 of RULES.md, with its seats counted from 1: seat 3 plays a Ruf and seat 1 is its partner. K is the question for Kontra, R
    /// that for Re, + is yes; first what is asked before the lead, then what is asked when the first card lies.
    #[test]
    fn kontra_and_re_are_asked_as_in_the_example() {
        for (lead, second, stake) in [
            ("K1- K2- K3- K4-", "K1- K2+ R1- R2- R3- R4-", 2),
            ("K1- K2+ R1- R2- R3- R4-", "R1+", 4),
            ("K1- K2- K3- K4+ R1- R2- R3+", "", 4),
            ("K1- K2- K3- K4-", "K1- K2- K3- K4-", 1),
        ] {
            let hands = table(["GA G10 G8 EU HA S7 S8 S9", "", "GO HO SO GU HU H10 HK G9", ""]);
            let mut game = Game::with(Rules { kontra: true, ..QUIET }, hands);
            for action in [PASS, PASS, PLAY, PASS, RUF_GRAS] {
                game.apply(action);
            }
            for questions in [lead, second] {
                for question in questions.split_whitespace() {
                    let phase = if question.starts_with('K') { Phase::Kontra } else { Phase::Re };
                    assert_eq!(format!("{:?} {}", game.phase, game.turn + 1), format!("{phase:?} {}", &question[1..2]), "{lead} | {second}");
                    let may = if phase == Phase::Kontra { [1, 3] } else { [0, 2] }.contains(&game.turn);
                    assert_eq!(game.legal() >> KONTRA & 1 == 1, may, "who may not say it can only answer no");
                    game.apply(if question.ends_with('+') { KONTRA } else { PASS });
                }
                assert_eq!((game.phase, game.turn), (Phase::Play, game.on_table), "{lead} | {second}: nothing more is asked");
                if game.on_table == 0 {
                    game.apply(card("S7"));
                }
            }
            assert_eq!(game.stake(), stake, "{lead} | {second}");
        }
    }

    #[test]
    fn kontra_and_re_tell_who_the_partner_is() {
        let mut game = named(Rules { kontra: true, ..QUIET }, ["GO HO SO GU HU H10 HK G9", "", "GA G10 G8 EU HA S7 S8 S9", ""], RUF_GRAS);
        let know = |game: &Game| (0..4).filter(|seat| game.known_partner(*seat) == Some(2)).collect::<Vec<_>>();
        assert_eq!(know(&game), [2]);
        for action in [PASS, KONTRA] {
            game.apply(action);
        }
        assert_eq!(know(&game), [2, 3], "the other opponent is left with one seat");
        for action in [PASS, PASS, KONTRA] {
            game.apply(action);
        }
        assert_eq!((know(&game), game.phase, game.stake()), (vec![0, 1, 2, 3], Phase::Play, 4), "the partner said Re");

        let mut alone =
            named(Rules { kontra: true, partner_re: false, ..QUIET }, ["GO HO SO GU HU H10 HK G9", "", "GA G10 G8 EU HA S7 S8 S9", ""], RUF_GRAS);
        for action in [PASS, KONTRA, PASS, PASS] {
            alone.apply(action);
        }
        assert_eq!((alone.phase, alone.turn, alone.legal()), (Phase::Re, 2, 1 << PASS), "where only the declarer may say Re");
    }

    /// R23.
    #[test]
    fn after_a_kontra_before_the_lead_a_solo_may_still_become_a_tout() {
        let solo = ["EO GO HO SO EU GU EA E10", "", "", ""];
        let mut game = named(Rules { kontra: true, ..QUIET }, solo, SOLO_EICHEL);
        for action in [PASS, KONTRA, PASS, PASS, PASS, PASS] {
            game.apply(action);
        }
        assert_eq!((game.phase, game.turn, game.legal()), (Phase::Tout, 0, 1 << PASS | 1 << (SOLO_EICHEL + TOUT)));
        game.apply(SOLO_EICHEL + TOUT);
        assert_eq!(
            (game.phase, game.turn, game.contract, game.stake()),
            (Phase::Play, 0, Some(Contract { kind: Kind::Solo(EICHEL), tout: true }), 2)
        );

        // Without a Kontra, in a Ruf, or if it is a Tout already, nothing is asked again.
        let mut quiet = named(Rules { kontra: true, ..QUIET }, solo, SOLO_EICHEL);
        for _ in 0..4 {
            quiet.apply(PASS);
        }
        assert_eq!(quiet.phase, Phase::Play);
        let mut tout = named(Rules { kontra: true, ..QUIET }, solo, SOLO_EICHEL + TOUT);
        for action in [PASS, KONTRA, PASS, PASS, PASS, PASS] {
            tout.apply(action);
        }
        assert_eq!(tout.phase, Phase::Play);
    }

    #[test]
    fn everybody_may_knock_before_the_auction() {
        let mut game = Game::new(Rules { klopfen: true, ..QUIET }, 1);
        for action in [KNOCK, PASS, KNOCK, PASS] {
            assert_eq!((game.phase, game.legal()), (Phase::Knock, 1 << PASS | 1 << KNOCK));
            game.apply(action);
        }
        assert_eq!((game.phase, game.turn, game.stake()), (Phase::Say, 0, 4));
    }

    /// Example 4 of RULES.md.
    #[test]
    fn the_laufenden_are_counted_as_in_the_examples() {
        let examples = [
            (["EO GO SO H7 G7 S7 E7 E8", "GA G10 GK G9 G8 S8 S9 SK", "", ""], RUF_GRAS, 2, 0),
            (["SO H7 H8 H9 G7 S7 E7 E8", "GA G10 GK G9 G8 S8 S9 SK", "", ""], RUF_GRAS, 3, 30),
            (["EO HO H7 H8 G7 S7 E7 E8", "GA GO SO S8 S9 SK S10 SA", "EU", ""], RUF_GRAS, 4, 40),
            (["EO GO HO SO EU HU E7 E8", "", "", ""], SOLO_EICHEL, 5, 50),
            (["EU GU SU E7 E8 E9 G7 G8", "", "", ""], WENZ, 2, 20),
            (["SU E7 E8 E9 G7 G8 G9 H7", "", "", ""], WENZ, 3, 30),
            (["GU HU SU E7 E8 E9 G7 G8", "", "", ""], WENZ, 1, 0),
        ];
        for (hands, name, runs, adds) in examples {
            let game = named(QUIET, hands, name);
            let from = game.contract.unwrap().runs_from();
            assert_eq!((game.runs(), if runs >= from { 10 * game.runs() as i32 } else { 0 }), (runs, adds), "{hands:?}");
        }
    }

    /// The deal over, with these points and tricks for the declarers on seat 0 and, in a Ruf, seat 1.
    fn ended(mut game: Game, points: u32, tricks: u8, kontra: bool, re: bool, knocks: usize) -> Game {
        // The partner has taken some of it, and so has the second of the others.
        let partner = game.partner.unwrap_or(0);
        let (helped, tricks_helped) = (points / 3, tricks / 2);
        (game.taken, game.won) = ([0; 4], [0; 4]);
        game.taken[0] = points - helped;
        game.taken[partner] += helped;
        game.won[0] = tricks - tricks_helped;
        game.won[partner] += tricks_helped;
        let [one, other] = [2, 3];
        (game.taken[one], game.taken[other]) = ((120 - points) / 2, (120 - points).div_ceil(2));
        (game.won[one], game.won[other]) = ((8 - tricks) / 2, (8 - tricks).div_ceil(2));
        (game.kontra, game.re) = (kontra.then_some(3), re.then_some(0));
        game.knocked = std::array::from_fn(|seat| seat < knocks);
        game.settle();
        game
    }

    #[test]
    fn a_bill_names_all_that_the_price_is_made_of() {
        let parts = |game: Game| game.bill().unwrap().parts.iter().map(|part| (part.what, part.count, part.value, part.times)).collect::<Vec<_>>();
        let ruf = named(QUIET, ["EO GO HO SU HA H10 H9 G7", "GA G10 SA S10 S7 S8 S9 E7", "SO", ""], RUF_GRAS);
        assert_eq!(
            parts(ended(ruf.clone(), 95, 7, true, true, 0)),
            [(Part::Game, 1, 20, 1), (Part::Schneider, 1, 10, 1), (Part::Laufende, 3, 30, 1), (Part::Kontra, 1, 0, 2), (Part::Re, 1, 0, 2)]
        );
        let wenz = named(QUIET, ["EU GU HU SU G7 G8 S7 S8", "", "", ""], WENZ);
        assert_eq!(
            parts(ended(wenz, 0, 0, false, false, 0)),
            [(Part::Game, 1, 50, 1), (Part::Schneider, 1, 10, 1), (Part::Schwarz, 1, 10, 1), (Part::Laufende, 4, 40, 1)],
            "whoever loses schwarz pays for it as well"
        );
        let tout = named(QUIET, ["EO GO HO SO GU E7 E8 EA", "", "", ""], SOLO_EICHEL + TOUT);
        assert_eq!(
            parts(ended(tout, 120, 8, false, false, 2)),
            [(Part::Game, 1, 50, 1), (Part::Laufende, 4, 40, 1), (Part::Tout, 1, 0, 2), (Part::Klopfen, 2, 0, 4)]
        );
        let sie = Game::with(QUIET, table(["", "EO GO HO SO EU GU HU SU", "", ""]));
        assert_eq!(parts(sie), [(Part::Game, 1, 50, 1), (Part::Laufende, 8, 80, 1), (Part::Sie, 1, 0, 4)]);
        assert_eq!(ruf.bill(), None, "the deal is not over");
    }

    /// Examples 3 and 5 of RULES.md.
    #[test]
    fn the_payment_is_that_of_the_examples() {
        let pay =
            |game: Game, points: u32, tricks: u8, kontra: bool, re: bool, knocks: usize| ended(game, points, tricks, kontra, re, knocks).payment;
        let two = |v: i32| [v, v, -v, -v];
        let one = |v: i32| [3 * v, -v, -v, -v];
        // No Laufende: the declarers hold the highest and not the second.
        let plain = || named(QUIET, ["EO HO SO SU HA H10 H9 G7", "GA G10 SA S10 S7 S8 S9 E7", "GO", ""], RUF_GRAS);
        for (points, tricks, each) in
            [(120, 8, 40), (120, 7, 30), (91, 6, 30), (90, 6, 20), (61, 4, 20), (60, 4, -20), (31, 3, -20), (30, 3, -30), (0, 1, -30), (0, 0, -40)]
        {
            assert_eq!(pay(plain(), points, tricks, false, false, 0), two(each), "{points} points in {tricks} tricks");
        }
        assert_eq!(pay(plain(), 95, 7, false, false, 0), two(30), "the example of the page [C]");
        let three = || named(QUIET, ["EO GO HO SU HA H10 H9 G7", "GA G10 SA S10 S7 S8 S9 E7", "SO", ""], RUF_GRAS);
        assert_eq!(pay(three(), 95, 7, true, true, 0), two(240));
        let pair = || named(QUIET, ["EO GO SO SU HA H10 H9 G7", "GA G10 SA S10 S7 S8 S9 E7", "HO", ""], RUF_GRAS);
        assert_eq!(pay(pair(), 60, 4, true, false, 0), two(-40));
        assert_eq!(pay(three(), 70, 5, true, false, 1), two(200), "X1");
        let solo = |hand: &str, name: usize| named(QUIET, [hand, "", "", ""], name);
        assert_eq!(pay(solo("EO GO HO EU E7 E8 G7 S7", SOLO_EICHEL), 30, 3, true, false, 0), one(-180));
        assert_eq!(pay(solo("EU GU HU SU G7 G8 S7 S8", WENZ), 0, 0, false, false, 0), one(-110));
        assert_eq!(pay(solo("EO GO HO SO GU E7 E8 EA", SOLO_EICHEL + TOUT), 120, 8, false, false, 0), one(180));
        assert_eq!(pay(solo("EO GO HO SO GU E7 E8 EA", SOLO_EICHEL + TOUT), 118, 7, true, false, 0), one(-360));
        assert_eq!(pay(solo("EO GO HO EU E7 E8 EA E10", SOLO_EICHEL), 120, 8, false, false, 2), one(400), "X1, Sauspiel's example");
        let sie = Game::with(QUIET, table(["", "EO GO HO SO EU GU HU SU", "", ""]));
        assert_eq!((sie.phase, sie.payment), (Phase::Over, [-520, 1560, -520, -520]));
        let mut knocked = Game::with(Rules { klopfen: true, ..QUIET }, table(["", "EO GO HO SO EU GU HU SU", "", ""]));
        for action in [KNOCK, PASS, PASS, PASS] {
            knocked.apply(action);
        }
        assert_eq!((knocked.phase, knocked.payment), (Phase::Over, [-1040, 3120, -1040, -1040]), "a knock doubles a Sie too");
    }

    /// Four tricks by hand: who may play what, who takes them (R31), who leads next (R27), and what they are worth (R44).
    #[test]
    fn a_trick_goes_to_its_highest_card_and_its_taker_leads() {
        let hands = ["EO HO SO SU HA H10 G7 E7", "GA G10 E9 E8 S7 S8 S9 SK", "GO HU H9 H8 EA SA G9 G8", "EU EK E10 GU GK H7 HK S10"];
        let mut game = named(QUIET, hands, RUF_GRAS);
        /// Every card as it is played: by whom, and what else was open; and after the trick who took it and what it was worth.
        type Played<'a> = ([(usize, &'a str, &'a str); 4], usize, u32);
        let tricks: [Played; 4] = [
            ([(0, "E7", hands[0]), (1, "E9", "E9 E8"), (2, "EA", "EA"), (3, "E10", "EK E10")], 2, 21),
            ([(2, "SA", "GO HU H9 H8 SA G9 G8"), (3, "S10", "S10"), (0, "SU", "EO HO SO SU HA H10 G7"), (1, "SK", "S7 S8 S9 SK")], 0, 27),
            ([(0, "H10", "EO HO SO HA H10 G7"), (1, "S7", "G10 E8 S7 S8 S9"), (2, "HU", "GO HU H9 H8"), (3, "EU", "EU GU H7 HK")], 3, 14),
            ([(3, "GK", "EK GU GK H7 HK"), (0, "G7", "G7"), (1, "GA", "GA"), (2, "G9", "G9 G8")], 1, 15),
        ];
        let (mut taken, mut won) = ([0; 4], [0; 4]);
        for (plays, taker, worth) in tricks {
            for (seat, plays, open) in plays {
                assert_eq!((game.turn, names(game.legal() as u32)), (seat, names(set(open))), "before {plays}");
                game.apply(card(plays));
            }
            taken[taker] += worth;
            won[taker] += 1;
            assert_eq!((game.turn, game.taken, game.won), (taker, taken, won), "after the trick of {plays:?}");
        }
        assert_eq!(
            game.lacks.map(names),
            [names(suit_mask(SCHELLEN) & !set("SO SU")), names(game.contract.unwrap().trumps()), String::new(), String::new()]
        );
    }

    /// With other cards in the hands the deal is the one that the same moves would have made of them, or none where one of them was not open.
    #[test]
    fn a_deal_with_other_hands_is_as_if_it_had_been_dealt_so() {
        let mut rng = Rng(9);
        let (mut others, mut impossible, mut other_partner) = (0, 0, 0);
        for seed in 0..600 {
            let rules = Rules { farbwenz: seed % 2 == 0, geier: seed % 2 == 0, klopfen: seed % 3 == 0, ..Rules::default() };
            let (mut game, mut moves) = (Game::new(rules, seed), vec![]);
            while game.phase != Phase::Over {
                if game.declarer.is_some() {
                    assert_eq!(game.with_hands(game.hands).as_ref(), Some(&game), "after {moves:?}");
                    // Three times two of the cards that are left change places, the first time the called Sau with another.
                    let left: Vec<Card> = cards(!game.played).collect();
                    let mut hands = game.hands;
                    for first in [game.called().filter(|sau| left.contains(sau)), None, None] {
                        let two = bit(first.unwrap_or(left[rng.below(left.len())])) | bit(left[rng.below(left.len())]);
                        for hand in hands.iter_mut().filter(|hand| two.count_ones() == 2 && (**hand & two).count_ones() == 1) {
                            *hand ^= two;
                        }
                    }
                    let dealt: [u32; 4] = std::array::from_fn(|seat| hands[seat] | game.played_by(seat));
                    let mut again =
                        Some(Game::with(rules, dealt.map(|hand| [cards(hand).take(4).map(bit).sum(), cards(hand).skip(4).map(bit).sum()])));
                    for action in &moves {
                        again = again.filter(|again| again.legal() >> action & 1 == 1);
                        again.iter_mut().for_each(|again| again.apply(*action));
                    }
                    let expected = again.map(|again| Game { first: game.first, ..again });
                    let made = game.with_hands(hands);
                    assert_eq!(made, expected, "after {moves:?}");
                    others += usize::from(made.is_some());
                    impossible += usize::from(made.is_none());
                    other_partner += usize::from(made.is_some_and(|made| made.partner != game.partner));
                }
                let open: Vec<usize> = (0..ACTIONS).filter(|action| game.legal() >> action & 1 == 1).collect();
                let action = if open[0] == PASS && rng.below(4) > 0 { PASS } else { open[rng.below(open.len())] };
                game.apply(action);
                moves.push(action);
            }
        }
        let enough = others > 5_000 && impossible > 1_000 && other_partner > 100;
        assert!(enough, "{others} other deals, {other_partner} with another partner, and {impossible} that could not be");
    }

    /// The deals of a seed, the rules and the plain player all together: if this number changes, nothing measured before compares with what
    /// is measured after.
    #[test]
    fn four_plain_players_always_play_the_same() {
        let mut sum = 0u64;
        for seed in 0..1_000 {
            let mut game = Game::new(Rules::default(), seed);
            let mut rng = Rng(seed);
            while game.phase != Phase::Over {
                let action = crate::bot::choose(&game, &mut rng);
                sum = sum.wrapping_mul(0x0100_0000_01b3) ^ action as u64;
                game.apply(action);
            }
            for paid in game.payment {
                sum = sum.wrapping_mul(0x0100_0000_01b3) ^ paid as u64;
            }
        }
        assert_eq!(sum, 7_213_279_200_488_836_401);
    }

    #[test]
    fn every_deal_ends_with_its_points_its_tricks_and_a_payment_that_adds_up() {
        let rules = Rules { farbwenz: true, geier: true, kontra: true, klopfen: true, ..QUIET };
        let mut rng = Rng(7);
        let mut kinds = std::collections::HashSet::new();
        for seed in 0..20_000 {
            let mut game = Game::new(rules, seed);
            while game.phase != Phase::Over {
                let open: Vec<usize> = (0..ACTIONS).filter(|action| game.legal() >> action & 1 == 1).collect();
                assert!(!open.is_empty() && open.iter().all(|action| game.refusal(*action).is_none()), "{game:?}");
                // By chance alone somebody always goes higher, and no Ruf is ever left: three times in four it passes.
                let pass = open[0] == PASS && rng.below(4) > 0;
                game.apply(if pass { PASS } else { open[rng.below(open.len())] });
            }
            assert_eq!(game.payment.iter().sum::<i32>(), 0);
            if let Some(contract) = game.contract {
                let Bill { points, tricks, .. } = game.bill().unwrap();
                assert_eq!(std::array::from_fn(|seat| game.paid(seat, points[0], tricks[0])), game.payment, "what counting a deal out would say");
                assert_eq!((game.taken.iter().sum::<u32>(), game.won.iter().sum::<u8>()), (120, 8));
                assert_eq!((game.played, game.hands), (u32::MAX, [0; 4]));
                assert_eq!(game.partner.is_some(), matches!(contract.kind, Kind::Ruf(_)));
                kinds.insert(format!("{contract:?}"));
            }
        }
        assert_eq!(kinds.len(), NAMES, "{kinds:?}");
    }
}

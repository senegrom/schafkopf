//! A deal with real cards, as it is known to one of the four, who has the phone: his own eight cards, and what everybody says and plays. The cards that he
//! has not seen lie here in one of the ways in which all of it can have been, so he can ask of this deal whatever a seat can ask of any other. As soon as
//! somebody plays a card that lay elsewhere another way is looked for, and if there is any it is found. Nothing told here hangs on which one it is (R38).

use crate::cards::*;
use crate::game::*;
use crate::price;
use crate::rules::*;

/// A Sie is laid open right after the deal (R25). It is no move of the engine, and so has a number of its own.
pub const SIE: usize = ACTIONS;

/// What is entered: who it was, and his move. Kontra and Re are asked of all four at once, and that is one entry: the yes of whoever says it, with whom all have
/// said no who are asked before him (R43); or the no of nobody, which is that of all four.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Entry {
    pub seat: Option<usize>,
    pub action: usize,
}

/// Why an entry cannot have been.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Refused {
    /// Somebody else has the turn, or something else is asked.
    Turn,
    /// Somebody else is to have played it, and the one with the phone holds it himself.
    Yours,
    /// He is to have played it himself, and it is none of his.
    Theirs,
    /// It has been played already.
    Fallen,
    /// He had none of this suit when it was led, or no trump.
    Shown(Option<u8>),
    /// The called Sau of this suit was sought, and he did not bring her (R35).
    Kept(u8),
    /// The rules close it to him, by what one knows of his cards.
    Closed(Refusal),
    /// With all that was said and played before.
    Never,
}

/// What is certain of a game that goes on, whoever has the cards that he has not seen: for those who lay their hands down before the last card, and count
/// together what is left.
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct SoFar {
    /// The game as they would tell it for its price. The Augen are not told; and of the Laufende as many as there are in any case.
    pub told: price::Told,
    /// How many Laufende that count there can be, the fewest and the most.
    pub runs: [u8; 2],
    /// The Augen in the tricks of each seat.
    pub taken: [u32; 4],
}

#[derive(Clone, Debug)]
pub struct Real {
    own: Own,
    entries: Vec<Entry>,
    /// What was asked as each of them came.
    asked: Vec<Phase>,
    told: Told,
    /// The deal as it stands, if the cards that nobody has seen lie as they do here.
    game: Game,
}

impl Real {
    /// Nothing has been said yet. With Klopfen the first of the two packets has the four cards that he sees before he is asked.
    pub fn begin(rules: Rules, seat: usize, packets: [u32; 2]) -> Real {
        let (own, told) = (Own { rules, seat, packets }, Told::default());
        let game = own.imagined(&told, [0; 4]).expect("before the first word the cards can lie in many ways");
        Real { own, entries: vec![], asked: vec![], told, game }
    }

    /// A deal of the program as this seat knows it after these moves, for whoever asks what follows from that (`tally`). Nothing was entered of it.
    pub(crate) fn seen(game: &Game, seat: usize, moves: &[usize]) -> Option<Real> {
        // Nobody knows of another which four cards he had first.
        let mut packets = game.dealt.map(|hand| [hand, 0]);
        packets[seat] = [game.first[seat], game.dealt[seat] & !game.first[seat]];
        let (own, mut told, mut again) = (Own { rules: game.rules, seat, packets: packets[seat] }, Told::default(), Game::with(game.rules, packets));
        for action in moves {
            // Whose turn it is and what is asked everybody hears.
            told = told.and_move(again.phase, again.turn, *action);
            again.apply(*action);
        }
        let game = own.imagined(&told, [0; 4])?;
        Some(Real { own, entries: vec![], asked: vec![], told, game })
    }

    /// The deal in another way that fits all of it, in which none of these cards is with that seat; if there is any.
    pub(crate) fn imagined_without(&self, not: [u32; 4]) -> Option<Game> {
        self.own.imagined(&self.told, not)
    }

    pub fn entries(&self) -> &[Entry] {
        &self.entries
    }

    /// All that was entered as moves of the engine, every no among them.
    pub fn moves(&self) -> &[usize] {
        &self.told.moves
    }

    /// The deal as it stands. How the cards lie in it that he has not seen is made up.
    pub fn game(&self) -> &Game {
        &self.game
    }

    /// All that can come next: for each of these there is a way for the cards to lie in which it is open now, and for no other. Where that is a single one
    /// nobody has to be asked.
    pub fn open(&self) -> Vec<Entry> {
        let anybody = [None].into_iter().chain((0..4).map(Some));
        let every = anybody.flat_map(|seat| (0..=SIE).map(move |action| Entry { seat, action }));
        every.filter(|entry| self.with(*entry).is_some()).collect()
    }

    /// Takes the entry, or says why it cannot have been, and then nothing has changed.
    pub fn enter(&mut self, entry: Entry) -> Result<(), Refused> {
        *self = self.with(entry).ok_or_else(|| self.refused(entry))?;
        Ok(())
    }

    /// Puts another entry in the place of this one. If its card has been entered elsewhere too, the two were mixed up, and they change places; and there is but
    /// one Kontra and one Re, so another one falls away. All the rest stays if it can still have been so; if not, nothing changes, and this is the first entry
    /// that cannot, with the reason.
    pub fn exchange(&mut self, at: usize, entry: Entry) -> Result<(), (usize, Refused)> {
        let mut again = Real::begin(self.own.rules, self.own.seat, self.own.packets);
        for (number, (mut other, asked)) in self.entries.iter().copied().zip(self.asked.iter().copied()).enumerate() {
            let is_twice = number != at && (other.action, asked) == (entry.action, self.asked[at]);
            match entry.action {
                0..PASS if is_twice => other.action = self.entries[at].action,
                KONTRA if is_twice => continue,
                _ => {}
            }
            let entered = if number == at { again.enter(entry) } else { again.enter_again(other, asked) };
            entered.map_err(|refused| (number, refused))?;
        }
        *self = again;
        Ok(())
    }

    /// Enters once more what came as this was asked. Nobody hears a no to Kontra, to Re or to the late Tout, so it is none of what was said: it comes with every
    /// such question that nothing else answers, and goes with it. A Re stays a Re, though the move is the same as for a Kontra.
    fn enter_again(&mut self, entry: Entry, asked: Phase) -> Result<(), Refused> {
        let is_quiet = |phase: Phase| matches!(phase, Phase::Kontra | Phase::Re | Phase::Tout);
        let no = |game: &Game| Entry { seat: (game.phase == Phase::Tout).then_some(game.turn), action: PASS };
        if is_quiet(asked) && entry.action == PASS {
            return if is_quiet(self.game.phase) { self.enter(no(&self.game)) } else { Ok(()) };
        }
        while is_quiet(self.game.phase) && self.game.phase != asked {
            self.enter(no(&self.game))?;
        }
        self.enter(entry)
    }

    /// The cards that each of the four can still have: for each of these there is a way for them to lie in which he has it, and for no other.
    pub fn may_hold(&self) -> [u32; 4] {
        let mut may = self.game.hands;
        for (seat, card) in self.elsewhere() {
            // Every deal that is found says it of many cards at once.
            if may[seat] & card == 0 {
                let hands = self.imagined(seat, card, 0).map_or([0; 4], |game| game.hands);
                may = std::array::from_fn(|seat| may[seat] | hands[seat]);
            }
        }
        may
    }

    /// The four hands as they were dealt, once no card can be with anybody else than here.
    pub fn known(&self) -> Option<[u32; 4]> {
        self.elsewhere().all(|(seat, card)| self.imagined(seat, card, 0).is_none()).then_some(self.game.dealt)
    }

    /// The cards that he has not seen, each with those of the others who do not have it here.
    fn elsewhere(&self) -> impl Iterator<Item = (usize, u32)> + '_ {
        let unseen = !self.game.played & !self.own.hand();
        let others = (0..4).filter(|seat| *seat != self.own.seat);
        others.flat_map(move |seat| cards(unseen & !self.game.hands[seat]).map(move |card| (seat, bit(card))))
    }

    /// A deal in which all that was entered can have been, and this seat has this card and none of those; if there is any.
    fn imagined(&self, seat: usize, has: u32, not: u32) -> Option<Game> {
        self.own.imagined(&self.told, std::array::from_fn(|other| if other == seat { not } else { has }))
    }

    /// None before a game is named, and once it is over: then there is a bill.
    pub fn so_far(&self) -> Option<SoFar> {
        let game = &self.game;
        let (contract, declarer) = (game.contract?, game.declarer?);
        if game.phase == Phase::Over {
            return None;
        }
        let counted = |game: &Game| Some(game.runs()).filter(|runs| *runs >= contract.runs_from()).unwrap_or(0);
        let mut trumps: Vec<Card> = cards(contract.trumps()).collect();
        trumps.sort_by_key(|card| std::cmp::Reverse(contract.power(*card)));
        let (sau, mut partners, mut runs) = (game.called().map_or(0, bit), [false; 4], [counted(game); 2]);
        // Whoever can be the partner is taken for him once, and with him either side has every run that there is. Some of that cannot be, and what is found then
        // instead is another way for the cards to lie: that can be all the same.
        for partner in 0..if sau == 0 { 1 } else { 4 } {
            let is_theirs = |seat: usize| seat == declarer || sau != 0 && seat == partner;
            for (is_their_run, run) in [true, false].into_iter().flat_map(|side| (1..=trumps.len()).map(move |run| (side, run))) {
                let own: u32 = trumps[..run].iter().map(|card| bit(*card)).sum();
                let next = trumps.get(run).map_or(0, |card| bit(*card));
                let not = std::array::from_fn(|seat| {
                    let has_her = if sau != 0 && seat != partner { sau } else { 0 };
                    has_her | if is_theirs(seat) == is_their_run { next } else { own }
                });
                let Some(found) = self.own.imagined(&self.told, not) else { continue };
                partners = std::array::from_fn(|seat| partners[seat] || found.partner == Some(seat));
                runs = [runs[0].min(counted(&found)), runs[1].max(counted(&found))];
            }
        }
        let told = price::Told {
            declarer: Some(declarer),
            kind: Some(contract.kind),
            partner: game.partner.filter(|_| partners.iter().filter(|is_he| **is_he).count() == 1),
            runs: runs[0],
            tout: contract.tout,
            // One trick is enough to lose it.
            all: (contract.tout && (0..4).any(|seat| seat != declarer && game.won[seat] > 0)).then_some(false),
            knocks: game.knocked.iter().filter(|knocked| **knocked).count() as u8,
            kontra: game.kontra.is_some(),
            re: game.re.is_some(),
            ..price::Told::default()
        };
        Some(SoFar { told, runs, taken: game.taken })
    }

    /// The deal with this entry as well, none if it cannot have been.
    fn with(&self, entry: Entry) -> Option<Real> {
        if !self.is_asked(entry) {
            return None;
        }
        let told = self.told.and(self.game.phase, entry);
        let stands = if entry.action == SIE { None } else { after(self.game.clone(), &told.moves[self.told.moves.len()..]) };
        // What he can do himself does not hang on the cards of the others.
        let imagined = || if entry.seat == Some(self.own.seat) { None } else { self.own.imagined(&told, [0; 4]) };
        let game = stands.or_else(imagined)?;
        let (entries, asked) = ([&self.entries[..], &[entry]].concat(), [&self.asked[..], &[self.game.phase]].concat());
        Some(Real { own: self.own.clone(), entries, asked, told, game })
    }

    /// Whether this is an answer to what is asked now, true or not.
    fn is_asked(&self, Entry { seat, action }: Entry) -> bool {
        let Game { phase, turn, .. } = self.game;
        let fits = match phase {
            Phase::Kontra | Phase::Re => return action == if seat.is_some() { KONTRA } else { PASS },
            // Whoever has a Sie does not wait for his turn. Once something has been said nobody has one.
            Phase::Say if action == SIE => return seat.is_some(),
            Phase::Knock => action == PASS || action == KNOCK,
            Phase::Say => action == PASS || action == PLAY,
            Phase::Name => (NAME..KONTRA).contains(&action),
            Phase::Tout => action == PASS || (NAME..KONTRA).contains(&action),
            Phase::Play => action < PASS,
            Phase::Over => false,
        };
        fits && seat == Some(turn)
    }

    fn refused(&self, entry: Entry) -> Refused {
        let (Some(seat), true) = (entry.seat, self.is_asked(entry)) else { return Refused::Turn };
        let (game, action, suit) = (&self.game, entry.action, entry.action as u8 >> 3);
        let card = if action < PASS { bit(action as Card) } else { 0 };
        if game.played & card != 0 {
            return Refused::Fallen;
        }
        if seat == self.own.seat {
            let otherwise = if card == 0 { Refused::Never } else { Refused::Theirs };
            return game.refusal(action).map_or(otherwise, Refused::Closed);
        }
        if self.own.hand() & card != 0 {
            return Refused::Yours;
        }
        if game.lacks[seat] & card != 0 {
            let is_trump = game.contract.is_some_and(|contract| contract.trumps() & card != 0);
            return Refused::Shown((!is_trump).then_some(suit));
        }
        let sau = game.called().map_or(0, bit);
        if card & sau != 0 && game.declarer == Some(seat) {
            return Refused::Closed(Refusal::Own(suit));
        }
        if card & sau != 0 && game.cleared[seat] {
            return Refused::Kept(suit);
        }
        // The engine says why, of a deal in which he does have this card: if there is any, of one in which he has nothing to follow with, or else of one in
        // which he has not got the called Sau. So nobody is said to have what he need not have.
        let trick = &game.tricks[game.trick];
        let led = trick.cards[trick.leader].and_then(|card| Some(game.contract?.group(card))).unwrap_or(0);
        let least = match game.phase {
            Phase::Play => [led, sau, 0],
            Phase::Name => [Told::default().and(Phase::Name, entry).called(), 0, 0],
            _ => [0; 3],
        };
        let found = least.into_iter().find_map(|not| self.imagined(seat, card, not));
        found.and_then(|game| game.refusal(action)).map_or(Refused::Never, Refused::Closed)
    }
}

/// The deal after these moves, none if one of them is not open.
fn after(game: Game, moves: &[usize]) -> Option<Game> {
    moves.iter().try_fold(game, |mut game, action| {
        (game.legal() >> action & 1 == 1).then(|| {
            game.apply(*action);
            game
        })
    })
}

/// What was said and played: the moves of the engine, and what of it tells who can have had which cards.
#[derive(Clone, Default, Debug)]
struct Told {
    moves: Vec<usize>,
    contract: Option<Contract>,
    declarer: Option<usize>,
    /// Every card and the seat that played it, four and four a trick.
    plays: Vec<(usize, Card)>,
}

impl Told {
    fn and(&self, phase: Phase, Entry { seat, action }: Entry) -> Told {
        let mut told = self.clone();
        match (phase, seat) {
            (Phase::Kontra | Phase::Re, None) => told.moves.extend([PASS; 4]),
            (Phase::Kontra | Phase::Re, Some(seat)) => told.moves.extend((0..=seat).map(|other| if other == seat { KONTRA } else { PASS })),
            _ if action == SIE => (told.contract, told.declarer) = (Some(Contract { kind: Kind::Sie, tout: false }), seat),
            (_, Some(seat)) => told = told.and_move(phase, seat, action),
            _ => told.moves.push(action),
        }
        told
    }

    /// The same of a single move of the engine, a no that nobody hears among them.
    fn and_move(mut self, phase: Phase, seat: usize, action: usize) -> Told {
        self.moves.push(action);
        match phase {
            Phase::Name => (self.contract, self.declarer) = (Some(Contract::named(action - NAME)), Some(seat)),
            Phase::Play => self.plays.push((seat, action as Card)),
            _ => {}
        }
        self
    }

    /// The Sau that was called, none for 0.
    fn called(&self) -> u32 {
        match self.contract {
            Some(Contract { kind: Kind::Ruf(suit), .. }) => bit(suit * 8 + SAU),
            _ => 0,
        }
    }
}

/// What else one wants of a deal that is made up: that none of these cards, which nobody has seen, is with this seat.
type Wish = [u32; 4];

/// The one with the phone, and his eight cards as they came.
#[derive(Clone, Debug)]
struct Own {
    rules: Rules,
    seat: usize,
    packets: [u32; 2],
}

impl Own {
    fn hand(&self) -> u32 {
        self.packets[0] | self.packets[1]
    }

    /// A deal in which all this was said and played, none only if there is none. Each seat is taken once for the one that was dealt the called Sau, for then
    /// it is settled what else everybody has to hold. Whether that one can have had her the engine says, which makes every move again.
    fn imagined(&self, told: &Told, wish: Wish) -> Option<Game> {
        (0..if told.called() == 0 { 1 } else { 4 }).find_map(|holder| {
            let dealt = self.dealt(told, holder, wish)?;
            let packets = std::array::from_fn(|seat| if seat == self.seat { self.packets } else { [dealt[seat], 0] });
            after(Game::with(self.rules, packets), &told.moves)
        })
    }

    /// Four hands with which everybody has what he needs for it, if this seat was dealt the called Sau.
    fn dealt(&self, told: &Told, holder: usize, wish: Wish) -> Option<[u32; 4]> {
        let (court, sau, is_sie) = (OBERS | UNTERS, told.called(), told.contract.is_some_and(|contract| contract.kind == Kind::Sie));
        // Of this suit whoever plays had a card when he named his game (R11, R12).
        let suit = match told.contract.map(|contract| contract.kind) {
            Some(Kind::Ruf(suit) | Kind::Solo(suit)) => suit_mask(suit) & !court,
            _ => 0,
        };
        let (mut gone, mut lacks, mut led) = ([0; 4], [0; 4], 0);
        // What the holder of the called Sau had played when he led her suit low.
        let mut before = None;
        for (at, (seat, card)) in told.plays.iter().copied().enumerate() {
            let kind = told.contract.map_or(0, |contract| contract.group(card));
            if at % 4 > 0 && kind != led {
                lacks[seat] |= led;
            }
            if at % 4 == 0 {
                led = kind;
                if seat == holder && kind & sau & !gone[seat] & !bit(card) != 0 {
                    before = before.or(Some(gone[seat]));
                }
            }
            gone[seat] |= bit(card);
        }
        let out = !self.hand() & !gone.iter().fold(0, |all, set| all | set);
        let mut places = vec![];
        for seat in (0..4).filter(|seat| *seat != self.seat) {
            let plays = told.declarer == Some(seat);
            let mut may = out & !lacks[seat];
            may &= if holder == seat { u32::MAX } else { !sau };
            may &= if plays && is_sie { court } else { u32::MAX };
            may &= !wish[seat];
            let (least, of) = match before {
                // He had four of it, the Sau among them (R34).
                Some(before) if seat == holder => (4usize.saturating_sub((gone[seat] & !before & suit).count_ones() as usize), suit),
                _ if plays && suit != 0 && gone[seat] & suit == 0 => (1, suit),
                // Whoever has a Sie lays it open.
                _ if !(plays && is_sie) && gone[seat] & !court == 0 => (1, !court),
                _ => (0, 0),
            };
            let left = 8 - gone[seat].count_ones() as usize;
            if least > left {
                return None;
            }
            places.extend((0..left).map(|at| Place { seat, takes: if at < least { may & of } else { may }, card: None }));
        }
        let fits = places.len() == out.count_ones() as usize && cards(out).all(|card| lay(card, &mut places, &mut 0));
        let mut dealt = gone;
        dealt[self.seat] = self.hand();
        for Place { seat, card, .. } in places {
            dealt[seat] |= card.map_or(0, bit);
        }
        fits.then_some(dealt)
    }
}

/// Room for one card in a hand, and the cards that can lie there.
struct Place {
    seat: usize,
    takes: u32,
    card: Option<Card>,
}

/// Lays this card down, and others elsewhere if it needs their room.
fn lay(card: Card, places: &mut [Place], tried: &mut u32) -> bool {
    for at in 0..places.len() {
        if places[at].takes & bit(card) == 0 || *tried >> at & 1 == 1 {
            continue;
        }
        *tried |= 1 << at;
        if places[at].card.is_none_or(|other| lay(other, places, tried)) {
            places[at].card = Some(card);
            return true;
        }
    }
    false
}

#[cfg(test)]
pub(crate) mod tests {
    use std::collections::HashMap;

    use super::*;
    use crate::bot;

    /// Cards as RULES.md writes them: E G H S, then A 10 K O U 9 8 7.
    fn card(name: &str) -> Card {
        let rank = ["7", "8", "9", "U", "O", "K", "10", "A"].iter().position(|rank| *rank == &name[1..]).expect("a rank");
        ("EGHS".find(&name[..1]).expect("a suit") * 8 + rank) as Card
    }

    fn set(names: &str) -> u32 {
        names.split_whitespace().map(|name| bit(card(name))).sum()
    }

    /// The cards of a deal, every move of it, and how it ended.
    pub(crate) struct Recorded {
        rules: Rules,
        packets: [[u32; 2]; 4],
        moves: Vec<usize>,
        over: Game,
    }

    /// A deal of any kind. Every other table plays all the games there are, and by turns the careful player moves and chance, to which the questions around
    /// the first card are always left. Whoever can run away does. In one of twenty deals somebody has a Sie, and in as many all of one but a single card.
    fn recorded(seed: u64) -> Recorded {
        let every = Rules { farbwenz: true, geier: true, klopfen: true, partner_re: seed % 8 > 1, kontra: seed % 16 > 1, ..Rules::default() };
        let (rules, mut rng, mut packets) = (if seed.is_multiple_of(2) { Rules::default() } else { every }, Rng(seed), deal(seed));
        if seed % 40 < 4 {
            let most = (OBERS | UNTERS) & if seed % 40 < 2 { u32::MAX } else { !bit(UNTER) };
            let mut others: Vec<Card> = cards(!most).collect();
            packets = std::array::from_fn(|seat| {
                let mut hand = if seat as u64 == seed / 40 % 4 { most } else { 0 };
                while hand.count_ones() < 8 {
                    hand |= bit(others.swap_remove(rng.below(others.len())));
                }
                let first: u32 = cards(hand).take(4).map(bit).sum();
                [first, hand & !first]
            });
        }
        let (mut game, mut moves) = (Game::with(rules, packets), vec![]);
        while game.phase != Phase::Over {
            let open: Vec<usize> = (0..ACTIONS).filter(|action| game.legal() >> action & 1 == 1).collect();
            let has_her = game.called().filter(|sau| game.phase == Phase::Play && game.on_table == 0 && game.hands[game.turn] & bit(*sau) != 0);
            let low = has_her.and_then(|sau| open.iter().find(|card| game.contract.unwrap().group(sau) & !bit(sau) & bit(**card as Card) != 0));
            let action = match low {
                Some(low) => *low,
                None if seed % 4 < 2 && matches!(game.phase, Phase::Say | Phase::Name | Phase::Play) => bot::choose_carefully(&game, &mut rng),
                None if open[0] == PASS && rng.below(4) > 0 => PASS,
                None => open[rng.below(open.len())],
            };
            game.apply(action);
            moves.push(action);
        }
        Recorded { rules, packets, moves, over: game }
    }

    /// What the game was, if there was one, and what else has happened in it.
    fn kinds(deal: &Recorded) -> Vec<String> {
        let Game { contract, kontra, re, made_tout, ran_away, .. } = deal.over;
        let more = [(kontra.is_some(), "Kontra"), (re.is_some(), "Re"), (made_tout, "made a Tout"), (ran_away.is_some(), "ran away")];
        let more = more.into_iter().filter(|(is_so, _)| *is_so).map(|(_, what)| what.into());
        more.chain([contract.map_or("thrown in".into(), |contract| format!("{contract:?}"))]).collect()
    }

    /// So many deals one after another, and then those alone of a kind that has not come up twenty times yet, until each of them has: every game there is,
    /// a Sie, one that is thrown in, and four things that can happen.
    pub(crate) fn of_every_kind(count: u64) -> Vec<(u64, Recorded)> {
        let (mut deals, mut times) = (vec![], HashMap::<String, i32>::new());
        for seed in 0.. {
            if seed >= count && times.len() == NAMES + 6 && times.values().all(|times| *times >= 20) {
                break;
            }
            let deal = recorded(seed);
            let kinds = kinds(&deal);
            if seed < count || kinds.iter().any(|kind| times.get(kind).is_none_or(|times| *times < 20)) {
                kinds.into_iter().for_each(|kind| *times.entry(kind).or_default() += 1);
                deals.push((seed, deal));
            }
        }
        deals
    }

    /// Of so many more the deals in which the partner has shown himself before she lay on the table, by Re or by running away.
    pub(crate) fn of_a_shown_partner(count: u64) -> impl Iterator<Item = (u64, Recorded)> {
        let is_shown = |over: &Game| over.ran_away.is_some() || over.re.is_some_and(|seat| Some(seat) == over.partner);
        (1_000_000..1_000_000 + count).map(|seed| (seed, recorded(seed))).filter(move |(_, deal)| is_shown(&deal.over))
    }

    /// What people say and play in it, each with how many moves of the engine that is. Of a question that goes to all four one hears who says yes, or that
    /// nobody does.
    fn heard(deal: &Recorded) -> Vec<(Entry, usize)> {
        let (mut game, mut entries, mut count) = (Game::with(deal.rules, deal.packets), vec![], 0);
        for action in &deal.moves {
            count += 1;
            let is_silent = matches!(game.phase, Phase::Kontra | Phase::Re) && *action == PASS;
            if !is_silent || game.turn == 3 {
                entries.push((Entry { seat: (!is_silent).then_some(game.turn), action: *action }, count));
                count = 0;
            }
            game.apply(*action);
        }
        if deal.over.contract.is_some_and(|contract| contract.kind == Kind::Sie) {
            entries.push((Entry { seat: deal.over.declarer, action: SIE }, 0));
        }
        entries
    }

    /// Enters it as this seat hears and sees it, and shows what one has of it before each entry and after the last, beside the deal as it is and the entry
    /// that comes next.
    pub(crate) fn enter_all(deal: &Recorded, seat: usize, mut look: impl FnMut(&Real, &Game, Option<Entry>)) {
        let (mut real, mut game) = (Real::begin(deal.rules, seat, deal.packets[seat]), Game::with(deal.rules, deal.packets));
        let mut moves = deal.moves.iter();
        for (entry, count) in heard(deal) {
            // Nobody has to tell him of his own Sie.
            if entry != (Entry { seat: Some(seat), action: SIE }) {
                look(&real, &game, Some(entry));
                assert_eq!(real.enter(entry), Ok(()), "{entry:?} at seat {seat} after {:?}", real.moves());
            }
            moves.by_ref().take(count).for_each(|action| game.apply(*action));
        }
        look(&real, &game, None);
    }

    /// All that everybody has heard and seen of a deal.
    fn public(game: &Game) -> impl PartialEq + std::fmt::Debug {
        let Game { phase, turn, auction, contract, name, declarer, kontra, re, tricks, taken, lacks, .. } = *game;
        ((phase, turn, auction, contract, name, declarer), (kontra, re, tricks, taken, lacks, game.stake()))
    }

    /// Whatever was played can be entered, from any seat. What is really in the hands is never ruled out, and what is known for certain is so.
    #[test]
    fn every_deal_can_be_entered_as_it_was_played() {
        for (seed, deal) in of_every_kind(400) {
            for seat in 0..4 {
                enter_all(&deal, seat, |real, game, next| {
                    let (open, may, known) = (real.open(), real.may_hold(), real.known());
                    let how = || format!("seat {seat} of deal {seed} after {:?}", real.moves());
                    assert!((0..4).all(|other| game.hands[other] & !may[other] == 0) && may[seat] == game.hands[seat], "{}", how());
                    assert!(next.map_or(open.is_empty(), |next| open.contains(&next)), "{next:?} in {open:?}, {}", how());
                    assert!(known.is_none_or(|known| known == game.dealt), "{}", how());
                    assert!(next.is_some() || known.is_some() == (game.played == u32::MAX), "{}", how());
                    if next.is_none_or(|next| next.action != SIE) {
                        assert_eq!(public(real.game()), public(game), "{}", how());
                        assert_eq!(real.moves(), &deal.moves[..real.moves().len()], "{}", how());
                    }
                });
            }
        }
    }

    /// The deal with these cards left to the three others, counted from the next one on, if all that was entered can have been so.
    fn world(real: &Real, left: [u32; 3]) -> Option<Game> {
        let (game, own) = (&real.game, &real.own);
        let mut packets = [own.packets; 4];
        for (step, left) in left.into_iter().enumerate() {
            let seat = (own.seat + 1 + step) % 4;
            packets[seat] = [left | game.dealt[seat] & !game.hands[seat], 0];
        }
        after(Game::with(own.rules, packets), real.moves())
    }

    /// The cards that he has not seen, and how many of them each of the three others has.
    fn unseen(real: &Real) -> (u32, [u32; 3]) {
        let count = |step: usize| real.game.hands[(real.own.seat + step) % 4].count_ones();
        (!real.game.played & !real.own.hand(), [count(1), count(2), count(3)])
    }

    /// The deal in every way in which these cards can lie.
    pub(crate) fn every_world(real: &Real) -> Vec<Game> {
        let (out, [one, two, _]) = unseen(real);
        let hands = |from: u32, count: u32| {
            let all = std::iter::successors(Some(from), move |some: &u32| some.checked_sub(1).map(|less| less & from));
            all.filter(move |some| some.count_ones() == count)
        };
        let both = hands(out, one).flat_map(|first| hands(out & !first, two).map(move |second| [first, second, out & !first & !second]));
        both.filter_map(|left| world(real, left)).collect()
    }

    /// The cards that could change places with this one and nobody would notice. What may be played hangs on the suit that a card is of, or that it is trump, on
    /// the called Sau, and on what is an Ober or Unter: whoever plays needs another card of his suit, and a Sie is laid open.
    pub(crate) fn alike(real: &Real, card: Card) -> u32 {
        let (contract, sau) = (real.game.contract.unwrap(), real.game.called().map_or(0, bit));
        let sort = |card: Card| (contract.group(card), bit(card) & (OBERS | UNTERS) == 0, bit(card) & sau);
        cards(u32::MAX).filter(|other| sort(*other) == sort(card)).map(bit).sum()
    }

    /// One deal for each way in which these cards can be shared out by their sorts, none if there are too many ways.
    pub(crate) fn a_world_of_every_sort(real: &Real) -> Option<Vec<Game>> {
        let (mut out, counts) = unseen(real);
        let mut shares = vec![[0; 3]];
        while out != 0 {
            let sort: Vec<u32> = cards(out & alike(real, out.trailing_zeros() as Card)).map(bit).collect();
            let sum = |some: &[u32]| some.iter().sum::<u32>();
            let cuts = || (0..=sort.len()).flat_map(|one| (one..=sort.len()).map(move |two| (one, two)));
            let shared = shares.iter().flat_map(|had: &[u32; 3]| {
                cuts().map(|(one, two)| [had[0] | sum(&sort[..one]), had[1] | sum(&sort[one..two]), had[2] | sum(&sort[two..])])
            });
            shares = shared.filter(|hands| hands.iter().zip(counts).all(|(hand, count)| hand.count_ones() <= count)).collect();
            out &= !sum(&sort);
            if shares.len() > 100_000 {
                return None;
            }
        }
        Some(shares.into_iter().filter_map(|left| world(real, left)).collect())
    }

    /// Whether this is why whoever has the turn cannot have played this card, however the cards lie. `alike` are those of which one stands for all.
    fn is_true(refused: Refused, real: &Real, card: Card, alike: u32, worlds: &[Game]) -> bool {
        let (game, set, seat, contract) = (&real.game, bit(card), real.game.turn, real.game.contract.unwrap());
        let (is_out, is_own, is_his_turn) = (game.played & set == 0, real.own.hand() & set != 0, seat == real.own.seat);
        let (sau, called) = game.called().map_or((0, 0), |sau| (bit(sau), contract.group(sau)));
        let group = |trick: &Trick| trick.cards[trick.leader].map_or(0, |card| contract.group(card));
        let (led, before) = (group(&game.tricks[game.trick]), &game.tricks[..game.trick]);
        let having: Vec<&Game> = worlds.iter().filter(|world| world.hands[seat] & alike != 0).collect();
        let always_has = |some: u32| !having.is_empty() && having.iter().all(|world| world.hands[seat] & some != 0);
        let is_sought = led & sau != 0 && game.ran_away.is_none();
        let follows = |of: u32| led == of && led & set == 0 && always_has(led) && !(is_sought && always_has(sau));
        let is_her = |suit: u8| set == sau && suit == card >> 3;
        match refused {
            Refused::Fallen => !is_out,
            Refused::Yours => is_out && is_own && !is_his_turn,
            Refused::Theirs => is_out && !is_own && is_his_turn,
            Refused::Shown(suit) => {
                let did_not_follow = |trick: &Trick| group(trick) & set != 0 && trick.cards[seat].is_some_and(|other| group(trick) & bit(other) == 0);
                let is_named = suit == if contract.trumps() & set != 0 { None } else { Some(card >> 3) };
                is_out && having.is_empty() && is_named && before.iter().any(did_not_follow)
            }
            Refused::Kept(suit) => {
                let kept_her =
                    |trick: &Trick| group(trick) == called && trick.leader != seat && trick.cards[seat].is_some_and(|other| bit(other) != sau);
                is_out && having.is_empty() && is_her(suit) && before.iter().any(kept_her)
            }
            Refused::Closed(Refusal::Own(suit)) => is_her(suit) && game.declarer == Some(seat),
            Refused::Closed(Refusal::Trump) => follows(contract.trumps()),
            Refused::Closed(Refusal::Suit(suit)) => follows(suit_mask(suit) & !contract.trumps()),
            Refused::Closed(Refusal::Sought(suit)) => is_sought && set != sau && sau == bit(suit * 8 + SAU) && always_has(sau),
            // In one way at least he has nothing to follow with, and could throw any other card away.
            Refused::Closed(Refusal::Stays(suit)) => is_her(suit) && led & sau == 0 && having.iter().any(|world| world.hands[seat] & led == 0),
            Refused::Closed(Refusal::Only(suit)) => led == 0 && called & !sau & set != 0 && suit == card >> 3 && always_has(sau),
            Refused::Never => is_out && having.is_empty() && !is_his_turn,
            Refused::Closed(Refusal::Missing(_) | Refusal::Less) | Refused::Turn => false,
        }
    }

    /// Holds all that is told of the others to these deals, and notes for what reasons a card was refused: what one of them allows is open, what somebody has
    /// in one of them he may hold, and what none of them allows is refused with a reason that is true in all.
    fn assert_exact(real: &Real, worlds: &[Game], alike: impl Fn(Card) -> u32, reasons: &mut HashMap<String, usize>, how: &str) {
        let ((out, _), own, turn) = (unseen(real), real.own.seat, real.game.turn);
        let every = |seat: usize, set: u32| if seat == own { set } else { cards(set).fold(0, |all, card| all | alike(card) & out) };
        let held = std::array::from_fn(|seat| every(seat, worlds.iter().fold(0, |held, world| held | world.hands[seat])));
        assert_eq!(real.may_hold(), held, "{how}");
        let is_known = (0..4).all(|seat| (0..seat).all(|other| held[seat] & held[other] == 0));
        assert_eq!(real.known(), is_known.then(|| worlds[0].dealt), "{how}");
        let allowed = every(turn, worlds.iter().fold(0, |allowed, world| allowed | world.legal() as u32));
        let entry = |card: Card| Entry { seat: Some(turn), action: card.into() };
        assert_eq!(real.open(), cards(allowed).map(entry).collect::<Vec<_>>(), "{how}");
        for card in cards(!allowed) {
            let refused = real.clone().enter(entry(card)).unwrap_err();
            let alike = if turn == own { bit(card) } else { alike(card) };
            assert!(is_true(refused, real, card, alike, worlds), "{refused:?} for {card}, {how}");
            *reasons.entry(format!("{refused:?}")).or_default() += 1;
        }
    }

    /// From the sixth trick on all the ways can be gone through in which the cards can lie.
    #[test]
    fn what_can_be_is_open_and_what_cannot_is_refused_for_what_is_so() {
        let (mut positions, mut single, mut known, mut reasons) = (0, 0, 0, HashMap::new());
        for (seed, deal) in of_every_kind(300).into_iter().chain(of_a_shown_partner(12_000)) {
            enter_all(&deal, seed as usize / 4 % 4, |real, game, _| {
                if game.phase == Phase::Play && game.trick >= 5 {
                    let worlds = every_world(real);
                    assert!(worlds.iter().any(|world| world.dealt == game.dealt));
                    assert_exact(real, &worlds, bit, &mut reasons, &format!("seat {} of deal {seed} after {:?}", real.own.seat, real.moves()));
                    positions += 1;
                    single += usize::from(real.open().len() == 1);
                    known += usize::from(worlds.len() == 1);
                }
            });
        }
        assert!(positions > 5_000 && single > 500 && known > 500, "{positions} positions, {single} with a single card, {known} with all known");
        // All that can be said of a card has come up, with trump and for each suit, or for each Sau that can be called.
        let codes = ["Fallen", "Yours", "Theirs", "Shown", "Kept", "Own", "Trump", "Suit", "Sought", "Stays", "Only", "Never"];
        for (code, least) in codes.into_iter().zip([1, 1, 1, 5, 3, 3, 1, 4, 3, 3, 3, 1]) {
            assert_eq!(reasons.keys().filter(|reason| reason.contains(code)).count(), least, "{code} in {reasons:?}");
        }
    }

    /// Before that there are too many, but by the sorts of the cards mostly some thousands. So one position of some is looked at.
    #[test]
    fn in_the_first_tricks_too_all_that_can_be_is_open_and_nothing_else() {
        let (mut rng, mut positions, mut most) = (Rng(4), [0; 5], 0);
        let mut look = |real: &Real, trick: usize, how: &str| {
            let Some(worlds) = a_world_of_every_sort(real) else { return };
            assert_exact(real, &worlds, |card| alike(real, card), &mut HashMap::new(), how);
            positions[trick] += 1;
            most = most.max(worlds.len());
        };
        for (seed, deal) in of_every_kind(300).into_iter().chain(of_a_shown_partner(12_000)) {
            enter_all(&deal, seed as usize / 4 % 4, |real, game, _| {
                if game.phase == Phase::Play && game.trick < 5 && rng.below(40) == 0 {
                    look(real, game.trick, &format!("seat {} of deal {seed} after {:?}", real.own.seat, real.moves()));
                }
            });
        }
        assert!(positions.iter().all(|count| *count > 20) && most > 5_000, "{positions:?} positions by trick, with up to {most} deals");
    }

    /// What is told of a deal that ends early holds however the cards lie, and is all that does: from the sixth trick on in every way that there is, and before that
    /// at least in the deal as it is, and in some others.
    #[test]
    fn of_a_game_that_goes_on_all_is_told_that_is_certain_and_nothing_else() {
        let (mut rng, mut every, mut some, mut open, mut unknown, mut lost) = (Rng(6), 0, 0, 0, 0, 0);
        for (seed, deal) in of_every_kind(300).into_iter().chain(of_a_shown_partner(3_000)) {
            enter_all(&deal, seed as usize / 4 % 4, |real, game, _| {
                let how = || format!("seat {} of deal {seed} after {:?}", real.own.seat, real.moves());
                let Some(SoFar { told, runs, taken }) = real.so_far() else {
                    assert!(game.contract.is_none() || game.phase == Phase::Over, "{}", how());
                    return;
                };
                let contract = game.contract.unwrap();
                let counted = |game: &Game| if game.runs() >= contract.runs_from() { game.runs() } else { 0 };
                assert_eq!((told.declarer, told.kind, told.tout), (game.declarer, Some(contract.kind), contract.tout), "{}", how());
                assert_eq!((told.kontra, told.re, told.runs, taken), (game.kontra.is_some(), game.re.is_some(), runs[0], game.taken), "{}", how());
                assert!(!matches!(price::price(&game.rules, &told), price::Priced::Cannot(_)), "{told:?}, {}", how());
                assert_eq!(told.all, (contract.tout && game.won[game.declarer.unwrap()] < game.trick as u8).then_some(false), "{}", how());
                lost += usize::from(told.all.is_some());
                let worlds = if game.phase == Phase::Play && game.trick >= 5 {
                    every += 1;
                    every_world(real)
                } else if rng.below(8) == 0 {
                    let out: Vec<Card> = cards(unseen(real).0).collect();
                    some += 1;
                    let other = |_| real.imagined((real.own.seat + 1 + rng.below(3)) % 4, bit(out[rng.below(out.len())]), 0);
                    (0..20).filter_map(other).chain([game.clone()]).collect()
                } else {
                    return;
                };
                let partners: std::collections::HashSet<_> = worlds.iter().map(|world| world.partner).collect();
                let (least, most) = (worlds.iter().map(counted).min().unwrap(), worlds.iter().map(counted).max().unwrap());
                if game.phase == Phase::Play && game.trick >= 5 {
                    assert_eq!((runs, told.partner), ([least, most], worlds[0].partner.filter(|_| partners.len() == 1)), "{}", how());
                    open += usize::from(least < most);
                    unknown += usize::from(partners.len() > 1);
                } else {
                    assert!(runs[0] <= least && most <= runs[1], "{least} to {most} in {runs:?}, {}", how());
                    assert!(told.partner.is_none() || partners.len() == 1, "{}", how());
                }
            });
        }
        assert!(every > 2_000 && some > 500 && open > 100 && unknown > 40 && lost > 50, "{every}, {some}, {open}, {unknown}, {lost}");
    }

    #[test]
    fn a_deal_that_ends_early_is_told_as_far_as_the_cards_say_it() {
        let so_far = |seat: usize, hand: &str, text: &str| entered(seat, hand, text).so_far();
        let known = |seat: usize, hand: &str, text: &str| {
            let SoFar { told, runs, taken } = so_far(seat, hand, text).unwrap();
            (told.partner, runs, taken, told.all)
        };
        assert_eq!([so_far(3, HAND, "0+ 1- 2- 3-"), so_far(3, HAND, &format!("{WORDS} {}", TRICKS.join(" ")))], [None, None]);
        let told = so_far(3, HAND, &format!("{WORDS} {}", TRICKS[0])).unwrap().told;
        let ruf = price::Told { declarer: Some(0), kind: Some(Kind::Ruf(GRAS)), kontra: true, ..price::Told::default() };
        assert_eq!(told, ruf, "either of the two others can have the Sau");
        // The highest trump and the next one were with the two sides. As the Sau lies there it is known who had her.
        assert_eq!(known(3, HAND, &format!("{WORDS} {}", TRICKS[0])), (None, [0, 0], [0, 0, 0, 17], None));
        assert_eq!(known(3, HAND, &format!("{WORDS} {}", TRICKS[..2].join(" "))), (Some(1), [0, 0], [0, 21, 0, 17], None));
        assert_eq!(known(1, "EO GA SU H10 H8 G10 S9 S8", "0- 1- 2+ 3- 2n1 *- 0H7 *-").0, Some(1), "nobody but himself has to know it");
        // Whoever plays alone knows his own run, and nobody else does before the cards have come. The Schellen-Ober can be with either side.
        assert_eq!(known(0, "EO GO HO SO EU H7 SA EA", "0+ 1- 2- 3- 0n11 *- 0EO *-").1, [5, 5]);
        let three = "0+ 1- 2- 3- 0n1 *- 0EO *- 1H9 2HK 3H8 0GO 1HU 2SU 3H7 0HO";
        assert_eq!(known(3, "H8 H7 E9 E8 G9 G8 S8 S7", &format!("{three} 1EU 2GU 3E8")), (None, [3, 5], [21, 0, 0, 0], None));
        // A Tout is lost with the first trick of somebody else, and as long as there is none nobody knows.
        let tout = "0+ 1- 2- 3- 0n21 *- 0SO *-";
        assert_eq!([" 1H9 2HK 3H8", " 1H9 2HO 3H8"].map(|rest| known(3, "H8 H7 E9 E8 G9 G8 S8 S7", &format!("{tout}{rest}")).3), [None, Some(false)]);
    }

    /// Before the second card one can say by hand who may do what. Whoever names a game with a Sau or a suit needs a card of it that is out. Whoever says
    /// Kontra needs somebody else who can have the called Sau, and whoever says Re and does not play has to be able to have her himself.
    #[test]
    fn a_game_is_named_and_doubled_by_whoever_can_have_the_cards_for_it() {
        let (mut named, mut doubled, mut led_low) = (0, 0, 0);
        for seed in 0..1_200 {
            let deal = recorded(seed);
            for me in 0..4 {
                enter_all(&deal, me, |real, game, _| {
                    let (own, court) = (real.own.hand(), OBERS | UNTERS);
                    let how = || format!("seat {me} of deal {seed} after {:?}", real.moves());
                    if game.phase == Phase::Name && game.turn != me {
                        let is_open = |name: &usize| {
                            let contract = Contract::named(*name);
                            let needs = match contract.kind {
                                Kind::Ruf(suit) => suit_mask(suit) & !court & !bit(suit * 8 + SAU),
                                Kind::Solo(suit) => suit_mask(suit) & !court,
                                _ => u32::MAX,
                            };
                            game.rules.offers(contract) && contract.class() >= game.auction.class && needs & !own != 0
                        };
                        let expected = (0..NAMES).filter(is_open).map(|name| Entry { seat: Some(game.turn), action: NAME + name });
                        assert_eq!(real.open(), expected.collect::<Vec<_>>(), "{}", how());
                        named += 1;
                    }
                    if !matches!(game.phase, Phase::Kontra | Phase::Re) {
                        return;
                    }
                    let (declarer, sau) = (game.declarer.unwrap(), game.called().map_or(0, bit));
                    let (lead, suit) = (game.tricks[0].cards[0].map_or(0, bit), game.called().map_or(0, |sau| game.contract.unwrap().group(sau)));
                    let can_have_her = |seat: usize| match sau {
                        her if own & her != 0 => seat == me,
                        her if lead & her != 0 => seat == 0,
                        _ if seat == me || seat == declarer || game.kontra == Some(seat) => false,
                        // Whoever has led her suit low has three more of it, and whoever plays has one, unless that is the one with the phone.
                        _ if seat == 0 && lead & suit != 0 => (suit & !own & !lead).count_ones() >= if declarer == me { 3 } else { 4 },
                        _ => true,
                    };
                    let is_open = |seat: &usize| match game.phase {
                        Phase::Kontra => *seat != declarer && (sau == 0 || (0..4).any(|other| other != *seat && can_have_her(other))),
                        _ => *seat == declarer || sau != 0 && game.rules.partner_re && can_have_her(*seat),
                    };
                    let who = (0..4).filter(is_open).map(|seat| Entry { seat: Some(seat), action: KONTRA });
                    let expected: Vec<Entry> = [Entry { seat: None, action: PASS }].into_iter().chain(who).collect();
                    assert_eq!(real.open(), expected, "{}", how());
                    doubled += 1;
                    led_low += usize::from(lead & suit & !sau != 0);
                });
            }
        }
        assert!(
            named > 1_000 && doubled > 5_000 && led_low > 50,
            "{named} games named, {doubled} times asked, {led_low} after a low card of the suit"
        );
    }

    /// How the cards lie in the deal that is made up here is nobody's business: with any other that fits all is the same.
    #[test]
    fn nothing_that_is_told_hangs_on_how_the_cards_lie_here() {
        let (mut others, mut refused) = (0, 0);
        for (seed, deal) in of_every_kind(100) {
            let (me, mut rng) = (seed as usize / 4 % 4, Rng(seed));
            enter_all(&deal, me, |real, _, _| {
                let out: Vec<Card> = cards(!real.game.played & !real.own.hand()).collect();
                if out.is_empty() {
                    return;
                }
                let game = real.imagined((me + 1 + rng.below(3)) % 4, bit(out[rng.below(out.len())]), 0);
                let Some(game) = game.filter(|game| *game != real.game) else { return };
                let other = Real { game, ..real.clone() };
                let how = || format!("seat {me} of deal {seed} after {:?}", real.moves());
                assert_eq!((other.open(), other.may_hold(), other.known()), (real.open(), real.may_hold(), real.known()), "{}", how());
                let anybody = [None, Some(0), Some(1), Some(2), Some(3)].into_iter();
                for entry in anybody.flat_map(|seat| (0..=SIE).map(move |action| Entry { seat, action })).filter(|entry| real.with(*entry).is_none())
                {
                    assert_eq!(other.refused(entry), real.refused(entry), "{entry:?}, {}", how());
                    refused += 1;
                }
                others += 1;
            });
        }
        assert!(others > 2_000 && refused > 100_000, "{others} other deals, {refused} entries refused");
    }

    /// Entries as one would write them down: whose they are, or a star for nobody's, and then "-" for no and "Weiter", "+" for "Ich spiele", "K" for Kontra
    /// and Re, "S" for a Sie, "n" and its number for a game, or a card.
    fn entries(text: &str) -> Vec<Entry> {
        let entry = |word: &str| {
            let (seat, what) = word.split_at(1);
            let action = match what {
                "-" => PASS,
                "+" => PLAY,
                "K" => KONTRA,
                "S" => SIE,
                _ => what.strip_prefix('n').map_or_else(|| card(what).into(), |name| NAME + name.parse::<usize>().expect("the number of a game")),
            };
            Entry { seat: seat.parse().ok(), action }
        };
        text.split_whitespace().map(entry).collect()
    }

    fn entered(seat: usize, hand: &str, text: &str) -> Real {
        let mut real = Real::begin(Rules::default(), seat, [set(hand), 0]);
        for entry in entries(text) {
            assert_eq!(real.enter(entry), Ok(()), "{entry:?} of {text}");
        }
        real
    }

    /// Seat 0 plays with the Gras-Sau, and seat 1 has her. Seat 3 has the phone and this hand, and says Kontra on the first card.
    const HAND: &str = "EO HO GU SU H10 H8 G10 S9";
    const WORDS: &str = "0+ 1- 2- 3- 0n1 *- 0GO 3K *-";
    const TRICKS: [&str; 8] = [
        "1H7 2HA 3EO",
        "3G10 0G8 1GA 2G9",
        "1HK 2S10 3HO 0H9",
        "3S9 0HU 1SK 2S8",
        "0EU 1EA 2E9 3H8",
        "0SO 1G7 2EK 3SU",
        "0E10 1E8 2SA 3H10",
        "3GU 0E7 1S7 2GK",
    ];

    /// One after another, with a deal in which it comes up, for all that can be said against an entry.
    #[test]
    fn an_entry_is_refused_with_its_reason() {
        let after = |tricks: usize, more: &str| format!("{WORDS} {} {more}", TRICKS[..tricks].join(" "));
        let from_3 = |before: String, wrong: &'static str, refused: Refused| (3, HAND, before, wrong, refused);
        // The partner has said Re, so everybody knows him.
        let re = |more: &str| format!("0+ 1- 2- 3- 0n1 *- 0GO 3K 1K {} {more}", TRICKS[0]);
        let closed = Refused::Closed;
        for (seat, hand, before, wrong, refused) in [
            from_3("".into(), "1- *- 0K 0n1 0GO 3-", Refused::Turn),
            from_3("0+ 1- 2- 3- 0n1".into(), "0GO 3GU 1- 3-", Refused::Turn),
            from_3(after(8, ""), "3- *- 0GO", Refused::Turn),
            from_3(after(1, "3G10"), "0HO 0S9", Refused::Yours),
            from_3(after(1, "3G10"), "0GO 0H7 0EO 0G10", Refused::Fallen),
            from_3(after(1, ""), "3EO 3HA", Refused::Fallen),
            from_3(after(1, ""), "3GA 3G8", Refused::Theirs),
            // He had no trump when the Herz-König was led; and the one who plays had no Schellen.
            from_3(after(3, "3S9 0HU 1SK"), "2SO 2EU", Refused::Shown(None)),
            from_3(after(4, ""), "0S7 0SA", Refused::Shown(Some(SCHELLEN))),
            // Seat 0 has run away with the Sau that seat 1 has called.
            (2, "EO H9 H8 EA E9 E7 SA SK", "0- 1+ 2- 3- 1n1 *- 0G7 *- 1G9 2EO 3GK 2H8".into(), "3GA", Refused::Kept(GRAS)),
            // Whoever has called her has a card of her suit, but not herself.
            from_3(after(1, "3G10"), "0E7 0SO", closed(Refusal::Suit(GRAS))),
            from_3(after(1, "3G10"), "0GA", closed(Refusal::Own(GRAS))),
            // One of the two has to bring her, and the first had nothing of her suit.
            from_3(after(1, "3G10 0G8 1SK"), "2G9 2E9 2HK", closed(Refusal::Sought(GRAS))),
            from_3(re("3G10 0G8"), "1G7 1SK", closed(Refusal::Sought(GRAS))),
            from_3(after(1, "3S9 0HU"), "1GA", closed(Refusal::Stays(GRAS))),
            // He can no longer have four of it.
            from_3(re("3H8 0H9 1HK 2G9"), "1G7 1GK", closed(Refusal::Only(GRAS))),
            // Whoever plays a Herz-Solo has a Herz beside his Ober and Unter.
            (0, "SA S10 S7 EA E7 GK G7 H7", "0- 1+ 2- 3- 1n11 *- 0H7 *-".into(), "1S9 1EK", closed(Refusal::Trump)),
            from_3(after(2, "1HK 2S10"), "3S9", closed(Refusal::Trump)),
            from_3("0+ 1+ 0- 2- 3-".into(), "1n1 1n0", closed(Refusal::Less)),
            // All the other cards of the suit are his own.
            (3, "E10 EK E9 E8 E7 EA HO S9", "0+ 1- 2- 3-".into(), "0n0 0n9 0n19", closed(Refusal::Missing(EICHEL))),
            (3, "E10 EK E9 E8 E7 HA HO S9", "0+ 1- 2- 3-".into(), "0n0", closed(Refusal::Missing(EICHEL))),
            // Whoever plays says no Kontra, and whoever has said it neither says Re nor has the Sau.
            from_3("0+ 1- 2- 3- 0n1".into(), "0K", Refused::Never),
            from_3("0+ 1- 2- 3- 0n1 1K".into(), "1K", Refused::Never),
            (2, "HA EK E9 GK G9 SA S10 S8", "0+ 1- 2- 3- 0n1 *- 0GO 3K *- 1H7 2HA".into(), "3GA", Refused::Never),
            // Nothing is above a Solo-Tout.
            from_3("0+ 1+ 0+ 1+ 0+ 1+ 0+ 1+ 0+".into(), "1+", Refused::Never),
            from_3("".into(), "0S 1S 2S 3S", Refused::Never),
        ] {
            let real = entered(seat, hand, &before);
            for wrong in entries(wrong) {
                let mut now = real.clone();
                assert_eq!(now.enter(wrong), Err(refused), "{wrong:?} after {before}");
                assert_eq!((now.entries(), now.moves(), &now.game), (real.entries(), real.moves(), &real.game), "nothing has changed");
                assert!(!real.open().contains(&wrong));
            }
        }
    }

    #[test]
    fn a_wrong_card_is_put_right_and_what_came_after_it_stays() {
        let whole = format!("{WORDS} {}", TRICKS.join(" "));
        let all = entries(&whole);
        let at = |entry: &str| all.iter().position(|other| *other == entries(entry)[0]).unwrap();
        // Two cards of a trick, or of two tricks, were taken for one another, by somebody else and by himself.
        for (wrong, right) in [("1HA 2H7", "1H7 2HA"), ("1S7 2EK 3SU 0E10 1E8 2SA 3H10 3GU 0E7 1G7", "1G7 2EK 3SU 0E10 1E8 2SA 3H10 3GU 0E7 1S7")] {
            let mut real = entered(3, HAND, &whole.replace(right, wrong));
            assert_eq!(real.exchange(at(&right[..3]), entries(right)[0]), Ok(()));
            assert_eq!((real.entries(), &real.game), (&all[..], &entered(3, HAND, &whole).game));
        }
        let mut real = entered(3, HAND, &format!("{WORDS} {} 1HK 2S8", TRICKS[..2].join(" ")));
        assert_eq!((real.exchange(at("2S10"), entries("2S10")[0]), real.entries()), (Ok(()), &all[..at("2S10") + 1]));
        // The first entry that does not go with it, whether that comes after it or before.
        let (whole, five) = (entered(3, HAND, &whole), entered(3, HAND, &format!("{WORDS} {}", TRICKS[..5].join(" "))));
        for (real, wrong, other, first, refused) in [
            // He had no trump then, and played one later.
            (&whole, "2HA", "2SA", "2SA", Refused::Shown(None)),
            // The trick would have been another's, who leads the next.
            (&whole, "0HU", "0S7", "0EU", Refused::Turn),
            (&whole, "3H8", "3HA", "2HA", Refused::Yours),
            (&five, "3H8", "3GK", "3H8", Refused::Theirs),
            // Whoever says Kontra has not got her, and another Sau does not go away.
            (&whole, "3K", "1K", "1GA", Refused::Never),
            (&whole, "0n1", "0n0", "1EA", Refused::Closed(Refusal::Stays(EICHEL))),
        ] {
            let mut now = real.clone();
            assert_eq!(now.exchange(at(wrong), entries(other)[0]), Err((at(first), refused)), "{other} for {wrong}");
            assert_eq!((now.entries(), now.moves(), &now.game), (real.entries(), real.moves(), &real.game), "nothing has changed");
        }
    }

    /// The same as beginning anew and entering all that was entered, with the other card.
    #[test]
    fn to_exchange_a_card_is_to_enter_all_of_it_again() {
        let (mut taken, mut refused, mut back) = (0, 0, 0);
        for seed in 0..600 {
            let (deal, me, mut rng) = (recorded(seed), seed as usize / 4 % 4, Rng(seed));
            let truth: Vec<Entry> = heard(&deal).into_iter().map(|(entry, _)| entry).filter(|entry| entry.action != SIE).collect();
            let of = |entries: &[Entry]| {
                let mut real = Real::begin(deal.rules, me, deal.packets[me]);
                let stops = entries.iter().enumerate().find_map(|(at, entry)| Some((at, real.enter(*entry).err()?)));
                (real, stops)
            };
            let plays: Vec<usize> = (0..truth.len()).filter(|at| truth[*at].action < PASS).collect();
            if plays.is_empty() {
                continue;
            }
            let at = plays[rng.below(plays.len())];
            let others: Vec<Entry> = of(&truth[..at]).0.open().into_iter().filter(|entry| *entry != truth[at]).collect();
            for wrong in others {
                // From what was played to the wrong card.
                let mut entries = truth.clone();
                if let Some(other) = entries.iter_mut().find(|entry| entry.action == wrong.action) {
                    other.action = truth[at].action;
                }
                entries[at] = wrong;
                let (expected, stops) = of(&entries);
                let mut real = of(&truth).0;
                assert_eq!(real.exchange(at, wrong), stops.map_or(Ok(()), Err), "{wrong:?} at {at} of {truth:?}");
                assert_eq!(real.entries(), if stops.is_none() { expected.entries() } else { &truth });
                *if stops.is_none() { &mut taken } else { &mut refused } += 1;
                // And back, as far as one came with it.
                let mut entries = truth.clone();
                entries[at] = wrong;
                let (mut real, _) = of(&entries);
                let count = real.entries().len();
                assert_eq!((real.exchange(at, truth[at]), real.entries()), (Ok(()), &truth[..count]));
                back += usize::from(count > at + 4);
            }
        }
        assert!(taken > 500 && refused > 500 && back > 500, "{taken} taken, {refused} refused, {back} taken back after more than a trick");
    }

    /// Nobody hears a no, so nobody has to enter one because another word was wrong.
    #[test]
    fn a_word_is_put_right_too_and_every_no_goes_with_its_question() {
        let tricks = TRICKS.join(" ");
        let ruf = |words: &str| (3, HAND, format!("0+ 1- 2- 3- 0n1 {words} {tricks}"));
        // Whoever plays alone is asked for a Tout as well, if somebody has said Kontra before the lead.
        let solo = |words: &str| (0, "EA E10 EK E9 E8 E7 G7 S7", format!("0+ 1- 2- 3- {words} 1G8"));
        let begun = |words: &str| (3, HAND, format!("0+ 1- 2- 3- 0n1 {words}"));
        for ((seat, hand, before), at, right, after) in [
            (ruf("*- 0GO *-"), 7, "3K", ruf("*- 0GO 3K *-")),
            (ruf("*- 0GO 3K *-"), 7, "*-", ruf("*- 0GO *-")),
            (ruf("*- 0GO *-"), 5, "3K", ruf("3K *- 0GO *-")),
            (ruf("3K *- 0GO *-"), 5, "*-", ruf("*- 0GO *-")),
            (ruf("3K *- 0GO *-"), 6, "1K", ruf("3K 1K 0GO")),
            (ruf("3K 1K 0GO"), 6, "*-", ruf("3K *- 0GO *-")),
            // It was said before the lead, and not at the first card.
            (ruf("*- 0GO 3K 1K"), 5, "3K", ruf("3K *- 0GO 1K")),
            (ruf("3K *- 0GO 1K"), 6, "1K", ruf("3K 1K 0GO")),
            (solo("0n9 *- 0E7 *-"), 5, "2K", solo("0n9 2K *- 0- 0E7 *-")),
            (solo("0n9 2K *- 0- 0E7 *-"), 5, "*-", solo("0n9 *- 0E7 *-")),
            (solo("0n9 2K *- 0- 0E7 *-"), 4, "0n19", solo("0n19 2K *- 0E7 *-")),
            (solo("0n19 2K *- 0E7 *-"), 4, "0n9", solo("0n9 2K *- 0- 0E7 *-")),
            // What nothing has come after is still to be asked, and what was answered is not asked again.
            (begun("*-"), 5, "3K", begun("3K")),
            (begun("*- 0GO"), 5, "3K", begun("3K *- 0GO")),
            (begun("*- 0GO *-"), 5, "3K", begun("3K *- 0GO *-")),
            (begun("3K *-"), 5, "*-", begun("*-")),
        ] {
            let (mut real, anew) = (entered(seat, hand, &before), entered(after.0, after.1, &after.2));
            assert_eq!((real.exchange(at, entries(right)[0]), real.entries()), (Ok(()), anew.entries()), "{right} at {at} of {before}");
            assert_eq!((real.moves(), &real.game, real.open()), (anew.moves(), &anew.game, anew.open()));
        }
        // What was heard does not go. Without the Kontra there would be no Re to it, which is not taken for a Kontra either, nor a Tout made after it.
        for ((seat, hand, before), at, first) in [
            (begun("*- 0GO 3K 1K"), 7, 8),
            (begun("3K 1K"), 5, 6),
            (begun("3K *- 0GO 1K"), 5, 8),
            (solo("0n9 2K *- 0n19 0E7 *-"), 5, 7),
            (solo("0n9 2K 0K 0- 0E7"), 5, 6),
        ] {
            let real = entered(seat, hand, &before);
            let mut now = real.clone();
            assert_eq!(now.exchange(at, entries("*-")[0]), Err((first, Refused::Turn)), "{at} of {before}");
            assert_eq!((now.entries(), now.moves(), &now.game), (real.entries(), real.moves(), &real.game), "nothing has changed");
        }
    }

    /// What is said to a game around its first card: which one it is, who says Kontra and who Re, each with whether that is before the lead, and whether it is
    /// made a Tout then.
    #[derive(Clone, Copy, PartialEq, Debug)]
    struct Said {
        name: usize,
        kontra: Option<(usize, bool)>,
        re: Option<(usize, bool)>,
        made_tout: bool,
    }

    fn said(game: &Game) -> Option<Said> {
        let Game { name, kontra, re, kontra_before_lead, re_before_lead, made_tout, .. } = *game;
        let (kontra, re) = (kontra.map(|seat| (seat, kontra_before_lead)), re.map(|seat| (seat, re_before_lead)));
        Some(Said { name: name? - if made_tout { 10 } else { 0 }, kontra, re, made_tout })
    }

    /// The same deal, had this been said in it and all else as it was; none if it could not.
    fn had_they_said(deal: &Recorded, words: Said) -> Option<Recorded> {
        let is_word = |game: &Game| matches!(game.phase, Phase::Name | Phase::Kontra | Phase::Re | Phase::Tout);
        let (mut was, mut game, mut moves) = (Game::with(deal.rules, deal.packets), Game::with(deal.rules, deal.packets), vec![]);
        let mut others = deal.moves.iter().filter(|action| {
            let is_other = !is_word(&was);
            was.apply(**action);
            is_other
        });
        while game.phase != Phase::Over {
            let now = Some((game.turn, game.on_table == 0));
            let action = match game.phase {
                Phase::Name => NAME + words.name,
                Phase::Kontra if words.kontra == now => KONTRA,
                Phase::Re if words.re == now => KONTRA,
                Phase::Tout if words.made_tout => NAME + words.name + 10,
                _ if is_word(&game) => PASS,
                _ => *others.next()?,
            };
            if game.legal() >> action & 1 == 0 {
                return None;
            }
            game.apply(action);
            moves.push(action);
        }
        (said(&game) == Some(words)).then_some(Recorded { rules: deal.rules, packets: deal.packets, moves, over: game })
    }

    /// With any other word that could have been said it is the deal as it would have gone then, to the last card, for nobody has played another one.
    #[test]
    fn with_another_word_it_is_the_deal_in_which_that_was_said() {
        let anybody = || [None].into_iter().chain((0..8).map(|which| Some((which / 2, which % 2 == 0))));
        let all_of = |deal: &Recorded| heard(deal).into_iter().map(|(entry, _)| entry).collect::<Vec<Entry>>();
        let waits = |real: &Real| matches!(real.game.phase, Phase::Kontra | Phase::Re | Phase::Tout);
        let mut changes = HashMap::<String, i32>::new();
        for (seed, deal) in of_every_kind(300).into_iter().chain(of_a_shown_partner(12_000)) {
            let Some(now) = said(&deal.over) else { continue };
            let (me, was) = (seed as usize / 4 % 4, all_of(&deal));
            let entered = |entries: &[Entry]| {
                let mut real = Real::begin(deal.rules, me, deal.packets[me]);
                entries.iter().for_each(|entry| real.enter(*entry).unwrap());
                real
            };
            let mut others = vec![("Tout", Said { made_tout: !now.made_tout, ..now })];
            others.extend(anybody().flat_map(|who| [("Kontra", Said { kontra: who, ..now }), ("Re", Said { re: who, ..now })]));
            // Whatever can be made a Tout can be named as one at once.
            let name = if now.name > 12 { now.name - 10 } else { now.name + 10 };
            others.extend((now.name > 2).then_some(("name", Said { name, ..now })));
            for (what, then) in others {
                let (from, to) = if what == "Re" { (now.re, then.re) } else { (now.kontra, then.kontra) };
                let [from, to] =
                    [from, to].map(|word| word.map_or("never", |(_, is_early)| if is_early { "before the lead" } else { "at the first card" }));
                // What was said later than it was entered takes two steps: it is taken out, and then put in.
                if then == now || (from, to) == ("before the lead", "at the first card") {
                    continue;
                }
                let Some(truth) = had_they_said(&deal, then) else { continue };
                let (is, how) = (all_of(&truth), || format!("{then:?} for {now:?} in deal {seed}"));
                let at = (0..).find(|at| was[*at] != is[*at]).unwrap();
                let mut real = entered(&was);
                assert_eq!(real.exchange(at, is[at]), Ok(()), "{}", how());
                assert_eq!((real.entries(), real.moves()), (&is[..], &truth.moves[..]), "{}", how());
                assert_eq!(public(real.game()), public(&truth.over), "{}", how());
                // The same while the deal still goes on: no card more and none less, and nobody is asked once more what was answered last.
                for count in at + 1..at + 8 {
                    let early = entered(&was[..count]);
                    let mut real = early.clone();
                    assert_eq!(real.exchange(at, is[at]), Ok(()), "{count} entries, {}", how());
                    assert!(is.starts_with(real.entries()) && real.game.played == early.game.played, "{count} entries, {}", how());
                    let is_answered = count > at + 1 && was[count - 1].action == PASS && !waits(&early);
                    assert!(!is_answered || what == "name" || !waits(&real), "{count} entries, {}", how());
                }
                *changes.entry(format!("{what}: {from}, {to}")).or_default() += 1;
            }
            // Whoever has said Re, or has made it a Tout, has heard a Kontra.
            if now.re.is_some() || now.made_tout {
                let mut after = (0..).filter(|at| was[*at].action > PASS && was[*at].action != PLAY).skip_while(|at| was[*at].action != KONTRA);
                let (kontra, answer) = (after.next().unwrap(), after.next().unwrap());
                assert_eq!(entered(&was).exchange(kontra, Entry { seat: None, action: PASS }), Err((answer, Refused::Turn)), "deal {seed}");
            }
        }
        assert!(changes.len() == 18 && changes.values().all(|count| *count >= 20), "{changes:#?}");
    }

    #[test]
    fn whoever_runs_away_has_four_of_the_suit_at_that_moment() {
        // Seat 3 has thrown the Gras-Sieben away before it leads the Acht, and nobody brings the Sau. So it has her, and two more beside the one that it leads:
        // the König and the Zehn, as the declarer has played the Neun.
        let real = entered(2, "EO GO HO H9 H8 E9 SA SK", "0+ 1- 2- 3- 0n1 *- 0HA *- 1H7 2H8 3G7 0E7 1E8 2E9 3EA 3G8 0G9 1S8 2SK");
        let gras = set("GA G10 GK");
        assert_eq!(real.may_hold().map(|may| may & gras), [0, 0, 0, gras]);
        // Seat 2 has thrown the Eichel-Neun away and leads the Sieben, and nobody can tell yet whether it has the Sau. There are three more with her: two for
        // seat 2, if it has, and one for the declarer, who has called her and has to have one in any case.
        let real = entered(0, "EO G8 GU GA H7 H9 S8 SA", "0- 1- 2- 3+ 3n0 *- 0G8 *- 1G9 2E9 3GK 3HU 0H7 1HA 2GO 2E7");
        let (eichel, low) = (set("EA E10 EK E8"), set("E10 EK E8"));
        assert_eq!(real.may_hold().map(|may| may & eichel), [0, eichel, eichel, low]);
    }

    #[test]
    fn whoever_has_laid_no_sie_open_has_none() {
        let open = |real: &Real, seat: usize, set: u32| {
            let expected = cards(set).map(|card| Entry { seat: Some(seat), action: card.into() });
            assert_eq!(real.open(), expected.collect::<Vec<_>>());
        };
        // Seat 0 has all the other trumps of his Solo, and seat 1 has none. So the eight Ober and Unter lie with the other two, and each of these has one at least.
        let mut real = entered(0, "EA E10 EK E9 E8 E7 G7 S7", "0+ 1- 2- 3- 0n9 *- 0E7 *- 1G8");
        open(&real, 2, OBERS | UNTERS);
        assert_eq!(real.enter(entries("2G9")[0]), Err(Refused::Closed(Refusal::Trump)));
        // Seat 3 has played two of the eight and has six cards left, and six of them are still out. These it cannot have, but seat 0 can have any card that is.
        let real = entered(1, "EA E10 EK G10 HK H7 SA SK", "0- 1+ 2- 3- 1n12 *- 0GK *- 1G10 2G9 3SO 3SU");
        open(&real, 0, !set("EA E10 EK G10 HK H7 SA SK GK G9 SO SU"));
    }

    #[test]
    fn a_sie_is_entered_for_whoever_lays_it_open() {
        let (without, court) = ("HA H10 HK EA E9 GK G7 SA", OBERS | UNTERS);
        let real = entered(0, without, "");
        assert_eq!(real.open(), entries("0- 0+ 1S 2S 3S"));
        for seat in 1..4 {
            let real = entered(0, without, &format!("{seat}S"));
            let paid = std::array::from_fn(|other| if other == seat { 1560 } else { -520 });
            assert_eq!((real.game().phase, real.game().declarer, real.game().payment, real.moves()), (Phase::Over, Some(seat), paid, &[][..]));
            let rest = !court & !set(without);
            let may = std::array::from_fn(|other| {
                if other == 0 {
                    set(without)
                } else if other == seat {
                    court
                } else {
                    rest
                }
            });
            assert_eq!((real.open(), real.may_hold(), real.known()), (vec![], may, None));
        }
        let mut said = entered(0, without, "0-");
        assert_eq!(
            (said.open(), said.enter(entries("2S")[0])),
            (entries("1- 1+"), Err(Refused::Never)),
            "whoever has one does not wait for the first word"
        );
        assert_eq!(entered(0, "SU H10 HK EA E9 GK G7 SA", "").open(), entries("0- 0+"), "nobody has all eight");
        let own = entered(2, "EO GO HO SO EU GU HU SU", "");
        assert_eq!((own.game().phase, own.game().payment, own.open()), (Phase::Over, [-520, -520, 1560, -520], vec![]));
        // With Klopfen everybody is asked before he sees all of his cards.
        let mut klopfen = Real::begin(Rules { klopfen: true, ..Rules::default() }, 0, [set("HA H10 HK EA"), set("E9 GK G7 SA")]);
        for seat in 0..4 {
            assert_eq!(klopfen.open(), [PASS, KNOCK].map(|action| Entry { seat: Some(seat), action }));
            klopfen.enter(Entry { seat: Some(seat), action: if seat == 1 { KNOCK } else { PASS } }).unwrap();
        }
        assert_eq!(klopfen.open(), entries("0- 0+ 1S 2S 3S"));
        klopfen.enter(entries("2S")[0]).unwrap();
        assert_eq!(klopfen.game().payment, [-1040, -1040, 3120, -1040]);
    }
}

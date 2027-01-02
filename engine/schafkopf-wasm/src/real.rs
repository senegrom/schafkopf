//! A deal with real cards in the shapes of `web/src/lib/types.ts`: the person has the phone, and enters what everybody says and plays. What they ask for
//! their own place is asked of a `Deal` like any other, in which the cards that they have not seen lie as they may.

use schafkopf_core::real as engine;
use schafkopf_core::*;
use serde::{Deserialize, Serialize};

use crate::deal::{dealt, in_order, Deal, Record, Why};
use crate::price::Told;

#[derive(Clone, Copy, PartialEq, Debug, Serialize, Deserialize)]
pub struct Entry {
    place: Option<usize>,
    #[serde(rename = "move")]
    action: usize,
}

/// The entry that cannot have been, by its number and its place, and the reason.
#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
pub struct Refused {
    at: usize,
    place: Option<usize>,
    reason: &'static str,
    suit: Option<u8>,
}

impl Refused {
    fn new(at: usize, place: Option<usize>, refused: engine::Refused) -> Refused {
        let (reason, suit) = match refused {
            engine::Refused::Turn => ("turn", None),
            engine::Refused::Yours => ("yours", None),
            engine::Refused::Theirs => ("theirs", None),
            engine::Refused::Fallen => ("fallen", None),
            engine::Refused::Shown(suit) => ("shown", suit),
            engine::Refused::Kept(suit) => ("kept", Some(suit)),
            engine::Refused::Never => ("never", None),
            engine::Refused::Closed(refusal) => {
                let Why { reason, suit } = refusal.into();
                (reason, suit)
            }
        };
        Refused { at, place, reason, suit }
    }
}

/// What is certain of a game that goes on, by place.
#[derive(Clone, PartialEq, Debug, Serialize)]
pub struct SoFar {
    told: Told,
    runs: [u8; 2],
    taken: [u32; 4],
}

pub struct Real {
    real: engine::Real,
    deal: Deal,
}

impl Real {
    /// `hand` are the person's own eight cards, first the four that come first.
    pub fn begin(rules: Rules, seat: usize, hand: &[usize]) -> Result<Real, String> {
        if seat > 3 {
            return Err(format!("there is no seat {seat}"));
        }
        let set = |cards: &[usize]| cards.iter().filter(|card| **card < PASS).fold(0, |set, card| set | bit(*card as Card));
        if hand.len() != 8 || set(hand).count_ones() != 8 {
            return Err("these are not eight cards".into());
        }
        let real = engine::Real::begin(rules, seat, [set(&hand[..4]), set(&hand[4..])]);
        Ok(Real { deal: asked(&real, seat)?, real })
    }

    /// Entries may come from an older version or a damaged store, like a record.
    pub fn restore(rules: Rules, seat: usize, hand: &[usize], entries: &[Entry]) -> Result<Real, String> {
        let mut real = Real::begin(rules, seat, hand)?;
        for entry in entries {
            if let Some(Refused { at, reason, .. }) = real.play(*entry)? {
                return Err(format!("entry {at} cannot have been: {reason}"));
            }
        }
        Ok(real)
    }

    pub fn play(&mut self, entry: Entry) -> Result<Option<Refused>, String> {
        let (at, told) = (self.real.entries().len(), self.by_seat(entry)?);
        if let Err(refused) = self.real.enter(told) {
            return Ok(Some(Refused::new(at, entry.place, refused)));
        }
        self.deal = asked(&self.real, self.deal.seat)?;
        Ok(None)
    }

    pub fn exchange(&mut self, at: usize, entry: Entry) -> Result<Option<Refused>, String> {
        let (entries, told) = (self.entries(), self.by_seat(entry)?);
        if at >= entries.len() {
            return Err(format!("there is no entry {at}"));
        }
        if let Err((first, refused)) = self.real.exchange(at, told) {
            let Entry { place, .. } = if first == at { entry } else { entries[first] };
            return Ok(Some(Refused::new(first, place, refused)));
        }
        self.deal = asked(&self.real, self.deal.seat)?;
        Ok(None)
    }

    pub fn entries(&self) -> Vec<Entry> {
        self.real.entries().iter().map(|entry| self.by_place(*entry)).collect()
    }

    /// All that can come next: what can be said, and then the cards as they would lie in a hand.
    pub fn open(&self) -> Vec<Entry> {
        let open = self.real.open().into_iter().map(|entry| self.by_place(entry));
        let (words, plays): (Vec<Entry>, Vec<Entry>) = open.partition(|entry| entry.action >= PASS);
        let set = plays.iter().fold(0, |set, entry| set | bit(entry.action as Card));
        let sorted = in_order(set, self.deal.order()).into_iter().map(|card| Entry { action: card.into(), ..plays[0] });
        words.into_iter().chain(sorted).collect()
    }

    /// What each of the four can still have.
    pub fn may(&self) -> [Vec<Card>; 4] {
        self.deal.by_place(self.real.may_hold()).map(|cards| in_order(cards, self.deal.order()))
    }

    /// The whole deal, once nobody can have a card that somebody else can have too: then the cards lie here as they were dealt.
    pub fn record(&self) -> Option<Record> {
        self.real.known().map(|_| self.deal.record())
    }

    /// The deal as the cards lie here, whether they are known to or not, with what was entered and nothing that is only asked.
    pub(super) fn lying(&self) -> Record {
        Record { cards: dealt(self.real.game()), moves: self.real.moves().to_vec() }
    }

    /// By seat, who can be the partner: whoever has played the called Sau, or can still have her.
    pub(super) fn partners(&self) -> [bool; 4] {
        let game = self.real.game();
        let Some(sau) = game.called().map(bit) else { return [false; 4] };
        if game.played & sau != 0 {
            return std::array::from_fn(|seat| game.partner == Some(seat));
        }
        self.real.may_hold().map(|cards| cards & sau != 0)
    }

    pub fn so_far(&self) -> Option<SoFar> {
        let engine::SoFar { told, runs, taken } = self.real.so_far()?;
        Some(SoFar { told: Told::of(told, |seat| self.deal.place(seat)), runs, taken: self.deal.by_place(taken) })
    }

    /// For what hangs on nothing but the person's own cards and what everybody has heard and seen.
    pub fn deal(&self) -> &Deal {
        &self.deal
    }

    /// For what is asked of whoever has the turn: if that is somebody else, it hangs on his cards, and those are made up.
    pub fn mine(&self) -> Result<&Deal, String> {
        match self.deal.turn() {
            Some(0) => Ok(&self.deal),
            Some(_) => Err("it is not your turn".into()),
            None => Err("the deal is over".into()),
        }
    }

    fn by_place(&self, engine::Entry { seat, action }: engine::Entry) -> Entry {
        Entry { place: seat.map(|seat| self.deal.place(seat)), action }
    }

    fn by_seat(&self, Entry { place, action }: Entry) -> Result<engine::Entry, String> {
        match place {
            Some(place) if place > 3 => Err(format!("there is no place {place}")),
            _ if action > engine::SIE => Err(format!("there is no move {action}")),
            _ => Ok(engine::Entry { seat: place.map(|place| (self.deal.seat + place) % 4), action }),
        }
    }
}

/// The deal as the person is asked in it. A question that goes to all four stands at them as soon as it comes, as if all had said no who are asked before.
fn asked(real: &engine::Real, seat: usize) -> Result<Deal, String> {
    let game = real.game();
    let before = if matches!(game.phase, Phase::Kontra | Phase::Re) { seat } else { 0 };
    Deal::restore(game.rules, seat, &dealt(game), &[real.moves(), &vec![PASS; before]].concat())
}

#[cfg(test)]
pub(crate) mod tests {
    use std::collections::HashMap;
    use std::time::{Duration, Instant};

    use super::*;
    use crate::deal::tests::{everything, names, next, set};

    /// A deal of any kind, played to its end. Every other table plays all the games there are, and every third one by chance alone; whoever can run away does;
    /// and once in 25 deals somebody has a Sie.
    fn recorded(seed: u64) -> Deal {
        let (rules, court) = (if seed.is_multiple_of(2) { Rules::default() } else { everything() }, OBERS | UNTERS);
        let mut others = cards(!court);
        let sie = (0..4).flat_map(|seat| if seat == seed / 25 % 4 { cards(court).collect::<Vec<Card>>() } else { others.by_ref().take(8).collect() });
        let sie: Vec<usize> = sie.map(usize::from).collect();
        let mut deal = if seed % 25 == 4 { Deal::restore(rules, 0, &sie, &[]) } else { Deal::fresh(rules, 0, seed) }.unwrap();
        let mut rng = Rng(seed);
        while deal.turn().is_some() {
            let (game, legal) = (&deal.game, deal.game.legal());
            let open: Vec<usize> = (0..ACTIONS).filter(|action| legal >> action & 1 == 1).collect();
            let has_her = game.called().filter(|sau| game.phase == Phase::Play && game.on_table == 0 && game.hands[game.turn] & bit(*sau) != 0);
            let action = match has_her.and_then(|sau| cards(legal as u32 & game.contract.unwrap().group(sau) & !bit(sau)).next()) {
                Some(low) => low.into(),
                None if !seed.is_multiple_of(3) => next(&deal, &mut rng),
                None if open[0] == PASS && rng.below(4) > 0 => PASS,
                None => open[rng.below(open.len())],
            };
            deal.play(action).unwrap();
        }
        deal
    }

    const KINDS: [&str; 12] = ["Ruf", "Wenz", "Solo", "Farbwenz", "Geier", "Tout", "Sie", "thrown in", "Kontra", "Re", "made a Tout", "ran away"];

    /// What the game was, if there was one, and what else has happened in it.
    fn kinds(Game { contract, kontra, re, made_tout, ran_away, .. }: &Game) -> Vec<&'static str> {
        let game = contract.map_or("thrown in", |contract| match contract.kind {
            _ if contract.tout => "Tout",
            Kind::Ruf(_) => "Ruf",
            Kind::Wenz => "Wenz",
            Kind::Solo(_) => "Solo",
            Kind::Farbwenz(_) => "Farbwenz",
            Kind::Geier => "Geier",
            Kind::Sie => "Sie",
        });
        let more = [(kontra.is_some(), "Kontra"), (re.is_some(), "Re"), (*made_tout, "made a Tout"), (ran_away.is_some(), "ran away")];
        more.into_iter().filter(|(is_so, _)| *is_so).map(|(_, what)| what).chain([game]).collect()
    }

    /// The first 500 deals, and after them those alone of a kind that has not come up thirty times yet, until each of them has.
    pub(crate) fn of_every_kind() -> Vec<(u64, Deal)> {
        let (mut deals, mut times) = (vec![], [0; KINDS.len()]);
        for seed in 0.. {
            if seed >= 500 && times.iter().all(|times| *times >= 30) {
                break;
            }
            let deal = recorded(seed);
            let kinds: Vec<usize> = kinds(&deal.game).iter().map(|kind| KINDS.iter().position(|other| other == kind).unwrap()).collect();
            if seed < 500 || kinds.iter().any(|kind| times[*kind] < 30) {
                kinds.iter().for_each(|kind| times[*kind] += 1);
                deals.push((seed, deal));
            }
        }
        deals
    }

    /// What the person at this seat enters of it: for each move what they hear of it, if anything. A no to Kontra or Re is heard once all four have said it.
    fn heard(whole: &Deal, seat: usize) -> Vec<(usize, Option<Entry>)> {
        let Record { cards, moves } = whole.record();
        let mut deal = Deal::restore(whole.game.rules, seat, &cards, &[]).unwrap();
        let entry = |action: usize| {
            let is_silent = matches!(deal.game.phase, Phase::Kontra | Phase::Re) && action == PASS;
            let entry = Entry { place: deal.turn().filter(|_| !is_silent), action };
            let is_heard = !is_silent || deal.game.turn == 3;
            deal.play(action).unwrap();
            (action, is_heard.then_some(entry))
        };
        moves.into_iter().map(entry).collect()
    }

    /// The deal of a record as this seat plays it, and beside it the same one as it enters it at the real table, shown before every move and at the end.
    pub(crate) fn enter_all(whole: &Deal, seat: usize, mut look: impl FnMut(&Deal, &Real)) {
        let Record { cards, .. } = whole.record();
        let mut deal = Deal::restore(whole.game.rules, seat, &cards, &[]).unwrap();
        let mut real = Real::begin(whole.game.rules, seat, &cards[8 * seat..8 * seat + 8]).unwrap();
        for (action, entry) in heard(whole, seat) {
            look(&deal, &real);
            deal.play(action).unwrap();
            if let Some(entry) = entry {
                assert!(real.open().contains(&entry), "{entry:?} at seat {seat} after {:?}", real.entries());
                assert_eq!(real.play(entry), Ok(None), "{entry:?} at seat {seat} after {:?}", real.entries());
            }
        }
        let is_sie = whole.game.contract.is_some_and(|contract| contract.kind == Kind::Sie);
        if let Some(place) = whole.game.declarer.map(|seat| deal.place(seat)).filter(|place| is_sie && *place > 0) {
            assert_eq!(real.play(Entry { place: Some(place), action: engine::SIE }), Ok(None));
        }
        look(&deal, &real);
    }

    /// T51: the real table is asked by the same functions as any other, and gives the same answers to the last byte, though it knows a single hand.
    #[test]
    fn at_the_real_table_every_decision_is_the_one_of_the_deal_itself() {
        let (mut asked, mut counted, mut changed, mut positions, mut long, mut tallies) = (HashMap::<String, usize>::new(), 0, 0, 0, 0, 0);
        for (seed, whole) in of_every_kind() {
            for seat in 0..4 {
                let mut rng = Rng(seed);
                enter_all(&whole, seat, |deal, real| {
                    let how = || format!("seat {seat} of deal {seed} after {:?}", real.entries());
                    let (game, same) = (&deal.game, real.deal());
                    assert_eq!(same.view(), deal.view(), "{}", how());
                    let may = real.may();
                    assert!((0..4).all(|place| cards(deal.by_place(game.hands)[place]).all(|card| may[place].contains(&card))), "{}", how());
                    let is_round = matches!(game.phase, Phase::Kontra | Phase::Re);
                    // One counts there by oneself all evening, and has the same help with it.
                    let tally = deal.tally();
                    assert_eq!(same.tally(), tally, "{}", how());
                    tallies += usize::from(tally.is_some());
                    if deal.turn() == Some(0) && tally.is_some() && game.on_table == 2 {
                        assert!((0..PASS).all(|card| same.facts(card, true) == deal.facts(card, true)), "{}", how());
                    }
                    if deal.turn() != Some(0) {
                        // Before the person is asked in a round the question stands before them already.
                        assert!(is_round || real.mine().is_err() && same.choices().is_empty(), "{}", how());
                        return;
                    }
                    let mine = real.mine().unwrap();
                    assert_eq!((mine.question(), mine.if_yes(), mine.before_yes()), (deal.question(), deal.if_yes(), deal.before_yes()), "{}", how());
                    assert_eq!((mine.before_lead(), mine.if_no()), (deal.before_lead(), deal.if_no()), "{}", how());
                    assert_eq!(mine.choices(), deal.choices(), "{}", how());
                    for action in 0..ACTIONS {
                        assert_eq!(
                            (mine.why(action), mine.facts(action, false)),
                            (deal.why(action), deal.facts(action, false)),
                            "{action}, {}",
                            how()
                        );
                    }
                    for name in 0..NAMES {
                        assert_eq!((mine.sorted(name), mine.strength(name)), (deal.sorted(name), deal.strength(name)), "game {name}, {}", how());
                    }
                    let mut order = deal.choices();
                    for at in (1..order.len()).rev() {
                        order.swap(at, rng.below(at + 1));
                    }
                    // What a network likes and what it thinks of the other hands, by chance.
                    let hands: Vec<f32> = (0..96).map(|_| rng.below(100) as f32 / 25.0).collect();
                    let better = deal.counted(&order, Some(&hands)).unwrap();
                    assert_eq!(mine.counted(&order, Some(&hands)), Ok(better), "{order:?}, {}", how());
                    changed += usize::from(better != order[0]);
                    if rng.below(10) == 0 {
                        assert_eq!(mine.counted(&order, None), deal.counted(&order, None), "{order:?}, {}", how());
                    }
                    counted += usize::from(game.phase == Phase::Play && game.trick >= 3 && order.len() > 1);
                    // The worker has nothing but the position. As that takes a moment, one of some is counted out.
                    let position = deal.position();
                    assert_eq!(mine.position(), position, "{}", how());
                    if position.is_some() && rng.below(100) == 0 {
                        assert_eq!(mine.best(&order, Some(&hands)), deal.best(&order, Some(&hands)), "{order:?}, {}", how());
                        long += 1;
                    }
                    positions += usize::from(position.is_some());
                    *asked.entry(format!("{:?}", game.phase)).or_default() += 1;
                });
            }
        }
        let phases = ["Knock", "Say", "Name", "Kontra", "Re", "Tout", "Play"];
        assert!(phases.iter().all(|phase| asked.get(*phase).is_some_and(|times| *times >= 20)), "{asked:?}");
        let enough = counted > 1_000 && changed > 300 && positions > counted && long > 50;
        assert!(enough, "{counted} times counted, {changed} times another card came of it; {positions} positions for the worker, {long} counted out");
    }

    /// At the end there is the same bill, and once every card has been seen or can be concluded the same record. After a Sie, or thrown in, there never is.
    #[test]
    fn in_the_end_there_is_the_bill_and_the_whole_deal() {
        let (mut early, mut never) = (0, 0);
        for seed in 0..300 {
            let whole = recorded(seed);
            let hands = |cards: &[usize]| -> Vec<u32> { cards.chunks(8).map(|hand| hand.iter().map(|card| 1u32 << card).sum()).collect() };
            for seat in 0..4 {
                enter_all(&whole, seat, |deal, real| {
                    let (is_over, record) = (deal.turn().is_none(), real.record());
                    assert_eq!(real.deal().bill(), if is_over { deal.bill() } else { None });
                    if let Some(Record { cards, moves }) = &record {
                        let same = deal.record();
                        assert_eq!((hands(cards), moves), (hands(&same.cards), &same.moves), "seat {seat} of deal {seed}");
                        assert_eq!(cards[8 * seat..8 * seat + 8], same.cards[8 * seat..8 * seat + 8]);
                        assert_eq!(Deal::restore(deal.game.rules, seat, cards, moves).unwrap().view(), deal.view());
                    }
                    assert!(!is_over || record.is_some() == (deal.game.played == u32::MAX));
                    early += usize::from(!is_over && record.is_some());
                    never += usize::from(is_over && record.is_none());
                });
            }
        }
        assert!(early > 500 && never > 50, "{early} times it was known before the end, {never} times it never was");
    }

    fn entry(place: Option<usize>, action: usize) -> Entry {
        Entry { place, action }
    }

    fn card(name: &str) -> usize {
        set(name).trailing_zeros() as usize
    }

    /// The person deals and has this hand. The one on the left plays with the Gras-Sau, and the person says Kontra on the first card.
    fn kontra() -> Real {
        let hand: Vec<usize> = "EO HO GU SU H10 H8 G10 S9".split(' ').map(card).collect();
        let mut real = Real::begin(Rules::default(), 3, &hand).unwrap();
        let words = [
            (Some(1), PLAY),
            (Some(2), PASS),
            (Some(3), PASS),
            (Some(0), PASS),
            (Some(1), NAME + 1),
            (None, PASS),
            (Some(1), card("GO")),
            (Some(0), KONTRA),
        ];
        for (place, action) in words {
            assert_eq!(real.play(entry(place, action)), Ok(None));
        }
        real
    }

    /// Everything is counted from the person's own place, and what can come next stands as it would lie in a hand.
    #[test]
    fn entries_come_and_go_by_place() {
        let mut real = kontra();
        // Now Re is asked for, of all four at once: whoever plays can say it, and one of the two who can have the Sau.
        assert_eq!(real.open(), [entry(None, PASS), entry(Some(1), KONTRA), entry(Some(2), KONTRA), entry(Some(3), KONTRA)]);
        assert_eq!((real.deal.game.phase, real.mine().unwrap().choices()), (Phase::Re, vec![PASS]), "the person can only say no to it");
        assert_eq!(real.play(entry(None, PASS)), Ok(None));
        let left: Vec<Card> = real.open().iter().map(|entry| entry.action as Card).collect();
        assert_eq!(names(&left), "SO EU HU HA HK H9 H7 EA E10 EK E9 E8 E7 GK G9 G8 G7 SA S10 SK S8 S7", "she does not go on a trump");
        assert!(real.open().iter().all(|entry| entry.place == Some(2)));
        assert_eq!(names(&real.may()[2]), "SO EU HU HA HK H9 H7 EA E10 EK E9 E8 E7 GA GK G9 G8 G7 SA S10 SK S8 S7", "but he can have her");
        assert_eq!(names(&real.may()[0]), "EO HO GU SU H10 H8 G10 S9");
        for (place, name) in [(2, "H7"), (3, "HA"), (0, "EO"), (0, "G10"), (1, "G8"), (2, "SK")] {
            assert_eq!(real.play(entry(Some(place), card(name))), Ok(None));
        }
        assert_eq!(real.open(), [entry(Some(3), card("GA"))], "now only one can have her, and she has to come");
        assert_eq!(real.entries().last(), Some(&entry(Some(2), card("SK"))));
        let refused = |at, place, reason, suit| Ok(Some(Refused { at, place: Some(place), reason, suit }));
        assert_eq!(real.play(entry(Some(3), card("G9"))), refused(15, 3, "sought", Some(GRAS)));
        assert_eq!(real.play(entry(Some(3), card("SK"))), refused(15, 3, "fallen", None));
        // What the one opposite played on the called Sau's suit was another card, and then the rest is as it was; or he had played one before.
        assert_eq!(real.exchange(14, entry(Some(2), card("H9"))), Ok(None));
        assert_eq!(real.exchange(9, entry(Some(2), card("S7"))), refused(14, 2, "shown", None));
        assert_eq!(real.exchange(14, entry(Some(3), card("H9"))), refused(14, 3, "turn", None));
        assert_eq!(real.entries()[14], entry(Some(2), card("H9")));
        // The one on the right has brought the Sau and led to the next trick. Had she come from the one opposite, he would have led.
        assert_eq!(real.exchange(14, entry(Some(2), card("SK"))), Ok(None));
        for name in ["GA", "S7"] {
            assert_eq!(real.play(entry(Some(3), card(name))), Ok(None));
        }
        assert_eq!(real.exchange(14, entry(Some(2), card("GA"))), refused(16, 3, "turn", None));
        // Words are put right too. If nobody has said Kontra nobody was asked for Re, and that entry goes; and with the Kontra it is back.
        let (nobody, cards) = (entry(None, PASS), real.entries()[9..].to_vec());
        assert_eq!((real.exchange(7, nobody), real.entries()[7..].to_vec()), (Ok(None), [vec![nobody], cards.clone()].concat()));
        assert_eq!((real.exchange(7, entry(Some(0), KONTRA)), real.entries()[8..].to_vec()), (Ok(None), [vec![nobody], cards.clone()].concat()));
        // Now somebody has said Re to it. What cannot have been is named by its number and place among the entries as they are, even if there would be fewer.
        assert_eq!(real.exchange(8, entry(Some(1), KONTRA)), Ok(None));
        assert_eq!(real.exchange(7, nobody), refused(8, 1, "turn", None));
        assert_eq!(real.exchange(5, entry(Some(0), KONTRA)), Ok(None), "it came before the lead, and only the Re after it");
        assert_eq!(real.entries()[5..9], [entry(Some(0), KONTRA), nobody, entry(Some(1), card("GO")), entry(Some(1), KONTRA)]);
        assert_eq!((real.exchange(5, nobody), real.entries()[9..].to_vec()), (refused(8, 1, "turn", None), cards));
    }

    /// The game is told by place, in the words of the page, and the price of it asks for what is missing.
    #[test]
    fn a_deal_that_ends_early_is_told_by_place() {
        let mut real = kontra();
        for (place, action) in [(None, PASS), (Some(2), card("H7")), (Some(3), card("HA")), (Some(0), card("EO"))] {
            assert_eq!(real.play(entry(place, action)), Ok(None));
        }
        let SoFar { told, runs, taken } = real.so_far().unwrap();
        let shown = format!("{told:?}");
        assert!(shown.starts_with("Told { declarer: Some(1), kind: Some(Ruf), partner: None, points: None, runs: 0,"), "{shown}");
        assert_eq!((runs, taken), ([0, 0], [17, 0, 0, 0]));
        for (place, name) in [(0, "G10"), (1, "G8"), (2, "GA"), (3, "G9")] {
            assert_eq!(real.play(entry(Some(place), card(name))), Ok(None));
        }
        let SoFar { told, taken, .. } = real.so_far().unwrap();
        assert!(format!("{told:?}").contains("partner: Some(2)") && taken == [17, 0, 21, 0], "{told:?}, {taken:?}");
        assert!(format!("{:?}", crate::price::price(Rules::default(), told).unwrap()).contains("lacks: Some(\"points\")"));
    }

    #[test]
    fn a_deal_can_be_begun_anew_with_any_number_of_its_entries() {
        for seed in 0..60 {
            let whole = recorded(seed);
            let seat = seed as usize % 4;
            let mut steps: Vec<(Vec<Entry>, String)> = vec![];
            enter_all(&whole, seat, |deal, real| {
                let open = real.open();
                // The first entry tells whose turn it is, or that it is a question to all four.
                let is_round = matches!(deal.game.phase, Phase::Kontra | Phase::Re);
                assert_eq!(open.first().map(|entry| entry.place), deal.turn().map(|turn| (!is_round).then_some(turn)));
                steps.push((real.entries(), format!("{:?} {open:?} {:?}", real.deal().view(), real.may())));
            });
            let hand = &whole.record().cards[8 * seat..8 * seat + 8];
            for (entries, told) in steps {
                let again = Real::restore(whole.game.rules, seat, hand, &entries).unwrap();
                assert_eq!((again.entries(), format!("{:?} {:?} {:?}", again.deal().view(), again.open(), again.may())), (entries, told));
            }
        }
    }

    #[test]
    fn what_cannot_be_is_an_error_here_too() {
        let hand: Vec<usize> = (0..8).collect();
        let error = |seat: usize, hand: &[usize], entries: &[Entry]| Real::restore(Rules::default(), seat, hand, entries).err();
        assert_eq!(error(4, &hand, &[]), Some("there is no seat 4".into()));
        for wrong in [&hand[1..], &[0, 1, 2, 3, 4, 5, 6, 6], &[0, 1, 2, 3, 4, 5, 6, 32], &[0, 1, 2, 3, 4, 5, 6, 7, 8], &[usize::MAX; 8], &[]] {
            assert_eq!(error(0, wrong, &[]), Some("these are not eight cards".into()), "{wrong:?}");
        }
        assert_eq!(error(0, &hand, &[entry(Some(0), PASS), entry(Some(2), PASS)]), Some("entry 1 cannot have been: turn".into()));
        assert_eq!(error(0, &hand, &[entry(Some(4), PASS)]), Some("there is no place 4".into()));
        assert_eq!(error(0, &hand, &[entry(None, engine::SIE + 1)]), Some("there is no move 60".into()));
        let mut real = kontra();
        assert_eq!(real.exchange(8, entry(None, PASS)), Err("there is no entry 8".into()));
        assert_eq!(real.exchange(usize::MAX, entry(None, PASS)), Err(format!("there is no entry {}", usize::MAX)));
        real.play(entry(None, PASS)).unwrap();
        // It is the turn of somebody whose cards nobody knows.
        assert!(real.mine().is_err() && real.deal().choices().is_empty() && real.deal().facts(card("EO"), true).is_none());
        // Whatever comes, in any order: it is taken or refused, and nothing else happens.
        let (mut rng, mut taken, mut exchanged) = (Rng(3), 0, 0);
        for _ in 0..200 {
            let mut deck: Vec<usize> = (0..32).collect();
            for at in (1..32).rev() {
                deck.swap(at, rng.below(at + 1));
            }
            let (rules, seat) = (if rng.below(2) == 0 { Rules::default() } else { everything() }, rng.below(4));
            let mut real = Real::begin(rules, seat, &deck[..8]).unwrap();
            for _ in 0..300 {
                let (open, before) = (real.open(), real.entries());
                let any = entry(Some(rng.below(5)).filter(|place| *place < 4), rng.below(engine::SIE + 1));
                let wanted = if rng.below(4) == 0 && !open.is_empty() { open[rng.below(open.len())] } else { any };
                if rng.below(8) == 0 && !before.is_empty() {
                    let refused = real.exchange(rng.below(before.len()), wanted).unwrap();
                    assert!(refused.is_none() || real.entries() == before);
                    exchanged += usize::from(refused.is_none() && real.entries() != before);
                    // The same as if it had been entered so from the first.
                    let again = Real::restore(rules, seat, &deck[..8], &real.entries()).unwrap();
                    assert_eq!((again.deal.view(), again.open()), (real.deal.view(), real.open()));
                } else {
                    let refused = real.play(wanted).unwrap();
                    assert_eq!((refused.is_none(), real.entries().len()), (open.contains(&wanted), before.len() + usize::from(refused.is_none())));
                    taken += usize::from(refused.is_none());
                }
            }
        }
        assert!(taken > 3_000 && exchanged > 50, "{taken} taken, {exchanged} exchanged");
    }

    /// Whoever enters a card waits for nothing. On a slow phone all of this takes some ten times as long.
    #[test]
    fn no_entry_takes_long() {
        let (mut longest, mut all, mut count) = (Duration::ZERO, Duration::ZERO, 0);
        for seed in 0..200 {
            let whole = recorded(seed);
            let seat = seed as usize % 4;
            let cards = whole.record().cards;
            let mut real = Real::begin(whole.game.rules, seat, &cards[8 * seat..8 * seat + 8]).unwrap();
            for (_, entry) in heard(&whole, seat) {
                let Some(entry) = entry else { continue };
                let once = |real: &Real| {
                    let mut real = Real::restore(whole.game.rules, seat, &cards[8 * seat..8 * seat + 8], &real.entries()).unwrap();
                    let start = Instant::now();
                    real.play(entry).unwrap();
                    let _ = (real.deal().view(), real.open(), real.may());
                    start.elapsed()
                };
                // Another program may take the processor away for a moment, but not three times.
                let time = (0..3).map(|_| once(&real)).min().unwrap();
                real.play(entry).unwrap();
                (longest, all, count) = (longest.max(time), all + time, count + 1);
            }
        }
        println!("{count} entries, {:?} on average and {longest:?} at most", all / count);
        assert!(longest < Duration::from_millis(50), "{longest:?}");
    }
}

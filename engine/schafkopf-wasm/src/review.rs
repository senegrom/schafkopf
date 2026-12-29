//! A deal that is over, looked at again by the person at one seat with all hands open, in the shapes of `web/src/lib/types.ts`. There is no review of
//! a deal that goes on: all that the page can ask then is `Deal`, which tells no more than the person knows.

use schafkopf_core::{self as engine, *};
use serde::Serialize;

use crate::deal::{in_order, Counted, Deal, Record};

/// A decision of the person where more than one move was open.
#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
pub struct Step {
    /// So many moves came before it.
    at: usize,
    kind: &'static str,
    trick: Option<usize>,
    #[serde(rename = "move")]
    action: usize,
}

/// What an open card comes to for the person's side with everybody at his best from there on, and what that pays the person.
#[derive(Clone, Copy, PartialEq, Debug, Serialize)]
pub struct Reached {
    card: Card,
    points: u32,
    all: bool,
    none: bool,
    paid: i32,
}

pub struct Review {
    /// The deal as it ended.
    over: Deal,
    steps: Vec<Step>,
}

impl Review {
    /// The review of a record, which is not taken for granted here either. It is an error while the deal goes on.
    pub fn of(rules: Rules, seat: usize, dealt: &[usize], moves: &[usize]) -> Result<Review, String> {
        let mut deal = Deal::restore(rules, seat, dealt, &[])?;
        let mut steps = vec![];
        for (at, action) in moves.iter().enumerate() {
            let step = decided(&deal).map(|(kind, trick)| Step { at, kind, trick, action: *action });
            deal.play(*action)?;
            steps.extend(step);
        }
        if deal.turn().is_some() {
            return Err("the deal is not over".into());
        }
        Ok(Review { over: deal, steps })
    }

    pub fn steps(&self) -> &[Step] {
        &self.steps
    }

    fn step(&self, step: usize) -> Result<Step, String> {
        self.steps.get(step).copied().ok_or_else(|| format!("there is no step {step}"))
    }

    /// The deal as it stood before this step, for the person who knew no more then.
    pub fn at(&self, step: usize) -> Result<Deal, String> {
        let Step { at, .. } = self.step(step)?;
        let Record { cards, moves } = self.over.record();
        Deal::restore(self.over.game.rules, self.over.seat, &cards, &moves[..at])
    }

    /// The four hands by place, as each would have lain before its player.
    pub fn hands(&self, step: usize) -> Result<[Vec<Card>; 4], String> {
        let deal = self.at(step)?;
        Ok(deal.by_place(deal.game.hands).map(|hand| in_order(hand, deal.order())))
    }

    /// What each place had taken.
    pub fn points(&self, step: usize) -> Result<[u32; 4], String> {
        let deal = self.at(step)?;
        Ok(deal.by_place(deal.game.taken))
    }

    /// The trick of this card as it ended, and none for a word.
    pub fn after(&self, step: usize) -> Result<Option<Counted>, String> {
        let trick = self.step(step)?.trick;
        Ok(trick.map(|trick| self.over.tricks()[trick]))
    }

    /// None for a word, and where it takes more than so many positions (`open::reached`).
    pub fn reached(&self, step: usize, most: u32) -> Result<Option<Vec<Reached>>, String> {
        let Deal { game, seat, .. } = self.at(step)?;
        let ours = game.declares(seat);
        let of_the_side = |engine::open::Reached { card, points, tricks }| {
            let (all, none) = if ours { (tricks == 8, tricks == 0) } else { (tricks == 0, tricks == 8) };
            // It is paid with every Kontra and Re of the deal, also where one was said only after this card.
            Reached { card, points: if ours { points } else { 120 - points }, all, none, paid: self.over.game.paid(seat, points, tricks) }
        };
        Ok(open::reached(&game, most).map(|all| all.into_iter().map(of_the_side).collect()))
    }
}

/// What the person decides now, and in which trick, if there is a choice. Klopfen is no part of a review: the page does not play it.
fn decided(deal: &Deal) -> Option<(&'static str, Option<usize>)> {
    let kind = match deal.game.phase {
        Phase::Say => "say",
        Phase::Name => "name",
        Phase::Kontra => "kontra",
        Phase::Re => "re",
        Phase::Tout => "tout",
        Phase::Play => "card",
        Phase::Knock | Phase::Over => return None,
    };
    let has_choice = deal.game.turn == deal.seat && deal.game.legal().count_ones() > 1;
    has_choice.then(|| (kind, (kind == "card").then_some(deal.game.trick)))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::deal::tests::{everything, names, next, set, table};
    use crate::deal::{Facts, Question, Strength, View};

    /// All that a deal tells the person while it goes on.
    type Told = (View, Vec<usize>, [Option<Question>; 4], Vec<Option<Facts>>, Vec<Strength>, Vec<Result<usize, String>>);
    fn told(deal: &Deal) -> Told {
        let facts = (0..32).map(|card| deal.facts(card)).collect();
        let strength = (0..NAMES).map(|name| deal.strength(name).unwrap()).collect();
        // Whatever a network likes best of what is open.
        let choices = deal.choices();
        let counted = (0..choices.len()).map(|at| deal.counted(&choices[at..], None)).collect();
        (deal.view(), choices, [deal.question().ok(), deal.if_yes(), deal.before_yes(), deal.before_lead()], facts, strength, counted)
    }

    fn refused(rules: Rules, seat: usize, cards: &[usize], moves: &[usize]) -> Option<String> {
        Review::of(rules, seat, cards, moves).err()
    }

    /// Whole deals, in which the person has another seat by turns. Each is shown before every move, with that move.
    fn played(deals: u64, mut look: impl FnMut(&Deal, usize)) -> Vec<Deal> {
        let mut whole = |seed: u64| {
            let rules = if seed.is_multiple_of(2) { Rules::default() } else { everything() };
            let (mut deal, mut rng) = (Deal::fresh(rules, seed as usize / 2 % 4, seed).unwrap(), Rng(seed));
            while deal.turn().is_some() {
                let action = next(&deal, &mut rng);
                look(&deal, action);
                deal.play(action).unwrap();
            }
            deal
        };
        (0..deals).map(&mut whole).collect()
    }

    /// While a deal goes on the page is told no more than the person knows, and a review has all hands open.
    #[test]
    fn there_is_a_review_of_whole_deals_and_of_no_beginning_of_one() {
        let mut beginnings = 0;
        for deal in played(200, |_, _| {}) {
            let Record { cards, moves } = deal.record();
            for many in 0..moves.len() {
                assert_eq!(refused(deal.game.rules, deal.seat, &cards, &moves[..many]), Some("the deal is not over".into()), "{many} of {moves:?}");
                beginnings += 1;
            }
            assert_eq!(refused(deal.game.rules, deal.seat, &cards, &moves), None);
        }
        assert!(beginnings > 5_000, "{beginnings} beginnings");
    }

    /// What the person had before him at a decision: the cards that were dealt, what was asked and what he did, after how many moves and in which
    /// trick; all that the deal told him then; and what it tells nobody while it goes on, the four hands by place and what each had taken.
    struct Then {
        cards: Vec<usize>,
        step: Step,
        asked: String,
        told: Told,
        hands: [Vec<Card>; 4],
        taken: [u32; 4],
    }

    #[test]
    fn at_every_step_the_deal_is_the_one_that_the_person_had_before_him() {
        let (mut then, mut words, mut plays) = (vec![], 0, 0);
        let deals = played(200, |deal, action| {
            let game = &deal.game;
            if deal.turn() != Some(0) || game.phase == Phase::Knock || game.legal().count_ones() < 2 {
                return;
            }
            let (Record { cards, moves }, is_card) = (deal.record(), game.phase == Phase::Play);
            let seen_from = |place: usize| Deal::restore(game.rules, (deal.seat + place) % 4, &cards, &moves).unwrap().view().hand;
            let step = Step { at: moves.len(), kind: "card", trick: is_card.then_some(game.trick), action };
            let (hands, asked) = ([0, 1, 2, 3].map(seen_from), format!("{:?}", game.phase).to_lowercase());
            then.push(Then { cards, step, asked, told: told(deal), hands, taken: deal.by_place(game.taken) });
        });
        for deal in deals {
            let Record { cards, moves } = deal.record();
            let review = Review::of(deal.game.rules, deal.seat, &cards, &moves).unwrap();
            let decided: Vec<&Then> = then.iter().filter(|then| then.cards == cards).collect();
            assert_eq!(review.steps().len(), decided.len(), "every choice is a step in {moves:?}");
            for (step, then) in decided.into_iter().enumerate() {
                let (now, is_card) = (review.steps()[step], then.asked == "play");
                assert_eq!(Step { kind: "card", ..now }, then.step, "step {step} of {moves:?}");
                assert_eq!(now.kind, if is_card { "card" } else { then.asked.as_str() });
                assert!(told(&review.at(step).unwrap()) == then.told, "step {step} of {moves:?}");
                assert_eq!((review.hands(step), review.points(step)), (Ok(then.hands.clone()), Ok(then.taken)));
                assert_eq!(review.after(step), Ok(now.trick.map(|trick| deal.tricks()[trick])));
                assert!(is_card || review.reached(step, 20_000_000) == Ok(None), "a word comes to nothing");
                words += u32::from(!is_card);
                plays += u32::from(is_card);
            }
        }
        assert!(words > 200 && plays > 400, "{words} words and {plays} cards");
    }

    /// Seat 0 plays with the Gras-Sau, which seat 1 has. It has led the Gras-Ober as seat 3 says Kontra, who wins with seat 2.
    fn twelve(seat: usize) -> Review {
        let hands = ["GO SO EU HU H9 E10 E7 G8", "H7 HK EA E8 GA G7 SK S7", "HA EK E9 GK G9 SA S10 S8", "EO HO GU SU H10 H8 G10 S9"];
        let cards = |names: &str| names.split(' ').map(|name| set(name).trailing_zeros() as usize).collect::<Vec<_>>();
        let words =
            [&[PLAY, PASS, PASS, PASS, NAME + 1, PASS, PASS, PASS, PASS][..], &cards("GO"), &[PASS, PASS, PASS, KONTRA, PASS, PASS, PASS, PASS]]
                .concat();
        let moves = [words, cards("H7 HA EO G10 G8 GA G9 HK S10 HO H9 S9 HU SK S8 EU EA E9 H8 SO G7 EK SU E10 E8 SA H10 GU E7 S7 GK")].concat();
        Review::of(Rules::default(), seat, &table(hands), &moves).unwrap()
    }

    /// These numbers were counted by another program, which shares nothing with this one.
    #[test]
    fn the_twelfth_deal_comes_to_what_was_counted_before() {
        let review = twelve(3);
        let counted = |step: usize| {
            let mut all = review.reached(step, 20_000_000).unwrap()?;
            all.sort_by_key(|reached| std::cmp::Reverse((reached.points, reached.card)));
            Some(all.iter().map(|reached| format!("{} {}", names(&[reached.card]), reached.points)).collect::<Vec<_>>().join(", "))
        };
        assert_eq!(
            (0..review.steps().len()).map(|step| (review.steps()[step].kind, counted(step).unwrap_or_default())).collect::<Vec<_>>(),
            [
                ("say", ""),
                ("kontra", ""),
                ("kontra", ""),
                ("card", "EO 67, H8 60, SU 58, GU 58, H10 50, HO 50"),
                ("card", "G10 67, S9 65, HO 64, SU 61, H8 61, GU 61, H10 53"),
                ("card", "HO 69, SU 66, GU 66, H10 58, H8 52"),
                ("card", "SU 69, S9 69, H8 69, GU 69, H10 61"),
                ("card", "SU 71, H8 71, GU 71, H10 63"),
                ("card", "SU 71, GU 71, H10 63"),
                ("card", "H10 71, GU 71"),
            ]
            .map(|(kind, all)| (kind, all.to_string()))
        );
    }

    /// What comes after the last decision of a deal is forced. So the card that was played there comes to what the deal has come to, by its bill for
    /// whoever played it.
    #[test]
    fn the_last_card_with_a_choice_comes_to_how_the_deal_has_ended() {
        let (mut ends, mut whole, mut none) = (0, 0, 0);
        for deal in played(3_000, |_, _| {}) {
            let (Record { cards, moves }, game) = (deal.record(), &deal.game);
            let reviews = [0, 1, 2, 3].map(|seat| Review::of(game.rules, seat, &cards, &moves).unwrap());
            let last = reviews.iter().filter(|review| review.steps().last().is_some_and(|step| step.kind == "card"));
            let Some(review) = last.max_by_key(|review| review.steps().last().map(|step| step.at)) else { continue };
            let (seat, step) = (review.over.seat, review.steps().len() - 1);
            let reached = review.reached(step, 100_000).unwrap().unwrap();
            let Reached { points, all, none: has_none, paid, .. } =
                *reached.iter().find(|reached| usize::from(reached.card) == review.steps()[step].action).expect("it was open");
            let (bill, side) = (game.bill().unwrap(), usize::from(!game.declares(seat)));
            assert_eq!(
                (points, all, has_none, paid),
                (bill.points[side], bill.tricks[side] == 8, bill.tricks[side] == 0, bill.paid[seat]),
                "{moves:?}"
            );
            ends += 1;
            whole += u32::from(all);
            none += u32::from(has_none);
        }
        assert!(ends > 1_500 && whole > 10 && none > 10, "{ends} ends, {whole} with all tricks and {none} without one");
    }

    /// The first card of the twelfth deal, for the one who led it: the Kontra that came after it is paid as well.
    #[test]
    fn a_kontra_that_came_later_doubles_what_a_card_pays() {
        let review = twelve(0);
        let step = review.steps().iter().position(|step| step.kind == "card").unwrap();
        let reached = review.reached(step, 20_000_000).unwrap().unwrap();
        let first = reached.iter().find(|reached| names(&[reached.card]) == "GO").unwrap();
        assert_eq!((review.at(step).unwrap().game.stake(), first.points, first.paid), (1, 120 - 67, -40));
    }

    /// Seven trumps from the highest down and the Herz-Sau, which only the Schellen-Unter is above: a Tout is won by every card but her.
    #[test]
    fn all_tricks_and_none_are_told_by_either_side() {
        let hands = ["EO GO HO SO EU GU HU HA", "", "", ""];
        let mut deal = Deal::restore(Rules::default(), 0, &table(hands), &[PLAY, PASS, PASS, PASS, NAME + 21]).unwrap();
        while deal.turn().is_some() {
            deal.play(deal.game.legal().trailing_zeros() as usize).unwrap();
        }
        let Record { cards, moves } = deal.record();
        let first = |seat: usize| {
            let review = Review::of(Rules::default(), seat, &cards, &moves).unwrap();
            let step = review.steps().iter().position(|step| step.kind == "card").unwrap();
            review.reached(step, 20_000_000).unwrap().unwrap()
        };
        for reached in first(0) {
            let is_won = names(&[reached.card]) != "HA";
            assert_eq!((reached.all, reached.none, reached.paid), (is_won, false, if is_won { 720 } else { -720 }), "{reached:?}");
            assert_eq!(reached.points == 120, is_won);
        }
        assert!(first(1).iter().all(|reached| (reached.points, reached.all, reached.none, reached.paid) == (0, false, true, -240)));
    }

    #[test]
    fn what_cannot_be_is_an_error_here_too() {
        let review = twelve(3);
        let Record { cards, moves } = review.over.record();
        assert_eq!(refused(Rules::default(), 4, &cards, &moves), Some("there is no seat 4".into()));
        assert_eq!(refused(Rules::default(), 3, &cards[1..], &moves), Some("these are not the 32 cards".into()));
        assert_eq!(refused(Rules::default(), 3, &cards, &[&moves[..], &[PASS]].concat()), Some("move 32 is not open".into()));
        let beyond = review.steps().len();
        let no_step = format!("there is no step {beyond}");
        assert_eq!(review.at(beyond).err().as_ref(), Some(&no_step));
        assert_eq!((review.hands(beyond).err(), review.points(beyond).err()), (Some(no_step.clone()), Some(no_step.clone())));
        assert_eq!((review.after(beyond).err(), review.reached(beyond, 1).err()), (Some(no_step.clone()), Some(no_step)));
        // Nothing was to be decided in a Sie, and one word in a deal that was thrown in.
        let sie = Review::of(Rules::default(), 2, &table(["", "EO GO HO SO EU GU HU SU", "", ""]), &[]).unwrap();
        assert_eq!(sie.steps(), []);
        let thrown = Review::of(Rules::default(), 2, &cards, &[PASS; 4]).unwrap();
        assert_eq!(thrown.steps(), [Step { at: 2, kind: "say", trick: None, action: PASS }]);
        assert_eq!((thrown.after(0), thrown.reached(0, 1), thrown.points(0)), (Ok(None), Ok(None), Ok([0; 4])));
    }
}

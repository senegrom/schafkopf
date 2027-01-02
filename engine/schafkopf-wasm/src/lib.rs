//! The engine in the browser. One object is one deal, or the review of one that is over, or a deal with real cards, and `web/src/lib/types.ts` says what
//! each function takes and gives. Whatever comes from the page is tested before the engine sees it: the engine asserts, and a panic leaves the module
//! useless.

mod deal;
mod price;
mod real;
mod review;

use deal::Agreed;
use serde::Serialize;
use serde_wasm_bindgen::{from_value, Serializer};
use wasm_bindgen::prelude::*;

#[wasm_bindgen]
pub struct Deal(deal::Deal);

#[wasm_bindgen]
impl Deal {
    pub fn fresh(rules: JsValue, seat: f64, high: f64, low: f64) -> Result<Deal, JsError> {
        let seed = (whole(high)? as u64) << 32 | whole(low)? as u64;
        told(deal::Deal::fresh(from_value::<Agreed>(rules)?.into(), whole(seat)?, seed)).map(Deal)
    }

    pub fn restore(rules: JsValue, seat: f64, cards: JsValue, moves: JsValue) -> Result<Deal, JsError> {
        let (cards, moves): (Vec<usize>, Vec<usize>) = (from_value(cards)?, from_value(moves)?);
        told(deal::Deal::restore(from_value::<Agreed>(rules)?.into(), whole(seat)?, &cards, &moves)).map(Deal)
    }

    pub fn record(&self) -> Result<JsValue, JsError> {
        js(&self.0.record())
    }

    pub fn view(&self) -> Result<JsValue, JsError> {
        js(&self.0.view())
    }

    pub fn choices(&self) -> Result<JsValue, JsError> {
        js(&self.0.choices())
    }

    pub fn why(&self, action: f64) -> Result<JsValue, JsError> {
        js(&self.0.why(whole(action)?))
    }

    pub fn sorted(&self, game: f64) -> Result<JsValue, JsError> {
        js(&told(self.0.sorted(whole(game)?))?)
    }

    pub fn turn(&self) -> i32 {
        self.0.turn().map_or(-1, |place| place as i32)
    }

    pub fn plain(&self, random: f64) -> Result<usize, JsError> {
        told(self.0.plain(random.to_bits()))
    }

    pub fn play(&mut self, action: f64) -> Result<(), JsError> {
        told(self.0.play(whole(action)?))
    }

    pub fn bill(&self) -> Result<JsValue, JsError> {
        js(&self.0.bill())
    }

    pub fn question(&self) -> Result<JsValue, JsError> {
        js(&told(self.0.question())?)
    }

    #[wasm_bindgen(js_name = ifYes)]
    pub fn if_yes(&self) -> Result<JsValue, JsError> {
        js(&self.0.if_yes())
    }

    #[wasm_bindgen(js_name = ifNo)]
    pub fn if_no(&self) -> Result<JsValue, JsError> {
        js(&self.0.if_no())
    }

    #[wasm_bindgen(js_name = isThin)]
    pub fn is_thin(&self) -> bool {
        self.0.is_thin()
    }

    #[wasm_bindgen(js_name = beforeYes)]
    pub fn before_yes(&self) -> Result<JsValue, JsError> {
        js(&self.0.before_yes())
    }

    #[wasm_bindgen(js_name = beforeLead)]
    pub fn before_lead(&self) -> Result<JsValue, JsError> {
        js(&self.0.before_lead())
    }

    pub fn facts(&self, card: f64, counts: Option<bool>) -> Result<JsValue, JsError> {
        js(&self.0.facts(whole(card)?, counts.unwrap_or(false)))
    }

    pub fn tally(&self) -> Result<JsValue, JsError> {
        js(&self.0.tally())
    }

    pub fn strength(&self, game: f64) -> Result<JsValue, JsError> {
        js(&told(self.0.strength(whole(game)?))?)
    }

    pub fn counted(&self, order: JsValue, hands: Option<Vec<f32>>) -> Result<usize, JsError> {
        told(self.0.counted(&from_value::<Vec<usize>>(order)?, hands.as_deref()))
    }

    pub fn position(&self) -> Result<JsValue, JsError> {
        js(&self.0.position())
    }

    pub fn best(&self, order: JsValue, hands: Option<Vec<f32>>) -> Result<JsValue, JsError> {
        js(&told(self.0.best(&from_value::<Vec<usize>>(order)?, hands.as_deref()))?)
    }

    pub fn apart(&self, order: JsValue, hands: Option<Vec<f32>>) -> Result<JsValue, JsError> {
        js(&told(self.0.apart(&from_value::<Vec<usize>>(order)?, hands.as_deref()))?)
    }

    #[wasm_bindgen(js_name = onlyIf)]
    pub fn only_if(&self, card: f64, beside: f64, hands: Option<Vec<f32>>) -> Result<JsValue, JsError> {
        js(&told(self.0.only_if(whole(card)?, whole(beside)?, hands.as_deref()))?)
    }

    pub fn corrected(&self, action: f64) -> Result<usize, JsError> {
        Ok(self.0.corrected(whole(action)?))
    }
}

#[wasm_bindgen]
pub struct Real(real::Real);

#[wasm_bindgen]
impl Real {
    pub fn begin(rules: JsValue, seat: f64, hand: JsValue) -> Result<Real, JsError> {
        told(real::Real::begin(from_value::<Agreed>(rules)?.into(), whole(seat)?, &from_value::<Vec<usize>>(hand)?)).map(Real)
    }

    pub fn restore(rules: JsValue, seat: f64, hand: JsValue, entries: JsValue) -> Result<Real, JsError> {
        let (hand, entries): (Vec<usize>, Vec<real::Entry>) = (from_value(hand)?, from_value(entries)?);
        told(real::Real::restore(from_value::<Agreed>(rules)?.into(), whole(seat)?, &hand, &entries)).map(Real)
    }

    pub fn entries(&self) -> Result<JsValue, JsError> {
        js(&self.0.entries())
    }

    pub fn open(&self) -> Result<JsValue, JsError> {
        js(&self.0.open())
    }

    pub fn play(&mut self, entry: JsValue) -> Result<JsValue, JsError> {
        js(&told(self.0.play(from_value(entry)?))?)
    }

    pub fn exchange(&mut self, at: f64, entry: JsValue) -> Result<JsValue, JsError> {
        js(&told(self.0.exchange(whole(at)?, from_value(entry)?))?)
    }

    pub fn may(&self) -> Result<JsValue, JsError> {
        js(&self.0.may())
    }

    pub fn record(&self) -> Result<JsValue, JsError> {
        js(&self.0.record())
    }

    #[wasm_bindgen(js_name = soFar)]
    pub fn so_far(&self) -> Result<JsValue, JsError> {
        js(&self.0.so_far())
    }

    pub fn view(&self) -> Result<JsValue, JsError> {
        js(&self.0.deal().view())
    }

    pub fn choices(&self) -> Result<JsValue, JsError> {
        js(&self.0.deal().choices())
    }

    pub fn why(&self, action: f64) -> Result<JsValue, JsError> {
        js(&self.0.deal().why(whole(action)?))
    }

    pub fn sorted(&self, game: f64) -> Result<JsValue, JsError> {
        js(&told(self.0.deal().sorted(whole(game)?))?)
    }

    pub fn bill(&self) -> Result<JsValue, JsError> {
        js(&self.0.deal().bill())
    }

    pub fn facts(&self, card: f64, counts: Option<bool>) -> Result<JsValue, JsError> {
        js(&self.0.deal().facts(whole(card)?, counts.unwrap_or(false)))
    }

    pub fn tally(&self) -> Result<JsValue, JsError> {
        js(&self.0.deal().tally())
    }

    pub fn strength(&self, game: f64) -> Result<JsValue, JsError> {
        js(&told(self.0.deal().strength(whole(game)?))?)
    }

    pub fn question(&self) -> Result<JsValue, JsError> {
        js(&told(self.0.mine().and_then(deal::Deal::question))?)
    }

    #[wasm_bindgen(js_name = ifYes)]
    pub fn if_yes(&self) -> Result<JsValue, JsError> {
        js(&self.0.mine().ok().and_then(deal::Deal::if_yes))
    }

    #[wasm_bindgen(js_name = ifNo)]
    pub fn if_no(&self) -> Result<JsValue, JsError> {
        js(&self.0.mine().ok().and_then(deal::Deal::if_no))
    }

    #[wasm_bindgen(js_name = beforeYes)]
    pub fn before_yes(&self) -> Result<JsValue, JsError> {
        js(&self.0.mine().ok().and_then(deal::Deal::before_yes))
    }

    #[wasm_bindgen(js_name = beforeLead)]
    pub fn before_lead(&self) -> Result<JsValue, JsError> {
        js(&self.0.mine().ok().and_then(deal::Deal::before_lead))
    }

    pub fn counted(&self, order: JsValue, hands: Option<Vec<f32>>) -> Result<usize, JsError> {
        let order: Vec<usize> = from_value(order)?;
        told(self.0.mine().and_then(|deal| deal.counted(&order, hands.as_deref())))
    }

    pub fn position(&self) -> Result<JsValue, JsError> {
        js(&self.0.mine().ok().and_then(deal::Deal::position))
    }

    pub fn best(&self, order: JsValue, hands: Option<Vec<f32>>) -> Result<JsValue, JsError> {
        let order: Vec<usize> = from_value(order)?;
        js(&told(self.0.mine().and_then(|deal| deal.best(&order, hands.as_deref())))?)
    }
}

#[wasm_bindgen]
pub struct Review(review::Review);

#[wasm_bindgen]
impl Review {
    pub fn of(rules: JsValue, seat: f64, cards: JsValue, moves: JsValue) -> Result<Review, JsError> {
        let (cards, moves): (Vec<usize>, Vec<usize>) = (from_value(cards)?, from_value(moves)?);
        told(review::Review::of(from_value::<Agreed>(rules)?.into(), whole(seat)?, &cards, &moves)).map(Review)
    }

    pub fn real(rules: JsValue, seat: f64, hand: JsValue, entries: JsValue) -> Result<Review, JsError> {
        let (hand, entries): (Vec<usize>, Vec<real::Entry>) = (from_value(hand)?, from_value(entries)?);
        told(review::Review::real(from_value::<Agreed>(rules)?.into(), whole(seat)?, &hand, &entries)).map(Review)
    }

    pub fn view(&self) -> Result<JsValue, JsError> {
        js(&self.0.view())
    }

    pub fn bill(&self) -> Result<JsValue, JsError> {
        js(&self.0.bill())
    }

    #[wasm_bindgen(js_name = isOpen)]
    pub fn is_open(&self) -> bool {
        self.0.is_open()
    }

    pub fn partners(&self) -> Result<JsValue, JsError> {
        js(&self.0.partners())
    }

    pub fn steps(&self) -> Result<JsValue, JsError> {
        js(&self.0.steps())
    }

    pub fn at(&self, step: f64) -> Result<Deal, JsError> {
        told(self.0.at(whole(step)?)).map(Deal)
    }

    pub fn hands(&self, step: f64) -> Result<JsValue, JsError> {
        js(&told(self.0.hands(whole(step)?))?)
    }

    pub fn closed(&self, step: f64) -> Result<JsValue, JsError> {
        js(&told(self.0.closed_cards(whole(step)?))?)
    }

    pub fn points(&self, step: f64) -> Result<JsValue, JsError> {
        js(&told(self.0.points(whole(step)?))?)
    }

    pub fn after(&self, step: f64) -> Result<JsValue, JsError> {
        js(&told(self.0.after(whole(step)?))?)
    }

    pub fn reached(&self, step: f64, most: f64) -> Result<JsValue, JsError> {
        js(&told(self.0.reached(whole(step)?, whole(most)? as u32))?)
    }
}

/// What a game with real cards costs, as far as it has been told.
#[wasm_bindgen]
pub fn price(rules: JsValue, game: JsValue) -> Result<JsValue, JsError> {
    js(&told(price::price(from_value::<Agreed>(rules)?.into(), from_value(game)?))?)
}

/// A number from the page. Taken as a `usize`, one that is missing would arrive as 0, and that is a card.
fn whole(number: f64) -> Result<usize, JsError> {
    let whole = number as usize;
    if whole as f64 != number {
        return Err(JsError::new(&format!("{number} is no whole number")));
    }
    Ok(whole)
}

fn told<T>(result: Result<T, String>) -> Result<T, JsError> {
    result.map_err(|text| JsError::new(&text))
}

/// Plain objects and lists, with null for nothing.
fn js(value: &impl Serialize) -> Result<JsValue, JsError> {
    Ok(value.serialize(&Serializer::new().serialize_missing_as_null(true).serialize_maps_as_objects(true))?)
}

//! What stands behind a tip while a deal goes on: what a card does, what a hand is, and which game its holder would name. Nothing has a part in it
//! that he cannot know himself (R38).
//!
//! A trick belongs to a side. So it is safe if nobody who may be against him can still be above it, and his own partner takes nothing away by taking
//! it over. A trick may be called open here where a deeper look would find it safe, and never the other way round.

use crate::cards::*;
use crate::game::*;
use crate::rules::*;
use crate::tally::Known;

/// How the trick would stand with a card.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum About {
    /// The called Sau has to come, which somebody else holds (R35); or added to a trick that would be his side's: she still has to, from the other side, and takes it.
    Comes,
    /// Led: nobody can be above.
    Safe,
    /// Led: a trump, and higher ones are out.
    Higher,
    /// Led: somebody surely has none of its suit, as he has shown or as the others are all gone, and can have a trump.
    Ruffed,
    /// Led: a plain card, and a higher one of its suit is out; of one that is worth nothing only where there is nothing else to say.
    Under,
    /// Led: the highest that is left of its suit. Who can trump it stands with it only by all that can be concluded.
    Top,
    /// It takes the trick, and nobody can be above; or somebody can.
    Takes,
    Open,
    /// It does not take the trick, which is not known to be his own side's.
    Misses,
    /// His own side has the trick and keeps it, and nobody can be above; or somebody can.
    Ours,
    OursOpen,
    /// It takes the trick from his own side and makes it no safer: nobody can be above, or somebody can as before.
    Robs,
}

/// What else the card does. The suit or the points that this is about stand with it.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Does {
    /// Leads the suit of the called Sau against whoever called her.
    Seeks(u8),
    /// Leads trump, of which others still have some.
    Draws,
    /// Leads low from the called Sau (R34).
    Runs(u8),
    /// Adds so much to a trick that is his own side's already.
    Smears(u8),
    /// Adds so much to a trick that the others have for certain, or that he leads to the Sau he seeks.
    Gives(u8),
    /// Adds so much to a trick that may still be his own side's, for all he can know.
    Adds(u8),
    /// Is the lowest of several that surely take the trick.
    Lowest,
    /// Has the fewest points of all that may go, no lower card has as few, and it does not take the trick. Of one that is his own side's for certain this is
    /// not said, as no points are lost there.
    Least,
    /// Is his last of a plain suit, led or thrown away while there is a trick left in which that counts.
    Frees(u8),
    /// Leads a plain suit that nobody has led yet.
    Fresh(u8),
}
/// From so many points on it is worth a word where they go.
const FAT: u8 = 4;

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Facts {
    pub about: Option<About>,
    /// The seats that this speaks of, in the order in which they play: who can be above; or, if the card does not take the trick, who can still take it
    /// from the others or, where he cannot know whose it is, from whoever has it; or who can take it back from the called Sau that has to come.
    pub who: Vec<usize>,
    /// How many higher trumps are out, or the highest card of its suit that is, if it speaks of them; or the called Sau that still has to come to a trick.
    pub count: u32,
    pub over: Option<Card>,
    /// Whether his own side has the trick before this card; none if he cannot know it, or leads.
    pub ours: Option<bool>,
    /// What the trick is worth with this card.
    pub there: u32,
    /// The first two that apply, in the order of `Does`.
    pub does: Vec<Does>,
}

/// What this card does if the seat to move plays it; none if it may not.
pub fn of_card(game: &Game, card: Card) -> Option<Facts> {
    facts_of(game, card, None)
}

/// The same with all that the seat to move can conclude: then a trick is called open only if there is a deal that fits in which somebody goes over it.
pub fn of_card_known(game: &Game, card: Card, known: &Known) -> Option<Facts> {
    facts_of(game, card, Some(known))
}

fn facts_of(game: &Game, card: Card, known: Option<&Known>) -> Option<Facts> {
    let open = if game.phase == Phase::Play { game.legal() as u32 } else { 0 };
    if cards(open).all(|other| other != card) {
        return None;
    }
    let look = Look { game, contract: game.contract?, seat: game.turn, known };
    let (mut about, who, count) = look.stands(card);
    // It is a plain one from the middle of a suit that was led before.
    let is_silent = about.is_none() && look.leading(card, about).iter().all(|(applies, _)| !applies);
    let mut over = if is_silent || about == Some(About::Under) { look.over(card) } else { None };
    if over.is_some() {
        about = Some(About::Under);
    }
    if about == Some(About::Comes) && game.on_table > 0 {
        over = game.called();
    }
    let ours = game.best().and_then(|(holder, _)| look.same_side(holder));
    let there = game.tricks[game.trick].cards.iter().flatten().chain([&card]).map(|card| u32::from(points(*card))).sum();
    let facts = Facts { about, who, count, over, ours, there, does: vec![] };
    let all = if game.on_table == 0 { look.leading(card, about) } else { look.following(card, &facts, open) };
    let does = all.into_iter().filter(|(applies, _)| *applies).map(|(_, does)| does).take(2).collect();
    Some(Facts { does, ..facts })
}

/// The trick on the table as the seat to move sees it.
struct Look<'a> {
    game: &'a Game,
    contract: Contract,
    seat: usize,
    /// All that this seat can conclude, where somebody asks for that.
    known: Option<&'a Known>,
}

impl Look<'_> {
    fn may_hold(&self, other: usize) -> u32 {
        self.known.map_or_else(|| self.game.may_hold(self.seat, other), |known| known.may_hold(other))
    }

    fn same_side(&self, other: usize) -> Option<bool> {
        self.known.map_or_else(|| self.game.same_side(self.seat, other), |known| known.same_side(other))
    }

    fn unseen(&self) -> u32 {
        !self.game.played & !self.game.hands[self.seat]
    }

    /// What has to follow the first card of the trick, if this one is the next.
    fn led(&self, card: Card) -> u32 {
        let trick = &self.game.tricks[self.game.trick];
        self.contract.group(trick.cards[trick.leader].unwrap_or(card))
    }

    /// All that takes a trick from this card.
    fn above(&self, card: Card) -> u32 {
        let counts = self.contract.trumps() | self.led(card);
        cards(counts).filter(|other| self.contract.power(*other) > self.contract.power(card)).map(bit).sum()
    }

    /// The cards that this seat may hold and could play now, if he is `with` him, or against him, or either. Whoever still has a card of the suit that is
    /// led cannot trump it.
    fn could_play(&self, other: usize, led: u32, with: Option<bool>) -> u32 {
        let (game, may) = (self.game, self.game.may_hold(self.seat, other));
        let Some(sau) = game.called().filter(|sau| led & bit(*sau) != 0) else { return may };
        if let (Some(with), None) = (with, game.same_side(self.seat, other)) {
            // The sides hang on who has the called Sau. As long as one does not know that, her suit is led for the first time, and she has to come (R35).
            let has_her = with == game.declares(self.seat);
            return if has_her { may & bit(sau) } else { may & !bit(sau) };
        }
        let has_played = |set: u32| game.tricks.iter().filter_map(|trick| trick.cards[other]).any(|card| set & bit(card) != 0);
        // One knows it of the called Sau's holder, if one knows him, and of whoever called her: he had one (R11).
        let has_her = game.known_partner(self.seat) == Some(other) && !has_played(bit(sau));
        if has_her || game.declarer == Some(other) && !has_played(led) {
            may & led
        } else {
            may
        }
    }

    /// Who of those that still play can be above, and with which of these cards: all but whoever is known to be with him, or to be against him, or all.
    fn can_be_above(&self, but: Option<bool>, led: u32, above: u32) -> Vec<(usize, u32)> {
        let later = (1..4 - self.game.on_table).map(|step| (self.seat + step) % 4);
        // Whose side is not known may be on either, and is taken here to be on the one that is asked for.
        let those = later.filter(|other| but.is_none() || self.same_side(*other) != but);
        let could = |other: usize, with: Option<bool>| match self.known {
            Some(known) => known.could_play(other, led, above, with),
            None => self.could_play(other, led, with) & above,
        };
        those.map(|other| (other, could(other, but.map(|but| !but)))).filter(|(_, cards)| *cards != 0).collect()
    }

    /// How the trick would stand with this card, and the seats and the number of trumps that this speaks of.
    fn stands(&self, card: Card) -> (Option<About>, Vec<usize>, u32) {
        let (game, led, above) = (self.game, self.led(card), self.above(card));
        let after = self.can_be_above(Some(true), led, above);
        let seats = |those: Vec<(usize, u32)>| those.into_iter().map(|(other, _)| other).collect::<Vec<_>>();
        if let Some((holder, to_beat)) = game.best() {
            let (ours, before) = (self.same_side(holder), self.can_be_above(Some(true), led, to_beat));
            // What goes over the trick if this card lies there too, and it is his side's then.
            let over = if to_beat & bit(card) != 0 { above } else { to_beat };
            let has_it = to_beat & bit(card) != 0 || ours == Some(true);
            let comes = self.known.and_then(|known| known.sau_to_come(led));
            if let Some(sau) = comes.filter(|sau| has_it && over & bit(*sau) != 0) {
                return (Some(About::Comes), seats(self.can_be_above(Some(false), led, self.above(sau))), 0);
            }
            let (about, who) = match (to_beat & bit(card) != 0, ours == Some(true)) {
                (true, true) if after == before => (About::Robs, after),
                (true, _) if after.is_empty() => (About::Takes, vec![]),
                (true, _) => (About::Open, after),
                (false, false) => (About::Misses, self.can_be_above(ours, led, to_beat)),
                (false, true) if before.is_empty() => (About::Ours, vec![]),
                (false, true) => (About::OursOpen, before),
            };
            return (Some(about), seats(who), 0);
        }
        if self.makes_the_sau_come(card) {
            return (Some(About::Comes), vec![], 0);
        }
        if after.is_empty() {
            return (Some(About::Safe), vec![], 0);
        }
        if self.contract.trumps() & bit(card) != 0 {
            return (Some(About::Higher), vec![], (above & self.unseen()).count_ones());
        }
        // Once he holds all that is left of it nobody else has any.
        let is_last = self.unseen() & led == 0;
        let void: Vec<(usize, u32)> = after.iter().copied().filter(|(other, _)| is_last || self.is_free(*other, led)).collect();
        if !void.is_empty() {
            return (Some(About::Ruffed), seats(void), 0);
        }
        if points(card) >= FAT && self.over(card).is_some() {
            return (Some(About::Under), vec![], 0);
        }
        // His own hand counts as well: with the Sau in it the Zehn is not the highest.
        let is_top = above & led & !game.played == 0;
        (is_top.then_some(About::Top), if is_top && self.known.is_some() { seats(after) } else { vec![] }, 0)
    }

    /// Whether somebody surely has none of this suit.
    fn is_free(&self, other: usize, suit: u32) -> bool {
        self.game.lacks[other] & suit != 0 || self.known.is_some() && self.may_hold(other) & suit == 0
    }

    /// Whether somebody else has to bring the called Sau if this card is led: she comes when her suit is led for the first time.
    fn makes_the_sau_come(&self, card: Card) -> bool {
        let sau = self.game.called().filter(|sau| self.contract.group(card) & bit(*sau) != 0);
        !self.game.sought && sau.is_some_and(|sau| self.game.hands[self.seat] & bit(sau) == 0)
    }

    /// The highest card of its suit above this plain one that somebody who may be against him can have.
    fn over(&self, card: Card) -> Option<Card> {
        let suit = self.contract.group(card);
        let out = self.can_be_above(Some(true), suit, self.above(card) & suit);
        out.into_iter().flat_map(|(_, held)| cards(held)).max_by_key(|other| self.contract.power(*other))
    }

    /// Whether he has none of a plain suit any more once this card is gone. With a single card left after it that is of no use.
    fn frees(&self, card: Card) -> bool {
        let is_plain = self.contract.trumps() & bit(card) == 0;
        self.game.trick < 6 && is_plain && self.game.hands[self.seat] & self.contract.group(card) == bit(card)
    }

    /// What a card does that is led, each with whether it is so.
    fn leading(&self, card: Card, about: Option<About>) -> Vec<(bool, Does)> {
        let (game, group, suit, worth) = (self.game, self.contract.group(card), card >> 3, points(card));
        let (trumps, hand) = (self.contract.trumps(), game.hands[self.seat]);
        let seeks = about == Some(About::Comes) && game.declarer != Some(self.seat);
        let is_new = game.tricks[..game.trick].iter().all(|trick| trick.cards[trick.leader].is_some_and(|card| group & bit(card) == 0));
        vec![
            (seeks, Does::Seeks(suit)),
            (group == trumps && self.unseen() & trumps != 0, Does::Draws),
            (game.called().is_some_and(|sau| card != sau && hand & group & bit(sau) != 0), Does::Runs(suit)),
            (seeks && worth >= FAT, Does::Gives(worth)),
            (self.frees(card), Does::Frees(suit)),
            (group != trumps && is_new, Does::Fresh(suit)),
        ]
    }

    /// The same of a card that is added to a trick.
    fn following(&self, card: Card, facts: &Facts, open: u32) -> Vec<(bool, Does)> {
        let (led, suit, worth, group, trumps) = (self.led(card), card >> 3, points(card), self.contract.group(card), self.contract.trumps());
        let is_ours = matches!(facts.about, Some(About::Ours | About::OursOpen | About::Robs));
        // The called Sau takes it as whoever is against him does.
        let misses = matches!(facts.about, Some(About::Misses | About::Comes));
        // Theirs for certain: whoever has it is against him, and nobody who may be with him can be above.
        let is_theirs = misses && (facts.ours == Some(false) || facts.about == Some(About::Comes)) && facts.who.is_empty();
        let sure: Vec<Card> = cards(open).filter(|other| self.stands(*other).0 == Some(About::Takes)).collect();
        let lowest = sure.iter().copied().min_by_key(|other| self.contract.power(*other)).filter(|_| sure.len() > 1);
        let (fewest, most) = cards(open).map(points).fold((u8::MAX, 0), |(fewest, most), worth| (fewest.min(worth), most.max(worth)));
        // Of what is worth as much one gives the plain card before a trump, and the lower before the higher.
        let is_lower = |other: Card| {
            let is_alike = group & bit(other) != 0;
            points(other) == worth && if is_alike { self.contract.power(other) < self.contract.power(card) } else { group == trumps }
        };
        let is_left = misses || facts.about == Some(About::OursOpen);
        vec![
            (is_ours && worth >= FAT, Does::Smears(worth)),
            (is_theirs && worth >= FAT, Does::Gives(worth)),
            (misses && !is_theirs && worth >= FAT, Does::Adds(worth)),
            (lowest == Some(card), Does::Lowest),
            (is_left && worth == fewest && worth < most && !cards(open).any(is_lower), Does::Least),
            (led & bit(card) == 0 && self.frees(card), Does::Frees(suit)),
        ]
    }
}

/// A hand in one game: its trumps, the Ober and the Unter among them, the Sauen beside them, and the plain suits of which it has no card.
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Strength {
    pub trumps: u32,
    pub ober: u32,
    pub unter: u32,
    pub saus: u32,
    pub free: Vec<u8>,
}

pub fn strength(hand: u32, contract: Contract) -> Strength {
    let trumps = contract.trumps();
    let count = |set: u32| (hand & set).count_ones();
    // A suit whose Sau is trump is no plain one.
    let is_free = |suit: &u8| trumps & bit(suit * 8 + SAU) == 0 && count(suit_mask(*suit) & !trumps) == 0;
    Strength {
        trumps: count(trumps),
        ober: count(trumps & OBERS),
        unter: count(trumps & UNTERS),
        saus: count(SAUS & !trumps),
        free: (EICHEL..=SCHELLEN).filter(is_free).collect(),
    }
}

/// The deal as it comes to the naming if the seat to speak says that it plays and all the others pass, none where it cannot say so.
pub fn if_yes(game: &Game) -> Option<Game> {
    if game.phase != Phase::Say || game.legal() >> PLAY & 1 == 0 {
        return None;
    }
    let mut named = game.clone();
    named.apply(PLAY);
    while named.phase == Phase::Say {
        named.apply(PASS);
    }
    Some(named)
}

#[cfg(test)]
mod tests {
    use std::collections::HashMap;

    use super::*;
    use crate::bot;

    const GAMES: Rules = Rules { farbwenz: true, geier: true, kontra: true, partner_re: true, klopfen: false, ruf: 20, solo: 50, extra: 10 };

    /// Cards as RULES.md writes them: E G H S, then A 10 K O U 9 8 7.
    fn card(name: &str) -> Card {
        let rank = ["7", "8", "9", "U", "O", "K", "10", "A"].iter().position(|rank| *rank == &name[1..]).expect("a rank");
        ("EGHS".find(&name[..1]).expect("a suit") * 8 + rank) as Card
    }

    fn set(names: &str) -> u32 {
        names.split_whitespace().map(|name| bit(card(name))).sum()
    }

    /// The hands of the four, of which nobody has seen a first packet.
    fn dealt(rules: Rules, hands: [&str; 4]) -> Game {
        Game::with(rules, hands.map(|hand| [set(hand), 0]))
    }

    /// Plays on: "-" is no or "Weiter", "+" is "Ich spiele" or Kontra, a number the game that is named, and the rest are cards.
    fn play(game: &mut Game, moves: &str) {
        for word in moves.split_whitespace() {
            game.apply(match word {
                "-" => PASS,
                "+" if game.phase == Phase::Say => PLAY,
                "+" => KONTRA,
                _ => word.parse().map_or_else(|_| card(word).into(), |name: usize| NAME + name),
            });
        }
    }

    /// "GU Open 0 1, 16: Least": the card, what is said of the trick, of which seats or, as "x2", of how many trumps, or of which card, what the trick is
    /// worth, and what else the card does.
    fn told(name: &str, Facts { about, who, count, over, there, does, .. }: Facts) -> String {
        let about = about.map_or("-".into(), |about| format!("{about:?}"));
        let named =
            |card: Card| format!(" {}{}", &"EGHS"[usize::from(card >> 3)..][..1], ["7", "8", "9", "U", "O", "K", "10", "A"][usize::from(card & 7)]);
        let of: String = who.iter().map(|seat| format!(" {seat}")).chain((count > 0).then(|| format!(" x{count}"))).chain(over.map(named)).collect();
        let does: Vec<String> = does.iter().map(|does| format!("{does:?}")).collect();
        format!("{name} {about}{of}, {there}{}{}", if does.is_empty() { "" } else { ": " }, does.join(" "))
    }

    /// The four hands of a deal, and then step by step what is played and what some cards do for whoever is next.
    type Deal<'a> = ([&'a str; 4], &'a [(&'a str, &'a [&'a str])]);

    /// Deals that were worked out by hand.
    const DEALS: [Deal; 9] = [
        // Seat 0 plays with the Gras-Sau, which seat 1 has, and seat 3 says Kontra.
        (
            ["GO SO EU HU H9 E10 E7 G8", "HK H7 EA E8 GA G7 SK S7", "HA EK E9 GK G9 SA S10 S8", "EO HO GU SU H10 H8 G10 S9"],
            &[
                (
                    "+ - - - 1 - - - -",
                    &["G8 Comes, 0: Frees(1) Fresh(1)", "E10 Under EA, 10: Fresh(0)", "E7 -, 0: Fresh(0)", "GO Higher x1, 3: Draws"],
                ),
                (
                    "GO - - - + - - - - H7 HA EO",
                    &[
                        "HO Safe, 3: Draws",
                        "SU Higher x3, 2: Draws",
                        "H8 Higher x5, 0: Draws",
                        "G10 Comes, 10: Seeks(1) Gives(10)",
                        "S9 -, 0: Frees(3) Fresh(3)",
                    ],
                ),
                ("G10 G8 GA", &["GK Misses, 25: Gives(4)", "G9 Misses, 21: Least"]),
                ("G9 HK S10", &["HO Takes, 17", "GU Open 0, 16", "H10 Open 0, 24", "H8 Misses, 14: Least"]),
                ("HO H9 S9 HU SK S8 EU EA E9", &["H10 Misses, 23: Gives(10)", "H8 Misses, 13: Least", "GU Misses, 15"]),
                ("H8 SO G7 EK", &["SU Misses, 9: Least", "H10 Misses, 17: Gives(10)"]),
                ("SU E10 E8 SA", &["H10 Takes, 31: Lowest", "GU Takes, 23"]),
            ],
        ),
        // Seat 1 plays a Herz-Solo against the other three.
        (
            ["SA S10 S7 EA E7 GK G7 H7", "EO GO HO EU GU HA H10 S9", "SO SU HK G10 G9 G8 SK S8", "HU H9 H8 EK E10 E9 E8 GA"],
            &[
                ("- + - - 11 - - - -", &["SA Top, 11: Fresh(3)", "S10 -, 10: Fresh(3)", "H7 Higher x13, 0: Draws"]),
                // His last of the suit, but he has only followed with it.
                ("SA - - - -", &["S9 Misses, 11"]),
                ("S9", &["SK Ours, 15: Smears(4)", "S8 Ours, 11"]),
                ("SK", &["E10 Ours, 25: Smears(10)", "GA Ours, 26: Smears(11) Frees(1)", "E8 Ours, 15", "HU Robs, 17", "H9 Robs, 15"]),
                // A small trump is not the least of it while a plain card without points may go, nor is the higher of two of these.
                ("E10 S7 H10 S8", &["HU Takes, 12", "GA Misses, 21: Gives(11) Frees(1)", "H9 Misses, 10", "E9 Misses, 10", "E8 Misses, 10: Least"]),
                ("HU", &["GA Top, 11: Frees(1) Fresh(1)", "EK Under EA, 4: Fresh(0)", "H9 Higher x9, 0: Draws"]),
                ("GA", &["GK OursOpen 1, 15: Smears(4)", "G7 OursOpen 1, 11: Least"]),
                ("GK", &["EO Takes, 18", "HO Takes, 18: Lowest", "HA Open 2, 26"]),
                ("GU", &["G10 Misses, 27: Gives(10)", "G8 Misses, 17: Least"]),
                ("G8", &["EO Safe, 3: Draws", "HA Higher x2, 11: Draws"]),
                ("HA SU H8 H7", &["G10 Ruffed 1, 10", "SO Higher x3, 3: Draws"]),
                // Whoever trumps over his partner with the lowest trump there is has done no more than take his trick, and may still lose it.
                ("G10", &["H9 Robs 1, 10", "EK OursOpen 1, 14: Smears(4)", "E8 OursOpen 1, 10: Least"]),
            ],
        ),
        // Seat 1 plays with the Gras-Sau, and seat 0 runs away with her.
        (
            ["GA G10 G8 G7 EU HA S8 S7", "GO HO SO GU HU H10 HK G9", "EO H9 H8 EA E9 E7 SA SK", "SU H7 E10 EK E8 GK S10 S9"],
            &[
                ("- + - - 1 - - - -", &["G7 -, 0: Runs(1) Fresh(1)", "GA Top, 11: Fresh(1)", "EU Higher x4, 2: Draws"]),
                // Seat 3 may be on either side, so the Eichel-Sau may still come home. As an enemy it would have the Gras-Sau and could play nothing else.
                ("G7 - - - - G9", &["EO Takes, 3", "H9 Takes, 0", "H8 Takes, 0: Lowest", "EA Misses 3, 11: Adds(11)", "E7 Misses 3, 0: Least"]),
                ("EO GK H8", &["H7 OursOpen 0 1, 0: Least", "SU Open 0 1, 2"]),
                // Seat 2 has shown that it has no Gras. Of seat 3 one knows it since all that is left lies in his own hand.
                ("H7 EU HK", &["GA Ruffed 2 3, 11", "HA Higher x6, 11: Draws"]),
                ("GA", &["HU Takes, 13: Lowest", "H10 Open 2 3, 21"]),
            ],
        ),
        // The same, and she goes in the second trick.
        (
            ["GA G10 G8 G7 EU HA S8 S7", "GO HO SO GU HU H10 HK G9", "EO H9 H8 EA E9 E7 SA SK", "SU H7 E10 EK E8 GK S10 S9"],
            &[("- + - - 1 - - - - EU - - - - HK H8 H7", &["G8 -, 0: Runs(1) Fresh(1)", "S8 -, 0: Fresh(3)"])],
        ),
        // Seat 2 plays with the Gras-Sau, which seat 3 has. Seat 0 seeks her, and seat 1 has no Gras.
        (
            ["G9 G7 GK GO SU SA SK EK", "H7 H8 HK HU EA E8 S8 S7", "EO HO EU GU HA H10 G10 E7", "GA G8 SO H9 S10 S9 E10 E9"],
            &[
                (
                    "- - + - 1 - - - -",
                    &[
                        "G9 Comes, 0: Seeks(1) Fresh(1)",
                        "GK Comes, 4: Seeks(1) Gives(4)",
                        "SA Top, 11: Fresh(3)",
                        "EK Under EA, 4: Frees(0) Fresh(0)",
                    ],
                ),
                // Whoever called her has Gras and cannot trump. The one who has her has to bring her, and if seat 3 has not he is no enemy. Whose trick it is
                // nobody can know yet, so anybody may still take it.
                ("G9 - - - -", &["H7 Takes, 0: Lowest", "HU Takes, 2", "EA Misses 2 3, 11: Adds(11)", "S7 Misses 2 3, 0: Least"]),
            ],
        ),
        // The same, and seat 0 has said Kontra. So seat 1 knows who has her, and that she will come.
        (
            ["G9 G7 GK GO SU SA SK EK", "H7 H8 HK HU EA E8 S8 S7", "EO HO EU GU HA H10 G10 E7", "GA G8 SO H9 S10 S9 E10 E9"],
            &[("- - + - 1 + - - - - G9 - - - -", &["H7 Takes, 0: Lowest", "HU Takes, 2", "EA OursOpen 2 3, 11: Smears(11)"])],
        ),
        // Seat 0 plays a Wenz, and has led: nobody who still plays is against seat 1.
        (
            ["EU HU SA S10 SK SO E7 G7", "SU EA E10 EK GA G10 H8 H7", "GU HA H10 HK E9 E8 G9 G8", "EO GK GO HO H9 S9 S8 S7"],
            &[
                ("+ - - - 3 - - - -", &["EU Safe, 2: Draws", "HU Higher x1, 2: Draws", "SO -, 3: Fresh(3)", "E7 -, 0: Frees(0) Fresh(0)"]),
                ("E7 - - - -", &["EA Takes, 11", "EK Takes, 4: Lowest"]),
            ],
        ),
        // Seat 1 plays with the Gras-Sau, which seat 2 has. All have followed to the Schellen that were led first, and seat 0 has the last two.
        (
            ["S10 SK S7 HO SU H9 H7 E7", "SA EO GO SO EU H10 HK G7", "S8 GA G8 HU E9 E8 H8 EK", "S9 GU HA EA E10 G10 GK G9"],
            &[
                ("- + - - 1 - - - - S7 - - - - SA S8 S9 EO H8 GU H7 SO HU HA", &["HO Takes, 19", "H9 Misses, 16: Least"]),
                ("HO", &["SK Ruffed 1 2 3, 4", "S10 Ruffed 1 2 3, 10", "E7 -, 0: Frees(0) Fresh(0)"]),
            ],
        ),
        // Seat 1 plays a Herz-Solo. Seat 0 leads Eichel once more, of which it has another and the Zehn is out.
        (
            ["E9 E8 E7 SA S7 GA G7 H7", "EK SK EO GO EU GU HA H10", "EA E10 S8 GK G10 HK H9 HO", "S10 S9 G9 G8 H8 SO HU SU"],
            &[(
                "- + - - 11 - - - - E7 - - - - EK EA G8 S8 S9 SA SK",
                &["E8 Under E10, 0", "E9 Under E10, 0", "S7 -, 0: Frees(3)", "G7 -, 0: Fresh(1)", "GA Top, 11: Fresh(1)"],
            )],
        ),
    ];

    #[test]
    fn a_card_does_what_a_player_would_say_of_it() {
        let mut codes: HashMap<&str, usize> = HashMap::new();
        for (hands, steps) in DEALS {
            let mut game = dealt(Rules::default(), hands);
            for (moves, cards) in steps {
                play(&mut game, moves);
                for expected in *cards {
                    let name = expected.split(' ').next().unwrap();
                    assert_eq!(told(name, of_card(&game, card(name)).unwrap()), *expected, "after {moves}");
                    for code in expected[name.len()..].split(|letter: char| !letter.is_alphabetic()) {
                        *codes.entry(code).or_default() += 1;
                    }
                }
            }
        }
        let every = [
            "Comes Safe Higher Ruffed Under Top Takes Open Misses Ours OursOpen Robs",
            "Seeks Draws Runs Smears Gives Adds Lowest Least Frees Fresh",
        ];
        for code in every.join(" ").split(' ') {
            assert!(codes.get(code).is_some_and(|times| *times >= 2), "{code} is worked out twice: {codes:?}");
        }
    }

    /// Every turn with a card to play, in deals of all the games there are, by turns of the careful player and of chance. Whoever can run away does.
    fn every_turn(deals: u64, mut look: impl FnMut(&Game, &[usize], &mut Rng)) {
        let mut rng = Rng(5);
        for seed in 0..deals {
            let (mut game, mut moves) = (Game::new(GAMES, seed), vec![]);
            while game.phase != Phase::Over {
                if game.phase == Phase::Play {
                    look(&game, &moves, &mut rng);
                }
                let open: Vec<usize> = (0..ACTIONS).filter(|action| game.legal() >> action & 1 == 1).collect();
                let leads = game.phase == Phase::Play && game.on_table == 0;
                let sau = game.called().filter(|sau| leads && game.hands[game.turn] & bit(*sau) != 0);
                let low = sau.and_then(|sau| {
                    open.iter().find(|card| **card >> 3 == usize::from(sau >> 3) && bit(**card as Card) & (OBERS | UNTERS | bit(sau)) == 0)
                });
                let action = match low {
                    Some(card) => *card,
                    None if seed % 2 == 0 => bot::choose_carefully(&game, &mut rng),
                    None if open[0] == PASS && rng.below(4) > 0 => PASS,
                    None => open[rng.below(open.len())],
                };
                game.apply(action);
                moves.push(action);
            }
        }
    }

    /// The same deal with the cards that the seat to move has not seen dealt anew; none if somebody could not have done then what he did.
    fn dealt_anew(game: &Game, rng: &mut Rng) -> Option<Game> {
        let mut unseen: Vec<Card> = cards(!game.played & !game.hands[game.turn]).collect();
        for i in (1..unseen.len()).rev() {
            unseen.swap(i, rng.below(i + 1));
        }
        let mut rest = unseen.into_iter();
        game.with_hands(std::array::from_fn(|seat| match game.hands[seat] {
            own if seat == game.turn => own,
            hand => rest.by_ref().take(hand.count_ones() as usize).map(bit).sum(),
        }))
    }

    /// One way in which a trick can end: the card of each seat, and who takes it.
    struct End {
        cards: [Card; 4],
        taker: usize,
    }

    /// All the ways in which the trick on the table can end once this card lies there. Kontra changes nothing in them.
    fn every_end(game: &Game, card: Card) -> Vec<End> {
        let mut next = game.clone();
        next.rules.kontra = false;
        next.apply(card.into());
        if next.trick == game.trick {
            return cards(next.legal() as u32).flat_map(|card| every_end(&next, card)).collect();
        }
        vec![End { cards: next.tricks[game.trick].cards.map(|card| card.expect("four cards lie there")), taker: next.turn }]
    }

    /// Holds what is said of a card to all the ways in which its trick can end, if the hands lie as they do here.
    fn assert_true(game: &Game, card: Card, facts: &Facts) {
        let (me, contract, ends) = (game.turn, game.contract.unwrap(), every_end(game, card));
        let (hand, open, group, trumps) = (game.hands[me], game.legal() as u32, contract.group(card), contract.trumps());
        let is_mine = |seat: usize| game.declares(seat) == game.declares(me);
        let higher = |other: Card| (trumps | group) & bit(other) != 0 && contract.power(other) > contract.power(card);
        let others = || (0..4).filter(move |seat| *seat != me);
        let still_plays = |seat: &usize| game.tricks[game.trick].cards[*seat].is_none();
        let brings_the_sau = || ends.iter().all(|end| others().any(|seat| Some(end.cards[seat]) == game.called()));
        // Who has the trick before this card, and whether it takes it from him.
        let (leads, to_beat) = (game.best().is_none(), game.best().map_or(0, |(_, above)| above));
        let (was_mine, goes_over) = (game.best().is_some_and(|(holder, _)| is_mine(holder)), to_beat & bit(card) != 0);
        assert!(
            facts.ours.is_none_or(|ours| !leads && ours == was_mine)
                && facts.over.is_some() == (facts.about == Some(About::Under) || facts.about == Some(About::Comes) && !leads),
            "{facts:?} in {game:?}"
        );
        // The trick goes to his own side, or to somebody who was named.
        let is_told = || ends.iter().all(|end| is_mine(end.taker) || facts.who.contains(&end.taker));

        // When this may be said at all, and whether it is so.
        let (fits, is_so) = match facts.about {
            None => (leads, true),
            Some(About::Comes) if leads => (true, brings_the_sau()),
            // Whoever is against him brings her, and she goes over his card; so only those take it for his side who are named.
            Some(About::Comes) => {
                let is_hers = |end: &End| (0..4).any(|seat| Some(end.cards[seat]) == facts.over && still_plays(&seat) && !is_mine(seat));
                let is_lost = |end: &End| end.taker != me && (!is_mine(end.taker) || facts.who.contains(&end.taker));
                ((was_mine || goes_over) && facts.over == game.called(), ends.iter().all(|end| is_hers(end) && is_lost(end)))
            }
            Some(About::Higher) => {
                let out = others().flat_map(|seat| cards(game.hands[seat] & trumps)).filter(|other| higher(*other)).count();
                (leads && facts.count > 0, facts.count as usize == out)
            }
            Some(About::Ruffed) => (leads, facts.who.iter().all(|seat| game.hands[*seat] & group == 0)),
            Some(About::Under) => {
                let over = facts.over.unwrap();
                let is_out = group & bit(over) != 0 && higher(over) && others().any(|seat| game.hands[seat] & bit(over) != 0);
                (leads && (points(card) >= 4 || facts.does.is_empty()), is_out)
            }
            Some(About::Top) => (leads, !cards(!game.played & group).any(higher) && (facts.who.is_empty() || is_told())),
            // Whoever has it keeps it, or his side, unless somebody takes it who was named.
            Some(About::Misses) => {
                let holder = game.best().unwrap().0;
                let stays = |taker: usize| taker == holder || facts.ours == Some(false) && !is_mine(taker);
                (
                    !leads && !goes_over && facts.ours != Some(true),
                    ends.iter().all(|end| end.taker != me && (stays(end.taker) || facts.who.contains(&end.taker))),
                )
            }
            // Whatever the other side plays to it now would have taken the trick before as well.
            Some(About::Robs) => {
                let took_it = |other: Card| to_beat & bit(other) != 0;
                let is_no_safer = |end: &End| {
                    let mut against = others().filter(|seat| still_plays(seat) && !is_mine(*seat));
                    against.all(|seat| higher(end.cards[seat]) == took_it(end.cards[seat]))
                };
                (was_mine && goes_over, ends.iter().all(is_no_safer) && is_told())
            }
            Some(about) => {
                let fits = match about {
                    About::Safe => leads,
                    About::Takes | About::Open => goes_over,
                    _ => was_mine && !goes_over,
                };
                (fits, is_told())
            }
        };
        assert!(fits && is_so, "card {card}: {facts:?} in {game:?}");
        let (names_them, may_name) = (
            matches!(facts.about, Some(About::Ruffed | About::Open | About::OursOpen)),
            matches!(facts.about, Some(About::Misses | About::Robs | About::Comes | About::Top)),
        );
        assert!(
            (may_name || facts.who.is_empty() != names_them) && facts.who.iter().all(|seat| *seat != me && still_plays(seat)),
            "{facts:?} in {game:?}"
        );

        for does in &facts.does {
            let is_worth = |given: u8| given == points(card) && given >= 4;
            let is_so = match *does {
                Does::Seeks(suit) => suit == card >> 3 && facts.about == Some(About::Comes) && !game.declares(me),
                Does::Draws => group == trumps && leads && ends.iter().all(|end| others().any(|seat| trumps & bit(end.cards[seat]) != 0)),
                Does::Runs(suit) => suit == card >> 3 && leads && game.called().is_some_and(|sau| card != sau && hand & group & bit(sau) != 0),
                Does::Smears(given) => is_worth(given) && was_mine,
                Does::Gives(given) if leads => is_worth(given) && brings_the_sau() && !game.declares(me),
                Does::Gives(given) => is_worth(given) && ends.iter().all(|end| !is_mine(end.taker)),
                Does::Adds(given) => {
                    is_worth(given) && matches!(facts.about, Some(About::Misses | About::Comes)) && (facts.ours.is_none() || !facts.who.is_empty())
                }
                Does::Lowest => facts.about == Some(About::Takes) && cards(open).any(higher),
                Does::Least => {
                    let (fewest, most) = (cards(open).map(points).min(), cards(open).map(points).max());
                    let is_lower = |other: Card| if group & bit(other) != 0 { contract.power(other) < contract.power(card) } else { group == trumps };
                    let has_lower = cards(open).any(|other| Some(points(other)) == fewest && is_lower(other));
                    !leads
                        && (!goes_over || facts.about == Some(About::Comes))
                        && facts.about != Some(About::Ours)
                        && fewest == Some(points(card))
                        && fewest < most
                        && !has_lower
                }
                Does::Frees(suit) => suit == card >> 3 && group != trumps && hand & group == bit(card) && game.trick < 6,
                Does::Fresh(suit) => {
                    let was_led = |trick: &Trick| group & bit(trick.cards[trick.leader].unwrap()) != 0;
                    suit == card >> 3 && leads && group != trumps && !game.tricks[..game.trick].iter().any(was_led)
                }
            };
            assert!(is_so, "card {card} {does:?} in {game:?}");
        }
        assert!(facts.does.len() <= 2);
    }

    /// R38, and the same is true wherever the cards may lie that the player has not seen.
    #[test]
    fn what_is_said_of_a_card_is_true_in_every_deal_that_fits() {
        let (mut said, mut worlds, mut other_partner) = (0, 0, 0);
        every_turn(500, |game, _, rng| {
            let all: Vec<Option<Facts>> = (0..32).map(|card| of_card(game, card)).collect();
            let others: Vec<Game> = (0..3).filter_map(|_| dealt_anew(game, rng)).collect();
            worlds += others.len();
            other_partner += others.iter().filter(|world| world.partner != game.partner).count();
            for (card, facts) in (0..).zip(&all) {
                assert_eq!(facts.is_some(), game.legal() >> card & 1 == 1, "card {card} in {game:?}");
                let Some(facts) = facts else { continue };
                assert_true(game, card, facts);
                for world in &others {
                    assert_eq!(of_card(world, card).as_ref(), Some(facts), "card {card} in {game:?} and in {world:?}");
                    assert_true(world, card, facts);
                }
                said += 1;
            }
        });
        assert!(said > 20_000 && worlds > 10_000 && other_partner > 500, "{said} cards, {worlds} other deals, {other_partner} with another partner");
    }

    /// The same of what is said with all that can be concluded. It says as much of a trick or more, and it takes nobody's side who may be on the other.
    #[test]
    fn what_is_said_of_a_card_by_all_that_can_be_concluded_is_true_in_every_deal_that_fits() {
        let (mut said, mut worlds, mut sharper) = (0, 0, 0);
        every_turn(300, |game, moves, rng| {
            let Some(known) = Known::of(game, game.turn, moves) else { return assert_eq!(game.played, 0) };
            let others: Vec<Game> = (0..3).filter_map(|_| dealt_anew(game, rng)).collect();
            worlds += others.len();
            for card in cards(game.legal() as u32) {
                let (facts, before) = (of_card_known(game, card, &known).unwrap(), of_card(game, card).unwrap());
                assert_true(game, card, &facts);
                for world in &others {
                    assert_eq!(
                        of_card_known(world, card, &Known::of(world, world.turn, moves).unwrap()).as_ref(),
                        Some(&facts),
                        "card {card} in {game:?}"
                    );
                    assert_true(world, card, &facts);
                }
                assert!(before.ours.is_none() || before.ours == facts.ours, "card {card} in {game:?}");
                said += 1;
                sharper += i32::from(before != facts);
            }
        });
        assert!(said > 10_000 && worlds > 5_000 && sharper > 50, "{said} cards, {worlds} other deals, and {sharper} times it says more");
    }

    /// The deal as it would stand with every way to deal the cards that the seat to move has not seen, if everybody could have done then what he did.
    fn every_deal(game: &Game) -> Vec<Game> {
        let (me, unseen) = (game.turn, !game.played & !game.hands[game.turn]);
        let [one, two, three] = [1, 2, 3].map(|step| (me + step) % 4);
        // Every hand of the size of this seat's.
        let hands = |from: u32, seat: usize| -> Vec<u32> {
            let all = std::iter::successors(Some(from), |some| some.checked_sub(1).map(|less| less & from));
            all.filter(|some| some.count_ones() == game.hands[seat].count_ones()).collect()
        };
        let mut deals = vec![];
        for first in hands(unseen, one) {
            for second in hands(unseen & !first, two) {
                let mut dealt = game.hands;
                (dealt[one], dealt[two], dealt[three]) = (first, second, unseen & !first & !second);
                deals.extend(game.with_hands(dealt));
            }
        }
        deals
    }

    /// With two cards left in every hand all the deals can be gone through that fit. A trick is called safe if none of them loses it, and not always then.
    #[test]
    fn a_trick_is_called_safe_only_if_it_is_and_mostly_if_it_is() {
        let (mut safe, mut called_so, mut lost) = (0, 0, 0);
        every_turn(500, |game, _, _| {
            if game.trick < 6 || game.legal().count_ones() < 2 {
                return;
            }
            let deals = every_deal(game);
            assert!(deals.contains(game));
            for card in cards(game.legal() as u32) {
                let Facts { about, who, .. } = of_card(game, card).unwrap();
                // What these say is no matter of safe or not.
                if matches!(about, Some(About::Comes | About::Misses)) {
                    continue;
                }
                let is_safe = deals.iter().all(|deal| every_end(deal, card).iter().all(|end| deal.declares(end.taker) == deal.declares(game.turn)));
                let is_called_so = matches!(about, Some(About::Safe | About::Takes | About::Ours)) || about == Some(About::Robs) && who.is_empty();
                assert!(is_safe || !is_called_so, "card {card} in {game:?}");
                safe += i32::from(is_safe);
                called_so += i32::from(is_called_so);
                lost += i32::from(!is_safe);
            }
        });
        assert!(called_so > 400 && lost > 400 && 20 * called_so > 19 * safe, "{called_so} of {safe} that are safe, and {lost} that are not");
    }

    #[test]
    fn a_hand_is_counted_by_its_game() {
        let mixed = "EO SO EU HU HA H9 G9 S7";
        // The game, and then the trumps, the Ober and the Unter among them, the Sauen beside them, and the suits that are missing.
        for (hand, name, trumps, ober, unter, saus, free) in [
            (mixed, 1, 6, 2, 2, 0, vec![EICHEL]),
            // The Ober of a Wenz lie in their suits, and so do the Unter of a Geier.
            (mixed, 3, 2, 0, 2, 1, vec![]),
            (mixed, 4, 2, 2, 0, 1, vec![]),
            (mixed, 6, 3, 0, 2, 1, vec![]),
            (mixed, 10, 5, 2, 2, 1, vec![EICHEL]),
            (mixed, 11, 6, 2, 2, 0, vec![EICHEL]),
            (mixed, 22, 5, 2, 2, 1, vec![EICHEL]),
            // Without a trump one is free of the plain suits alone.
            ("EA EK E9 GA G10 SA S9 S8", 0, 0, 0, 0, 3, vec![]),
            ("EA EK E9 GA G10 SA S9 S8", 3, 0, 0, 0, 3, vec![HERZ]),
            ("EO GO HO SO EU HA H10 SA", 11, 7, 4, 1, 1, vec![EICHEL, GRAS]),
        ] {
            assert_eq!(strength(set(hand), Contract::named(name)), Strength { trumps, ober, unter, saus, free }, "{hand} in game {name}");
        }
    }

    #[test]
    fn whoever_says_that_he_plays_names_his_game_if_all_the_others_pass() {
        // The first has three trumps and the last none; the others could play.
        let hands = ["H9 H8 H7 E8 GK G8 S10 S7", "EO GO HO GU HA H10 HK E7", "EU HU SU SO EA GA SA E9", "E10 EK G10 G9 G7 SK S9 S8"];
        let mut game = dealt(Rules::default(), hands);
        // What is said, and then who would name a game of which class.
        for (said, class) in [("", 1), ("-", 1), ("+", 4), ("-", 4)] {
            play(&mut game, said);
            let named = if_yes(&game).unwrap();
            assert_eq!((named.phase, named.turn, named.auction.class), (Phase::Name, game.turn, class), "seat {}", game.turn);
            assert_eq!(named.hands, game.hands);
        }
        play(&mut game, "-");
        assert_eq!((game.phase, if_yes(&game)), (Phase::Name, None));
        // Above a Solo-Tout there is nothing left to say.
        let mut highest = dealt(Rules::default(), hands);
        play(&mut highest, "+ + + + + + + + +");
        assert_eq!((highest.phase, if_yes(&highest)), (Phase::Say, None));
    }
}

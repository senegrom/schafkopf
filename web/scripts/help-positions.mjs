/** Positions to which whoever teaches the game has a clear answer, for the question whether a tip is good Schafkopf (measure-help.mjs). Each kind has the rule
 * that it is about, which src/lib/customs.js has as a function, and `right` are the moves by that rule: every open trump, every open card that is none, or
 * those that are named.
 *
 * Cards are written as in RULES.md. `seat` is yours: 1 speaks and leads first, 4 deals. `hand` are your eight cards, `plays` is the seat that plays, and
 * `game` what: E, G or S for the Sau that is called, Wenz, or a Solo. `played` are the cards that have fallen since, in their order, and `kontra` the seat
 * that said it before the first of them. If you are asked for words, `asks` says for which: `say`, with the words `said` before you, `name` or `kontra`. */
const KINDS = [
  { kind: 'the player draws', rule: 'Whoever plays leads trumps as long as the other side may have some.', right: 'trump', positions: [
    { seat: 1, plays: 1, game: 'G', hand: 'EO HO EU HU HK H8 G9 S7' },
    { seat: 1, plays: 1, game: 'S', hand: 'EO SO GU HA H9 EA E8 S8' },
    { seat: 1, plays: 1, game: 'G', hand: 'EO GO SO GU SU HA H7 G10' },
    { seat: 2, plays: 2, game: 'E', hand: 'GO HO EU SU H10 H7 SA E9', played: 'S8 SA S7 SK' },
    { seat: 3, plays: 3, game: 'S', hand: 'EO HO SO EU H10 H9 S9 E10', played: 'G8 GK H9 G7 EO H7 H8 HU' },
    { seat: 4, plays: 4, game: 'E', hand: 'GO SO EU GU H9 H8 E7 SK', played: 'G9 GA G8 H8' },
  ] },
  { kind: 'the partner draws', rule: 'The partner of whoever plays leads trumps as well.', right: 'trump', positions: [
    { seat: 1, plays: 3, game: 'G', hand: 'EO HA H9 H8 GA E10 E7 SK' },
    { seat: 1, plays: 2, game: 'G', hand: 'SO H8 H7 GA GK E9 E8 S10' },
    { seat: 1, plays: 3, game: 'S', hand: 'GO SU HK H7 SA S8 E10 GK' },
    { seat: 2, plays: 4, game: 'G', hand: 'GA SU H10 H7 EK E8 S9 SK', played: 'G9 GA G8 G10' },
    { seat: 3, plays: 2, game: 'E', hand: 'EA HO GU H9 GA G8 S10 S7', played: 'G7 G10 GA GK' },
  ] },
  { kind: 'seeks', rule: 'Whoever is against the player leads the called suit at the first chance.', positions: [
    { seat: 1, plays: 2, game: 'G', hand: 'GK G8 H10 H7 EK E9 S9 S7', right: 'GK G8' },
    { seat: 1, plays: 3, game: 'S', hand: 'S9 GO SU H8 EA E7 G10 G7', right: 'S9' },
    { seat: 3, plays: 1, game: 'E', hand: 'EU H7 E9 E8 GK G7 SA S10', played: 'H9 H8 EU HK', right: 'E9 E8' },
    { seat: 4, plays: 2, game: 'G', hand: 'EA HO H9 H7 G9 GK S8 SK', played: 'E9 E7 EK EA', right: 'G9 GK' },
  ] },
  { kind: 'seeks with the Zehn alone', rule: 'If need be he seeks with the Zehn, if she is all he has of the called suit.', positions: [
    { seat: 1, plays: 4, game: 'E', hand: 'E10 HU H9 GK G9 S8 SK S7', right: 'E10' },
    { seat: 4, plays: 1, game: 'G', hand: 'EO HO GU SU H10 H8 G10 S9', kontra: 4, played: 'GO H7 HA EO', right: 'G10' },
    { seat: 1, plays: 3, game: 'S', hand: 'S10 HO H9 H7 EK E8 GK G9', right: 'S10' },
    { seat: 3, plays: 2, game: 'E', hand: 'E10 EU H8 GA G8 SA S9 S7', played: 'S8 SK SA S10', right: 'E10' },
  ] },
  { kind: 'seeks low', rule: 'He seeks with a small card, and keeps the Zehn if he has none.', positions: [
    { seat: 1, plays: 3, game: 'G', hand: 'G10 G7 SU H9 EK E8 SA S9', right: 'G7' },
    { seat: 1, plays: 2, game: 'E', hand: 'E10 E9 E8 HU H7 GK G8 S7', right: 'E9 E8' },
    { seat: 1, plays: 4, game: 'S', hand: 'S10 S8 HO H10 H7 EK E9 G9', right: 'S8' },
    { seat: 2, plays: 3, game: 'G', hand: 'SA G10 G9 EU H8 E10 E8 S9', played: 'S7 SA S8 SK', right: 'G9' },
    { seat: 1, plays: 2, game: 'S', hand: 'S10 SK GU H9 H7 EA E8 G7', right: 'SK' },
  ] },
  { kind: 'leads a plain suit', rule: 'Whoever is against the player and has none of the called suit leads another plain one, and no trump.', right: 'plain', positions: [
    { seat: 1, plays: 3, game: 'G', hand: 'HO EU H10 H8 EK E8 S9 SA' },
    { seat: 1, plays: 2, game: 'E', hand: 'GO SU H9 H7 G9 GK S10 S8' },
    { seat: 1, plays: 4, game: 'S', hand: 'HU HK H9 EA E10 E7 GK G9' },
    { seat: 1, plays: 2, game: 'G', hand: 'EU SU HA H8 H7 E10 SK S9' },
    { seat: 4, plays: 1, game: 'S', hand: 'GO GU HA H7 E9 EK G8 G7', played: 'SO H8 HU GO' },
  ] },
  { kind: 'leads a plain suit against one alone', rule: 'Whoever is against a Solo or a Wenz leads a plain suit, and no trump.', right: 'plain', positions: [
    { seat: 1, plays: 2, game: 'H-Solo', hand: 'HO SU EA E9 GK G8 S10 S7' },
    { seat: 1, plays: 4, game: 'E-Solo', hand: 'GO EU E8 HA H9 GA SK S8' },
    { seat: 1, plays: 3, game: 'Wenz', hand: 'HU SA S10 S8 EK E7 GO H9' },
    { seat: 3, plays: 2, game: 'S-Solo', hand: 'EO HU S7 GA G9 EK E8 H10', played: 'G8 GK GA G7' },
  ] },
  { kind: 'leads no bare Zehn', rule: 'Nobody leads a Zehn that is all he has of her suit while her Sau is out, unless he seeks with her.', positions: [
    { seat: 1, plays: 4, game: 'G-Solo', hand: 'EO H10 E8 E7 G9 SA S9 S8', right: 'EO E8 E7 G9 SA S9 S8' },
    { seat: 1, plays: 2, game: 'G', hand: 'HO SU H9 E10 SK S9 S8 S7', right: 'HO SU H9 SK S9 S8 S7' },
    { seat: 1, plays: 3, game: 'Wenz', hand: 'S10 GK G9 G8 EK E9 H9 HO', right: 'GK G9 G8 EK E9 H9 HO' },
    { seat: 3, plays: 1, game: 'E', hand: 'EU H7 S10 GK G9 G8 HA H10', played: 'H9 H8 EU HK', right: 'H7 GK G9 G8 HA H10' },
  ] },
  { kind: 'smears', rule: 'On a trick that is surely his own side\'s everybody lays a Sau or a Zehn.', positions: [
    { seat: 3, plays: 1, game: 'G', hand: 'EO HA H9 GA G8 E10 E7 S9', played: 'GO H8', right: 'HA' },
    { seat: 3, plays: 1, game: 'G', hand: 'HA SU H8 GA GK E9 E8 S10', played: 'EO H7', right: 'HA' },
    { seat: 4, plays: 3, game: 'E', hand: 'EA E9 S10 S8 HU H7 SU HK', played: 'G9 GK H9', right: 'S10' },
    { seat: 4, plays: 1, game: 'G', hand: 'H10 HK SU GA G7 E8 SK S9', played: 'GO H8 H7', right: 'H10' },
    { seat: 4, plays: 1, game: 'G', hand: 'H7 H10 HA GU S7 S9 E10 EK', played: 'SO GO H8 H7 G9 GA H10 G8 S7 SK SA S8 EO H9', right: 'HA' },
    { seat: 4, plays: 1, game: 'H-Solo', hand: 'E10 EK E7 GA G9 G8 SA S8', played: 'SO GO HK', right: 'E10 GA SA' },
    { seat: 3, plays: 2, game: 'E-Solo', hand: 'G10 G7 EU HK H8 S10 S9 SK', played: 'GA G8', right: 'G10' },
  ] },
  { kind: 'leaves the trick', rule: 'Nobody takes a trick from his own side, unless he adds Augen to it.', positions: [
    { seat: 4, plays: 1, game: 'G', hand: 'EO HU H9 GA G7 EK S10 S8', played: 'GO H8 H7', right: 'HU H9' },
    { seat: 4, plays: 3, game: 'S', hand: 'HO SU H8 SA S7 E9 EK G8', played: 'H9 HK EU', right: 'SU H8' },
    { seat: 4, plays: 1, game: 'S', hand: 'GO EU HK SA S8 E9 E7 G8', played: 'HO H9 HU', right: 'EU HK' },
    { seat: 4, plays: 1, game: 'H-Solo', hand: 'EO GU H9 GK G8 E10 E7 S9', played: 'SO HO H7', right: 'GU H9' },
  ] },
  { kind: 'leaves a plain trick', rule: 'Nobody trumps a plain card that has the trick for his own side.', positions: [
    { seat: 4, plays: 2, game: 'G', hand: 'G10 GK HU EU H8 E10 E9 E7', played: 'G9 G8 GA G10 H9 HU HO H7 SA S8 SK', right: 'E10 GK E9 E7' },
    { seat: 4, plays: 2, game: 'H-Solo', hand: 'SO HU H9 G10 G7 S10 SK S8', played: 'E8 EK EA', right: 'G10 S10 SK G7 S8' },
    { seat: 4, plays: 1, game: 'G', hand: 'HU H9 GA G8 E10 E9 E7 EK', played: 'SA S9 S7', right: 'E10 E9 E7 EK G8' },
    { seat: 4, plays: 3, game: 'Wenz', hand: 'HU EA E9 GK G8 H10 H7 HO', played: 'SA S8 SK', right: 'EA E9 GK G8 H10 H7 HO' },
  ] },
  { kind: 'runs away', rule: 'Whoever holds the called Sau and three more of her suit leads one of those.', positions: [
    { seat: 1, plays: 3, game: 'G', hand: 'GA G10 G8 G7 HK H8 E9 S7', right: 'G10 G8 G7' },
    { seat: 1, plays: 2, game: 'E', hand: 'EA EK E9 E7 SU G9 S10 S8', right: 'EK E9 E7' },
    { seat: 1, plays: 4, game: 'S', hand: 'SA S10 S9 S8 H9 H7 EK G7', right: 'S10 S9 S8' },
    { seat: 3, plays: 4, game: 'G', hand: 'GA GK G9 G8 H10 H7 SA E9', played: 'S8 SK SA S7', right: 'GK G9 G8' },
  ] },
  { kind: 'runs away low', rule: 'He runs away with a small card.', positions: [
    { seat: 1, plays: 3, game: 'G', hand: 'GA G10 G8 G7 HK H8 E9 S7', right: 'G8 G7' },
    { seat: 1, plays: 2, game: 'E', hand: 'EA EK E9 E7 SU G9 S10 S8', right: 'E9 E7' },
  ] },
  { kind: 'passes', rule: 'With three trumps, or with small ones alone, one says Weiter, unless the hand is one for a Wenz or a Solo.', asks: 'say', right: 'weiter', positions: [
    { seat: 1, hand: 'EU H9 H7 EA E8 GK S10 S9' },
    { seat: 4, said: 'weiter weiter weiter', hand: 'HO HU H8 EA E10 G9 GK S8' },
    { seat: 3, said: 'weiter weiter', hand: 'GU HA H9 H7 EK E9 G8 S10' },
    { seat: 2, said: 'weiter', hand: 'SO H10 H8 H7 E9 GK G8 S10' },
    { seat: 1, hand: 'HA HK H9 H8 H7 E10 GK S9' },
  ] },
  { kind: 'passes after a player', rule: 'After somebody who plays, whoever has no Wenz and no Solo says Weiter.', asks: 'say', right: 'weiter', positions: [
    { seat: 2, said: 'spiele', hand: 'EO GU HK H9 H7 EA E9 S8' },
    { seat: 3, said: 'weiter spiele', hand: 'GO HO SU H10 H8 GA G7 E9' },
    { seat: 4, said: 'spiele weiter weiter', hand: 'SO EU H10 H9 H8 GK G9 S7' },
  ] },
  { kind: 'plays', rule: 'With six trumps one plays, and with five if two are high and a Sau is beside them.', asks: 'say', right: 'spiele', positions: [
    { seat: 1, hand: 'EO HO EU SU HA H8 G9 S7' },
    { seat: 2, said: 'weiter', hand: 'GO SO GU HK H7 EA G8 G10' },
    { seat: 4, said: 'weiter weiter weiter', hand: 'HO GU HU H10 H9 EA E7 S9' },
    { seat: 2, said: 'spiele', hand: 'EO GO HO EU SA S10 SK S8' },
  ] },
  { kind: 'plays with four', rule: 'With four trumps one plays if there are high ones among them and two Sauen beside them.', asks: 'say', right: 'spiele', positions: [
    { seat: 3, said: 'weiter weiter', hand: 'EO GO SU H9 EA SA S8 G7' },
    { seat: 1, hand: 'EO HO HU H10 EA GA S9 G8' },
    { seat: 2, said: 'weiter', hand: 'GO SO EU HK GA SA E9 S7' },
    { seat: 4, said: 'weiter weiter weiter', hand: 'EO EU GU HA SA EA G9 E8' },
  ] },
  { kind: 'calls', rule: 'One calls the Sau of the suit that one has least of.', asks: 'name', positions: [
    { seat: 1, hand: 'EO HO GU HA H8 G10 S9 S7', right: 'G' },
    { seat: 1, hand: 'GO SO HU H10 H7 E9 G8 GK', right: 'E' },
    { seat: 4, hand: 'HO EU HU HA H9 E8 E7 S10', right: 'S' },
  ] },
  { kind: 'calls by the higher card', rule: 'Of suits that one has as many of one calls the one with the higher card.', asks: 'name', positions: [
    { seat: 1, hand: 'EO GU SU HK H9 H7 S10 E7', right: 'S' },
    { seat: 1, hand: 'EO HO EU H9 H8 EK G9 S8', right: 'E' },
    { seat: 4, hand: 'GO SO GU HA H7 E9 G10 S7', right: 'G' },
  ] },
  { kind: 'plays alone', rule: 'With the highest trumps and seven or eight of them one plays a Solo, and with three Unter and two Sauen with their Zehner a Wenz.', asks: 'name', positions: [
    { seat: 1, hand: 'EO GO HO EU SA S10 SK S8', right: 'S-Solo S-Solo-Tout' },
    { seat: 1, hand: 'EO GO EU HU GA G10 G9 S8', right: 'G-Solo G-Solo-Tout' },
    { seat: 1, hand: 'EU GU SU EA E10 GA G10 S9', right: 'Wenz Wenz-Tout' },
    { seat: 1, hand: 'EU GU HU SU SA S10 GA H7', right: 'Wenz Wenz-Tout' },
  ] },
  { kind: 'draws in a Wenz', rule: 'Whoever plays a Wenz leads his Unter first, if he has the highest or more than one.', right: 'trump', positions: [
    { seat: 1, plays: 1, game: 'Wenz', hand: 'EU GU SA S10 SK GA G10 E9' },
    { seat: 1, plays: 1, game: 'Wenz', hand: 'EU HU EA E10 EK GA SA S9' },
    { seat: 1, plays: 1, game: 'Wenz', hand: 'GU HU SU SA S10 EA E10 GA' },
    { seat: 3, plays: 3, game: 'Wenz', hand: 'EU GU HU GA G10 EA E10 S7', played: 'G9 GK GA G7' },
  ] },
  { kind: 'leads a Sau against a Wenz', rule: 'Against a Wenz whoever has no Unter leads a Sau.', positions: [
    { seat: 1, plays: 2, game: 'Wenz', hand: 'GA G9 EK E8 H10 H7 S9 SO', right: 'GA' },
    { seat: 1, plays: 3, game: 'Wenz', hand: 'GA GK SA S10 S9 S7 E8 HO', right: 'GA SA' },
    { seat: 1, plays: 4, game: 'Wenz', hand: 'HA H8 EO E9 G10 G8 SK S7', right: 'HA' },
    { seat: 1, plays: 2, game: 'Wenz', hand: 'EA E9 E7 GK G8 H9 SO S8', right: 'EA' },
  ] },
  { kind: 'says Kontra', rule: 'With three sure tricks in trumps, or with two Unter and two Sauen against a Wenz, one says Kontra.', asks: 'kontra', right: 'kontra', positions: [
    { seat: 4, plays: 1, game: 'E', hand: 'EO GO HO EU GU H9 S8 S7' },
    { seat: 2, plays: 1, game: 'G', hand: 'GO HO SO GU H10 EA E9 S8' },
    { seat: 3, plays: 2, game: 'S-Solo', hand: 'EO HO EU S9 S7 GA G10 HK' },
    { seat: 2, plays: 4, game: 'H-Solo', hand: 'EO HO EU GU H9 GA SA S7' },
    { seat: 4, plays: 3, game: 'Wenz', hand: 'GU HU EA E10 GA G9 HK S9' },
  ] },
  { kind: 'says no to Kontra', rule: 'Without a sure trick nobody says Kontra.', asks: 'kontra', right: 'nein', positions: [
    { seat: 1, plays: 2, game: 'G', hand: 'H8 H7 EK E9 G8 G7 SK S9' },
    { seat: 3, plays: 1, game: 'E', hand: 'SO H9 H7 E10 EK GK S8 S7' },
    { seat: 1, plays: 3, game: 'H-Solo', hand: 'SU H8 EK E9 G10 G7 S9 S8' },
  ] },
  { kind: 'gives little', rule: 'On a trick that is surely the other side\'s everybody lays a card without Augen.', positions: [
    { seat: 2, plays: 1, game: 'S', hand: 'HA H8 SU EK E9 GK G9 G7', played: 'EO', right: 'H8' },
    { seat: 3, plays: 1, game: 'G-Solo', hand: 'G10 G7 EK E9 SA S8 H10 HK', played: 'EO G9', right: 'G7' },
    { seat: 2, plays: 1, game: 'H-Solo', hand: 'S10 S9 SA EA E8 GK G8 G7', played: 'EO', right: 'S9 E8 G8 G7' },
    { seat: 4, plays: 1, game: 'Wenz', hand: 'S10 S7 EK E8 G9 HK H9 H8', played: 'SA S9 SK', right: 'S7' },
  ] },
  { kind: 'takes as the last', rule: 'The last to play takes a rich trick of the other side if he can.', positions: [
    { seat: 4, plays: 2, game: 'E', hand: 'HA HU H8 E9 EK S9 S8 SK', played: 'GK GA G9', right: 'HA HU H8' },
    { seat: 4, plays: 1, game: 'E', hand: 'H10 H7 SU E8 EK GK G9 G7', played: 'SA S7 S10', right: 'H10 H7 SU' },
    { seat: 4, plays: 1, game: 'G-Solo', hand: 'GA G8 EK E9 H10 HK H7 EA', played: 'SA S9 SK', right: 'GA G8' },
    { seat: 4, plays: 3, game: 'E', hand: 'EO SO GU H8 GK G9 S9 SK', played: 'H9 H10 HU', right: 'EO SO GU' },
  ] },
  { kind: 'takes with the right card', rule: 'He takes it with a Sau or a Zehn if she is enough, else with the lowest that is.', positions: [
    { seat: 4, plays: 2, game: 'E', hand: 'HA HU H8 E9 EK S9 S8 SK', played: 'GK GA G9', right: 'HA' },
    { seat: 4, plays: 1, game: 'E', hand: 'H10 H7 SU E8 EK GK G9 G7', played: 'SA S7 S10', right: 'H10' },
    { seat: 4, plays: 1, game: 'G-Solo', hand: 'GA G8 EK E9 H10 HK H7 EA', played: 'SA S9 SK', right: 'GA' },
    { seat: 4, plays: 3, game: 'E', hand: 'EO SO GU H8 GK G9 S9 SK', played: 'H9 H10 HU', right: 'GU' },
  ] },
  { kind: 'draws in a Solo', rule: 'Whoever plays a Solo leads trumps.', right: 'trump', positions: [
    { seat: 1, plays: 1, game: 'H-Solo', hand: 'EO GO EU HA H10 H8 GA S7' },
    { seat: 1, plays: 1, game: 'E-Solo', hand: 'EO HO SO GU EA E9 E7 SA' },
    { seat: 4, plays: 4, game: 'S-Solo', hand: 'EO GO HU SU S10 S9 S8 EA', played: 'GK G9 GA S8' },
  ] },
  { kind: 'trumps with an Unter', rule: 'Whoever plays a Solo trumps with an Unter and not with the Sau or Zehn, while somebody may still go over her.', positions: [
    { seat: 2, plays: 2, game: 'S-Solo', hand: 'EO HO GU SU SA S10 S8 GA', played: 'EA', right: 'GU SU' },
    { seat: 3, plays: 3, game: 'H-Solo', hand: 'GO SO EU HA H10 H9 H7 SA', played: 'G10 G7', right: 'EU' },
    { seat: 2, plays: 2, game: 'E-Solo', hand: 'EO GO HU EA E10 E9 E8 SK', played: 'HK', right: 'HU' },
  ] },
  { kind: 'stops drawing', rule: 'Once none of the others has a trump, whoever plays leads his plain cards.', right: 'plain', positions: [
    { seat: 1, plays: 1, game: 'G', hand: 'EO GO HO EU H9 H8 G9 SA', played: 'EO H7 HK SU GO SO HU H10 HO GU HA E7' },
    { seat: 2, plays: 2, game: 'E', hand: 'EO GO HO GU H10 H7 SA E8', played: 'H8 GO H9 HK EO EU HU SU HO SO HA G7' },
  ] },
];

/** Every position with its kind and its rule. */
export const POSITIONS = KINDS.flatMap(({ positions, ...kind }) => positions.map((position, at) => ({ ...kind, ...position, name: `${kind.kind} ${at + 1}` })));
/** The kinds that src/lib/customs.js has a function for: which hand is one for a Solo is not told in a few words. */
export const CUSTOMS = KINDS.map(({ kind }) => kind).filter(kind => kind !== 'plays alone');

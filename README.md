# Schafkopf

Bavarian Schafkopf for one person against three computer players, in the browser and above all on a phone, also without a connection:
<https://senegrom.github.io/schafkopf/>.

- [RULES.md](RULES.md): the rules, each with its source, and where the sources differ. Rufspiel, Wenz, Solo, Tout and Sie; Kontra and Re.
- `engine/schafkopf-core`: the rules in Rust, one deal from the cards to the payment; what a player knows of it as input for a network; the last
  tricks counted out, and a deal that is over from any of its cards on; and two players by rules of thumb, a plain one and a careful one, who plays
  in the app where one likes it easier, and wherever the network does not come. `engine/schafkopf-ffi` serves many deals at once to
  Python, `engine/schafkopf-wasm` one deal to the page.
- `neural`: a network that learns the game by playing against itself. Its layers are those of
  [the riichi mahjong player](https://github.com/senegrom/mahjong), which joins the network of [Mortal](https://github.com/Equim-chan/Mortal)
  with one of its own; the way it learns is PPO with the measure of a move from [arXiv 2605.19235](https://arxiv.org/abs/2605.19235).
- `web`: the app, in Svelte. Its words are all in `web/src/lib/words.de.js`. One plays with the cards one likes, from
  the list in `web/src/cards/sets.js`: five old packs from Altenburg, Frankfurt, Munich, Nuremberg and Würzburg, or plain ones drawn for the app. Only the chosen
  ones are loaded, and where each is from stands in `SOURCE.md` beside it.

```sh
cargo test                                          # the rules, with the worked examples of RULES.md
cargo run --example record -- 10 kontra             # ten whole deals played by chance, one a line
cargo build --release -p schafkopf-ffi              # the engine for Python (Windows for now)
python -m neural.train --name first --shape small   # training on a graphics card
python -m neural.duel runs/first/mean.pt --against careful            # a network alone against three players by rules of thumb,
python -m neural.duel runs/first/mean.pt --against runs/other/mean.pt  # or two networks at one table, on the same deals from every seat
```

```sh
cd web
npm ci
npm run wasm        # the engine for the page; needs wasm-pack 0.15 and Rust's target wasm32-unknown-unknown
npm run dev         # the page while it is worked on, and at /gallery.html all its pictures; VITE_LAN=1 also shows it to a phone in the same network
npm run verify      # all that GitHub checks of the page before main is published; needs Chrome
```

## The strong opponents

The other three are played by one of two networks: a small one of about three million weights, `mittel` in the settings, or a large one of 26.3 million,
`stark`, whose 55 MB are loaded only by those who choose it, or tips. Each is two towers over the 32 cards, one with Mortal's layers and one of its own, and a few
layers that weigh what both say of every move. It sees what its player knows, planes made by `engine/schafkopf-core/src/observe.rs`, and plays the open
move it rates highest: in the bidding, for Kontra and Re, and for every card. There are 238 of them by now; the last 33 add up the points and the tricks of
both sides, what is missing to 61 and to Schneider, and what is still out, and say with whom every card may still be, by all that can be concluded, and who
is surely with whom. The large network sees all of them, the small one the first 205. Both learned from nothing, by playing at all four seats, the small one
820,000 deals and the large one 5.5 million so far, with a judge beside them that saw every hand and said what each move was worth. This is what one seat of
theirs wins a deal, where a Rufspiel costs 20 and a Solo 50, all of it without the engine's help that they have in the page:

| | small | large | give or take |
|---|---|---|---|
| alone against three of the plain player | 6.8 | 8.3 | 0.4 |
| alone against three of the careful one | 5.5 | 7.8 | 0.4 |
| two of each at one table | −3.4 | 3.4 | 0.2 |

Neither of them counts, so in the page the engine does: it draws 16 deals that fit what the player knows, plays each to its end with all hands open, and
takes another card where that is paid better. For the small one it begins with the fifth trick, and any deals that fit will do
(`engine/schafkopf-core/src/endgame.rs`). The large one has learned to say who it thinks holds each card. So for it the engine begins with the fourth, and
draws the deals by how likely the network finds them (`engine/schafkopf-core/src/count.rs`), which brings 1.0 points a deal more, give or take 0.1. There
another card has to be paid more by one and a half times what chance alone makes of so few deals, and as long as that is open more are drawn, up to 64: so of
the cards that take the place of the network's one in forty-five is worse than it, where it was one in nine, and what they win in all is the same. Nothing else
ever takes the place of what the large one rates highest (`web/src/lib/advise.js`).

The small one has rules of thumb beside it as well (`web/src/lib/players.js`), for what it does and nobody at a table would. Where the last to play would
give the other side a Sau or a Zehn for nothing, or keep one from his own, he does not; of two trumps that are worth as much the higher one is not thrown
away; and with three trumps or fewer, or with four and no Ober, it calls no Sau but says "Weiter", which costs it nothing and spares its partner. With all
this it wins 3.3 points a deal against three of itself without it, and 8.3 against three of the careful player. The large one, as it was after 3.7 million
deals, with the counting of the small one and these rules, won 8.7 against those and 2.0 against three of the small one. All of these are right to 0.4.

```sh
python -m neural.export runs/third/mean.pt network.onnx   # as ONNX, played against the network itself on real positions
python -m neural.web network.onnx web                     # into web/network, its weights at half their size, with deals for the page's tests
python -m neural.web large.onnx web --as large --deals 3  # the large one, beside the small one
```

The page loads each that it needs in a worker of its own with ONNX Runtime, built with only the operators that such networks need, once for all; both files are
checked by their SHA-256 and kept for play without a connection, piece by piece as they come, and a new version of the page brings along the networks that
were used last. Until they are there, and wherever they fail, the careful player moves.

## Tips

The page can say what the strong opponents would do in your place, from the first word to the last card: when you ask for it or at every question and, if
you like, with how much the network is for each move. All of that is off until you choose it under "Hilfe".

A tip is the move that the large network rates highest, whoever your opponents are, and from the fourth trick on what counting makes of it. The strong ones move
by the same function (`web/src/lib/advise.js`), so they would do in your place just what the tip says. No rule of thumb changes a tip or holds it back. It is made of
what you know yourself and never of the other hands, and it plays nothing. One question may have none: whoever has said that he plays, with a hand on which the
network does so less than once in a hundred times, has to name a game, and that it has not learned with such a hand.

Against the strong opponents tips and table have one and the same network. Against the others the large one, 55 MB, is loaded beside that of the table, and is
there for as long as tips are on (`web/src/lib/networks.js`). Without it there is no tip, and the line says why. The table never waits for one: its network
has a worker of its own. The strong opponents are asked before you, and wait at most for an answer that their network has begun, on a slow phone half a second
or more, where you play before your tip has come. Your own time for Kontra waits for a tip.

What stands behind it the engine finds (`engine/schafkopf-core/src/facts.rs`): what the card is sure to do, however the other cards lie, or how strong your hand
is. Beside that stands how much the network is for each move, and where a card was counted out.

Why it does so stands there as a rule of thumb that everybody knows who plays, where there is one (`web/src/lib/reasons.js`): only if at least nine tenths of what the
network gives to the moves that the rule is about are for those that keep it, and never one that the tip breaks. Nobody has taught it such rules: it has learned
from playing against itself alone, and has found most of them by itself, so that its own first choice keeps to them about so often, as counted in 544 deals:

- in words: it passes after somebody who plays, unless its hand is one for a Wenz or a Solo, 100 %, says no Kontra without a sure trick in trumps 100 %, plays with
  six trumps, or with five if two are high and a Sau is beside them, 90 %, calls the Sau of its shortest suit 89 %;
- as it leads: a plain suit against one who plays alone 99 %, trumps in its own Solo 98 %, the Unter first in its own Wenz 89 %;
- as it follows: it takes a rich trick as the last 97 %, puts no trump on a plain trick of its own side except to add Augen 93 %, lays no Augen on a sure trick of the
  other side 92 %, goes over no sure trick of its own side except to add Augen 88 %, and smears on it 88 %;
- but it passes with a weak hand, of three trumps or fewer or of four and hardly a high one, only 75 %, seeks the called Sau 42 %, and has run away with her in 2 of
  9 cases.

## Looking back

After each deal, also one that was thrown in, one can go through one's own decisions once more with all hands open: "Rückblick", on the bill. Of each it says what
the card did, or how strong the hand was; what the strong opponents would have done in that place, and how clearly; and with how many Augen the deal would have
ended with open cards. What a card does is found as for a tip, from what the player could know then, but told so that it holds by the open hands too: of somebody
who might have gone over it, that he was still to come.

What they would have done comes from the function that gives the tips (`web/src/lib/advise.js`): it is asked by what the player knew then, and whoever his opponents
were it asks the large network. So it is the move that this one rates highest, and from the fourth trick on what counting makes of it. No rule of thumb has a part in
that here either, and no sentence says how one usually plays. A mark for something quite else is no reproach: that the network was sure does not say that it was
right. Of a game that somebody names with a hand on which it would have passed it says nothing, as there is no tip. Where it is not on the device all the rest
stands there without it, and a button says what it costs to load it, once 55 MB. It is let go as the review is closed, unless tips or opponents need it.

What a card comes to if from there on all four see everything and play their best the engine counts out (`engine/schafkopf-core/src/open.rs`), in a worker of its
own (`web/src/lib/reckoner.js`). After 20 million positions it gives up, which happens with one first card in some 250 and with none of the later tricks.

All hands are told of a deal that is over, and of no other: the engine makes a `Review` of nothing else, and in the page only `web/src/lib/review.js` and that worker
may ask for one. The last sixty deals are kept in the browser, with what was found in them, so that a deal opened again is there at once.

## An evening with real cards

Under "Hilfe" the page also has the bill for a game that was played at another table, with real cards: "Abrechnung". One taps in who played, what and with
whom, the points of that side, the Laufende and what else counts, and there stands at once what the game costs and what each of the four gets for it. Once it is
written down it is in their totals, and the last ten games can be taken back. All of that stays in the browser, apart from the evening against the computer, and
needs no network and no connection.

What a game costs, what is still missing and what cannot have been comes from the engine alone (`engine/schafkopf-core/src/price.rs`), by the same function that
settles the deals of the game, so there is no second tariff. A test holds it to every bill of 500 deals and to the examples of [RULES.md](RULES.md).

## Licence

GNU Affero General Public License, version 3 or later; see [LICENSE](LICENSE). The layers of Mortal's network are Equim-chan's, under the
same licence; ONNX Runtime is Microsoft's, under the MIT licence. What else is in the page is named in
[web/public/LICENSE.txt](web/public/LICENSE.txt), which it hands out.

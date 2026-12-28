# Schafkopf

Bavarian Schafkopf for one person against three computer players, in the browser and above all on a phone, also without a connection:
<https://senegrom.github.io/schafkopf/>.

- [RULES.md](RULES.md): the rules, each with its source, and where the sources differ. Rufspiel, Wenz, Solo, Tout and Sie; Kontra and Re.
- `engine/schafkopf-core`: the rules in Rust, one deal from the cards to the payment; what a player knows of it as input for a network; cards
  counted out; and two players by rules of thumb, a plain one and a careful one, who plays in the app where one likes it easier, and wherever
  the network does not come. `engine/schafkopf-ffi` serves many deals at once to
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

The other three are played by one of two networks: a small one of about three million weights, `mittel` in the settings, or a large one of 27.2 million,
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

Neither of them counts, so in the page the engine does: it draws deals that fit what the player knows, plays each to its end with all hands open, and takes
another card where that is paid better by two points on average. For the small one it begins with the fifth trick, and any 16 deals that fit will do
(`engine/schafkopf-core/src/endgame.rs`). The large one has learned to say who it thinks holds each card. So for it the engine begins with the third trick,
and draws 64 deals by how likely the network finds them (`engine/schafkopf-core/src/count.rs`). Nothing else ever takes the place of what the large one rates
highest (`web/src/lib/advise.js`). This is what each step has brought it, in points a seat and deal, with two seats of either at one table:

| | against | | give or take |
|---|---|---|---|
| from the fifth trick on, over 16 deals that the network finds likely | over any 16 that fit | 0.62 | 0.10 |
| the same from the fourth trick on | from the fifth over any 16 | 1.00 | 0.14 |
| the same over 64 deals | over 16 | 0.31 | 0.10 |
| the same from the third trick on, as in the page | from the fourth | 0.54 | 0.26 |
| from the third trick on, but over 16 deals | from the fourth over 16 | 0.16 | 0.16 |
| the network after 5.5 million deals | after 3.7 million, both counted out from the fourth trick on over 16 | 0.68 | 0.20 |

Most cards are counted out in a hundredth of a second at a desk and in a tenth of one on a slow phone, but there one in some thousands takes almost two
seconds. So the engine that counts them has a worker of its own (`web/src/lib/reckoner.js`), and the strong opponents think within the pause that they make
anyway. The effort is a number of deals, and of positions for the one card in three hundred of the third trick that would take too long, but never a time: the
same position has the same answer on every device. Where the worker does not come, the engine on the page counts from the fourth trick on over 16 deals.

The small one has rules of thumb beside it as well (`web/src/lib/players.js`), for what it does and nobody at a table would. Where the last to play would
give the other side a Sau or a Zehn for nothing, or keep one from his own, he does not; of two trumps that are worth as much the higher one is not thrown
away; and with three trumps or fewer, or with four and no Ober, it calls no Sau but says "Weiter", which costs it nothing and spares its partner. With all
this it wins 3.3 points a deal against three of itself without it, and 8.3 against three of the careful player. The large one, as it was after 3.7 million
deals, with the counting of the small one and these rules, won 8.7 against those and 2.0 against three of the small one. All of these are right to 0.4.

```sh
python -m neural.export runs/third/mean.pt network.onnx   # as ONNX, played against the network itself on real positions
python -m neural.web network.onnx web                     # into web/network, its weights at half their size, with deals for the page's tests
python -m neural.web large.onnx web --as large --deals 3  # the large one, beside the small one, and what counting makes of its cards
python -m neural.counted web                              # cards that the training's library counts out, for the page's engine to find the same
python -m neural.duel runs/full/mean.pt --counting 3 64 --against runs/full/mean.pt --its-counting 4 16   # what more counting brings
```

The page loads each that it needs in a worker of its own with ONNX Runtime, built with only the operators that such networks need, once for all; both files are
checked by their SHA-256 and kept for play without a connection, piece by piece as they come, and a new version of the page brings along the networks that
were used last. Until they are there, and wherever they fail, the careful player moves.

## Tips

The page can say what the strong opponents would do in your place, from the first word to the last card: when you ask for it or at every question and, if
you like, with how much the network is for each move. All of that is off until you choose it under "Hilfe".

A tip is the move that the large network rates highest, whoever your opponents are, and from the third trick on what counting makes of it. The strong ones move
by the same function (`web/src/lib/advise.js`), so they would do in your place just what the tip says. No rule of thumb changes a tip, holds it back or comments
on it. It is made of what you know yourself and never of the other hands, and it plays nothing. One question has none: whoever has said that he plays, where
the network would have passed, has to name a game with a hand for which it has never learned to.

Against the strong opponents tips and table have one and the same network. Against the others the large one is loaded beside that of the table, once 55 MB, and
is there for as long as tips are on (`web/src/lib/networks.js`). Without it there is no tip, and the line says why. The table never waits for one: its network
has a worker of its own. The strong opponents are asked before you, and wait at most for an answer that their network has begun, on a slow phone half a second
or more, where you play before your tip has come; what is being counted out for you is given up at once. Your own time for Kontra waits for a tip.

What stands behind it the engine finds (`engine/schafkopf-core/src/facts.rs`): what the card is sure to do, however the other cards lie, or how strong your hand
is. Beside that stands how much the network is for each move, and where a card was counted out.

## Licence

GNU Affero General Public License, version 3 or later; see [LICENSE](LICENSE). The layers of Mortal's network are Equim-chan's, under the
same licence; ONNX Runtime is Microsoft's, under the MIT licence. What else is in the page is named in
[web/public/LICENSE.txt](web/public/LICENSE.txt), which it hands out.

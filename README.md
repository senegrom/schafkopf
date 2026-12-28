# Schafkopf

Bavarian Schafkopf for one person against three computer players, in the browser and above all on a phone, also without a connection:
<https://senegrom.github.io/schafkopf/>.

- [RULES.md](RULES.md): the rules, each with its source, and where the sources differ. Rufspiel, Wenz, Solo, Tout and Sie; Kontra and Re.
- `engine/schafkopf-core`: the rules in Rust, one deal from the cards to the payment; what a player knows of it as input for a network; the last
  tricks counted out; and two players by rules of thumb, a plain one and a careful one, who plays in the app where one likes it easier, and wherever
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

The other three are played by one of two networks: a small one of about three million weights, `mittel` in the settings, or a large one of 26.3 million,
`stark`, whose 53 MB are loaded only by those who choose it. Each is two towers over the 32 cards, one with Mortal's layers and one of its own, and a few
layers that weigh what both say of every move. It sees what its player knows, planes made by `engine/schafkopf-core/src/observe.rs`, and plays the open
move it rates highest: in the bidding, for Kontra and Re, and for every card. There are 238 of them by now; the last 33 add up the points and the tricks of
both sides, what is missing to 61 and to Schneider, and what is still out, and say with whom every card may still be, by all that can be concluded, and who
is surely with whom. They came later, and the two networks in the page learned from the first 205. Both learned from nothing, by playing at all four seats,
the small one 820,000 deals and the large one 3.7 million so far, with a judge beside them that saw every hand and said what each move was worth. This is
what one seat of theirs wins a deal, where a Rufspiel costs 20 and a Solo 50, all of it without the engine's help that they have in the page:

| | small | large | give or take |
|---|---|---|---|
| alone against three of the plain player | 6.8 | 7.9 | 0.4 |
| alone against three of the careful one | 5.5 | 7.3 | 0.4 |
| two of each at one table | −2.9 | 2.9 | 0.2 |

In the page the engine stands at its side (`web/src/lib/advise.js`), for what a network that learns from payments alone does badly. It does not count, so
from the fifth trick on the engine does (`engine/schafkopf-core/src/endgame.rs`): it draws 16 deals that fit what the player knows, plays each to its end
with all hands open, and takes another card where that is paid better. Where the last to play would give the other side a Sau or a Zehn for nothing, or
keep one from his own, he does not; and of two trumps that are worth as much nobody throws the higher one away. With three trumps or fewer, or with four
and no Ober, the network calls no Sau but says "Weiter", which costs it nothing and spares its partner. With all this the small one wins 3.3 points a deal
against three of itself without it, 8.3 against three of the careful player, and the large one 8.7; and the large one wins 2.0 against three of the small
one, give or take 0.4 each.

```sh
python -m neural.export runs/third/mean.pt network.onnx   # as ONNX, played against the network itself on real positions
python -m neural.web network.onnx web                     # into web/network, its weights at half their size, with deals for the page's tests
python -m neural.web large.onnx web --as large --deals 3  # the large one, beside the small one
```

The page loads the one that is chosen in a worker with ONNX Runtime, built with only the operators that such networks need, once for all; both files are
checked by their SHA-256 and kept for play without a connection, piece by piece as they come, and a new version of the page brings along the network that
was played with last. Until they are there, and wherever they fail, the careful player moves.

## Tips

The page can say what the strong opponents would do in your place, from the first word to the last card: when you ask for it or at every question and, if
you like, with how much the network is for each move. All of that is off until you choose it under "Hilfe". A tip goes through the same advice as the
moves of the strong opponents, with the engine at its side, and comes from the network that they play with; against the simple ones it is the small one's.
It is made of what you know yourself and never of the other hands, and it plays nothing. Your own time for Kontra waits for it. The others are asked for
their moves first, and wait at most until an answer is there that the network has begun: with the large one on a slow phone that may be half a second or more,
where you play before your tip has come. What stands behind it the engine finds (`engine/schafkopf-core/src/facts.rs`): what the card is sure to do, however
the other cards lie. Where the tip breaks a custom that everybody has who teaches the game (`web/src/lib/customs.js`), it says what is usual.

A network that learned by playing against itself has habits that nobody would teach. So its tips were measured before the first one was shown
(`web/scripts/measure-help.mjs`): 29 such customs are held against every move of whole deals that the network plays with itself, and against its tips in a
hundred made-up positions, and wherever it moves otherwise both moves are played out. No custom says anything of a Re or a late Tout, nor of the game that
somebody has to name who has said yes where the network would have passed; there its answer is held against the other one. Mostly its own is worth as much.

Up to the fourth trick the page gives no such tip where whole deals say, by two errors, that the network's own move is worth less; where they do not tell,
if it was worth less in one of the positions; nor where it may be worth less by more than five points for all that they tell. From the fifth trick on the
engine counts. The numbers stand in `web/src/lib/measurements.js`, for each network by its checksum, and what follows from them in
`web/src/lib/measured.js`. A network that nobody has measured gives no tip against any custom, so whoever publishes another one measures it as well:

```sh
gh workflow run measure --ref the-branch                      # four parts, for which GitHub's machines take up to four hours
cd web && node scripts/measure-help.mjs --enter found/*/help-measured.json     # what they have found goes into measurements.js
```

## Looking back

After each deal, also one that was thrown in, the page goes through the player's decisions once more, with all hands open. At each of them it asks the same advice as
a tip, by what he knew then, and says where he did something else. A mark for something quite else is no reproach: to be sure is not to be right. Where the
network was measured to err too often nothing is said of him, as there is no tip. Beside that stands what every card of his would have come to if from there on all four
had seen everything and played their best. That the engine counts out (`engine/schafkopf-core/src/open.rs`), in a worker of its own, and gives up after 20 million
positions, which only a first trick ever needs.

All of it is said of a deal that is over: the engine makes a `Review` of no other, and in the page only `web/src/lib/review.js` and that worker may ask for one. The last
sixty deals are kept in the browser, with what was found in them, so that a deal opened again is there at once.

## Licence

GNU Affero General Public License, version 3 or later; see [LICENSE](LICENSE). The layers of Mortal's network are Equim-chan's, under the
same licence; ONNX Runtime is Microsoft's, under the MIT licence. What else is in the page is named in
[web/public/LICENSE.txt](web/public/LICENSE.txt), which it hands out.

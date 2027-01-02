# Schafkopf

Bavarian Schafkopf for one person against three computer players, in the browser and above all on a phone, also without a connection:
<https://senegrom.github.io/schafkopf/>.

- [RULES.md](RULES.md): the rules, each with its source, and where the sources differ. Rufspiel, Wenz, Solo, Tout and Sie; Kontra and Re.
- `engine/schafkopf-core`: the rules in Rust, one deal from the cards to the payment; what a player knows of it as input for a network, and all that
  he can conclude; cards counted out, and a deal that is over from any of its cards on; and two players by rules of thumb, a plain one and a careful one, who plays in
  the app where one likes it easier, and wherever the network does not come. `engine/schafkopf-ffi` serves many deals at once to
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
`stark`, whose 55 MB are loaded only by those who choose it, or tips, or say so as they look back at a deal. Each is two towers over the 32 cards, one with Mortal's
layers and one of its own, and a few layers that weigh what both say of every move. It sees what its player knows, planes made by `engine/schafkopf-core/src/observe.rs`, and plays the open
move it rates highest: in the bidding, for Kontra and Re, and for every card. There are 238 of them by now; the last 33 add up the points and the tricks of
both sides, what is missing to 61 and to Schneider, and what is still out, and say with whom every card may still be, by all that can be concluded, and who
is surely with whom. The large network sees all of them, the small one the first 205. Both learned from nothing, by playing at all four seats, the small one
820,000 deals and the large one 41.0 million, with a judge beside them that saw every hand and said what each move was worth. This is what one seat of
theirs wins a deal, of the large one as it was after 5.5 million, where a Rufspiel costs 20 and a Solo 50, all of it without the engine's help that they have
in the page:

| | small | large | give or take |
|---|---|---|---|
| alone against three of the plain player | 6.8 | 8.3 | 0.4 |
| alone against three of the careful one | 5.5 | 7.8 | 0.4 |
| two of each at one table | −3.4 | 3.4 | 0.2 |

Neither of them counts, so in the page the engine does: it draws deals that fit what the player knows, plays each to its end with all hands open, and takes
another card where that is paid better by two points on average. For the small one it begins with the fifth trick, and any 16 deals that fit will do
(`engine/schafkopf-core/src/endgame.rs`). The large one has learned to say who it thinks holds each card. So for it the engine begins with the second trick,
and draws 64 deals by how likely the network finds them, and 192 from the third on, where each is counted out much faster
(`engine/schafkopf-core/src/count.rs`). There the lead of another card also has to be more than chance: one and a half times its own error over these deals. Of
the cards from the third trick on that so took the place of the network's own over 64 deals, 2 of 248 were worse than it, held against 1,200 other deals each,
where it was 11 of 293 without that, and what they win is 3 % less. In the second trick it is oftener wrong: 149 of
1,819 were worse, over 1,024 other deals each, but what these lose is less than 3 % of what the rest win. Nothing else ever takes the place of what the large
one rates highest (`web/src/lib/advise.js`). This is what each step has brought it, in points a seat and deal, with two seats of either at one table:

| | against | | give or take |
|---|---|---|---|
| from the fifth trick on, over 16 deals that the network finds likely | over any 16 that fit | 0.62 | 0.10 |
| the same from the fourth trick on | from the fifth over any 16 | 1.00 | 0.14 |
| from the fourth trick on, over 64 deals | over 16 | 0.37 | 0.05 |
| from the third trick on, over 64 deals | from the fourth over 64 | 0.43 | 0.05 |
| both of these together | from the fourth over 16 | 0.76 | 0.06 |
| from the second trick on, over 64 deals | from the third over 64 | 0.14 | 0.02 |
| the same, but over 192 deals from the third trick on | over 64 in all of them | 0.17 | 0.04 |
| the network after 5.5 million deals | after 3.7 million, both counted out from the fourth trick on over 16 | 0.68 | 0.20 |
| the network after 7.0 million deals | after 5.5 million, counted out in the same way | 0.30 | 0.08 |
| the network after 16.4 million deals | after 7.0 million, both counted out from the second trick on over 64 | 0.26 | 0.08 |
| the network after 28.7 million deals | after 16.4 million, counted out in the same way | 0.18 | 0.05 |
| the network after 41.0 million deals | after 28.7 million, both over 192 deals from the third trick on | 0.05 | 0.04 |

The third, fourth and fifth are from 17,869 deals that the page's own code played against itself, all before the lead had to be more than chance, which costs
next to nothing. The sixth and the seventh are from 36,327 and 13,311 deals of the same kind, with that rule on both sides.

Most cards are counted out in a few hundredths of a second at a desk and in a quarter of one on a slow phone, and the later ones sooner; but on such a phone the
slowest of the second and the third trick take more than a second. So the engine that counts them has a worker of its own (`web/src/lib/reckoner.js`), and the
strong opponents mostly think within the pause that they make anyway. The effort is a number of deals, and of positions for whatever would take too long, but
never a time: the same position has the same answer on every device. Three cards in ten of the second trick come to that end and are counted over fewer deals,
and two in ten of the third. It is the same end for all, so nobody waits longer for a card of a later trick than for the slowest of the second. By what the cards are worth over a thousand other deals each, four fifths of what
counting the second trick would bring without any end are left with it. Where the worker does not come, the engine on the page counts from the fourth trick on,
over 16 deals, and over 64 where another card leads in these.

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

### What the training learns from beside its own games

In four of five deals of the training (`--counted`) the engine counts out the last tricks for all four, and what comes before them is learned for endings that are
played so. Of half of these cards (`--told`) the network is told what each open one brings on average over the deals that were counted, and learns to
play those that bring more. From the other half it learns nothing.

Kontra and Re are asked for before the lead and once more at the first card. Whoever is for it says so the first time, so in self-play the second question would
come only to hands that are against it. With `--held` a share of these first words is turned into a no, from which nothing is learned. When these players are asked
once more, half of them say it whatever they draw, and from that answer the network learns as from any other.

Whoever calls a Sau makes somebody a partner who was not asked, and who pays as much as the caller where they lose. The network learns from its own payment, in which
that does not show. So with `--thin` a call costs something in the lesson if it is made with a hand on which nobody would call a Sau, three trumps or fewer, or
four and no Ober: it is learned from as if it had paid so many points less. That is so in the lesson alone. It changes no payment, no measurement and nothing in the
app. Without `--held` and `--thin` neither of these two is done.

## Tips

The page can say what the strong opponents would do in your place, from the first word to the last card: when you ask for it or at every question and, if
you like, with how much the network is for each move. All of that is off until you choose it under "Hilfe".

A tip is the move that the large network rates highest, whoever your opponents are, and from the second trick on what counting makes of it. The strong ones move
by the same function (`web/src/lib/advise.js`), so they would do in your place just what the tip says. No rule of thumb changes a tip or holds it back. It is made of
what you know yourself and never of the other hands, and it plays nothing. One question may have none: whoever has said that he plays, with a hand on which the
network does so less than once in a hundred times, has to name a game, and that it has not learned with such a hand. And whoever is asked for a Kontra or a Re once
more, as the first card lies, is told what the network would have said before that card, if that was one: in its own games it has met the second question only with
hands with which it had just said no. A strong opponent is not asked for that again, as he has just said no to it himself.

Against the strong opponents tips and table have one and the same network. Against the others the large one, 55 MB, is loaded beside that of the table, and is
there for as long as tips are on (`web/src/lib/networks.js`). Without it there is no tip, and the line says why. The table never waits for one: its network
has a worker of its own. The strong opponents are asked before you, and wait at most for an answer that their network has begun, on a slow phone half a second
or more, where you play before your tip has come; what is being counted out for you is given up at once. Your own time for Kontra waits for a tip.

There are tips on request, with every question, or only as a warning ("nur warnen", `web/src/lib/warn.js`). Then the network is asked as soon as you have a card to
play, and nothing is seen of it until you lift one that costs something: the line over the hand says how much, and a second tap plays it all the same. Which
card the network would play it does not say; "Tipp" stands there from then on and does. In the first trick, where nobody knows what a card costs, it only says
that the KI advises against it, where that gives it less than 5 in 100 and its own 60 or more. You are warned of just those cards of which the look back would tell
you later that they have cost something, and by the same number. At a word you are not warned, and no time of yours waits for it. Only where you are asked for
Kontra or Re and could play a card instead, which says no, you are warned of that card as well: the network is asked what it would play if you said no and nobody
else doubled either, and "Tipp" there is about the word. Since the warning comes between two taps, a card takes two of them as long as you have chosen that, with a
mouse too. A deal counts as one with tips once you have been warned in it.

What stands behind it the engine finds (`engine/schafkopf-core/src/facts.rs`): what the card is sure to do, however the other cards lie, or how strong your hand
is. Beside that stands how much the network is for each move, and where a card was counted out. From the second trick on there is a row for every card that may
go, and at its end how many points it brings less than the tip on average, or that it makes hardly a difference, counted as for the look back (below). That is
counted only once you look there, or are to be warned, after the tip and after the cards of the table. It changes no tip, which is the move of the network as before.

Why it does so stands there as a rule of thumb that everybody knows who plays, where there is one (`web/src/lib/reasons.js`): only if at least nine tenths of what the
network gives to the moves that the rule is about are for those that keep it, and never one that the tip breaks. Whoever looks back at another card than that of the KI
reads none that his own keeps as well, as that would not tell the two apart. Nobody has taught it such rules: it has learned
from playing against itself alone, and has found most of them by itself, so that its own first choice keeps to them about so often, as counted in 544 deals of the network after 5.5 million:

- in words: it passes after somebody who plays, unless its hand is one for a Wenz or a Solo, 100 %, says no Kontra without a sure trick in trumps 100 %, plays with
  six trumps, or with five if two are high and a Sau is beside them, 90 %, calls the Sau of its shortest suit 89 %;
- as it leads: a plain suit against one who plays alone 99 %, trumps in its own Solo 98 %, the Unter first in its own Wenz 89 %;
- as it follows: it takes a rich trick as the last 97 %, puts no trump on a plain trick of its own side except to add Augen 93 %, lays no Augen on a sure trick of the
  other side 92 %, goes over no sure trick of its own side except to add Augen 88 %, and smears on it 88 %;
- but it passes with a weak hand, of three trumps or fewer or of four and hardly a high one, only 75 %, seeks the called Sau 42 %, and has run away with her in 2 of
  9 cases.

## Keeping count

"Mitzählen", under "Hilfe", does what a good player does in his head: in the lower corners of the table stand the trumps that the others still have, each at its place, the Augen of both
sides and what they lack, how many cards of each plain suit are out, with Sau, Zehn and König, and who can have the called Sau; at a name what somebody has none of any more; and in the line
what a lifted card does, and for a moment what has just become certain, but never in place of who takes a full trick, and once it is one's turn for two seconds at most. "Noch draußen", one press on a field or D, has every card that is out, with who has it where that is
certain, and who can have what. It is off until it is chosen, and nobody plays a millisecond later for it. At the real table it is the same sheet, and on one's own turn the same fields where no tip is.

All of that is certain, and nothing in it is how one usually plays. It follows from the rules, from one's own cards and from what everybody has said and played, down to who must have
had a card of his suit to name his game, or four of it to run away. The engine finds it by asking for deals in which all of that can have been (`engine/schafkopf-core/src/tally.rs`): what is so in
every one of them is certain, and there is no other way to be. The tests go through every deal that fits, from the sixth trick on one by one and before that by sorts of cards: what is told is so in all of them, and whatever they
all have in common is told. In the page every word of it is held to all four hands as they lie, and to others that would fit (`web/tests/counting.test.js`).

"Die KI schätzt" stands apart from that: who the large network thinks has which card. It says so with every answer, for its own use as it counts cards out. It is asked by what one knows oneself, on
one's own turn alone, where it is on the device, and what it says is fitted to what is certain (`web/src/lib/reading.js`). Whether it can be believed was measured first, in 2,400 whole deals
(`web/scripts/measure-reading.mjs`). Of all cards that it gives somebody with so much in a hundred, so many are with him:

| it says | against `stark` | against `mittel` | against `einfach` |
|---|---|---|---|
| 45 to 60 %, on average 51 | 51 | 48 | 45 |
| 60 to 80 %, on average 68 | 69 | 62 | 57 |
| 80 to 95 %, on average 87 | 87 | 77 | 70 |

It has learned from players like itself, and knows those well. How the cards of the others lie it takes for clearer than it is. So what it says of them is held back by as much as 900 of these
deals have shown, and in all the others, from which these numbers are, it keeps what it says then:

| it says | against `stark` | against `mittel` | against `einfach` |
|---|---|---|---|
| 45 to 60 %, on average 51 | 51 | 51 | 51 |
| 60 to 80 %, on average 68 | 69 | 68 | 68 |
| 80 to 95 %, on average 87 | 87 | 84 | 89 |

These are right to 0.4, 0.7 and 0.8 against the strong ones, and to twice that against the others. Is it better than what is certain alone, by which a card is as likely with each who can have it? In nats
a card, less being better, that is 1.03 by what is certain and 0.90 by the network against the strong ones, 1.03 and 0.94 against `mittel`, 1.04 and 0.99 against `einfach`, and in every trick it is ahead.

It can be right on the whole and wrong of one sort of card, and so it was: where the opponents of `einfach` have their Ober it is wrong more often than right. Held back like all the rest, of
what it gave 60 to 80 % only 44 in a hundred were so, and of what it gave more than that 21. So against them it says nothing of the Ober but what is certain, and of the Zehner half as much as of the others. By sorts of cards, of a hundred
that are shown with 60 to 80 %, on average 68, and with 80 % or more, on average 91, so many are so:

| | against `stark` | against `mittel` | against `einfach` |
|---|---|---|---|
| Ober | 71, 94 | 71, 88 | 56, hardly ever shown |
| Unter | 67, 91 | 64, 80 | 71, 87 |
| Sauen | 72, 93 | 61, 91 | 66, 93 |
| Zehner | 68, 89 | 67, 88 | 65, 93 |
| Könige | 68, 91 | 72, 95 | 69, 89 |

Against the strong ones these are right to about 2, against the others to 2 to 5, and to 8 for the 50 Ober that were shown with 60 to 80 %, for which the hands themselves leave little else. With real cards nobody has
measured it: there it is held back the most, as against `einfach`, the Ober too, and the sheet says that it is a rough guess.

## Looking back

After each deal, also one that was thrown in, one can go through one's own decisions once more with all hands open: "Rückblick", on the bill, or on
the table where nobody has played. Of each it says what the card did, or how strong the hand was; what the strong opponents would have done in that place, and
by which rule of thumb, if there is one; how many points their card brings more on average, and in how many of the possible deals it is the better one; and with how many Augen the deal would have ended with open cards.
On top stands what one's own cards have given away from the second trick on, or, if that is nothing but a word or the first card was another than theirs, how
often one did as they would have. What a card does is found as for a tip, from what the player could know then, but told so
that it holds by the open hands too: of somebody who might have gone over it, that he was still to come.

What they would have done comes from the function that gives the tips (`web/src/lib/advise.js`): it is asked by what the player knew then, and whoever his opponents
were it asks the large network. So it is the move that this one rates highest, and from the second trick on what counting makes of it. No rule of thumb has a part in
that here either: one stands there only as behind a tip, for what the network itself has done by it, and never about what the player did. Of a word and of the first
card it is told how clearly the network was for something else, which is no reproach: that it was sure does not say that it was right. A card that is worth the same as its own, with nobody else's between them, counts as
that one. Of a game that somebody names with a hand on which it would have passed it says nothing, as there is no tip, and it is no measure for a Tout, which it hardly
ever names. Where it is not on the device all the rest stands there without it, and a button says what it costs to load it, once 55 MB, which can be called off. It is let go as the review is closed, unless tips or opponents need it.

From the second trick on it is counted what a card has cost: 128 deals are drawn that fit what the player knew, the likelier ones oftener by what the network
says of the other hands, and every open card is counted out to the end in each of them. What the network's own card is paid more on average is what another one
has cost beside it (`Deal.apart` in the engine). These are not the deals by which its own card was chosen, or the lead of that one would be told too large.
Counting sees all hands, and so it punishes a mistake harder than play does. How much harder was tried with 97,000 cards that were played otherwise, each in a
deal that the network then played to its end: of a point that is counted 0.7 are paid in the second to the fourth trick, 0.85 in the fifth and the sixth, and
all of it in the seventh, and that much the page tells (`web/src/lib/cost.js`). Under two points, and where the counting is not sure of it, it says that there
is hardly a difference. That a card would have been better than the network's own it never says: where the counting found one it was not so. Of a word and of
the first trick nobody knows any of this, and nothing is said. The strong opponents do not ask for it, and neither they nor a tip take a moment longer for it.
Such an average says little of where it comes from: of 1,188 cards that had cost something the network's own was better in 32 of 100 deals, and in 65 it made no difference. So the
look back says that too, by the same 128 deals and in tenths of them: "besser in 3 von 10 Verteilungen, sonst gleich". And where a card of one's own has cost something, the engine looks for
a case in which it would have been the better one (`Deal.onlyIf`): that one of the others has a certain Sau, a Zehn or one of the three highest trumps that are out, or none of a suit or of the
trumps. It draws 200 deals, takes the case that shows most clearly in them, and tells it only if it shows again in 200 others: "Deine nur, wenn Toni die Eichel-Sau hat." There is one for
about one such card in fourteen, and of 76 that were told all 76 were so in a thousand further deals. That is asked last, when everything else of the deal is there, and only by who looks at it:
neither the list of earlier deals nor a tip asks for it. Its sentence has its room from the start, so that nothing moves as it comes. Both are kept with the deal; what an older version has kept
stands as it was, and only this is counted for it once the deal is opened.

What stands on top in all was tried with 11,173 deals, each played twice by the page's own code: by four strong opponents, and with a weaker player in the first
place from the second trick on. It told him that he had given away 6.8 points a deal, and he was paid 7.5 less, give or take 0.5.

What a card comes to if from there on all four see everything and play their best the engine counts out (`engine/schafkopf-core/src/open.rs`), in a worker of its
own (`web/src/lib/reckoner.js`). After 20 million positions it gives up, which happens with one first card in some 250 and with none of the later tricks.

All hands are told of a deal that is over, and of no other: the engine makes a `Review` of nothing else, and of one with real cards it tells no card that nobody has seen.
In the page only `web/src/lib/review.js` and that worker may ask for one. The last sixty deals are kept in the browser, with what was found in them, so that a deal
opened again is there at once.

"Frühere Spiele", under "Hilfe" and in the menu of the real table, each for its own, is the list of these sixty: who has played what, what it has brought, and what one's own cards
have given away in it, just as the look back at the deal says it. A tap opens that, and whoever closes it finds the list where it was. Where nobody has looked at a deal yet, "Alle
nachrechnen" has the large network go through them (`web/src/lib/auditor.js`), the newest first, by the same code as the look back (`web/src/lib/review.js`): it is asked
only for what the sum hangs on, each deal once, and never before somebody presses. It ends at "Halt" and as the list is closed, stands still while one looks at a deal, and what
it has found by then stays. Where the browser has no room for all of that, the newest deals keep theirs, and where two windows look at the same deal, what each
has found is put together (`web/src/lib/deals.js`).

Over the list stands what one gives away on average in the last twenty deals, and in those before. Only deals without tips count there that the network has judged whole, and there
have to be ten of them: one that was thrown in has no such sum, and where there are too few for that reason the line says how many are missing. One in which the cards have cost
nothing, but a word or the first card was another than the network's, counts as nothing given away, though its row does not say so: left out it would leave the worse deals alone. The tests hold what the list says of a deal to what its look back finds by itself (`web/tests/auditor.test.js`), with the large network
too (`web/tests/earlier-large.test.js`).

## The side table

A second table beside one's own, which stands still behind it. From any step of the look back "Ab hier nochmal" deals the same cards again, with all that was said and
played before that step, and one plays on oneself, against the opponents that are set and with all the time for one's own Kontra. The bill says that it was an exercise, and
what the deal came to when it counted, with the points of one's own side, since another card often changes these alone. From there it goes once more from the same step, or
back to it.

"Zuschauen", under "Hilfe", gives one's own seat to the KI. It stops before each move there and shows it with its shares, as a tip does, or goes on by itself, and then the phone does not go dark. The move is that
of a tip, by the same function that moves the strong opponents, so it is what one of those would do in that seat, and with it the large network has to be there.
Where that has no answer the table waits, and nobody else's move passes for one of its own. Whoever lifts a card, also while the others play, or picks a game stops what goes by
itself, and as long as it is another than that of the KI the next move is one's own.

Whoever keeps count of the cards does so there too: the same fields, the same words in the line, "Noch draußen", and "Die KI schätzt", which is asked by the deal on that table. "Ab hier nochmal" is
offered for one's own deals; one with real cards is looked back at without it.

Nothing of it is kept, counted into the evening or put among the deals that can be looked back at: the session of the side table (`web/src/lib/aside.js`) is given a store that
only has the deal to begin with. The tests hold whole deals of every kind to the strong opponent, move for move; play deals on from each of their steps with the moves of then,
which have to end as they did; and in the built page (`web/scripts/side-check.mjs`) compare all that the browser keeps before and after.

## An evening with real cards

Under "Hilfe" the page also has the bill for a game that was played at another table, with real cards: "Abrechnung". One taps in who played, what and with
whom, the points of that side, the Laufende and what else counts, and there stands at once what the game costs and what each of the four gets for it. Once it is
written down it is in their totals, and the last ten games can be taken back. All of that stays in the browser, apart from the evening against the computer, and
needs no network and no connection.

What a game costs, what is still missing and what cannot have been comes from the engine alone (`engine/schafkopf-core/src/price.rs`), by the same function that
settles the deals of the game, so there is no second tariff. A test holds it to every bill of 500 deals and to the examples of [RULES.md](RULES.md).

## A whole game with real cards

"Ganzes Spiel" stands beside it: four people play with real cards, and one of them taps in his eight cards and then what everybody says and plays. At each of his own
decisions the page says what the large network would do in his place, by the function that moves the strong opponents, with the same counting.

Nobody at such a table waits for a phone, so the page asks for one thing at a time, offers only what that player can still have by all that was played, and asks nothing
that has a single answer, nor what is nearly always the same: that all others pass, and that nobody says Kontra. A deal takes 39 taps on average, 8 of them for one's own
hand. Each can be taken back, and a card, a word, the game or the player that was entered wrongly is put right where it lies, while all that came after it stays, if
it can still have been. At the end the bill goes into the totals of "Abrechnung". Where nobody plays the rest out, "Schon aus" opens that sheet with all that is certain
by the cards that were seen, and asks only for what is missing. Everything is kept in the browser after each tap, and all but the tips works without the network.

What can have been is the engine's to say (`engine/schafkopf-core/src/real.rs`), and what is asked and kept is in `web/src/lib/real-table.js`. The tests tell 160
recorded deals to it, from each of the four seats: every question has an answer, the bill is the one that the engine paid, and at 1,300 decisions, some of them with the
network itself and the rest with one that answers by chance, the tip is what the strong opponent does who sits there. In the built page whole evenings are told by finger
(`web/scripts/real-table-check.mjs`).

### Looking back at real cards

A deal that was told there is looked back at as one against the computer is: from its bill, or later, at home, from the menu of that table, where one pages through the
last sixty of them. It is the same sheet, with the same network asked in the same way, but the others are called "Links", "Drüben" and "Rechts". Every deal that has
ended is kept, also one that was thrown in, or whose bill nobody has written down; one that is put right later takes its own place. They lie apart from the deals
against the computer, in the browser as well.

Often not all cards are known in the end, as people lay them down before the last trick. What the network would have done is there all the same, for it hangs on nothing
but what the player knew, and so is what his cards have cost. Of the other hands one sees the cards that were played, and the backs of the rest, and nothing is said of open cards: who would have won with
them, nobody can know. How such a deal ended is what was told for its bill, and the Augen stand there only if somebody has counted them. If the bill has a Kontra, Re or
Tout that was not entered at the table, nobody knows who said it and when, and so nothing is said of what the player answered there. Where all cards can be concluded
all of it is there.

The tests enter the same deals by hand that were played at the page's own table, of every kind and from every seat, and the look back has to be the same, step for step,
share for share and word for word but for the names. Of deals that are cut off at any place everything that is told has to hold for the cards as they really lay
(`web/tests/real-look-back.test.js`, and `review.rs` in the engine).

## Licence

GNU Affero General Public License, version 3 or later; see [LICENSE](LICENSE). The layers of Mortal's network are Equim-chan's, under the
same licence; ONNX Runtime is Microsoft's, under the MIT licence. What else is in the page is named in
[web/public/LICENSE.txt](web/public/LICENSE.txt), which it hands out. The card pictures are scans of old
cards and not under the AGPL: where each pack comes from and on what terms stands in its `SOURCE.md` under [web/src/cards](web/src/cards).

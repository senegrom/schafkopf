# Schafkopf

Bavarian Schafkopf for one person against three computer players, in the browser and above all on a phone, also without a connection:
<https://senegrom.github.io/schafkopf/>.

- [RULES.md](RULES.md): the rules, each with its source, and where the sources differ. Rufspiel, Wenz, Solo, Tout and Sie; Kontra and Re.
- `engine/schafkopf-core`: the rules in Rust, one deal from the cards to the payment; what a player knows of it as input for a network; and
  two players by rules of thumb, a plain one and a careful one, who plays in the app. `engine/schafkopf-ffi` serves many deals at once to
  Python, `engine/schafkopf-wasm` one deal to the page.
- `neural`: a network that learns the game by playing against itself. Its layers are those of
  [the riichi mahjong player](https://github.com/senegrom/mahjong), which joins the network of [Mortal](https://github.com/Equim-chan/Mortal)
  with one of its own; the way it learns is PPO with the measure of a move from [arXiv 2605.19235](https://arxiv.org/abs/2605.19235).
- `web`: the app, in Svelte. Its words are all in `web/src/lib/words.de.js`. One plays with the cards one likes, from
  the list in `web/src/cards/sets.js`: the Franconian ones that Georg Martin Neumann printed in Würzburg in 1860, or plain ones drawn for the app.

```sh
cargo test                                          # the rules, with the worked examples of RULES.md
cargo run --example record -- 10 kontra             # ten whole deals played by chance, one a line
cargo build --release -p schafkopf-ffi              # the engine for Python (Windows for now)
python -m neural.train --name first --shape small   # training on a graphics card
```

```sh
cd web
npm ci
npm run wasm        # the engine for the page; needs wasm-pack 0.15 and Rust's target wasm32-unknown-unknown
npm run dev         # the page while it is worked on, and at /gallery.html all its pictures; VITE_LAN=1 also shows it to a phone in the same network
npm run verify      # all that GitHub checks of the page before main is published; needs Chrome
```

## Licence

GNU Affero General Public License, version 3 or later; see [LICENSE](LICENSE). The layers of Mortal's network are Equim-chan's, under the
same licence. What else is in the page is named in [web/public/LICENSE.txt](web/public/LICENSE.txt), which it hands out.

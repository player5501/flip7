# Flip 7 Scorekeeper

A small, dependency-free score calculator for the card game Flip 7. Tap the cards each player kept and it does the math, keeps running totals and calls the winner.

> Unofficial fan project. Not affiliated with or endorsed by the publisher of Flip 7.

## Features

- **All players at once:** enter everyone's cards live as they are flipped, or switch to one player at a time.
- Number cards 0–12, the ×2 card and the +2 to +10 cards, scored automatically.
- Flip 7 bonus (+15) when a player holds seven number cards; busts score 0.
- Running totals, progress to the target score (200 by default) and a winner banner. A tie at the top plays another round.
- Round history where any past score can be corrected, plus undo, rematch and new game.
- Works offline once loaded. Games are saved in the browser's localStorage, so nothing leaves the device and there is no server or account.

## Scoring rules used

1. Add up the number cards.
2. ×2 doubles the number-card total only.
3. Add the +2 … +10 cards.
4. Add 15 if the player has seven number cards (the bonus is not doubled).
5. A bust scores 0 for the round.

## Running it

It is plain HTML, CSS and JavaScript in [`web/`](web/) with no build step. Open `web/index.html` in a browser, or serve the folder with any static file server:

```bash
python3 -m http.server --directory web 8000
```

## Deploying to Cloudflare Pages

1. Create a Pages project connected to this repository.
2. Leave the build command empty and set the build output directory (or root directory) to `web`.
3. Optionally add a custom domain under the project's **Custom domains** tab.

[`web/_headers`](web/_headers) sets a strict Content Security Policy and other security headers on Cloudflare Pages. Other hosts ignore that file; set equivalent headers there if you can.

## License

[MIT](LICENSE)

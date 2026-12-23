# LunchMate Chess

Quick browser chess for lunch breaks. Play a friend on one screen, or the computer.
Plain HTML, CSS and JavaScript, with no build step.

## Features

- Full rules, including castling, en passant, promotion, repetition and fifty-move draws
- Click, drag or keyboard to move
- Computer opponent with three levels, playing either colour
- 5, 10 or 15 minute clocks, or none
- Undo, flip board, move list and captured pieces
- Cube chess: a 5×5×5 mode (Raumschach) with its own computer opponent

## Files

| File | What it does |
|---|---|
| `index.html` | Home |
| `game.html` + `chess.js` | Game screen |
| `engine.js` | Chess rules and computer opponent |
| `cube.html` + `cube.js` | Cube chess screen |
| `cube-engine.js` | Cube chess rules and computer opponent |
| `styles.css` | All styling |
| `contact.js` | Thank-you redirect for the contact form |
| `pieces/` | Piece artwork |

## Run it

Open `index.html` in a browser. Pushing to `main` deploys to GitHub Pages
(Settings → Pages → Source: GitHub Actions).

The contact form uses [FormSubmit](https://formsubmit.co).

## Credits

Chess pieces by Colin Burnett
([CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)), taken from the
[python-chess](https://github.com/niklasf/python-chess) package. The unicorn is the
knight with a horn added, under the same licence.

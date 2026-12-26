# The Function Journey

A puzzle game in which the player is a function.
Play: https://rami5743.github.io/The-Function-Journey/

Move with the arrow keys, WASD or the number pad (8, 4, 6, 2). A number inside the oval around you is replaced by your
value at it, and disappears when it becomes 0. Operators change your formula.
Reach the exit door.

## Development

No build step: `npm start` serves the page on port 8000.

- `npm test` runs the tests of the engine, the rules and the levels.
- `npm run test:browser` plays the page in Chromium (needs Playwright).

Levels are maps of characters in [`js/levels.js`](js/levels.js) and
[`js/challenge.js`](js/challenge.js). Each one carries a
recorded solution, which the tests play through the real rules. The rules and the
design are described in [`docs/PLAN.md`](docs/PLAN.md).

The formulas are set in the fonts of [KaTeX](https://katex.org) (MIT license, in `fonts/`).

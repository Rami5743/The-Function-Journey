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

To add levels or change the game, start with [`docs/WORKFLOW.md`](docs/WORKFLOW.md).
What every level is about is in [`docs/LEVELS.md`](docs/LEVELS.md), and the rules and
the division of the code are in [`docs/PLAN.md`](docs/PLAN.md).

The formulas are set in the fonts of [KaTeX](https://katex.org) (MIT license, in `fonts/`).

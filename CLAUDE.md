# The Function Journey

A browser puzzle game in plain JavaScript, served by GitHub Pages from `main`.

Before you change anything, read:

- [`docs/WORKFLOW.md`](docs/WORKFLOW.md): commands, how to add a level step by step, and
  the rules that levels and texts respect.
- [`docs/LEVELS.md`](docs/LEVELS.md): the idea and structure of every level. Read it
  before designing a new one, and add an entry for it.
- [`docs/PLAN.md`](docs/PLAN.md): the rules of the game and the division of the code.
- [`docs/ACCOUNTS.md`](docs/ACCOUNTS.md): sign-in and saved progress.

Always:

- Run `npm test` and `npm run test:browser` before a push. A push to `main` is live.
- Keep Hebrew and American English in step. No Latin letters in Hebrew names and hints.
- Never rename the id of a level or an achievement. They are in players' saved progress.
- `js/world.js` is deterministic, and recorded runs depend on it.
- Write documentation for the reader, without the story of how it came about.

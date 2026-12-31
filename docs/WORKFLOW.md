# Working on the game

For anyone, person or AI, who adds levels or changes the game. The rules of the game
and how the code is divided are in [`PLAN.md`](PLAN.md), what every level is about in
[`LEVELS.md`](LEVELS.md), and the accounts in [`ACCOUNTS.md`](ACCOUNTS.md).

## Set-up

Node 22 and nothing else for the game, its tests and the search. No build step and no
packages. The browser tests and screenshots need Playwright with Chromium. If it is not
found, set `PLAYWRIGHT_FROM` to a folder that has it.

| Command | What it does |
| --- | --- |
| `npm start` | The game on http://localhost:8000 |
| `npm test` | Engine, rules, levels, achievements, documents. Under a minute |
| `npm run test:browser` | The page in Chromium. Give an address to test the published one |
| `node tools/solve.mjs <id>` | Looks for a winning run of a challenging level |
| `node tools/report.mjs <id>` | What happens in the recorded run |
| `node tools/puzzles.mjs poly 60 1` | Looks for planning puzzles |
| `node tools/screenshot.mjs <id> 12 out.png` | A picture during the demonstration |

`main` is what GitHub Pages serves. A push is live after about a minute, so push only
when both test commands pass, and look at the live page afterward.

## Adding a challenging level

1. **Choose the idea.** Read `LEVELS.md`. The level should need a thought that no other
   level needs. Movement and mathematics should depend on each other: where and when to
   be hit, not only a chase next to an exercise.
2. **Draw it.** Copy `tools/example.mjs`, which builds a map from rooms with
   `tools/build.mjs`, writes a plan and prints the entry. A map written by hand is just as
   good. For a planning level take a line from `tools/puzzles.mjs`.
3. **Paste** the entry into `js/challenge.js`, at the place in the order where it
   belongs, and its plan into `tools/plans.mjs`. The goals of a plan are explained at the
   top of `tools/solver.mjs`.
4. **Solve it**: `node tools/solve.mjs <id> --write` keeps the run as the demonstration
   and prints a fitting `par`. Every level must have one.
5. **Leave room for error**: `node tools/solve.mjs <id> --speed 0.93` must win as well.
   If it does not, slow the monsters down a little.
6. **Check that it is alive**: `node tools/report.mjs <id>`. Hunters should be awake and
   moving for a good part of the run. If one stands still, find out why.
7. **Look at it** with `tools/screenshot.mjs`, and play it.
8. **Write** the name and the hint in both languages, and the entry in `LEVELS.md`.
9. Run both test commands, commit, push, and check the live page.

When the search fails, the last line says at which goal and where. The usual reasons: a
box wider than an opening (width is 14 + 11 per character, 8 in a fraction), a pillar in front of a gate
one cell high, an operator that acts a second time because the way passes it again, or
a hunter that waits at the goal. Splitting a goal in two often helps, and so does
`--beam 120`.

## Adding a training level

Training maps are small and teach one thing. The entry goes into `js/levels.js`, with a
`solution` in place of a record: a list of steps, explained in `js/bot.js`. The test
plays it with the seed of the demonstration.

## What a level has to respect

- **Difficulty.** The Workshop is the upper limit for planning. The speed of the player is
  170. Hunters at 110 to 130 can be outrun, and hunters above 170 cannot, so they need a
  way to survive or to kill them.
- **Unwinnable but alive** is allowed, because a level restarts with one key. Avoid it in
  the first seconds, and let the hint warn of it.
- **Every operator must be computable** on every function the player can bring to it. The
  engine knows polynomials, exponentials, logarithms, sine, cosine, roots and absolute
  values. Inverses are known for linear functions and integrals for the usual cases. A
  test walks through the reachable formulas.
- **A forced hit** is an operator with endless energy in the wall of a corridor one cell
  high. A `wait` of 2.5 seconds lets the player pass with a single hit.
- **Gates** go into a wall below a room, two to four cells wide, so that the condition can
  be read. A number fits one cell, in a wall at the side.
- **The formula of a monster belongs on the monster**, not on a sign below it with an
  arrow. This happens by itself: a formula too long for a box of 44 is set in smaller type,
  and the box is 14 + 8 per character wide. Give such a monster openings of two cells or
  more. The sign is an exception for a level that cannot do without a narrow monster, and
  it is asked for with `narrow: true`. Before that, try a wider opening, a shorter operator
  with the same effect, or a fraction. `wide: true` asks for type of the full size.
- **A division is a fraction with a bar**, not a slash. This is the rule for functions,
  numbers, operators, gates and cards. It happens by itself: write `f/2`, `1/f` or
  `f(x+pi/2)` in the level, and `js/typeset.js` draws the bar. The slash stays only where a
  bar would be too small to read: in an exponent, and inside another fraction. If some
  other place needs a slash, there must be a reason that a reader of the level would see.
  A fraction makes a box narrower and taller, so a long formula may pass where it did not
  before. Think of it when the width of a formula is part of the puzzle.
- **All monsters have one color**, also the lethal ones. The formula says what a monster does.
- **Vary the lethal monsters.** `0*f` is not the only way to kill. A high derivative kills a
  polynomial, f−f(−x) kills an even function, |f|−f a nonnegative one. A monster may also need
  two hits. Check it against every function a player may reasonably carry there, not only the
  one of the recorded run. If a hit leaves the player alive but unable to win, that has to be
  evident at once: the function turns into a constant, and what stands next plainly refuses it.
  A box wider than a cell turns back at a gap of one cell. Where a monster has to pass such a
  gap, take a short formula such as f(0), f″ or `0*f`.

## Filters and versions

`needs()` in `js/levels.js` reads off the contents of a level whether it needs agility,
trigonometry or calculus. Nothing has to be marked by hand. If a level can do without
one of them and stay the same level, add a version in `versions`, with `without` and the
fields that change. It is shown when that box is not checked. A version needs its own
solution or record, and for a challenging level a plan with the key `id~calculus`.

## Texts

- Every text exists in Hebrew and in American English, with the same content. Hebrew is
  the default. No Latin letters in a Hebrew name or hint, so describe a formula in words.
  A test checks this.
- Use a Hebrew mathematical term only when it is the accepted one.
- Hints help to think and do not give the solution away. The demonstration does that. A
  hard level may have a second, stronger hint in the field `more`. It is behind a button of
  its own, inside the hint.
- Formulas are set in the fonts of LaTeX, in `fonts/`.

## Changing the rules

`js/world.js` must stay free of the page, the clock and `Math.random`, because the
recorded runs are replayed through it. A change that moves anything by a pixel can break
them, and the tests will say which. Then run `node tools/solve.mjs --all`, and `--write`
for the levels that need a new run. Prefer changes that touch only new kinds of objects.

Ids of levels and achievements are kept in the saved progress of players, so never rename
or reuse one. Names may change freely.

## Achievements

In `js/achievements.js`. One that depends on progress has `test`, one about a single
victory has `win`, and the few that are given by an event are named in `js/main.js`. Add
a level to the challenging journey, and those about "all levels" ask for it too. An
achievement that was earned is never taken back.

## Agreements with the owner

- Answer a question before changing anything, and change only what was asked for.
- Say what was tested by a machine and what only a player can judge, difficulty above all.
- The link to the game on the home page is in the repository `rami5743.github.io`.

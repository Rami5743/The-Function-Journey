# The Function Journey: plan

A static browser game. No build step and no dependencies, so GitHub Pages serves
the root of `main` as it is.

## 1. Files

| File | Role |
| --- | --- |
| `index.html`, `css/style.css` | Page shell, menus, HUD |
| `js/expr.js` | Exact symbolic engine (no DOM) |
| `js/ops.js` | Operators and gate conditions acting on functions |
| `js/world.js` | Game rules and physics, deterministic, seeded (no DOM) |
| `js/levels.js` | The training levels: maps, hints, and a recorded solution of each |
| `js/challenge.js` | The challenging levels, on maps larger than the screen |
| `js/bot.js` | Plays a recorded solution through the real rules |
| `js/render.js` | Canvas drawing |
| `js/audio.js`, `js/main.js` | Sound, screens and input |
| `js/typeset.js` | Formulas on the canvas and the page: fractions, roots, exponents |
| `js/progress.js`, `js/account.js` | Saved progress, and sign-in (see `ACCOUNTS.md`) |
| `js/achievements.js` | The achievements and when each is earned |
| `tools/` | Search for solutions, map building, reports, puzzles, screenshots (see `WORKFLOW.md`) |
| `tests/` | Unit tests, level tests, browser test |

## 2. Rules, and how open points of the specification are settled

- **Movement.** Arrows (also WASD, the number pad and a touch pad), four directions, continuous.
  A box cannot enter another object.
- **Size.** Width follows the length of the formula. When a formula grows with no
  room for it, the box stays squeezed and widens once there is room. A long
  formula therefore does not enter a narrow vertical corridor.
  A division is shown as a fraction with a bar, in smaller type. The box is then
  narrower, and 46 high in place of 36, which still fits a passage one cell high. A
  moving operator with a long formula has smaller type and a box as wide as it needs. Only
  a level that asks for a narrow monster gets an arrow, and the formula on a sign below.
- **Speed.** A slider from 1 to 3. 1 is the default where things move, 2.5 elsewhere,
  and the two are remembered apart. Times and stars are counted in game seconds, so
  they do not depend on the speed.
- **Powers.** From the third power on, c·(x+a)ⁿ is written as a power, not expanded.
  Squares are expanded, because finding their root is often part of a puzzle, except in an
  exponent.
- **Radius.** An object is in the radius when the oval drawn around the function
  touches its box. Walls do not block it.
- **Function and number.** Automatic when the number is in the radius, the energy
  is positive and the cooldown circle is full. The nearest number goes first.
  `value := f(value)`, energy drops by 1, the circle empties. Value 0 kills it.
- **Operator and function.** The operator is the acting side, so the operator's
  own energy and circle are used. `f := Op(f)`. If `Op(f)` is not defined as a
  function on all of R, the operator dies and `f` is unchanged. If the new `f`
  is 0, the function dies and the level restarts from its initial formula.
- **Energy bank.** Consumed on entering the radius.
- **Gate.** Solid for everyone except a function satisfying its condition.
- **One-direction path.** Entered and crossed only along its arrow.
- **Exit.** The level is done when the function touches it.
- **Movement modes.** Still, random, chasing the function in a straight line,
  hunting (finds the way round walls when the function is in range, and goes home
  when it is far), patrolling between two walls, and a fixed closed route.
- **Versions.** A level may carry versions that do without agility, trigonometry
  or calculus. When one of these is filtered out, the version is shown in place of
  the level. All versions share the stars of the level.
- **Monsters.** Operators with endless energy, many of them with a short cooldown.
- **Large maps.** The picture moves only when the function comes near its edge.
  An arrow at the edge points to a hunter that is outside the picture.
- **Open levels.** All of them, from the start.

## 3. Symbolic engine

Sums of monomials with exact rational coefficients over the atoms x, pi, e^u,
sin, cos, ln, |u|, roots, and powers of sums. Exact special values (sin(pi/6),
sqrt(8), ln(e^2)). Zero is decided from the normal form, with a numerical test
relative to the size of the terms as a second line. Positivity and roots, which
decide whether 1/f, ln f, sqrt f exist, use structural rules first and a
numerical search second.

## 4. Extra features

Live graph of f (beside the board, and in the challenging levels in a window opened by a
button or the key G), preview of the coming interaction, stars, hints, a demonstration
of a solution, sounds, touch controls, saved progress, Hebrew and English.

## 5. Tests

1. **Engine:** parsing, printing, arithmetic identities, special values,
   derivatives checked against finite differences, integrals checked by
   differentiating, domain of each operator, gate conditions.
2. **Rules:** collisions, energy, cooldown, death of number, operator and
   function, bank, gate, one-direction path, movement modes, squeezed growth,
   determinism under a fixed seed.
3. **Levels:** each map is well formed, the exit cannot be reached without
   interacting, and the recorded solution wins when played through the real
   rules. An abstract search lists reachable formulas and checks that every
   operator can be computed on each of them.
4. **Browser:** loads without errors, plays a level with the keyboard to the end,
   returns to the level page, survives reload, both languages, phone
   size with touch controls.

## 6. Stages, each pushed when it works

1. Plan and page shell. 2. Engine. 3. Rules. 4. Drawing and first levels.
5. All levels. 6. Extras. 7. Browser tests and polish.

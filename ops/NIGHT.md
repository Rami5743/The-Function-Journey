# Level nights

Every evening, 20:00 to 00:04 Israel time, a standing session adds challenging levels to the
journey, out of the week's spare allowance only. This file is the procedure; the scheduled
prompt only points here. It is read by the host (the standing session) and, through the brief
below, by every agent it starts.

**The path.** The scheduled prompts say `/home/user/the-function-journey`; a cloud session clones to
`/home/user/The-Function-Journey`. If the first is missing, make it a link to the second
(`ln -s /home/user/The-Function-Journey /home/user/the-function-journey`) and go on; if neither
exists, clone https://github.com/Rami5743/The-Function-Journey to the second and link it.

## 1. The gate: is there a night at all

Read the newest weekly figure of your own session:

    list_events(session_id: <your own>, kinds: ["rate_limit_event"], limit: 100)
    take the LAST element of data, then rate_limit_info.unifiedWindows.seven_day

    left     = (resetsAt - now_epoch_seconds) / 604800
    expected = 1 - left
    surplus  = expected - utilization

If `surplus` is not positive there is no night: say so in one line with both numbers and stop.
Every day of the week is the same, Monday included.

Then prove the push before anything else, in the clone (in a cloud session it is `/home/user/The-Function-Journey`):
`git checkout main && git pull --ff-only origin main && git push origin main`.
If it fails, build nothing and say so.

## 2. What to build: the mix

Only challenging levels (`js/challenge.js`). The journey's mix, read off `needs()` in
`js/levels.js`, is the target, and the night keeps to it with one cycle of eight kinds. The host
gives every new agent the next kind in the cycle and writes the position in the night log:

1. agility + calculus  (a chase where where and when you are hit decides a derivative or integral)
2. agility only        (movement and algebra, no calculus, no trigonometry)
3. agility + calculus
4. agility only
5. agility + calculus
6. agility only
7. planning only       (no agility: a puzzle of operators of one use, like the Workshop,
                       Carpentry, the Foundry; calculus allowed)
8. trigonometry        (with agility or as planning, calculus allowed)

Before starting, count the kinds of the levels already in `js/challenge.js` with `needs()`; if the
journey has drifted from this mix by more than one level of a kind, give that kind first.

**Level of difficulty: the same as the existing challenging levels.** Their par is 65 to 125
seconds, and 3 to 20 actions. The search must also win at `--speed 0.93`. Hunters must be awake
and moving for a good part of the run (`tools/report.mjs`). The Workshop is the upper limit for
planning. An easy level is not a level of this journey.

**Newness.** A level should need a thought no other level needs. An idea that is already in the
table of `docs/LEVELS.md` may be used again, but only if the level then feels different in its
substance — a different thing to understand, a different shape of play — not the same puzzle
on another map. Its entry in `LEVELS.md` says, in a line, what makes it itself and which earlier
level it is closest to.

## 3. Agents

Three agents at a time, each building one level and returning. Each is started with the `Agent`
tool: `subagent_type: "claude"`, **`model: "opus"`** (levels are built on Opus, always named
explicitly), **`run_in_background: true`**, `isolation: "worktree"`.

The brief to each agent gives its kind (section 2) and says:

- Read `CLAUDE.md`, `docs/WORKFLOW.md`, `docs/LEVELS.md`, `docs/PLAN.md`, and this file's
  sections 2 and 5. Follow "Adding a challenging level" in `WORKFLOW.md`, all nine steps,
  except that it never pushes to `main`: it pushes its own branch `night/<id>`, cut fresh from
  `origin/main`.
- Never change `js/world.js`, `js/expr.js`, `js/ops.js` or any other part of the rules: the
  recorded runs of every level depend on them, and a push to `main` is live. A level is built
  from what the game already has.
- A new id that no level or achievement has ever had. Names and hints in Hebrew and American
  English, no Latin letters in Hebrew. Hints help to think and do not give the solution away.
- A version in `versions` when the level can do without one of its needs and stay the same level.
- Commit and push the branch at five milestones, with `RESUME.md` (what is done, what is next,
  what was learned) in the same commit: the idea and plan before any map; the first map that
  loads; the first run the search finds; each time it gets measurably further; the finished level.
- Done means: `node tools/solve.mjs <id> --write` won, `--speed 0.93` wins, `report.mjs` shows
  live hunters, a screenshot was looked at, the `LEVELS.md` entry is written, `npm test` and
  `npm run test:browser` pass, `RESUME.md` removed, committed and pushed. The report ends with
  what a machine tested and what only a player can judge.

## 4. The host

- Whenever you wake, restate the cycle position and the three agents' states.
- When an agent finishes: merge `night/<id>` into `main`. `js/challenge.js`, `tools/plans.mjs`
  and `docs/LEVELS.md` will conflict between levels of one night: keep both sides, in order.
  Run `npm test` and `npm run test:browser`; only then push `main`, and check that
  https://rami5743.github.io/The-Function-Journey/ loads after a minute. A level that fails a
  test is not pushed.
- **After every merge, run the gate again** before starting the next agent. Not positive:
  start nothing more.
- At 00:04, or when the gate has closed: start nothing; let every agent finish the level in hand
  however long it takes (a stop for the allowance never stops a level in the middle), merge,
  test, push, append a line to `ops/night-log.tsv` (date, levels, kinds, cycle position, weekly
  utilization at the gate and at the end, anything stuck), and write the owner a short summary
  in Hebrew: each level's name and its idea in a line, its kind, and what only a player can judge.

## 5. A stuck level

An agent is left alone for 50 minutes. Past 50, look at its branch. Past 80, decide whether it can
be fixed or should be closed: can it be fixed, by what, and how long would that take? If it can,
a fresh agent resumes it from `RESUME.md`. If not, close it: write `CLOSED.md` on its branch with
the reason, and never merge it. Every time the same level is stuck again, decide again, and the
longer and the more often it has been stuck, the more the decision leans to closing it. No level
is frozen to wait for another night without that decision.

## Never

Force-push `main`, rename or reuse an id, delete a level, push a level that fails a test, or
change the rules of the game at night.

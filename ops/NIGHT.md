# Level nights

Every evening, 20:00 to 00:04 Israel time, a standing session adds challenging levels to the
journey, out of the week's spare allowance only. This file is the procedure; the scheduled
prompt only points here. The host (the standing session) reads it and builds the levels itself.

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
`js/levels.js`, is the target, and the night keeps to it with one cycle of eight kinds. Each new
level takes the next kind in the cycle, and the night log keeps the position:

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

**The newness is in the mathematics.** Chases, patrols, corridors, gates and the shapes of maps
may repeat freely. What has to be new is the thing to understand about functions and operators,
and there are many more of those than the journey has used: other families of functions, compositions,
fixed points, symmetries, periods and phases, inverses, integrals, sign and domain, roots and their
multiplicity, invariants that operators keep or break, growth rates, and combinations of them.
Running out of ideas is never a reason to end a night early: be creative, and build until 00:04
or until the gate closes.

**Interesting, not only new.** Measured against the owner's verdicts: `factors` ("very nice,
and very hard") against `ratchet` ("boring: nothing in it is interesting"). Aim for a design that answers
yes to these:

- **Is there something to understand?** A rule the player discovers about the functions, which
  then decides the play: in `factors` f stays c·xⁿ, and the coefficient records at which degrees
  the derivative hit. Counting hits, or wearing a number down, is not something to understand.
- **Is there a tempting wrong choice?** An option that looks right locally and is wrong because of
  what comes later: the gate f(1)=4 is nearer, and 4 does not divide the 30 two zones on.
- **Do movement and mathematics decide each other?** Where and when a hit lands has to be a
  question of running: two hunters of different speeds that the player separates to choose the
  order of their hits. Killers on patrol that only guard a corridor, while the mathematics is done
  standing still, do not count.
- **Does the idea grow across the zones?** Each zone uses the same rule in a new way, and the last
  one cashes in what the earlier ones built. One idea used once is a training level.
- **Does standing still, or waiting under an operator, open nothing?** If the answer to a gate can
  be had by standing and letting a hit repeat, the level has become a count.

These are what to aim for, not a filter: not every level has to be brilliant, and a plain one now
and then is fine. But a design that is plain by intent is not the goal; aim at answering yes to all.

## 3. The host builds, in batches

No agents: the host builds the levels itself, one after another, the way the game's levels were
first built. It knows the game already, so learning it, testing and pushing are paid once per
batch rather than once per level, and the machine is not shared by several searches at once.

A batch is four to six levels, the next kinds of the cycle. For the batch:

1. Design all of it first: for each level its kind, its idea, why it is new or how it differs in
   substance from the closest level, and a plan.
2. Write the maps as code, with `tools/build.mjs` (one generator script for the whole batch, in the
   scratchpad, not committed), and paste the entries into `js/challenge.js` and the plans into
   `tools/plans.mjs`.
3. For each level: `node tools/solve.mjs <id> --write`, then set the `par` it prints (it does not
   write the par itself); `--speed 0.93` must win; `node tools/report.mjs <id>`: the changes
   happen as designed, and no change can be taken a cheaper way (for example standing still under
   a booth in place of a lap). A search for shortcuts only where something looks suspicious. Up to
   four searches may run at once (`&` and `wait`), no more.
4. Names and hints in both languages, the entries in `docs/LEVELS.md` (and its table of ideas).
5. One screenshot of each level, looked at.
6. Once for the batch: `npm test` and `npm run test:browser`, one commit, push `main`, and check
   that https://rami5743.github.io/The-Function-Journey/ loads after a minute. A level that fails
   is taken out of the batch, not pushed.

Then **run the gate again** before the next batch. Not positive: no next batch.

Rules for every level: a new id that no level or achievement has ever had; Hebrew and American
English, no Latin letters in Hebrew; hints that help to think without giving the solution away;
a version in `versions` when the level can do without one of its needs and stay the same level;
never a change to `js/world.js`, `js/expr.js`, `js/ops.js` or any other part of the rules.

## 4. Closing the night

At 00:04, or when the gate has closed: finish the batch in hand (a stop for the allowance never
stops a batch in the middle; it may be cut short to the levels already solved), push it, append a
line to `ops/night-log.tsv` (date, levels with the minutes each took, kinds, cycle position, weekly
utilization at the gate and at the end, anything dropped), and write the owner a short summary in
Hebrew: each level's name and its idea in a line, its kind, and what only a player can judge.

## 5. A level that does not come out

If the search cannot solve a level after the plan has been reworked twice, or it keeps finding a
cheaper way, decide: can it be fixed, by what, and how long would it take? If not, drop it from
the batch and say so in the log. The longer and the more often the same idea has failed, the more
the decision leans to dropping it. Nothing is left half-built for another night.

## Never

Force-push `main`, rename or reuse an id, delete a level, push a level that fails a test, or
change the rules of the game at night.

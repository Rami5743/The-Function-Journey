# RESUME: level `coat` (The Coat)

**Idea.** f = x. Multiplying by e^x or e^(-x) is a coat. Inside it a derivative only moves the root:
one step left in e^x, one step right (and the sign flips) in e^(-x). A coated formula is too long for a
passage one cell wide; the naked x+n fits, but naked the second derivative kills.

**Plan.** Zone 1 (top row): hunter f', operators e^x f and e^(-x) f, one use each. Coat e^x, two hits,
undress with the other operator, door -2, narrow passage. Zone 2 (middle row): the same hunter and a
second one f'' (worth two steps), battery, the same two operators. Coat e^(-x), three steps (1+1+1 or 1+2),
door 1, undress, narrow passage. Zone 3: killers, gate f<0: naked 1-x must be hit exactly once.

**Done.** Engine checked. Exhaustive check: one winning end, all four coats needed. First map in js/challenge.js, won in 105 s (too long).
**Next.** Rooms 12 wide, a fresh f' hunter in the last row, run under 83 s; then texts, LEVELS.md, tests, screenshot.

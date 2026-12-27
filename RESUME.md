# metronome: resume here

Kind: agility only. f = 2x-8. A hunting f(-x) turns it into g = -2x-8 and back. Hunting numbers
that are faster than the player touch him every 3 seconds (the cooldown), so v becomes f(v) or g(v)
by the form carried at that beat. Backward from 0: 0 <- ±4 <- ±2, ±6 <- ±1, ±3, ±5, ±7, so every odd
number up to 7 has exactly one word of three beats; any wrong beat runs away for ever.

Plan, three rows of four rooms (w 14, h 8):
1. Row 0, to the right: energy 2, a plug 2 in a wall. 2 -f-> -4 -g-> 0. The flipper hunts.
2. Row 1, to the left: battery 4 at its far right, guarded by a fast number 1 (f, g, f), flipper hunts,
   door -4 (needs g) more than 12 seconds of running from the battery, so an unkilled number eats all.
3. Row 2, to the right: battery 4, fast number 5 (f, f, g), flips only in narrow passages, each beside a
   free opening; a killer hunts; door 4 (needs f) before the exit.

Done: idea. Next: build script (outside the repository), map, search.

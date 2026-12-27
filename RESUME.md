# quarterturn: resume here

Kind: agility only (inverse of a line, minus, no calculus or trigonometry). "Quarter Turn", "רבע סיבוב".

Idea: f = 3x+3 and two hunters, -f (N, wait 1.5) and inv(f) (I, wait 3), which stay with the player through every door.
Both are mirrors: each undoes itself, together they turn the graph by 90 degrees. Eight faces in a ring:
3x+3, -3x-3 (root -1); -x/3-1, x/3+1 (root -3); 3x-3, 3-3x (root 1); 1-x/3, x/3-1 (root 3).
-f never moves the root, and inv alone only toggles it. The opposite root needs I, an odd number of N, I.
With waits 1.5 and 3 an even number of N falls between two I, so standing still never gets there.

Plan: 4 x 3 rooms, a snake.
Row 0: door 1 (I N I). Row 1: two corridors with a booth inv(f) and a battery between them; there N is needed
once and I is harmful; door -1. Row 2: gate f=3x-3, the exact face, where the sign counts too. Then killers, exit.

Next: the map. Learned: random movers do not fit, since the seed of a recorded run is the index of the level.
1/f with 1-f (six faces) does not close up in the engine, nested fractions are not simplified.

Done: map, plan, recorded run (74.9 s, 12 actions), 0.93 wins. The waits are 1.8 and 3.6 because they are exactly 108 and
216 ticks (1.5 and 3 drift). The hunters start close together, so that walking straight on does not open door 1 by luck.
Every way needs two free columns, since the box is up to 80 wide. Left: LEVELS.md, a test, browser count, screenshot, tests.

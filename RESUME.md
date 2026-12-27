# factors: resume here

Kind: agility + calculus. The first map loads and the search wins it (66 s, 11 actions). Entry at the end of js/challenge.js, plan in tools/plans.mjs.

f = x, always of the form c*x^n. x*f raises n. f' multiplies c by n and lowers n. The integral from 0 divides c by n+1
and raises n. A gate f(1)=c therefore remembers at which degrees the derivative hit.

Plan: 4 x 3 rooms, a snake.
- Row 0: f' hunts, x*f stands. Two gates that exclude each other: f(1)=4 (near, a trap) and f(1)=6 (far).
- Row 1: x*f (quick) and f' (slow) both hunt. Gate f(1)=30: from 6 only one hit of f' at degree exactly 5. 4 does not divide 30.
- Row 2: the integral hunts, x*f stands. Gate f(1)=5: one hit of the integral at degree exactly 5, then killers and the exit.
Closest: degrees (there only the degree counts, not the history).

Next: look for lazy shortcuts (standing still), --speed 0.93, screenshot, LEVELS.md, a test, both test commands.

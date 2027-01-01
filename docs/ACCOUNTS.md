# Sign-in and saved progress

Signing in is optional. It uses Google through Supabase, in the same project as
[The One Machine](https://github.com/Rami5743/TheOneMachine). Both games are served
from the same origin, so signing in to one of them signs in to the other.

## One step in Supabase

Progress is kept online in the table `journey_progress`. To create it, open the
[SQL editor](https://supabase.com/dashboard/project/oemhzqjfamqbinikmvfd/sql/new),
paste [`journey-progress.sql`](journey-progress.sql) and press Run. Until this is
done, sign-in works and progress stays in the browser.

## Ratings

At the end of a level, solved or watched, the player may rate it: 1 better to skip, 2 fine,
3 good, 4 excellent, and write a comment. Each can be sent without the other. Only players who signed in can rate. The choice of a player who did not
waits in the tab until the return from Google. The table `journey_ratings` is created in the
same way, with [`journey-ratings.sql`](journey-ratings.sql). It has one row for every player
and level, with the name of the player. A version of a level, shown when something is
filtered out, is rated apart from the level itself, under a name such as `swarm~calculus`. Names and comments can be seen by the owner only, in the
[table editor](https://supabase.com/dashboard/project/oemhzqjfamqbinikmvfd/editor). The totals
have no names and are open: `node tools/ratings.mjs` prints them, the best level first.

## What is stored

A row holds the id of the account, the stars, attempts and achievements, and which
levels had their hint opened. Row level security lets every player read and write
only their own row.

## How copies are joined

`js/progress.js` takes the better value of every entry, so nothing is lost when a
player moves between devices. When a second account signs in on the same browser,
the progress of the first one is put aside and not mixed in.

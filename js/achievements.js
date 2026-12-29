// The achievements: names, texts, pictures, and when each is earned.
// test(s) looks at the saved progress only, so it also holds for progress made on
// another device. win(w) looks at one victory: {level, world, base, first, kills,
// changes, hits, tries, helped, fast}. The others are given by name in main.js.
import { LEVELS as TRAINING, needs } from './levels.js';
import { CHALLENGE } from './challenge.js';

const ALL = [...TRAINING, ...CHALLENGE];
const PLANNING = CHALLENGE.filter(l => !needs(l).includes('agility')); // nothing moves in them
const count = (levels, s, stars = 1) => levels.filter(l => (s.done[l.id] ?? 0) >= stars).length;
const every = (levels, stars) => s => count(levels, s, stars) === levels.length;
const need = n => ALL.filter(l => needs(l).includes(n));
const text = t => `<text x="40" y="37" translate="no">${t}</text>`;
const line = d => `<path class="e" d="${d}"/>`;

export const ACHIEVEMENTS = [
  { id: 'first', kind: 'progress', color: 'bronze', emblem: text('1'), he: ['צעד ראשון', 'סיימתם שלב.'], en: ['First Step', 'You finished a level.'], test: s => count(ALL, s) >= 1 },
  { id: 'half', kind: 'progress', color: 'silver', emblem: text('½'), he: ['חצי הדרך', 'סיימתם חצי ממסע האימונים.'], en: ['Halfway', 'You finished half of the training journey.'], test: s => count(TRAINING, s) >= TRAINING.length / 2 },
  { id: 'trained', kind: 'progress', color: 'gold', emblem: line('M31 29l7 7 12-14'), he: ['מאומנים', 'סיימתם את כל מסע האימונים.'], en: ['Trained', 'You finished the whole training journey.'], test: every(TRAINING) },
  { id: 'brave', kind: 'progress', color: 'bronze', emblem: text('!'), he: ['אמיצים', 'סיימתם שלב במסע המאתגר.'], en: ['Brave', 'You finished a level of the challenging journey.'], test: s => count(CHALLENGE, s) >= 1 },
  { id: 'ten', kind: 'progress', color: 'silver', emblem: text('10'), he: ['ותיקים', 'סיימתם עשרה שלבים במסע המאתגר.'], en: ['Veteran', 'You finished ten levels of the challenging journey.'], test: s => count(CHALLENGE, s) >= 10 },
  { id: 'journey', kind: 'progress', color: 'gold', emblem: text('∞'), he: ['סוף המסע', 'סיימתם את כל המסע המאתגר.'], en: ['Journey’s End', 'You finished the whole challenging journey.'], test: every(CHALLENGE) },
  { id: 'star', kind: 'progress', color: 'bronze', emblem: line('M40 20l3.2 6.6 7.2 1-5.2 5 1.2 7.2-6.4-3.4-6.4 3.4 1.2-7.2-5.2-5 7.2-1z'), he: ['שלושה כוכבים', 'סיימתם שלב עם שלושה כוכבים.'], en: ['Three Stars', 'You finished a level with three stars.'], test: s => count(ALL, s, 3) >= 1 },
  { id: 'constellation', kind: 'progress', color: 'silver', emblem: line('M32 22h.1M46 25h.1M37 32h.1M48 36h.1M31 38h.1'), he: ['קבוצת כוכבים', 'סיימתם חמישה עשר שלבים עם שלושה כוכבים.'], en: ['Constellation', 'You finished fifteen levels with three stars.'], test: s => count(ALL, s, 3) >= 15 },
  { id: 'perfect', kind: 'progress', color: 'gold', emblem: text('3★'), he: ['אימון מושלם', 'שלושה כוכבים בכל מסע האימונים.'], en: ['Perfect Training', 'Three stars in the whole training journey.'], test: every(TRAINING, 3) },
  { id: 'trig', kind: 'progress', color: 'silver', emblem: line('M29 30c3.5-13 7.5-13 11 0s7.5 13 11 0'), he: ['גלים', 'סיימתם את כל השלבים שדורשים טריגונומטריה.'], en: ['Waves', 'You finished every level that needs trigonometry.'], test: every(need('trig')) },
  { id: 'calculus', kind: 'progress', color: 'gold', emblem: text('<tspan font-style="italic">f</tspan> ′'), he: ['ניוטון ולייבניץ', 'סיימתם את כל השלבים שדורשים חדו״א.'], en: ['Newton and Leibniz', 'You finished every level that needs calculus.'], test: every(need('calculus')) },
  { id: 'planner', kind: 'progress', color: 'gold', emblem: line('M31 24h6v6h-6zM43 32h6v6h-6zM37 27h9v5'), he: ['מתכננים', 'סיימתם עשרה שלבים מאתגרים שאין בהם שום דבר שזז.'], en: ['Planner', 'You finished ten challenging levels in which nothing moves.'], test: s => count(PLANNING, s) >= 10 },

  { id: 'undefined', kind: 'special', color: 'bronze', emblem: text('∄'), he: ['לא מוגדר', 'הרגתם אופרטור שלא היה מוגדר עליכם.'], en: ['Undefined', 'You killed an operator that was not defined on you.'] },
  { id: 'hunter', kind: 'special', color: 'silver', emblem: line('M31 38l5-15 4 8 4-8 5 15M36 38h.1M44 38h.1'), he: ['הצייד הניצוד', 'הרגתם מפלצת שרדפה אחריכם, וניצחתם.'], en: ['The Hunter Hunted', 'You killed a monster that was hunting you, and won.'], win: w => w.kills.some(o => o.mode === 'hunt') },
  { id: 'slayer', kind: 'special', color: 'gold', emblem: line('M31 38l5-15 4 8 4-8 5 15M33 20h14'), he: ['שתיים במכה', 'הרגתם שתי מפלצות בעלות אנרגיה אינסופית באותו שלב, וניצחתם.'], en: ['Two at a Blow', 'You killed two monsters with endless energy in one level, and won.'], win: w => w.kills.filter(o => o.type === 'operator' && o.energy === Infinity).length >= 2 },
  { id: 'zero', kind: 'special', color: 'bronze', emblem: text('0'), he: ['אפס מוחלט', 'הפכתם לאפס בפעם הראשונה. זה קורה לכולם.'], en: ['Absolute Zero', 'You became 0 for the first time. It happens to everyone.'] },
  { id: 'chameleon', kind: 'special', color: 'silver', emblem: line('M31 26h16l-4-4M49 34H33l4 4'), he: ['זיקית', 'שיניתם צורה שש פעמים לפחות בשלב אחד, וניצחתם.'], en: ['Chameleon', 'You changed shape at least six times in one level, and won.'], win: w => w.changes >= 6 },
  { id: 'untouched', kind: 'special', color: 'silver', emblem: line('M40 20l10 4v7c0 6-4 9-10 11-6-2-10-5-10-11v-7z'), he: ['בלי שריטה', 'סיימתם שלב מאתגר עם רודפים בלי שאף רודף נגע בכם.'], en: ['Untouched', 'You finished a challenging level with hunters, and none of them touched you.'], win: w => w.base.big && w.hunters && !w.hits },
  { id: 'oneshot', kind: 'special', color: 'gold', emblem: line('M40 20v20M30 30h20M34 30a6 6 0 1 0 12 0 6 6 0 1 0-12 0'), he: ['בניסיון הראשון', 'סיימתם שלב מאתגר בניסיון הראשון.'], en: ['First Try', 'You finished a challenging level at the first attempt.'], win: w => w.base.big && w.first && w.tries === 1 },
  { id: 'stubborn', kind: 'special', color: 'silver', emblem: line('M49 30a9 9 0 1 1-3-6.7M46.5 18v5.5H41'), he: ['לא מוותרים', 'סיימתם שלב אחרי עשרה ניסיונות או יותר.'], en: ['Never Give Up', 'You finished a level after ten attempts or more.'], win: w => w.first && w.tries >= 10 },
  { id: 'alone', kind: 'special', color: 'silver', emblem: line('M35 26a5 5 0 1 1 7 4.5c-1.5.8-2 1.5-2 3.5M40 38h.1M31 40l18-20'), he: ['לבד', 'סיימתם שלב מאתגר בלי לפתוח בו רמז או הדגמה.'], en: ['On My Own', 'You finished a challenging level without opening its hint or demonstration.'], win: w => w.base.big && !w.helped },
  { id: 'fast', kind: 'special', color: 'gold', emblem: line('M42 19l-9 13h7l-2 10 9-13h-7z'), he: ['מהירים מהמחשב', 'סיימתם שלב מאתגר מהר יותר מההדגמה שלו.'], en: ['Faster than the Machine', 'You finished a challenging level faster than its demonstration.'], win: w => w.base.big && w.fast },
  { id: 'other', kind: 'special', color: 'bronze', emblem: line('M40 40V31M40 31l-8-10M40 31l8-10'), he: ['דרך אחרת', 'סיימתם גרסה חלופית של שלב.'], en: ['Another Way', 'You finished an alternative version of a level.'], win: w => !!w.level.without },
  { id: 'student', kind: 'special', color: 'bronze', emblem: line('M35 21l14 9-14 9z'), he: ['צופים ולומדים', 'צפיתם בהדגמה עד הסוף.'], en: ['Watch and Learn', 'You watched a demonstration to its end.'] },
  { id: 'connected', kind: 'special', color: 'bronze', emblem: line('M36 33l8-8M34 28l-2.5 2.5a5 5 0 0 0 7 7L41 35M46 32l2.5-2.5a5 5 0 0 0-7-7L39 25'), he: ['מחוברים', 'התחברתם עם חשבון גוגל.'], en: ['Connected', 'You signed in with a Google account.'] },
];

const METAL = { gold: ['#ffd95e', '#e09a12', '#a87408'], silver: ['#eef3f7', '#a9b8c5', '#6f8090'], bronze: ['#f3bd8c', '#c2743a', '#8a4b1d'], none: ['#e9ebe8', '#d3d7d6', '#b4bab9'] };
export const trophy = (a, earned = true) => {
  const m = earned ? a.color : 'none', [top, bottom, rim] = METAL[m];
  return `<svg class="trophy" viewBox="0 0 80 76" aria-hidden="true"><defs><linearGradient id="cup-${a.id}-${m}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>
    <g fill="${rim}"><path fill="none" stroke="${rim}" stroke-width="4.5" stroke-linecap="round" d="M23 17C9 17 8 35 26 37M57 17c14 0 15 18-3 20"/><path d="M36 49h8v9h-8zM27 58h26l3 8H24z"/><rect x="21" y="66" width="38" height="6.5" rx="2.4"/></g>
    <path fill="url(#cup-${a.id}-${m})" stroke="${rim}" stroke-width="2" d="M20 13h40v14c0 16-9 24-20 24s-20-8-20-24z"/><g class="emblem" stroke="${earned ? '#3a2a08' : '#8d9594'}" fill="${earned ? '#3a2a08' : '#8d9594'}">${a.emblem}</g></svg>`;
};

// What the progress alone entitles to, and what a victory adds.
export const earnedBy = (s, w = null) => ACHIEVEMENTS.filter(a => !s.got[a.id] && (a.test?.(s) || (w && a.win?.(w)))).map(a => a.id);

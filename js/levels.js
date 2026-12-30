// Symbols of a map: # wall, . floor, P the function, X exit, < > ^ v one-direction
// paths; every other symbol is explained in objs. A block of equal letters is one
// object. The steps of a solution are described in bot.js. par: interactions and
// seconds that earn the two extra stars.
const num = (v, mode, speed) => ({ t: 'number', v: String(v), mode, speed });
const op = (o, energy = 1, mode, speed) => ({ t: 'operator', op: o, energy, mode, speed });
const gate = cond => ({ t: 'gate', cond });
const bank = value => ({ t: 'bank', value });

export const LEVELS = [
  {
    id: 'first', name: { he: 'צעד ראשון', en: 'First Step' },
    hint: { he: 'המספר חוסם את הפתח. התקרבו אליו: הפונקציה תופעל עליו, ומספר שהופך לאפס נעלם.', en: 'The number blocks the way. Come close and the function is applied to it. A number that becomes 0 disappears.' },
    f: 'x-1', energy: 1, objs: { a: num(1) },
    map: ['############', '#P...#.....#', '#....#.....#', '#....a....X#', '#....#.....#', '############'],
    solution: '4,3 a 10,3', par: { acts: 1, time: 12 },
  },
  {
    id: 'countdown', name: { he: 'ספירה לאחור', en: 'Countdown' },
    hint: { he: 'כל הפעלה עולה יחידת אנרגיה אחת, ואחריה העיגול צריך להתמלא מחדש. הסוללה מוסיפה אנרגיה.', en: 'Each application costs one unit of energy, and then the circle has to fill up again. The battery adds energy.' },
    f: 'x-1', energy: 1, objs: { a: num(3), B: bank(2) },
    map: ['#############', '#P..#...#...#', '#...#.B.#...#', '#...#...#...#', '#.......a..X#', '#############'],
    solution: '6,3 7,4 a3 11,4', par: { acts: 3, time: 25 },
  },
  {
    id: 'doors', name: { he: 'איזו דלת?', en: 'Which Door?' },
    hint: { he: 'יש אנרגיה להפעלה אחת בלבד. חפשו שורש של הפונקציה.', en: 'There is energy for one application only. Look for a root of the function.' },
    f: 'x^2-4', energy: 1, objs: { a: num(3), b: num(4), c: num(-2) },
    map: ['################', '#......#.......#', '#......a.......#', '#......#.......#', '#P.....b......X#', '#......#.......#', '#......c.......#', '#......#.......#', '################'],
    solution: '4,4 4,6 6,6 a 14,4', par: { acts: 1, time: 14 },
  },
  {
    id: 'irrational', name: { he: 'לא רציונלי', en: 'Irrational' },
    hint: { he: 'לא כל שורש הוא מספר רציונלי, ולכל שורש יש לפעמים בן זוג שלילי.', en: 'Not every root is rational, and a root may have a negative partner.' },
    f: '2-x^2', energy: 2, objs: { a: num(1), b: num('sqrt(2)'), c: num(2), d: num('-sqrt(2)'), e: num('sqrt(3)'), f: num(-2) },
    map: ['#################', '#.....#....#....#', '#.....a....d....#', '#.....#....#....#', '#P....c....e...X#', '#.....#....#....#', '#.....b....f....#', '#.....#....#....#', '#################'],
    solution: '3,4 3,6 5,6 a 8,6 c 8,2 10,2 a 15,4', par: { acts: 2, time: 22 },
  },
  {
    id: 'sine', name: { he: 'שרשרת של סינוסים', en: 'A Chain of Sines' },
    hint: { he: 'חשבו כמה צעדים קדימה: לאן עובר כל אחד מהמספרים אחרי הפעלה אחת, שתיים ושלוש?', en: 'Think a few steps ahead: where does each number go after one, two and three applications?' },
    f: 'pi*sin(x)', energy: 3, objs: { a: num('pi/4'), b: num('pi/6'), c: num('pi/3') },
    map: ['################', '#.......#......#', '#.......a......#', '#.......#......#', '#P......c.....X#', '#.......#......#', '#.......b......#', '#.......#......#', '################'],
    solution: '4,4 4,6 7,6 a3 14,4', par: { acts: 3, time: 24 },
  },
  {
    id: 'operator', name: { he: 'האופרטור הראשון', en: 'The First Operator' },
    hint: { he: 'אופרטור משנה את הנוסחה שלכם כל עוד הוא ברדיוס ויש לו אנרגיה. התרחקו בזמן.', en: 'An operator changes your formula as long as it is in the radius and has energy. Walk away in time.' },
    f: 'x', energy: 1, objs: { m: op('f-1', 5), a: num(3) },
    map: ['###############', '#P.....#......#', '#......#......#', '#..m...#......#', '#......#......#', '#......a.....X#', '###############'],
    solution: '1,3 2,3 a3 1,3 1,5 6,5 a 13,5', par: { acts: 4, time: 25 },
  },
  {
    id: 'derivative', name: { he: 'נגזרת', en: 'Derivative' },
    hint: { he: 'גזירה אחת מועילה, שתיים מזיקות, ושלוש הורגות: פונקציה שהופכת לאפס מתה.', en: 'One derivative helps, two hurt, and three kill: a function that becomes 0 dies.' },
    f: 'x^2-2x', energy: 1, objs: { D: op("f'", 3), a: num(1) },
    map: ['################', '#P......#......#', '#.......#......#', '#...D...a.....X#', '#.......#......#', '#.......#......#', '################'],
    solution: '3,2 a 3,5 6,5 6,3 7,3 a 14,3', par: { acts: 2, time: 16 },
  },
  {
    id: 'gates', name: { he: 'שערים', en: 'Gates' },
    hint: { he: 'שער נפתח רק לפונקציה שמקיימת את התנאי הכתוב עליו. הנגזרות של סינוס חוזרות אחרי ארבעה צעדים.', en: 'A gate opens only for a function that satisfies the condition on it. The derivatives of sine repeat after four steps.' },
    f: 'sin(x)', energy: 1, objs: { D: op("f'", 4), E: op("f'", 4), g: gate('f(0)=1'), h: gate('f(0)=-1') },
    map: ['####################', '#P......##.......###', '#.......##.......###', '#...D...gg...E...hhX', '#.......##.......###', '#.......##.......###', '####################'],
    solution: '3,2 a 3,5 6,5 7,3 10,3 12,3 a2 12,5 16,5 16,3 19,3', par: { acts: 3, time: 24 },
    versions: [
      {
        without: ['calculus'], objs: { D: op('f(x+pi/2)', 4), E: op('f(x+pi/2)', 4) },
        hint: { he: 'שער נפתח רק לפונקציה שמקיימת את התנאי הכתוב עליו. האופרטור מזיז את הסינוס ברבע מחזור, ואחרי ארבעה צעדים הכול חוזר.', en: 'A gate opens only for a function that satisfies the condition on it. The operator shifts sine by a quarter of a period, and four steps bring it back.' },
        solution: '3,2 a 3,1 7,1 7,3 10,3 12,2 a2 12,1 16,1 16,3 19,3',
      },
    ],
  },
  {
    id: 'oneway', name: { he: 'חד סטרי', en: 'One Way' },
    hint: { he: 'המעברים חד סטריים, וסדר הפעולות משנה.', en: 'The paths go one way, and the order of the operations matters.' },
    f: 'x', energy: 1, objs: { a: op('f-4'), b: op('f/2'), n: num(8) },
    map: ['###a#############', '#.>>>>...#......#', '#.####...#......#', '#P<<<<...n.....X#', '#.####...#......#', '#.>>>>...#......#', '###b#############'],
    solution: '1,5 6,5 6,3 1,3 1,1 6,1 7,3 8,3 a 15,3', par: { acts: 3, time: 28 },
  },
  {
    id: 'slim', name: { he: 'מעבר צר', en: 'A Narrow Passage' },
    hint: { he: 'נוסחה ארוכה לא נכנסת למעבר צר. קצרו אותה, אבל אל תקצרו יותר מדי.', en: 'A long formula does not enter a narrow passage. Shorten it, but not too much.' },
    f: 'x^2/2+9', energy: 1, objs: { D: op("f'", 2), m: op('f-1', 4), a: num(3) },
    map: ['################', '#P........######', '#.........######', '#..D......######', '#.........######', '#######.########', '#######.########', '#.........#....#', '#.........#....#', '#..m......a...X#', '#.........#....#', '################'],
    solution: '2,2 a 1,1 7,1 7,7 4,8 a3 7,7 8,9 9,9 a 14,9', par: { acts: 5, time: 32 },
    versions: [
      {
        without: ['calculus'], f: '2x+18', objs: { D: op('f/2', 2), m: op('f-4', 4) },
        solution: '2,2 a 1,1 7,1 7,7 4,8 a3 7,7 8,9 9,9 a 14,9', par: { acts: 5, time: 32 },
      },
    ],
  },
  {
    id: 'kill', name: { he: 'אסור לחלק באפס', en: 'No Division by Zero' },
    hint: { he: 'אופרטור מת כשהוא לא מוגדר על הפונקציה. למי אי אפשר לחשב אחד חלקי?', en: 'An operator dies when it is not defined on the function. Which functions have no reciprocal?' },
    f: 'x^2+1', energy: 1, objs: { m: op('f-1', 4), r: op('1/f', 4), a: num(1) },
    map: ['##################', '#P.....#....#....#', '#......#....#....#', '#..m...r....a...X#', '#......#....#....#', '#......#....#....#', '##################'],
    solution: '1,3 2,3 a2 1,3 1,5 5,5 5,3 6,3 a 11,3 a 16,3', par: { acts: 4, time: 24 },
  },
  {
    id: 'shift', name: { he: 'סימטריה', en: 'Symmetry' },
    hint: { he: 'השער דורש פונקציה זוגית. הזיזו את הפרבולה עד שהציר שלה יעבור באפס.', en: 'The gate asks for an even function. Shift the parabola until its axis passes through 0.' },
    f: 'x^2-4x+3', energy: 1, objs: { s: op('f(x+1)', 4), g: gate('f(-x)=f(x)'), a: num(1), b: num(3) },
    map: ['###################', '#P........##..#...#', '#.........##..b...#', '#.........##..#...#', '#..sss....gg..#..X#', '#.........##..#...#', '#.........##..a...#', '#.........##..#...#', '###################'],
    solution: '2,2 4,3 a2 6,1 8,1 8,4 12,4 12,6 13,6 a 17,4', par: { acts: 3, time: 24 },
  },
  {
    id: 'smooth', name: { he: 'לא חלק', en: 'Not Smooth' },
    hint: { he: 'הנגזרת חוסמת את הדרך. היא מתה מול פונקציה שיש לה שפיץ.', en: 'The derivative blocks the way. A function with a corner kills it.' },
    f: 'x^2', energy: 1, objs: { q: op('sqrt(f)'), D: op("f'", 4), m: op('f-4'), a: num(-4) },
    map: ['##################', '#P.....#.....#...#', '#......#.....#...#', '#..q...D..m..a..X#', '#......#.....#...#', '#......#.....#...#', '##################'],
    solution: '2,2 a 2,1 6,1 6,3 a 9,3 a 9,5 12,5 12,3 a 16,3', par: { acts: 4, time: 18 },
  },
  {
    id: 'fixed', name: { he: 'נקודת שבת', en: 'Fixed Point' },
    hint: { he: 'הלוגריתם מוגדר רק על פונקציה חיובית. ומי שווה לנגזרת של עצמה?', en: 'The logarithm is defined only on positive functions. And which function is its own derivative?' },
    f: 'exp(x)', energy: 0, objs: { l: op('ln(f)', 5), p: op('exp(f)', 3), g: gate("f'=f") },
    map: ['##################', '#P....#........###', '#.....#........###', '#.....l...p...ggX#', '#.....#........###', '#.....#........###', '##################'],
    solution: '5,3 a2 8,3 9,3 a 8,5 13,5 13,3 16,3', par: { acts: 3, time: 18 },
  },
  {
    id: 'chase', name: { he: 'רודף אנרגיה', en: 'Energy Thief' },
    hint: { he: 'המספר הזה רודף אתכם ורוצה לבזבז את האנרגיה שלכם. סובבו אותו סביב העמוד.', en: 'This number chases you to waste your energy. Lead it around the pillar.' },
    f: 'x-2', energy: 1, objs: { c: num(5, 'chase', 85), a: num(2) },
    map: ['##################', '#P........#......#', '#.........#......#', '#...###...#......#', '#...###...a.....X#', '#...###...#......#', '#.........#......#', '#........c#......#', '##################'],
    solution: '1,3 p3.2 1,1 8,1 9,4 a 16,4', par: { acts: 1, time: 14 },
  },
  {
    id: 'iterate', name: { he: 'הרכבה עצמית', en: 'Composition' },
    hint: { he: 'אופרטור אחד מרכיב את הפונקציה על עצמה והשני מחסר ממנה אחד. לכל אחד שתי הפעלות, ורק סדר אחד מתאים.', en: 'One operator composes the function with itself, the other subtracts one. Each works twice, and only one order fits.' },
    f: 'x-1', energy: 1, objs: { c: op('f(f(x))', 2), m: op('f-1', 2), a: num(7) },
    map: ['###################', '#P.........#......#', '#..........#......#', '#.ccc......#......#', '#..........#......#', '#..........a.....X#', '#..........#......#', '#...m......#......#', '#..........#......#', '###################'],
    solution: '3,2 a 6,2 6,7 5,7 a 7,7 7,2 3,2 a 6,2 6,7 5,7 a 10,5 a 17,5', par: { acts: 5, time: 32 },
  },
  {
    id: 'inverse', name: { he: 'הלוך ושוב', en: 'There and Back' },
    hint: { he: 'הפונקציה ההפוכה של ההפוכה היא הפונקציה המקורית. ולמי אין פונקציה הפוכה?', en: 'The inverse of the inverse is the original function. And which functions have no inverse?' },
    f: '2x+6', energy: 2, objs: { i: op('inv(f)', 2), j: op('inv(f)', 1), a: num(6), b: num(-3), s: op('f^2'), k: op('inv(f)', 9) },
    map: ['#################s######', '#P.....#......#......#.#', '#......#......#......#.#', '#..i...a..j...b......k.X', '#......#......#......#.#', '#......#......#......#.#', '########################'],
    solution: '2,2 a 2,1 6,1 6,3 a 9,3 a 9,5 13,5 13,3 a 17,3 17,1 a 19,3 a 23,3', par: { acts: 6, time: 28 },
  },
  {
    id: 'area', name: { he: 'השטח שמתחת', en: 'The Area Below' },
    hint: { he: 'האינטגרל והנגזרת מבטלים זה את זה. השער הראשון דורש שני אינטגרלים.', en: 'The integral and the derivative undo each other. The first gate asks for two integrals.' },
    f: '2x', energy: 1, objs: { i: op('int(f)', 4), D: op("f'", 3), g: gate('f(1)=1/3'), h: gate("f''=2"), m: op('f-9'), a: num(-3) },
    map: ['#########################', '#P.....##......##.....#.#', '#......##......##.....#.#', '#..i...gg..D...hh..m..a.X', '#......##......##.....#.#', '#......##......##.....#.#', '#########################'],
    solution: '2,2 a2 2,1 6,1 6,3 9,3 10,3 a 10,5 14,5 14,3 18,3 a 18,5 21,5 21,3 a 24,3', par: { acts: 5, time: 26 },
  },
  {
    id: 'traffic', name: { he: 'כביש סואן', en: 'Busy Road' },
    hint: { he: 'האופרטורים משוטטים באקראי. פגשו את מי שהופך סימן, והיזהרו מהנגזרת.', en: 'The operators wander at random. Meet the one that flips the sign, and beware of the derivative.' },
    f: 'x^2+1', energy: 0, objs: { n: op('-f', 9, 'random', 70), D: op("f'", 5, 'random', 60), m: op('-f', 9, 'random', 70), E: op("f'", 5, 'random', 60), g: gate('f<0'), h: gate('f>0') },
    map: ['######################', '#P.......#.........#.#', '#........#.........#.#', '#....n...#....m....#.#', '#........#.........#.#', '#........g.........h.X', '#........#.........#.#', '#...D....#.....E...#.#', '#........#.........#.#', '######################'],
    solution: '3,3 a 8,5 11,5 a 18,5 21,5', par: { acts: 2, time: 30 },
    versions: [
      {
        without: ['calculus'], objs: { D: op('0*f', 5, 'random', 60), E: op('0*f', 5, 'random', 60) },
        hint: { he: 'האופרטורים משוטטים באקראי. פגשו את מי שהופך סימן, והיזהרו ממי שכופל באפס: הוא הורג.', en: 'The operators wander at random. Meet the one that flips the sign, and beware of the ones that multiply by zero: they kill.' },
      },
    ],
  },
  {
    id: 'period', name: { he: 'מחזור', en: 'Period' },
    hint: { he: 'השער דורש מחזור קצר יותר, והדלת שאחריו דורשת שורש במקום הנכון.', en: 'The gate asks for a shorter period, and the door behind it for a root in the right place.' },
    f: 'sin(x)', energy: 1, objs: { D: op("f'", 2), s: op('f^2'), g: gate('f(x+pi)=f(x)'), a: num('pi/2') },
    map: ['######################', '#P..........##....#..#', '#...........##....#..#', '#..D........gg....a.X#', '#...........##....#..#', '#...........##....#..#', '#.......s...##....#..#', '#...........##....#..#', '######################'],
    solution: '2,2 a 2,1 7,1 7,5 a 10,5 10,3 14,3 17,3 a 20,3', par: { acts: 3, time: 20 },
    versions: [
      {
        without: ['calculus'], objs: { D: op('f(x+pi/2)', 2) },
      },
    ],
  },
  {
    id: 'hunter', name: { he: 'הנגזרת הרודפת', en: 'The Hunter' },
    hint: { he: 'הנגזרת רודפת אחריכם. ברחו ממנה עד שיהיה לכם שפיץ, ואז תנו לה להשיג אתכם.', en: 'The derivative hunts you. Run until you have a corner, and then let it catch you.' },
    f: 'x^2', energy: 1, objs: { D: op("f'", 5, 'chase', 80), m: op('f-1'), b: op('|f|'), a: num(1) },
    map: ['####################', '#P........b.#......#', '#...........#......#', '#...####....#......#', '#...####....a.....X#', '#...####....#......#', '#...........#......#', '#..m.......D#......#', '#...........#......#', '####################'],
    solution: '1,6 2,6 a 2,2 9,2 a2 11,4 a 18,4', par: { acts: 4, time: 24 },
  },
  {
    id: 'journey', name: { he: 'סוף המסע', en: 'Journey’s End' },
    hint: { he: 'קודם חיוביות ממש, אחר כך שורש, ולבסוף הדלת. ואל תבזבזו את האנרגיה בדרך.', en: 'First strictly positive, then with a root, and at last the door. Do not waste your energy on the way.' },
    f: 'sin(x)', energy: 1, objs: { s: op('f^2'), p: op('f+1'), g: gate('f>0'), c: num(5, 'chase', 65), m: op('f-1'), r: op('1/f', 6), z: num('pi') },
    map: ['########################', '#P......#.........#..#.#', '#.......g.........#..#.#', '#..s....#.........#..#.#', '#.......#...##..m.#..#.#', '#.......#...##....r..z.X', '#.......#...##....#..#.#', '#..p....#.........#..#.#', '#.......#.......c.#..#.#', '#.......#.........#..#.#', '########################'],
    solution: '2,2 a 5,2 5,6 4,6 a 6,9 p2.5 6,2 10,2 16,2 16,3 a 17,5 a 20,5 a 23,5', par: { acts: 5, time: 30 },
    versions: [
      {
        without: ['trig'], f: 'x-1', objs: { z: num(1) },
      },
      {
        without: ['agility'], objs: { c: num(5) },
        map: ['########################', '#P......#.........#..#.#', '#.......g.........#..#.#', '#..s....#...c.....#..#.#', '#.......#...##..m.#..#.#', '#.......#...##....r..z.X', '#.......#...##....#..#.#', '#..p....#.........#..#.#', '#.......#.........#..#.#', '#.......#.........#..#.#', '########################'],
        solution: '2,2 a 5,2 5,6 4,6 a 6,6 6,2 9,2 9,1 16,1 16,3 a 17,5 a 20,5 a 23,5',
      },
      {
        without: ['agility', 'trig'], f: 'x-1', objs: { c: num(5), z: num(1) },
        map: ['########################', '#P......#.........#..#.#', '#.......g.........#..#.#', '#..s....#...c.....#..#.#', '#.......#...##..m.#..#.#', '#.......#...##....r..z.X', '#.......#...##....#..#.#', '#..p....#.........#..#.#', '#.......#.........#..#.#', '#.......#.........#..#.#', '########################'],
        solution: '2,2 a 5,2 5,6 4,6 a 6,6 6,2 9,2 9,1 16,1 16,3 a 17,5 a 20,5 a 23,5',
      },
    ],
  },
];

// What a level asks of the player, read off its contents: things that move,
// trigonometric functions, calculus (derivatives and integrals).
export const NEEDS = ['agility', 'trig', 'calculus'];
export const needs = level => {
  const objs = Object.values(level.objs), texts = [level.f, ...objs.flatMap(o => [o.v, o.op, o.cond])].filter(Boolean);
  return NEEDS.filter((_, i) => [objs.some(o => o.mode && o.mode !== 'still'), texts.some(t => /sin|cos|pi/.test(t)), texts.some(t => /'|int\(/.test(t))][i]);
};

// A level and its versions. A version replaces some of the fields of the level,
// and says which needs it does without.
export const versions = level => [level, ...(level.versions ?? []).map(v => ({ ...level, ...v, objs: { ...level.objs, ...v.objs }, versions: undefined }))];
// The first version that needs none of the hidden things, or undefined.
export const versionFor = (level, hidden) => versions(level).find(l => !needs(l).some(n => hidden.includes(n)));

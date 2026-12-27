// Draws the map of a new challenging level out of rooms, and prints the entry to
// paste into js/challenge.js and the first lines of its plan for tools/plans.mjs.
// Copy tools/example.mjs, change it, and run it with node.
//
// The map is a table of C x R rooms of w x h cells, with walls one cell thick between
// them. Inside a room, x and y are counted from its corner. at(i, j, x, y) gives the
// column and row on the whole map, which is what a plan needs.
export const endless = Infinity;
export const operator = (op, energy = 1, more = {}) => ({ t: 'operator', op, energy, ...more });
export const monster = (op, mode, more = {}) => ({ t: 'operator', op, energy: endless, mode, ...more }); // mode: hunt, patrol, route
export const booth = (op, wait = 2.5) => ({ t: 'operator', op, energy: endless, wait }); // stands in the wall of a corridor
export const number = (v, more = {}) => ({ t: 'number', v: String(v), ...more });
export const bank = value => ({ t: 'bank', value });
export const gate = cond => ({ t: 'gate', cond });
export const KILLER = '0*f';

export class Plan {
  constructor(C = 4, R = 3, w = 14, h = 8) {
    Object.assign(this, { C, R, w, h, objs: {}, used: new Set('#.PX<>^v ') });
    this.width = 1 + C * (w + 1); this.height = 1 + R * (h + 1);
    this.grid = Array.from({ length: this.height }, () => Array(this.width).fill('#'));
    for (let i = 0; i < C; i++) for (let j = 0; j < R; j++) this.fill('.', i, j, 0, 0, w, h);
  }
  at(i, j, x, y) { return [1 + i * (this.w + 1) + x, 1 + j * (this.h + 1) + y]; }
  fill(ch, i, j, x, y, w = 1, h = 1) { const [a, b] = this.at(i, j, x, y); for (let r = b; r < b + h; r++) for (let c = a; c < a + w; c++) this.grid[r][c] = ch; return this; }
  wall(i, j, x, y, w, h) { return this.fill('#', i, j, x, y, w, h); }
  player(i, j, x, y) { return this.fill('P', i, j, x, y); }
  exit(i, j, x, y) { return this.fill('X', i, j, x, y); }
  // puts an object on n x m cells and returns its symbol
  put(def, i, j, x, y, n = 1, m = 1) {
    const symbol = [...'abcdefghijklmnopqrstuwxyzABCDEFGHIJKLMNOQRSTUVWYZ0123456789'].find(c => !this.used.has(c));
    this.used.add(symbol); this.objs[symbol] = def; this.fill(symbol, i, j, x, y, n, m); return symbol;
  }
  // openings and doors in the wall to the 'right' of a room, or 'below' it
  open(i, j, side, at, size = 3) { return side === 'right' ? this.fill('.', i, j, this.w, at ?? 3, 1, size) : this.fill('.', i, j, at ?? 6, this.h, size, 1); }
  // a number fits one cell, in the wall to the right; a gate needs 2 to 4 cells for its text and goes below
  door(def, i, j, side, at, size = 1) { return side === 'right' ? this.put(def, i, j, this.w, at ?? 4) : this.put(def, i, j, at ?? 6, this.h, size); }
  pillars(i, j) { return this.wall(i, j, 3, 3, 3, 2).wall(i, j, 8, 3, 3, 2); }
  block(i, j) { return this.wall(i, j, 4, 3, 6, 2); }
  // a corridor one cell high past an operator in its wall: nobody gets by unhurt
  corridor(def, i, j, x = 6, n = 1) { this.wall(i, j, 0, 0, this.w, this.h).fill('.', i, j, 0, 4, this.w); return this.put(def, i, j, x, 3, n); }
  // killers that run up and down: list of [x, speed]
  traffic(i, j, list, op = KILLER) { list.forEach(([x, speed], k) => this.put(monster(op, 'patrol', { dir: k % 2 ? 'up' : 'down', speed }), i, j, x, k % 2 ? this.h - 1 : 0)); return this; }
  // a monster that runs round a rectangle of the room
  ring(i, j, speed, [x0, y0, x1, y1], op = KILLER, more = {}) { return this.put(monster(op, 'route', { route: [[x1, y0], [x1, y1], [x0, y1], [x0, y0]].map(([x, y]) => this.at(i, j, x, y)), speed, ...more }), i, j, x0, y0); }
  // rooms in rows: right, down, left, down, right. skip: links to leave shut, as '21' for room 2, row 1
  snake(skip = []) { for (let j = 0; j < this.R; j++) { for (let i = 0; i < this.C - 1; i++) if (!skip.includes(`${i}${j}`)) this.open(i, j, 'right'); if (j < this.R - 1 && !skip.includes(`down${j}`)) this.open(j % 2 ? 0 : this.C - 1, j, 'below'); } return this; }
  level(meta) { return { ...meta, big: true, map: this.grid.map(r => r.join('')), objs: this.objs }; }
}

const js = v => v === Infinity ? 'Infinity' : Array.isArray(v) ? `[${v.map(js).join(', ')}]` : v && typeof v === 'object' ? `{ ${Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${/^[a-z]\w*$/i.test(k) ? k : `'${k}'`}: ${js(x)}`).join(', ')} }` : typeof v === 'string' ? (v.includes("'") ? JSON.stringify(v) : `'${v}'`) : String(v);
export const print = (l, record = '', par = { acts: 0, time: 0 }) => `  {
    id: '${l.id}', big: true, name: ${js(l.name)},
    hint: ${js(l.hint)},
    f: ${js(l.f)}, energy: ${l.energy},
    objs: {
${Object.entries(l.objs).map(([k, v]) => `      ${/^[a-z]$/i.test(k) ? k : `'${k}'`}: ${js(v)},`).join('\n')}
    },
    map: [
${l.map.map(r => `      '${r}',`).join('\n')}
    ],
    record: '${record}',
    par: ${js(par)},
  },`;

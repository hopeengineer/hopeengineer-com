// The pictures a thousand lights make. One light for each of the 1,000 children the mission is for.
//
// Light i is the same light in every picture; changing picture is every light leaving its place and being drawn
// into the next one. Each picture draws itself, stroke by stroke, the way the first hand-drawn sketch did.
//   0 rest    a deep, quiet field
//   1 bench   a figure alone on a park bench at night, head in hands, under a cold street lamp (£0.40)
//   2 table   the people who stayed: two parents at a table under a warm lamp, a place set between them,
//             and in that chair only a light, "someone who was not really there"
//   3 tree    the original tree, grown with the same maths as the first sketch, different every visit
//   4 home    a house drawn in light, an adult and a child at its side holding hands, its windows lit one by one
// Light 0 is always "me": the figure's head on the bench, the light at the table, the root of the tree, the adult's head.

export const N = 1000;
export const STATES = 5;

// Colour keys, blended in the shader: 0 amber, 1 ash, 2 green. Ordered so amber and green never pass through each other.
// Amber is me; green is the people: those who stayed, and the children; ash is the cold world around.
const AMBER = 0;
const ASH = 1;
const GREEN = 2;
const WARM = 0.55; // a pale, warm line colour for things: the table, the house

export type Layout = {
  pos: Float32Array[]; // per state, N * 3
  alpha: Float32Array[]; // per state, N
  size: Float32Array[]; // per state, N; pixels for a light 12 units from the camera
  hue: Float32Array[]; // per state, N
  seed: Float32Array; // N
  parT: Float32Array; // N * 3: in the tree, where this light grows out from
  parH: Float32Array; // N * 3: in the home, where this light's stroke is drawn from
  // N * 4: tree grow time 0..1; home draw time 0..1 or window light order + 2; bench draw time; table draw time (-1: none)
  extra: Float32Array;
  links: number[][]; // per line set, flat index pairs: 0 rest, 1 bench, 2 table, 3 tree, 4 home
  extent: number; // half-width of the widest picture, for framing
};

function mulberry32(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type V3 = [number, number, number];
type V2 = [number, number];

const ring = (c: V2, rx: number, ry: number, n: number): V2[] =>
  Array.from({ length: n + 1 }, (_, k) => [c[0] + Math.sin((k / n) * Math.PI * 2) * rx, c[1] - Math.cos((k / n) * Math.PI * 2) * ry]);

// A new seed on every visit, so every visitor sees a different tree
export function buildLayout(seedValue = Math.floor(Math.random() * 2 ** 31)): Layout {
  const r = mulberry32(seedValue);
  const gauss = () => {
    let u = 0;
    while (u === 0) u = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
  };

  const pos = Array.from({ length: STATES }, () => new Float32Array(N * 3));
  const alpha = Array.from({ length: STATES }, () => new Float32Array(N));
  const size = Array.from({ length: STATES }, () => new Float32Array(N));
  const hue = Array.from({ length: STATES }, () => new Float32Array(N));
  const seed = new Float32Array(N);
  const parT = new Float32Array(N * 3);
  const parH = new Float32Array(N * 3);
  const extra = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    seed[i] = r();
    extra[i * 4 + 1] = -1;
    extra[i * 4 + 2] = -1;
    extra[i * 4 + 3] = -1;
  }

  const set = (s: number, i: number, p: V3, a: number, sz: number, h: number) => {
    pos[s][i * 3] = p[0];
    pos[s][i * 3 + 1] = p[1];
    pos[s][i * 3 + 2] = p[2];
    alpha[s][i] = a;
    size[s][i] = sz;
    hue[s][i] = h;
  };
  const at = (s: number, i: number): V3 => [pos[s][i * 3], pos[s][i * 3 + 1], pos[s][i * 3 + 2]];
  const dist = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const setVec = (arr: Float32Array, i: number, p: V3) => arr.set(p, i * 3);

  // Lays `count` lights evenly along a picture's strokes, from light `from` on, each linked to the one before it in
  // its stroke. Lights are numbered in drawing order, so a light's number also says when it is drawn.
  const strokes = (s: number, list: V2[][], from: number, count: number, a: number, sz: number, h: number, links: number[], z = 0.1) => {
    const pieces: { a: V2; b: V2; stroke: number; len: number }[] = [];
    list.forEach((pl, stroke) => {
      for (let k = 0; k < pl.length - 1; k++) pieces.push({ a: pl[k], b: pl[k + 1], stroke, len: Math.hypot(pl[k + 1][0] - pl[k][0], pl[k + 1][1] - pl[k][1]) });
    });
    const tot = pieces.reduce((acc, p) => acc + p.len, 0);
    let pi = 0;
    let start = 0;
    let lastStroke = -1;
    for (let k = 0; k < count; k++) {
      const i = from + k;
      const t = ((k + 0.5) / count) * tot;
      while (pi < pieces.length - 1 && t > start + pieces[pi].len) {
        start += pieces[pi].len;
        pi++;
      }
      const p = pieces[pi];
      const f = Math.min(1, (t - start) / p.len);
      set(s, i, [p.a[0] + (p.b[0] - p.a[0]) * f, p.a[1] + (p.b[1] - p.a[1]) * f, z], a, sz, h);
      if (p.stroke === lastStroke) links.push(i - 1, i);
      lastStroke = p.stroke;
    }
    return from + count;
  };
  // Gives lights [from, to) evenly spaced draw times in one slot of `extra`, in their numbered order
  const drawOrder = (slot: number, from: number, to: number) => {
    for (let i = from; i < to; i++) extra[i * 4 + slot] = (i - from) / (to - from);
  };

  // 0 · Rest: a deep field, mostly ash, a few warm and a few green lights
  for (let i = 0; i < N; i++) {
    const z = -3 - r() * 27;
    const far = (-3 - z) / 27;
    const roll = r();
    const h = roll < 0.12 ? AMBER : roll < 0.2 ? GREEN : ASH;
    const lit = h !== ASH;
    set(0, i, [(r() - 0.5) * 38, (r() - 0.5) * 22, z], (lit ? 0.85 : 0.5) * (1 - far * 0.4), (lit ? 5.5 : 4) * (0.7 + r() * 0.6), h);
  }

  // Everyone who is not in the current picture waits far back and dim, like a city that does not see you
  const distant = (s: number, i: number, dim: number) => {
    const p = at(0, i);
    set(s, i, [p[0] * 1.25, p[1] * 1.25, p[2] - 14], alpha[0][i] * dim, size[0][i] * 0.9, ASH);
  };

  const F = 1.3; // figures are drawn a little larger than life so they read against the scenery

  // 1 · The bench. Side view; the figure faces right, bent over, elbows on knees, head in hands.
  const benchLinks: number[] = [];
  {
    const G = -3.0;
    const B = F * 1.15; // the bench scene is drawn a little larger: it is the first thing you see
    const S = (x: number, y: number): V2 => [x * B, G + y * B];
    const head = S(-0.12, 1.28);
    let i = 1;
    i = strokes(1, [[[-3.4, G], [3.4, G]]], i, 60, 0.6, 2.6, ASH, benchLinks);
    i = strokes(
      1,
      [
        [S(-1.2, 0.5), S(0.45, 0.5)],
        [S(-1.15, 0.5), S(-1.38, 1.28)],
        [S(-1.3, 1.05), S(-1.36, 1.25)],
        [S(-1.05, 0.5), S(-1.1, 0)],
        [S(0.35, 0.5), S(0.4, 0)],
      ],
      i,
      110,
      1,
      3.2,
      ASH,
      benchLinks
    );
    const figureFrom = i;
    i = strokes(
      1,
      [
        [S(-0.75, 0.58), S(-0.66, 0.92), S(-0.4, 1.22)],
        [S(-0.75, 0.58), S(-0.02, 0.62), S(0.02, 0)],
        [S(-0.4, 1.22), S(-0.06, 0.7), S(-0.1, 1.12)],
        ring(head, 0.15 * B, 0.15 * B, 12),
      ],
      i,
      80,
      1,
      3.6,
      AMBER,
      benchLinks
    );
    i = strokes(
      1,
      [
        [S(1.6, 0), S(1.6, 2.9)],
        [S(1.6, 2.9), S(1.35, 3.05), S(1.1, 2.95)],
        [S(0.98, 2.95), S(1.22, 2.95)],
      ],
      i,
      70,
      0.95,
      3,
      ASH,
      benchLinks
    );
    const bulb = S(1.1, 2.86);
    set(1, i, [bulb[0], bulb[1], 0.1], 1, 18, ASH);
    i++;
    drawOrder(2, 1, i);
    // Me: the head. It lights first, and the figure is drawn around it.
    set(1, 0, [head[0], head[1], 0.2], 1, 22, AMBER);
    extra[2] = extra[figureFrom * 4 + 2];
    for (let k = i; k < N; k++) distant(1, k, 0.3);
  }

  // 2 · The table. Two parents at its ends, a lamp above, a place set in the middle: a chair, a plate, and a light.
  const tableLinks: number[] = [];
  {
    const G = -3.1;
    const T = (x: number, y: number): V2 => [x * F, G + y * F];
    const seated = (sx: number, dir: number): V2[][] => {
      const X = (x: number) => sx + x * dir;
      return [
        // the chair
        [T(X(-0.12), 0.46), T(X(0.3), 0.46)],
        [T(X(-0.12), 0), T(X(-0.12), 1.05)],
        [T(X(0.3), 0.46), T(X(0.3), 0)],
        // the person
        [T(X(0), 0.5), T(X(0.04), 1.12)],
        [T(X(0), 0.5), T(X(0.4), 0.52), T(X(0.42), 0)],
        [T(X(0.04), 1.06), T(X(0.28), 0.86), T(X(0.55), 0.76)],
        ring(T(X(0.08), 1.33), 0.15 * F, 0.15 * F, 12),
      ];
    };
    let i = 1;
    i = strokes(2, [[T(-2.6, 0), T(2.6, 0)]], i, 50, 0.5, 2.4, WARM, tableLinks);
    i = strokes(
      2,
      [
        [T(-0.75, 0.74), T(0.75, 0.74)],
        [T(-0.62, 0.74), T(-0.62, 0)],
        [T(0.62, 0.74), T(0.62, 0)],
      ],
      i,
      60,
      0.85,
      2.8,
      WARM,
      tableLinks
    );
    const left = seated(-1.35, 1);
    const right = seated(1.35, -1);
    i = strokes(2, left.slice(0, 3), i, 35, 0.85, 2.8, WARM, tableLinks);
    i = strokes(2, left.slice(3), i, 55, 1, 3.2, GREEN, tableLinks);
    i = strokes(2, right.slice(0, 3), i, 35, 0.85, 2.8, WARM, tableLinks);
    i = strokes(2, right.slice(3), i, 55, 1, 3.2, GREEN, tableLinks);
    // The place they kept setting: a chair back behind the table, a plate on it
    i = strokes(
      2,
      [
        [T(-0.28, 0.74), T(-0.28, 1.25), T(0.28, 1.25), T(0.28, 0.74)],
        ring(T(0, 0.79), 0.2 * F, 0.04 * F, 14),
      ],
      i,
      45,
      0.9,
      2.8,
      0.3,
      tableLinks
    );
    // The lamp above the table
    i = strokes(
      2,
      [
        [T(0, 3.2), T(0, 2.25)],
        [T(-0.3, 2.0), T(-0.12, 2.25), T(0.12, 2.25), T(0.3, 2.0), T(-0.3, 2.0)],
      ],
      i,
      40,
      0.85,
      2.8,
      WARM,
      tableLinks
    );
    const bulb = T(0, 1.93);
    set(2, i, [bulb[0], bulb[1], 0.1], 1, 20, AMBER);
    i++;
    drawOrder(3, 1, i);
    // Me: not a figure, only a light in the chair they kept for me
    const me = T(0, 1.05);
    set(2, 0, [me[0], me[1], 0.25], 1, 28, AMBER);
    extra[0 * 4 + 3] = 1;
    for (let k = i; k < N; k++) distant(2, k, 0.22);
  }

  // 3 · The tree: the original sketch's maths, in light
  type Seg = { a: V2; b: V2; depth: number; parent: number; z: number };
  const segs: Seg[] = [];
  const MAXD = 9;
  const grow = (a: V2, angle: number, len: number, depth: number, parent: number, z: number) => {
    const b: V2 = [a[0] + Math.cos(angle) * len, a[1] + Math.sin(angle) * len];
    const idx = segs.push({ a, b, depth, parent, z }) - 1;
    if (depth >= MAXD) return;
    const numChildren = depth < 4 ? 2 : r() > 0.4 ? 2 : 1;
    for (let k = 0; k < numChildren; k++) {
      const spread = (Math.PI / 3) * (1 - depth * 0.08);
      const next = angle + (r() * spread - spread / 2) + (k === 0 ? 0.25 : -0.25);
      // A little depth, so the crown turns in space instead of lying flat
      grow(b, next, len * (0.7 + r() * 0.2), depth + 1, idx, z + (r() - 0.5) * 0.35 * len);
    }
  };
  grow([0, 0], Math.PI / 2, 1, 0, -1, 0);
  const lens = segs.map((s) => Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]));
  const hasChild = new Array<boolean>(segs.length).fill(false);
  segs.forEach((s) => {
    if (s.parent >= 0) hasChild[s.parent] = true;
  });

  // Fit it into the frame: 6.9 tall, at most 4.2 either side, rooted at y = -3.7, crown leaned back over the root
  let maxY = 0;
  let maxX = 0;
  let cx = 0;
  let tipCount = 0;
  segs.forEach((s, i) => {
    maxY = Math.max(maxY, s.a[1], s.b[1]);
    maxX = Math.max(maxX, Math.abs(s.a[0]), Math.abs(s.b[0]));
    if (!hasChild[i]) {
      cx += s.b[0];
      tipCount++;
    }
  });
  cx /= Math.max(1, tipCount);
  const sy = 6.9 / maxY;
  const sx = Math.min(sy, 4.2 / (maxX + Math.abs(cx)));
  const fit = (p: V2, z: number): V3 => {
    const k = p[1] / maxY;
    return [(p[0] - cx * k) * sx, p[1] * sy - 3.7, z * sx];
  };

  // The sketch grew every branch at once, slower the thinner it got. Each light appears when that growth reaches it.
  const speed = (depth: number) => Math.max(1, 4 - depth * 0.3);
  const startTime: number[] = [];
  segs.forEach((s, i) => {
    startTime[i] = s.parent >= 0 ? startTime[s.parent] + lens[s.parent] / speed(segs[s.parent].depth) : 0;
  });

  const growT = new Float32Array(N);
  set(3, 0, [0, -3.7, 0], 1, 24, AMBER);
  setVec(parT, 0, [0, -3.7, 0]);
  const BRANCH = 740;
  const total = lens.reduce((a, b) => a + b, 0);
  const lastOf = new Array<number>(segs.length).fill(-1);
  const treeLinks: number[] = [];
  const ancestorLight = (seg: number) => {
    let p = seg;
    while (p >= 0 && lastOf[p] < 0) p = segs[p].parent;
    return p >= 0 ? lastOf[p] : 0;
  };
  let segI = 0;
  let segStart = 0;
  for (let k = 0; k < BRANCH; k++) {
    const i = k + 1;
    const t = ((k + 0.5) / BRANCH) * total;
    while (segI < segs.length - 1 && t > segStart + lens[segI]) {
      segStart += lens[segI];
      segI++;
    }
    const s = segs[segI];
    const f = Math.min(1, (t - segStart) / lens[segI]);
    const zParent = s.parent >= 0 ? segs[s.parent].z : 0;
    const p = fit([s.a[0] + (s.b[0] - s.a[0]) * f, s.a[1] + (s.b[1] - s.a[1]) * f], zParent + (s.z - zParent) * f);
    set(3, i, p, Math.max(0.45, 0.9 - s.depth * 0.05), Math.max(2.2, 5.6 * Math.pow(0.86, s.depth)), GREEN);
    const pred = lastOf[segI] >= 0 ? lastOf[segI] : ancestorLight(s.parent);
    treeLinks.push(pred, i);
    setVec(parT, i, at(3, pred));
    growT[i] = startTime[segI] + (f * lens[segI]) / speed(s.depth);
    lastOf[segI] = i;
  }
  // The glowing orbs of the original sketch become blossoms at the branch tips
  const tips: number[] = [];
  segs.forEach((_, i) => {
    if (!hasChild[i] && lastOf[i] >= 0) tips.push(i);
  });
  for (let i = BRANCH + 1; i < N; i++) {
    const host = lastOf[tips[Math.floor(r() * tips.length)]];
    const b = at(3, host);
    set(3, i, [b[0] + gauss() * 0.18, b[1] + gauss() * 0.18, b[2] + gauss() * 0.18], 0.9, 3 + r() * 2.2, r() < 0.7 ? AMBER : GREEN);
    setVec(parT, i, b);
    growT[i] = growT[host] + 0.3 + r() * 0.6;
    if (r() < 0.25) treeLinks.push(host, i);
  }
  let maxT = 0;
  for (let i = 0; i < N; i++) maxT = Math.max(maxT, growT[i]);
  for (let i = 0; i < N; i++) extra[i * 4] = growT[i] / maxT;

  // 4 · Home: the house, then an adult and a child holding hands beside it, drawn stroke by stroke
  const homeLinks: number[] = [];
  {
    const G = -3.9;
    const EAVE = -0.5;
    const APEX = 2.5;
    const WALL = 3;
    const OVER = 3.7;
    const DW = 0.65;
    const DH = 1.7;
    const AX = 4.42; // the adult
    const CX = 3.55; // the child
    const HAND: V2 = [(AX + CX) / 2, G + 0.86 * F];
    const ADULT_HEAD: V2 = [AX, G + 1.56 * F];
    const CHILD_HEAD: V2 = [CX, G + 0.97 * F];
    let i = 1;
    i = strokes(
      4,
      [
        [[-4.6, G], [5.0, G]],
        [[-WALL, G], [-WALL, EAVE]],
        [[WALL, G], [WALL, EAVE]],
        [[-OVER, EAVE], [0, APEX], [OVER, EAVE], [-OVER, EAVE]],
        [[-DW, G], [-DW, G + DH], [DW, G + DH], [DW, G]],
      ],
      i,
      300,
      0.95,
      3.2,
      WARM,
      homeLinks,
      0.15
    );
    const adultFrom = i;
    i = strokes(
      4,
      [
        ring(ADULT_HEAD, 0.16 * F, 0.16 * F, 12),
        [[AX, G + 1.38 * F], [AX, G + 0.76 * F]],
        [[AX, G + 0.76 * F], [AX - 0.17 * F, G]],
        [[AX, G + 0.76 * F], [AX + 0.17 * F, G]],
        [[AX, G + 1.24 * F], [AX + 0.24 * F, G + 0.84 * F]],
        [[AX, G + 1.24 * F], HAND],
      ],
      i,
      50,
      1,
      3.4,
      AMBER,
      homeLinks,
      0.15
    );
    i = strokes(
      4,
      [
        ring(CHILD_HEAD, 0.115 * F, 0.115 * F, 10),
        [[CX, G + 0.84 * F], [CX, G + 0.45 * F]],
        [[CX, G + 0.45 * F], [CX - 0.11 * F, G]],
        [[CX, G + 0.45 * F], [CX + 0.11 * F, G]],
        [[CX, G + 0.74 * F], HAND],
        [[CX, G + 0.74 * F], [CX - 0.16 * F, G + 0.5 * F]],
      ],
      i,
      39,
      1,
      3.4,
      GREEN,
      homeLinks,
      0.15
    );
    const drawnTo = i;
    drawOrder(1, 1, drawnTo);
    // Each drawn light grows out of the one before it in its stroke
    for (let k = 1; k < drawnTo; k++) setVec(parH, k, at(4, k));
    for (let p = 0; p < homeLinks.length; p += 2) setVec(parH, homeLinks[p + 1], at(4, homeLinks[p]));
    // Light 0, the light that has been me all along, becomes the adult's head
    set(4, 0, [ADULT_HEAD[0], ADULT_HEAD[1], 0.2], 1, 15, AMBER);
    setVec(parH, 0, at(4, 0));
    extra[1] = extra[adultFrom * 4 + 1];

    // The windows: evenly spread lights inside the walls and the roof, kept off the door, lit in a random order
    const inside = (x: number, y: number) => {
      const inWalls = Math.abs(x) < WALL - 0.3 && y > G + 0.25 && y < EAVE - 0.25 && !(Math.abs(x) < DW + 0.25 && y < G + DH + 0.25);
      const inRoof = y > EAVE + 0.25 && y < APEX - 0.55 && Math.abs(x) < ((APEX - y) / (APEX - EAVE)) * OVER - 0.4;
      return inWalls || inRoof;
    };
    const windows: V2[] = [];
    const WINDOWS = N - i;
    for (let tries = 0; windows.length < WINDOWS && tries < 60000; tries++) {
      const x = (r() - 0.5) * 2 * OVER;
      const y = G + r() * (APEX - G);
      if (!inside(x, y)) continue;
      if (tries < 50000 && windows.some((w) => Math.hypot(w[0] - x, w[1] - y) < 0.16)) continue;
      windows.push([x, y]);
    }
    for (let k = 0; k < WINDOWS; k++) {
      const j = i + k;
      const w = windows[k] ?? [0, -2];
      const p: V3 = [w[0], w[1], (r() - 0.5) * 0.6];
      set(4, j, p, 1, 5.4 + r() * 2.4, r() < 0.85 ? AMBER : GREEN);
      setVec(parH, j, p);
      extra[j * 4 + 1] = 2 + r() * 0.97;
    }
  }

  // A few faint constellation lines in the resting field
  const restLinks: number[] = [];
  for (let i = 0; i < N; i++) {
    if (r() > 0.45) continue;
    const p = at(0, i);
    let best = -1;
    let bd = Infinity;
    for (let j = 0; j < N; j++) {
      if (j === i) continue;
      const dd = dist(p, at(0, j));
      if (dd < bd) {
        bd = dd;
        best = j;
      }
    }
    if (bd < 2.6) restLinks.push(i, best);
  }

  return { pos, alpha, size, hue, seed, parT, parH, extra, links: [restLinks, benchLinks, tableLinks, treeLinks, homeLinks], extent: 5.0 };
}

'use strict';
/* Night at the Aurelia Museum — a top-down stealth heist.
   Steal the gem, reach the exit unseen. Guards patrol with vision cones,
   cameras sweep, laser grids blink. WASD/arrows move, Shift sneak, E interact. */
const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 960, H = 600, TILE = 40;
const COLS = W / TILE, ROWS = H / TILE;

// ---------- audio (synthesized, no files) ----------
let AC = null;
function audio() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } return AC; }
function tone(freq, dur, type, vol, slide) {
  const ac = audio(); if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'sine'; o.frequency.value = freq;
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, ac.currentTime + dur);
  g.gain.setValueAtTime(vol || 0.08, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
  o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + dur);
}
const sfx = {
  step: () => tone(90 + Math.random() * 30, 0.05, 'triangle', 0.015),
  gem: () => { tone(880, 0.15, 'sine', 0.09); setTimeout(() => tone(1320, 0.25, 'sine', 0.09), 110); },
  alarm: () => { tone(660, 0.18, 'square', 0.05, 440); setTimeout(() => tone(660, 0.18, 'square', 0.05, 440), 200); },
  caught: () => tone(220, 0.5, 'sawtooth', 0.07, 110),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sine', 0.08), i * 130)),
  laser: () => tone(1560, 0.12, 'square', 0.04, 900),
  door: () => tone(180, 0.2, 'triangle', 0.06, 120),
};

// ---------- levels ----------
// Legend: # wall, . floor, P player, G gem, X exit, C crate (cover),
//         D display case (cover), L laser emitter pair handled in data
const LEVELS = [
  {
    name: 'Gallery of Kings',
    map: [
      '########################',
      '#P....#......#....G....#',
      '#.....#..CC..#..DDDD...#',
      '#..C..#......#.........X',
      '#.....###.####..C..C...#',
      '#..C...................#',
      '#.....####..####..C....#',
      '#..C..#....##....#.....#',
      '#.....#..C.......#..C..#',
      '#..C..#......C...#.....#',
      '#.....#....#.....#..C..#',
      '#..C.......#..C......#.#',
      '#.....C....#.....C...#.#',
      '#..........#...........#',
      '########################',
    ],
    guards: [
      { path: [[8, 5], [15, 5], [15, 10], [8, 10]], speed: 1.1 },
      { path: [[20, 7], [20, 12], [17, 12], [17, 7]], speed: 1.0 },
    ],
    cameras: [{ x: 12, y: 1, base: Math.PI / 2, sweep: 0.7, speed: 0.5 }],
    lasers: [],
  },
  {
    name: 'The Vault Wing',
    map: [
      '########################',
      '#P...#.......#.....#...#',
      '#....#..DDD..#..C..#.#G#',
      '#.C..#.......#.....#.#.#',
      '#....###.#####..C..#...#',
      '#..C...............###.#',
      '#....####.####.........#',
      '#.C..#.......#..CCCC...#',
      '#....#..C....#.........#',
      '#....#.......#####.###.#',
      '#.C..###.###.......#...#',
      '#........#...C..C..#.#X#',
      '#..C..C..#.........#...#',
      '#........#.....C.......#',
      '########################',
    ],
    guards: [
      { path: [[6, 5], [16, 5], [16, 8], [6, 8]], speed: 1.25 },
      { path: [[19, 6], [22, 6], [22, 12], [19, 12]], speed: 1.15 },
      { path: [[3, 12], [3, 6], [8, 12]], speed: 1.05 },
    ],
    cameras: [
      { x: 11, y: 1, base: Math.PI / 2, sweep: 0.9, speed: 0.65 },
      { x: 21, y: 13, base: -Math.PI / 2, sweep: 0.8, speed: 0.55 },
    ],
    lasers: [{ x1: 17, y1: 4, x2: 17, y2: 9, period: 3.2, duty: 0.62 }],
  },
  {
    name: 'Heart of the Aurelia',
    map: [
      '########################',
      '#P..#......#......#....#',
      '#...#..CC..#..DD..#..G.#',
      '#.C.#......#......#....#',
      '#...###.####..##..####.#',
      '#..C......C...........#',
      '#....####....####...C..#',
      '#.C..#..C.........#....#',
      '#....#..........C.#..C.#',
      '#....#..CC...#....#....#',
      '#.C..####.#######.####.#',
      '#.........#......#.....#',
      '#..C..C...#..C...#..C..#',
      '#.........#......#....X#',
      '########################',
    ],
    guards: [
      { path: [[5, 5], [12, 5], [12, 9], [5, 9]], speed: 1.35 },
      { path: [[14, 6], [21, 6], [21, 12], [14, 12]], speed: 1.3 },
      { path: [[2, 12], [8, 12], [8, 6], [2, 6]], speed: 1.2 },
      { path: [[18, 2], [18, 5], [22, 5]], speed: 1.1 },
    ],
    cameras: [
      { x: 8, y: 1, base: Math.PI / 2, sweep: 1.0, speed: 0.7 },
      { x: 15, y: 13, base: -Math.PI / 2, sweep: 0.9, speed: 0.6 },
      { x: 22, y: 7, base: Math.PI, sweep: 0.6, speed: 0.8 },
    ],
    lasers: [
      { x1: 13, y1: 4, x2: 13, y2: 10, period: 2.8, duty: 0.6 },
      { x1: 17, y1: 10, x2: 22, y2: 10, period: 3.6, duty: 0.55 },
    ],
  },
];

// ---------- state ----------
let state = 'title'; // title | play | caught | leveldone | win
let levelIdx = 0, level = null, grid = [], solids = [];
let player, guards, cameras, lasers, gem, exit, hasGem, alert, timeInLevel, totalTime, detections;
let keys = {}, stepTimer = 0, msg = '', msgT = 0;
const shotMode = new URLSearchParams(location.search).get('shot');

function loadLevel(i) {
  const L = LEVELS[i];
  level = L; grid = L.map.map(r => r.split(''));
  solids = [];
  hasGem = false; alert = 0; timeInLevel = 0;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const c = grid[y][x];
    if (c === '#') solids.push({ x: x * TILE, y: y * TILE, w: TILE, h: TILE, kind: 'wall' });
    if (c === 'C') solids.push({ x: x * TILE + 3, y: y * TILE + 3, w: TILE - 6, h: TILE - 6, kind: 'crate' });
    if (c === 'D') solids.push({ x: x * TILE + 2, y: y * TILE + 6, w: TILE - 4, h: TILE - 12, kind: 'case' });
    if (c === 'P') player = { x: x * TILE + 20, y: y * TILE + 20, r: 11, angle: 0, sneak: false, moving: false };
    if (c === 'G') gem = { x: x * TILE + 20, y: y * TILE + 20, taken: false };
    if (c === 'X') exit = { x: x * TILE, y: y * TILE };
  }
  guards = L.guards.map(g => ({
    path: g.path.map(p => ({ x: p[0] * TILE + 20, y: p[1] * TILE + 20 })),
    wp: 1, x: g.path[0][0] * TILE + 20, y: g.path[0][1] * TILE + 20,
    angle: 0, speed: g.speed * TILE, wait: 0, suspicion: 0, state: 'patrol', r: 11, route: [], routeKey: '',
    lastSeen: null, scanT: 0,
  }));
  cameras = L.cameras.map(c => ({ x: c.x * TILE + 20, y: c.y * TILE + 20, base: c.base, sweep: c.sweep, speed: c.speed, angle: c.base, suspicion: 0 }));
  lasers = L.lasers.map(l => ({ x1: l.x1 * TILE + 20, y1: l.y1 * TILE + 20, x2: l.x2 * TILE + 20, y2: l.y2 * TILE + 20, period: l.period, duty: l.duty, phase: Math.random() * l.period, on: true }));
  msg = L.name + ' — steal the gem, reach the exit.'; msgT = 4;
}

function startGame() { levelIdx = 0; totalTime = 0; detections = 0; loadLevel(0); state = 'play'; }

// ---------- geometry ----------
function segIntersectsRect(x1, y1, x2, y2, r) {
  // sample-free: check segment vs rect via slab method
  let tmin = 0, tmax = 1;
  const dx = x2 - x1, dy = y2 - y1;
  const slabs = [[x1, dx, r.x, r.x + r.w], [y1, dy, r.y, r.y + r.h]];
  for (const [p, d, lo, hi] of slabs) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; }
    else {
      let t1 = (lo - p) / d, t2 = (hi - p) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
      if (tmin > tmax) return false;
    }
  }
  return tmax > 0.02 && tmin < 0.98;
}
function losBlocked(x1, y1, x2, y2) {
  for (const s of solids) if (segIntersectsRect(x1, y1, x2, y2, s)) return true;
  return false;
}
function collide(e) {
  for (const s of solids) {
    const nx = Math.max(s.x, Math.min(e.x, s.x + s.w));
    const ny = Math.max(s.y, Math.min(e.y, s.y + s.h));
    const dx = e.x - nx, dy = e.y - ny, d2 = dx * dx + dy * dy;
    if (d2 < e.r * e.r) {
      if (d2 === 0) { e.x = s.x - e.r; continue; }
      const d = Math.sqrt(d2);
      e.x = nx + dx / d * e.r; e.y = ny + dy / d * e.r;
    }
  }
}
function angleDiff(a, b) { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; }
function distSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx, cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}


// BFS route over floor tiles so guards never walk through walls/crates
function tileFree(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS && !'#CD'.includes(grid[y][x]); }
function findRoute(sx, sy, tx, ty) {
  if (!tileFree(tx, ty)) { // snap to nearest free tile
    let best = null, bd = 1e9;
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (tileFree(x, y)) {
      const d = (x - tx) ** 2 + (y - ty) ** 2; if (d < bd) { bd = d; best = [x, y]; }
    }
    [tx, ty] = best;
  }
  const key = (x, y) => y * COLS + x, prev = new Map(), q = [[sx, sy]];
  prev.set(key(sx, sy), null);
  while (q.length) {
    const [x, y] = q.shift();
    if (x === tx && y === ty) break;
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = x + dx, ny = y + dy;
      if (tileFree(nx, ny) && !prev.has(key(nx, ny))) { prev.set(key(nx, ny), [x, y]); q.push([nx, ny]); }
    }
  }
  if (!prev.has(key(tx, ty))) return [];
  const route = []; let cur = [tx, ty];
  while (cur && !(cur[0] === sx && cur[1] === sy)) { route.unshift({ x: cur[0] * TILE + 20, y: cur[1] * TILE + 20 }); cur = prev.get(key(cur[0], cur[1])); }
  return route;
}
function moveGuard(g, tx, ty, dt, speed) {
  const key = Math.floor(tx / TILE) + ',' + Math.floor(ty / TILE);
  if (g.routeKey !== key || !g.route.length) {
    g.route = findRoute(Math.floor(g.x / TILE), Math.floor(g.y / TILE), Math.floor(tx / TILE), Math.floor(ty / TILE));
    g.routeKey = key;
  }
  const t = g.route[0] || { x: tx, y: ty };
  const dx = t.x - g.x, dy = t.y - g.y, d = Math.hypot(dx, dy);
  if (d < 5) { g.route.shift(); return Math.hypot(tx - g.x, ty - g.y); }
  const target = Math.atan2(dy, dx);
  g.angle += Math.max(-3.2 * dt, Math.min(3.2 * dt, angleDiff(target, g.angle)));
  g.x += dx / d * speed * dt; g.y += dy / d * speed * dt;
  collide(g);
  return Math.hypot(tx - g.x, ty - g.y);
}

// ---------- update ----------
const VIEW_DIST = 190, VIEW_HALF = 0.62;
function canSee(ox, oy, angle, dist, half) {
  const dx = player.x - ox, dy = player.y - oy;
  const d = Math.hypot(dx, dy);
  const range = player.sneak ? dist * 0.72 : dist;
  if (d > range) return 0;
  if (Math.abs(angleDiff(Math.atan2(dy, dx), angle)) > half && d > 34) return 0;
  if (losBlocked(ox, oy, player.x, player.y)) return 0;
  return 1 - d / (range * 1.15);
}

function update(dt) {
  if (state !== 'play') return;
  timeInLevel += dt; totalTime += dt;
  if (msgT > 0) msgT -= dt;

  // player
  let mx = (keys['arrowright'] || keys['d'] ? 1 : 0) - (keys['arrowleft'] || keys['a'] ? 1 : 0);
  let my = (keys['arrowdown'] || keys['s'] ? 1 : 0) - (keys['arrowup'] || keys['w'] ? 1 : 0);
  player.sneak = !!(keys['shift']);
  player.moving = !!(mx || my);
  if (player.moving) {
    const len = Math.hypot(mx, my), sp = (player.sneak ? 95 : 175) * dt;
    player.x += mx / len * sp; player.y += my / len * sp;
    player.angle = Math.atan2(my, mx);
    collide(player);
    stepTimer -= dt;
    if (stepTimer <= 0 && !player.sneak) { sfx.step(); stepTimer = 0.34; }
    // noise: running near a guard raises suspicion
    if (!player.sneak) for (const g of guards) {
      if (Math.hypot(g.x - player.x, g.y - player.y) < 85 && !losBlocked(g.x, g.y, player.x, player.y))
        g.suspicion = Math.min(0.85, g.suspicion + dt * 0.9);
    }
  }

  // gem & exit
  if (!gem.taken && Math.hypot(player.x - gem.x, player.y - gem.y) < 26) {
    gem.taken = true; hasGem = true; sfx.gem();
    msg = 'Gem secured. Now get out — unseen.'; msgT = 3.5;
    for (const g of guards) g.speed *= 1.12;
  }
  if (player.x > exit.x - 6 && player.y > exit.y && player.y < exit.y + TILE) {
    if (hasGem) {
      sfx.win();
      if (levelIdx + 1 < LEVELS.length) { state = 'leveldone'; }
      else state = 'win';
      return;
    } else if (msgT <= 0) { msg = 'Not without the gem.'; msgT = 2; }
  }

  // guards
  let maxSus = 0;
  for (const g of guards) {
    const seen = canSee(g.x, g.y, g.angle, VIEW_DIST, VIEW_HALF);
    if (seen > 0) {
      g.suspicion += dt * (0.55 + seen * 1.5) * (player.sneak ? 0.55 : 1);
      g.lastSeen = { x: player.x, y: player.y };
      if (g.suspicion >= 1) return caught('Spotted by a guard.');
    } else g.suspicion = Math.max(0, g.suspicion - dt * 0.22);
    maxSus = Math.max(maxSus, g.suspicion);

    if (g.suspicion > 0.45 && g.lastSeen) {
      // investigate
      const dx = g.lastSeen.x - g.x, dy = g.lastSeen.y - g.y, d = Math.hypot(dx, dy);
      if (d > 26) moveGuard(g, g.lastSeen.x, g.lastSeen.y, dt, g.speed * 1.25);
      else { g.scanT += dt; g.angle += Math.sin(g.scanT * 2.2) * dt * 1.6; if (g.suspicion < 0.2) g.lastSeen = null; }
    } else if (g.wait > 0) {
      g.wait -= dt;
      g.angle += Math.sin(timeInLevel * 0.9 + g.x) * dt * 0.7;
    } else {
      const t = g.path[g.wp];
      const d = Math.hypot(t.x - g.x, t.y - g.y);
      if (d < 14) { g.wp = (g.wp + 1) % g.path.length; g.wait = 0.9; g.route = []; g.routeKey = ''; }
      else moveGuard(g, t.x, t.y, dt, g.speed);
    }
    if (Math.hypot(g.x - player.x, g.y - player.y) < 24) return caught('A guard grabbed you.');
  }

  // cameras
  for (const c of cameras) {
    c.angle = c.base + Math.sin(timeInLevel * c.speed * Math.PI) * c.sweep;
    const seen = canSee(c.x, c.y, c.angle, 215, 0.5);
    if (seen > 0) {
      c.suspicion += dt * (0.4 + seen) * (player.sneak ? 0.5 : 1);
      if (c.suspicion >= 1) { sfx.alarm(); return caught('The camera raised the alarm.'); }
    } else c.suspicion = Math.max(0, c.suspicion - dt * 0.3);
    maxSus = Math.max(maxSus, c.suspicion);
  }

  // lasers
  for (const l of lasers) {
    const t = (timeInLevel + l.phase) % l.period;
    l.on = t < l.period * l.duty;
    if (l.on && distSeg(player.x, player.y, l.x1, l.y1, l.x2, l.y2) < player.r + 2) {
      sfx.laser(); sfx.alarm();
      return caught('You tripped a laser grid.');
    }
  }
  alert = maxSus;
}
function caught(why) {
  state = 'caught'; detections++; sfx.caught();
  msg = why;
}

// ---------- render ----------
function conePath(x, y, angle, dist, half) {
  ctx.beginPath(); ctx.moveTo(x, y);
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const a = angle - half + (2 * half * i) / steps;
    // ray march to first solid for a clipped cone
    let d = dist;
    for (let s = 12; s < dist; s += 8) {
      const px = x + Math.cos(a) * s, py = y + Math.sin(a) * s;
      let hit = false;
      for (const sol of solids) if (px >= sol.x && px <= sol.x + sol.w && py >= sol.y && py <= sol.y + sol.h) { hit = true; break; }
      if (hit) { d = s; break; }
    }
    ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
}

function drawFloor() {
  // marble checker + carpet runner
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    ctx.fillStyle = (x + y) % 2 ? '#39406e' : '#313862';
    ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
  }
  ctx.fillStyle = 'rgba(122,32,48,0.55)';
  ctx.fillRect(TILE, 5 * TILE + 6, W - 2 * TILE, TILE - 12);
  ctx.fillStyle = 'rgba(212,175,55,0.5)';
  ctx.fillRect(TILE, 5 * TILE + 6, W - 2 * TILE, 2);
  ctx.fillRect(TILE, 6 * TILE - 8, W - 2 * TILE, 2);
  // paintings on walls
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (grid[y][x] !== '#') continue;
    ctx.fillStyle = '#1c2145'; ctx.fillRect(x * TILE, y * TILE, TILE, TILE);
    ctx.fillStyle = '#2e3560'; ctx.fillRect(x * TILE, y * TILE, TILE, 5);
    if ((x * 7 + y * 13) % 5 === 0 && y > 0 && grid[y - 1] && grid[y - 1][x] === '#') {
      ctx.fillStyle = '#c9a227'; ctx.fillRect(x * TILE + 7, y * TILE + 9, 26, 22);
      const hues = ['#5b2a6e', '#274156', '#6e2a2a', '#2a6e4f', '#715a1e'];
      ctx.fillStyle = hues[(x + y) % hues.length];
      ctx.fillRect(x * TILE + 10, y * TILE + 12, 20, 16);
      ctx.fillStyle = 'rgba(255,240,200,0.75)';
      ctx.beginPath(); ctx.arc(x * TILE + 20, y * TILE + 19, 4.5, 0, 7); ctx.fill();
    }
  }
  // cover
  for (const s of solids) {
    if (s.kind === 'crate') {
      ctx.fillStyle = '#6b4a2b'; ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.strokeStyle = '#4a3018'; ctx.lineWidth = 3; ctx.strokeRect(s.x + 2, s.y + 2, s.w - 4, s.h - 4);
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + s.w, s.y + s.h);
      ctx.moveTo(s.x + s.w, s.y); ctx.lineTo(s.x, s.y + s.h); ctx.stroke();
    } else if (s.kind === 'case') {
      ctx.fillStyle = '#3a2c1c'; ctx.fillRect(s.x, s.y + s.h - 6, s.w, 6);
      ctx.fillStyle = 'rgba(150,210,235,0.28)'; ctx.fillRect(s.x, s.y, s.w, s.h - 6);
      ctx.strokeStyle = 'rgba(200,235,250,0.8)'; ctx.lineWidth = 1.5; ctx.strokeRect(s.x, s.y, s.w, s.h - 6);
      ctx.fillStyle = '#e8c85a';
      ctx.beginPath(); ctx.arc(s.x + s.w / 2, s.y + s.h / 2 - 3, 5, 0, 7); ctx.fill();
    }
  }
}

function drawPerson(x, y, angle, coat, skin, hat) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(2, 4, 13, 9, 0, 0, 7); ctx.fill();
  ctx.fillStyle = coat;
  ctx.beginPath(); ctx.ellipse(0, 0, 13, 10, 0, 0, 7); ctx.fill();
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(3, 0, 6.5, 0, 7); ctx.fill();
  if (hat) { ctx.fillStyle = hat; ctx.beginPath(); ctx.arc(2, 0, 7.5, 0, 7); ctx.fill();
    ctx.fillStyle = skin; ctx.beginPath(); ctx.arc(6, 0, 4, 0, 7); ctx.fill(); }
  ctx.restore();
}

function draw() {
  ctx.clearRect(0, 0, W, H);
  if (!level) { drawTitle(); return; }
  drawFloor();

  // exit
  const pulse = 0.6 + 0.4 * Math.sin(performance.now() / 300);
  ctx.fillStyle = hasGem ? `rgba(80,255,160,${0.35 + pulse * 0.3})` : 'rgba(120,130,170,0.35)';
  ctx.fillRect(exit.x, exit.y, TILE, TILE);
  ctx.fillStyle = '#dfffe9'; ctx.font = 'bold 13px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('EXIT', exit.x + 20, exit.y + 24);

  // gem pedestal
  if (!gem.taken) {
    ctx.fillStyle = '#2c2c44'; ctx.fillRect(gem.x - 14, gem.y - 4, 28, 16);
    ctx.fillStyle = '#45456a'; ctx.fillRect(gem.x - 17, gem.y - 8, 34, 6);
    const bob = Math.sin(performance.now() / 350) * 3;
    const grd = ctx.createRadialGradient(gem.x, gem.y - 16 + bob, 2, gem.x, gem.y - 16 + bob, 34);
    grd.addColorStop(0, 'rgba(255,90,140,0.55)'); grd.addColorStop(1, 'rgba(255,90,140,0)');
    ctx.fillStyle = grd; ctx.beginPath(); ctx.arc(gem.x, gem.y - 16 + bob, 34, 0, 7); ctx.fill();
    ctx.fillStyle = '#ff4d7e';
    ctx.beginPath();
    ctx.moveTo(gem.x, gem.y - 30 + bob); ctx.lineTo(gem.x + 11, gem.y - 16 + bob);
    ctx.lineTo(gem.x, gem.y - 2 + bob); ctx.lineTo(gem.x - 11, gem.y - 16 + bob);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.moveTo(gem.x, gem.y - 30 + bob); ctx.lineTo(gem.x + 5, gem.y - 16 + bob); ctx.lineTo(gem.x - 5, gem.y - 16 + bob); ctx.closePath(); ctx.fill();
  }

  // vision cones (under characters)
  for (const c of cameras) {
    conePath(c.x, c.y, c.angle, 215, 0.5);
    ctx.fillStyle = c.suspicion > 0.05 ? `rgba(255,80,60,${0.13 + c.suspicion * 0.22})` : 'rgba(255,190,80,0.13)';
    ctx.fill();
  }
  for (const g of guards) {
    conePath(g.x, g.y, g.angle, VIEW_DIST, VIEW_HALF);
    ctx.fillStyle = g.suspicion > 0.45 ? `rgba(255,60,40,${0.16 + g.suspicion * 0.2})`
      : g.suspicion > 0.05 ? 'rgba(255,170,60,0.20)' : 'rgba(255,220,120,0.15)';
    ctx.fill();
  }

  // lasers
  for (const l of lasers) {
    ctx.fillStyle = '#39406e';
    ctx.beginPath(); ctx.arc(l.x1, l.y1, 6, 0, 7); ctx.arc(l.x2, l.y2, 6, 0, 7); ctx.fill();
    if (l.on) {
      ctx.strokeStyle = 'rgba(255,40,60,0.9)'; ctx.lineWidth = 2.5;
      ctx.shadowColor = '#ff2840'; ctx.shadowBlur = 9;
      ctx.beginPath(); ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); ctx.stroke();
      ctx.shadowBlur = 0;
    } else {
      ctx.strokeStyle = 'rgba(255,40,60,0.18)'; ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath(); ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // cameras
  for (const c of cameras) {
    ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(c.angle);
    ctx.fillStyle = '#d8dbe8'; ctx.fillRect(-4, -7, 18, 14);
    ctx.fillStyle = '#22263f'; ctx.fillRect(10, -4, 6, 8);
    ctx.fillStyle = (performance.now() / 500) % 2 < 1 ? '#ff3040' : '#7a1020';
    ctx.beginPath(); ctx.arc(0, 0, 3, 0, 7); ctx.fill();
    ctx.restore();
  }

  // guards
  for (const g of guards) {
    drawPerson(g.x, g.y, g.angle, '#31457e', '#e8b98d', '#1d2c52');
    if (g.suspicion > 0.08) {
      ctx.fillStyle = g.suspicion > 0.45 ? '#ff4040' : '#ffb040';
      ctx.font = 'bold 20px Georgia'; ctx.textAlign = 'center';
      ctx.fillText(g.suspicion > 0.45 ? '!' : '?', g.x, g.y - 20);
      ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(g.x - 16, g.y - 17, 32, 4);
      ctx.fillStyle = g.suspicion > 0.45 ? '#ff4040' : '#ffb040';
      ctx.fillRect(g.x - 16, g.y - 17, 32 * Math.min(1, g.suspicion), 4);
    }
  }

  // player (thief in black, gem glints in pocket)
  drawPerson(player.x, player.y, player.angle, '#15151f', '#e8b98d', '#000000');
  if (hasGem) { ctx.fillStyle = '#ff4d7e'; ctx.beginPath(); ctx.arc(player.x + 8, player.y + 8, 4, 0, 7); ctx.fill(); }
  if (player.sneak) {
    ctx.strokeStyle = 'rgba(160,200,255,0.6)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(player.x, player.y, 17, 0, 7); ctx.stroke();
  }

  // darkness vignette + light pools
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, 'rgba(4,6,18,0.05)'); vg.addColorStop(1, 'rgba(4,6,18,0.28)');
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

  drawHUD();
  if (state === 'title') drawTitle();
  if (state === 'caught') overlay('CAUGHT', msg + '\nPress R to try the gallery again.');
  if (state === 'leveldone') overlay('CLEAN GETAWAY', level.name + ' cleared in ' + fmt(timeInLevel) + '.\nPress Enter for the next gallery.');
  if (state === 'win') overlay('THE AURELIA HEART IS YOURS',
    'Three galleries, one ghost.\nTotal time ' + fmt(totalTime) + ' · Times caught: ' + detections + '\nPress Enter to play again.');
}
function fmt(s) { return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0'); }

function drawHUD() {
  ctx.fillStyle = 'rgba(8,10,24,0.72)'; ctx.fillRect(0, 0, W, 34);
  ctx.fillStyle = '#e8d9a8'; ctx.font = '16px Georgia'; ctx.textAlign = 'left';
  ctx.fillText('Night at the Aurelia — ' + level.name, 14, 22);
  ctx.textAlign = 'right';
  ctx.fillStyle = hasGem ? '#ff7ba3' : '#9aa3c7';
  ctx.fillText(hasGem ? '◆ GEM IN HAND' : '◇ steal the gem', W - 190, 22);
  ctx.fillStyle = '#e8d9a8'; ctx.fillText(fmt(timeInLevel), W - 90, 22);
  ctx.fillStyle = '#9aa3c7'; ctx.fillText((levelIdx + 1) + ' / ' + LEVELS.length, W - 20, 22);
  // detection meter
  if (alert > 0.03 && state === 'play') {
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(W / 2 - 90, 40, 180, 9);
    ctx.fillStyle = alert > 0.45 ? '#ff4040' : '#ffb040';
    ctx.fillRect(W / 2 - 90, 40, 180 * Math.min(1, alert), 9);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1; ctx.strokeRect(W / 2 - 90, 40, 180, 9);
  }
  if (msgT > 0 && state === 'play') {
    ctx.fillStyle = 'rgba(8,10,24,0.78)';
    const w = ctx.measureText(msg).width + 36;
    ctx.font = '17px Georgia';
    ctx.fillRect(W / 2 - w / 2, H - 52, w, 32);
    ctx.fillStyle = '#f2e7c4'; ctx.textAlign = 'center';
    ctx.fillText(msg, W / 2, H - 30);
  }
  ctx.fillStyle = 'rgba(200,208,235,0.55)'; ctx.font = '13px Georgia'; ctx.textAlign = 'left';
  ctx.fillText('WASD move · Shift sneak (quiet, harder to see) · R restart', 14, H - 12);
}

function overlay(title, body) {
  ctx.fillStyle = 'rgba(5,7,18,0.78)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e8c85a'; ctx.font = 'bold 46px Georgia';
  ctx.fillText(title, W / 2, H / 2 - 60);
  ctx.fillStyle = '#e6e2d4'; ctx.font = '19px Georgia';
  body.split('\n').forEach((line, i) => ctx.fillText(line, W / 2, H / 2 - 8 + i * 30));
}
function drawTitle() {
  ctx.fillStyle = 'rgba(5,7,18,0.72)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff4d7e';
  ctx.beginPath(); ctx.moveTo(W / 2, 108); ctx.lineTo(W / 2 + 26, 146); ctx.lineTo(W / 2, 184); ctx.lineTo(W / 2 - 26, 146); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath(); ctx.moveTo(W / 2, 108); ctx.lineTo(W / 2 + 12, 146); ctx.lineTo(W / 2 - 12, 146); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8c85a'; ctx.font = 'bold 52px Georgia';
  ctx.fillText('NIGHT AT THE AURELIA', W / 2, 252);
  ctx.fillStyle = '#c9cfe8'; ctx.font = 'italic 20px Georgia';
  ctx.fillText('a museum heist in three galleries', W / 2, 286);
  ctx.font = '18px Georgia'; ctx.fillStyle = '#e6e2d4';
  const lines = [
    'Slip past the guards\' vision cones. Hide behind crates and cases.',
    'Cameras sweep. Lasers blink. Running is loud — Shift to sneak.',
    'Take the Aurelia Heart and reach the EXIT unseen.',
    '',
    'WASD / arrows — move        Shift — sneak        R — restart',
  ];
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 340 + i * 30));
  ctx.fillStyle = '#e8c85a'; ctx.font = 'bold 22px Georgia';
  if ((performance.now() / 600) % 2 < 1.4) ctx.fillText('Press Enter to begin the heist', W / 2, 530);
}

// ---------- input ----------
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  audio();
  if (state === 'title' && (k === 'enter' || k === ' ')) startGame();
  else if (state === 'caught' && (k === 'r' || k === 'enter')) { loadLevel(levelIdx); state = 'play'; }
  else if (state === 'leveldone' && k === 'enter') { levelIdx++; loadLevel(levelIdx); state = 'play'; }
  else if (state === 'win' && k === 'enter') startGame();
  else if (state === 'play' && k === 'r') loadLevel(levelIdx);
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });

// screenshot staging: ?shot=title|play|gem|laser positions the scene deterministically
if (shotMode) {
  startGame();
  if (shotMode === 'title') state = 'title';
  if (shotMode === 'play') { player.x = 6.5 * TILE; player.y = 5.5 * TILE; }
  if (shotMode === 'gem') { levelIdx = 1; loadLevel(1); player.x = 20.5 * TILE; player.y = 6.5 * TILE; gem.taken = false; }
  if (shotMode === 'laser') { levelIdx = 2; loadLevel(2); player.x = 11.5 * TILE; player.y = 7.5 * TILE; hasGem = true; gem.taken = true; }
  state = shotMode === 'title' ? 'title' : 'play';
  // settle guards/cameras for a lively frame
  for (let i = 0; i < 45; i++) update(1 / 30);
  if (shotMode === 'play') guards[0].suspicion = 0.6;
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  update(dt); draw();
  requestAnimationFrame(frame);
}
if (!level) { loadLevel(0); state = 'title'; }
requestAnimationFrame(frame);

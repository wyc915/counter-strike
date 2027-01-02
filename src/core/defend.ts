import { BOSS_DROPS, BOSSES, draw, ELITE_DROPS, MONSTERS, type Difficulty, type MonsterId } from '../data/monsters';
import { rng } from './city';
import { depth } from './land';
import type { Monster, Player, Sim } from './sim';
/** 據點防守：守住無線電撐過十波。第一波前、之後每波前的準備秒數；全員準備好時剩下的秒數 */
export const WAVES = 10, FIRST = 45, REST = 30, SOON = 3;
/** 無線電：耐久、每人每秒修多少、能操作的距離、碰撞半徑 */
export const RADIO = { hp: 1500, fix: 20, reach: 2.2, r: .55 };
/** 怪物離玩家多近會改追玩家；追上後要多遠才放棄；被打中後追多少秒；離無線電多近就專心打它，被打中才會轉向 */
export const LURE = 12, LOSE = 16, GRUDGE = 6, FIXED = 6;
/** 怪物出現的距離範圍（m），以及同時在場的上限 */
export const ENTRY = [45, 75] as const, CAP = 30;
/** 三個據點；yaw 為無線電面向，box 為武器箱相對無線電的位置 */
export const POSTS = [
  { id: 'farm', name: '惠特克農場', x: -124.5, z: 169.5, yaw: 0, box: [3.4, .6] }, { id: 'hall', name: '鎮公所', x: 32.5, z: 29.5, yaw: 0, box: [3.4, .6] }, { id: 'fort', name: '達爾頓哨站', x: 171.5, z: 166.5, yaw: 0, box: [3.2, .6] },
] as const;
/** 每一波：一般怪數量、特殊怪比例、菁英數量、有沒有首領 */
export const TABLE: { n: number; special: number; elite?: number; boss?: boolean }[] = [
  { n: 8, special: 0 }, { n: 10, special: 0 }, { n: 12, special: .25 }, { n: 14, special: .3 }, { n: 12, special: .3, elite: 2 },
  { n: 16, special: .42 }, { n: 18, special: .45 }, { n: 18, special: .45, elite: 2 }, { n: 22, special: .6 }, { n: 16, special: .45, elite: 2, boss: true },
];
/** 難度只改數量，血量與傷害沿用 DIFFICULTY */
export const CROWD: Record<Difficulty, number> = { easy: .7, normal: 1, hard: 1.3, hell: 1.6 };
/** 一般怪數量：每多一人加四成 */
export const size = (wave: number, d: Difficulty, players: number) => Math.round(TABLE[wave - 1].n * CROWD[d] * (1 + .4 * Math.max(0, players - 1)));
/** 每波從幾個方向來 */ export const sides = (wave: number) => wave < 4 ? 1 : wave < 8 ? 2 : 3;
/** 武器箱三選一：衝鋒槍、霰彈槍、步槍各抽一把 */
export const CRATE = [['mp5a3', 'vector', 'p90'], ['rem870', 'stakeout'], ['akm', 'm4a1', 'scarl', 'aug', 'groza', 'f2000']];
/** 守完這幾波多一把好槍；守完這一波每人一件高級護甲；每波給幾份彈藥 */
export const GIFT = [3, 6, 9], PLATE = 5, AMMO = 2;
/** 送給成員的狀態 */
export interface SiegeState { wave: number; rest: number; left: number; hp: number; dirs: number[]; ready: string[] }

/** 一場防守的狀態；房主執行 update，成員只套用 state */
export class Siege {
  readonly post: typeof POSTS[number]; readonly x: number; readonly z: number; readonly box: { x: number; z: number };
  wave = 0; rest = FIRST; left = 0; hp: number = RADIO.hp; /** 下一波（或這一波）的來向，0 為北，順時針每 45° 加一 */ dirs: number[] = []; ready: string[] = [];
  /** 怪物眼中的無線電：當成一個不會動的玩家，沿用追擊與攻擊的規則 */ readonly beacon: Player;
  private R: () => number; private queue: MonsterId[] = []; private wait = 0; private held = new Set<string>(); private field: Uint16Array; private open: number[]; private stuck = new Map<number, { best: number; t: number }>(); private guns: string[]; private turn: number;
  constructor(private sim: Sim, seed: number) {
    const R = this.R = rng(seed ^ 0x5d1e6e), P = this.post = POSTS[Math.floor(R() * POSTS.length)], nav = sim.nav; this.x = P.x; this.z = P.z; this.box = { x: P.x + P.box[0], z: P.z + P.box[1] }; this.turn = R() < .5 ? 0 : 1;
    this.beacon = { id: '#radio', name: '', look: '', x: P.x, y: 0, z: P.z, yaw: 0, pitch: 0, hp: 1, down: 0, help: 0, use: false, gun: '', sight: '', crouch: false, moving: 0, safe: 0, kills: 0, gone: false, med: 0, vest: 0, armor: 0 };
    this.field = nav.field(P.x, P.z); const n = Array<number>(8).fill(0); for (let x = Math.floor(P.x - ENTRY[1]) + .5; x < P.x + ENTRY[1]; x += 2) for (let z = Math.floor(P.z - ENTRY[1]) + .5; z < P.z + ENTRY[1]; z += 2) { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz); if (d < ENTRY[0] || d > ENTRY[1] || !this.fit(x, z)) continue; n[(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8]++; }
    this.open = n.flatMap((q, i) => q > 90 ? [i] : []); this.guns = CRATE.map(l => l[Math.floor(R() * l.length)]); this.plan();
  }
  /** 走得到無線電、不繞遠路、不在水裡 */
  private fit(x: number, z: number) { const c = this.sim.nav.cell(x, z); return c >= 0 && !!this.sim.nav.open[c] && this.field[c] < 130 && depth(x, z) < .1; }
  get state(): SiegeState { return { wave: this.wave, rest: Math.round(this.rest * 100) / 100, left: this.left, hp: Math.round(this.hp), dirs: this.dirs, ready: this.ready }; }
  apply(s: SiegeState) { Object.assign(this, s); }
  /** 抽下一波的來向 */
  private plan() { const l = [...this.open]; this.dirs = Array.from({ length: Math.min(sides(Math.min(WAVES, this.wave + 1)), l.length) }, () => l.splice(Math.floor(this.R() * l.length), 1)[0]).sort(); }
  /** 第 k 個人站的位置：圍著無線電，面向它 */
  seat(k: number) { const a = 1.67 + (k % 8 + .5) * .5, x = this.x + Math.cos(a) * 3.1, z = this.z + Math.sin(a) * 3.1; return { x, z, yaw: Math.atan2(x - this.x, z - this.z) }; }
  /** 玩家現在按 E 能做什麼：修無線電，或表示準備好了 */
  task(p: Player): 'fix' | 'ready' | '' { if (p.down || p.gone || Math.hypot(p.x - this.x, p.z - this.z) > RADIO.reach) return ''; return this.hp < RADIO.hp ? 'fix' : this.rest > SOON && !this.ready.includes(p.id) ? 'ready' : ''; }
  /** 怪物的目標：夠近的玩家，否則是無線電 */
  target(m: Monster, live: Player[]) { let t = this.beacon, bd = 1e9; if (m.target === t.id && Math.hypot(m.x - t.x, m.z - t.z) < FIXED) return t; for (const p of live) { const d = Math.hypot(p.x - m.x, p.z - m.z); if (d < (p.id === m.target ? LOSE : LURE) && d < bd) { bd = d; t = p; } } return t; }
  /** 還在路上的慢怪走快一點，免得每波都在等 */
  pace(m: Monster) { return m.target === this.beacon.id && MONSTERS[m.type].speed < 2.3 && Math.hypot(m.x - this.x, m.z - this.z) > 18 ? 1.6 : 1; }
  /** 怪物與玩家都不能穿過無線電和武器箱 */
  block(p: { x: number; z: number }, r: number) { for (const [o, q] of [[this, RADIO.r], [this.box, .5]] as const) { const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), k = q + r; if (d < k && d > 1e-4) { p.x = o.x + dx / d * k; p.z = o.z + dz / d * k; } } }
  hurt(dmg: number) { if (this.hp <= 0) return; this.hp = Math.max(0, this.hp - dmg); if (this.hp > 0) return; this.sim.phase = 'lost'; this.sim.events.push({ e: 'over', won: false }); }
  /** 出現的位置：在預告的方向上，離玩家夠遠而且看不到 */
  private place() {
    const S = this.sim, live = [...S.players.values()].filter(p => !p.gone); let back: { x: number; z: number } | null = null;
    for (let i = 0; i < 90; i++) { const a = this.dirs[Math.floor(this.R() * this.dirs.length)] * Math.PI / 4 + (this.R() - .5) * .78, d = ENTRY[0] + (ENTRY[1] - ENTRY[0]) * this.R(), x = this.x + Math.sin(a) * d, z = this.z - Math.cos(a) * d; if (!this.fit(x, z)) continue; if (live.every(p => { const q = Math.hypot(p.x - x, p.z - z); return q > 25 && (q > 62 || !S.solids.sees(p.x, p.z, x, z)); })) return { x, z }; back ??= { x, z }; }
    return back ?? { x: this.x + ENTRY[0], z: this.z };
  }
  private begin() {
    const S = this.sim, T = TABLE[this.wave++], list: MonsterId[] = Array.from({ length: size(this.wave, S.difficulty, S.players.size) }, () => draw(this.R() < T.special, this.R()));
    const put = (type: MonsterId, u: number) => list.splice(Math.floor(list.length * u), 0, type); for (let i = 0; i < (T.elite ?? 0); i++) put((this.turn++ & 1) ? 'axeman' : 'brute', .25 + .5 * i / T.elite!); const boss = T.boss ? BOSSES[Math.floor(this.R() * BOSSES.length)] : undefined; if (boss) put(boss, .5);
    this.queue = list; this.left = list.length; this.rest = 0; this.ready = []; this.wait = 0; this.stuck.clear(); S.events.push({ e: 'wave', n: this.wave, boss });
    let k = 0; for (const p of S.players.values()) { if (!p.gone) continue; const q = this.seat(k++); Object.assign(p, { ...q, y: 0, gone: false, down: 0, help: 0, hp: 100, safe: 4, med: 0, vest: 0, armor: 0 }); S.events.push({ e: 'back', id: p.id, ...q }); }
  }
  /** 守完一波：發補給，抽下一波的方向 */
  private clear() {
    const S = this.sim, n = this.wave; if (n >= WAVES) { S.phase = 'won'; S.events.push({ e: 'over', won: true }); return; } const gun = GIFT.includes(n), vest = n === PLATE, who = [...S.players.values()].filter(p => !p.gone);
    for (const p of who) { p.med++; if (vest) { p.vest = 2; p.armor = 100; } } if (gun) { const l = n === GIFT[2] ? BOSS_DROPS : ELITE_DROPS.filter(g => g !== 'deagle' && g !== 'm10'); S.drop('gun', this.box.x + .2, this.box.z + 1.9, l[Math.floor(this.R() * l.length)]); }
    this.rest = REST; this.plan(); S.events.push({ e: 'clear', n, ids: who.map(p => p.id), gun, vest });
  }
  /** 還有人沒選時，三把槍一直放在箱邊；都選完才收走 */
  private stock() { const S = this.sim, want = [...S.players.values()].some(p => !p.chose), has = S.pickups.some(q => q.crate); if (want === has) return; if (!want) { S.pickups = S.pickups.filter(q => !q.crate); S.rev++; return; } this.guns.forEach((g, i) => { S.drop('gun', this.box.x + (i - 1) * 1.15, this.box.z + .85, g).crate = true; }); }
  /** 回傳 false 表示這一局結束了 */
  update(dt: number, live: Player[]) {
    const S = this.sim; this.stock();
    for (const p of live) { const was = this.held.has(p.id); if (p.use) this.held.add(p.id); else this.held.delete(p.id); if (!p.use) continue; const t = this.task(p); if (t === 'fix') this.hp = Math.min(RADIO.hp, this.hp + RADIO.fix * dt); else if (t === 'ready' && !was && !S.pickups.some(q => q.kind === 'gun' && Math.hypot(q.x - p.x, q.z - p.z) < 2.1)) this.ready = [...this.ready, p.id]; }
    if (this.rest > 0) { if (this.rest > SOON && live.length && live.every(p => this.ready.includes(p.id))) this.rest = SOON; if ((this.rest -= dt) <= 0) this.begin(); return; }
    const alive = S.monsters.filter(m => m.state !== 'dead'); if ((this.wait -= dt) <= 0 && this.queue.length && alive.length < CAP) { this.wait = Math.min(1.2, 15 / this.queue.length) * (.6 + this.R() * .8); const q = this.place(), m = S.add(this.queue.shift()!, q.x, q.z); m.state = 'chase'; m.t = 0; m.target = this.beacon.id; alive.push(m); }
    for (const m of alive) { if (m.act || m.target !== this.beacon.id) { this.stuck.delete(m.id); continue; } const d = this.field[S.nav.snap(m.x, m.z)] ?? 65535, q = this.stuck.get(m.id); if (!q || d < q.best - 1) this.stuck.set(m.id, { best: d, t: S.time }); else if (d > 9 && S.time - q.t > 15) { Object.assign(m, this.place()); this.stuck.delete(m.id); } } // 卡住的換個地方重新走
    this.left = this.queue.length + alive.length; if (!this.left) this.clear();
  }
}
/** 來向的名稱，順序與 dirs 相同 */
export const COMPASS = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];

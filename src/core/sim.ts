import { shuffled, vacant } from './squad';
import { BAT, bash, KNOCK, REACH } from './melee';
import { able, armed, ARMS, canLose, LEGS, low, swing, axed } from './limbs';
import { outside, Zone } from './zone';
import { GRUDGE, Siege, type SiegeState } from './defend';
import type { Load } from './weapon';
import { rollSight, type Sight } from './sights';
import { AXE, BOSSES, draw, SPEW, BLAST, DIFFICULTY, ELITE_DROPS, BOSS_DROPS, COMMON_DROPS, COMMON_GUN, SOLO_ELITE_DROPS, LEAP, MONSTERS, damage, type Difficulty, type MonsterId, type Part } from '../data/monsters';
import { depth, drag, surface, WAYS } from './land';
import { gap, out } from './town';
import { base, HALF_X, HALF_Z, makeCity, Nav, rng, Solids, type City, type Spot } from './city';
export type MState = 'idle' | 'chase' | 'attack' | 'dead';
export interface Monster { id: number; type: MonsterId; x: number; z: number; yaw: number; hp: number; max: number; state: MState; /** 目前狀態經過秒數 */ t: number; style: number; speed: number; seed: number; hitT: number; hitDir: number; cd: number; done: boolean; dash: number; mind: number; target: string; look: number; /** 已斷的手腳（core/limbs.ts） */ gone: number; /** 各肢累積的傷害 */ wear: number[]; /** 斷肢後的踉蹌秒數 */ stun: number; /** 離地高度 */ y: number; /** 暴君下次吐酸的等待秒數（只在房主端） */ spew?: number; /** 跳躍者：0 在地上、1 爬牆、2 掛在牆上、3 空中、4 摔倒；在牆上時 yaw 為牆面朝外的方向 */ act: number; jump?: Jump }
/** 跳躍者的動作資料，只在房主端使用 */
interface Jump { vx: number; vy: number; vz: number; /** 要爬到的高度 */ top: number; t: number; wait: number; fall: boolean; /** 正要跑去爬的牆面 */ wall: { x: number; z: number; yaw: number; t: number } | null }
export interface Player { id: string; name: string; /** 外觀（core/squad.ts） */ look: string; x: number; y: number; z: number; yaw: number; pitch: number; hp: number; down: number; /** 被救援進度 */ help: number; use: boolean; gun: string; /** 目前架著的瞄準鏡 */ sight: Sight; crouch: boolean; moving: number; safe: number; kills: number; gone: boolean; /** 身上的急救箱數量 */ med: number; /** 穿著的護甲等級，0 為沒穿 */ vest: 0 | Tier; /** 剩餘護甲值 */ armor: number; /** 據點防守：已從武器箱選過槍 */ chose?: boolean; /** 槍的狀態，供其他玩家顯示動作 */ load?: Load }
/** 護甲：1 初級、2 高級 */ export type Tier = 1 | 2;
/** 各級護甲值；生命上限的 50% 與 100% */
export const ARMOR: Record<Tier, number> = { 1: 50, 2: 100 };
/** 要不要換上地上的護甲：高級一定換掉初級，其餘看哪一件的護甲值高 */
export const wants = (p: { vest: 0 | Tier; armor: number }, tier: Tier) => tier > p.vest || p.armor < ARMOR[tier];
/** 先扣護甲再扣生命，護甲扣完就壞了 */
const soak = (p: Player, dmg: number) => { const a = Math.min(p.armor, dmg); p.armor -= a; if (p.armor <= 0) { p.armor = 0; p.vest = 0; } p.hp -= dmg - a; };
export interface Pickup { id: number; kind: 'ammo' | 'med' | 'gun' | 'vest'; gun?: string; /** 護甲等級 */ tier?: Tier; x: number; z: number; /** 槍內剩餘彈數，-1 為滿 */ mag: number; /** 槍上的瞄準鏡 */ sight?: Sight; /** 據點防守武器箱裡的槍：每人選一把，拿了不會少 */ crate?: boolean }
export interface Acid { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; /** >0 表示已落地成為酸池，為剩餘秒數 */ pool: number }
export type SimEvent = { e: 'hurt'; id: string; dmg: number; x: number; z: number } | { e: 'kill'; m: number; type: MonsterId; by: string; head: boolean; x: number; z: number } | { e: 'growl' | 'swing' | 'spit' | 'slam' | 'splash' | 'fuse' | 'boom' | 'shriek' | 'land'; type?: MonsterId; /** 出手的怪物編號 */ id?: number; x: number; z: number } | { e: 'got'; id: string; p: Pickup } | { e: 'down' | 'up' | 'healed'; id: string } | { e: 'frag'; id: string; /** 空字串表示倒在安全區外 */ by: string; gun: string; head: boolean } | { e: 'over'; won: boolean; /** 對戰模式的優勝者，沒有人存活時為空字串 */ winner?: string } | { e: 'boss'; type: MonsterId; x: number; z: number } | /** 據點防守：新的一波開始、守完一波發補給、倒下的人回到據點 */ { e: 'wave'; n: number; boss?: MonsterId } | { e: 'clear'; n: number; ids: string[]; gun: boolean; vest: boolean } | { e: 'back'; id: string; x: number; z: number; yaw: number };
export const EXIT_R = 4.5, MAX_HP = 100, BLEED = 30, REVIVE = 3.5, HEAL = 45;
/** escape：合作打怪撤離；defend：守住無線電撐過十波（core/defend.ts）；duel：沒有怪物，玩家互相對戰到剩一人 */
export type Rules = 'escape' | 'defend' | 'duel';
/** 對戰模式出現的槍；開場身上只有球棒 */
export const DUEL_GUNS = ['glock17', ...ELITE_DROPS, ...BOSS_DROPS]; /** 手槍只放在住宅，每種兩把；其餘每種只有一把 */ export const DUEL_SIDE = ['glock17', 'deagle', 'm10'], DUEL_STOCK = [...DUEL_GUNS, ...DUEL_SIDE]; const DUEL_AMMO = 120, DUEL_MED = 38, DUEL_VEST = 19;
/** 對戰模式一定有一把槍的重點建築；同類有好幾間時抽一間 */
export const DUEL_SURE = ['sheriff', 'chapel', 'school', 'hall', 'gas', 'motel', 'hardware', 'barn', 'mill', 'dock', 'ware'];
/** 住宅；手槍全放這裡，長槍扣掉重點建築與留給其他商店、倉庫的 DUEL_SHOPS 把後也放這裡。一間只放一把 */
const HOMES = ['house', 'farm', 'cabin', 'hut'], DUEL_SHOPS = 2, /** 出生點離最近一把槍的距離上限（m） */ DUEL_NEAR = 45, /** 子彈與急救箱放在屋內的比例 */ DUEL_IN = .5;

export interface Snapshot { time: number; hold: number; phase: 'play' | 'won' | 'lost'; m: [number, MonsterId, number, number, number, number, number, MState, number, number, number, number, number, number, number, number, number, number, number][]; p: Player[]; /** 沒有變動時省略 */ u?: Pickup[]; a: Acid[]; d?: SiegeState }
/** 每個補給點有東西的機率。補給點分布到每棟房舍後調低，整張圖的總量不變 */
const LOOT = .46;
/** 護甲：沒有東西的補給點出現的機率、一般怪掉落的機率（都約為急救箱的一半），以及高級的比例 */
const VEST = { spot: .094, kill: .04, high: .3 };
/** 路上每 4 m 一點；同一張地圖只算一次 */
const LANES = new WeakMap<City, ReturnType<typeof survey>>(), survey = (city: City) => WAYS.flatMap(w => w.pts.slice(1).flatMap((q, k) => { const [ax, az] = w.pts[k], l = Math.hypot(q[0] - ax, q[1] - az), n = Math.max(1, Math.round(l / 4)); return Array.from({ length: n }, (_, i) => { const t = (i + .5) / n, x = ax + (q[0] - ax) * t, z = az + (q[1] - az) * t; return { w, x, z, dx: (q[0] - ax) / l, dz: (q[1] - az) / l, /** 林間小路 */ wood: w.dirt && city.trees.filter(e => Math.hypot(e.x - x, e.z - z) < 15).length > 4 }; }); }));
const lanes = (city: City) => { let l = LANES.get(city); if (!l) LANES.set(city, l = survey(city)); return l; };
/** 每棟屋內能放東西的位置；各出生點彼此相通，同一張地圖只算一次 */
const ROOMS = new WeakMap<Nav, ReturnType<typeof search>>(), search = (city: City, nav: Nav, reach: Uint16Array) => city.sheds.map(s => { const at: { x: number; z: number }[] = [], r = Math.hypot(s.w, s.d) / 2; for (let x = Math.floor(s.x - r) + .5; x < s.x + r; x++) for (let z = Math.floor(s.z - r) + .5; z < s.z + r; z++) { const c = nav.cell(x, z); if (gap(s, x, z) < -.7 && c >= 0 && nav.open[c] && reach[c] !== 65535) at.push({ x, z }); } /** 紙箱、椅子等沒有碰撞的擺設會蓋住東西 */ const junk = s.decor.filter(d => d.k !== 'rug' && d.k !== 'paper' && (d.y ?? 0) < .4).map(d => out(s, d.u, d.v)), bare = at.filter(p => junk.every(q => Math.hypot(q[0] - p.x, q[1] - p.z) > .9)); if (bare.length) at.splice(0, at.length, ...bare); const free = (p: { x: number; z: number }) => { let n = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const c = nav.cell(p.x + i, p.z + j); if (c >= 0 && nav.open[c]) n++; } return n; }, most = Math.min(8, Math.max(0, ...at.map(free))); return { s, at, /** 四周空曠、一進門就看得到的位置，用來放槍 */ clear: at.filter(p => free(p) >= most) }; }).filter(q => q.at.length);
const roomsOf = (city: City, nav: Nav, reach: Uint16Array) => { let l = ROOMS.get(nav); if (!l) ROOMS.set(nav, l = search(city, nav, reach)); return l; };
/** 房主執行的世界：只吃玩家輸入與時間，輸出狀態與事件 */
export class Sim {
  readonly city: City; readonly solids: Solids; readonly nav: Nav; readonly spawn: Spot; readonly exit: Spot;
  monsters: Monster[] = []; players = new Map<string, Player>(); pickups: Pickup[] = []; acids: Acid[] = []; events: SimEvent[] = [];
  time = 0; phase: 'play' | 'won' | 'lost' = 'play'; hold = 0; private n = 1; private R: () => number; private fields = new Map<string, { f: Uint16Array<ArrayBuffer>; t: number }>(); private spawnT = 3; private bossId = -1;
  private looks: string[]; /** 地上物品每次增減就加一，供連線判斷要不要重送 */ rev = 0; /** 對戰模式的出生點，依加入順序使用 */ readonly starts: Spot[] = []; private bags = new Map<string, Map<string, Sight>>(); private most = 0; /** 對戰模式的安全區 */ zone: Zone | null = null; /** 據點防守的波次與無線電 */ readonly siege: Siege | null = null;
  constructor(readonly difficulty: Difficulty, readonly seed = Math.floor(Math.random() * 1e9), city = makeCity(), solids = new Solids(city.boxes), nav = new Nav(solids), readonly rules: Rules = 'escape') {
    this.looks = shuffled(seed); this.city = city; this.solids = solids; this.nav = nav; const R = this.R = rng(seed), D = DIFFICULTY[difficulty]; this.spawn = city.spawns[Math.floor(R() * city.spawns.length)];
    const far = city.exits.filter(e => Math.hypot(e.x - this.spawn.x, e.z - this.spawn.z) > 230); this.exit = far[Math.floor(R() * far.length)];
    if (rules === 'duel') { this.scatter(); return; }
    if (rules === 'defend') { const s = this.siege = new Siege(this, seed), q = s.seat(0); this.exit = { name: '無線電', x: s.x, z: s.z, yaw: 0 }; this.spawn = { name: '', ...q }; } else {
    for (let i = 0; i < D.count; i++) { const p = this.free(28); this.add(this.roll(), p.x, p.z); }
    const route = this.route(), pack = Array.from({ length: D.elite }, () => this.elite()).flatMap(t => t === 'axeman' ? [t, t] : [t]); for (let i = 0; i < pack.length; i++) { const c = route[Math.floor(route.length * (.28 + .5 * (i + R()) / pack.length))] ?? route[0]; const p = this.around(c, 4, 16) ?? c; this.add(pack[i], p.x, p.z); } const sx = -Math.sign(this.exit.x) * (Math.abs(this.exit.x) > 40 ? 9 : 0), sz = -Math.sign(this.exit.z) * (Math.abs(this.exit.x) > 40 ? 0 : 9), c = nav.snap(this.exit.x + sx, this.exit.z + sz); this.bossId = this.add(BOSSES[(Math.imul(seed | 0, 2654435761) >>> 16) % BOSSES.length], c % nav.w + .5 - HALF_X, Math.floor(c / nav.w) + .5 - HALF_Z).id; }
    const empty: typeof city.loot = []; for (const l of city.loot) if (R() < LOOT) this.drop(R() < .78 ? 'ammo' : 'med', l.x, l.z); else empty.push(l);
    for (const l of city.arms) if (R() < .7) this.drop('gun', l.x, l.z, ELITE_DROPS[Math.floor(R() * ELITE_DROPS.length)]); // 軍方檢查站與電塔的武器箱
    const V = rng(seed ^ 0xa4303); for (const l of empty) if (V() < VEST.spot) this.vest(l.x, l.z, V); // 獨立亂數，不影響怪物
  }
  /** 對戰模式：槍只放在屋內（重點建築必有，其餘抽籤），子彈與急救箱放在屋內與路上；出生點彼此拉開，附近一定有槍 */
  private scatter() {
    const R = this.R, S = this.starts, one = <T>(l: T[]) => l[Math.floor(R() * l.length)], far = (l: { x: number; z: number }[], x: number, z: number) => l.reduce((m, q) => Math.min(m, Math.hypot(q.x - x, q.z - z)), 1e9);
    const lane = lanes(this.city);
    const road = (wood = 1) => { for (;;) { const l = one(lane); if (l.wood && R() > wood) continue; const o = (R() * 2 - 1) * Math.max(.4, l.w.w - .9), x = l.x - l.dz * o, z = l.z + l.dx * o, c = this.nav.cell(x, z); if (c < 0 || !this.nav.open[c] || this.reach[c] === 65535) continue; const k = x * l.dx + z * l.dz > 0 ? 1 : -1; return { x: c % this.nav.w + .5 - HALF_X, z: Math.floor(c / this.nav.w) + .5 - HALF_Z, yaw: Math.atan2(l.dx * k, l.dz * k) }; } }; // 沿路面向地圖中央
    const rooms = roomsOf(this.city, this.nav, this.reach);
    const guns = DUEL_GUNS.filter(g => !DUEL_SIDE.includes(g)), left = new Set(rooms), arm = (q?: typeof rooms[number]) => { if (!q || !guns.length) return; left.delete(q); const p = one(q.clear); this.drop('gun', p.x, p.z, guns.splice(Math.floor(R() * guns.length), 1)[0]); }, name = (q: typeof rooms[number]) => q.s.trade ?? q.s.use, home = (q: typeof rooms[number]) => HOMES.includes(name(q));
    for (const n of DUEL_SURE) arm(one(rooms.filter(q => name(q) === n)));
    const deal = (homes: boolean, keep: number) => { while (guns.length > keep) { const l = [...left].filter(q => home(q) === homes), apart = l.filter(q => far(this.pickups, q.s.x, q.s.z) > 35); arm(one(apart.length ? apart : l)); } };
    deal(false, guns.length - DUEL_SHOPS); guns.push(...DUEL_SIDE, ...DUEL_SIDE); deal(true, 0);
    const near = (q: { x: number; z: number }) => { const d = far(this.pickups, q.x, q.z); return d > 12 && d < DUEL_NEAR; }, pool: ReturnType<typeof road>[] = []; for (let i = 0; i < 6000 && pool.length < 420; i++) { const q = road(); if (near(q)) pool.push(q); }
    const add = (q: typeof pool[number]) => S.push({ name: '', ...q }), rim = pool.filter(q => Math.abs(q.x) > HALF_X * .7 || Math.abs(q.z) > HALF_Z * .7); add(one(rim) ?? pool[0]);
    while (S.length < 8) { const D = pool.map(q => far(S, q.x, q.z)), best = Math.max(...D); add(one(pool.filter((_, i) => D[i] >= best * .88))); }
    const mid = pool.filter(q => Math.abs(q.x) < HALF_X * .7 && Math.abs(q.z) < HALF_Z * .7); this.zone = new Zone(this.seed, one(mid) ?? pool[0]);
    const put = (kind: 'ammo' | 'med' | 'vest', space: number) => { const same = this.pickups.filter(q => q.kind === kind), pick = () => R() < DUEL_IN ? one(one(rooms).at) : road(.2); let p = pick(); for (let i = 0; i < 60 && (far(same, p.x, p.z) < space || far(S, p.x, p.z) < 4 || far(this.pickups, p.x, p.z) < 1.5); i++) p = pick(); if (kind === 'vest') this.vest(p.x, p.z); else this.drop(kind, p.x, p.z); };
    for (let i = 0; i < DUEL_AMMO; i++) put('ammo', 7); for (let i = 0; i < DUEL_MED; i++) put('med', 16); for (let i = 0; i < DUEL_VEST; i++) put('vest', 28);
  }
  /** late：對戰開始後才加入的人先觀戰 */
  join(id: string, name: string, late = false) { const k = this.players.size, s = this.starts[k % 8], p: Player = { id, name, look: vacant(this.looks, [...this.players.values()].map(q => q.look)), x: this.spawn.x - Math.sign(this.spawn.x) * (k % 2) * 1.4, y: 0, z: this.spawn.z - Math.sign(this.spawn.z) * Math.floor(k / 2) * 1.4, yaw: this.spawn.yaw, pitch: 0, hp: MAX_HP, down: 0, help: 0, use: false, gun: this.rules === 'duel' ? BAT : 'glock17', sight: '', crouch: false, moving: 0, safe: 4, kills: 0, gone: false, med: 0, vest: 0, armor: 0 }; if (s) Object.assign(p, { x: s.x, z: s.z, yaw: s.yaw }); if (this.siege) Object.assign(p, this.siege.seat(k)); if (this.rules === 'duel') { if (late) { p.gone = true; p.hp = 0; } else { this.most++; this.bags.set(id, new Map()); } } this.players.set(id, p); return p; }
  leave(id: string) { const p = this.players.get(id); if (p) this.spill(p); this.players.delete(id); this.fields.delete(id); }
  private alive() { return [...this.players.values()].filter(p => !p.down && !p.gone); }
  private roll(): MonsterId { const special = this.R() <= DIFFICULTY[this.difficulty].special; return draw(special, this.R()); }
/** 以某點為中心、距離 a 到 b 之間的可走位置 */
  private around(o: { x: number; z: number }, a: number, b: number, ok: (x: number, z: number) => boolean = () => true) { for (let i = 0; i < 60; i++) { const t = this.R() * Math.PI * 2, d = Math.sqrt(a * a + (b * b - a * a) * this.R()), x = o.x + Math.sin(t) * d, z = o.z + Math.cos(t) * d, c = this.nav.cell(x, z); if (c >= 0 && this.nav.open[c] && this.reach[c] !== 65535 && depth(x, z) < .1 && ok(x, z)) return { x, z }; } return null; }
  /** 地圖很大，怪物只在玩家周圍出現：離每個人至少 away，看得到的地方要更遠 */
  private free(away: number) { const L = this.alive(), o = L.length ? L[Math.floor(this.R() * L.length)] : this.spawn; return this.around(o, away, L.length ? 75 : 95, (x, z) => L.every(p => { const d = Math.hypot(p.x - x, p.z - z); return d >= away && (d >= 60 || !this.solids.sees(p.x, p.z, x, z)); })) ?? this.around(o, 62, 95) ?? { x: this.exit.x, z: this.exit.z }; }
  /** 出生點走到逃生點的路線，每公尺一點 */
  private route() { const f = this.nav.field(this.exit.x, this.exit.z), L: { x: number; z: number }[] = [], p = { x: this.spawn.x, z: this.spawn.z }; for (let i = 0; i < 1500; i++) { const [x, z] = this.nav.dir(f, p.x, p.z); if (!x && !z) break; p.x += x; p.z += z; L.push({ ...p }); } return L.length ? L : [p]; }
  private _reach?: Uint16Array; private get reach() { return this._reach ??= this.nav.field(this.spawn.x, this.spawn.z); }
  /** 菁英輪流出場，由種子決定誰先；輪到伐木巨漢時一次出兩個 */
  private turn = -1; private elite(): MonsterId { return ((this.turn = this.turn < 0 ? this.seed % 2 : this.turn + 1) & 1) ? 'axeman' : 'brute'; }
  add(type: MonsterId, x: number, z: number): Monster { const S = MONSTERS[type], D = DIFFICULTY[this.difficulty], hp = S.hp * D.hp * (S.tier === 'Boss' ? 1 + Math.max(0, this.players.size - 1) * .5 : 1), m: Monster = { id: this.n++, type, x, z, yaw: this.R() * 6.28, hp, max: hp, state: 'idle', t: this.R() * 5, style: 0, speed: 0, seed: this.R(), hitT: 9, hitDir: 0, cd: 0, done: false, dash: 6, mind: 0, target: '', look: 0, gone: 0, wear: [0, 0, 0, 0], stun: 0, y: 0, act: 0 }; this.monsters.push(m); return m; }
  drop(kind: Pickup['kind'], x: number, z: number, gun?: string, mag = -1, sight?: Sight) { const c = this.nav.snap(x, z), id = this.n++, p: Pickup = { id, kind, gun, sight: gun ? sight ?? rollSight(gun, this.seed, id) : undefined, x: Math.abs(c % this.nav.w + .5 - HALF_X - x) < 1 ? x : c % this.nav.w + .5 - HALF_X, z: Math.abs(Math.floor(c / this.nav.w) + .5 - HALF_Z - z) < 1 ? z : Math.floor(c / this.nav.w) + .5 - HALF_Z, mag }; this.pickups.push(p); this.rev++; return p; }
  private vest(x: number, z: number, R = this.R) { this.drop('vest', x, z).tier = R() < VEST.high ? 2 : 1; }
  /** 玩家換槍時放下手上的槍；對戰模式只能放下自己真的有的，才不會多出第二把 */
  put(id: string, gun: string, mag: number, sight: Sight = '') { const p = this.players.get(id); if (!p || p.gone) return; if (this.rules === 'duel') { const b = this.bags.get(id), s = b?.get(gun); if (s === undefined) return; b!.delete(gun); sight = s; } this.drop('gun', p.x, p.z, gun, mag, sight); }
  /** 對戰模式：倒下或離線時身上的東西掉在原地 */
  private spill(p: Player) { const b = this.bags.get(p.id); if (!b) return; let n = 0; const at = () => { const a = n++ * 2.4, r = .5 + n * .12; return [p.x + Math.sin(a) * r, p.z + Math.cos(a) * r] as const; }; for (const [g, s] of b) this.drop('gun', ...at(), g, -1, s); for (let i = 0; i < Math.min(p.med, 5); i++) this.drop('med', ...at()); if (!p.gone) this.drop('ammo', ...at()); p.med = 0; b.clear(); this.bags.delete(p.id); }
  /** 球棒打不打得到：容許連線延遲造成的位置誤差 */
  private near(a: Player | undefined, b: { x: number; z: number }, r: number) { return !!a && !a.down && !a.gone && Math.hypot(a.x - b.x, a.z - b.z) < REACH + r + 1; }
  /** 手腳累積傷害，超過耐久就斷。倒在地上又沒有手可爬的，會當場死亡 */
  private maim(m: Monster, limb: number, d: number) {
    const S = MONSTERS[m.type]; if (!canLose(S, m.gone, limb) || (m.wear[limb] += d) < m.max * S.limb[limb < 2 ? 0 : 1]) return;
    m.gone |= 1 << limb; m.hitT = 0; if (S.tier !== 'Boss') { m.stun = limb < 2 ? .45 : 1.1; m.speed = 0; if (m.state === 'attack') { m.state = 'chase'; m.t = 0; } m.cd = Math.max(m.cd, m.stun + .3); } if (!able(S, m.gone).speed) m.hp = 0;
  }
  /** 命中：由開槍者回報著彈動能與部位；bat 為用球棒打的；limb 為打中哪一肢，-1 為其他部位 */
  hit(by: string, id: number, energy: number, part: Part, dx: number, dz: number, bat = false, limb = -1) {
    const m = this.monsters.find(q => q.id === id); if (!m || m.state === 'dead' || !(energy > 0)) return; const S = MONSTERS[m.type]; if (bat && !this.near(this.players.get(by), m, S.radius)) return; if (part === 'heart' && armed(m.type, m.gone)) return this.blast(m, by); const d = bat ? bash(part, S) : damage(Math.min(energy, 20000), part, S); m.hp -= d; if (part === 'limb') this.maim(m, limb, bat ? d * .5 : d); if (d > m.max * .08 || m.hitT > .5) { m.hitT = 0; m.hitDir = Math.atan2(dx, dz) - m.yaw; } if (d > m.max * .35 && m.state === 'attack' && S.tier !== 'Boss') { m.state = 'chase'; m.t = 0; m.cd = .5; }
    if (bat && S.tier === '一般') { const l = Math.hypot(dx, dz) || 1; m.x += dx / l * KNOCK; m.z += dz / l * KNOCK; this.solids.push(m, S.radius); m.speed = 0; if (m.state === 'attack' && !m.done) { m.state = 'chase'; m.t = 0; } m.cd = Math.max(m.cd, .45); } // 打退並打斷攻擊，沒子彈時才有機會活下來
    if (m.state === 'idle') { m.state = 'chase'; m.t = 0; } m.target = by; m.mind = this.siege ? GRUDGE : 1.5; if (m.act > 0 && m.act < 4 && (m.act === 3 || d > m.max * .12 || m.gone & LEGS)) this.topple(m); if (m.hp > 0) return;
    m.hitDir = Math.atan2(dx, dz) - m.yaw; this.fell(m, by, part === 'head');
  }
  /** 單人遊玩時一般怪掉的槍：四把輪完才重複 */
  private bare = 0; private bag: string[] = [];
  private spoil(m: Monster) { if (++this.bare < COMMON_GUN.within && this.R() >= COMMON_GUN.chance) return; this.bare = 0; if (!this.bag.length) this.bag = [...COMMON_DROPS]; this.drop('gun', m.x - .5, m.z - .2, this.bag.splice(Math.floor(this.R() * this.bag.length), 1)[0]); }
  /** 倒下並掉落物品；by 為空字串表示不是玩家打倒的 */
  private fell(m: Monster, by: string, head = false) {
    const S = MONSTERS[m.type]; m.hp = 0; m.state = 'dead'; m.t = 0; m.speed = 0; const p = this.players.get(by); if (p) p.kills++; if (by) this.events.push({ e: 'kill', m: m.id, type: m.type, by, head, x: m.x, z: m.z });
    if (S.tier === '一般') { const u = this.R(); if (u < .38) this.drop('ammo', m.x + .5, m.z); else if (u < .46) this.drop('med', m.x, m.z + .5); else if (u < .46 + VEST.kill) this.vest(m.x, m.z + .5); if (by && this.players.size === 1) this.spoil(m); } else { const list = S.tier === 'Boss' ? BOSS_DROPS : this.players.size === 1 ? SOLO_ELITE_DROPS : ELITE_DROPS; this.drop('gun', m.x + .7, m.z + .2, list[Math.floor(this.R() * list.length)]); this.drop('ammo', m.x - .6, m.z); }
  }
  /** 膿囊爆炸：自己四分五裂，波及玩家與其他怪物，附近的膿囊會連鎖引爆 */
  private blast(m: Monster, by: string) {
    m.gone = 15; m.hitT = 0; m.hitDir = 0; this.fell(m, by); this.events.push({ e: 'boom', x: m.x, z: m.z }); const force = (q: { x: number; y?: number; z: number }) => { const d = Math.hypot(q.x - m.x, q.z - m.z, (q.y ?? 0) - m.y); return d < BLAST.r && this.solids.sees(m.x, m.z, q.x, q.z, 1) ? 1 - (d / BLAST.r) ** 2 : 0; };
    for (const p of this.marks(this.alive())) if (p.y < 2.2) { const k = force(p); if (k > 0) this.hurt(p, BLAST.player * k, m.x, m.z); }
    for (const q of [...this.monsters]) { if (q.state === 'dead') continue; const k = force(q); if (k <= 0) continue; q.hp -= BLAST.monster * k; q.hitT = 0; q.hitDir = Math.atan2(q.x - m.x, q.z - m.z) - q.yaw; if (q.state === 'idle') { q.state = 'chase'; q.t = 0; } if (q.act > 0 && q.act < 4) this.topple(q); if (q.hp > 0) continue; if (armed(q.type, q.gone)) this.blast(q, by); else this.fell(q, by); }
  }
  /** 怪物能攻擊的對象：存活的玩家，據點防守時加上無線電 */
  private marks(live: Player[]) { return this.siege ? [...live, this.siege.beacon] : live; }
  /** 槍聲引怪 */
  noise(x: number, z: number, r: number, by: string) { for (const m of this.monsters) if (m.state === 'idle' && Math.hypot(m.x - x, m.z - z) < r * (.6 + m.seed * .5)) { m.state = 'chase'; m.t = 0; m.target = by; } }
  take(id: string, pid: number) { const p = this.players.get(id), k = this.pickups.findIndex(q => q.id === pid); if (!p || p.down || k < 0) return false; const u = this.pickups[k]; if (Math.hypot(u.x - p.x, u.z - p.z) > 2.6 || p.gone || u.kind === 'vest' && !wants(p, u.tier!) || u.crate && p.chose) return false; if (u.crate) p.chose = true; else this.pickups.splice(k, 1); this.rev++; if (u.kind === 'med') p.med++; else if (u.kind === 'vest') { p.vest = u.tier!; p.armor = ARMOR[u.tier!]; } else if (u.kind === 'gun') this.bags.get(id)?.set(u.gun!, u.sight ?? ''); this.events.push({ e: 'got', id, p: u }); return true; }
  /** 使用一個急救箱 */
  heal(id: string) { const p = this.players.get(id); if (!p || p.down || p.gone || p.med < 1 || p.hp >= MAX_HP || this.phase !== 'play') return false; p.med--; p.hp = Math.min(MAX_HP, p.hp + HEAL); this.events.push({ e: 'healed', id }); return true; }
  /** 對戰模式：玩家打中玩家 */
  shoot(by: string, id: string, energy: number, part: Part, bat = false) {
    const a = this.players.get(by), p = this.players.get(id); if (this.rules !== 'duel' || !a || !p || a === p || a.gone || p.gone || p.safe > 0 || this.phase !== 'play' || !(energy > 0) || bat && !this.near(a, p, .3)) return;
    const dmg = bat ? bash(part) : damage(Math.min(energy, 20000), part === 'heart' ? 'torso' : part, MONSTERS.walker); soak(p, dmg); this.events.push({ e: 'hurt', id, dmg, x: a.x, z: a.z }); if (p.hp > 0) return;
    a.kills++; this.out(p, by, bat ? BAT : a.gun, part === 'head');
  }
  private out(p: Player, by: string, gun: string, head: boolean) { p.hp = p.armor = p.vest = 0; this.spill(p); p.gone = true; this.events.push({ e: 'frag', id: p.id, by, gun, head }); }
  /** 圈外持續扣血；同時撐不住時，剩餘生命最多的人留到最後 */
  private burn(dt: number, live: Player[]) { const Z = this.zone?.at(this.time); if (!Z || this.most < 2) return; let n = live.length; for (const p of [...live].sort((a, b) => a.hp - b.hp)) { if (outside(p, Z.now) <= 0) continue; p.hp -= Z.dps * dt; if (p.hp > 0) continue; if (n < 2) { p.hp = 1; continue; } n--; this.out(p, '', '', false); } }
  hurt(p: Player, dmg: number, x: number, z: number) { if (p === this.siege?.beacon) { if (this.phase === 'play') this.siege.hurt(dmg * DIFFICULTY[this.difficulty].dmg); return; } if (p.down || p.gone || p.safe > 0 || this.phase !== 'play') return; dmg *= DIFFICULTY[this.difficulty].dmg; soak(p, dmg); this.events.push({ e: 'hurt', id: p.id, dmg, x, z }); if (p.hp <= 0) { p.hp = 0; p.down = BLEED; p.help = 0; this.events.push({ e: 'down', id: p.id }); } }
  private flow(p: Player) { let f = this.fields.get(p.id); if (f && p === this.siege?.beacon) return f.f; if (!f) this.fields.set(p.id, f = { f: this.nav.field(p.x, p.z), t: this.time }); else if (this.time - f.t > .4) { this.nav.field(p.x, p.z, f.f); f.t = this.time; } return f.f; }
  update(dt: number) {
    if (this.phase !== 'play') { for (const m of this.monsters) { m.t += dt; m.speed = 0; m.hitT += dt; if (m.state === 'attack' && m.t > MONSTERS[m.type].attack) { m.state = 'idle'; m.t = 0; } } return; }
    this.time += dt; const live = this.alive(), D = DIFFICULTY[this.difficulty];
    for (const p of this.players.values()) { p.safe -= dt; if (p.gone) continue; if (!p.down) { if (p.hp < 35 && !(this.zone && outside(p, this.zone.at(this.time).now) > 0)) p.hp = Math.min(35, p.hp + dt * 1.5); continue; } const h = live.find(q => q !== p && q.use && Math.hypot(q.x - p.x, q.z - p.z) < 1.9); if (h) { p.help += dt / REVIVE; if (p.help >= 1) { p.down = 0; p.hp = 40; p.help = 0; p.safe = 2; this.events.push({ e: 'up', id: p.id }); } } else { p.help = Math.max(0, p.help - dt); p.down = Math.max(.001, p.down - dt); if (p.down <= .001) p.gone = true; } }
    if (this.rules === 'duel') { this.burn(dt, live); const left = this.alive(); if (this.most > 1 && left.length < 2) { this.phase = 'won'; this.events.push({ e: 'over', won: true, winner: left[0]?.id ?? '' }); } return; }
    if (this.players.size && !live.length) { this.phase = 'lost'; this.events.push({ e: 'over', won: false }); return; }
    const S = this.siege, all = this.marks(live); for (const m of this.monsters) this.think(m, dt, all, S ? D.speed * S.pace(m) : D.speed);
    // 互相推開
    const A = this.monsters.filter(m => m.state !== 'dead'), low = A.filter(m => !m.act || m.act === 4); for (let i = 0; i < low.length; i++) for (let j = i + 1; j < low.length; j++) { const a = low[i], b = low[j], dx = b.x - a.x, dz = b.z - a.z, r = MONSTERS[a.type].radius + MONSTERS[b.type].radius + .12, q = dx * dx + dz * dz; if (q > r * r || q < 1e-9) continue; const l = Math.sqrt(q), k = (r - l) / l * .25; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; }
    for (const m of low) { S?.block(m, MONSTERS[m.type].radius * .8); if (m.speed > 0 || m.t < .1) this.solids.push(m, MONSTERS[m.type].radius * .9); }
    this.monsters = this.monsters.filter(m => !(m.state === 'dead' && m.t > 30));
    this.fly(dt, all); if (S) { if ((this.phase as string) === 'play') S.update(dt, live); return; }
    // 補充怪物：時間越久、人越多，場上越多
    if ((this.spawnT -= dt) <= 0 && this.players.size) { const live = this.alive(), hot = live.some(p => p.x > 152 && p.z > 112); this.spawnT = (4.5 - Math.min(2, this.time / 240)) * (hot ? .6 : 1); // 軍方檢查站：槍多，怪也多
      if (live.length) this.monsters = this.monsters.filter(m => m.state === 'dead' || m.id === this.bossId || MONSTERS[m.type].tier === '菁英' || live.some(p => Math.hypot(p.x - m.x, p.z - m.z) < 115)); // 落後太遠的收回，改在附近補上
      const cap = Math.min(30, D.count + Math.floor(this.time / 50) + (this.players.size - 1) * 5 + (this.hold > 0 ? 6 : 0) + (hot ? 6 : 0)); for (let k = 0, n = this.monsters.filter(m => m.state !== 'dead' && (m.id === this.bossId || MONSTERS[m.type].tier === '菁英' ? live.some(p => Math.hypot(p.x - m.x, p.z - m.z) < 115) : true)).length; k < 3 && n < cap - (k ? 8 : 0); k++, n++) { const p = this.free(26), m = this.add(this.time > 120 && this.R() < (hot ? .1 : .05) ? this.elite() : this.roll(), p.x, p.z); if (this.R() < .6) { m.state = 'chase'; m.t = 0; } if (m.type === 'axeman') { const q = this.free(26); this.add('axeman', q.x, q.z); n++; } } }
    // 逃生：存活者全部待在撤離區才會倒數
    const inZone = live.filter(p => Math.hypot(p.x - this.exit.x, p.z - this.exit.z) < EXIT_R); if (inZone.length === live.length) { this.hold += dt; if (this.hold >= D.exit) { this.phase = 'won'; this.events.push({ e: 'over', won: true }); } } else this.hold = Math.max(0, this.hold - dt * 2);
  }
  /** 成員端：套用房主快照 */
  apply(s: Snapshot, me: string) {
    this.time = s.time; this.hold = s.hold; this.phase = s.phase; const old = new Map(this.monsters.map(m => [m.id, m]));
    this.monsters = s.m.map(([id, type, x, z, yaw, hp, max, state, t, style, speed, seed, hitT, hitDir, dash, look, gone, y, act]) => { const m = old.get(id) ?? { id, type, seed, cd: 0, done: false, mind: 0, target: '' } as Monster; return Object.assign(m, { x, z, yaw, hp, max, state, t, style, speed, hitT, hitDir, dash, look, gone, y, act }); });
    for (const p of s.p) { const q = this.players.get(p.id); if (!q) this.players.set(p.id, { ...p }); else if (p.id === me) Object.assign(q, { hp: p.hp, down: p.down, help: p.help, kills: p.kills, gone: p.gone, med: p.med, vest: p.vest, armor: p.armor, chose: p.chose, name: p.name, look: p.look }); else Object.assign(q, p); } for (const id of this.players.keys()) if (!s.p.some(p => p.id === id)) this.players.delete(id); if (s.u) this.pickups = s.u; this.acids = s.a; if (s.d) this.siege?.apply(s.d);
  }
  /** 兩次快照之間只推進動作時間 */
  coast(dt: number) { this.time += dt; if (this.siege && this.siege.rest > 0) this.siege.rest = Math.max(.01, this.siege.rest - dt); for (const m of this.monsters) { m.t += dt; m.hitT += dt; } for (const a of this.acids) if (a.pool <= 0) { a.vy -= 9.8 * dt; a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt; } }
  snapshot(items = true): Snapshot { const r = (v: number) => Math.round(v * 100) / 100; return { time: r(this.time), hold: r(this.hold), phase: this.phase, m: this.monsters.map(m => [m.id, m.type, r(m.x), r(m.z), r(m.yaw), Math.round(m.hp), Math.round(m.max), m.state, r(m.t), m.style, r(m.speed), r(m.seed), r(m.hitT), r(m.hitDir), r(m.dash), r(m.look), m.gone, r(m.y), m.act]), p: [...this.players.values()], u: items ? this.pickups : undefined, a: this.acids, d: this.siege?.state }; }
  private think(m: Monster, dt: number, live: Player[], mul: number) {
    const S = MONSTERS[m.type]; m.t += dt; m.hitT += dt; if (m.act === 3) this.glide(m, dt, live); if (m.state === 'dead') return; m.cd -= dt; m.mind -= dt; if (m.act === 3) return; if (m.act === 4) { m.speed = 0; if ((m.jump!.t -= dt) <= 0) { m.act = 0; m.cd = Math.max(m.cd, .8); } return; } if (!m.act) m.y = Math.max(0, m.y - 6 * dt); if (m.stun > 0) { m.stun -= dt; m.speed = 0; return; } const B = able(S, m.gone), flat = low(m.type, m.gone); /* 涉水時和玩家一樣減速，河不是安全區 */ mul *= drag(depth(m.x, m.z, m.y));
    let tgt = live.find(p => p.id === m.target) ?? null; if (!tgt || m.mind <= 0) { m.mind = .5 + m.seed * .4; let bd = 1e9; const old = tgt; if (this.siege) tgt = this.siege.target(m, live.filter(p => p !== this.siege!.beacon)); else for (const p of live) { const d = Math.hypot(p.x - m.x, p.z - m.z) - (p === old ? 3 : 0); if (d < bd) { bd = d; tgt = p; } } m.target = tgt?.id ?? '';
      if (m.state === 'idle' && tgt) { const dx = tgt.x - m.x, dz = tgt.z - m.z, d = Math.hypot(dx, dz), front = (dx * Math.sin(m.yaw) + dz * Math.cos(m.yaw)) / (d || 1), see = (tgt.crouch ? 14 : 26) * (front > .1 ? 1 : .4); if (d < see && this.solids.sees(m.x, m.z, tgt.x, tgt.z)) { m.state = 'chase'; m.t = 0; if (m.type !== 'axeman') this.events.push(S.tier === 'Boss' ? { e: 'boss', type: m.type, x: m.x, z: m.z } : { e: 'growl', type: m.type, x: m.x, z: m.z }); } } }
    if (!tgt) { m.speed = 0; m.state = 'idle'; return; }
    const dx = tgt.x - m.x, dz = tgt.z - m.z, d = Math.hypot(dx, dz) || .001, turn = (a: number, k: number) => { let q = a - m.yaw; q = Math.atan2(Math.sin(q), Math.cos(q)); m.yaw += q * Math.min(1, k * dt); };
    if (m.state === 'idle') { m.speed = 0; if (S.tier !== 'Boss' && Math.sin(this.time * .3 + m.seed * 40) > .55) { m.speed = Math.min(.45, B.speed * .35); turn(m.yaw + Math.sin(this.time * .7 + m.seed * 90) * .8, 2); const nx = m.x + Math.sin(m.yaw) * m.speed * dt, nz = m.z + Math.cos(m.yaw) * m.speed * dt, c = this.nav.cell(nx + Math.sin(m.yaw) * .6, nz + Math.cos(m.yaw) * .6); if (c >= 0 && this.nav.open[c]) { m.x = nx; m.z = nz; } else m.yaw += 1.8 * dt * (m.seed > .5 ? 1 : -1); } return; }
    if (m.type === 'leaper' && this.stalk(m, dt, tgt, d, turn, B.speed * mul)) return; const bomb = armed(m.type, m.gone);
    if (m.state === 'attack' && bomb) { m.speed = 0; turn(Math.atan2(dx, dz), 5); if (m.t >= S.attack) this.blast(m, ''); return; }
    if (m.state === 'attack') {
      const u = m.t / S.attack, axe = axed(m.type, m.gone), chop = axe && m.style === 2; if (u < (chop ? .30 : .42)) turn(Math.atan2(dx, dz), 7); m.speed = 0; if (m.dash < 0 && u < .5 && d > 1.4) { const v = S.rush?.speed ?? 6; m.x += Math.sin(m.yaw) * v * dt; m.z += Math.cos(m.yaw) * v * dt; m.speed = v; }
      if (!m.done && u >= .45) { m.done = true; if (m.type === 'spitter' && d > B.reach + .8) this.spit(m, tgt, d); else if (m.style === 5) for (const [a, k] of SPEW.fan) this.spit(m, tgt, d, a, k); else { this.events.push({ e: S.tier === '一般' || m.type === 'axeman' && !chop ? 'swing' : 'slam', type: m.type, id: m.id, x: m.x, z: m.z }); for (const p of live) { const px = p.x - m.x, pz = p.z - m.z, l = Math.hypot(px, pz) || .001; if (l < B.reach + .45 && (px * Math.sin(m.yaw) + pz * Math.cos(m.yaw)) / l > (chop ? .86 : axe ? -.1 : S.tier === '一般' ? .55 : .2) && p.y < 1.9) this.hurt(p, B.damage * (axe && !chop ? AXE.sweep : 1), m.x, m.z); } } }
      if (u >= 1) { m.state = 'chase'; m.t = 0; m.cd = S.cooldown * (.8 + this.R() * .5); if (S.combo && m.style !== 2 && this.R() < S.combo) m.cd = .12; if (m.dash < 0) m.dash = (S.rush?.wait ?? 7) + this.R() * 4; } return;
    }
    // 追擊
    const sees = m.cd <= 0 && d < 18 && this.solids.sees(m.x, m.z, tgt.x, tgt.z, flat ? .5 : 1.2), go = (dash = false) => { m.state = 'attack'; m.t = 0; m.done = false; const heavy = S.tier !== '一般', u = this.R(); m.style = heavy && u < .4 ? 2 : u < (heavy ? .7 : .5) ? 0 : 1; m.speed = 0; if (dash) { m.dash = -1; m.style = 2; } m.style = swing(m.style, m.gone); if (m.type === 'axeman') { m.dash = 5 + this.R() * 3; if (axed(m.type, m.gone)) m.style = !flat && !(m.gone & ARMS) && u < .45 ? 2 : 0; } };
    // 伐木巨漢：平時緩步，看得到人又夠近時突然加速
    if (m.type === 'axeman') { if (m.dash < 0) { m.dash = Math.min(0, m.dash + dt); if (!m.dash) m.dash = 5 + this.R() * 3; } else if ((m.dash = Math.max(0, m.dash - dt)) <= 0 && sees && !flat && d > AXE.min && d < AXE.max) { m.dash = -AXE.time; this.events.push({ e: 'growl', type: m.type, x: m.x, z: m.z }); } }
    if (S.rush) { if (m.dash > 0) m.dash -= dt; if (sees && m.dash <= 0 && m.dash > -1 && d > S.rush.min && d < S.rush.max && tgt.y < 1.9) { this.events.push({ e: 'growl', type: m.type, x: m.x, z: m.z }); return go(true); } }
    if (m.type === 'tyrant') { if (m.dash > 0) m.dash -= dt; m.spew = (m.spew ?? 3) - dt; if (sees && m.spew <= 0 && d > SPEW.min && d < SPEW.max) { go(); m.style = 5; m.spew = SPEW.wait + this.R() * 3; return; } if (sees && m.dash <= 0 && m.dash > -1 && d > 4 && d < 13) { this.events.push({ e: 'growl', type: 'tyrant', x: m.x, z: m.z }); return go(true); } }
    if (bomb) { if (sees && d < BLAST.near && tgt.y < 1.9) { go(); m.style = 3; this.events.push({ e: 'fuse', x: m.x, z: m.z }); return; } } else if (sees && d < B.reach && tgt.y < 1.9) return go(); if (sees && m.type === 'spitter' && d > 4 && d < 15) return go();
    let [ux, uz] = d < 7 && this.solids.sees(m.x, m.z, tgt.x, tgt.z, .5) ? [dx / d, dz / d] : this.nav.dir(this.flow(tgt), m.x, m.z); if (!ux && !uz) { ux = dx / d; uz = dz / d; }
    const slow = m.hitT < .35 && S.tier !== 'Boss' ? .35 : 1, run = S.tier === 'Boss' && d > 14 ? 1.7 : m.type === 'axeman' && m.dash < 0 ? AXE.rush : 1, v = d < B.reach * .92 ? 0 : B.speed * mul * run * slow * (.88 + m.seed * .24); m.speed += (v - m.speed) * Math.min(1, dt * 5); turn(Math.atan2(ux, uz), 6); m.x += ux * m.speed * dt; m.z += uz * m.speed * dt; let q = Math.atan2(dx, dz) - m.yaw; q = Math.atan2(Math.sin(q), Math.cos(q)); m.look = Math.max(-.7, Math.min(.7, q));
  }
  // ── 跳躍者 ──
  /** 牆上突出、不能從下面爬過去的東西（雨棚、陽台、逃生梯），由畫面端提供 */
  juts: { x: number; z: number; r: number }[] = [];
  private jump(m: Monster): Jump { return m.jump ??= { vx: 0, vy: 0, vz: 0, top: 0, t: 0, wait: m.seed * 2.5, fall: false, wall: null }; }
  /** 從空中或牆上被打下來 */
  private topple(m: Monster) { const J = this.jump(m); if (m.act !== 3) { J.vx = Math.sin(m.yaw) * 1.6; J.vz = Math.cos(m.yaw) * 1.6; J.vy = 0; } else if (!J.fall) { J.vx *= .15; J.vz *= .15; J.vy = Math.min(J.vy, .5); } m.act = 3; m.done = true; J.fall = true; if (m.state === 'attack') { m.state = 'chase'; m.t = 0; } }
  /** 撲向目標的拋物線初速與飛行時間 */
  private arc(m: Monster, p: Player) { const dx = p.x - m.x, dz = p.z - m.z, t = Math.max(.45, Math.min(1.05, Math.hypot(dx, dz) / 12)); return { t, vx: dx / t, vz: dz / t, vy: (p.y - m.y) / t + 4.9 * t }; }
  private leap(m: Monster, p: Player) { const J = this.jump(m), V = this.arc(m, p); J.vx = V.vx; J.vz = V.vz; J.vy = V.vy; J.fall = false; m.yaw = Math.atan2(V.vx, V.vz); m.act = 3; m.done = false; }
  private glide(m: Monster, dt: number, live: Player[]) {
    const J = this.jump(m), S = MONSTERS.leaper; J.vy -= 9.8 * dt; m.x += J.vx * dt; m.z += J.vz * dt; m.y += J.vy * dt; m.speed = 0; if (this.solids.push(m, S.radius * .9, Math.max(0, m.y), 1)) { J.vx *= .3; J.vz *= .3; }
    if (!m.done) for (const p of live) if (Math.hypot(p.x - m.x, p.z - m.z) < 1 && m.y - p.y < 1.7 && p.y - m.y < 1) { m.done = true; J.vx *= .2; J.vz *= .2; this.events.push({ e: 'swing', x: m.x, z: m.z }); this.hurt(p, LEAP.damage * able(S, m.gone).damage / S.damage, m.x, m.z); }
    const f = this.solids.floor(m.x, m.z, m.y + .4); if (m.y > f || J.vy > 0) return; m.y = f; this.events.push({ e: 'land', x: m.x, z: m.z }); if (m.state === 'dead') { m.act = 0; return; } m.act = J.fall ? 4 : 0; J.t = LEAP.down; if (m.state === 'attack') { m.state = 'chase'; m.t = 0; } m.cd = Math.max(m.cd, 2.4 + this.R() * 1.6); if (!J.fall) m.stun = Math.max(m.stun, .3);
  }
  /** 找牆、爬牆、蓄力與起跳；回傳 true 表示這一幀已處理完 */
  private stalk(m: Monster, dt: number, tgt: Player, d: number, turn: (a: number, k: number) => void, v: number) {
    const J = this.jump(m), S = MONSTERS.leaper, wind = m.state === 'attack' && m.style === 4, r = S.radius + .04, to = Math.atan2(tgt.x - m.x, tgt.z - m.z), clear = () => { const V = this.arc(m, tgt); for (let i = 1; i < 10; i++) { const t = V.t * i / 10, q = { x: m.x + V.vx * t, z: m.z + V.vz * t }; if (this.solids.push(q, S.radius * .9, Math.max(0, m.y + V.vy * t - 4.9 * t * t), 1)) return false; } return true; };
    const ready = () => { m.state = 'attack'; m.t = 0; m.style = 4; m.speed = 0; this.events.push({ e: 'shriek', x: m.x, z: m.z }); return true; };
    if (wind) { m.speed = 0; if (!m.act) turn(to, 8); if (m.t >= LEAP.wind) this.leap(m, tgt); return true; }
    if (m.act === 1) { m.y += 2.9 * dt; m.speed = 2.9; if (m.y >= J.top) { m.act = 2; m.speed = 0; J.t = 5; } return true; }
    if (m.act === 2) { m.speed = 0; J.t -= dt; const out = Math.cos(to - m.yaw) > .15; if (m.cd <= 0 && out && d > 3.5 && d < LEAP.max + 1 && J.t < 4.5 && clear()) return ready(); if (J.t <= 0) { J.vx = Math.sin(m.yaw) * 2; J.vz = Math.cos(m.yaw) * 2; J.vy = 0; J.fall = false; m.done = true; m.act = 3; } return true; }
    if (m.state !== 'chase' || m.gone & LEGS || (m.gone & ARMS) === 3) return false; J.wait -= dt;
    if (J.wall) { const w = J.wall, dx = w.x - m.x, dz = w.z - m.z, l = Math.hypot(dx, dz); if ((w.t -= dt) <= 0 || m.gone & ARMS || d < 2.5) { J.wall = null; return false; } if (l < .3) { m.x = w.x; m.z = w.z; m.yaw = w.yaw; m.act = 1; m.y = .05; J.wall = null; J.wait = 7 + this.R() * 6; return true; } m.speed += (v - m.speed) * Math.min(1, dt * 6); turn(Math.atan2(dx, dz), 9); const k = Math.min(l, m.speed * dt) / l; m.x += dx * k; m.z += dz * k; return true; }
    if (J.wait <= 0 && !(m.gone & ARMS) && d > 5 && d < 22) { J.wait = 1.2; for (let i = 0; i < 8; i++) { const a = m.seed * 6.28 + i * Math.PI / 4, h = this.solids.ray({ x: m.x, y: base(m.x, m.z) + .6, z: m.z }, { x: Math.sin(a) * 7, y: 0, z: Math.cos(a) * 7 }); if (!h || h.box.kind !== 'building' || h.box.y1 < 5.5 || Math.abs(h.n[1]) > .5) continue; const x = m.x + Math.sin(a) * 7 * h.t + h.n[0] * r, z = m.z + Math.cos(a) * 7 * h.t + h.n[2] * r; if (Math.hypot(tgt.x - x, tgt.z - z) > LEAP.max + 1 || (tgt.x - x) * h.n[0] + (tgt.z - z) * h.n[2] < 1.5) continue; for (const o of [0, 1.6, -1.6, 3.2, -3.2]) { const w = { x: x + h.n[2] * o, z: z - h.n[0] * o }, B = h.box; if (Math.abs(w.x - B.x) > B.hx + 1 || Math.abs(w.z - B.z) > B.hz + 1 || o && Math.abs(h.n[0] ? w.z - B.z : w.x - B.x) > (h.n[0] ? B.hz : B.hx) - .8 || this.juts.some(j => Math.hypot(j.x - w.x, j.z - w.z) < j.r + .75) || this.solids.push({ ...w }, S.radius, .4, 4.5)) continue; J.top = 2.8 + this.R() * 1.5; J.wall = { ...w, yaw: Math.atan2(h.n[0], h.n[2]), t: 2.6 }; return true; } } }
    if (m.cd <= 0 && d > LEAP.min && d < LEAP.max && tgt.y < 2.5 && clear()) return ready(); return false;
  }
  /** 吐酸；暴君一次三團：turn 為偏轉角度，k 為落點距離的比例 */
  private spit(m: Monster, p: Player, d: number, turn = 0, k = 1) { const boss = m.type === 'tyrant', c = Math.cos(turn), s = Math.sin(turn), gx = (p.x - m.x) * k, gz = (p.z - m.z) * k, fx = m.x + gx * c + gz * s, fz = m.z + gz * c - gx * s; if (boss) d *= k; const y = base(m.x, m.z) + (boss ? 1.9 : low(m.type, m.gone) ? .45 : 1.45), v = 11 + this.R(), t = d / v, lead = .0; if (!turn) this.events.push({ e: 'spit', type: m.type, x: m.x, z: m.z }); const ex = (this.R() - .5) * .8, ez = (this.R() - .5) * .8; this.acids.push({ id: this.n++, x: m.x + Math.sin(m.yaw) * .4, y, z: m.z + Math.cos(m.yaw) * .4, vx: (fx + ex - m.x) / t + lead, vy: (base(fx, fz) + p.y + (turn ? 0 : .9) - y) / t + 4.9 * t, vz: (fz + ez - m.z) / t, pool: 0 }); }
  private fly(dt: number, live: Player[]) {
    for (const a of this.acids) { if (a.pool > 0) { a.pool -= dt; for (const p of live) if (p.y < .4 && Math.hypot(p.x - a.x, p.z - a.z) < 1.25) this.hurt(p, 9 * dt, a.x, a.z); if (a.pool <= 0) a.pool = -1; continue; }
      a.vy -= 9.8 * dt; const d = { x: a.vx * dt, y: a.vy * dt, z: a.vz * dt }, h = this.solids.ray(a, d), who = live.find(p => Math.hypot(p.x - a.x, p.z - a.z) < .5 && a.y - base(p.x, p.z) > p.y && a.y - base(p.x, p.z) < p.y + 1.8); if (h) { a.x += d.x * h.t; a.z += d.z * h.t; } else { a.x += d.x; a.y += d.y; a.z += d.z; }
      const g = surface(a.x, a.z); if (h || who || a.y <= g + .02) { a.y = g; a.pool = 5; this.events.push({ e: 'splash', x: a.x, z: a.z }); for (const p of live) if (Math.hypot(p.x - a.x, p.z - a.z) < 1.5 && p.y < 1.8) this.hurt(p, MONSTERS.spitter.damage, a.x, a.z); } }
    this.acids = this.acids.filter(a => a.pool >= 0);
  }
}

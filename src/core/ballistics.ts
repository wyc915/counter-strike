/** 點質量彈道：G7 阻力曲線 + 重力。座標為 y 向上，SI 單位。 */
export interface Vec { x: number; y: number; z: number }
const G = 9.81, RHO = 1.225, SOUND = 340.3, BC_SI = 703.07;
const G7: [number, number][] = [
  [0, .1198], [.5, .1194], [.7, .1194], [.8, .1242], [.875, .1368], [.925, .166], [.95, .2054], [.975, .2993],
  [1, .3803], [1.025, .4015], [1.05, .4043], [1.1, .4014], [1.2, .3884], [1.3, .3732], [1.4, .3579], [1.5, .344],
  [1.75, .319], [2, .298], [2.5, .2697], [3, .2424], [4, .2],
];
export function cdG7(mach: number) {
  for (let i = 1; i < G7.length; i++) {
    const [m1, c1] = G7[i];
    if (mach <= m1) { const [m0, c0] = G7[i - 1]; return c0 + (c1 - c0) * (mach - m0) / (m1 - m0); }
  }
  return G7[G7.length - 1][1];
}
/** 就地推進一步（中點法）。 */
export function step(p: Vec, v: Vec, bc: number, dt: number) {
  const acc = (u: Vec) => {
    const s = Math.hypot(u.x, u.y, u.z);
    const k = Math.PI / 8 * RHO * s * cdG7(s / SOUND) / (bc * BC_SI);
    return { x: -k * u.x, y: -k * u.y - G, z: -k * u.z };
  };
  const a = acc(v), h = dt / 2;
  const m = { x: v.x + a.x * h, y: v.y + a.y * h, z: v.z + a.z * h };
  const b = acc(m);
  p.x += m.x * dt; p.y += m.y * dt; p.z += m.z * dt;
  v.x += b.x * dt; v.y += b.y * dt; v.z += b.z * dt;
}
/** 以仰角 angle 射擊，回傳水平距離 range 處的狀態。 */
export function at(range: number, v0: number, bc: number, angle = 0) {
  const p = { x: 0, y: 0, z: 0 }, v = { x: v0 * Math.cos(angle), y: v0 * Math.sin(angle), z: 0 };
  let t = 0; const dt = 0.0005;
  while (p.x < range && t < 10) { step(p, v, bc, dt); t += dt; }
  return { y: p.y, t, speed: Math.hypot(v.x, v.y) };
}
/** 讓彈道在 zero 距離與瞄準線相交所需的仰角。 */
export function zeroAngle(zero: number, sightHeight: number, v0: number, bc: number) {
  let lo = 0, hi = 0.05;
  for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (at(zero, v0, bc, m).y < sightHeight) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

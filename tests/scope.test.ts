import { expect, it } from 'vitest';
import { ARSENAL_SPECS } from './specs';
import { mils, reticle, scopeFov } from '../src/scope';
const files = import.meta.glob('../src/**/*.ts', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
it('畫面高度的密位數與相機視角一致，8 倍與 10 倍都對得上', () => { for (const s of ARSENAL_SPECS.filter(w => w.scope)) expect(mils(s.scope!)).toBeCloseTo(2000 * Math.tan(scopeFov(s.scope!) * Math.PI / 360), 6); });
it('有倍率的槍都有鏡筒、黑色準心與密位點', () => { const L = ARSENAL_SPECS.filter(w => w.scope! > 3); expect(L.map(w => w.id).sort()).toEqual(['awm', 'm82a1']); for (const s of L) { const r = reticle(s.scope!); expect(r).toContain('fill-rule="evenodd"'); expect(r.match(/stroke="#000"/g)).toHaveLength(2); expect(r.match(/<circle cx=/g)).toHaveLength(20); expect(r).not.toContain('NaN'); } });
it('鏡面由射擊畫面自己畫，不必先開過展示間', () => { expect(files['../src/gallery.ts']).not.toMatch(/\$\('scope'\)/); expect(files['../src/shooter.ts']).toContain('showScope(zoom'); });
it('鏡面在血量、小地圖與武器欄的下層，不會把它們蓋掉', () => { const page = Object.values(import.meta.glob('../index.html', { eager: true, query: '?raw', import: 'default' }))[0] as string; expect(page.indexOf('id="scope"')).toBeGreaterThan(page.indexOf('id="gl"')); expect(page.indexOf('id="scope"')).toBeLessThan(page.indexOf('id="play"')); });
it('F2000 的 1.6 倍瞄具用圓環準心，不畫看不見的密位點', () => { expect(ARSENAL_SPECS.filter(w => w.scope! < 3).map(w => w.id)).toEqual(['f2000']); const r = reticle(1.6); expect(r).toContain('fill-rule="evenodd"'); expect(r).toContain('<circle r="12"'); expect(r).not.toContain('<circle cx='); expect(r).not.toContain('NaN'); });

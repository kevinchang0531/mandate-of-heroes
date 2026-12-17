// 排位積分與戰績紀錄：全部存在瀏覽器 localStorage（moh-record），不上傳任何資料。
// 規則數值集中在 RANKED；官階門檻在 RANKS。
import { HEROES } from './config.js';

const KEY = 'moh-record';
const KEEP = 100; // 最多保留幾場

export const RANKS = [
  { name: '白身', min: 0, color: '#b9b2a0' },
  { name: '伍長', min: 100, color: '#c8a070' },
  { name: '什長', min: 250, color: '#d8b070' },
  { name: '屯長', min: 450, color: '#9fc07a' },
  { name: '軍司馬', min: 700, color: '#6fc0a0' },
  { name: '校尉', min: 1000, color: '#6aa8e8' },
  { name: '中郎將', min: 1350, color: '#8a8cf0' },
  { name: '雜號將軍', min: 1750, color: '#b07af0' },
  { name: '四征將軍', min: 2200, color: '#e070c8' },
  { name: '大將軍', min: 2700, color: '#ff8a5a' },
  { name: '大司馬', min: 3300, color: '#ffd35a' },
];

export const RANKED = {
  win: { easy: 12, normal: 20, hard: 30 },   // 勝場基本分
  lose: { easy: 18, normal: 14, hard: 10 },  // 敗場基本扣分（難度越高扣越少）
  quit: 6,                                   // 逃跑額外扣分
  perfMax: 6, perfMin: -4,                   // 個人表現加減分：擊殺 +1、助攻 +0.5、陣亡 -0.5
  streakFrom: 3, streakBonus: 5,             // 連勝 3 場起每場再加
  protect: 3,                                // 晉升後幾場內一般敗場不會掉階（逃跑不保護）
};

export const rankOf = (pts) => { let r = 0; RANKS.forEach((k, i) => { if (pts >= k.min) r = i; }); return { ...RANKS[r], i: r, next: RANKS[r + 1] || null }; };

function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.v === 1) return d; } catch { /* 壞掉就重來 */ }
  return { v: 1, pts: 0, peak: 0, streak: 0, protect: 0, games: [], pending: null };
}
function save(d) { localStorage.setItem(KEY, JSON.stringify(d)); }

export class Record {
  constructor() { this.d = load(); }
  get pts() { this.d = load(); return this.d.pts; }
  get games() { this.d = load(); return this.d.games; }

  // 開局時先記下「進行中」：如果中途關掉或重新整理，下次開啟會算逃跑
  begin(hero, diff) {
    this.d = load();
    this.d.pending = { t: Date.now(), hero, diff };
    save(this.d);
  }
  // 上次沒打完的對局 → 補記一場逃跑；回傳那筆紀錄（沒有就 null）
  settleAbandoned() {
    this.d = load();
    const p = this.d.pending;
    if (!p) return null;
    return this.finish({ hero: p.hero, diff: p.diff, t: p.t, quit: true, win: false });
  }
  // 結算一場：m = { hero, diff, win, quit, k, d, a, level, cs, heroDmg, gold, dur, score, items }
  finish(m) {
    this.d = load();
    const R = RANKED, before = this.d.pts, rankBefore = rankOf(before);
    const parts = [];
    let delta;
    const perf = Math.max(R.perfMin, Math.min(R.perfMax, Math.round((m.k || 0) + (m.a || 0) * 0.5 - (m.d || 0) * 0.5)));
    if (m.win) {
      delta = R.win[m.diff]; parts.push(['勝利', R.win[m.diff]]);
      if (perf) { delta += perf; parts.push(['個人表現', perf]); }
      const streak = this.d.streak + 1;
      if (streak >= R.streakFrom) { delta += R.streakBonus; parts.push([`${streak} 連勝`, R.streakBonus]); }
      this.d.streak = streak;
    } else {
      delta = -R.lose[m.diff]; parts.push([m.quit ? '逃跑（算敗場）' : '敗北', -R.lose[m.diff]]);
      if (m.quit) { delta -= R.quit; parts.push(['逃跑懲罰', -R.quit]); }
      else if (perf > 0) { const keep = Math.min(perf, R.lose[m.diff] - 2); delta += keep; parts.push(['個人表現減免', keep]); }
      this.d.streak = 0;
    }
    let after = Math.max(0, before + delta);
    // 晉升保護：剛升階的前幾場，一般敗場最多掉到本階門檻
    let saved = false;
    if (!m.win && !m.quit && (this.d.protect || 0) > 0 && after < rankBefore.min) { after = rankBefore.min; saved = true; parts.push(['晉升保護', after - (before + delta)]); }
    if (!m.win) this.d.protect = Math.max(0, (this.d.protect || 0) - 1);
    delta = after - before;
    this.d.pts = after; this.d.peak = Math.max(this.d.peak, after);
    const entry = { t: m.t || Date.now(), hero: m.hero, diff: m.diff, win: !!m.win, quit: !!m.quit, k: m.k || 0, d: m.d || 0, a: m.a || 0,
      level: m.level || 1, cs: m.cs || 0, heroDmg: Math.round(m.heroDmg || 0), gold: Math.round(m.gold || 0), dur: Math.round(m.dur || 0),
      score: m.score || null, items: m.items || [], delta, pts: after };
    this.d.games.unshift(entry);
    this.d.games.length = Math.min(this.d.games.length, KEEP);
    this.d.pending = null;
    save(this.d);
    const rankAfter = rankOf(after);
    if (rankAfter.i > rankBefore.i) { this.d.protect = R.protect; save(this.d); }
    return { saved, protect: this.d.protect, entry, before, after, delta, parts, rankBefore, rankAfter, up: rankAfter.i > rankBefore.i, down: rankAfter.i < rankBefore.i, streak: this.d.streak };
  }
  // 額外積分（每日任務獎勵），併入最近一場的紀錄
  bonus(n) {
    this.d = load();
    const r0 = rankOf(this.d.pts).i;
    this.d.pts += n; this.d.peak = Math.max(this.d.peak, this.d.pts);
    if (rankOf(this.d.pts).i > r0) this.d.protect = RANKED.protect;
    const g = this.d.games[0];
    if (g) { g.bonus = (g.bonus || 0) + n; g.pts = this.d.pts; }
    save(this.d);
    return this.d.pts;
  }
  clear() { localStorage.removeItem(KEY); this.d = load(); }

  // 統計：總場數、勝率、最高分、最常用武將
  stats() {
    this.d = load();
    const g = this.d.games, n = g.length, w = g.filter((x) => x.win).length;
    const by = {};
    for (const x of g) {
      const s = by[x.hero] || (by[x.hero] = { hero: x.hero, n: 0, w: 0, k: 0, d: 0, a: 0 });
      s.n++; if (x.win) s.w++; s.k += x.k; s.d += x.d; s.a += x.a;
    }
    const heroes = Object.values(by).sort((a, b) => b.n - a.n || b.w - a.w);
    const name = (id) => (HEROES.find((h) => h.id === id) || { name: id }).name;
    return { n, w, rate: n ? w / n : 0, peak: this.d.peak, streak: this.d.streak, heroes: heroes.map((s) => ({ ...s, name: name(s.hero) })), quits: g.filter((x) => x.quit).length };
  }
}

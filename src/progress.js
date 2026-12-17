// 成就與每日任務：存在瀏覽器 localStorage（moh-progress），不上傳。
// 每日任務每天（本機時間午夜）換一批，同一天三題固定；完成給排位積分。成就解鎖後可裝備為稱號。
import { HEROES, ITEMS } from './config.js';

const KEY = 'moh-progress';
const TIER3 = new Set(ITEMS.filter((i) => i.tier === 3).map((i) => i.id));
const ROLE_NAME = { tank: '坦克', fighter: '戰士', assassin: '刺客', marksman: '射手', mage: '法師', support: '輔助' };

export const DAILY = {
  count: 3,        // 每天幾題
  allBonus: 10,    // 三題全部完成再加的積分
  rerolls: 1,      // 每天可換題次數
};

// 每日任務題庫：need 為目標數量；add(m) 回傳這場貢獻多少進度（m 為一場的數據，逃跑不計）
const QUESTS = [
  { id: 'play', name: (q) => `出戰 ${q.need} 場`, need: 2, reward: 5, add: () => 1 },
  { id: 'win', name: (q) => `贏得 ${q.need} 場勝利`, need: 1, reward: 8, add: (m) => (m.win ? 1 : 0) },
  { id: 'kills', name: (q) => `累計擊殺 ${q.need} 位武將`, need: 8, reward: 6, add: (m) => m.k },
  { id: 'assists', name: (q) => `累計助攻 ${q.need} 次`, need: 10, reward: 6, add: (m) => m.a },
  { id: 'cs', name: (q) => `累計補刀 ${q.need} 個（含野怪）`, need: 120, reward: 5, add: (m) => m.cs },
  { id: 'towers', name: (q) => `參與推倒 ${q.need} 座箭樓`, need: 3, reward: 6, add: (m) => m.tally.towers },
  { id: 'jungle', name: (q) => `擊殺赤焰虎或青鸞 ${q.need} 次`, need: 2, reward: 6, add: (m) => m.tally.tiger + m.tally.crane },
  { id: 'combine', name: (q) => `合成 ${q.need} 件裝備`, need: 3, reward: 5, add: (m) => m.tally.combines },
  { id: 'dmg', name: (q) => `對武將造成 ${q.need.toLocaleString()} 點傷害`, need: 12000, reward: 6, add: (m) => Math.round(m.heroDmg) },
  { id: 'ult', name: (q) => `施放大招 ${q.need} 次`, need: 8, reward: 5, add: (m) => m.tally.ults },
  { id: 'tp', name: (q) => `使用傳送 ${q.need} 次`, need: 2, reward: 4, add: (m) => m.tally.tps },
  { id: 'hard', name: () => '在困難難度出戰 1 場', need: 1, reward: 6, add: (m) => (m.diff === 'hard' ? 1 : 0) },
  { id: 'role', name: (q) => `用${ROLE_NAME[q.role]}贏得 1 場`, need: 1, reward: 8, add: (m, q) => (m.win && m.role === q.role ? 1 : 0), role: true },
];
const Q_BY_ID = Object.fromEntries(QUESTS.map((q) => [q.id, q]));

// 成就：cur(T) 取累計或單場最佳紀錄，>= need 即解鎖
export const ACHIEVEMENTS = [
  { id: 'first_win', icon: '🎌', name: '初出茅廬', desc: '贏得第一場勝利', need: 1, cur: (T) => T.wins },
  { id: 'wins10', icon: '🏅', name: '小有戰功', desc: '累計贏得 10 場', need: 10, cur: (T) => T.wins },
  { id: 'wins50', icon: '🏆', name: '威震一方', desc: '累計贏得 50 場', need: 50, cur: (T) => T.wins },
  { id: 'games30', icon: '⚔️', name: '身經百戰', desc: '打完 30 場對局', need: 30, cur: (T) => T.games },
  { id: 'hard1', icon: '🔥', name: '逆天改命', desc: '在困難難度獲勝', need: 1, cur: (T) => T.hardWins },
  { id: 'hard10', icon: '👑', name: '天下無雙', desc: '在困難難度贏得 10 場', need: 10, cur: (T) => T.hardWins },
  { id: 'kills100', icon: '🗡️', name: '斬將百人', desc: '累計擊殺 100 位武將', need: 100, cur: (T) => T.kills },
  { id: 'assists150', icon: '🪭', name: '運籌帷幄', desc: '累計助攻 150 次', need: 150, cur: (T) => T.assists },
  { id: 'cs1000', icon: '🌾', name: '糧草充足', desc: '累計補刀 1,000 個', need: 1000, cur: (T) => T.cs },
  { id: 'towers30', icon: '🏯', name: '拔城拆寨', desc: '累計參與推倒 30 座箭樓', need: 30, cur: (T) => T.towers },
  { id: 'kui3', icon: '⚡', name: '雷澤獵手', desc: '所屬隊伍擊殺夔牛 3 次', need: 3, cur: (T) => T.kui },
  { id: 'jungle20', icon: '🐯', name: '山林之王', desc: '取得虎威或鸞息 20 次', need: 20, cur: (T) => T.jungle },
  { id: 'heroes10', icon: '🎭', name: '群英薈萃', desc: '用 10 位不同武將獲勝', need: 10, cur: (T) => T.heroesWon.length },
  { id: 'roles6', icon: '☯️', name: '六藝皆通', desc: '六種職業都至少贏過一場', need: 6, cur: (T) => T.rolesWon.length },
  { id: 'kills10', icon: '💀', name: '萬夫莫敵', desc: '單場擊殺 10 位以上武將', need: 10, cur: (T) => T.bestKills },
  { id: 'triple', icon: '⚡', name: '連斬三將', desc: '每次間隔 10 秒內，連續擊殺 3 位武將', need: 3, cur: (T) => T.bestMulti },
  { id: 'penta', icon: '🐉', name: '一騎當千', desc: '每次間隔 10 秒內，連續擊殺 5 位武將', need: 5, cur: (T) => T.bestMulti },
  { id: 'perfect', icon: '🛡️', name: '毫髮無傷', desc: '贏得一場且沒有陣亡', need: 1, cur: (T) => T.perfectWins },
  { id: 'fast', icon: '🏇', name: '速戰速決', desc: '在 12 分鐘內獲勝', need: 1, cur: (T) => T.fastWins },
  { id: 'dmg25k', icon: '💥', name: '力拔山兮', desc: '單場對武將造成 25,000 點傷害', need: 25000, cur: (T) => T.bestDmg },
  { id: 'both', icon: '🌀', name: '龍虎並濟', desc: '同時擁有虎威與鸞息', need: 1, cur: (T) => T.both },
  { id: 'tier3', icon: '⚜️', name: '神兵利器', desc: '單場同時擁有 3 件神兵', need: 3, cur: (T) => T.bestTier3 },
  { id: 'streak5', icon: '🎖️', name: '五戰五捷', desc: '連勝 5 場', need: 5, cur: (T) => T.maxStreak },
  { id: 'rank_xiaowei', icon: '🪖', name: '官拜校尉', desc: '積分達到「校尉」（1000 分）', need: 1000, cur: (T) => T.peakPts },
  { id: 'rank_dajiangjun', icon: '🐲', name: '拜將封侯', desc: '積分達到「大將軍」（2700 分）', need: 2700, cur: (T) => T.peakPts },
  { id: 'daily20', icon: '📜', name: '勤王有功', desc: '完成 20 個每日任務', need: 20, cur: (T) => T.dailyDone },
];
const ACH_BY_ID = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// 以日期為種子的亂數：同一天每次打開都是同一批任務
function seeded(str) { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; }; }

const emptyTotals = () => ({ games: 0, quits: 0, wins: 0, hardWins: 0, kills: 0, assists: 0, cs: 0, towers: 0, kui: 0, jungle: 0, heroesWon: [], rolesWon: [],
  bestKills: 0, bestMulti: 0, perfectWins: 0, fastWins: 0, bestDmg: 0, both: 0, bestTier3: 0, maxStreak: 0, peakPts: 0, dailyDone: 0 });

function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.v === 1) { d.totals = { ...emptyTotals(), ...d.totals }; return d; } } catch { /* 壞掉就重來 */ }
  return { v: 1, totals: emptyTotals(), ach: {}, title: null, daily: null };
}

export class Progress {
  constructor() { this.d = load(); this.ensureDaily(); }
  save() { localStorage.setItem(KEY, JSON.stringify(this.d)); }
  reload() { this.d = load(); this.ensureDaily(); }

  // 換日就重新抽題
  ensureDaily(now = new Date()) {
    const date = today(now);
    if (this.d.daily && this.d.daily.date === date) return false;
    const rnd = seeded('moh' + date);
    const pool = [...QUESTS];
    const quests = [];
    while (quests.length < DAILY.count) { const q = pool.splice(Math.floor(rnd() * pool.length), 1)[0]; quests.push(this.makeQuest(q, rnd)); }
    this.d.daily = { date, quests, rerolls: DAILY.rerolls, bonus: false };
    this.save();
    return true;
  }
  makeQuest(q, rnd = Math.random) {
    const roles = Object.keys(ROLE_NAME);
    return { id: q.id, need: q.need, prog: 0, done: false, role: q.role ? roles[Math.floor(rnd() * roles.length)] : undefined };
  }
  questName(q) { return Q_BY_ID[q.id].name(q); }
  questReward(q) { return Q_BY_ID[q.id].reward; }
  daily() { this.reload(); return this.d.daily; }
  // 換掉一題還沒完成的任務（每天限次）
  reroll(i) {
    this.reload();
    const D = this.d.daily, q = D.quests[i];
    if (!q || q.done || D.rerolls <= 0) return false;
    const pool = QUESTS.filter((x) => !D.quests.some((y) => y.id === x.id));
    D.quests[i] = this.makeQuest(pool[Math.floor(Math.random() * pool.length)]);
    D.rerolls--;
    this.save();
    return true;
  }

  // 一場結束：m = 對局數據（含 tally、role、items），ctx = { streak, peak }。回傳這場完成的任務、新成就與獎勵積分
  onMatch(m, ctx) {
    this.reload();
    const T = this.d.totals, out = { quests: [], allBonus: 0, bonusPts: 0, ach: [] };
    T.peakPts = Math.max(T.peakPts, ctx.peak || 0);
    if (m.quit) { T.quits++; this.save(); out.ach = this.checkAch(); this.save(); return out; }
    const t = m.tally;
    T.games++; T.kills += m.k; T.assists += m.a; T.cs += m.cs; T.towers += t.towers; T.kui += t.kui; T.jungle += t.tiger + t.crane;
    T.bestKills = Math.max(T.bestKills, m.k); T.bestMulti = Math.max(T.bestMulti, t.maxMulti); T.bestDmg = Math.max(T.bestDmg, Math.round(m.heroDmg));
    if (t.both) T.both++;
    T.bestTier3 = Math.max(T.bestTier3, m.items.filter((id) => TIER3.has(id)).length);
    T.maxStreak = Math.max(T.maxStreak, ctx.streak || 0);
    if (m.win) {
      T.wins++;
      if (m.diff === 'hard') T.hardWins++;
      if (!T.heroesWon.includes(m.hero)) T.heroesWon.push(m.hero);
      if (!T.rolesWon.includes(m.role)) T.rolesWon.push(m.role);
      if (m.d === 0) T.perfectWins++;
      if (m.dur < 12 * 60) T.fastWins++;
    }
    // 每日任務
    const D = this.d.daily;
    for (const q of D.quests) {
      if (q.done) continue;
      q.prog = Math.min(q.need, q.prog + Q_BY_ID[q.id].add(m, q));
      if (q.prog >= q.need) { q.done = true; T.dailyDone++; const r = this.questReward(q); out.quests.push({ name: this.questName(q), reward: r }); out.bonusPts += r; }
    }
    if (!D.bonus && D.quests.every((q) => q.done)) { D.bonus = true; out.allBonus = DAILY.allBonus; out.bonusPts += DAILY.allBonus; }
    out.ach = this.checkAch();
    this.save();
    return out;
  }
  // 積分改變後（含任務獎勵）再檢查一次官階成就
  notePeak(pts) { this.reload(); this.d.totals.peakPts = Math.max(this.d.totals.peakPts, pts); const a = this.checkAch(); this.save(); return a; }
  checkAch() {
    const T = this.d.totals, got = [];
    for (const a of ACHIEVEMENTS) if (!this.d.ach[a.id] && a.cur(T) >= a.need) { this.d.ach[a.id] = Date.now(); got.push(a); }
    return got;
  }
  achList() {
    this.reload();
    return ACHIEVEMENTS.map((a) => ({ ...a, value: Math.min(a.need, a.cur(this.d.totals)), unlocked: this.d.ach[a.id] || 0 }));
  }
  get title() { this.reload(); const id = this.d.title; return id && this.d.ach[id] ? ACH_BY_ID[id] : null; }
  setTitle(id) { this.reload(); if (id === null || this.d.ach[id]) { this.d.title = id; this.save(); return true; } return false; }
  clear() { localStorage.removeItem(KEY); this.d = load(); this.ensureDaily(); }
  heroName(id) { return (HEROES.find((h) => h.id === id) || { name: id }).name; }
}

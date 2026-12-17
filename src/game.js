// 遊戲模擬：單位、戰鬥、技能、兵線、AI。完全不碰畫面，畫面由 render.js 讀取這裡的狀態。
import { GAME, HEROES, ROLES, UNITS, MAP, ITEMS, XP_TABLE, REWARD, DIFFICULTY, INVENTORY_SIZE, NEUTRALS, CAMPS, JUNGLE, campList } from './config.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const d2 = (a, b) => { const dx = a.x - b.x, dz = a.z - b.z; return dx * dx + dz * dz; };
const dist = (a, b) => Math.sqrt(d2(a, b));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const HERO_BY_ID = Object.fromEntries(HEROES.map((h) => [h.id, h]));
const ITEM_BY_ID = Object.fromEntries(ITEMS.map((i) => [i.id, i]));
const ROLE_LANE = { tank: 'top', fighter: 'top', assassin: 'mid', mage: 'mid', marksman: 'bot', support: 'bot' };
// 電腦出裝目標（最終裝備，依序完成；材料會一件件先買）
const BUILDS = {
  tank: ['boots', 'tiger', 'zhenguo', 'bag', 'jade', 'fan'],
  fighter: ['boots', 'halb', 'tiger', 'pojun', 'armor', 'zhenguo'],
  assassin: ['boots', 'qinggang', 'pojun', 'bag', 'armor', 'zhenguo'],
  marksman: ['windboots', 'halb', 'crossbow', 'qinggang', 'tiger', 'pojun'],
  mage: ['boots', 'seal', 'fan', 'pill', 'tiger', 'zhenguo'],
  support: ['boots', 'pill', 'seal', 'tiger', 'jade', 'fan', 'zhenguo'],
};
const STRUCT = { tower: 1, core: 1 };
export const NEUTRAL = 2; // 野怪的陣營編號

let NEXT_ID = 1;

export class Game {
  constructor({ playerHero, difficulty = 'normal' }) {
    this.time = 0;
    this.diff = DIFFICULTY[difficulty];
    this.diffKey = difficulty;
    this.units = [];
    this.projectiles = [];
    this.zones = [];
    this.pending = [];     // 延遲觸發的技能效果
    this.events = [];      // 給畫面／音效／介面讀取的事件
    this.waveTimer = GAME.waveFirst;
    this.winner = null;
    this.score = [0, 0];
    this.lanes = {};
    for (const [k, pts] of Object.entries(MAP.lanes)) this.lanes[k] = pts.map(([x, z]) => ({ x, z }));
    this.buildStructures();
    this.buildHeroes(playerHero);
    this.camps = campList().map((c) => ({ ...c, def: CAMPS[c.kind], timer: CAMPS[c.kind].first, units: [], alive: false }));
    this.assignJunglers();
  }

  // 每隊挑一位電腦戰士或刺客去打野（玩家自己不算）
  assignJunglers() {
    for (let team = 0; team < 2; team++) {
      const bots = this.units.filter((u) => u.type === 'hero' && u.team === team && !u.isPlayer);
      const j = bots.find((h) => h.role === 'assassin') || bots.find((h) => h.role === 'fighter');
      if (j) { j.lane = 'jungle'; j.jungler = true; }
    }
  }

  // ── 建立 ──────────────────────────────────────────
  addUnit(u) { u.id = NEXT_ID++; u.alive = true; u.buffs = []; u.st = { stun: 0, root: 0 }; u.atkCd = 0; u.face = 0; u.anim = 0; this.units.push(u); return u; }

  buildStructures() {
    for (let team = 0; team < 2; team++) {
      for (const t of MAP.towers) {
        const s = team === 0 ? 1 : -1;
        const lane = team === 0 ? t.lane : ({ top: 'bot', bot: 'top', mid: 'mid' })[t.lane];
        const def = t.tier === 1 ? UNITS.tower : UNITS.tower2;
        this.addUnit({ type: 'tower', team, lane, tier: t.tier, x: t.x * s, z: t.z * s, r: def.r, hp: def.hp, maxHp: def.hp,
          atk: def.atk, as: def.as, range: def.range, armor: def.armor, spd: 0, heroRamp: def.heroRamp, ramp: 0, name: def.name });
      }
      const c = MAP.cores[team];
      this.addUnit({ type: 'core', team, x: c.x, z: c.z, r: UNITS.core.r, hp: UNITS.core.hp, maxHp: UNITS.core.hp, atk: UNITS.core.atk,
        as: UNITS.core.as, range: UNITS.core.range, armor: UNITS.core.armor, spd: 0, heroRamp: UNITS.core.heroRamp, ramp: 0, name: UNITS.core.name });
    }
  }

  pickTeam(exclude, forceFirst) {
    const roles = shuffle(['tank', 'fighter', 'marksman', 'mage', 'support']);
    if (Math.random() < 0.5) roles[roles.indexOf('fighter')] = 'assassin';
    const out = [];
    if (forceFirst) {
      out.push(forceFirst);
      const i = roles.indexOf(forceFirst.role);
      roles.splice(i >= 0 ? i : roles.indexOf('fighter') >= 0 ? roles.indexOf('fighter') : 0, 1);
    }
    for (const role of roles) {
      if (out.length >= 5) break;
      const pool = HEROES.filter((h) => h.role === role && !exclude.has(h.id));
      const h = pick(pool.length ? pool : HEROES.filter((x) => !exclude.has(x.id)));
      exclude.add(h.id); out.push(h);
    }
    return out;
  }

  buildHeroes(playerHeroId) {
    const used = new Set([playerHeroId]);
    const team0 = this.pickTeam(used, HERO_BY_ID[playerHeroId]);
    const team1 = this.pickTeam(used, null);
    [team0, team1].forEach((defs, team) => defs.forEach((def, i) => {
      const h = this.spawnHero(def, team, team === 0 && i === 0);
      if (h.isPlayer) this.player = h;
    }));
  }

  spawnHero(def, team, isPlayer) {
    const role = ROLES[def.role];
    const f = MAP.fountains[team];
    const h = this.addUnit({ type: 'hero', team, def, role: def.role, name: def.name, isPlayer, x: f.x + rnd(-3, 3), z: f.z + rnd(-3, 3), r: 0.9,
      level: 1, xp: 0, gold: GAME.startGold, items: [], cds: [0, 0, 0, 0], respawn: 0, kills: 0, deaths: 0, assists: 0,
      lane: ROLE_LANE[def.role], laneIdx: 0, tally: { towers: 0, tiger: 0, crane: 0, kui: 0, both: false, combines: 0, multi: 0, maxMulti: 0, lastKill: -99, ults: 0, tps: 0 }, ai: { state: 'lane', think: rnd(0, 0.5), target: null }, dmgBy: {}, hp: 1, mp: 1 });
    this.recalc(h, true);
    return h;
  }

  // 重算英雄屬性（升級、買裝備時）
  recalc(h, full) {
    const role = ROLES[h.def.role], L = h.level - 1;
    const it = { hp: 0, mp: 0, atk: 0, as: 0, armor: 0, spd: 0, sp: 0, regen: 0, mpRegen: 0, cdr: 0, ls: 0 };
    for (const id of h.items) for (const [k, v] of Object.entries(ITEM_BY_ID[id].stats)) it[k] += v;
    const oldMax = h.maxHp || 1, oldMp = h.maxMp || 1;
    h.maxHp = role.hp + role.hpLv * L + it.hp;
    h.maxMp = role.mp + role.mpLv * L + it.mp;
    h.baseAtk = role.atk + role.atkLv * L + it.atk;
    h.as = role.as; h.asBonus = it.as;
    h.range = role.range; h.spdBase = role.spd + it.spd;
    h.armor = role.armor + role.armorLv * L + it.armor;
    h.regen = role.regen + 0.18 * L + it.regen; h.mpRegen = 2 + 0.22 * L + it.mpRegen;
    h.sp = it.sp; h.cdr = Math.min(0.4, it.cdr); h.lsItem = it.ls;
    if (full) { h.hp = h.maxHp; h.mp = h.maxMp; }
    else { h.hp = clamp(h.hp + (h.maxHp - oldMax), 1, h.maxHp); h.mp = clamp(h.mp + (h.maxMp - oldMp), 0, h.maxMp); }
  }

  spawnWave() {
    const scale = 1 + GAME.creepScalePerMin * (this.time / 60);
    for (let team = 0; team < 2; team++) {
      for (const lane of Object.keys(this.lanes)) {
        const path = team === 0 ? this.lanes[lane] : [...this.lanes[lane]].reverse();
        const kinds = [...Array(GAME.waveMelee).fill('melee'), ...Array(GAME.waveArcher).fill('archer')];
        kinds.forEach((k, i) => {
          const d = UNITS[k];
          const p0 = path[0], p1 = path[1];
          const dx = p1.x - p0.x, dz = p1.z - p0.z, L = Math.hypot(dx, dz);
          const back = i * 1.6;
          this.addUnit({ type: k, team, lane, path, laneIdx: 1, x: p0.x - (dx / L) * back + rnd(-0.6, 0.6), z: p0.z - (dz / L) * back + rnd(-0.6, 0.6),
            r: d.r, hp: d.hp * scale, maxHp: d.hp * scale, atk: d.atk * scale, as: d.as, range: d.range, armor: d.armor, spdBase: d.spd, name: d.name });
        });
      }
    }
  }

  // ── 屬性計算 ──────────────────────────────────────
  buffSum(u, key) { let s = 0; for (const b of u.buffs) if (b[key]) s += b[key]; return s; }
  buffMax(u, key) { let s = 0; for (const b of u.buffs) if (b[key] > s) s = b[key]; return s; }
  speed(u) {
    if (u.st.stun > 0 || u.st.root > 0 || !u.spdBase) return 0;
    const m = 1 + this.buffSum(u, 'haste') - this.buffMax(u, 'slow');
    return u.spdBase * Math.max(0.25, m);
  }
  atkOf(u) { return (u.type === 'hero' ? u.baseAtk : u.atk) + this.buffSum(u, 'ab'); }
  atkInterval(u) { return u.as / (1 + (u.asBonus || 0) + this.buffSum(u, 'as')); }
  isInvis(u) { return u.buffs.some((b) => b.inv > 0); }
  targetable(u, by) {
    if (!u.alive || u.leaping) return false;
    if (by && u.team !== by.team && this.isInvis(u)) return false;
    if (u.type === 'tower' && this.towerInvuln(u)) return 'invuln';
    if (u.type === 'core' && this.coreInvuln(u)) return 'invuln';
    return true;
  }
  towerInvuln(t) { return t.tier === 2 && this.units.some((o) => o.alive && o.type === 'tower' && o.team === t.team && o.lane === t.lane && o.tier === 1); }
  coreInvuln(c) { return this.units.filter((o) => o.alive && o.type === 'tower' && o.team === c.team && o.tier === 2).length >= 3; }
  skillScale(h) {
    let m = (1 + GAME.skillScalePerLevel * (h.level - 1)) * (1 + (h.sp || 0) + this.buffSum(h, 'sp'));
    if (h.team !== this.player.team && !h.isPlayer) m *= this.diff.dmg;
    return m;
  }

  // ── 傷害與擊殺 ────────────────────────────────────
  damage(src, tgt, amount, kind = 'phys') {
    if (!tgt.alive || amount <= 0) return 0;
    if (tgt.recall && src && src.team !== tgt.team) this.cancelRecall(tgt);
    const inv = this.targetable(tgt);
    if (inv === 'invuln') return 0;
    if (STRUCT[tgt.type] && kind === 'skill') return 0;
    if (src && src.type === 'hero' && kind === 'phys' && src.team !== this.player.team && !src.isPlayer) amount *= this.diff.dmg;
    const armor = (tgt.armor || 0) * (kind === 'skill' ? GAME.skillArmorRatio : 1);
    let dmg = amount * 100 / (100 + Math.max(0, armor) * GAME.armorFactor);
    dmg *= 1 - Math.min(0.75, this.buffSum(tgt, 'dr'));
    for (const b of tgt.buffs) {
      if (b.shieldLeft > 0) { const a = Math.min(b.shieldLeft, dmg); b.shieldLeft -= a; dmg -= a; if (dmg <= 0) break; }
    }
    tgt.hp -= dmg;
    if (src && src.type === 'hero' && tgt.type === 'hero') src.heroDmg = (src.heroDmg || 0) + Math.min(dmg, tgt.hp + dmg);
    if (src && src.type === 'hero' && kind === 'phys') {
      const ls = (src.lsItem || 0) + this.buffSum(src, 'ls');
      if (ls > 0) src.hp = Math.min(src.maxHp, src.hp + dmg * ls);
    }
    if (tgt.team === NEUTRAL && src && src.type === 'hero') this.aggroCamp(tgt, src);
    if (src && src.type === 'hero' && kind === 'phys' && dmg > 0) { const hs = this.buffMax(src, 'hitSlow'); if (hs && !STRUCT[tgt.type]) this.addBuff(tgt, { t: 1.2, slow: hs }); }
    if (src && src.type === 'hero') {
      tgt.dmgBy && (tgt.dmgBy[src.id] = this.time);
      this.breakInvis(src);
      // 在敵方箭樓下攻擊英雄 → 箭樓改打你
      if (tgt.type === 'hero') for (const t of this.units) if (t.alive && STRUCT[t.type] && t.team === tgt.team && dist(t, src) <= t.range + 1) { t.forced = src; t.forcedT = 2.5; }
    }
    this.events.push({ type: 'dmg', x: tgt.x, z: tgt.z, v: Math.round(dmg), kind, tgt: tgt.id, toPlayer: tgt === this.player, byPlayer: src === this.player });
    if (tgt.hp <= 0) this.kill(tgt, src);
    return dmg;
  }

  heal(u, v) { if (u.alive) { u.hp = Math.min(u.maxHp, u.hp + v); this.events.push({ type: 'heal', x: u.x, z: u.z, v: Math.round(v) }); } }

  breakInvis(u) { for (const b of u.buffs) if (b.inv > 0) b.inv = 0; }

  heroesNear(p, team, r) { return this.units.filter((u) => u.type === 'hero' && u.alive && u.team === team && d2(u, p) <= r * r); }

  kill(u, src) {
    u.alive = false; u.hp = 0;
    this.events.push({ type: 'death', unit: u.id, utype: u.type, x: u.x, z: u.z, team: u.team });
    if (u.team === NEUTRAL) return this.killNeutral(u, src);
    const enemy = 1 - u.team;
    let killer = src && src.type === 'hero' ? src : null;
    if (u.type === 'melee' || u.type === 'archer') {
      if (killer) { killer.gold += u.type === 'melee' ? REWARD.meleeGold : REWARD.archerGold; killer.cs = (killer.cs || 0) + 1; }
      const near = this.heroesNear(u, enemy, GAME.xpRange);
      for (const h of near) this.giveXp(h, (u.type === 'melee' ? REWARD.meleeXp : REWARD.archerXp) * (near.length > 1 ? 0.7 : 1));
    } else if (u.type === 'hero') {
      u.deaths++;
      if (u.ai && this.camps) { const ep = this.camps.find((c) => c.epic); if (ep && d2(u, ep) < 20 * 20) u.ai.epicBan = this.time + 150; }
      u.respawn = GAME.respawnBase + GAME.respawnPerLevel * u.level;
      u.buffs = []; u.st.stun = 0; u.st.root = 0; u.dash = null;
      if (!killer) { // 被箭樓或兵卒打死 → 算給最後傷害他的敵方英雄
        let best = null, bt = this.time - 10;
        for (const [id, t] of Object.entries(u.dmgBy)) if (t > bt) { const h = this.units.find((x) => x.id === +id); if (h && h.team === enemy) { best = h; bt = t; } }
        killer = best;
      }
      if (killer || !src || src.team !== NEUTRAL) this.score[enemy]++;
      const bounty = REWARD.heroGold + REWARD.heroGoldPerLevel * u.level;
      if (killer) {
        killer.gold += bounty; killer.kills++;
        const T = killer.tally; T.multi = this.time - T.lastKill <= 10 ? T.multi + 1 : 1; T.lastKill = this.time; T.maxMulti = Math.max(T.maxMulti, T.multi);
      }
      for (const [id, t] of Object.entries(u.dmgBy)) {
        if (this.time - t > 10) continue;
        const h = this.units.find((x) => x.id === +id);
        if (h && h !== killer && h.team === enemy) { h.gold += REWARD.assistGold; h.assists++; }
      }
      const near = this.heroesNear(u, enemy, GAME.xpRange);
      for (const h of near) this.giveXp(h, (REWARD.heroXp + REWARD.heroXpPerLevel * u.level) / Math.max(1, near.length * 0.75));
      u.dmgBy = {};
      this.events.push({ type: 'kill', killer: killer ? killer.name : src && src.team === NEUTRAL ? src.name : '箭樓', killerTeam: enemy, victim: u.name, victimTeam: u.team, byPlayer: killer === this.player, ofPlayer: u === this.player });
    } else if (u.type === 'tower') {
      for (const h of this.units) if (h.type === 'hero' && h.team === enemy) { h.gold += REWARD.towerTeamGold; if (h.alive && (h === killer || d2(h, u) < 18 * 18)) h.tally.towers++; }
      if (killer) killer.gold += REWARD.towerGold;
      this.events.push({ type: 'tower', team: u.team, lane: u.lane, tier: u.tier });
    } else if (u.type === 'core') {
      this.winner = enemy;
      this.events.push({ type: 'win', team: enemy });
    }
  }

  giveXp(h, v) {
    if (h.level >= GAME.maxLevel) return;
    h.xp += v;
    while (h.level < GAME.maxLevel && h.xp >= XP_TABLE[h.level + 1]) {
      h.level++; this.recalc(h);
      this.events.push({ type: 'level', unit: h.id, x: h.x, z: h.z, level: h.level, isPlayer: h.isPlayer });
    }
  }

  // ── 主迴圈 ────────────────────────────────────────
  step(dt) {
    if (this.winner !== null) return;
    this.time += dt;
    this.waveTimer -= dt;
    if (this.waveTimer <= 0) { this.waveTimer = GAME.waveInterval; this.spawnWave(); }

    for (const u of this.units) {
      if (u.type === 'hero' && !u.alive) {
        u.respawn -= dt;
        if (u.respawn <= 0) this.respawnHero(u);
        continue;
      }
      if (!u.alive) continue;
      this.tickStatus(u, dt);
    }
    for (const u of this.units) if (u.alive) this.tickUnit(u, dt);
    this.separate();
    this.tickProjectiles(dt);
    this.tickZones(dt);
    this.tickPending(dt);
    this.tickFountains(dt);
    this.tickCamps(dt);
    // 清掉死掉的兵卒
    if (this.units.length > 40) this.units = this.units.filter((u) => u.alive || u.type === 'hero' || STRUCT[u.type] || (u.deadT = (u.deadT || 0) + dt) < 1.5);
  }

  respawnHero(h) {
    const f = MAP.fountains[h.team];
    h.alive = true; h.x = f.x + rnd(-2, 2); h.z = f.z + rnd(-2, 2); h.hp = h.maxHp; h.mp = h.maxMp;
    h.target = null; h.moveTo = null; h.recall = null; h.ai.state = 'lane'; h.laneIdx = 0;
    this.events.push({ type: 'respawn', unit: h.id, isPlayer: h.isPlayer });
  }

  tickStatus(u, dt) {
    u.st.stun = Math.max(0, u.st.stun - dt);
    u.st.root = Math.max(0, u.st.root - dt);
    u.atkCd = Math.max(0, u.atkCd - dt);
    u.anim = Math.max(0, u.anim - dt);
    if (u.forcedT) { u.forcedT -= dt; if (u.forcedT <= 0) u.forced = null; }
    for (const b of u.buffs) {
      b.t -= dt;
      if (b.inv > 0) b.inv -= dt;
      if (b.hotRate) this.heal(u, b.hotRate * dt * (b.silentHeal ? 1 : 1));
      if (b.burn && (b.tick = (b.tick || 0) + dt) >= 0.5) { b.tick -= 0.5; this.damage(b.src, u, b.burn * 0.5, 'skill'); }
      if (b.aura && (b.atick = (b.atick || 0) + dt) >= 0.5) {
        b.atick -= 0.5;
        const sc = this.skillScale(u);
        for (const e of this.enemiesIn(u, u, b.aura.r)) {
          this.damage(u, e, b.aura.dps * 0.5 * sc, 'skill');
          if (b.aura.slow) this.addBuff(e, { t: 0.7, slow: b.aura.slow });
        }
        this.events.push({ type: 'fx', fx: 'pulse', x: u.x, z: u.z, r: b.aura.r, el: b.el, follow: u.id });
      }
      if (!u.alive) return;
    }
    u.buffs = u.buffs.filter((b) => b.t > 0 && !(b.shieldOnly && b.shieldLeft <= 0));
    if (u.type === 'hero') {
      u.hp = Math.min(u.maxHp, u.hp + (u.regen + this.buffSum(u, 'rg')) * dt);
      u.mp = Math.min(u.maxMp, u.mp + (u.mpRegen + this.buffSum(u, 'mpr')) * dt);
      u.gold += GAME.passiveGold * dt;
      for (let i = 0; i < 4; i++) u.cds[i] = Math.max(0, u.cds[i] - dt);
      for (const k in u.dmgBy) if (this.time - u.dmgBy[k] > 12) delete u.dmgBy[k];
    }
  }

  addBuff(u, b) { if (!u.alive) return; if (b.shield) { b.shieldLeft = b.shield; } u.buffs.push(b); }

  enemiesIn(p, me, r, opts = {}) {
    const out = [];
    for (const u of this.units) {
      if (!u.alive || u.team === me.team || u.leaping) continue;
      if (!opts.structures && STRUCT[u.type]) continue;
      if (opts.visible && this.isInvis(u)) continue;
      const rr = r + (u.r || 0);
      if (d2(u, p) <= rr * rr) out.push(u);
    }
    return out;
  }

  // ── 回城 ─────────────────────────────────────────
  startRecall(h) {
    if (!h.alive || h.recall || h.dash || h.leaping || h.st.stun > 0) return false;
    if (this.inShop(h)) return false;
    const f = MAP.fountains[h.team];
    return this.startChannel(h, { kind: 'recall', dur: GAME.recallTime, dest: { x: f.x + rnd(-2, 2), z: f.z + rnd(-2, 2) } });
  }
  // 傳送：以點擊位置找最近的己方建築（箭樓、帥鼎），落在建築靠本陣的一側
  tpTarget(h, x, z) {
    let best = null, bd = Infinity;
    for (const u of this.units) if (u.alive && STRUCT[u.type] && u.team === h.team) { const dd = (u.x - x) ** 2 + (u.z - z) ** 2; if (dd < bd) { bd = dd; best = u; } }
    return best;
  }
  startTeleport(h, x, z) {
    if (!h.alive || h.recall || h.dash || h.leaping || h.st.stun > 0) return 'busy';
    if ((h.tpCd || 0) > 0) return 'cd';
    const t = this.tpTarget(h, x, z); if (!t) return 'none';
    const f = MAP.fountains[h.team], dx = f.x - t.x, dz = f.z - t.z, L = Math.hypot(dx, dz) || 1, off = (t.r || 2) + 2.2;
    const dest = { x: t.x + dx / L * off + rnd(-1, 1), z: t.z + dz / L * off + rnd(-1, 1) };
    this.startChannel(h, { kind: 'tp', dur: GAME.tpTime, dest, structId: t.id });
    return true;
  }
  unitById(id) { return this.units.find((u) => u.id === id); }
  startChannel(h, c) {
    h.recall = { t: 0, ...c };
    h.moveTo = null; h.target = null; h.stick = null;
    this.events.push({ type: 'recall', kind: c.kind, state: 'start', unit: h.id, x: h.x, z: h.z, dest: c.dest, dur: c.dur, team: h.team, isPlayer: h.isPlayer });
    return true;
  }
  cancelRecall(h) {
    if (!h.recall) return;
    const kind = h.recall.kind; h.recall = null;
    this.events.push({ type: 'recall', kind, state: 'cancel', unit: h.id, x: h.x, z: h.z, team: h.team, isPlayer: h.isPlayer });
  }
  tickRecall(h, dt) {
    if (h.st.stun > 0 || !h.alive) { this.cancelRecall(h); return; }
    const c = h.recall;
    if (c.kind === 'tp') { const s = this.unitById(c.structId); if (!s || !s.alive) { this.cancelRecall(h); return; } }
    c.t += dt;
    if (c.t >= c.dur) {
      const fx = h.x, fz = h.z;
      h.recall = null;
      h.x = c.dest.x; h.z = c.dest.z;
      if (c.kind === 'tp') { h.tpCd = GAME.tpCd * (1 - (h.cdr || 0) * 0.5); h.tally.tps++; }
      this.events.push({ type: 'recall', kind: c.kind, state: 'done', unit: h.id, x: h.x, z: h.z, fromX: fx, fromZ: fz, team: h.team, isPlayer: h.isPlayer });
    }
  }

  tickUnit(u, dt) {
    if (u.tpCd > 0) u.tpCd -= dt;
    if (u.recall) this.tickRecall(u, dt);
    if (u.dash) return this.tickDash(u, dt);
    if (u.leaping) return this.tickLeap(u, dt);
    if (u.st.stun > 0) return;
    if (u.type === 'hero') { if (u.isPlayer) this.tickPlayer(u, dt); else this.tickBot(u, dt); }
    else if (STRUCT[u.type]) this.tickTower(u, dt);
    else if (u.team === NEUTRAL) this.tickNeutral(u, dt);
    else this.tickCreep(u, dt);
  }

  // ── 移動與攻擊 ────────────────────────────────────
  moveToward(u, p, dt, stopAt = 0) {
    const dx = p.x - u.x, dz = p.z - u.z, L = Math.hypot(dx, dz);
    if (L <= stopAt + 0.05) return true;
    if (u.recall) this.cancelRecall(u);
    const s = this.speed(u) * dt;
    if (s <= 0) return false;
    const k = Math.min(1, s / L);
    u.x += dx * k; u.z += dz * k;
    u.face = Math.atan2(dx, dz);
    u.moving = 0.15;
    const lim = MAP.size / 2 - 4; u.x = clamp(u.x, -lim, lim); u.z = clamp(u.z, -lim, lim);
    return L - s <= stopAt;
  }

  inAttackRange(u, t) { const r = u.range + (u.r || 0) + (t.r || 0); return d2(u, t) <= r * r; }

  tryAttack(u, t, dt) {
    if (!t || this.targetable(t, u) !== true) return false;
    if (u.recall) this.cancelRecall(u);
    if (!this.inAttackRange(u, t)) { this.moveToward(u, t, dt, u.range * 0.85); return false; }
    u.face = Math.atan2(t.x - u.x, t.z - u.z);
    if (u.atkCd > 0) return true;
    u.atkCd = this.atkInterval(u);
    u.anim = 0.3;
    let dmg = this.atkOf(u);
    if (STRUCT[u.type] && t.type === 'hero') { u.ramp = (u.lastHero === t.id) ? u.ramp + 1 : 0; u.lastHero = t.id; dmg *= 1 + u.heroRamp * Math.min(u.ramp, 4); }
    if (STRUCT[u.type] && t.type !== 'hero') dmg *= 0.75;
    if (u.type === 'hero') this.breakInvis(u);
    if (u.range > 3) {
      this.projectiles.push({ homing: t, src: u, team: u.team, x: u.x, z: u.z, y: STRUCT[u.type] ? 6 : 1.4, spd: STRUCT[u.type] ? 28 : 24, dmg, kind: 'phys',
        el: STRUCT[u.type] ? (u.team === 0 ? 'gold' : 'shadow') : u.el || (u.type === 'archer' ? 'earth' : (u.def ? u.def.skills[0].el : 'gold')), atk: true, life: 3 });
    } else {
      this.damage(u, t, dmg, 'phys');
    }
    this.events.push({ type: 'attack', unit: u.id, utype: u.type, melee: u.range <= 3, x: u.x, z: u.z, isPlayer: u.isPlayer });
    return true;
  }

  nearestEnemy(u, r, filter) {
    let best = null, bd = r * r;
    for (const e of this.units) {
      if (e.team === u.team || this.targetable(e, u) !== true) continue;
      if (e.team === NEUTRAL && !(u.type === 'hero' && e.aggro === u)) continue; // 野怪只在牠正打你時才會被自動鎖定
      if (filter && !filter(e)) continue;
      const dd = d2(u, e) - (e.r || 0) * (e.r || 0);
      if (dd < bd) { bd = dd; best = e; }
    }
    return best;
  }

  tickCreep(u, dt) {
    if (u.target && (this.targetable(u.target, u) !== true || dist(u, u.target) > 12)) u.target = null;
    if (!u.target || (u.retarget = (u.retarget || 0) - dt) <= 0) {
      u.retarget = 0.5;
      u.target = this.nearestEnemy(u, 8, (e) => e.type !== 'hero') || this.nearestEnemy(u, 6);
    }
    if (u.target) { this.tryAttack(u, u.target, dt); return; }
    const wp = u.path[u.laneIdx];
    if (!wp) return;
    if (this.moveToward(u, wp, dt, 2.5) && u.laneIdx < u.path.length - 1) u.laneIdx++;
  }

  tickTower(u, dt) {
    let t = u.forced && this.targetable(u.forced, u) === true && dist(u, u.forced) <= u.range + 1 ? u.forced : null;
    if (!t && u.target && this.targetable(u.target, u) === true && this.inAttackRange(u, u.target)) t = u.target;
    if (!t) t = this.nearestEnemy(u, u.range, (e) => e.type !== 'hero') || this.nearestEnemy(u, u.range);
    u.target = t;
    if (t && this.inAttackRange(u, t)) this.tryAttack(u, t, dt);
  }

  tickFountains(dt) {
    for (let team = 0; team < 2; team++) {
      const f = MAP.fountains[team];
      for (const u of this.units) {
        if (!u.alive || d2(u, f) > GAME.fountainRadius ** 2) continue;
        if (u.team === team) {
          if (u.type === 'hero') { u.hp = Math.min(u.maxHp, u.hp + u.maxHp * GAME.fountainHeal * dt); u.mp = Math.min(u.maxMp, u.mp + u.maxMp * GAME.fountainHeal * dt); }
        } else this.damage(null, u, GAME.fountainDps * dt, 'true');
      }
    }
  }

  separate() {
    const list = this.units.filter((u) => u.alive && !u.leaping);
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        const sa = STRUCT[a.type], sb = STRUCT[b.type];
        if (sa && sb) continue;
        const dx = b.x - a.x, dz = b.z - a.z, min = (a.r || 0.5) + (b.r || 0.5) - 0.15;
        const dd = dx * dx + dz * dz;
        if (dd >= min * min || dd < 1e-6) continue;
        const L = Math.sqrt(dd), push = (min - L);
        const nx = dx / L, nz = dz / L;
        if (sa) { b.x += nx * push; b.z += nz * push; }
        else if (sb) { a.x -= nx * push; a.z -= nz * push; }
        else {
          const wa = a.dash ? 0 : a.type === 'hero' ? 0.3 : 0.5, wb = b.dash ? 0 : b.type === 'hero' ? 0.3 : 0.5;
          a.x -= nx * push * wa; a.z -= nz * push * wa; b.x += nx * push * wb; b.z += nz * push * wb;
        }
      }
    }
  }

  // ── 玩家 ─────────────────────────────────────────
  // 指令：{ type:'move', x, z } / { type:'attack', id } / { type:'stick', dx, dz } / { type:'cast', i, x, z }
  order(cmd) {
    const p = this.player;
    if (!p) return;
    if (cmd.type === 'move') { p.moveTo = { x: cmd.x, z: cmd.z }; p.target = null; p.stick = null; }
    else if (cmd.type === 'attack') { const t = this.units.find((u) => u.id === cmd.id); if (t && t.team !== p.team) { p.target = t; p.moveTo = null; } }
    else if (cmd.type === 'stick') { p.stick = (cmd.dx || cmd.dz) ? { dx: cmd.dx, dz: cmd.dz } : null; if (p.stick) { p.moveTo = null; p.target = null; } }
    else if (cmd.type === 'cast') return this.cast(p, cmd.i, cmd.x, cmd.z);
    else if (cmd.type === 'stop') { p.moveTo = null; p.target = null; this.cancelRecall(p); }
    else if (cmd.type === 'recall') return this.startRecall(p);
    else if (cmd.type === 'teleport') return this.startTeleport(p, cmd.x, cmd.z);
  }

  tickPlayer(p, dt) {
    if (p.recall && !p.stick && !p.moveTo && !p.target) return; // 引導中站著不動、不自動攻擊
    if (p.stick) {
      const tgt = { x: p.x + p.stick.dx * 5, z: p.z + p.stick.dz * 5 };
      this.moveToward(p, tgt, dt);
      return;
    }
    if (p.target) {
      if (this.targetable(p.target, p) !== true) p.target = null;
      else { this.tryAttack(p, p.target, dt); return; }
    }
    if (p.moveTo) { if (this.moveToward(p, p.moveTo, dt, 0.2)) p.moveTo = null; return; }
    // 閒置時自動攻擊射程內的敵人（優先兵卒以外？依最近）
    const t = this.nearestEnemy(p, p.range + 0.8, (e) => !STRUCT[e.type] || true);
    if (t) this.tryAttack(p, t, dt);
  }

  // ── 技能 ─────────────────────────────────────────
  skillReady(h, i) {
    const s = h.def.skills[i];
    if (i === 3 && h.level < GAME.ultLevel) return 'level';
    if (h.cds[i] > 0) return 'cd';
    if (h.mp < s.mp) return 'mp';
    if (h.st.stun > 0 || h.dash || h.leaping) return 'busy';
    return true;
  }

  cast(h, i, tx, tz) {
    if (!h.alive || this.skillReady(h, i) !== true) return false;
    if (h.recall) this.cancelRecall(h);
    const s = h.def.skills[i];
    const sc = this.skillScale(h);
    let dx = tx - h.x, dz = tz - h.z, L = Math.hypot(dx, dz);
    if (L < 0.01) { dx = Math.sin(h.face); dz = Math.cos(h.face); L = 1; }
    const nx = dx / L, nz = dz / L;
    const clampPt = (max) => { const k = Math.min(L, max); return { x: h.x + nx * k, z: h.z + nz * k }; };
    const ok = this.castKind(h, s, sc, nx, nz, L, clampPt);
    if (ok === false) return false;
    h.cds[i] = s.cd * (1 - Math.min(0.5, (h.cdr || 0) + this.buffSum(h, 'cdr'))) * (1 - 0.02 * (h.level - 1));
    h.mp -= s.mp;
    h.face = Math.atan2(nx, nz);
    h.anim = 0.45;
    if (s.kind !== 'buff' || !s.inv) this.breakInvis(h);
    if (i === 3) h.tally.ults++;
    this.events.push({ type: 'cast', unit: h.id, i, kind: s.kind, el: s.el, isPlayer: h.isPlayer, name: s.name, x: h.x, z: h.z });
    return true;
  }

  applyHit(h, e, s, sc, mult = 1) {
    if (s.dmg) this.damage(h, e, s.dmg * sc * mult, 'skill');
    if (s.miss && e.alive) this.damage(h, e, (e.maxHp - e.hp) * s.miss, 'skill');
    if (!e.alive) return;
    if (s.stun) { e.st.stun = Math.max(e.st.stun, s.stun); this.events.push({ type: 'fx', fx: 'stun', x: e.x, z: e.z, follow: e.id, t: s.stun }); }
    if (s.root) e.st.root = Math.max(e.st.root, s.root);
    if (s.slow) this.addBuff(e, { t: s.slow[1], slow: s.slow[0] });
    if (s.burn) this.addBuff(e, { t: 3, burn: s.burn * sc / 3, src: h });
    if (s.knock && !STRUCT[e.type]) {
      const dx = e.x - h.x, dz = e.z - h.z, L = Math.hypot(dx, dz) || 1;
      e.dash = { vx: dx / L * 22, vz: dz / L * 22, t: s.knock / 22, knock: true };
    }
  }

  castKind(h, s, sc, nx, nz, L, clampPt) {
    const el = s.el;
    switch (s.kind) {
      case 'bolt': {
        const n = s.count || 1, spread = (s.spread || 0) * Math.PI / 180;
        const base = Math.atan2(nx, nz);
        for (let k = 0; k < n; k++) {
          const a = n === 1 ? base : base - spread / 2 + spread * (k / (n - 1));
          this.projectiles.push({ src: h, team: h.team, x: h.x, z: h.z, y: 1.3, vx: Math.sin(a), vz: Math.cos(a), spd: s.spd || 26, range: s.range || 12,
            w: s.w || 1.2, s, sc, el, hit: new Set(), pierce: !!s.pierce, travelled: 0, big: s === h.def.skills[3] });
        }
        return true;
      }
      case 'blast': {
        const p = clampPt(s.range || 10);
        const delay = s.delay || 0.25;
        this.events.push({ type: 'fx', fx: 'warn', x: p.x, z: p.z, r: s.r, el, t: delay });
        this.pending.push({ t: delay, fn: () => {
          for (const e of this.enemiesIn(p, h, s.r)) this.applyHit(h, e, s, sc);
          this.events.push({ type: 'fx', fx: 'burst', x: p.x, z: p.z, r: s.r, el });
        } });
        return true;
      }
      case 'zone': {
        const p = clampPt(s.range || 10);
        this.zones.push({ x: p.x, z: p.z, r: s.r, t: s.dur, dur: s.dur, dps: s.dps, slow: s.slow, root: s.root, src: h, team: h.team, sc, el, tick: 0, rooted: new Set() });
        return true;
      }
      case 'nova': {
        for (const e of this.enemiesIn(h, h, s.r)) this.applyHit(h, e, s, sc);
        this.events.push({ type: 'fx', fx: 'burst', x: h.x, z: h.z, r: s.r, el });
        return true;
      }
      case 'dash': {
        const spd = 30;
        h.dash = { vx: nx * spd, vz: nz * spd, t: s.dist / spd, s, sc, hit: new Set(), w: s.w || 1.8 };
        h.face = Math.atan2(nx, nz);
        this.events.push({ type: 'fx', fx: 'trail', follow: h.id, el, t: s.dist / spd });
        return true;
      }
      case 'blink': {
        const p = clampPt(s.dist);
        this.events.push({ type: 'fx', fx: 'blink', x: h.x, z: h.z, el });
        h.x = p.x; h.z = p.z; h.moveTo = null;
        this.events.push({ type: 'fx', fx: 'blink', x: h.x, z: h.z, el });
        if (s.dmg) { for (const e of this.enemiesIn(h, h, s.r || 2.5)) this.applyHit(h, e, s, sc); this.events.push({ type: 'fx', fx: 'burst', x: h.x, z: h.z, r: s.r || 2.5, el }); }
        return true;
      }
      case 'leap': {
        const p = clampPt(s.range);
        h.leaping = { fx: h.x, fz: h.z, tx: p.x, tz: p.z, t: 0, dur: 0.5, s, sc };
        h.face = Math.atan2(nx, nz);
        this.events.push({ type: 'fx', fx: 'warn', x: p.x, z: p.z, r: s.r, el, t: 0.5 });
        return true;
      }
      case 'buff': {
        const b = { t: s.dur, shield: s.shield, haste: s.haste, as: s.as, dr: s.dr, ls: s.ls, ab: s.ab, inv: s.inv, el };
        if (s.hot) b.hotRate = s.hot * sc / s.dur;
        if (s.shield) b.shield = s.shield * sc;
        if (s.aura) b.aura = s.aura;
        this.addBuff(h, b);
        this.events.push({ type: 'fx', fx: 'buff', follow: h.id, el, t: s.dur, aura: s.aura ? s.aura.r : 0, inv: !!s.inv });
        return true;
      }
      case 'team': {
        for (const a of this.heroesNear(h, h.team, s.r)) {
          if (s.heal) this.heal(a, s.heal * sc);
          if (s.shield || s.haste || s.as) this.addBuff(a, { t: s.dur || 3, shield: s.shield ? s.shield * sc : 0, haste: s.haste, as: s.as, el });
          this.events.push({ type: 'fx', fx: 'buff', follow: a.id, el, t: s.dur || 1 });
        }
        this.events.push({ type: 'fx', fx: 'burst', x: h.x, z: h.z, r: s.r, el, soft: true });
        return true;
      }
      case 'strike':
      case 'chain': {
        const cursor = clampPt(s.range + 3);
        const cands = this.enemiesIn(h, h, s.range + 1, { structures: false, visible: true });
        if (!cands.length) return false;
        cands.sort((a, b) => (d2(a, cursor) - (a.type === 'hero' ? 9 : 0)) - (d2(b, cursor) - (b.type === 'hero' ? 9 : 0)));
        let t = cands[0];
        if (s.kind === 'strike') {
          if (s.dashTo) {
            const dx = t.x - h.x, dz = t.z - h.z, D = Math.hypot(dx, dz) || 1;
            this.events.push({ type: 'fx', fx: 'blink', x: h.x, z: h.z, el });
            h.x = t.x - dx / D * (t.r + 1); h.z = t.z - dz / D * (t.r + 1);
          }
          this.applyHit(h, t, s, sc);
          this.events.push({ type: 'fx', fx: 'slash', x: t.x, z: t.z, el, r: 2.2 });
          h.target = h.isPlayer ? t : h.target;
        } else {
          const hit = new Set(); let from = h, mult = 1;
          for (let k = 0; k < s.bounces && t; k++) {
            hit.add(t.id);
            this.events.push({ type: 'fx', fx: 'bolt', x1: from.x, z1: from.z, x2: t.x, z2: t.z, el });
            this.applyHit(h, t, s, sc, mult);
            mult *= 0.88; from = t;
            const prev = t;
            t = this.enemiesIn(prev, h, 7, { visible: true }).filter((e) => !hit.has(e.id)).sort((a, b) => d2(a, prev) - d2(b, prev))[0];
          }
        }
        return true;
      }
      case 'cone': {
        const half = (s.ang / 2) * Math.PI / 180;
        for (const e of this.enemiesIn(h, h, s.len)) {
          const a = Math.atan2(e.x - h.x, e.z - h.z) - Math.atan2(nx, nz);
          const da = Math.abs(((a + Math.PI) % TAU + TAU) % TAU - Math.PI);
          if (da <= half + 0.15) this.applyHit(h, e, s, sc);
        }
        this.events.push({ type: 'fx', fx: 'cone', x: h.x, z: h.z, dir: Math.atan2(nx, nz), r: s.len, ang: s.ang, el });
        return true;
      }
      case 'line': {
        const x0 = h.x, z0 = h.z, delay = s.delay || 0.12;
        this.events.push({ type: 'fx', fx: 'line', x: x0, z: z0, dir: Math.atan2(nx, nz), len: s.len, w: s.w, el, t: delay });
        this.pending.push({ t: delay, fn: () => {
          for (const e of this.enemiesIn({ x: x0 + nx * s.len / 2, z: z0 + nz * s.len / 2 }, h, s.len / 2 + 2)) {
            const rx = e.x - x0, rz = e.z - z0;
            const along = rx * nx + rz * nz, side = Math.abs(rx * nz - rz * nx);
            if (along >= -1 && along <= s.len + e.r && side <= s.w / 2 + e.r) this.applyHit(h, e, s, sc);
          }
          this.events.push({ type: 'fx', fx: 'lineHit', x: x0, z: z0, dir: Math.atan2(nx, nz), len: s.len, w: s.w, el });
        } });
        return true;
      }
    }
    return false;
  }

  tickDash(u, dt) {
    const d = u.dash;
    const step = Math.min(dt, d.t);
    u.x += d.vx * step; u.z += d.vz * step; d.t -= step;
    const lim = MAP.size / 2 - 4; u.x = clamp(u.x, -lim, lim); u.z = clamp(u.z, -lim, lim);
    u.moving = 0.15;
    if (d.s && (d.s.dmg || d.s.stun)) {
      for (const e of this.enemiesIn(u, u, d.w)) if (!d.hit.has(e.id)) { d.hit.add(e.id); this.applyHit(u, e, d.s, d.sc); }
    }
    if (d.t <= 0) u.dash = null;
  }

  tickLeap(u, dt) {
    const L = u.leaping;
    L.t += dt;
    const k = Math.min(1, L.t / L.dur);
    u.x = L.fx + (L.tx - L.fx) * k; u.z = L.fz + (L.tz - L.fz) * k;
    u.hop = Math.sin(k * Math.PI) * 4;
    if (k >= 1) {
      u.leaping = null; u.hop = 0;
      for (const e of this.enemiesIn(u, u, L.s.r)) this.applyHit(u, e, L.s, L.sc);
      this.events.push({ type: 'fx', fx: 'burst', x: u.x, z: u.z, r: L.s.r, el: L.s.el, shake: true });
    }
  }

  tickProjectiles(dt) {
    for (const p of this.projectiles) {
      if (p.dead) continue;
      if (p.homing) {
        const t = p.homing;
        if (!t.alive) { p.dead = true; continue; }
        const dx = t.x - p.x, dz = t.z - p.z, L = Math.hypot(dx, dz), s = p.spd * dt;
        if (L <= s + (t.r || 0.5)) { p.dead = true; this.damage(p.src, t, p.dmg, 'phys'); continue; }
        p.x += dx / L * s; p.z += dz / L * s; p.vx = dx / L; p.vz = dz / L;
        if ((p.life -= dt) <= 0) p.dead = true;
        continue;
      }
      const s = p.spd * dt;
      p.x += p.vx * s; p.z += p.vz * s; p.travelled += s;
      for (const e of this.enemiesIn(p, p.src, p.w / 2 + 0.2)) {
        if (p.hit.has(e.id)) continue;
        p.hit.add(e.id);
        this.applyHit(p.src, e, p.s, p.sc);
        this.events.push({ type: 'fx', fx: 'spark', x: e.x, z: e.z, el: p.el });
        if (!p.pierce) { p.dead = true; break; }
      }
      if (p.travelled >= p.range) p.dead = true;
    }
    this.projectiles = this.projectiles.filter((p) => !p.dead);
  }

  tickZones(dt) {
    for (const z of this.zones) {
      z.t -= dt; z.tick += dt;
      if (z.tick >= 0.5) {
        z.tick -= 0.5;
        for (const e of this.enemiesIn(z, z.src, z.r)) {
          this.damage(z.src, e, z.dps * 0.5 * z.sc, 'skill');
          if (z.slow) this.addBuff(e, { t: z.slow[1], slow: z.slow[0] });
          if (z.root && !z.rooted.has(e.id)) { z.rooted.add(e.id); e.st.root = Math.max(e.st.root, z.root); }
        }
      }
    }
    this.zones = this.zones.filter((z) => z.t > 0);
  }

  tickPending(dt) {
    for (const p of this.pending) { p.t -= dt; if (p.t <= 0 && !p.done) { p.done = true; p.fn(); } }
    this.pending = this.pending.filter((p) => !p.done);
  }

  // ── 野怪 ─────────────────────────────────────────
  tickCamps(dt) {
    for (const c of this.camps) {
      if (c.alive) {
        if (c.units.every((u) => !u.alive)) { c.alive = false; c.timer = c.def.respawn; }
        continue;
      }
      c.timer -= dt;
      if (c.timer <= 0) this.spawnCamp(c);
    }
  }
  spawnCamp(c) {
    const scale = 1 + JUNGLE.scalePerMin * (this.time / 60);
    const n = c.def.units.length;
    c.units = c.def.units.map((k, i) => {
      const d = NEUTRALS[k];
      const a = n === 1 ? 0 : (i / n) * TAU + 0.5, rr = n === 1 ? 0 : i === 0 ? 0 : 2.2;
      const hx = c.x + Math.sin(a) * rr, hz = c.z + Math.cos(a) * rr;
      return this.addUnit({ type: 'neutral', kind: k, team: NEUTRAL, camp: c, home: { x: hx, z: hz }, x: hx, z: hz, r: d.r,
        hp: d.hp * scale, maxHp: d.hp * scale, atk: d.atk * scale, as: d.as, range: d.range, armor: d.armor, spdBase: d.spd, name: d.name,
        face: Math.atan2(-c.x, -c.z) + rnd(-0.6, 0.6), dmgBy: {}, el: d.el, aggro: null, lost: 0, stompCd: d.stomp ? d.stomp.cd : 0, epic: !!c.epic });
    });
    c.alive = true;
    this.events.push({ type: 'camp', state: 'spawn', camp: c.id, kind: c.kind, x: c.x, z: c.z, epic: !!c.epic });
  }
  // 打到營地裡任何一隻，整營一起還手
  aggroCamp(u, src) {
    for (const m of u.camp.units) if (m.alive && (!m.aggro || !m.aggro.alive || m.resetting)) { m.aggro = src; m.lost = 0; m.resetting = false; }
  }
  tickNeutral(u, dt) {
    const d = NEUTRALS[u.kind];
    const home = u.home;
    const away = dist(u, home);
    const t = u.aggro;
    const valid = t && t.alive && this.targetable(t, u) === true && dist(t, u.camp) <= JUNGLE.leash + 6;
    if (valid && away <= JUNGLE.leash && !u.resetting) {
      u.lost = this.inAttackRange(u, t) ? 0 : u.lost + dt;
      if (u.lost > JUNGLE.giveUp) { u.resetting = true; u.aggro = null; return; }
      if (d.stomp && (u.stompCd -= dt) <= 0 && dist(u, t) <= d.stomp.r) { this.neutralStomp(u, d.stomp); return; }
      this.tryAttack(u, t, dt);
      return;
    }
    // 回營：走回原位並快速回血，期間仍可被攻擊但不還手
    if (t || away > 0.6) {
      u.aggro = null; u.resetting = true;
      u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.25 * dt);
      if (this.moveToward(u, home, dt * 1.4, 0.3)) { u.resetting = false; u.dmgBy = {}; }
      return;
    }
    u.resetting = false;
    if (u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.05 * dt);
  }
  neutralStomp(u, st) {
    u.stompCd = st.cd; u.anim = 0.6;
    this.events.push({ type: 'fx', fx: 'warn', x: u.x, z: u.z, r: st.r, el: 'thunder', t: 0.55 });
    this.pending.push({ t: 0.55, fn: () => {
      if (!u.alive) return;
      for (const e of this.units) {
        if (!e.alive || e.type !== 'hero' || d2(e, u) > (st.r + e.r) ** 2) continue;
        this.damage(u, e, st.dmg * (1 + JUNGLE.scalePerMin * this.time / 60), 'skill');
        if (e.alive) { e.st.stun = Math.max(e.st.stun, st.stun); this.events.push({ type: 'fx', fx: 'stun', x: e.x, z: e.z, follow: e.id, t: st.stun }); }
      }
      this.events.push({ type: 'fx', fx: 'burst', x: u.x, z: u.z, r: st.r, el: 'thunder', shake: true });
    } });
  }
  killNeutral(u, src) {
    const d = NEUTRALS[u.kind];
    // 最後一擊的武將（被持續傷害或其他來源打死時，找最近對牠出手的武將）
    let killer = src && src.type === 'hero' ? src : null;
    if (!killer) { let bt = this.time - 8; for (const [id, t] of Object.entries(u.dmgBy)) if (t > bt) { const h = this.unitById(+id); if (h && h.type === 'hero') { killer = h; bt = t; } } }
    this.events.push({ type: 'death', unit: u.id, utype: 'neutral', kind: u.kind, x: u.x, z: u.z, team: NEUTRAL, epic: u.epic });
    if (!killer) return;
    const team = killer.team;
    if (u.epic) {
      const B = JUNGLE.buffs.kui;
      for (const h of this.units) if (h.type === 'hero' && h.team === team) {
        h.gold += JUNGLE.kuiGold; this.giveXp(h, JUNGLE.kuiXp); h.tally.kui++;
        if (h.alive) this.giveJungleBuff(h, 'kui');
      }
      this.events.push({ type: 'jungle', kind: 'kui', team, killer: killer.name, isPlayerTeam: team === this.player.team, x: u.x, z: u.z, name: B.name });
      return;
    }
    killer.gold += d.gold; killer.cs = (killer.cs || 0) + 1;
    const near = this.heroesNear(u, team, GAME.xpRange);
    for (const h of near) this.giveXp(h, d.xp * (near.length > 1 ? 0.7 : 1));
    if (d.buff) {
      this.giveJungleBuff(killer, d.buff);
      this.events.push({ type: 'jungle', kind: d.buff, team, killer: killer.name, unit: killer.id, isPlayer: killer.isPlayer, x: u.x, z: u.z, name: JUNGLE.buffs[d.buff].name });
    }
  }
  giveJungleBuff(h, key) {
    const B = JUNGLE.buffs[key];
    h.buffs = h.buffs.filter((b) => b.jg !== key);
    if (key !== 'kui') h.tally[key]++;
    if (h.buffs.some((b) => b.jg && b.jg !== key && b.jg !== 'kui') && key !== 'kui') h.tally.both = true;
    this.addBuff(h, { t: B.dur, dur: B.dur, jg: key, ab: B.ab, ls: B.ls, hitSlow: B.hitSlow, cdr: B.cdr, mpr: B.mpr, sp: B.sp, rg: B.rg });
  }

  // ── 商店 ─────────────────────────────────────────
  inShop(h) { return dist(h, MAP.fountains[h.team]) <= GAME.shopRadius || !h.alive; }
  // 合成規劃：背包裡已有的材料（可多層）直接抵價，回傳實付金額與要消耗的格子
  buyPlan(h, id) {
    const avail = h.items.map((x, i) => ({ x, i, used: false }));
    const walk = (iid) => {
      const own = avail.find((a) => !a.used && a.x === iid);
      if (own) { own.used = true; return 0; }
      const it = ITEM_BY_ID[iid];
      if (!it.from) return it.cost;
      return it.cost - it.from.reduce((s, c) => s + ITEM_BY_ID[c].cost, 0) + it.from.reduce((s, c) => s + walk(c), 0);
    };
    const it = ITEM_BY_ID[id];
    let cost = 0;
    if (it.from) cost = it.cost - it.from.reduce((s, c) => s + ITEM_BY_ID[c].cost, 0) + it.from.reduce((s, c) => s + walk(c), 0);
    else cost = it.cost;
    const consume = avail.filter((a) => a.used).map((a) => a.i);
    return { cost, consume, slots: h.items.length - consume.length + 1 };
  }
  buy(h, id) {
    const it = ITEM_BY_ID[id];
    if (!it || !this.inShop(h)) return false;
    const plan = this.buyPlan(h, id);
    if (h.gold < plan.cost || plan.slots > INVENTORY_SIZE) return false;
    h.gold -= plan.cost;
    h.items = h.items.filter((_, i) => !plan.consume.includes(i));
    h.items.push(id); this.recalc(h);
    if (plan.consume.length) h.tally.combines++;
    if (plan.consume.length) this.events.push({ type: 'combine', unit: h.id, item: id, x: h.x, z: h.z, isPlayer: h.isPlayer });
    this.events.push({ type: 'buy', isPlayer: h.isPlayer, name: it.name });
    return true;
  }
  sell(h, idx) {
    const id = h.items[idx];
    if (!id || !this.inShop(h)) return false;
    h.items.splice(idx, 1); h.gold += Math.round(ITEM_BY_ID[id].cost * 0.6); this.recalc(h);
    return true;
  }

  // ── 電腦英雄 AI ───────────────────────────────────
  enemyTowerCovering(h, p) {
    for (const t of this.units) {
      if (!t.alive || !STRUCT[t.type] || t.team === h.team) continue;
      if (d2(t, p) <= (t.range + 1.5) ** 2) return t;
    }
    return null;
  }
  alliedCreepsNear(h, p, r) { return this.units.filter((u) => u.alive && u.team === h.team && (u.type === 'melee' || u.type === 'archer') && d2(u, p) <= r * r).length; }

  tickBot(h, dt) {
    const ai = h.ai;
    ai.think -= dt;
    if (ai.think <= 0) { ai.think = this.diff.think * rnd(0.8, 1.2); this.botThink(h); }
    // 執行目前的決定
    if (ai.attack && this.targetable(ai.attack, h) === true) { this.tryAttack(h, ai.attack, dt); return; }
    ai.attack = null;
    if (ai.goal) { if (this.moveToward(h, ai.goal, dt, 0.6)) ai.goal = null; }
  }

  botThink(h) {
    const ai = h.ai, D = this.diff;
    const fountain = MAP.fountains[h.team];
    const hpR = h.hp / h.maxHp;
    ai.attack = null;
    if (h.recall && h.recall.kind === 'tp') { ai.goal = null; return; } // 傳送引導中站著別動

    // 回泉水補血、買裝
    if (ai.state === 'recall') {
      if (dist(h, fountain) < GAME.shopRadius - 2) {
        this.botShop(h);
        if (hpR > 0.95 && h.mp > h.maxMp * 0.7) { ai.state = 'lane'; this.botRejoin(h); }
        else { ai.goal = { x: fountain.x + rnd(-2, 2), z: fountain.z + rnd(-2, 2) }; return; }
      } else {
        // 附近沒有敵方武將、離泉水又遠：直接回城
        const threat = this.units.some((u) => u.type === 'hero' && u.alive && u.team !== h.team && d2(u, h) < 16 * 16);
        if (h.recall) { if (!threat) { ai.goal = null; return; } }
        else if (!threat && dist(h, fountain) > 40 && this.startRecall(h)) { ai.goal = null; return; }
        this.botEscape(h);
        ai.goal = fountain; return;
      }
    }
    if (hpR < D.retreat || (h.mp < 60 && hpR < 0.6)) { ai.state = 'recall'; ai.goal = fountain; this.botEscape(h); return; }
    if (dist(h, fountain) < GAME.shopRadius) this.botShop(h);
    else if (h.gold > 900 && (ai.shopCheck = (ai.shopCheck || 0) + 1) % 8 === 0 && this.botNextBuy(h) && !this.units.some((u) => u.type === 'hero' && u.alive && u.team !== h.team && d2(u, h) < 20 * 20)) { ai.state = 'recall'; ai.goal = fountain; return; }

    const enemiesH = this.units.filter((u) => u.type === 'hero' && u.alive && u.team !== h.team && !this.isInvis(u) && d2(u, h) < 13 * 13);
    const alliesH = this.heroesNear(h, h.team, 13).length;
    // 交戰判斷
    let foe = null;
    for (const e of enemiesH) if (!foe || e.hp / e.maxHp < foe.hp / foe.maxHp) foe = e;
    if (foe) {
      const foeR = foe.hp / foe.maxHp;
      const tower = this.enemyTowerCovering(h, foe);
      const strong = (hpR * D.aggro > 0.42 && alliesH >= enemiesH.length) || foeR < 0.3 || (hpR > foeR + 0.25);
      const towerOk = !tower || (foeR < 0.2 && hpR > 0.55) || this.alliedCreepsNear(h, tower, tower.range) >= 3;
      if (strong && towerOk) {
        this.botCast(h, foe, enemiesH);
        ai.attack = foe; return;
      }
      if (enemiesH.length > alliesH && hpR < 0.6) {  // 打不過就退
        this.botEscape(h);
        const back = this.botLaneBack(h); ai.goal = back; return;
      }
    }
    if (h.jungler && this.botJungle(h, hpR)) return;
    // 清兵、推塔
    const creep = this.nearestEnemy(h, 10, (e) => e.type === 'melee' || e.type === 'archer');
    if (creep) {
      const tower = this.enemyTowerCovering(h, creep);
      if (!tower || this.alliedCreepsNear(h, tower, tower.range) > 0) {
        const cluster = this.enemiesIn(creep, h, 4).length;
        if (cluster >= 3 && h.mp > h.maxMp * 0.55 && Math.random() < D.skill * 0.6) this.botCast(h, creep, [], true);
        ai.attack = creep; return;
      }
    }
    const struct = this.nearestEnemy(h, 13, (e) => STRUCT[e.type]);
    if (struct && this.alliedCreepsNear(h, struct, struct.range) > 0) { ai.attack = struct; return; }
    // 沿著兵線走
    const path = h.team === 0 ? this.lanes[this.botLane(h)] : [...this.lanes[this.botLane(h)]].reverse();
    if (h.laneIdx >= path.length) h.laneIdx = path.length - 1;
    const wp = path[h.laneIdx];
    if (dist(h, wp) < 4 && h.laneIdx < path.length - 1) h.laneIdx++;
    const next = path[h.laneIdx];
    // 不要在沒有兵卒掩護下走進敵方箭樓射程
    const step = { x: h.x + (next.x - h.x) * 0.25, z: h.z + (next.z - h.z) * 0.25 };
    const tw = this.enemyTowerCovering(h, step);
    if (tw && this.alliedCreepsNear(h, tw, tw.range) === 0) { ai.goal = null; return; }
    ai.goal = next;
  }

  // 夔牛要兩位以上隊友在附近、等級夠高才打；在那裡陣亡過就先別去
  botEpicOk(h, k, hpR) {
    if (h.level < 11 || hpR < 0.8 || (h.ai.epicBan || 0) > this.time) return false;
    return this.heroesNear(k, h.team, 30).length + this.heroesNear(h, h.team, 18).length - 1 >= 2;
  }
  botLane(h) { return h.jungler ? (h.gankLane || 'mid') : h.lane; }
  // 打野：挑最近的活營地（自家野區優先；看到敵方武將在營地附近就換一個），夔牛要等級夠高才去
  botJungle(h, hpR) {
    const ai = h.ai, D = this.diff;
    const enemyNear = (p) => this.units.some((e) => e.type === 'hero' && e.alive && e.team !== h.team && d2(e, p) < 15 * 15);
    let c = ai.camp && ai.camp.alive && !enemyNear(ai.camp) ? ai.camp : null;
    if (!c) {
      let bs = Infinity;
      for (const k of this.camps) {
        if (!k.alive || enemyNear(k)) continue;
        if (k.epic && !this.botEpicOk(h, k, hpR)) continue;
        const sc = dist(h, k) + (k.side === h.team ? 0 : 35);
        if (sc < bs) { bs = sc; c = k; }
      }
      ai.camp = c;
    }
    if (!c) {
      // 都還沒重生：快重生的自家營地就先去等，否則去支援一路
      const soon = this.camps.filter((k) => k.side === h.team && k.timer < 15).sort((a, b) => a.timer - b.timer)[0];
      if (soon && h.level < 6) { ai.goal = dist(h, soon) > 5 ? { x: soon.x, z: soon.z } : null; return true; }
      if (!h.gankLane || Math.random() < 0.02) h.gankLane = pick(['top', 'mid', 'bot']);
      return false;
    }
    const alive = c.units.filter((u) => u.alive);
    const m = alive.sort((a, b) => a.hp - b.hp)[0];
    if (!m) { ai.camp = null; return false; }
    if (dist(h, c) > 9) { ai.goal = { x: c.x, z: c.z }; return true; }
    if (h.mp > h.maxMp * 0.35 && Math.random() < D.skill * 0.7 && (alive.length >= 2 || m.maxHp > 1000)) this.botCast(h, m, [], true);
    ai.attack = m;
    return true;
  }
  botRejoin(h) {
    const path = h.team === 0 ? this.lanes[this.botLane(h)] : [...this.lanes[this.botLane(h)]].reverse();
    h.laneIdx = 0;
    // 傳送到自己這一路最前面的己方箭樓
    if (!(h.tpCd > 0)) {
      const towers = this.units.filter((u) => u.alive && u.type === 'tower' && u.team === h.team && u.lane === this.botLane(h)).sort((a, b) => a.tier - b.tier);
      if (towers[0]) this.startTeleport(h, towers[0].x, towers[0].z);
    }
  }
  botLaneBack(h) {
    const path = h.team === 0 ? this.lanes[this.botLane(h)] : [...this.lanes[this.botLane(h)]].reverse();
    let best = 0, bd = Infinity;
    path.forEach((p, i) => { const dd = d2(p, h); if (dd < bd) { bd = dd; best = i; } });
    h.laneIdx = Math.max(0, best);
    return path[Math.max(0, best - 1)];
  }

  botEscape(h) {
    // 逃跑時用位移技能往泉水方向
    const f = MAP.fountains[h.team];
    h.def.skills.forEach((s, i) => {
      if ((s.kind === 'blink' || (s.kind === 'dash' && !s.dmg) || (s.kind === 'buff' && (s.haste || s.inv || s.shield))) && this.skillReady(h, i) === true
        && this.units.some((u) => u.type === 'hero' && u.alive && u.team !== h.team && d2(u, h) < 100)) this.cast(h, i, f.x, f.z);
    });
  }

  botCast(h, foe, enemiesH, farming = false) {
    const D = this.diff;
    const order = shuffle([0, 1, 2, 3]);
    for (const i of order) {
      if (this.skillReady(h, i) !== true) continue;
      if (Math.random() > D.skill) continue;
      const s = h.def.skills[i];
      if (farming && i === 3) continue;
      const d = dist(h, foe);
      const lead = foe.moving ? 0.8 : 0;
      const ax = foe.x + Math.sin(foe.face) * lead, az = foe.z + Math.cos(foe.face) * lead;
      let use = false;
      switch (s.kind) {
        case 'bolt': use = d <= (s.range || 12) * 0.95; break;
        case 'blast': case 'zone': use = d <= (s.range || 10) + s.r * 0.5; break;
        case 'nova': use = d <= s.r * 0.9; break;
        case 'cone': use = d <= s.len * 0.9; break;
        case 'line': use = d <= s.len * 0.9; break;
        case 'strike': case 'chain': use = d <= s.range; break;
        case 'leap': use = d <= s.range + s.r * 0.5; break;
        case 'dash': use = s.dmg ? d <= s.dist : false; break;
        case 'blink': use = !farming && d > h.range + 2 && d < s.dist + h.range && h.hp / h.maxHp > 0.5; break;
        case 'buff': use = !farming && (d <= Math.max(h.range + 2, s.aura ? s.aura.r : 0) || s.shield) && !s.inv; break;
        case 'team': use = !farming && (s.heal ? this.heroesNear(h, h.team, s.r).some((a) => a.hp / a.maxHp < 0.7) : true); break;
      }
      if (use) { this.cast(h, i, ax, az); return; }
    }
  }

  botShop(h) {
    for (let guard = 0; guard < 4; guard++) {
      const id = this.botNextBuy(h);
      if (!id || !this.buy(h, id)) return;
    }
  }
  // 下一件買得起的東西（沒有就回 null）
  botNextBuy(h) {
    // 已有某件（或用它合成出的更高階裝備）就算完成
    const has = (id) => h.items.some((x) => x === id || this.contains(x, id));
    {
      // 出裝完成後：再補還沒有的神兵（有空格才買）
      const goal = BUILDS[h.role].find((id) => !has(id)) || (h.items.length < INVENTORY_SIZE ? ['zhenguo', 'pojun', 'fan', 'crossbow'].find((id) => !h.items.includes(id)) : null);
      if (!goal) return null;
      // 由上往下找：買得起就買目標本身，否則挑一件還沒有的材料
      const step = (id) => {
        const plan = this.buyPlan(h, id);
        if (h.gold >= plan.cost && plan.slots <= INVENTORY_SIZE) return id;
        const it = ITEM_BY_ID[id];
        if (!it.from) return null;
        const need = [...it.from]; for (const x of h.items) { const k = need.indexOf(x); if (k >= 0) need.splice(k, 1); }
        for (const c of need) { const r = step(c); if (r) return r; }
        return null;
      };
      return step(goal);
    }
  }
  contains(id, part) { const it = ITEM_BY_ID[id]; return !!it.from && it.from.some((c) => c === part || this.contains(c, part)); }
}

// 介面：選將畫面、HUD、商店、小地圖、滑鼠鍵盤與觸控操作。
import { GAME, HEROES, ROLES, ITEMS, KINGDOMS, ELEMENTS, MAP, DIFFICULTY, XP_TABLE, UNITS, JUNGLE, CAMPS } from './config.js';
import { RANKS, RANKED, rankOf } from './record.js';
import { DAILY } from './progress.js';

const $ = (id) => document.getElementById(id);
const KEYS = ['Q', 'W', 'E', 'R'];
const ITEM_BY_ID = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

export const portraitUrl = (id) => `art/portraits/${id}.jpg`;
export const iconUrl = (id, i) => `art/icons/${id}_${i}.jpg`;

// 圖片缺少時換成文字佔位
function img(src, fallbackText, color) {
  const el = document.createElement('img');
  el.src = src; el.alt = ''; el.draggable = false;
  el.onerror = () => {
    const ph = document.createElement('div');
    ph.className = 'portrait-ph ph';
    ph.textContent = fallbackText;
    ph.style.background = `radial-gradient(circle at 50% 35%, ${color || '#5a4a36'}, #1a140e)`;
    el.replaceWith(ph);
  };
  return el;
}

// ── 技能說明（依參數自動產生）──
const fx = (s) => {
  const out = [];
  if (s.stun) out.push(`暈眩 ${s.stun} 秒`);
  if (s.root) out.push(`定身 ${s.root} 秒`);
  if (s.slow) out.push(`緩速 ${Math.round(s.slow[0] * 100)}%${s.slow[1] >= 1 ? ` ${s.slow[1]} 秒` : ''}`);
  if (s.knock) out.push('擊退');
  if (s.burn) out.push(`灼燒 3 秒共 ${s.burn} 傷害`);
  if (s.miss) out.push(`額外造成目標已損生命 ${Math.round(s.miss * 100)}% 的傷害`);
  return out.length ? '，並' + out.join('、') : '';
};
export function describe(s) {
  const d = s.dmg ? `${s.dmg} 點傷害` : '';
  switch (s.kind) {
    case 'bolt': return `朝指定方向射出${s.count > 1 ? ` ${s.count} 道` : ''}${s.pierce ? '可穿透的' : ''}飛彈，射程 ${s.range}，命中造成 ${d}${fx(s)}。`;
    case 'blast': return `${s.delay >= 0.5 ? `${s.delay} 秒後` : ''}在指定地點（半徑 ${s.r}）爆發，造成 ${d}${fx(s)}。`;
    case 'zone': return `在指定地點展開半徑 ${s.r} 的領域 ${s.dur} 秒，每秒造成 ${s.dps} 點傷害${s.slow ? `並緩速 ${Math.round(s.slow[0] * 100)}%` : ''}${s.root ? `，首次進入的敵人定身 ${s.root} 秒` : ''}。`;
    case 'nova': return `對自身周圍半徑 ${s.r} 的敵人造成 ${d}${fx(s)}。`;
    case 'dash': return s.dmg ? `向前衝刺 ${s.dist}，沿途敵人受到 ${d}${fx(s)}。` : `朝指定方向快速位移 ${s.dist}。`;
    case 'blink': return `瞬間移動到 ${s.dist} 距離內的指定地點${s.dmg ? `，落地對周圍造成 ${d}` : ''}。`;
    case 'leap': return `躍向指定地點，落地對半徑 ${s.r} 的敵人造成 ${d}${fx(s)}。`;
    case 'strike': return `${s.dashTo ? '突進到' : '鎖定'} ${s.range} 距離內最接近游標的敵人，造成 ${d}${fx(s)}。`;
    case 'chain': return `發出在敵人之間彈跳 ${s.bounces} 次的連鎖攻擊，每次造成 ${d}（逐次遞減）${fx(s)}。`;
    case 'cone': return `對前方 ${s.ang} 度扇形範圍內的敵人造成 ${d}${fx(s)}。`;
    case 'line': return `${s.delay >= 0.5 ? `蓄力 ${s.delay} 秒後` : ''}向前方 ${s.len} 距離的直線範圍造成 ${d}${fx(s)}。`;
    case 'buff': {
      const p = [];
      if (s.shield) p.push(`獲得 ${s.shield} 點護盾`);
      if (s.hot) p.push(`回復 ${s.hot} 生命`);
      if (s.haste) p.push(`移速 +${Math.round(s.haste * 100)}%`);
      if (s.as) p.push(`攻速 +${Math.round(s.as * 100)}%`);
      if (s.dr) p.push(`受到傷害 -${Math.round(s.dr * 100)}%`);
      if (s.ls) p.push(`普攻吸血 ${Math.round(s.ls * 100)}%`);
      if (s.ab) p.push(`攻擊力 +${s.ab}`);
      if (s.inv) p.push(`隱身 ${s.inv} 秒（攻擊或施法會現形）`);
      if (s.aura) p.push(`每秒對周圍 ${s.aura.r} 內敵人造成 ${s.aura.dps} 傷害${s.aura.slow ? `並緩速 ${Math.round(s.aura.slow * 100)}%` : ''}`);
      return `${s.dur} 秒內${p.join('、')}。`;
    }
    case 'team': {
      const p = [];
      if (s.heal) p.push(`回復 ${s.heal} 生命`);
      if (s.shield) p.push(`獲得 ${s.shield} 護盾`);
      if (s.haste) p.push(`移速 +${Math.round(s.haste * 100)}%`);
      if (s.as) p.push(`攻速 +${Math.round(s.as * 100)}%`);
      return `半徑 ${s.r} 內的友方武將${p.join('、')}${s.dur ? `，持續 ${s.dur} 秒` : ''}。`;
    }
  }
  return '';
}

const fmtTime = (t) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// ══ 選將畫面 ═════════════════════════════════════════
export class SelectScreen {
  constructor(onStart) {
    this.onStart = onStart;
    this.role = 'all';
    this.query = '';
    this.chosen = localStorage.getItem('moh-hero') || 'guanyu';
    if (!HEROES.some((h) => h.id === this.chosen)) this.chosen = 'guanyu';
    this.diff = localStorage.getItem('moh-diff') || 'normal';
    const rf = $('roleFilter');
    const roles = [['all', '全部'], ...Object.entries(ROLES).map(([k, r]) => [k, r.name])];
    rf.innerHTML = '';
    for (const [k, n] of roles) {
      const b = document.createElement('button'); b.className = 'chip'; b.textContent = n; b.dataset.role = k;
      b.onclick = () => { this.role = k; this.render(); };
      rf.appendChild(b);
    }
    $('search').oninput = (e) => { this.query = e.target.value.trim(); this.render(); };
    const db = $('diffBtns'); db.innerHTML = '';
    for (const [k, d] of Object.entries(DIFFICULTY)) {
      const b = document.createElement('button'); b.className = 'chip'; b.textContent = d.name; b.dataset.d = k;
      b.onclick = () => { this.diff = k; localStorage.setItem('moh-diff', k); this.render(); };
      db.appendChild(b);
    }
    $('startBtn').onclick = () => { localStorage.setItem('moh-hero', this.chosen); this.onStart(this.chosen, this.diff); };
    this.buildRoster();
    this.render();
  }
  buildRoster() {
    const r = $('roster'); r.innerHTML = '';
    this.cards = {};
    for (const h of HEROES) {
      const c = document.createElement('div'); c.className = 'card';
      c.appendChild(img(portraitUrl(h.id), h.name[0], h.color));
      c.insertAdjacentHTML('beforeend', `<span class="rl">${ROLES[h.role].name}</span><span class="kd" style="background:${KINGDOMS[h.kingdom]}"></span><div class="nm">${h.name}</div>`);
      c.onclick = () => { this.chosen = h.id; this.render(); };
      r.appendChild(c); this.cards[h.id] = c;
    }
  }
  show() { $('select').classList.remove('hidden'); this.render(); }
  hide() { $('select').classList.add('hidden'); }
  render() {
    for (const b of $('roleFilter').children) b.classList.toggle('on', b.dataset.role === this.role);
    for (const b of $('diffBtns').children) b.classList.toggle('on', b.dataset.d === this.diff);
    const q = this.query;
    for (const h of HEROES) {
      const ok = (this.role === 'all' || h.role === this.role) && (!q || h.name.includes(q) || h.title.includes(q) || h.kingdom === q || h.id.includes(q.toLowerCase()));
      this.cards[h.id].classList.toggle('hidden', !ok);
      this.cards[h.id].classList.toggle('on', h.id === this.chosen);
    }
    const h = HEROES.find((x) => x.id === this.chosen), R = ROLES[h.role];
    const d = $('detail');
    d.innerHTML = `<div class="d-head"><div class="pic"></div><div>
      <h2 class="d-name">${h.name}</h2><p class="d-title">「${h.title}」</p>
      <div class="tags"><span class="tag" style="border-color:${KINGDOMS[h.kingdom]}">${h.kingdom}</span><span class="tag">${R.name}</span><span class="tag">${R.range > 3 ? '遠程' : '近戰'}</span></div>
      <div class="stats"><span>生命 ${R.hp}</span><span>魔力 ${R.mp}</span><span>攻擊 ${R.atk}</span><span>護甲 ${R.armor}</span><span>射程 ${R.range}</span><span>移速 ${R.spd}</span></div>
    </div></div>`;
    d.querySelector('.pic').appendChild(img(portraitUrl(h.id), h.name[0], h.color));
    h.skills.forEach((s, i) => {
      const row = document.createElement('div'); row.className = 'sk';
      const ic = document.createElement('div'); ic.className = 'ic';
      ic.appendChild(img(iconUrl(h.id, i), s.name[0], ELEMENTS[s.el]));
      ic.insertAdjacentHTML('beforeend', `<span class="k">${KEYS[i]}</span>`);
      row.appendChild(ic);
      row.insertAdjacentHTML('beforeend', `<div><h4>${s.name}<small>${i === 3 ? `大招・${GAME.ultLevel} 級解鎖・` : ''}冷卻 ${s.cd} 秒・魔力 ${s.mp}</small></h4><p>${describe(s)}</p></div>`);
      d.appendChild(row);
    });
  }
}

// ══ 戰鬥介面 ═════════════════════════════════════════
export class Hud {
  constructor(game, renderer, sfx, callbacks) {
    this.game = game; this.r = renderer; this.sfx = sfx; this.cb = callbacks;
    this.aiming = -1; this.mouse = { x: innerWidth / 2, y: innerHeight / 2 };
    this.touch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window && innerWidth < 1100;
    document.body.classList.toggle('touchmode', this.touch);
    $('touch').classList.toggle('hidden', !this.touch);
    $('hud').classList.remove('hidden');
    this.buildSkills();
    this.buildItems();
    this.buildShop();
    this.bindDesktop();
    if (this.touch) this.bindTouch();
    this.bindPanels();
    this.mini = $('minimap').getContext('2d');
    this.miniBg = this.makeMiniBg();
    this.lastGold = 0;
    const p = game.player;
    const me = $('meImg'); me.src = portraitUrl(p.def.id); me.onerror = () => { me.style.display = 'none'; };
    this.toast(`${p.name} 出陣！推倒敵方帥鼎即可獲勝`, 3);
  }

  destroy() {
    this.dead = true;
    window.removeEventListener('keydown', this.onKey); window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMove);
    const cv = this.r.renderer.domElement;
    cv.removeEventListener('mousedown', this.onDown); cv.removeEventListener('wheel', this.onWheel); cv.removeEventListener('contextmenu', this.onCtx);
    $('hud').classList.add('hidden');
    for (const id of ['shop', 'board', 'menu']) $(id).classList.add('hidden');
    $('tskills').innerHTML = '';
    document.querySelectorAll('.dmg').forEach((e) => e.remove());
  }

  // ── 技能列 ──
  buildSkills() {
    const p = this.game.player, box = $('skills'); box.innerHTML = '';
    this.skillEls = [];
    p.def.skills.forEach((s, i) => {
      const el = document.createElement('div'); el.className = 'skill';
      el.appendChild(img(iconUrl(p.def.id, i), s.name.slice(0, 2), ELEMENTS[s.el]));
      el.insertAdjacentHTML('beforeend', `<span class="key">${KEYS[i]}</span><span class="mpc">${s.mp}</span><div class="cd hidden"></div>`);
      el.onmouseenter = () => this.showTip(el, s, i); el.onmouseleave = () => this.hideTip();
      el.onmousedown = (e) => { e.preventDefault(); e.stopPropagation(); this.startAim(i); };
      box.appendChild(el); this.skillEls.push(el);
    });
  }
  showTip(el, s, i) {
    const t = $('tooltip');
    t.innerHTML = `<h4>${s.name} <small>[${KEYS[i]}]</small></h4><div>${describe(s)}</div><div style="color:#a8977a;margin-top:4px">冷卻 ${s.cd} 秒・魔力 ${s.mp}${i === 3 ? `・${GAME.ultLevel} 級解鎖` : ''}</div>`;
    t.classList.remove('hidden');
    const r = el.getBoundingClientRect();
    t.style.left = Math.min(innerWidth - 310, Math.max(6, r.left - 120)) + 'px';
    t.style.top = (r.top - t.offsetHeight - 10) + 'px';
  }
  hideTip() { $('tooltip').classList.add('hidden'); }

  buildItems() {
    const box = $('items'); box.innerHTML = '';
    for (let i = 0; i < 6; i++) { const s = document.createElement('div'); s.className = 'slot'; box.appendChild(s); }
  }

  // ── 商店 ──
  buildShop() {
    const list = $('shopList'); list.innerHTML = '';
    this.shopBtns = [];
    const TIER = { 1: '基礎', 2: '進階（合成）', 3: '神兵（合成）' };
    let lastTier = 0;
    for (const [n, it] of ITEMS.entries()) {
      if (it.tier !== lastTier) { lastTier = it.tier; const h = document.createElement('div'); h.className = 'shop-tier t' + it.tier; h.textContent = TIER[it.tier]; list.appendChild(h); }
      const b = document.createElement('button'); b.className = 'shop-item tier' + it.tier;
      const recipe = it.from ? `<span class="recipe">${it.from.map((c) => `<i data-c="${c}" title="${ITEM_BY_ID[c].name}">${ITEM_BY_ID[c].icon}</i>`).join('<em>＋</em>')}<em>＋${it.cost - it.from.reduce((s2, c) => s2 + ITEM_BY_ID[c].cost, 0)}</em></span>` : '';
      b.innerHTML = `${!this.touch && SHOP_KEYS[n] ? `<span class="hk">${SHOP_KEYS[n]}</span>` : ''}<span class="e">${it.icon}</span><span><b>${it.name}</b><small>${it.desc}</small>${recipe}</span><span class="c">${it.cost}</span>`;
      b.onclick = () => this.buyIndex(n);
      list.appendChild(b); this.shopBtns.push([b, it]);
    }
  }
  buyIndex(n) {
    const it = ITEMS[n]; if (!it) return;
    const g = this.game, p = g.player;
    const plan = g.buyPlan(p, it.id);
    if (g.buy(p, it.id)) { this.sfx.play(plan.consume.length ? 'combine' : 'buy'); if (plan.consume.length) this.toast(`合成 ${it.name}！`, 1.4); this.refreshShop(); }
    else {
      this.sfx.play('deny');
      if (!g.inShop(p)) this.toast('回到泉水附近才能購買（按 B 回城）', 1.4);
      else if (plan.slots > 6) this.toast('裝備欄已滿，點裝備可賣出', 1.4);
      else if (p.gold < plan.cost) this.toast(`金錢不足（還差 ${Math.ceil(plan.cost - p.gold)}）`, 1.2);
    }
  }
  doTeleport() {
    const g = this.game, p = g.player;
    if (this.tpMode) { this.tpMode = false; return; }
    if (!p.alive) return;
    if (p.tpCd > 0) { this.sfx.play('deny'); this.toast(`傳送冷卻中（${Math.ceil(p.tpCd)} 秒）`, 1); return; }
    this.tpMode = true;
    this.toast('點小地圖選擇要傳送的己方箭樓或帥鼎（Esc 取消）', 2.2);
  }
  doRecall() {
    const g = this.game, p = g.player;
    if (p.recall) { g.order({ type: 'stop' }); return; }   // 再按一次取消
    if (!p.alive) return;
    if (g.inShop(p)) { this.toggle('shop', true); return; } // 已在泉水：直接開商店
    if (!g.order({ type: 'recall' })) { this.sfx.play('deny'); this.toast('現在無法回城', 1); }
  }
  refreshShop() {
    const g = this.game, p = g.player, inShop = g.inShop(p);
    $('shopHint').textContent = inShop ? `金錢 ${Math.floor(p.gold)}` : '回到本陣泉水附近才能購買';
    for (const [b, it] of this.shopBtns) {
      const plan = g.buyPlan(p, it.id);
      b.disabled = !inShop || p.gold < plan.cost || plan.slots > 6;
      const c = b.querySelector('.c');
      c.innerHTML = plan.cost < it.cost ? `<s>${it.cost}</s> ${plan.cost}` : `${it.cost}`;
      b.classList.toggle('discount', plan.cost < it.cost);
      // 已擁有的材料打勾
      const left = [...p.items];
      b.querySelectorAll('.recipe i').forEach((el) => { const k = left.indexOf(el.dataset.c); el.classList.toggle('own', k >= 0); if (k >= 0) left.splice(k, 1); });
    }
    const inv = $('shopInv'); inv.innerHTML = '';
    for (let i = 0; i < 6; i++) {
      const s = document.createElement('div'); s.className = 'slot';
      const id = p.items[i];
      if (id) { s.textContent = ITEM_BY_ID[id].icon; s.title = `${ITEM_BY_ID[id].name}（賣出 ${Math.round(ITEM_BY_ID[id].cost * 0.6)}）`; s.onclick = () => { if (g.sell(p, i)) { this.sfx.play('gold'); this.refreshShop(); } }; }
      inv.appendChild(s);
    }
  }
  toggle(id, on) {
    const el = $(id);
    const show = on === undefined ? el.classList.contains('hidden') : on;
    el.classList.toggle('hidden', !show);
    if (id === 'shop' && show) this.refreshShop();
    if (id === 'board' && show) this.refreshBoard();
    return show;
  }

  refreshBoard() {
    const g = this.game;
    let html = '<table class="board"><tr><th></th><th>等級</th><th>擊殺</th><th>陣亡</th><th>助攻</th><th>金錢</th></tr>';
    for (const team of [0, 1]) {
      html += `<tr><td class="team" colspan="6" style="color:${GAME.teams[team].color}">${GAME.teams[team].name}　${g.score[team]} 殺</td></tr>`;
      for (const h of g.units.filter((u) => u.type === 'hero' && u.team === team)) {
        html += `<tr class="${h.isPlayer ? 'me' : ''}"><td class="n">${h.name}${h.isPlayer ? '（你）' : ''}${h.alive ? '' : ` <small style="color:#ff8a7a">復活 ${Math.ceil(h.respawn)}</small>`}</td><td>${h.level}</td><td>${h.kills}</td><td>${h.deaths}</td><td>${h.assists}</td><td>${team === g.player.team ? Math.floor(h.gold) : '?'}</td></tr>`;
      }
    }
    $('boardBody').innerHTML = html + '</table>';
  }

  bindPanels() {
    for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => this.toggle(b.dataset.close, false);
    $('goldBtn').onclick = () => this.toggle('shop');
    $('recallBtn').onclick = () => { this.sfx.unlock(); this.doRecall(); };
    $('tpBtn').onclick = () => { this.sfx.unlock(); this.doTeleport(); };
    $('tTp').onclick = () => { this.sfx.unlock(); this.doTeleport(); };
    $('tRecall').onclick = () => { this.sfx.unlock(); this.doRecall(); };
    $('tShop').onclick = () => { this.sfx.unlock(); this.toggle('shop'); };
    $('boardBtn').onclick = () => this.toggle('board');
    $('menuBtn').onclick = () => this.cb.pause(true);
  }

  // ── 滑鼠與鍵盤 ──
  bindDesktop() {
    const cv = this.r.renderer.domElement;
    this.onCtx = (e) => e.preventDefault();
    this.onDown = (e) => {
      this.sfx.unlock();
      if (this.cb.paused()) return;
      if (e.button === 2) {
        if (this.aiming >= 0) { this.cancelAim(); return; }
        this.rightHeld = true; this.commandAt(e.clientX, e.clientY, true);
      } else if (e.button === 0) {
        if (this.aiming >= 0) { this.releaseAim(); return; }
        // 左鍵點敵人也可以攻擊（方便觸控板）
        const u = this.r.pickUnit(e.clientX, e.clientY);
        if (u) this.commandAt(e.clientX, e.clientY, true);
      }
    };
    this.onUp = (e) => { if (e.button === 2) this.rightHeld = false; };
    this.onMove = (e) => {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY;
      if (this.rightHeld && !this.cb.paused()) {
        const now = performance.now();
        if (!this.lastDrag || now - this.lastDrag > 120) { this.lastDrag = now; this.commandAt(e.clientX, e.clientY, false); }
      }
      if (!this.touch) cv.style.cursor = this.r.pickUnit(e.clientX, e.clientY) ? 'crosshair' : 'default';
    };
    this.onWheel = (e) => { this.r.zoom = Math.max(0.7, Math.min(1.5, this.r.zoom + Math.sign(e.deltaY) * 0.08)); };
    this.onKey = (e) => {
      if (e.target.tagName === 'INPUT') return;
      const k = e.key.toUpperCase();
      if (e.key === 'Escape') {
        if (this.aiming >= 0) { this.cancelAim(); return; }
        if (this.tpMode) { this.tpMode = false; return; }
        for (const id of ['shop', 'board']) if (!$(id).classList.contains('hidden')) { this.toggle(id, false); return; }
        this.cb.pause(!this.cb.paused()); return;
      }
      if (this.cb.paused()) return;
      const i = KEYS.indexOf(k);
      if (i >= 0 && !e.repeat) { this.startAim(i); e.preventDefault(); return; }
      if (k === 'P') this.toggle('shop');
      if (k === 'B' && !e.repeat) this.doRecall();
      if (k === 'T' && !e.repeat) this.doTeleport();
      // 商店開著時：數字鍵 1~9、0、-、= 直接購買對應裝備
      const hk = SHOP_KEYS.indexOf(e.key);
      if (hk >= 0 && !$('shop').classList.contains('hidden')) { e.preventDefault(); this.buyIndex(hk); return; }
      if (k === 'S') this.game.order({ type: 'stop' });
      if (e.key === 'Tab') { e.preventDefault(); this.toggle('board', true); }
      if (e.key === ' ') { this.r.cameraFocus = null; }
    };
    this.onKeyUp = (e) => {
      const i = KEYS.indexOf(e.key.toUpperCase());
      if (i >= 0 && i === this.aiming) this.releaseAim();
      if (e.key === 'Tab') this.toggle('board', false);
    };
    cv.addEventListener('contextmenu', this.onCtx);
    cv.addEventListener('mousedown', this.onDown);
    window.addEventListener('mouseup', this.onUp);
    cv.addEventListener('wheel', this.onWheel, { passive: true });
    window.addEventListener('mousemove', this.onMove);
    window.addEventListener('keydown', this.onKey);
    window.addEventListener('keyup', this.onKeyUp);
    $('minimap').onmousedown = (e) => {
      e.preventDefault(); this.sfx.unlock(); const p = this.miniToWorld(e);
      if (this.tpMode || e.altKey) {
        this.tpMode = false;
        const r = this.game.order({ type: 'teleport', x: p.x, z: p.z });
        if (r === 'cd') this.toast(`傳送冷卻中（${Math.ceil(this.game.player.tpCd)} 秒）`, 1);
        if (r !== true) this.sfx.play('deny');
        return;
      }
      this.game.order({ type: 'move', x: p.x, z: p.z }); this.r.showClick(p.x, p.z);
    };
    $('minimap').oncontextmenu = (e) => e.preventDefault();
  }

  miniToWorld(e) {
    const r = $('minimap').getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width - 0.5) * MAP.size, z: ((e.clientY - r.top) / r.height - 0.5) * MAP.size };
  }

  commandAt(cx, cy, mark) {
    const u = this.r.pickUnit(cx, cy);
    if (u) { this.game.order({ type: 'attack', id: u.id }); if (mark) this.r.showClick(u.x, u.z, true); return; }
    const g = this.r.groundPoint(cx, cy);
    if (g) { this.game.order({ type: 'move', x: g.x, z: g.z }); if (mark) this.r.showClick(g.x, g.z); }
  }

  startAim(i) {
    const g = this.game, p = g.player;
    const ready = g.skillReady(p, i);
    if (ready !== true) { this.sfx.play('deny'); if (ready === 'level') this.toast(`大招 ${GAME.ultLevel} 級解鎖`, 1.2); else if (ready === 'mp') this.toast('魔力不足', 0.8); return; }
    this.aiming = i;
    this.skillEls[i].classList.add('aim');
  }
  aimPoint() { return this.r.groundPoint(this.mouse.x, this.mouse.y) || { x: this.game.player.x, z: this.game.player.z }; }
  releaseAim() {
    const i = this.aiming; if (i < 0) return;
    const p = this.aimPoint();
    this.cancelAim();
    if (!this.game.order({ type: 'cast', i, x: p.x, z: p.z })) this.sfx.play('deny');
  }
  cancelAim() { if (this.aiming >= 0) this.skillEls[this.aiming].classList.remove('aim'); this.aiming = -1; this.r.setIndicator(null); }

  // ── 觸控 ──
  bindTouch() {
    const stick = $('stick'), knob = stick.querySelector('.knob');
    let sid = null, cx = 0, cy = 0;
    const R = 55;
    stick.addEventListener('touchstart', (e) => {
      this.sfx.unlock(); const t = e.changedTouches[0]; sid = t.identifier;
      const r = stick.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; move(t); e.preventDefault();
    }, { passive: false });
    const move = (t) => {
      let dx = t.clientX - cx, dy = t.clientY - cy; const L = Math.hypot(dx, dy);
      if (L > R) { dx *= R / L; dy *= R / L; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      if (L < 8) this.game.order({ type: 'stick', dx: 0, dz: 0 });
      else this.game.order({ type: 'stick', dx: dx / R, dz: dy / R });
    };
    stick.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) if (t.identifier === sid) move(t); e.preventDefault(); }, { passive: false });
    const end = (e) => { for (const t of e.changedTouches) if (t.identifier === sid) { sid = null; knob.style.transform = ''; this.game.order({ type: 'stick', dx: 0, dz: 0 }); } };
    stick.addEventListener('touchend', end); stick.addEventListener('touchcancel', end);

    $('tAttack').addEventListener('touchstart', (e) => {
      e.preventDefault(); this.sfx.unlock();
      const g = this.game, p = g.player;
      const t = g.nearestEnemy(p, p.range + 6, (u) => u.type === 'hero') || g.nearestEnemy(p, p.range + 6);
      if (t) { g.order({ type: 'attack', id: t.id }); this.r.showClick(t.x, t.z, true); }
    }, { passive: false });

    // 技能按鈕：點一下自動瞄準最近的敵方武將；拖曳可以手動瞄準
    const box = $('tskills'); box.innerHTML = '';
    const p = this.game.player;
    this.tskillEls = [];
    p.def.skills.forEach((s, i) => {
      const b = document.createElement('div'); b.className = 'tskill';
      b.appendChild(img(iconUrl(p.def.id, i), s.name.slice(0, 2), ELEMENTS[s.el]));
      b.insertAdjacentHTML('beforeend', '<div class="cd hidden"></div>');
      box.appendChild(b); this.tskillEls.push(b);
      let tid = null, sx = 0, sy = 0, vec = null;
      b.addEventListener('touchstart', (e) => {
        e.preventDefault(); this.sfx.unlock();
        if (this.game.skillReady(p, i) !== true) { this.sfx.play('deny'); return; }
        const t = e.changedTouches[0]; tid = t.identifier; sx = t.clientX; sy = t.clientY; vec = null;
        this.aiming = i; this.touchAim = this.autoAim(s);
      }, { passive: false });
      b.addEventListener('touchmove', (e) => {
        for (const t of e.changedTouches) if (t.identifier === tid) {
          const dx = t.clientX - sx, dy = t.clientY - sy, L = Math.hypot(dx, dy);
          if (L > 14) {
            const range = s.range || s.dist || s.len || s.r || 6;
            const k = Math.min(1, L / 90) * range;
            vec = { x: p.x + dx / L * k, z: p.z + dy / L * k };
            this.touchAim = vec;
          }
        }
        e.preventDefault();
      }, { passive: false });
      const fin = (e) => {
        for (const t of e.changedTouches) if (t.identifier === tid) {
          tid = null;
          const aim = this.touchAim || this.autoAim(s);
          this.aiming = -1; this.touchAim = null; this.r.setIndicator(null);
          if (!this.game.order({ type: 'cast', i, x: aim.x, z: aim.z })) this.sfx.play('deny');
        }
      };
      b.addEventListener('touchend', fin); b.addEventListener('touchcancel', fin);
    });
    this.layoutTouch();
    this.onResize = () => this.layoutTouch();
    window.addEventListener('resize', this.onResize);
  }
  layoutTouch() {
    if (!this.tskillEls) return;
    const a = $('tAttack').getBoundingClientRect();
    const cx = a.left + a.width / 2, cy = a.top + a.height / 2, R = a.width / 2 + 52;
    const angles = [180, 145, 110, 75];
    this.tskillEls.forEach((b, i) => {
      const t = angles[i] * Math.PI / 180;
      b.style.left = (cx + Math.cos(t) * R - 32) + 'px';
      b.style.top = (cy - Math.sin(t) * R - 32) + 'px';
    });
    // 回城、商店：技能弧上方、靠右（避開左下搖桿）
    const top = cy - Math.sin(110 * Math.PI / 180) * R - 32 - 70;
    $('tShop').style.left = (a.right - 56) + 'px'; $('tShop').style.top = top + 'px';
    $('tRecall').style.left = (a.right - 120) + 'px'; $('tRecall').style.top = top + 'px';
    $('tTp').style.left = (a.right - 184) + 'px'; $('tTp').style.top = top + 'px';
  }
  autoAim(s) {
    const g = this.game, p = g.player;
    const range = (s.range || s.dist || s.len || s.r || 6) * 1.25;
    const t = g.nearestEnemy(p, range, (u) => u.type === 'hero') || g.nearestEnemy(p, range, (u) => u.type !== 'tower' && u.type !== 'core');
    if (t) return { x: t.x, z: t.z };
    return { x: p.x + Math.sin(p.face) * 6, z: p.z + Math.cos(p.face) * 6 };
  }

  // ── 浮動字、公告 ──
  toast(msg, sec = 2) {
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(this.toastT); this.toastT = setTimeout(() => t.classList.remove('show'), sec * 1000);
  }
  feed(html) {
    const f = $('feed'); const d = document.createElement('div'); d.innerHTML = html; f.prepend(d);
    while (f.children.length > 5) f.lastChild.remove();
    setTimeout(() => d.remove(), 6000);
  }
  floatText(x, z, text, cls) {
    if (document.querySelectorAll('.dmg').length > 40) return;
    const p = this.r.project(x, 3.2, z); if (!p.vis) return;
    const d = document.createElement('div'); d.className = `dmg ${cls}`; d.textContent = text;
    d.style.left = (p.x + (Math.random() - 0.5) * 24) + 'px'; d.style.top = p.y + 'px';
    document.body.appendChild(d); setTimeout(() => d.remove(), 900);
  }

  // 處理遊戲事件（音效、公告、浮動數字）
  consume(events) {
    const g = this.game, me = g.player;
    const near = (x, z) => { const d = Math.hypot(x - me.x, z - me.z); return Math.max(0, 1 - d / 45); };
    const pan = (x) => Math.max(-1, Math.min(1, (x - me.x) / 22));
    const S = (name, x, z, el, opt, mul = 1) => this.sfx.play(name, near(x, z) * mul, el, pan(x), opt);
    for (const e of events) {
      switch (e.type) {
        case 'dmg':
          if (e.byPlayer || e.toPlayer) this.floatText(e.x, e.z, e.v, e.toPlayer ? 'me' : e.kind);
          if (e.toPlayer && e.v > 25) this.sfx.play('hurt', 0.8);
          if (Math.hypot(e.x - me.x, e.z - me.z) < 14) this.lastCombat = g.time;
          break;
        case 'heal': if (Math.hypot(e.x - me.x, e.z - me.z) < 4 && e.v > 20) this.floatText(e.x, e.z, '+' + e.v, 'heal'); break;
        case 'attack': {
          const mul = e.isPlayer ? 1 : 0.5;
          S(e.utype === 'tower' || e.utype === 'core' ? 'tower' : e.melee ? 'swing' : 'arrow', e.x, e.z, null, {}, mul);
          if (e.melee && e.utype === 'hero') S('clang', e.x, e.z, null, {}, mul * 0.8);
          else if (e.melee) S('hit', e.x, e.z, null, {}, mul * 0.6);
          break;
        }
        case 'cast':
          if (e.i === 3) S('ult', e.x, e.z, e.el, { mine: e.isPlayer }, e.isPlayer ? 1.2 : 1);
          else S('cast', e.x, e.z, e.el);
          break;
        case 'fx':
          if (e.fx === 'burst') S('impact', e.x, e.z, e.el, { big: e.r >= 5 || e.shake, soft: e.soft });
          else if (e.fx === 'lineHit') S('impact', e.x, e.z, e.el, { big: true });
          else if (e.fx === 'bolt') S('zap', e.x2, e.z2, e.el);
          else if (e.fx === 'blink') S('blink', e.x, e.z, e.el);
          else if (e.fx === 'stun') S('stun', e.x, e.z);
          else if (e.fx === 'slash') S('slashHit', e.x, e.z, e.el);
          break;
        case 'death':
          if (e.utype === 'hero') this.sfx.play('death', near(e.x, e.z) + 0.2, null, pan(e.x));
          else if (e.utype === 'melee' || e.utype === 'archer') this.sfx.play('creepDeath', near(e.x, e.z));
          else if (e.utype === 'neutral') { if (e.epic) this.sfx.play('roar', 1, null, pan(e.x), { big: true }); else S('creepDeath', e.x, e.z, null, {}, 1.3); }
          break;
        case 'camp':
          if (e.epic) { this.feed('<span class="n">夔牛</span> 出現在上路河道的雷澤！'); this.sfx.play('roar', Math.max(0.35, near(e.x, e.z)), null, pan(e.x)); }
          break;
        case 'jungle': {
          const B = JUNGLE.buffs[e.kind];
          if (e.kind === 'kui') {
            this.feed(`${e.isPlayerTeam ? '<span class="a">我方</span>' : '<span class="b">敵方</span>'}擊殺了 <span class="n">夔牛</span>，全隊獲得「${B.name}」`);
            this.toast(e.isPlayerTeam ? `擊殺夔牛！全隊獲得「${B.name}」` : `敵方擊殺了夔牛`, 2.2);
            if (e.isPlayerTeam) this.sfx.play('buff', 1, 'thunder');
          } else if (e.isPlayer) { this.toast(`${B.icon} 獲得「${B.name}」`, 1.8); this.feed(`<span class="n">${B.name}</span>：${B.desc}（${B.dur} 秒）`); this.sfx.play('buff', 1, e.kind === 'tiger' ? 'fire' : 'wind'); }
          break;
        }
        case 'kill': {
          const a = e.killerTeam === me.team ? 'a' : 'b';
          this.feed(`<span class="${a}">${e.killer}</span> 擊倒了 <span class="${a === 'a' ? 'b' : 'a'}">${e.victim}</span>`);
          if (e.byPlayer) { this.sfx.play('kill'); this.toast(`你擊倒了 ${e.victim}！`, 1.6); }
          if (e.ofPlayer) this.toast(`你被 ${e.killer} 擊倒了`, 2);
          break;
        }
        case 'tower': {
          const mine = e.team === me.team;
          const laneName = { top: '上路', mid: '中路', bot: '下路' }[e.lane];
          this.feed(`${mine ? '<span class="b">我方</span>' : '<span class="a">敵方</span>'}${laneName}${e.tier === 1 ? '外' : '內'}箭樓被摧毀`);
          this.sfx.play('towerDown', 1, null, pan(e.x ?? me.x));
          if (!mine) this.toast(`摧毀敵方${laneName}箭樓！`, 1.8);
          break;
        }
        case 'level': if (e.isPlayer) { this.sfx.play('level'); if (e.level === GAME.ultLevel) this.toast('大招已解鎖！按 R 施放', 2); } break;
        case 'respawn': if (e.isPlayer) this.toast('重返戰場', 1.2); break;
        case 'combine': if (!e.isPlayer && near(e.x, e.z) > 0.3) S('combine', e.x, e.z, null, {}, 0.5); break;
        case 'recall':
          if (e.isPlayer) {
            if (e.state === 'start') this.sfx.play('recallStart', 1);
            if (e.state === 'cancel') { this.sfx.play('recallCancel', 1); this.toast(e.kind === 'tp' ? '傳送被打斷' : '回城被打斷', 1); }
            if (e.state === 'done') { this.sfx.play('recallDone', 1); if (e.kind !== 'tp') this.toggle('shop', true); }
          } else if (e.state === 'done' && Math.hypot(e.fromX - me.x, e.fromZ - me.z) < 30) S('recallDone', e.fromX, e.fromZ, null, {}, 0.6);
          break;
      }
    }
  }

  // ── 每幀更新 ──
  update() {
    const g = this.game, p = g.player;
    // 配樂強度：附近剛交戰、血量低、比賽後段都會更激昂
    const fight = this.lastCombat !== undefined && g.time - this.lastCombat < 5 ? 0.85 : 0.25;
    this.sfx.setIntensity(fight + Math.min(0.2, g.time / 1800) + (p.hp / p.maxHp < 0.3 && p.alive ? 0.15 : 0));
    const rb = $('recallBar');
    rb.classList.toggle('hidden', !p.recall);
    if (p.recall) { const D = p.recall.dur; rb.querySelector('span').textContent = p.recall.kind === 'tp' ? '傳送中' : '回城中'; rb.classList.toggle('tp', p.recall.kind === 'tp'); rb.querySelector('.fill').style.width = (p.recall.t / D * 100) + '%'; rb.querySelector('b').textContent = Math.max(0, D - p.recall.t).toFixed(1); }
    for (const id of ['tpBtn', 'tTp']) { const el = $(id); el.classList.toggle('active', !!this.tpMode); el.classList.toggle('cooling', p.tpCd > 0); el.dataset.cd = p.tpCd > 0 ? Math.ceil(p.tpCd) : ''; }
    $('minimap').classList.toggle('tp-pick', !!this.tpMode);
    $('recallBtn').classList.toggle('active', !!p.recall); $('tRecall').classList.toggle('active', !!p.recall);
    $('s0').textContent = g.score[0]; $('s1').textContent = g.score[1];
    $('clock').textContent = fmtTime(g.time);
    $('hpFill').style.transform = `scaleX(${Math.max(0, p.hp / p.maxHp)})`;
    $('mpFill').style.transform = `scaleX(${Math.max(0, p.mp / p.maxMp)})`;
    $('hpTxt').textContent = `${Math.ceil(p.hp)} / ${Math.round(p.maxHp)}`;
    $('mpTxt').textContent = `${Math.floor(p.mp)} / ${Math.round(p.maxMp)}`;
    const lo = XP_TABLE[p.level], hi = XP_TABLE[p.level + 1] || lo + 1;
    $('xpFill').style.transform = `scaleX(${p.level >= GAME.maxLevel ? 1 : Math.min(1, (p.xp - lo) / (hi - lo))})`;
    $('meLv').textContent = p.level;
    const gold = Math.floor(p.gold);
    if (gold !== this.lastGold) { $('gold').textContent = gold; if (gold - this.lastGold >= 15 && this.lastGold) { this.sfx.play('gold'); this.floatText(p.x, p.z, `+${gold - this.lastGold}`, 'gold'); } this.lastGold = gold; }
    const upd = (el, i) => {
      const s = p.def.skills[i], cd = p.cds[i], ready = g.skillReady(p, i);
      el.classList.toggle('locked', ready === 'level');
      el.classList.toggle('nomp', ready === 'mp');
      const c = el.querySelector('.cd');
      if (cd > 0) { c.classList.remove('hidden'); c.textContent = cd >= 1 ? Math.ceil(cd) : cd.toFixed(1); } else c.classList.add('hidden');
    };
    this.skillEls.forEach(upd);
    if (this.tskillEls) this.tskillEls.forEach(upd);
    const slots = $('items').children;
    for (let i = 0; i < 6; i++) { const id = p.items[i]; slots[i].textContent = id ? ITEM_BY_ID[id].icon : ''; slots[i].title = id ? ITEM_BY_ID[id].name : ''; }
    // 野怪增益
    const jb = p.alive ? p.buffs.filter((b) => b.jg) : [];
    const sig = jb.map((b) => b.jg + Math.ceil(b.t)).join();
    if (sig !== this.jbSig) {
      this.jbSig = sig;
      $('jbuffs').innerHTML = jb.map((b) => { const B = JUNGLE.buffs[b.jg]; return `<div class="jbuff" style="--c:${B.color}" title="${B.name}：${B.desc}">${B.icon}<b>${Math.ceil(b.t)}</b></div>`; }).join('');
    }
    $('dead').classList.toggle('hidden', p.alive);
    if (!p.alive) $('deadT').textContent = Math.ceil(p.respawn);
    if (!$('shop').classList.contains('hidden') && (this.shopTick = (this.shopTick || 0) + 1) % 15 === 0) this.refreshShop();
    if (!$('board').classList.contains('hidden') && (this.boardTick = (this.boardTick || 0) + 1) % 20 === 0) this.refreshBoard();
    // 技能範圍提示
    if (this.aiming >= 0) this.r.setIndicator(p.def.skills[this.aiming], this.touchAim || this.aimPoint());
    this.drawMini();
  }

  makeMiniBg() {
    const c = document.createElement('canvas'); c.width = c.height = 220;
    const g = c.getContext('2d');
    g.drawImage(this.r.mapCanvas, 0, 0, 220, 220);
    g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(0, 0, 220, 220);
    return c;
  }
  drawMini() {
    const g = this.mini, game = this.game, W = 220, me = game.player;
    const P = (v) => (v / MAP.size + 0.5) * W;
    g.drawImage(this.miniBg, 0, 0);
    // 野怪營地：活著畫圖示，打掉了畫灰圈；夔牛另外標重生倒數
    for (const c of game.camps) {
      const x = P(c.x), y = P(c.z), big = c.epic ? 7 : c.def.units.length === 1 ? 5 : 3.5;
      const col = c.epic ? '#8fd8ff' : c.kind === 'tiger' ? '#ff7a3a' : c.kind === 'crane' ? '#46c8ff' : '#f0c070';
      g.beginPath(); g.arc(x, y, big, 0, 7);
      if (c.alive) { g.fillStyle = col; g.fill(); g.strokeStyle = '#1a1008'; g.lineWidth = 1.5; g.stroke(); }
      else { g.strokeStyle = 'rgba(220,210,190,0.45)'; g.lineWidth = 1; g.stroke(); }
      if (c.epic && !c.alive) { g.font = 'bold 10px sans-serif'; g.fillStyle = '#bfe8ff'; g.textAlign = 'center'; g.fillText(Math.ceil(c.timer), x, y + 3.5); }
    }
    for (const u of game.units) {
      if (!u.alive || u.team === 2) continue;
      if (u.team !== me.team && game.isInvis(u)) continue;
      const col = u.team === 0 ? GAME.teams[0].color : GAME.teams[1].color;
      const x = P(u.x), y = P(u.z);
      if (u.type === 'tower') { g.fillStyle = col; g.fillRect(x - 4, y - 4, 8, 8); g.strokeStyle = '#000'; g.strokeRect(x - 4, y - 4, 8, 8); }
      else if (u.type === 'core') { g.fillStyle = col; g.beginPath(); g.arc(x, y, 7, 0, 7); g.fill(); g.strokeStyle = '#000'; g.stroke(); }
      else if (u.type === 'hero') {
        g.fillStyle = u.isPlayer ? '#7dff9a' : col; g.beginPath(); g.arc(x, y, u.isPlayer ? 5.5 : 4.5, 0, 7); g.fill();
        g.strokeStyle = u.team === me.team ? '#fff' : '#300'; g.lineWidth = 1.5; g.stroke();
      } else { g.fillStyle = col; g.fillRect(x - 1.5, y - 1.5, 3, 3); }
    }
    if (this.tpMode) {
      const pulse = 7 + Math.sin(performance.now() / 150) * 2;
      for (const u of game.units) if (u.alive && (u.type === 'tower' || u.type === 'core') && u.team === me.team) {
        g.strokeStyle = '#ffd35a'; g.lineWidth = 2; g.beginPath(); g.arc(P(u.x), P(u.z), pulse + (u.type === 'core' ? 3 : 0), 0, 7); g.stroke();
      }
    }
    if (me.recall && me.recall.kind === 'tp') { g.strokeStyle = '#ffb85a'; g.lineWidth = 2; g.beginPath(); g.moveTo(P(me.x), P(me.z)); g.lineTo(P(me.recall.dest.x), P(me.recall.dest.z)); g.stroke(); }
    // 視野框
    const c = this.r.camTarget;
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1;
    const vw = 32 * this.r.zoom, vh = 22 * this.r.zoom;
    g.strokeRect(P(c.x - vw), P(c.z - vh * 1.1), (vw * 2) / MAP.size * W, (vh * 1.9) / MAP.size * W);
  }
}

const SHOP_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];

export function helpHtml(touch) {
  return touch
    ? `<table><tr><td>移動</td><td>拖曳左下角搖桿</td></tr><tr><td>攻擊</td><td>點「攻」自動鎖定最近的敵人</td></tr><tr><td>技能</td><td>點一下自動瞄準；拖曳可以手動瞄準方向</td></tr><tr><td>回城</td><td>點「回城」，站著引導 5 秒傳回泉水；移動、攻擊、施法或受傷會打斷</td></tr><tr><td>傳送</td><td>點「傳送」再點小地圖上的己方箭樓或帥鼎，引導 3.5 秒後傳過去（冷卻 50 秒）</td></tr><tr><td>打野</td><td>兩路之間的樹林裡有野怪營地，點野怪攻擊；打赤焰虎得「虎威」、打青鸞得「鸞息」，河道雷澤的夔牛讓全隊獲得「天命所歸」</td></tr><tr><td>商店</td><td>點「商店」或金錢（在泉水附近才能買）；進階裝備可用材料合成，只需補差價</td></tr></table><p>推倒三路箭樓後，打爆敵方帥鼎即獲勝。外箭樓倒了內箭樓才能被攻擊；任一路內箭樓倒了，帥鼎才會失去保護。</p>`
    : `<table><tr><td>移動</td><td>右鍵點地面（按住可持續移動）</td></tr><tr><td>攻擊</td><td>右鍵點敵人</td></tr><tr><td>技能</td><td>按住 Q W E R 瞄準，放開施放；右鍵取消</td></tr><tr><td>回城</td><td>B：站著引導 5 秒傳回泉水，移動、攻擊、施法或受傷會打斷；再按一次取消</td></tr><tr><td>傳送</td><td>T 後點小地圖（或 Alt＋點小地圖）：傳到最近的己方箭樓或帥鼎，引導 3.5 秒、冷卻 50 秒</td></tr><tr><td>打野</td><td>右鍵點野怪攻擊。山賊營、狼穴給金錢經驗；赤焰虎給「虎威」（攻擊、吸血、緩速）、青鸞給「鸞息」（冷卻、回魔）；3 分鐘後河道雷澤出現夔牛，擊殺後全隊獲得「天命所歸」。野怪被拉太遠會回營補滿血</td></tr><tr><td>商店</td><td>P 或點金錢；商店開著時按 1～9、0、-、= 直接購買；背包裡的材料會自動合成成進階裝備，只需補差價</td></tr><tr><td>戰況</td><td>按住 Tab</td></tr><tr><td>停止</td><td>S</td></tr><tr><td>縮放</td><td>滑鼠滾輪</td></tr><tr><td>暫停</td><td>Esc</td></tr></table><p>推倒三路箭樓後，打爆敵方帥鼎即獲勝。外箭樓倒了內箭樓才能被攻擊；任一路內箭樓倒了，帥鼎才會失去保護。小地圖可以點擊移動。</p>`;
}

// ── 排位積分與戰績 ─────────────────────────────────
const sign = (v) => (v > 0 ? `+${v}` : `${v}`);
const rankProgress = (pts) => { const r = rankOf(pts); return r.next ? (pts - r.min) / (r.next.min - r.min) : 1; };
const heroName = (id) => (HEROES.find((h) => h.id === id) || { name: id }).name;
const fmtDur = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const fmtDate = (t) => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

// 結算畫面內容（積分變化、官階、本場數據）
export function endHtml(res, p) {
  const r = res.rankAfter, e = res.entry;
  const items = e.items.map((id) => `<span title="${ITEM_BY_ID[id].name}">${ITEM_BY_ID[id].icon}</span>`).join('');
  return `<div class="end-rank" style="--rc:${r.color}">
      <div class="rk-badge"><span id="endRankName">${res.rankBefore.name}</span></div>
      <div class="rk-pts"><b id="endPts">${res.before}</b> 分 <span class="delta ${res.delta >= 0 ? 'up' : 'down'}">${sign(res.delta)}</span></div>
      <div class="rk-bar"><i id="endBar" style="width:${rankProgress(res.before) * 100}%"></i></div>
      <div class="rk-next">${r.next ? `距離「${r.next.name}」還差 ${r.next.min - res.after} 分` : '已達最高官階'}${res.up ? `・晉升保護 ${res.protect} 場` : ''}</div>
      <div id="endRankUp" class="rk-up hidden">${res.up ? `晉升為「${r.name}」！` : res.down ? `降為「${r.name}」` : ''}</div>
      <ul class="rk-parts">${res.parts.map(([n, v]) => `<li><span>${n}</span><b class="${v >= 0 ? 'up' : 'down'}">${sign(v)}</b></li>`).join('')}</ul>
    </div>
    <div class="end-grid">
      <div><small>武將</small><b>${p.name}</b></div><div><small>等級</small><b>${e.level}</b></div>
      <div><small>擊殺／陣亡／助攻</small><b>${e.k} / ${e.d} / ${e.a}</b></div><div><small>補刀（含野怪）</small><b>${e.cs}</b></div>
      <div><small>對武將傷害</small><b>${e.heroDmg.toLocaleString()}</b></div><div><small>經濟（金錢＋裝備）</small><b>${e.gold.toLocaleString()}</b></div>
      <div class="wide"><small>裝備</small><b class="end-items">${items || '—'}</b></div>
    </div>${progressHtml(res.progress)}`;
}

function progressHtml(pr) {
  if (!pr || (!pr.quests.length && !pr.ach.length)) return '';
  const q = pr.quests.map((x) => `<li>📜 完成每日任務「${x.name}」<b class="up">+${x.reward}</b></li>`).join('')
    + (pr.allBonus ? `<li>🎁 今日任務全部完成<b class="up">+${pr.allBonus}</b></li>` : '');
  const a = pr.ach.map((x) => `<li class="ach-new"><span class="ai">${x.icon}</span>解鎖成就「${x.name}」<small>${x.desc}</small></li>`).join('');
  return `<ul class="end-prog">${q}${a}</ul>`;
}
const untilMidnight = () => { const n = new Date(), m = new Date(n); m.setHours(24, 0, 0, 0); const s = Math.round((m - n) / 1000); return `${Math.floor(s / 3600)} 小時 ${Math.floor(s % 3600 / 60)} 分`; };

export class RecordPanel {
  constructor(record, progress) {
    this.rec = record; this.prog = progress;
    $('questBtn').onclick = () => { this.renderQuests(); $('quests').classList.remove('hidden'); };
    $('questsClose').onclick = () => $('quests').classList.add('hidden');
    $('rankBtn').onclick = () => { this.render(); $('record').classList.remove('hidden'); };
    $('recordClose').onclick = () => $('record').classList.add('hidden');
  }
  refreshBadge(note = '') {
    const r = rankOf(this.rec.pts);
    $('rankBtn').style.setProperty('--rc', r.color);
    const t = this.prog.title;
    $('rankBtn').innerHTML = `<i></i><span>${r.name}</span>${t ? `<small class="title">「${t.name}」</small>` : ''}<b>${this.rec.pts} 分</b><em>戰績</em>`;
    $('rankNote').textContent = note;
    const D = this.prog.daily(), done = D.quests.filter((q) => q.done).length;
    $('questBtn').innerHTML = `📜 每日任務 <b>${done}/${D.quests.length}</b>${done < D.quests.length ? '<i class="dot"></i>' : ''}`;
  }
  // 結算畫面：分數從舊值數到新值、進度條跟著跑，晉升時亮起
  animateEnd(res, sfx) {
    const t0 = performance.now(), D = 1400;
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / D), e = 1 - (1 - k) ** 3;
      const v = Math.round(res.before + (res.after - res.before) * e);
      const el = $('endPts'); if (!el) return;
      el.textContent = v;
      $('endBar').style.width = `${rankProgress(v) * 100}%`;
      $('endRankName').textContent = rankOf(v).name;
      if (k < 1) requestAnimationFrame(tick);
      else if (res.up || res.down) { $('endRankUp').classList.remove('hidden'); if (res.up) { sfx.play('level'); $('end').querySelector('.end-rank').classList.add('promoted'); } }
    };
    requestAnimationFrame(tick);
  }
  renderQuests() {
    const P = this.prog, D = P.daily(), list = P.achList();
    const n = list.filter((a) => a.unlocked).length, cur = P.title;
    const qs = D.quests.map((q, i) => `<div class="quest ${q.done ? 'done' : ''}">
        <div class="qn">${q.done ? '✅' : '📜'} ${P.questName(q)}</div>
        <div class="qbar"><i style="width:${q.prog / q.need * 100}%"></i></div>
        <div class="qm"><span>${q.prog.toLocaleString()} / ${q.need.toLocaleString()}</span><b>+${P.questReward(q)} 積分</b>
          ${!q.done && D.rerolls > 0 ? `<button class="qre" data-i="${i}" title="換一題（今天剩 ${D.rerolls} 次）">換一題</button>` : ''}</div></div>`).join('');
    const achs = list.map((a) => `<div class="ach ${a.unlocked ? 'on' : ''} ${cur && cur.id === a.id ? 'worn' : ''}">
        <div class="ai">${a.icon}</div><div class="at"><b>${a.name}</b><small>${a.desc}</small>
        ${a.unlocked ? `<small class="ad">${new Date(a.unlocked).toLocaleDateString()} 解鎖</small>` : `<div class="qbar"><i style="width:${a.value / a.need * 100}%"></i></div><small class="ad">${a.value.toLocaleString()} / ${a.need.toLocaleString()}</small>`}</div>
        ${a.unlocked ? `<button class="wear" data-id="${a.id}">${cur && cur.id === a.id ? '卸下稱號' : '設為稱號'}</button>` : ''}</div>`).join('');
    $('questsBody').innerHTML = `
      <h3>每日任務 <small>（${untilMidnight()}後更新；全部完成再加 ${DAILY.allBonus} 積分${D.bonus ? '，今天已領取 ✅' : ''}）</small></h3>
      <div class="quests">${qs}</div>
      <h3>成就 <small>${n} / ${list.length}・解鎖的成就可以設為稱號，顯示在官階旁邊</small></h3>
      <div class="achs">${achs}</div>`;
    for (const b of $('questsBody').querySelectorAll('.qre')) b.onclick = () => { P.reroll(+b.dataset.i); this.renderQuests(); };
    for (const b of $('questsBody').querySelectorAll('.wear')) b.onclick = () => { P.setTitle(cur && cur.id === b.dataset.id ? null : b.dataset.id); this.renderQuests(); this.refreshBadge($('rankNote').textContent); };
  }
  render() {
    const R = this.rec, st = R.stats(), r = rankOf(R.pts);
    const ladder = RANKS.map((k, i) => `<li class="${i === r.i ? 'on' : i < r.i ? 'past' : ''}" style="--rc:${k.color}"><span>${k.name}</span><small>${k.min}</small></li>`).join('');
    const heroes = st.heroes.slice(0, 8).map((s) => `<tr><td class="hn"><img src="${portraitUrl(s.hero)}" alt="">${s.name}</td><td>${s.n}</td><td>${Math.round(s.w / s.n * 100)}%</td><td>${(s.k / s.n).toFixed(1)} / ${(s.d / s.n).toFixed(1)} / ${(s.a / s.n).toFixed(1)}</td></tr>`).join('');
    const games = R.games.slice(0, 30).map((g) => `<tr class="${g.quit ? 'q' : g.win ? 'w' : 'l'}"><td>${fmtDate(g.t)}</td><td class="hn"><img src="${portraitUrl(g.hero)}" alt="">${heroName(g.hero)}</td>
      <td class="res">${g.quit ? '逃跑' : g.win ? '勝' : '敗'}</td><td>${DIFFICULTY[g.diff] ? DIFFICULTY[g.diff].name : ''}</td><td>${g.quit ? '—' : `${g.k}/${g.d}/${g.a}`}</td><td>${g.quit ? '—' : fmtDur(g.dur)}</td>
      <td class="${g.delta >= 0 ? 'up' : 'down'}">${sign(g.delta)}</td><td>${g.pts}</td></tr>`).join('');
    $('recordBody').innerHTML = `
      <div class="rec-top" style="--rc:${r.color}">
        <div class="rec-rank"><span>${r.name}</span><b>${R.pts} 分</b>
          <div class="rk-bar"><i style="width:${rankProgress(R.pts) * 100}%"></i></div>
          <small>${r.next ? `距離「${r.next.name}」還差 ${r.next.min - R.pts} 分` : '已達最高官階'}</small></div>
        <div class="rec-sum">
          <div><small>場數</small><b>${st.n}</b></div><div><small>勝率</small><b>${st.n ? Math.round(st.rate * 100) + '%' : '—'}</b></div>
          <div><small>最高積分</small><b>${st.peak}</b></div><div><small>目前連勝</small><b>${st.streak}</b></div>
        </div>
      </div>
      <ol class="ladder">${ladder}</ol>
      <p class="rec-rule">勝場 簡單 +${RANKED.win.easy}／普通 +${RANKED.win.normal}／困難 +${RANKED.win.hard}；敗場 簡單 −${RANKED.lose.easy}／普通 −${RANKED.lose.normal}／困難 −${RANKED.lose.hard}。個人表現（擊殺、助攻、陣亡）另外加減，${RANKED.streakFrom} 連勝起每場多 +${RANKED.streakBonus}。升階後 ${RANKED.protect} 場內輸了不會掉階。中途離開算逃跑，再扣 ${RANKED.quit} 分。紀錄只存在這台裝置的瀏覽器裡。</p>
      ${st.n ? `<h3>常用武將</h3><table class="rec-table"><tr><th>武將</th><th>場數</th><th>勝率</th><th>平均 K / D / A</th></tr>${heroes}</table>
      <h3>最近 ${Math.min(30, R.games.length)} 場</h3><div class="rec-scroll"><table class="rec-table"><tr><th>時間</th><th>武將</th><th>結果</th><th>難度</th><th>K/D/A</th><th>時長</th><th>積分</th><th>累計</th></tr>${games}</table></div>
      <button id="recClear" class="btn rec-clear">清除所有戰績</button>` : '<p class="rec-empty">還沒有任何戰績，出陣打一場吧！</p>'}`;
    const c = $('recClear');
    if (c) c.onclick = () => { if (confirm('確定要清除所有戰績與積分嗎？清除後無法復原。')) { R.clear(); this.render(); this.refreshBadge(); } };
  }
}

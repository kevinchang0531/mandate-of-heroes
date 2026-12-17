// 進入點：選將 → 開局 → 遊戲迴圈 → 結算
import { Game } from './game.js';
import { Renderer } from './render.js';
import { SelectScreen, Hud, helpHtml, RecordPanel, endHtml } from './ui.js';
import { Record, rankOf } from './record.js';
import { Progress } from './progress.js';
import { Sfx } from './audio.js';
import { GAME, ITEMS } from './config.js';

const $ = (id) => document.getElementById(id);
const sfx = new Sfx();
let game = null, renderer = null, hud = null, paused = false, raf = 0, last = 0, acc = 0;
const STEP = 1 / 30;
const lowSpec = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4;
// 畫質：localStorage moh-quality = high / low；沒設定時依裝置自動判斷
const quality = localStorage.getItem('moh-quality') || (lowSpec ? 'low' : 'high');

function hasWebGL() { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } }

const record = new Record();
const progress = new Progress();
const abandoned = record.settleAbandoned(); // 上次對局沒打完（關掉或重新整理）→ 記一場逃跑
if (abandoned) progress.onMatch({ quit: true }, { streak: 0, peak: abandoned.after });
const recordPanel = new RecordPanel(record, progress);
const select = new SelectScreen((heroId, diff) => { sfx.unlock(); sfx.play('click'); start(heroId, diff); });
$('loading').classList.add('hidden');
recordPanel.refreshBadge(abandoned ? `上一場未打完，記為逃跑 ${abandoned.delta} 分` : '');
if (!hasWebGL()) $('nowebgl').classList.remove('hidden');

function start(heroId, diff) {
  stop();
  select.hide();
  $('end').classList.add('hidden');
  game = new Game({ playerHero: heroId, difficulty: diff });
  record.begin(heroId, diff);
  if (!renderer) renderer = new Renderer($('view'), game, { quality });
  else resetRenderer();
  renderer.game = game;
  hud = new Hud(game, renderer, sfx, { pause: setPause, paused: () => paused });
  paused = false; $('menu').classList.add('hidden');
  last = performance.now(); acc = 0;
  raf = requestAnimationFrame(loop);
  window.__game = game; window.__renderer = renderer; window.__sfx = sfx; window.__record = record; // 方便除錯
}

function resetRenderer() {
  for (const m of renderer.meshes.values()) renderer.scene.remove(m);
  for (const m of renderer.projMeshes.values()) renderer.scene.remove(m);
  for (const m of renderer.zoneMeshes.values()) renderer.scene.remove(m);
  for (const f of renderer.fx) renderer.scene.remove(f.obj);
  renderer.meshes.clear(); renderer.projMeshes.clear(); renderer.zoneMeshes.clear(); renderer.fx = [];
}

function stop() {
  cancelAnimationFrame(raf);
  if (hud) { hud.destroy(); hud = null; }
}

function loop(now) {
  raf = requestAnimationFrame(loop);
  let dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!paused && game.winner === null) {
    acc += dt;
    while (acc >= STEP) { game.step(STEP); acc -= STEP; }
  }
  const ev = game.events; game.events = [];
  renderer.consumeEvents(ev);
  hud.consume(ev);
  renderer.update(paused ? 0 : dt);
  hud.update();
  if (game.winner !== null && !game.ended) finish();
}

function finish() {
  game.ended = true;
  const win = game.winner === game.player.team;
  sfx.play(win ? 'win' : 'lose');
  const res = settle(win, false);
  const destroyed = game.units.find((u) => u.type === 'core' && !u.alive);
  if (destroyed) renderer.cameraFocus = destroyed;
  setTimeout(() => {
    const p = game.player;
    $('endTitle').textContent = win ? '勝利' : '敗北';
    $('endTitle').className = win ? '' : 'lose';
    $('endSub').textContent = `${win ? '天命所歸' : '帥鼎已傾'}・${GAME.teams[0].name} ${game.score[0]} : ${game.score[1]} ${GAME.teams[1].name}・${fmt(game.time)}`;
    $('endStats').innerHTML = endHtml(res, p);
    $('end').classList.remove('hidden');
    recordPanel.animateEnd(res, sfx);
    if (res.progress.ach.length) setTimeout(() => sfx.play('combine', 1), 1600);
  }, 2500);
}
// 把這場寫進戰績並算積分
function settle(win, quit) {
  const p = game.player;
  const cost = Object.fromEntries(ITEMS.map((i) => [i.id, i.cost]));
  const m = { hero: p.def.id, role: p.role, diff: game.diffKey, win, quit, k: p.kills, d: p.deaths, a: p.assists, level: p.level, cs: p.cs || 0,
    heroDmg: p.heroDmg || 0, gold: p.gold + p.items.reduce((s, id) => s + cost[id], 0), dur: game.time, score: [...game.score], items: [...p.items], tally: { ...p.tally } };
  const res = record.finish(m);
  // 成就與每日任務；任務獎勵的積分併入這場的積分變化
  const pr = progress.onMatch(m, { streak: res.streak, peak: res.after });
  if (pr.bonusPts) {
    const after = record.bonus(pr.bonusPts);
    res.parts.push([pr.allBonus ? '每日任務（含全勤獎勵）' : '每日任務', pr.bonusPts]);
    res.after = after; res.delta = after - res.before; res.rankAfter = rankOf(after);
    res.up = res.rankAfter.i > res.rankBefore.i; res.down = res.rankAfter.i < res.rankBefore.i;
    pr.ach.push(...progress.notePeak(after));
  }
  res.progress = pr;
  return res;
}
const fmt = (t) => `${Math.floor(t / 60)} 分 ${Math.floor(t % 60)} 秒`;

function setPause(on) {
  paused = on;
  $('menu').classList.toggle('hidden', !on);
  $('help').classList.add('hidden');
  $('soundBtn').textContent = `音效：${sfx.muted ? '關' : '開'}`;
  $('musicBtn').textContent = `音樂：${sfx.musicOn ? '開' : '關'}`;
  $('qualityBtn').textContent = `畫質：${quality === 'high' ? '華麗' : '流暢'}（切換後重新載入）`;
}
$('resumeBtn').onclick = () => setPause(false);
$('soundBtn').onclick = () => { sfx.setMuted(!sfx.muted); setPause(true); };
$('musicBtn').onclick = () => { sfx.setMusic(!sfx.musicOn); setPause(true); };
$('qualityBtn').onclick = () => { localStorage.setItem('moh-quality', quality === 'high' ? 'low' : 'high'); location.reload(); };
$('helpBtn').onclick = () => { const h = $('help'); h.innerHTML = helpHtml(hud && hud.touch); h.classList.toggle('hidden'); };
$('quitBtn').onclick = () => {
  let note = '';
  if (game && game.winner === null && !game.ended) {
    if (!confirm('對局還沒結束，現在離開會記為逃跑（算敗場並額外扣分）。確定要離開嗎？')) return;
    game.ended = true; note = `逃跑：${settle(false, true).delta} 分`;
  }
  setPause(false); stop(); renderer.cameraFocus = null; select.show(); recordPanel.refreshBadge(note);
};
$('againBtn').onclick = () => { renderer.cameraFocus = null; $('end').classList.add('hidden'); stop(); select.show(); recordPanel.refreshBadge(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && game && hud && game.winner === null) setPause(true); });

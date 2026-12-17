// 進入點：選將 → 開局 → 遊戲迴圈 → 結算
import { Game } from './game.js';
import { Renderer } from './render.js';
import { SelectScreen, Hud, helpHtml } from './ui.js';
import { Sfx } from './audio.js';
import { GAME } from './config.js';

const $ = (id) => document.getElementById(id);
const sfx = new Sfx();
let game = null, renderer = null, hud = null, paused = false, raf = 0, last = 0, acc = 0;
const STEP = 1 / 30;
const lowSpec = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4;
// 畫質：localStorage moh-quality = high / low；沒設定時依裝置自動判斷
const quality = localStorage.getItem('moh-quality') || (lowSpec ? 'low' : 'high');

function hasWebGL() { try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; } }

const select = new SelectScreen((heroId, diff) => { sfx.unlock(); sfx.play('click'); start(heroId, diff); });
$('loading').classList.add('hidden');
if (!hasWebGL()) $('nowebgl').classList.remove('hidden');

function start(heroId, diff) {
  stop();
  select.hide();
  $('end').classList.add('hidden');
  game = new Game({ playerHero: heroId, difficulty: diff });
  if (!renderer) renderer = new Renderer($('view'), game, { quality });
  else resetRenderer();
  renderer.game = game;
  hud = new Hud(game, renderer, sfx, { pause: setPause, paused: () => paused });
  paused = false; $('menu').classList.add('hidden');
  last = performance.now(); acc = 0;
  raf = requestAnimationFrame(loop);
  window.__game = game; window.__renderer = renderer; window.__sfx = sfx; // 方便除錯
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
  const destroyed = game.units.find((u) => u.type === 'core' && !u.alive);
  if (destroyed) renderer.cameraFocus = destroyed;
  setTimeout(() => {
    const p = game.player;
    $('endTitle').textContent = win ? '勝利' : '敗北';
    $('endTitle').className = win ? '' : 'lose';
    $('endSub').textContent = `${win ? '天命所歸' : '帥鼎已傾'}・${GAME.teams[0].name} ${game.score[0]} : ${game.score[1]} ${GAME.teams[1].name}・${fmt(game.time)}`;
    $('endStats').innerHTML = `<p>${p.name}　${p.level} 級　擊殺 ${p.kills}　陣亡 ${p.deaths}　助攻 ${p.assists}</p>`;
    $('end').classList.remove('hidden');
  }, 2500);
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
$('quitBtn').onclick = () => { setPause(false); stop(); renderer.cameraFocus = null; select.show(); };
$('againBtn').onclick = () => { renderer.cameraFocus = null; $('end').classList.add('hidden'); stop(); select.show(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && game && hud && game.winner === null) setPause(true); });

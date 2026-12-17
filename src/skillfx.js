// 技能華麗特效：九種屬性的專屬爆發、持續區域、投射物造型、衝刺殘影、普攻刀光、出招動作、大招字幕。
// 只讀 game 事件，透過 Renderer 的 addFx／particles 等工具畫出來。
import * as THREE from 'three';
import { ELEMENTS } from './config.js';
import { glowTex, ringTex, additive, spriteMat } from './fxkit.js';

const C = (el) => new THREE.Color(ELEMENTS[el] || '#ffffff');
const rnd = (a, b) => a + Math.random() * (b - a);
const UP = new THREE.Vector3(0, 1, 0);

// 漩渦貼圖（暗影、風）
let SPIRAL = null;
function spiralTex() {
  if (SPIRAL) return SPIRAL;
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.translate(128, 128);
  for (let arm = 0; arm < 4; arm++) {
    g.rotate(Math.PI / 2);
    for (let i = 0; i < 90; i++) {
      const t = i / 90, a = t * Math.PI * 2.2, r = 8 + t * 115;
      g.fillStyle = `rgba(255,255,255,${(1 - t) * 0.8})`;
      g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 2 + t * 9, 0, 7); g.fill();
    }
  }
  SPIRAL = new THREE.CanvasTexture(c); SPIRAL.colorSpace = THREE.SRGBColorSpace;
  return SPIRAL;
}
// 刀光貼圖：亮邊的新月
let SLASH = null;
function slashTex() {
  if (SLASH) return SLASH;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 256, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.8)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = gr; g.beginPath(); g.moveTo(0, 120); g.quadraticCurveTo(140, 0, 256, 20); g.quadraticCurveTo(150, 40, 0, 120); g.fill();
  SLASH = new THREE.CanvasTexture(c); SLASH.colorSpace = THREE.SRGBColorSpace;
  return SLASH;
}

export class SkillFx {
  constructor(r) {
    this.r = r;
    this.hi = r.hi;
    this.ghostMats = new Map();
    this.buildOverlay();
  }

  // ── 共用小工具 ─────────────────────────────────
  mesh(geo, col, opacity = 1, map = null) {
    return new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, map, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
  }
  later(delay, fn) { this.r.addFx(new THREE.Object3D(), delay, (f) => { if (!f.done && f.t >= delay - 0.001) { f.done = true; fn(); } }); }

  // 從天而降的閃電
  lightning(x1, y1, z1, x2, y2, z2, col, width = 0.12, life = 0.3) {
    const pts = [], n = 12;
    for (let i = 0; i <= n; i++) {
      const k = i / n, j = i && i < n ? 1 : 0;
      pts.push(new THREE.Vector3(x1 + (x2 - x1) * k + j * rnd(-0.9, 0.9), y1 + (y2 - y1) * k, z1 + (z2 - z1) * k + j * rnd(-0.9, 0.9)));
    }
    const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1);
    const core = this.mesh(new THREE.TubeGeometry(curve, 30, width, 4), new THREE.Color('#ffffff'));
    const glow = this.mesh(new THREE.TubeGeometry(curve, 30, width * 3.5, 5), col, 0.5);
    const g = new THREE.Group(); g.add(core, glow);
    // 分岔
    for (let b = 0; b < 2; b++) {
      const p = pts[3 + b * 4], q = p.clone().add(new THREE.Vector3(rnd(-2, 2), -rnd(1, 3), rnd(-2, 2)));
      g.add(this.mesh(new THREE.TubeGeometry(new THREE.LineCurve3(p, q), 2, width * 0.6, 3), col, 0.8));
    }
    this.r.addFx(g, life, (f, k) => { g.children.forEach((m) => (m.material.opacity = (m === glow ? 0.5 : 1) * (1 - k) * (Math.random() < 0.25 ? 0.3 : 1))); });
  }

  // 地面焦痕（一般混色，慢慢淡出）
  scorch(x, z, r, col = '#000000', life = 2.5, opacity = 0.55) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2.4, r * 2.4), new THREE.MeshBasicMaterial({ color: col, alphaMap: glowTex, transparent: true, opacity, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.rotation.z = Math.random() * 6; m.position.set(x, 0.1, z);
    this.r.addFx(m, life, (f, k) => { m.material.opacity = opacity * (k < 0.7 ? 1 : (1 - k) / 0.3); });
  }

  // 火焰舌
  flames(x, z, r, n, col, h = 3) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * r;
      const fx = x + Math.cos(a) * d, fz = z + Math.sin(a) * d, hh = h * rnd(0.6, 1.3), delay = Math.random() * 0.15;
      const outer = this.mesh(new THREE.ConeGeometry(0.55, hh, 8, 1, true), col, 0.75);
      const inner = this.mesh(new THREE.ConeGeometry(0.3, hh * 0.7, 6, 1, true), new THREE.Color('#ffe9a0'), 0.9);
      const g = new THREE.Group(); g.add(outer, inner); g.position.set(fx, 0, fz); g.scale.set(1, 0.01, 1);
      this.r.addFx(g, 0.75 + delay, (f) => {
        const t = Math.max(0, f.t - delay) / 0.75; if (t <= 0) return;
        const s = t < 0.25 ? t / 0.25 : 1 - (t - 0.25) / 0.75;
        g.scale.set(1 - t * 0.5 + Math.sin(f.t * 40) * 0.08, Math.max(0.01, s), 1 - t * 0.5);
        outer.position.y = hh / 2 * s; inner.position.y = hh * 0.35 * s;
        g.rotation.y += 0.2;
      });
    }
  }

  // 地刺
  spikes(x, z, r, n, col) {
    const mat = new THREE.MeshStandardMaterial({ color: '#7a6248', flatShading: true, roughness: 1, emissive: col, emissiveIntensity: 0.25 });
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.28 + rnd(-0.3, 0.3), d = rnd(0.3, 1) * r, h = rnd(1.4, 2.8);
      const m = new THREE.Mesh(new THREE.ConeGeometry(rnd(0.35, 0.6), h, 5), mat);
      m.position.set(x + Math.cos(a) * d, -h / 2, z + Math.sin(a) * d);
      m.rotation.set(rnd(-0.35, 0.35), Math.random() * 6, rnd(-0.35, 0.35));
      m.castShadow = this.hi;
      const delay = d / r * 0.12;
      this.r.addFx(m, 1.3 + delay, (f) => {
        const t = f.t - delay; if (t < 0) return;
        m.position.y = t < 0.1 ? -h / 2 + (t / 0.1) * h * 0.85 : t > 1 ? h * 0.35 - (t - 1) * h * 2.5 : h * 0.35;
      });
    }
  }

  // 光柱放射
  rays(x, z, r, n, col, life = 0.8) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    for (let i = 0; i < n; i++) {
      const p = this.mesh(new THREE.PlaneGeometry(0.35, 14), col, 0.7, glowTex);
      const a = (i / n) * Math.PI * 2; p.position.set(Math.cos(a) * r * 0.5, 7, Math.sin(a) * r * 0.5); p.rotation.y = -a;
      g.add(p);
    }
    this.r.addFx(g, life, (f, k) => { g.rotation.y = f.t * 1.5; g.scale.set(1 + k, 1 - k * 0.3, 1 + k); g.children.forEach((p) => (p.material.opacity = 0.7 * (1 - k))); });
  }

  // 旋風
  tornado(x, z, r, col, life = 1.0, h = 7) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    for (let s = 0; s < 3; s++) {
      const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * Math.PI * 6 + s * 2.1; pts.push(new THREE.Vector3(Math.cos(a) * (0.4 + t * r * 0.7), t * h, Math.sin(a) * (0.4 + t * r * 0.7))); }
      g.add(this.mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.09, 4), col, 0.7));
    }
    this.r.addFx(g, life, (f, k) => { g.rotation.y = f.t * 9; g.scale.set(1, Math.min(1, k * 4), 1); g.children.forEach((m) => (m.material.opacity = 0.7 * (1 - k))); });
  }

  // 水柱＋漣漪
  geyser(x, z, r, col) {
    const col2 = col.clone().lerp(new THREE.Color('#ffffff'), 0.4);
    const pillar = this.mesh(new THREE.CylinderGeometry(r * 0.35, r * 0.55, 1, 20, 1, true), col2, 0.6);
    pillar.position.set(x, 0, z);
    this.r.addFx(pillar, 0.8, (f, k) => { const s = Math.sin(k * Math.PI); pillar.scale.set(1 + k * 0.4, Math.max(0.01, s * 9), 1 + k * 0.4); pillar.position.y = s * 4.5; pillar.material.opacity = 0.6 * (1 - k); });
    for (let i = 0; i < 3; i++) this.later(i * 0.15, () => this.r.ringFx(x, z, r * (0.8 + i * 0.35), col2, 0.7));
    this.r.particles(x, z, col2, 40, r * 0.3, 1.2, 12, 0.7, 14, 1);
  }

  // 暗影漩渦
  vortex(x, z, r, col, life = 0.9, inward = true) {
    const m = this.mesh(new THREE.PlaneGeometry(r * 2.6, r * 2.6), col, 0.9, spiralTex());
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.22, z);
    this.r.addFx(m, life, (f, k) => { m.rotation.z = f.t * (inward ? -6 : 6); m.scale.setScalar(inward ? 1.3 - k * 0.9 : 0.4 + k); m.material.opacity = 0.9 * (1 - k * k); });
  }

  // 蓮花綻放
  lotus(x, z, r, col, life = 1.1) {
    const g = new THREE.Group(); g.position.set(x, 0.3, z);
    for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 8; i++) {
      const pivot = new THREE.Group(); pivot.rotation.y = (i / 8) * Math.PI * 2 + ring * 0.4;
      const pet = this.mesh(new THREE.SphereGeometry(0.5, 8, 6), ring ? col : col.clone().lerp(new THREE.Color('#ffffff'), 0.5), 0.6);
      pet.scale.set(0.45, 0.08, 1.3); pet.position.z = 0.8 + ring * 0.5; pivot.add(pet); pivot.userData.ring = ring; g.add(pivot);
    }
    g.scale.setScalar(r / 3);
    this.r.addFx(g, life, (f, k) => {
      g.rotation.y = f.t * 0.8;
      g.children.forEach((p) => { p.rotation.x = -(1 - Math.min(1, k * 2.5)) * 1.2 - p.userData.ring * 0.2; p.children[0].material.opacity = 0.6 * (1 - k); });
    });
  }

  // 血色交叉斬
  crossSlash(x, z, r, col) {
    for (const a of [Math.PI / 4, -Math.PI / 4]) {
      const m = this.mesh(new THREE.PlaneGeometry(r * 2.4, 0.5), col.clone().multiplyScalar(1.5), 1, glowTex);
      m.rotation.set(-Math.PI / 2, 0, a); m.position.set(x, 0.4, z);
      this.r.addFx(m, 0.5, (f, k) => { m.scale.set(Math.min(1, k * 6), 1 + k * 2, 1); m.material.opacity = 1 - k; });
    }
  }

  // ── 屬性爆發 ───────────────────────────────────
  burst(x, z, r, el, big, soft) {
    const col = C(el), R = this.r;
    if (soft) { // 治療、友軍強化
      if (el === 'gold') this.rays(x, z, r, 10, col, 1.0); else this.lotus(x, z, r, col);
      R.particles(x, z, col, 30, r * 0.35, 1.4, 3, 0.6, -2, 0.3);
      return;
    }
    switch (el) {
      case 'fire': this.flames(x, z, r * 0.8, big ? 14 : 7, col, big ? 4.5 : 3); this.scorch(x, z, r * 0.9); R.particles(x, z, '#ffb060', big ? 40 : 20, r * 0.4, 1.3, 7, 0.6, -3); break;
      case 'thunder': { const n = big ? 6 : 3; for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, d = i ? Math.random() * r : 0; this.later(i * 0.06, () => { const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; this.lightning(px + rnd(-2, 2), 22, pz + rnd(-2, 2), px, 0.2, pz, col); R.flashSprite(px, 0.5, pz, 4, col, 0.25); }); } this.scorch(x, z, r * 0.7, '#101830', 1.5, 0.45); break; }
      case 'water': this.geyser(x, z, r, col); break;
      case 'wind': this.tornado(x, z, r, col, big ? 1.3 : 0.9, big ? 9 : 6); R.particles(x, z, '#d8ffe0', 24, r * 0.5, 1, 6, 0.5, 2); break;
      case 'earth': this.spikes(x, z, r, big ? 14 : 7, col); R.particles(x, z, '#b89a70', big ? 40 : 22, r * 0.5, 1.1, 5, 0.9, 8, 0.4); this.scorch(x, z, r, '#2a1e12', 2.2, 0.5); break;
      case 'gold': this.rays(x, z, r, big ? 14 : 8, col); break;
      case 'shadow': this.vortex(x, z, r, col, 0.9, true); R.particles(x, z, col, 26, r * 0.4, 1.2, 3, 0.8, -3, 0.3); this.scorch(x, z, r * 0.8, '#1a0a2a', 2, 0.55); break;
      case 'jade': this.lotus(x, z, r, col, 0.9); R.particles(x, z, col, 26, r * 0.4, 1.1, 4, 0.6, -2); break;
      case 'blood': this.crossSlash(x, z, r, col); R.particles(x, z, '#ff2040', 30, r * 0.4, 0.8, 6, 0.5, 14); this.scorch(x, z, r * 0.6, '#3a0008', 2.5, 0.5); break;
    }
  }

  // ── 持續區域的屬性內容（每幀呼叫） ─────────────
  zoneTick(z, dt) {
    const col = C(z.el), R = this.r;
    const pt = () => { const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * z.r * 0.9; return [z.x + Math.cos(a) * d, z.z + Math.sin(a) * d]; };
    const rate = (n) => Math.random() < dt * n * (this.hi ? 1 : 0.5);
    switch (z.el) {
      case 'fire': if (rate(10)) { const [x, y] = pt(); this.flames(x, y, 0.3, 1, col, rnd(1.5, 3)); } break;
      case 'thunder': if (rate(4)) { const [x, y] = pt(); this.lightning(x + rnd(-1, 1), 20, y + rnd(-1, 1), x, 0.2, y, col, 0.09, 0.2); R.flashSprite(x, 0.5, y, 3, col, 0.2); } break;
      case 'water': {
        if (rate(5)) { const [x, y] = pt(); R.ringFx(x, y, rnd(0.8, 1.8), col, 0.7); }
        if (rate(30)) { const [x, y] = pt(); R.particles(x, y, '#cfe8ff', 1, 0.02, 0.35, -14, 0.35, 0, 8); }
        break;
      }
      case 'wind': if (rate(3)) { const [x, y] = pt(); this.tornado(x, y, 1.2, col, 0.7, 3.5); } break;
      case 'shadow': if (rate(12)) { const [x, y] = pt(); R.particles(x, y, col, 3, 0.2, 1.2, 2, 0.9, -2, 0.2); } break;
      default: if (rate(14)) { const [x, y] = pt(); R.particles(x, y, col, 3, 0.25, 1, 3, 0.7, -1, 0.3); }
    }
  }

  // ── 投射物造型 ─────────────────────────────────
  projectile(p) {
    const col = C(p.el), g = new THREE.Group();
    const bow = p.atk && p.src && (p.src.def?.weapon === 'bow' || p.src.type === 'archer');
    if (bow) { // 箭
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.1, 4), new THREE.MeshBasicMaterial({ color: '#d8c8a0' })); shaft.rotation.x = Math.PI / 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 4), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(2) })); tip.rotation.x = Math.PI / 2; tip.position.z = 0.6;
      g.add(shaft, tip);
      if (p.src.type === 'hero') { const s = new THREE.Sprite(spriteMat(col, 0.8)); s.scale.setScalar(1); s.position.z = 0.6; g.add(s); }
      g.userData.trail = p.src.type === 'hero' ? 'spark' : null;
      return g;
    }
    const size = p.atk ? 0.22 : p.big ? 0.75 : 0.45;
    const core = new THREE.Mesh(new THREE.SphereGeometry(size, 10, 8), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(2.5) }));
    g.add(core);
    const halo = new THREE.Sprite(spriteMat(col, 0.9)); halo.scale.setScalar(size * (p.atk ? 5 : 7)); g.add(halo);
    if (p.atk) return g;
    switch (p.el) {
      case 'wind': case 'blood': { // 旋轉月牙
        const blade = this.mesh(new THREE.RingGeometry(size * 1.2, size * 2.2, 20, 1, 0, Math.PI), col, 0.9); blade.rotation.x = -Math.PI / 2; g.add(blade);
        g.userData.spin = blade; core.scale.setScalar(0.5); break;
      }
      case 'earth': { core.material = new THREE.MeshStandardMaterial({ color: '#8a7050', flatShading: true, emissive: col, emissiveIntensity: 0.3 }); core.geometry = new THREE.DodecahedronGeometry(size * 1.2, 0); g.userData.spin = core; break; }
      case 'gold': { const sp = this.mesh(new THREE.ConeGeometry(size * 0.6, size * 6, 8), col.clone().multiplyScalar(1.6), 0.9); sp.rotation.x = Math.PI / 2; g.add(sp); break; }
      case 'thunder': g.userData.crackle = true; break;
      default: {
        const tail = this.mesh(new THREE.ConeGeometry(size * 1.3, size * 8, 10, 1, true), col, 0.45); tail.rotation.x = -Math.PI / 2; tail.position.z = -size * 4; g.add(tail);
      }
    }
    g.userData.trail = p.el;
    return g;
  }

  projectileTick(p, m, dt) {
    const ud = m.userData; ud.n = (ud.n || 0) + 1;
    if (ud.spin) ud.spin.rotation.z += dt * 25, ud.spin.rotation.y += dt * 10;
    if (!ud.trail || ud.n % (this.hi ? 2 : 4)) return;
    const R = this.r, col = C(p.el), y = p.y || 1.3;
    switch (ud.trail) {
      case 'fire': R.particles(p.x, p.z, '#ffa040', 3, 0.15, 0.45, 1.5, p.big ? 1.1 : 0.8, -2, y); break;
      case 'thunder': if (Math.random() < 0.5) this.lightning(p.x, y, p.z, p.x + rnd(-1.5, 1.5), y + rnd(-1, 1), p.z + rnd(-1.5, 1.5), col, 0.04, 0.1); break;
      case 'water': R.particles(p.x, p.z, '#bfe0ff', 2, 0.2, 0.5, 2, 0.5, 9, y); break;
      case 'shadow': R.particles(p.x, p.z, col, 3, 0.15, 0.6, 1, 0.8, -1, y); break;
      case 'spark': R.particles(p.x, p.z, col, 1, 0.05, 0.25, 0.3, 0.4, 0, y); break;
      default: R.particles(p.x, p.z, col, 2, 0.15, 0.4, 0.6, p.big ? 0.9 : 0.6, 0, y);
    }
  }

  // ── 衝刺殘影 ───────────────────────────────────
  ghost(unitMesh, col) {
    const body = unitMesh.userData.body; if (!body) return;
    const g = body.clone();
    g.position.copy(unitMesh.position).add(body.position); g.rotation.copy(body.rotation); g.scale.copy(body.scale);
    g.userData.noDispose = true;
    const mats = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending });
    g.traverse((o) => { if (o.isMesh) { o.material = mats; o.castShadow = false; } });
    this.r.addFx(g, 0.35, (f, k) => { mats.opacity = 0.45 * (1 - k); g.scale.setScalar(body.scale.x * (1 + k * 0.1)); });
  }

  // ── 普攻刀光 ───────────────────────────────────
  swing(unitMesh, el, heavy) {
    const body = unitMesh.userData.body; if (!body) return;
    const col = C(el).lerp(new THREE.Color('#ffffff'), 0.35);
    const m = this.mesh(new THREE.PlaneGeometry(3.2, 1.6), col, 1, slashTex());
    const holder = new THREE.Group(); holder.add(m);
    holder.position.copy(unitMesh.position); holder.position.y = 1.6;
    holder.rotation.y = body.rotation.y;
    m.position.set(0, 0, 1.2); m.rotation.set(-1.1, 0, Math.random() < 0.5 ? 0.3 : Math.PI - 0.3);
    m.scale.setScalar(heavy ? 1.3 : 1);
    this.r.addFx(holder, 0.22, (f, k) => { m.material.opacity = 1 - k; m.rotation.z += 0.12; });
  }

  // ── 大招：書法字幕、閃屏、集中線 ─────────────
  buildOverlay() {
    const css = document.createElement('style');
    css.textContent = `
      #ultFx{position:fixed;inset:0;pointer-events:none;z-index:30;overflow:hidden}
      #ultFx .flash{position:absolute;inset:0;opacity:0}
      #ultFx .lines{position:absolute;inset:-20%;opacity:0;background:repeating-conic-gradient(from 0deg,rgba(255,255,255,.0) 0deg 4deg,rgba(255,255,255,.22) 4deg 5deg);-webkit-mask:radial-gradient(circle,transparent 28%,#000 70%);mask:radial-gradient(circle,transparent 28%,#000 70%)}
      #ultFx .banner{position:absolute;left:50%;top:30%;transform:translate(-50%,-50%);display:flex;align-items:center;gap:18px;opacity:0;white-space:nowrap}
      #ultFx .ink{position:absolute;left:50%;top:50%;width:150%;height:180%;transform:translate(-50%,-50%);background:radial-gradient(ellipse at center,rgba(10,6,4,.85) 0%,rgba(10,6,4,.6) 45%,transparent 72%);filter:blur(2px)}
      #ultFx .who{position:relative;font:600 18px "Noto Serif TC","PMingLiU",serif;color:#f4dc9a;writing-mode:vertical-rl;letter-spacing:4px;border-left:2px solid #c9a24a;padding-left:8px}
      #ultFx .name{position:relative;font:900 clamp(42px,9vw,96px) "Noto Serif TC","PMingLiU",serif;letter-spacing:.12em;color:#fff7e0;-webkit-text-stroke:2px var(--c);text-shadow:0 0 18px var(--c),0 0 42px var(--c),4px 4px 0 rgba(0,0,0,.6)}
      #ultFx .seal{position:relative;width:46px;height:46px;border:3px solid #d8382a;color:#d8382a;font:900 20px serif;display:grid;place-items:center;transform:rotate(-8deg);background:rgba(255,240,220,.1)}
      #ultFx.small .banner{top:22%;transform:translate(-50%,-50%) scale(.55)}
      @keyframes ultBanner{0%{opacity:0;transform:translate(-50%,-50%) scale(1.8);filter:blur(8px)}12%{opacity:1;transform:translate(-50%,-50%) scale(.96);filter:blur(0)}20%{transform:translate(-50%,-50%) scale(1)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) scale(1.05) translateX(30px)}}
      @keyframes ultBannerS{0%{opacity:0;transform:translate(-50%,-50%) scale(.9)}15%{opacity:1;transform:translate(-50%,-50%) scale(.55)}80%{opacity:1}100%{opacity:0;transform:translate(-50%,-50%) scale(.55)}}
      @keyframes ultFlash{0%{opacity:.75}100%{opacity:0}}
      @keyframes ultLines{0%{opacity:0;transform:rotate(0)}15%{opacity:1}100%{opacity:0;transform:rotate(6deg)}}`;
    document.head.appendChild(css);
    const d = document.createElement('div'); d.id = 'ultFx';
    d.innerHTML = '<div class="flash"></div><div class="lines"></div><div class="banner"><div class="ink"></div><div class="who"></div><div class="name"></div><div class="seal">奧義</div></div>';
    document.body.appendChild(d);
    this.overlay = d;
  }

  ultCutIn(name, who, el, mine) {
    const d = this.overlay, col = ELEMENTS[el] || '#ffffff';
    d.className = mine ? '' : 'small';
    d.style.setProperty('--c', col);
    d.querySelector('.name').textContent = name;
    d.querySelector('.who').textContent = who;
    const flash = d.querySelector('.flash'), lines = d.querySelector('.lines'), banner = d.querySelector('.banner');
    flash.style.background = `radial-gradient(circle, ${mine ? '#ffffff' : 'transparent'} 0%, ${col} 60%, transparent 100%)`;
    for (const [el2, anim] of [[flash, `ultFlash ${mine ? 0.35 : 0.25}s ease-out`], [lines, mine ? 'ultLines .7s ease-out' : 'none'], [banner, mine ? 'ultBanner 1.6s ease-out forwards' : 'ultBannerS 1.3s ease-out forwards']]) {
      el2.style.animation = 'none'; void el2.offsetWidth; el2.style.animation = anim;
    }
    if (!mine) flash.style.opacity = 0;
  }

  // ── 出招：手上的聚氣光 ─────────────────────────
  handFlare(unitMesh, el, big) {
    const ud = unitMesh.userData; if (!ud.arm) return;
    const p = ud.arm.localToWorld(new THREE.Vector3(0, -0.75, 0.1));
    const col = C(el);
    this.r.flashSprite(p.x, p.y, p.z, big ? 5 : 3, col, big ? 0.5 : 0.3);
    this.r.particles(p.x, p.z, col, big ? 16 : 8, 0.25, 0.5, 3, 0.5, -2, p.y);
  }
}

// 出招姿勢：依技能種類決定手臂、身體的動作（k = 0..1 的進度）
export const CAST_DUR = { nova: 0.45, buff: 0.5, team: 0.5, dash: 0.35, line: 0.4, cone: 0.35, strike: 0.35, leap: 0.55, bolt: 0.35, blast: 0.45, zone: 0.5, chain: 0.35, blink: 0.25 };
export function castPose(ud, kind, k, ult) {
  const ease = Math.sin(Math.min(1, k) * Math.PI);
  const out = { arm: null, armL: null, lean: 0, spin: 0, lift: 0 };
  switch (kind) {
    case 'nova': out.arm = -2.9 * ease; out.armL = -2.6 * ease; out.spin = k < 0.6 ? 0 : (k - 0.6) / 0.4 * Math.PI * 2; out.lift = ease * 0.4; break;
    case 'buff': case 'team': out.arm = -3.0 * ease; out.armL = -3.0 * ease; out.lift = ease * 0.25; break;
    case 'dash': case 'line': case 'strike': case 'cone': out.arm = k < 0.35 ? -2.6 * (k / 0.35) : -2.6 + (k - 0.35) / 0.65 * 3.4; out.lean = 0.35 * ease; break;
    case 'leap': out.arm = -2.8 * ease; out.armL = -2.4 * ease; out.lean = k < 0.3 ? -0.2 : 0.3 * ease; out.lift = k < 0.3 ? -0.2 : 0; break;
    default: out.arm = -1.7 * ease; out.armL = -1.5 * ease; out.lean = 0.12 * ease; // bolt blast zone chain blink
  }
  if (ult) { out.lift += ease * 0.3; }
  return out;
}
void ringTex; void UP;

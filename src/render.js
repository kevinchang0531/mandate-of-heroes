// Three.js 畫面：單位模型、技能特效、血條、鏡頭與泛光後製。地景在 scenery.js。只讀取 game 的狀態，不改動它。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { MAP, GAME, ELEMENTS, KINGDOMS, NEUTRALS, JUNGLE } from './config.js';
import { Scenery, makeBanner } from './scenery.js';
import { glowTex, ringTex, circleTex, additive, spriteMat } from './fxkit.js';
import { buildHeroModel, buildCreepModel } from './heroes3d.js';
import { buildNeutralModel } from './neutrals3d.js';
import { SkillFx, castPose, CAST_DUR } from './skillfx.js';

const TEAM_COL = GAME.teams.map((t) => new THREE.Color(t.color));
const elCol = (el) => new THREE.Color(ELEMENTS[el] || '#ffffff');
const S = MAP.size;

export class Renderer {
  constructor(canvas, game, { quality = 'high' } = {}) {
    this.game = game;
    this.quality = quality;
    this.hi = quality === 'high';
    this.lowSpec = !this.hi;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.hi, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, this.hi ? 1.75 : 1.25));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = this.hi;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#2a2438');
    this.scene.fog = new THREE.Fog('#3b3346', 80, 170);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 420);
    this.zoom = 1;
    this.camTarget = new THREE.Vector3();
    this.shake = 0;
    this.meshes = new Map();   // unit id → group
    this.projMeshes = new Map();
    this.zoneMeshes = new Map();
    this.fx = [];
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.buildLights();
    this.scenery = new Scenery(this.scene, quality);
    this.mapCanvas = this.scenery.mapCanvas;
    this.buildIndicator();
    this.sfx = new SkillFx(this);
    this.punch = 0;
    if (this.hi) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.6, 0.5, 0.95);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    }
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = this.renderer.domElement.clientWidth || window.innerWidth, h = this.renderer.domElement.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    if (this.composer) { this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, h); this.bloom.resolution.set(w / 2, h / 2); }
    this.camera.aspect = w / h;
    this.portrait = h > w;
    this.camera.updateProjectionMatrix();
  }

  // ── 光源 ─────────────────────────────────────────
  buildLights() {
    this.scene.add(new THREE.HemisphereLight('#b9c6ff', '#4a3826', 1.05));
    const sun = new THREE.DirectionalLight('#ffd3a0', 2.5);
    sun.position.set(-30, 60, 25);
    sun.castShadow = this.hi;
    sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera; c.left = -48; c.right = 48; c.top = 48; c.bottom = -48; c.near = 1; c.far = 170;
    sun.shadow.bias = -0.0008;
    this.scene.add(sun, sun.target);
    this.sun = sun;
    // 技能閃光用的光源池（數量固定，避免著色器重編）
    this.flashLights = [];
    for (let i = 0; i < (this.hi ? 4 : 2); i++) {
      const l = new THREE.PointLight('#ffffff', 0, 26, 1.6); l.position.y = 3.5; this.scene.add(l); this.flashLights.push(l);
    }
  }

  flash(x, z, col, power = 60) {
    let l = this.flashLights[0];
    for (const c of this.flashLights) if (c.intensity < l.intensity) l = c;
    l.color.copy(col); l.intensity = power; l.position.set(x, 3.5, z);
  }
  buildIndicator() {
    const ringM = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, depthWrite: false });
    this.indRange = new THREE.Mesh(new THREE.RingGeometry(0.97, 1, 64), ringM);
    this.indRange.rotation.x = -Math.PI / 2; this.indRange.position.y = 0.12;
    this.indArea = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, depthWrite: false }));
    this.indArea.rotation.x = -Math.PI / 2; this.indArea.position.y = 0.13;
    this.indLine = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, depthWrite: false }));
    this.indLine.rotation.x = -Math.PI / 2; this.indLine.position.y = 0.13;
    this.indRange.visible = this.indArea.visible = this.indLine.visible = false;
    this.scene.add(this.indRange, this.indArea, this.indLine);
    // 點地移動標記
    this.clickMark = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.75, 24), new THREE.MeshBasicMaterial({ color: '#7dff9a', transparent: true, opacity: 0, depthWrite: false }));
    this.clickMark.rotation.x = -Math.PI / 2; this.clickMark.position.y = 0.15; this.scene.add(this.clickMark);
  }

  showClick(x, z, enemy) {
    this.clickMark.position.set(x, 0.15, z);
    this.clickMark.material.color.set(enemy ? '#ff5a5a' : '#7dff9a');
    this.clickMark.material.opacity = 1; this.clickMark.scale.setScalar(1.4);
  }

  // 技能範圍提示：skill 為 null 時隱藏
  setIndicator(skill, aim) {
    const p = this.game.player;
    const show = !!skill && p && p.alive;
    this.indRange.visible = this.indArea.visible = this.indLine.visible = false;
    if (!show) return;
    const col = elCol(skill.el);
    const range = skill.range || skill.dist || skill.len || skill.r || 6;
    this.indRange.visible = true; this.indRange.material.color.copy(col);
    this.indRange.scale.setScalar(range); this.indRange.position.set(p.x, 0.12, p.z);
    let dx = aim.x - p.x, dz = aim.z - p.z; const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    const k = skill.kind;
    if (k === 'blast' || k === 'zone' || k === 'leap') {
      const d = Math.min(L, skill.range); this.indArea.visible = true; this.indArea.material.color.copy(col);
      this.indArea.scale.setScalar(skill.r); this.indArea.position.set(p.x + dx * d, 0.13, p.z + dz * d);
    } else if (k === 'nova' || k === 'team' || (k === 'buff' && skill.aura)) {
      const r = skill.r || skill.aura.r; this.indArea.visible = true; this.indArea.material.color.copy(col);
      this.indArea.scale.setScalar(r); this.indArea.position.set(p.x, 0.13, p.z);
      this.indRange.visible = false;
    } else if (k === 'bolt' || k === 'line' || k === 'dash' || k === 'cone') {
      const len = skill.range || skill.dist || skill.len, w = skill.w || (k === 'cone' ? skill.len * 0.9 : 1.4);
      this.indLine.visible = true; this.indLine.material.color.copy(col);
      this.indLine.scale.set(w, len, 1);
      this.indLine.position.set(p.x + dx * len / 2, 0.13, p.z + dz * len / 2);
      this.indLine.rotation.set(-Math.PI / 2, 0, Math.atan2(dx, dz) + Math.PI);
    } else if (k === 'blink') {
      const d = Math.min(L, skill.dist); this.indArea.visible = true; this.indArea.material.color.copy(col);
      this.indArea.scale.setScalar(1.2); this.indArea.position.set(p.x + dx * d, 0.13, p.z + dz * d);
    }
  }

  // ── 單位模型 ─────────────────────────────────────
  mat(color, opts = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.15, ...opts }); }

  makeHero(u) {
    const g = new THREE.Group();
    const team = TEAM_COL[u.team];
    const big = u.role === 'tank' ? 1.18 : u.role === 'fighter' ? 1.07 : 1.0;
    const parts = buildHeroModel(u, {
      team, kingdomColor: KINGDOMS[u.def.kingdom], kingdomName: u.def.kingdom,
      glow: elCol(u.def.skills[0].el), shadows: this.hi,
    });
    const body = parts.body;
    body.scale.setScalar(1.12 * big);
    g.add(body);
    // 腳下的陣營光圈
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.25, 32), new THREE.MeshBasicMaterial({ color: u.isPlayer ? '#7dff9a' : team, transparent: true, opacity: u.isPlayer ? 0.9 : 0.6, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08; g.add(ring);
    g.userData = { ...parts, ring, kind: 'hero', h: 3.6 * big };
    this.addBars(g, u, 2.4, 0.3, 3.9 * big);
    this.addLabel(g, u, 4.5 * big);
    return g;
  }

  makeCreep(u) {
    const g = new THREE.Group();
    const parts = buildCreepModel(u.type, TEAM_COL[u.team], this.hi);
    g.add(parts.body);
    g.userData = { ...parts, kind: 'creep', h: 2 };
    this.addBars(g, u, 1.2, 0.16, 2.3);
    return g;
  }

  makeNeutral(u) {
    const g = new THREE.Group();
    let parts, h;
    if (u.kind === 'bandit' || u.kind === 'chief') {
      parts = buildCreepModel('melee', new THREE.Color(u.kind === 'chief' ? '#8a2a1e' : '#6b5a44'), this.hi);
      if (u.kind === 'chief') parts.body.scale.setScalar(1.3);
      h = u.kind === 'chief' ? 2.6 : 2;
    } else { const m = buildNeutralModel(u.kind, this.hi); parts = { body: m.body, extra: m.extra }; h = m.h; if (u.epic) { m.body.scale.setScalar(1.3); h *= 1.3; } }
    g.add(parts.body);
    g.userData = { ...parts, kind: 'neutral', h };
    const big = u.epic ? 2 : u.maxHp > 1000 ? 1.4 : 1;
    this.addBars(g, u, 1.3 * big * (u.epic ? 2 : 1), 0.18 * big, h + 0.5);
    if (u.epic || NEUTRALS[u.kind].buff || u.kind === 'chief' || u.kind === 'alpha') this.addLabel(g, u, h + 1.2 + (u.epic ? 0.6 : 0));
    return g;
  }

  // 身上有野怪增益的武將：對應顏色的光球繞身旋轉
  jungleOrbs(m, u, dt) {
    const ud = m.userData;
    ud.orbs = ud.orbs || {};
    const has = new Set(u.alive ? u.buffs.filter((b) => b.jg).map((b) => b.jg) : []);
    for (const k of Object.keys(JUNGLE.buffs)) {
      let o = ud.orbs[k];
      if (has.has(k) && !o) {
        o = ud.orbs[k] = new THREE.Group();
        const c = new THREE.Color(JUNGLE.buffs[k].color);
        for (let i = 0; i < 2; i++) { const sp = new THREE.Sprite(spriteMat(c, 0.95)); sp.scale.setScalar(i ? 0.5 : 1.1); o.add(sp); }
        const ring = new THREE.Mesh(new THREE.RingGeometry(1.35, 1.6, 40), additive(c, 0.55, ringTex)); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.1; ring.userData.ring = true; o.add(ring);
        m.add(o);
      }
      if (o) {
        o.visible = has.has(k);
        const i = Object.keys(JUNGLE.buffs).indexOf(k), a = (this.clock || 0) * 2.4 + i * 2.1;
        o.children.forEach((c) => { if (c.isSprite) c.position.set(Math.cos(a) * 1.5, 2.2 + Math.sin((this.clock || 0) * 3 + i) * 0.3, Math.sin(a) * 1.5); });
      }
    }
  }

  makeTower(u) {
    const g = new THREE.Group();
    const team = TEAM_COL[u.team];
    const stone = this.mat('#7c776c', { roughness: 0.95, flatShading: true }), wood = this.mat('#5b3a22'), roof = this.mat(u.team === 0 ? '#7a2a1e' : '#2e2550', { flatShading: true });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.8, 2.2, 8), stone); base.position.y = 1.1;
    const mid = new THREE.Mesh(new THREE.BoxGeometry(2.6, 3.4, 2.6), wood); mid.position.y = 3.9;
    const r1 = new THREE.Mesh(new THREE.ConeGeometry(2.9, 1.3, 4), roof); r1.position.y = 6.2; r1.rotation.y = Math.PI / 4;
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 1.6), wood); top.position.y = 7.3;
    const r2 = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.2, 4), roof); r2.position.y = 8.4; r2.rotation.y = Math.PI / 4;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), new THREE.MeshStandardMaterial({ color: team, emissive: team, emissiveIntensity: 1.2 })); gem.position.y = 9.4;
    for (const m of [base, mid, r1, top, r2]) { m.castShadow = !this.lowSpec; m.receiveShadow = true; }
    g.add(base, mid, r1, top, r2, gem, makeBanner(team, 1.6, 1.6));
    if (u.tier === 2) g.scale.setScalar(1.12);
    g.userData = { gem, kind: 'tower', h: 10 };
    this.addBars(g, u, 3.6, 0.35, 10.6);
    return g;
  }

  makeCore(u) {
    const g = new THREE.Group();
    const team = TEAM_COL[u.team];
    const bronze = this.mat('#8a6a3a', { metalness: 0.8, roughness: 0.35 });
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 6.5, 1.4, 8), this.mat('#6d665a', { flatShading: true })); plat.position.y = 0.7;
    const bowl = new THREE.Mesh(new THREE.SphereGeometry(2.8, 20, 14, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65), bronze); bowl.position.y = 5.2; bowl.scale.y = 0.9;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(2.55, 0.22, 8, 24), bronze); rim.rotation.x = Math.PI / 2; rim.position.y = 6.15;
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.25, 3.4, 8), bronze); leg.position.set(Math.cos(a) * 1.8, 2.8, Math.sin(a) * 1.8); g.add(leg);
      const ear = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.15, 6, 12, Math.PI), bronze); ear.position.set(Math.cos(a + 1) * 2.6, 6.7, Math.sin(a + 1) * 2.6); ear.rotation.y = -a; g.add(ear);
    }
    const flame = new THREE.Mesh(new THREE.ConeGeometry(1.8, 4, 12), new THREE.MeshBasicMaterial({ color: team, transparent: true, opacity: 0.75 })); flame.position.y = 8;
    const light = new THREE.PointLight(team, 30, 30); light.position.y = 8;
    g.add(plat, bowl, rim, flame, light);
    g.traverse((o) => { if (o.isMesh) o.castShadow = !this.lowSpec; });
    g.userData = { flame, kind: 'core', h: 11 };
    this.addBars(g, u, 6, 0.5, 11.5);
    return g;
  }

  addBars(g, u, w, h, y) {
    const bar = new THREE.Group();
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.12, h + 0.12), new THREE.MeshBasicMaterial({ color: '#111', transparent: true, opacity: 0.85, depthTest: false }));
    const isAlly = u.team === this.game.player.team;
    const col = u.isPlayer ? '#5dde6a' : isAlly ? '#4aa3ff' : u.team === 2 ? '#ffaa33' : '#ff4a4a';
    const fg = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: col, depthTest: false }));
    fg.geometry.translate(w / 2, 0, 0); fg.position.x = -w / 2; fg.position.z = 0.01;
    bg.renderOrder = 10; fg.renderOrder = 11;
    bar.add(bg, fg);
    if (u.type === 'hero') {
      const mp = new THREE.Mesh(new THREE.PlaneGeometry(w, h * 0.4), new THREE.MeshBasicMaterial({ color: '#5a8cff', depthTest: false }));
      mp.geometry.translate(w / 2, 0, 0); mp.position.set(-w / 2, -h * 0.75, 0.01); mp.renderOrder = 11;
      const mpbg = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.12, h * 0.55), bg.material); mpbg.position.y = -h * 0.75; mpbg.renderOrder = 10;
      bar.add(mpbg, mp); g.userData.mpBar = mp;
    }
    bar.position.y = y;
    g.add(bar);
    g.userData.bar = bar; g.userData.hpBar = fg;
  }

  addLabel(g, u, y) {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sp.scale.set(4, 1, 1); sp.position.y = y; sp.renderOrder = 12;
    g.add(sp);
    g.userData.label = { cv, tex, level: -1 };
  }

  drawLabel(ud, u) {
    const L = ud.label; if (L.level === u.level) return;
    L.level = u.level;
    const g = L.cv.getContext('2d'); g.clearRect(0, 0, 256, 64);
    g.font = 'bold 30px "Noto Serif TC", "Microsoft JhengHei", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,0.85)';
    const txt = u.type === 'hero' ? `${u.level}  ${u.name}` : u.name;
    g.strokeText(txt, 128, 32); g.fillStyle = u.team === 2 ? '#ffd08a' : u.team === this.game.player.team ? '#f6e7b8' : '#ffb4b4'; g.fillText(txt, 128, 32);
    L.tex.needsUpdate = true;
  }

  meshFor(u) {
    let m = this.meshes.get(u.id);
    if (!m) {
      m = u.type === 'hero' ? this.makeHero(u) : u.type === 'neutral' ? this.makeNeutral(u) : u.type === 'tower' ? this.makeTower(u) : u.type === 'core' ? this.makeCore(u) : this.makeCreep(u);
      m.position.set(u.x, 0, u.z);
      this.scene.add(m); this.meshes.set(u.id, m);
    }
    return m;
  }

  // ── 特效 ─────────────────────────────────────────
  addFx(obj, life, update) { this.scene.add(obj); this.fx.push({ obj, life, t: 0, update }); }

  // 貼地的圖樣（光環、法陣、光暈）
  decal(x, z, size, col, tex, life, update, follow) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), additive(col, 1, tex));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.18, z); m.scale.setScalar(size);
    this.addFx(m, life, (f, k) => {
      if (follow) { const u = this.unitById(follow); if (u && u.alive) m.position.set(u.x, 0.18, u.z); else m.visible = false; }
      update(m, f, k);
    });
    return m;
  }

  ringFx(x, z, r, col, life = 0.5, fill = false, follow = null) {
    if (fill) return this.decal(x, z, r * 2.2, col, glowTex, life, (m, f, k) => { m.material.opacity = 0.55 * (1 - k); }, follow);
    return this.decal(x, z, r * 2, col, ringTex, life, (m, f, k) => { m.scale.setScalar(r * 2 * (0.35 + 0.75 * k)); m.material.opacity = 1.4 * (1 - k); }, follow);
  }

  circleFx(x, z, r, col, life, follow = null, spin = 1.5) {
    return this.decal(x, z, r * 2, col, circleTex, life, (m, f, k) => {
      m.rotation.z = f.t * spin;
      const fadeIn = Math.min(1, f.t / 0.15);
      m.material.opacity = 0.95 * fadeIn * (k > 0.75 ? (1 - k) / 0.25 : 1);
    }, follow);
  }

  flashSprite(x, y, z, size, col, life = 0.3) {
    const sp = new THREE.Sprite(spriteMat(col, 1));
    sp.position.set(x, y, z);
    this.addFx(sp, life, (f, k) => { sp.scale.setScalar(size * (0.6 + 0.8 * k)); sp.material.opacity = 1 - k; });
  }

  // 回城：腳下旋轉法陣＋逐漸升起的光柱與光點；完成時原地與泉水各一道光柱
  recallFx(e) {
    const tp = e.kind === 'tp';
    const col = new THREE.Color(tp ? '#ffb85a' : '#8fd8ff'), gold = new THREE.Color(tp ? '#fff0c0' : '#ffe7a0');
    if (e.state === 'start') {
      const id = e.unit, T = e.dur || GAME.recallTime;
      const alive = () => { const u = this.unitById(id); return u && u.alive && u.recall ? u : null; };
      const end = (f) => { f.t = f.life; };
      // 傳送：目的地也出現法陣（敵人看得到你要傳去哪）
      if (tp && e.dest) this.decal(e.dest.x, e.dest.z, 4, col, circleTex, T + 0.3, (m, f) => {
        const u = alive(); if (!u) return end(f);
        const k = u.recall.t / T; m.rotation.z = -f.t * (2 + k * 5); m.material.opacity = Math.min(1, f.t / 0.3) * (0.5 + k * 0.5); m.scale.setScalar(4 + Math.sin(f.t * 6) * 0.2);
      });
      this.decal(e.x, e.z, 5, col, circleTex, T + 0.3, (m, f) => {
        const u = alive(); if (!u) return end(f);
        const k = u.recall.t / T;
        m.position.set(u.x, 0.2, u.z); m.rotation.z = f.t * (1.5 + k * 5);
        m.scale.setScalar(5 - k * 1.6); m.material.opacity = Math.min(1, f.t / 0.3) * (0.7 + k * 0.3);
      });
      this.decal(e.x, e.z, 3.4, gold, ringTex, T + 0.3, (m, f) => {
        const u = alive(); if (!u) return end(f);
        m.position.set(u.x, 0.22, u.z); m.rotation.z = -f.t * 2; m.material.opacity = 0.5 + 0.4 * Math.sin(f.t * 8);
      });
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 1, 20, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      let acc = 0;
      this.addFx(pil, T + 0.3, (f) => {
        const u = alive(); if (!u) return end(f);
        const k = u.recall.t / T, h = 1 + k * 9;
        pil.scale.set(1, h, 1); pil.position.set(u.x, h / 2, u.z); pil.material.opacity = 0.12 + k * 0.3;
        acc += 1 / 60; if (acc > 0.12) { acc = 0; this.particles(u.x, u.z, Math.random() < 0.5 ? col : gold, 2, 0.9, 0.9, 3 + k * 4, 0.35, -2, 0.3); }
      });
    } else if (e.state === 'done') {
      for (const [x, z] of [[e.fromX, e.fromZ], [e.x, e.z]]) {
        this.pillarFx(x, z, 1.8, col, 0.9, 16);
        this.flashSprite(x, 2, z, 6, col, 0.45);
        this.particles(x, z, gold, 22, 0.6, 1.1, 7, 0.5, -1);
        this.ringFx(x, z, 3.5, col, 0.6);
      }
      this.flash(e.x, e.z, col, 50);
    } else if (e.state === 'cancel') {
      this.particles(e.x, e.z, col, 10, 1.2, 0.5, 2, 0.4, 6, 0.4);
    }
  }

  pillarFx(x, z, r, col, life = 0.6, h = 8) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.7, h, 24, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.set(x, h / 2, z);
    this.addFx(m, life, (f, k) => { m.scale.set(1 - k * 0.5, 0.4 + k * 1.1, 1 - k * 0.5); m.position.y = h / 2 * (0.4 + k * 1.1); m.material.opacity = 0.6 * (1 - k); });
  }

  particles(x, z, col, n = 14, spread = 2, life = 0.7, up = 5, size = 0.7, gravity = 9, y0 = 1) {
    if (!this.hi) n = Math.ceil(n * 0.5);
    const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) { pos[i * 3] = x; pos[i * 3 + 1] = y0; pos[i * 3 + 2] = z; vel.push([(Math.random() - 0.5) * spread * 4, Math.random() * up + 1, (Math.random() - 0.5) * spread * 4]); }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: col, size, map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    let last = 0;
    this.addFx(pts, life, (f, k) => {
      const dt = f.t - last; last = f.t;
      const a = geo.attributes.position.array;
      for (let i = 0; i < n; i++) { a[i * 3] += vel[i][0] * dt; a[i * 3 + 1] += vel[i][1] * dt; a[i * 3 + 2] += vel[i][2] * dt; vel[i][1] -= gravity * dt; }
      geo.attributes.position.needsUpdate = true; pts.material.opacity = 1 - k * k;
    });
  }

  // 完整的爆發：閃光＋衝擊波＋光暈＋火花＋點光源
  boom(x, z, r, col, { big = false, sparks = true } = {}) {
    this.flashSprite(x, 1.5, z, r * (big ? 3.4 : 2.4), col, big ? 0.45 : 0.3);
    this.ringFx(x, z, r * 1.15, col, big ? 0.7 : 0.45);
    this.ringFx(x, z, r, col, 0.35, true);
    if (sparks) this.particles(x, z, col, big ? 46 : 22, r * 0.45, big ? 1.0 : 0.7, big ? 9 : 6, big ? 0.9 : 0.7);
    this.flash(x, z, col, big ? 140 : 55);
  }

  unitById(id) { return this.game.units.find((u) => u.id === id); }

  consumeEvents(events) {
    const me = this.game.player;
    for (const e of events) {
      if (e.type === 'death') {
        if (e.utype === 'hero') {
          this.flashSprite(e.x, 2, e.z, 7, new THREE.Color('#bcd8ff'), 0.5);
          this.particles(e.x, e.z, '#cfe2ff', 30, 0.5, 1.8, 3, 0.8, -1.5); // 魂魄上升
          this.ringFx(e.x, e.z, 3, new THREE.Color('#ffffff'), 0.6);
        } else if (e.utype === 'tower' || e.utype === 'core') {
          const c = TEAM_COL[e.team];
          this.boom(e.x, e.z, 8, c, { big: true });
          this.particles(e.x, e.z, '#ffb060', 70, 4, 1.8, 12, 1.2);
          this.pillarFx(e.x, e.z, 4, c, 1.4, 24);
          this.shake = Math.max(this.shake, e.utype === 'core' ? 1.6 : 0.9);
        } else if (e.utype === 'neutral' && e.epic) {
          const c = new THREE.Color('#8fd8ff');
          this.boom(e.x, e.z, 9, c, { big: true });
          this.pillarFx(e.x, e.z, 4, c, 1.6, 28);
          this.particles(e.x, e.z, '#bfe8ff', 80, 5, 1.8, 12, 1.2);
          this.shake = Math.max(this.shake, 1.2);
        } else this.particles(e.x, e.z, e.utype === 'neutral' ? '#e8b070' : '#d8c8b0', e.utype === 'neutral' ? 10 : 6, 1, 0.6, 3, 0.5);
      } else if (e.type === 'jungle') {
        const c = new THREE.Color(JUNGLE.buffs[e.kind].color);
        const hs = e.kind === 'kui' ? this.game.units.filter((u) => u.type === 'hero' && u.alive && u.team === e.team) : [this.unitById(e.unit)].filter(Boolean);
        for (const h of hs) { this.pillarFx(h.x, h.z, 1.4, c, 1.2, 10); this.circleFx(h.x, h.z, 2.6, c, 1.4, h.id, 3); this.particles(h.x, h.z, c, 24, 0.5, 1.2, 6, 0.6, 1); }
      } else if (e.type === 'camp' && e.epic) {
        const c = new THREE.Color('#8fd8ff');
        this.pillarFx(e.x, e.z, 3, c, 1.4, 30); this.flash(e.x, e.z, c, 150); this.ringFx(e.x, e.z, 9, c, 0.9);
      } else if (e.type === 'combine') {
        const gold = new THREE.Color('#ffd35a');
        this.circleFx(e.x, e.z, 2.6, gold, 1.0, e.unit, 4);
        this.particles(e.x, e.z, gold, 26, 0.3, 1.0, 6, 0.5, 3, 1.4);
        this.flashSprite(e.x, 2, e.z, 4, gold, 0.4);
      } else if (e.type === 'recall') {
        this.recallFx(e);
      } else if (e.type === 'level') {
        const gold = new THREE.Color('#ffd35a');
        this.pillarFx(e.x, e.z, 1.6, gold, 1.1, 9);
        this.circleFx(e.x, e.z, 3, gold, 1.2, e.unit, 3);
        this.particles(e.x, e.z, gold, 24, 0.4, 1.2, 6, 0.6, 2);
      } else if (e.type === 'cast') {
        const u = this.unitById(e.unit), um = this.meshes.get(e.unit); if (!u) continue;
        if (um) { um.userData.cast = { kind: e.kind, t: 0, dur: CAST_DUR[e.kind] || 0.4, ult: e.i === 3 }; this.sfx.handFlare(um, e.el, e.i === 3); }
        if (e.i !== 3) continue;
        // 大招：腳下大法陣＋光柱＋光源＋書法字幕
        const c = elCol(e.el);
        const near = Math.hypot(u.x - me.x, u.z - me.z) < 30;
        if (e.isPlayer) { this.sfx.ultCutIn(e.name, u.def.name, e.el, true); this.punch = 0.22; }
        else if (near) this.sfx.ultCutIn(e.name, u.def.name, e.el, false);
        this.sfx.rays(u.x, u.z, 5, 12, c, 1.1);
        this.particles(u.x, u.z, c, 40, 0.6, 1.4, 8, 0.8, -1);
        this.circleFx(u.x, u.z, 6, c, 1.4, null, 2.5);
        this.pillarFx(u.x, u.z, 2.2, c, 0.9, 14);
        this.flash(u.x, u.z, c, 120);
        if (Math.hypot(u.x - me.x, u.z - me.z) < 30) this.shake = Math.max(this.shake, 0.35);
      } else if (e.type === 'attack' && e.utype === 'hero' && e.melee) {
        const u = this.unitById(e.unit), um = this.meshes.get(e.unit);
        if (u && um) this.sfx.swing(um, u.def.skills[0].el, u.role === 'tank' || u.role === 'fighter');
      } else if (e.type === 'attack' && (e.utype === 'tower' || e.utype === 'core')) {
        const u = this.unitById(e.unit); if (u) this.flashSprite(u.x, u.type === 'core' ? 8 : 9.4, u.z, 4, TEAM_COL[u.team], 0.25);
      } else if (e.type === 'fx') this.skillFx(e);
    }
  }

  skillFx(e) {
    const col = elCol(e.el);
    switch (e.fx) {
      case 'burst':
        if (e.soft) { this.circleFx(e.x, e.z, e.r, col, 0.9); this.flash(e.x, e.z, col, 40); }
        else this.boom(e.x, e.z, e.r, col, { big: e.r >= 5 || e.shake, sparks: false });
        this.sfx.burst(e.x, e.z, e.r, e.el, e.r >= 5 || e.shake, e.soft);
        if (e.shake) this.shake = Math.max(this.shake, 0.5);
        break;
      case 'warn': {
        const life = e.t || 0.4;
        this.circleFx(e.x, e.z, e.r, col, life + 0.1, null, 3);
        this.decal(e.x, e.z, e.r * 2.2, col, glowTex, life, (m, f, k) => { m.material.opacity = 0.2 + 0.4 * k; });
        break;
      }
      case 'pulse': this.ringFx(e.x, e.z, e.r, col, 0.45, false, e.follow); break;
      case 'spark': this.flashSprite(e.x, 1.4, e.z, 3, col, 0.2); this.particles(e.x, e.z, col, 10, 0.8, 0.4, 3, 0.5); break;
      case 'blink': {
        const near = [...this.meshes.entries()].find(([id]) => { const u = this.unitById(id); return u && u.type === 'hero' && Math.hypot(u.x - e.x, u.z - e.z) < 0.5; });
        if (near) this.sfx.ghost(near[1], col);
        this.sfx.vortex(e.x, e.z, 1.8, col, 0.5, false);
      }
        this.flashSprite(e.x, 1.5, e.z, 5, col, 0.35); this.particles(e.x, e.z, col, 22, 0.5, 0.7, 7, 0.6); this.ringFx(e.x, e.z, 2, col, 0.4); this.flash(e.x, e.z, col, 35);
        break;
      case 'stun': {
        const g = new THREE.Group();
        for (let i = 0; i < 3; i++) { const s = new THREE.Sprite(spriteMat(new THREE.Color('#ffe680'), 1)); s.scale.setScalar(0.55); s.userData.a = (i / 3) * Math.PI * 2; g.add(s); }
        this.addFx(g, e.t, (f) => {
          const u = this.unitById(e.follow); if (!u || !u.alive) { g.visible = false; return; }
          g.position.set(u.x, 3.6, u.z);
          for (const s of g.children) { const a = s.userData.a + f.t * 6; s.position.set(Math.cos(a) * 0.7, Math.sin(f.t * 8 + s.userData.a) * 0.1, Math.sin(a) * 0.7); }
        });
        break;
      }
      case 'slash': {
        this.flashSprite(e.x, 1.5, e.z, 5, col, 0.25); this.particles(e.x, e.z, col, 18, 1.2, 0.5, 4, 0.6); this.flash(e.x, e.z, col, 40);
        const arc = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.2, 24, 1, 0, Math.PI), additive(col, 1, null));
        arc.position.set(e.x, 1.6, e.z); arc.rotation.set(-0.6, Math.random() * 6, Math.random() * 0.6);
        this.addFx(arc, 0.25, (f, k) => { arc.material.opacity = 1 - k; arc.scale.setScalar(1 + k * 0.6); });
        break;
      }
      case 'trail': {
        const u = this.unitById(e.follow);
        if (!u) break;
        let acc = 0;
        this.addFx(new THREE.Object3D(), e.t + 0.05, () => {
          acc++;
          if (acc % 2 === 0) { this.particles(u.x, u.z, col, 5, 0.3, 0.45, 2, 0.8); this.flashSprite(u.x, 1.4, u.z, 2.6, col, 0.25); }
          if (acc % 3 === 1) { const um = this.meshes.get(u.id); if (um) this.sfx.ghost(um, col); }
        });
        break;
      }
      case 'buff': {
        const u = this.unitById(e.follow);
        if (!u) break;
        const life = Math.min(e.t, 8);
        this.circleFx(u.x, u.z, e.aura || 1.8, col, life, u.id, 1.2);
        const m = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 3.4, 20, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
        let acc = 0;
        this.addFx(m, life, (f, k) => {
          if (!u.alive) { m.visible = false; return; }
          m.position.set(u.x, 1.7, u.z); m.material.opacity = 0.18 * (1 - k * 0.5) * (0.7 + 0.3 * Math.sin(f.t * 8));
          if (++acc % 6 === 0) this.particles(u.x, u.z, col, 3, 0.3, 0.8, 2, 0.45, -1);
        });
        this.flash(u.x, u.z, col, 30);
        break;
      }
      case 'bolt': {
        const pts = [];
        for (let i = 0; i <= 10; i++) { const k = i / 10; const j = i % 10 ? 1 : 0; pts.push(new THREE.Vector3(e.x1 + (e.x2 - e.x1) * k + j * (Math.random() - 0.5) * 1.4, 1.6 + j * Math.random() * 1.2, e.z1 + (e.z2 - e.z1) * k + j * (Math.random() - 0.5) * 1.4)); }
        const curve = new THREE.CatmullRomCurve3(pts);
        const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.12, 5), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        this.addFx(tube, 0.35, (f, k) => { tube.material.opacity = 1 - k; });
        this.flashSprite(e.x2, 1.6, e.z2, 3.5, col, 0.3); this.particles(e.x2, e.z2, col, 10, 0.6, 0.4, 3, 0.5); this.flash(e.x2, e.z2, col, 40);
        break;
      }
      case 'cone': {
        const ang = e.ang * Math.PI / 180;
        const m = new THREE.Mesh(new THREE.CircleGeometry(e.r, 32, -ang / 2, ang), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
        m.rotation.x = -Math.PI / 2; m.rotation.z = e.dir - Math.PI / 2; m.position.set(e.x, 0.3, e.z);
        this.addFx(m, 0.35, (f, k) => { m.material.opacity = 0.7 * (1 - k); m.scale.setScalar(0.5 + 0.5 * k); });
        const arc = new THREE.Mesh(new THREE.RingGeometry(e.r * 0.85, e.r, 32, 1, -ang / 2, ang), new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(2), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
        arc.rotation.x = -Math.PI / 2; arc.rotation.z = e.dir - Math.PI / 2; arc.position.set(e.x, 1.2, e.z);
        this.addFx(arc, 0.3, (f, k) => { arc.material.opacity = 1 - k; arc.scale.setScalar(0.4 + 0.7 * k); });
        for (let i = 0; i < 4; i++) { const a = e.dir + (i / 3 - 0.5) * ang; this.particles(e.x + Math.sin(a) * e.r * 0.8, e.z + Math.cos(a) * e.r * 0.8, col, 5, 0.5, 0.4, 3, 0.5); }
        this.flash(e.x + Math.sin(e.dir) * e.r * 0.5, e.z + Math.cos(e.dir) * e.r * 0.5, col, 45);
        break;
      }
      case 'line': case 'lineHit': {
        const hit = e.fx === 'lineHit';
        const m = new THREE.Mesh(new THREE.PlaneGeometry(e.w, e.len), new THREE.MeshBasicMaterial({ color: hit ? col.clone().multiplyScalar(1.6) : col, transparent: true, opacity: hit ? 0.9 : 0.25, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
        m.rotation.set(-Math.PI / 2, 0, e.dir + Math.PI);
        m.position.set(e.x + Math.sin(e.dir) * e.len / 2, 0.3, e.z + Math.cos(e.dir) * e.len / 2);
        this.addFx(m, hit ? 0.4 : e.t, (f, k) => { m.material.opacity = (hit ? 0.9 : 0.15 + 0.3 * k) * (1 - (hit ? k : 0)); if (hit) m.scale.x = 1 + k * 1.2; });
        if (hit) {
          for (let i = 0; i <= 6; i++) { const px = e.x + Math.sin(e.dir) * e.len * i / 6, pz = e.z + Math.cos(e.dir) * e.len * i / 6; this.particles(px, pz, col, 6, 0.5, 0.5, 4, 0.6); this.flashSprite(px, 1.2, pz, 3, col, 0.3); }
          this.flash(e.x + Math.sin(e.dir) * e.len / 2, e.z + Math.cos(e.dir) * e.len / 2, col, 70);
        }
        break;
      }
    }
  }
  // ── 點選 ─────────────────────────────────────────
  groundPoint(cx, cy) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(v, this.camera);
    const p = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this.groundPlane, p)) return null;
    return { x: p.x, z: p.z };
  }

  pickUnit(cx, cy, enemyOnly = true) {
    const g = this.groundPoint(cx, cy);
    if (!g) return null;
    const me = this.game.player;
    let best = null, bd = Infinity;
    for (const u of this.game.units) {
      if (!u.alive || (enemyOnly && u.team === me.team)) continue;
      if (u.team !== me.team && this.game.isInvis(u)) continue;
      // 點在模型身體上（往上偏）也算
      const h = u.type === 'hero' ? 1.2 : u.type === 'tower' ? 3 : u.type === 'core' ? 3 : 0.6;
      const dx = g.x - u.x, dz = g.z - (u.z - h * 0.55);
      const dd = Math.min(dx * dx + dz * dz, (g.x - u.x) ** 2 + (g.z - u.z) ** 2);
      const rr = (u.r || 0.6) + 1.1;
      if (dd < rr * rr && dd < bd) { bd = dd; best = u; }
    }
    return best;
  }

  project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height, vis: v.z < 1 };
  }

  // ── 每幀更新 ─────────────────────────────────────
  update(dt) {
    const game = this.game, me = game.player;
    const seen = new Set();
    for (const u of game.units) {
      const m = this.meshFor(u);
      seen.add(u.id);
      const ud = m.userData;
      if (u.type === 'hero') {
        m.visible = u.alive && !(u.team !== me.team && game.isInvis(u));
        const invisSelf = u.alive && game.isInvis(u);
        if (ud.invis !== invisSelf) {
          ud.invis = invisSelf;
          ud.body.traverse((o) => { if (o.isMesh) { const m = o.material; if (m.userData.base === undefined) m.userData.base = { t: m.transparent, o: m.opacity }; m.transparent = invisSelf || m.userData.base.t; m.opacity = invisSelf ? 0.35 * m.userData.base.o : m.userData.base.o; m.needsUpdate = true; } });
        }
        m.position.x += (u.x - m.position.x) * Math.min(1, dt * 20);
        m.position.z += (u.z - m.position.z) * Math.min(1, dt * 20);
        m.position.y = u.hop || 0;
        this.drawLabel(ud, u);
        this.jungleOrbs(m, u, dt);
      } else if (u.type === 'tower' || u.type === 'core') {
        if (!u.alive) {
          if (!ud.ruined) { ud.ruined = true; m.traverse((o) => { if (o.isMesh && o.material.color) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.35); o.material.emissiveIntensity = 0; } if (o.isLight) o.intensity = 0; }); m.scale.y = 0.35; ud.bar.visible = false; }
        } else {
          if (ud.gem) { ud.gem.rotation.y += dt * 1.5; ud.gem.material.emissiveIntensity = game.targetable(u) === 'invuln' ? 0.3 : 1.2; }
          if (ud.flame) { ud.flame.scale.set(1 + Math.sin(game.time * 6) * 0.08, 1 + Math.sin(game.time * 9) * 0.15, 1); }
        }
      } else {
        m.visible = true;
        if (ud.label) this.drawLabel(ud, u);
        if (!u.alive) { m.position.y -= dt * 1.5; ud.bar.visible = false; if (ud.label && ud.labelSp !== false) { ud.labelSp = false; m.children.forEach((c) => { if (c.isSprite) c.visible = false; }); } }
        else { m.position.x += (u.x - m.position.x) * Math.min(1, dt * 20); m.position.z += (u.z - m.position.z) * Math.min(1, dt * 20); }
      }
      if (u.alive) {
        if (ud.body) {
          const cur = ud.faceY ?? ud.body.rotation.y; let d = u.face - cur; d = Math.atan2(Math.sin(d), Math.cos(d));
          ud.faceY = cur + d * Math.min(1, dt * 14);
          ud.body.rotation.y = ud.faceY;
          const mv = (u.moving = Math.max(0, (u.moving || 0) - dt)) > 0;
          const t = game.time * 11;
          if (ud.legL) { ud.legL.rotation.x = mv ? Math.sin(t) * 0.6 : 0; ud.legR.rotation.x = mv ? -Math.sin(t) * 0.6 : 0; }
          ud.body.position.y = mv ? Math.abs(Math.sin(t)) * 0.12 : 0;
          if (ud.arm) ud.arm.rotation.x = u.anim > 0 ? -Math.sin((u.anim / 0.45) * Math.PI) * 1.8 : (mv ? Math.sin(t) * 0.3 : 0);
          if (ud.cape) ud.cape.rotation.x = 0.12 + (mv ? 0.35 : 0) + Math.sin(game.time * 3) * 0.05;
          if (ud.extra) ud.extra(game.time + u.id, mv);
          ud.body.rotation.x = 0;
          if (ud.kind === 'neutral' && u.anim > 0) ud.body.rotation.x = -Math.sin(Math.min(1, u.anim / 0.3) * Math.PI) * (u.epic ? 0.18 : 0.3);
          if (ud.cast) {
            ud.cast.t += dt;
            const k = ud.cast.t / ud.cast.dur;
            if (k >= 1) ud.cast = null;
            else {
              const ps = castPose(ud, ud.cast.kind, k, ud.cast.ult);
              if (ps.arm !== null && ud.arm) ud.arm.rotation.x = ps.arm;
              if (ps.armL !== null && ud.armL) ud.armL.rotation.x = ps.armL;
              ud.body.rotation.x = ps.lean; ud.body.rotation.y = ud.faceY + ps.spin; ud.body.position.y += ps.lift;
            }
          }
        }
        const ratio = Math.max(0, u.hp / u.maxHp);
        ud.hpBar.scale.x = Math.max(0.001, ratio);
        if (ud.mpBar) ud.mpBar.scale.x = Math.max(0.001, u.mp / u.maxMp);
        ud.bar.visible = ratio < 0.999 || u.type === 'hero' || STRUCTV[u.type];
        ud.bar.quaternion.copy(this.camera.quaternion);
        if (ud.bar.parent !== m) m.add(ud.bar);
      }
    }
    for (const [id, m] of this.meshes) if (!seen.has(id)) { this.scene.remove(m); this.meshes.delete(id); }

    // 投射物
    const live = new Set();
    for (const p of game.projectiles) {
      live.add(p);
      let m = this.projMeshes.get(p);
      if (!m) {
        m = this.sfx.projectile(p);
        this.scene.add(m); this.projMeshes.set(p, m);
      }
      m.position.set(p.x, p.y || 1.3, p.z);
      if (p.vx !== undefined) m.rotation.y = Math.atan2(p.vx, p.vz);
      this.sfx.projectileTick(p, m, dt);
    }
    for (const [p, m] of this.projMeshes) if (!live.has(p)) { this.scene.remove(m); this.projMeshes.delete(p); const pc = elCol(p.el); if (!p.atk) { this.flashSprite(m.position.x, m.position.y, m.position.z, 3.5, pc, 0.3); this.particles(m.position.x, m.position.z, pc, 12, 0.6, 0.45, 3, 0.6, 9, m.position.y); this.ringFx(m.position.x, m.position.z, 1.4, pc, 0.3); } else this.flashSprite(m.position.x, m.position.y, m.position.z, 1.4, pc, 0.15); }

    // 持續區域
    const liveZ = new Set();
    for (const z of game.zones) {
      liveZ.add(z);
      let m = this.zoneMeshes.get(z);
      if (!m) {
        const col = elCol(z.el);
        m = new THREE.Group();
        const disc = new THREE.Mesh(new THREE.CircleGeometry(z.r, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
        const ring = new THREE.Mesh(new THREE.RingGeometry(z.r * 0.94, z.r, 64), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false }));
        const inner = new THREE.Mesh(new THREE.PlaneGeometry(z.r * 2, z.r * 2), additive(col, 0.85, circleTex));
        for (const o of [disc, ring, inner]) o.rotation.x = -Math.PI / 2;
        m.add(disc, ring, inner); m.userData = { inner };
        m.position.set(z.x, 0.18, z.z);
        this.scene.add(m); this.zoneMeshes.set(z, m);
      }
      m.userData.inner.rotation.z += dt * 1.5;
      this.sfx.zoneTick(z, dt);
    }
    for (const [z, m] of this.zoneMeshes) if (!liveZ.has(z)) { this.scene.remove(m); this.zoneMeshes.delete(z); }

    // 特效
    for (const f of this.fx) { f.t += dt; const k = Math.min(1, f.t / f.life); f.update && f.update(f, k); }
    this.fx = this.fx.filter((f) => { if (f.t >= f.life) { this.scene.remove(f.obj); if (!f.obj.userData.noDispose) f.obj.traverse?.((o) => { o.geometry?.dispose(); }); return false; } return true; });
    if (this.clickMark.material.opacity > 0) { this.clickMark.material.opacity -= dt * 2.5; this.clickMark.scale.multiplyScalar(1 - dt * 1.5); }
    this.clock = (this.clock || 0) + dt;
    this.scenery.update(dt, this.clock, this.camTarget);
    for (const l of this.flashLights) l.intensity *= Math.max(0, 1 - dt * 7);

    // 鏡頭跟隨
    const focus = this.cameraFocus || me;
    this.camTarget.lerp(new THREE.Vector3(focus.x, 0, focus.z), Math.min(1, dt * 6));
    this.punch = Math.max(0, this.punch - dt * 0.5);
    const zoom = this.zoom * (this.portrait ? 1.35 : 1) * (1 - Math.sin(Math.min(1, this.punch / 0.22) * Math.PI) * 0.18);
    const off = new THREE.Vector3(0, 40 * zoom, 27 * zoom);
    this.camera.position.copy(this.camTarget).add(off);
    if (this.shake > 0) { this.camera.position.x += (Math.random() - 0.5) * this.shake; this.camera.position.y += (Math.random() - 0.5) * this.shake; this.shake = Math.max(0, this.shake - dt * 2); }
    this.camera.lookAt(this.camTarget.x, 0, this.camTarget.z - 1.5);
    this.sun.position.set(this.camTarget.x - 30, 60, this.camTarget.z + 25);
    this.sun.target.position.copy(this.camTarget);
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }
}
const STRUCTV = { tower: 1, core: 1 };

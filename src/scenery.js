// 戰場地景：地面貼圖、河水、草花樹林、竹林、石燈籠、城牆牌坊樓閣、環境粒子。純裝飾，不影響遊戲規則。
import * as THREE from 'three';
import { MAP, GAME, campList } from './config.js';
import { glowTex, circleTex, additive, waterMaterial } from './fxkit.js';

const S = MAP.size;
const TEAM_COL = GAME.teams.map((t) => new THREE.Color(t.color));
const ROOF_COL = ['#8a2b1c', '#3b2466'];
const rand = (a, b) => a + Math.random() * (b - a);

function lanePaths() { return Object.values(MAP.lanes).map((pts) => pts.map(([x, z]) => ({ x, z }))); }
function distToLanes(x, z) {
  let best = Infinity;
  for (const pts of Object.values(MAP.lanes)) for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    const px = ax + dx * t - x, pz = az + dz * t - z;
    best = Math.min(best, Math.hypot(px, pz));
  }
  return best;
}
const riverDist = (x, z) => Math.abs(x - z) / Math.SQRT2;
const nearBase = (x, z, r) => MAP.bases.some((b) => Math.hypot(b.x - x, b.z - z) < r);
const CAMPS = campList();
const campR = (c) => (c.epic ? 13 : c.kind === 'tiger' || c.kind === 'crane' ? 9 : 7.5);
const nearCamp = (x, z, pad = 0) => CAMPS.some((c) => Math.hypot(c.x - x, c.z - z) < campR(c) + pad);

export class Scenery {
  constructor(scene, quality = 'high') {
    this.scene = scene;
    this.hi = quality === 'high';
    this.updaters = [];
    this.buildGround();
    this.buildWater();
    this.buildFlora();
    this.buildLanterns();
    this.buildBases();
    this.buildBridge();
    this.buildCamps();
    this.buildMountains();
    this.buildAmbient();
  }

  // 實例化網格：依 40×40 的地圖格切塊，讓鏡頭外的格子被剔除
  inst(geo, mat, list, colors, shadow = true) {
    const T = 40, tiles = new Map();
    list.forEach((t, i) => {
      const key = Math.floor(t.x / T) + ',' + Math.floor(t.z / T);
      if (!tiles.has(key)) tiles.set(key, []);
      tiles.get(key).push(i);
    });
    const o = new THREE.Object3D(), out = [];
    for (const idx of tiles.values()) {
      const m = new THREE.InstancedMesh(geo, mat, idx.length);
      idx.forEach((li, j) => {
        const t = list[li];
        o.position.set(t.x, t.y || 0, t.z); o.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
        o.scale.set(t.sx ?? t.s ?? 1, t.sy ?? t.s ?? 1, t.sz ?? t.s ?? 1); o.updateMatrix();
        m.setMatrixAt(j, o.matrix);
        if (colors) m.setColorAt(j, colors[li]);
      });
      m.computeBoundingSphere();
      m.castShadow = shadow && this.hi; m.receiveShadow = true;
      this.scene.add(m); out.push(m);
    }
    return out;
  }

  // ── 地面貼圖 ───────────────────────────────────
  buildGround() {
    const N = this.hi ? 3072 : 2048, cv = document.createElement('canvas'); cv.width = cv.height = N;
    const g = cv.getContext('2d');
    const P = (v) => (v / S + 0.5) * N, U = N / S;
    // 草地
    const grd = g.createRadialGradient(N / 2, N / 2, N * 0.05, N / 2, N / 2, N * 0.75);
    grd.addColorStop(0, '#5f7d38'); grd.addColorStop(0.6, '#456a2c'); grd.addColorStop(1, '#2c4420');
    g.fillStyle = grd; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 260; i++) { // 大塊明暗
      const x = Math.random() * N, y = Math.random() * N, r = rand(20, 90) * U;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      const c = Math.random() < 0.5 ? 'rgba(30,50,15,0.22)' : 'rgba(140,160,60,0.16)';
      gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    for (let i = 0; i < (this.hi ? 60000 : 26000); i++) { // 草紋
      const x = Math.random() * N, y = Math.random() * N;
      g.fillStyle = `rgba(${40 + Math.random() * 90},${70 + Math.random() * 80},${20 + Math.random() * 30},${0.1 + Math.random() * 0.2})`;
      g.fillRect(x, y, 1 + Math.random() * 2 * U / 9, 2 + Math.random() * 5 * U / 9);
    }
    // 河岸沙地與河床
    g.lineCap = 'round';
    const river = () => { g.beginPath(); g.moveTo(P(-125), P(-125)); g.lineTo(P(125), P(125)); };
    g.strokeStyle = '#7d7051'; g.lineWidth = 24 * U; river(); g.stroke();
    g.strokeStyle = '#8f8160'; g.lineWidth = 20 * U; river(); g.stroke();
    g.strokeStyle = '#1d3a52'; g.lineWidth = 16 * U; river(); g.stroke();
    for (let i = 0; i < 900; i++) { // 河岸卵石
      const t = rand(-125, 125), side = Math.random() < 0.5 ? -1 : 1, off = side * rand(8, 11.5);
      const x = t + off / Math.SQRT2 * -1, z = t + off / Math.SQRT2;
      g.fillStyle = `hsl(35,${10 + Math.random() * 15}%,${45 + Math.random() * 25}%)`;
      g.beginPath(); g.ellipse(P(x), P(z), rand(0.2, 0.6) * U, rand(0.15, 0.45) * U, Math.random() * 3, 0, 7); g.fill();
    }
    // 野怪營地的泥土空地
    for (const c of CAMPS) {
      const r = campR(c) * U, gr = g.createRadialGradient(P(c.x), P(c.z), 0, P(c.x), P(c.z), r);
      gr.addColorStop(0, c.epic ? '#4a4a58' : '#6e5a3c'); gr.addColorStop(0.7, c.epic ? '#55556a' : '#7a6546'); gr.addColorStop(1, 'rgba(90,80,50,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(P(c.x), P(c.z), r, 0, 7); g.fill();
    }
    // 石板路
    for (const pts of lanePaths()) {
      g.lineJoin = 'round';
      for (const [w, col] of [[14, 'rgba(60,48,30,0.8)'], [11, '#776445'], [9, '#8b7853']]) {
        g.strokeStyle = col; g.lineWidth = w * U;
        g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(P(p.x), P(p.z)) : g.moveTo(P(p.x), P(p.z)))); g.stroke();
      }
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z);
        const tx = (b.x - a.x) / L, tz = (b.z - a.z) / L, ang = Math.atan2(tz, tx);
        for (let d = 0; d < L; d += 1.05) {
          for (let k = -3.5; k <= 3.5; k += 1.4) {
            const jitter = (Math.floor(d / 1.05) % 2) * 0.7;
            const x = a.x + tx * d - tz * (k + jitter * 0.5), z = a.z + tz * d + tx * (k + jitter * 0.5);
            if (Math.abs(k + jitter * 0.5) > 4.2) continue;
            const l = 48 + Math.random() * 22;
            g.fillStyle = `hsl(${30 + Math.random() * 12},${12 + Math.random() * 10}%,${l}%)`;
            g.save(); g.translate(P(x), P(z)); g.rotate(ang + rand(-0.08, 0.08));
            const w = rand(0.85, 1.0) * U, h = rand(1.15, 1.3) * U;
            g.beginPath(); g.roundRect ? g.roundRect(-w / 2, -h / 2, w, h, 0.2 * U) : g.rect(-w / 2, -h / 2, w, h); g.fill();
            g.restore();
          }
        }
      }
      // 路緣
      g.strokeStyle = 'rgba(40,32,20,0.55)'; g.lineWidth = 0.5 * U; g.setLineDash([1.2 * U, 0.4 * U]);
      for (const side of [-1, 1]) {
        g.beginPath();
        pts.forEach((p, i) => {
          const q = pts[Math.min(i + 1, pts.length - 1)], r = pts[Math.max(i - 1, 0)];
          const dx = q.x - r.x, dz = q.z - r.z, L = Math.hypot(dx, dz) || 1;
          const x = p.x - dz / L * 4.6 * side, z = p.z + dx / L * 4.6 * side;
          i ? g.lineTo(P(x), P(z)) : g.moveTo(P(x), P(z));
        });
        g.stroke();
      }
      g.setLineDash([]);
    }
    // 本陣廣場
    MAP.bases.forEach((b, t) => {
      const R = 30 * U;
      g.fillStyle = '#6e685c'; g.beginPath(); g.arc(P(b.x), P(b.z), R, 0, 7); g.fill();
      for (let ring = 2; ring < 30; ring += 2.2) { // 環狀石板
        const n = Math.floor(ring * 2.6);
        for (let k = 0; k < n; k++) {
          const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2 - 0.02;
          g.fillStyle = `hsl(40,${6 + Math.random() * 8}%,${42 + Math.random() * 16}%)`;
          g.beginPath(); g.arc(P(b.x), P(b.z), (ring + 2.0) * U, a0, a1); g.arc(P(b.x), P(b.z), (ring + 0.15) * U, a1, a0, true); g.fill();
        }
      }
      g.strokeStyle = GAME.teams[t].color; g.lineWidth = 0.7 * U;
      for (const r of [8, 19, 29]) { g.beginPath(); g.arc(P(b.x), P(b.z), r * U, 0, 7); g.stroke(); }
    });
    // 中央八卦
    g.save(); g.translate(P(0), P(0));
    g.fillStyle = 'rgba(240,220,170,0.4)'; g.strokeStyle = 'rgba(240,220,170,0.5)'; g.lineWidth = 0.6 * U;
    for (let k = 0; k < 8; k++) {
      g.rotate(Math.PI / 4);
      for (let j = 0; j < 3; j++) {
        const y = (8.5 + j * 1.3) * U;
        if ((k >> j) & 1) { g.fillRect(-2.5 * U, y, 2 * U, 0.7 * U); g.fillRect(0.5 * U, y, 2 * U, 0.7 * U); } else g.fillRect(-2.5 * U, y, 5 * U, 0.7 * U);
      }
    }
    for (const r of [6.5, 13]) { g.beginPath(); g.arc(0, 0, r * U, 0, 7); g.stroke(); }
    g.restore();
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    this.mapCanvas = cv;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(S, S), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
    this.scene.add(ground);
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(S * 3, S * 3), new THREE.MeshStandardMaterial({ color: '#25331d', roughness: 1 }));
    outer.rotation.x = -Math.PI / 2; outer.position.y = -0.05; this.scene.add(outer);
  }

  buildWater() {
    const mat = waterMaterial();
    const water = new THREE.Mesh(new THREE.PlaneGeometry(16.5, S * 1.5, 1, 1), mat);
    water.rotation.x = -Math.PI / 2; water.rotation.z = Math.PI / 4; water.position.y = 0.06;
    this.scene.add(water);
    this.updaters.push((dt, t) => { mat.uniforms.uTime.value = t; });
  }

  // ── 草、花、樹、竹、石 ───────────────────────────
  buildFlora() {
    const spots = (n, ok) => { const out = []; for (let i = 0; i < n * 8 && out.length < n; i++) { const x = rand(-S / 2 - 12, S / 2 + 12), z = rand(-S / 2 - 12, S / 2 + 12); if (ok(x, z)) out.push({ x, z }); } return out; };
    const open = (x, z, lanePad, riverPad = 11, basePad = 33) => distToLanes(x, z) > lanePad && riverDist(x, z) > riverPad && !nearBase(x, z, basePad) && Math.hypot(x, z) > 15 && !nearCamp(x, z, lanePad > 9 ? 2 : -1);
    // 草叢
    const grass = spots(this.hi ? 5200 : 1600, (x, z) => open(x, z, 5.6, 9.5, 31));
    const gcol = grass.map(() => new THREE.Color().setHSL(rand(0.2, 0.3), rand(0.45, 0.65), rand(0.22, 0.38)));
    this.inst(new THREE.ConeGeometry(0.18, 0.7, 3), new THREE.MeshLambertMaterial(),
      grass.map((p) => ({ ...p, y: 0.3, ry: Math.random() * 6, rz: rand(-0.3, 0.3), s: rand(0.7, 1.5) })), gcol, false);
    // 野花
    const flowers = spots(this.hi ? 1400 : 500, (x, z) => open(x, z, 5.2, 9.5, 31));
    const fpal = ['#ff6f8f', '#ffd25a', '#f4f0ff', '#b98bff', '#ff8a4a'];
    const fcol = flowers.map(() => new THREE.Color(fpal[Math.floor(Math.random() * fpal.length)]));
    this.inst(new THREE.IcosahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: '#221111' }),
      flowers.map((p) => ({ ...p, y: 0.22, s: rand(0.8, 1.4) })), fcol, false);
    // 樹：松、闊葉、桃花
    const trees = spots(this.hi ? 1000 : 520, (x, z) => open(x, z, 10.5));
    const pines = [], broad = [], blossom = [];
    for (const p of trees) {
      const nearWater = riverDist(p.x, p.z) < 22, nearHome = nearBase(p.x, p.z, 55);
      const r = Math.random();
      if ((nearWater || nearHome) && r < 0.45) blossom.push(p); else if (r < 0.62) pines.push(p); else broad.push(p);
    }
    this.blossomSpots = blossom;
    const trunkM = new THREE.MeshStandardMaterial({ color: '#4a3524', roughness: 1 });
    const allTrunks = [...pines, ...broad, ...blossom].map((p) => { p.s = p.s || rand(0.7, 1.5); return { ...p, y: 0.9 * p.s, s: p.s }; });
    this.inst(new THREE.CylinderGeometry(0.22, 0.34, 1.8, 6), trunkM, allTrunks);
    const pineM = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });
    const pc = pines.map(() => new THREE.Color().setHSL(rand(0.28, 0.36), 0.45, rand(0.18, 0.28)));
    this.inst(new THREE.ConeGeometry(1.7, 3.4, 7), pineM, pines.map((p) => ({ ...p, y: 2.9 * p.s, ry: Math.random() * 6, s: p.s })), pc);
    this.inst(new THREE.ConeGeometry(1.25, 2.6, 7), pineM, pines.map((p) => ({ ...p, y: 4.4 * p.s, ry: Math.random() * 6, s: p.s })), pc);
    const leafG = new THREE.IcosahedronGeometry(1.5, 1);
    const bc = broad.map(() => new THREE.Color().setHSL(rand(0.18, 0.3), 0.5, rand(0.24, 0.36)));
    this.inst(leafG, new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true }), broad.map((p) => ({ ...p, y: 2.9 * p.s, ry: Math.random() * 6, s: p.s * rand(0.9, 1.2) })), bc);
    // 桃花：粉紅樹冠，略微自發光讓它在暮色中亮起來
    const blc = blossom.map(() => new THREE.Color().setHSL(rand(0.92, 0.98), rand(0.55, 0.8), rand(0.68, 0.8)));
    const bm = new THREE.MeshStandardMaterial({ roughness: 0.7, flatShading: true, emissive: '#5a1a30', emissiveIntensity: 0.6 });
    for (const [dx, dy, dz, sc] of [[0, 2.8, 0, 1], [0.9, 2.4, 0.5, 0.7], [-0.8, 2.5, -0.4, 0.72]]) {
      this.inst(leafG, bm, blossom.map((p) => ({ x: p.x + dx * p.s, y: dy * p.s, z: p.z + dz * p.s, ry: Math.random() * 6, s: p.s * sc })), blc);
    }
    // 竹林
    const bamboo = [];
    for (const c of spots(this.hi ? 60 : 26, (x, z) => open(x, z, 12, 14, 36))) {
      const n = 7 + Math.floor(Math.random() * 8);
      for (let i = 0; i < n; i++) { const h = rand(5, 9); bamboo.push({ x: c.x + rand(-2.2, 2.2), z: c.z + rand(-2.2, 2.2), y: h / 2, rx: rand(-0.08, 0.08), rz: rand(-0.08, 0.08), sy: h, sx: 1, sz: 1 }); }
    }
    const bambooC = bamboo.map(() => new THREE.Color().setHSL(rand(0.22, 0.3), 0.55, rand(0.35, 0.48)));
    this.inst(new THREE.CylinderGeometry(0.12, 0.14, 1, 5), new THREE.MeshStandardMaterial({ roughness: 0.6 }), bamboo, bambooC);
    this.inst(new THREE.ConeGeometry(0.6, 1.6, 5), new THREE.MeshStandardMaterial({ color: '#4f8a3a', roughness: 0.8, flatShading: true }),
      bamboo.map((b) => ({ x: b.x, z: b.z, y: b.sy - 0.5, ry: Math.random() * 6, s: rand(0.8, 1.3) })));
    // 岩石
    const rocks = spots(this.hi ? 220 : 120, (x, z) => open(x, z, 7.5, 10, 31));
    this.inst(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#7d786e', flatShading: true, roughness: 1 }),
      rocks.map((p) => { const s = rand(0.5, 1.8); return { ...p, y: s * 0.3, rx: Math.random(), ry: Math.random() * 6, sx: s, sy: s * 0.7, sz: s * rand(0.8, 1.2) }; }));
  }

  // ── 野怪營地擺設：山賊帳篷與營火、狼穴骨堆、虎巢焦石、青鸞石台、夔牛雷澤石陣 ──
  buildCamps() {
    const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true, ...o });
    const stone = M('#77736a'), wood = M('#5b3a22'), cloth = M('#8a7a5a', { side: THREE.DoubleSide }), bone = M('#e6dcc4');
    for (const c of CAMPS) {
      const g = new THREE.Group(); g.position.set(c.x, 0, c.z);
      const away = Math.atan2(c.x, c.z); // 擺設放在營地後方（遠離地圖中心）
      const back = (d, a = 0) => [Math.sin(away + a) * d, Math.cos(away + a) * d];
      if (c.kind === 'bandit') {
        for (const a of [-0.7, 0.7]) {
          const [x, z] = back(5.2, a);
          const tent = new THREE.Mesh(new THREE.ConeGeometry(1.8, 2.4, 4, 1, true), cloth); tent.position.set(x, 1.2, z); tent.rotation.y = away + a; g.add(tent);
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.9), wood); pole.position.set(x, 1.45, z); g.add(pole);
        }
        const [fx, fz] = back(2.6);
        for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), stone); st.position.set(fx + Math.cos(a) * 0.6, 0.12, fz + Math.sin(a) * 0.6); g.add(st); }
        const fire = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.9, 6), additive('#ff8a3a', 0.9)); fire.position.set(fx, 0.5, fz); g.add(fire);
        const light = new THREE.PointLight('#ff8a3a', this.hi ? 8 : 0, 9); light.position.set(fx, 1.2, fz); g.add(light);
        this.updaters.push((dt, t) => { const k = 1 + Math.sin(t * 11 + c.x) * 0.2; fire.scale.set(k, 1 + Math.sin(t * 7 + c.z) * 0.25, k); light.intensity = this.hi ? 6 + Math.sin(t * 13) * 2 : 0; });
        const flag = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.7), M('#a02a1e', { side: THREE.DoubleSide })); const [bx, bz] = back(6.5, 0); flag.position.set(bx + 0.5, 3.1, bz); g.add(flag);
        const fp = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.5), wood); fp.position.set(bx, 1.75, bz); g.add(fp);
      } else if (c.kind === 'wolf') {
        const [x, z] = back(4.8);
        const den = new THREE.Mesh(new THREE.SphereGeometry(2.6, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), stone); den.position.set(x, -0.2, z); den.scale.y = 0.8; g.add(den);
        const hole = new THREE.Mesh(new THREE.CircleGeometry(1, 12), new THREE.MeshBasicMaterial({ color: '#0a0806' })); hole.position.set(x - Math.sin(away) * 2.3, 0.9, z - Math.cos(away) * 2.3); hole.rotation.y = away + Math.PI; g.add(hole);
        for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.8), bone); b.position.set(rand(-3, 3), 0.08, rand(-3, 3)); b.rotation.set(Math.PI / 2, 0, Math.random() * 3); g.add(b); }
      } else if (c.kind === 'tiger') {
        for (let i = 0; i < 5; i++) { const [x, z] = back(5 + rand(-0.5, 1), -1 + i * 0.5); const r = new THREE.Mesh(new THREE.DodecahedronGeometry(rand(0.9, 1.6), 0), M('#3a2a22')); r.position.set(x, 0.5, z); r.rotation.set(Math.random(), Math.random(), 0); g.add(r); }
        const ember = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), additive('#ff5a1a', 0.35, circleTex)); ember.rotation.x = -Math.PI / 2; ember.position.y = 0.06; g.add(ember);
        this.updaters.push((dt, t) => { ember.rotation.z = t * 0.2; ember.material.opacity = 0.28 + Math.sin(t * 2) * 0.08; });
      } else if (c.kind === 'crane') {
        const plat = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.8, 0.5, 8), stone); plat.position.y = 0.25; g.add(plat);
        for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4; const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 3.2, 6), M('#9a9488')); p.position.set(Math.cos(a) * 4.6, 1.6, Math.sin(a) * 4.6); g.add(p); const orb = new THREE.Mesh(new THREE.SphereGeometry(0.25, 10, 8), new THREE.MeshStandardMaterial({ color: '#46c8ff', emissive: '#46c8ff', emissiveIntensity: 2 })); orb.position.set(Math.cos(a) * 4.6, 3.45, Math.sin(a) * 4.6); g.add(orb); }
        const glow = new THREE.Mesh(new THREE.PlaneGeometry(7, 7), additive('#46c8ff', 0.4, circleTex)); glow.rotation.x = -Math.PI / 2; glow.position.y = 0.52; g.add(glow);
        this.updaters.push((dt, t) => { glow.rotation.z = -t * 0.3; });
      } else if (c.epic) {
        // 雷澤：一圈刻有雷紋的石柱，中間是發光的雷池
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2, h = rand(4, 6.5);
          const p = new THREE.Mesh(new THREE.BoxGeometry(1.1, h, 1.1), M('#4a4e5c')); p.position.set(Math.cos(a) * 12, h / 2, Math.sin(a) * 12); p.rotation.y = -a; g.add(p);
          const rune = new THREE.Mesh(new THREE.PlaneGeometry(0.6, h * 0.6), additive('#8fd8ff', 0.8)); rune.position.set(Math.cos(a) * 11.4, h / 2, Math.sin(a) * 11.4); rune.rotation.y = -a - Math.PI / 2; g.add(rune);
        }
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(22, 22), additive('#6ab8ff', 0.3, circleTex)); pool.rotation.x = -Math.PI / 2; pool.position.y = 0.12; g.add(pool);
        this.updaters.push((dt, t) => { pool.rotation.z = t * 0.15; pool.material.opacity = 0.22 + (Math.sin(t * 2.7) > 0.9 ? 0.25 : 0) + Math.sin(t) * 0.05; });
      }
      g.traverse((o) => { if (o.isMesh) { o.castShadow = this.hi && o.material.type === 'MeshStandardMaterial'; o.receiveShadow = true; } });
      this.scene.add(g);
    }
  }

  // ── 石燈籠沿著兵線兩側 ───────────────────────────
  buildLanterns() {
    const spots = [];
    const towers = [];
    for (let t = 0; t < 2; t++) for (const tw of MAP.towers) towers.push(t ? { x: -tw.x, z: -tw.z } : tw);
    for (const pts of lanePaths()) {
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], L = Math.hypot(b.x - a.x, b.z - a.z), tx = (b.x - a.x) / L, tz = (b.z - a.z) / L;
        for (let d = 6; d < L - 4; d += this.hi ? 14 : 22) {
          for (const side of [-1, 1]) {
            const x = a.x + tx * d - tz * 6.6 * side, z = a.z + tz * d + tx * 6.6 * side;
            if (riverDist(x, z) < 10 || nearBase(x, z, 32) || towers.some((w) => Math.hypot(w.x - x, w.z - z) < 5)) continue;
            spots.push({ x, z, ry: Math.atan2(tx, tz) });
          }
        }
      }
    }
    const stone = new THREE.MeshStandardMaterial({ color: '#8d877a', roughness: 0.95, flatShading: true });
    this.inst(new THREE.BoxGeometry(0.9, 0.35, 0.9), stone, spots.map((p) => ({ ...p, y: 0.17 })));
    this.inst(new THREE.CylinderGeometry(0.16, 0.2, 1.3, 6), stone, spots.map((p) => ({ ...p, y: 0.95 })));
    this.inst(new THREE.BoxGeometry(0.75, 0.12, 0.75), stone, spots.map((p) => ({ ...p, y: 1.62 })));
    this.inst(new THREE.BoxGeometry(0.42, 0.45, 0.42), new THREE.MeshStandardMaterial({ color: '#ffb35a', emissive: '#ff9a3a', emissiveIntensity: 3.2 }), spots.map((p) => ({ ...p, y: 1.92 })), null, false);
    this.inst(new THREE.ConeGeometry(0.72, 0.55, 4), stone, spots.map((p) => ({ ...p, y: 2.42, ry: p.ry + Math.PI / 4 })));
    // 燈籠周圍的暖光暈（貼地）
    const halo = new THREE.InstancedMesh(new THREE.PlaneGeometry(4.5, 4.5), additive('#ff9a4a', 0.35), Math.max(1, spots.length));
    const o = new THREE.Object3D();
    spots.forEach((p, i) => { o.position.set(p.x, 0.08, p.z); o.rotation.set(-Math.PI / 2, 0, 0); o.scale.setScalar(1); o.updateMatrix(); halo.setMatrixAt(i, o.matrix); });
    this.scene.add(halo);
  }

  // ── 本陣：城牆、牌坊、樓閣、泉水法陣 ─────────────
  buildBases() {
    const stone = new THREE.MeshStandardMaterial({ color: '#8a8273', roughness: 0.95, flatShading: true });
    const red = new THREE.MeshStandardMaterial({ color: '#9a2a1e', roughness: 0.6 });
    const gold = new THREE.MeshStandardMaterial({ color: '#d8a640', metalness: 0.8, roughness: 0.3, emissive: '#6a4a10', emissiveIntensity: 0.6 });
    MAP.bases.forEach((b, team) => {
      const roof = new THREE.MeshStandardMaterial({ color: ROOF_COL[team], roughness: 0.55, flatShading: true });
      const tile = new THREE.MeshStandardMaterial({ color: '#3d3a40', roughness: 0.8, flatShading: true });
      const back = new THREE.Vector2(b.x, b.z).normalize();
      // 每條路的出口方向
      const exits = Object.values(MAP.lanes).map((pts) => { const p = team === 0 ? pts[1] : pts[pts.length - 2]; return new THREE.Vector2(p[0] - b.x, p[1] - b.z).normalize(); });
      // 城牆：只圍住背後那一側
      const walls = [], caps = [];
      const R = 31;
      for (let a = 0; a < 360; a += 7) {
        const v = new THREE.Vector2(Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180));
        if (v.dot(back) < Math.cos(100 * Math.PI / 180)) continue;
        if (exits.some((e) => v.dot(e) > Math.cos(22 * Math.PI / 180))) continue;
        const x = b.x + v.x * R, z = b.y === undefined ? b.z + v.y * R : b.z + v.y * R;
        const ry = -Math.atan2(v.y, v.x) + Math.PI / 2;
        walls.push({ x, z, y: 1.6, ry, sx: 4.1, sy: 3.2, sz: 1.3 });
        caps.push({ x, z, y: 3.45, ry, sx: 4.4, sy: 0.5, sz: 2.0 });
      }
      this.inst(new THREE.BoxGeometry(1, 1, 1), stone, walls);
      this.inst(new THREE.BoxGeometry(1, 1, 1), tile, caps);
      // 牌坊（每條路出口一座）
      for (const e of exits) {
        const gx = b.x + e.x * 29, gz = b.z + e.y * 29, ry = Math.atan2(e.x, e.y);
        const gate = new THREE.Group();
        for (const s of [-1, 1]) {
          const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 7, 10), red); pil.position.set(s * 5, 3.5, 0); gate.add(pil);
          const ped = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1, 1.4), stone); ped.position.set(s * 5, 0.5, 0); gate.add(ped);
        }
        const beam = new THREE.Mesh(new THREE.BoxGeometry(11.5, 0.7, 0.7), red); beam.position.y = 5.6; gate.add(beam);
        const beam2 = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.45, 0.5), gold); beam2.position.y = 6.5; gate.add(beam2);
        const rf = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.5, 2.6), roof); rf.position.y = 7.3; gate.add(rf);
        const rf2 = new THREE.Mesh(new THREE.BoxGeometry(9, 0.6, 1.8), roof); rf2.position.y = 7.8; gate.add(rf2);
        const plaque = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 0.3), new THREE.MeshStandardMaterial({ color: TEAM_COL[team], emissive: TEAM_COL[team], emissiveIntensity: 1.4 }));
        plaque.position.set(0, 6.05, 0.4); gate.add(plaque);
        for (const s of [-1, 1]) { const tip = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.2, 4), roof); tip.position.set(s * 6.9, 7.7, 0); tip.rotation.z = s * -0.9; gate.add(tip); }
        gate.position.set(gx, 0, gz); gate.rotation.y = ry;
        gate.traverse((o) => { if (o.isMesh) { o.castShadow = this.hi; o.receiveShadow = true; } });
        this.scene.add(gate);
      }
      // 樓閣兩座
      for (const sgn of [-1, 1]) {
        const a = Math.atan2(back.y, back.x) + sgn * 0.9;
        const px = b.x + Math.cos(a) * 21, pz = b.z + Math.sin(a) * 21;
        const pg = new THREE.Group();
        let y = 0;
        for (let k = 0; k < 4; k++) {
          const w = 6 - k * 1.2, h = 2.4 - k * 0.2;
          const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), k === 0 ? stone : red); body.position.y = y + h / 2; pg.add(body);
          y += h;
          const rf = new THREE.Mesh(new THREE.ConeGeometry(w * 0.95, 1.4, 4, 1, true), roof); rf.position.y = y + 0.4; rf.rotation.y = Math.PI / 4; pg.add(rf);
          const lamp = new THREE.Mesh(new THREE.BoxGeometry(w * 0.6, 0.35, w * 1.02), new THREE.MeshStandardMaterial({ color: '#ffcf7a', emissive: '#ffb050', emissiveIntensity: 2.2 }));
          lamp.position.y = y - 0.6; pg.add(lamp);
          y += 0.6;
        }
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.25, 2.4, 6), gold); spire.position.y = y + 1.4; pg.add(spire);
        pg.position.set(px, 0, pz);
        pg.traverse((o) => { if (o.isMesh) { o.castShadow = this.hi; o.receiveShadow = true; } });
        this.scene.add(pg);
      }
      // 泉水：祭壇＋旋轉法陣＋光柱
      const f = MAP.fountains[team];
      const altar = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 7, 0.16, 8), stone); altar.position.set(f.x, 0.08, f.z); altar.receiveShadow = true; this.scene.add(altar);
      const circle = new THREE.Mesh(new THREE.PlaneGeometry(GAME.fountainRadius * 2, GAME.fountainRadius * 2), additive(TEAM_COL[team], 0.32, circleTex));
      circle.rotation.x = -Math.PI / 2; circle.position.set(f.x, 0.2, f.z); this.scene.add(circle);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(3, 4.5, 34, 24, 1, true), new THREE.MeshBasicMaterial({ color: TEAM_COL[team], transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      beam.position.set(f.x, 17, f.z); this.scene.add(beam);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(1.3, 20, 14), new THREE.MeshBasicMaterial({ color: TEAM_COL[team].clone().multiplyScalar(2.2) }));
      orb.position.set(f.x, 4, f.z); this.scene.add(orb);
      this.updaters.push((dt, t) => { circle.rotation.z = t * 0.25 * (team ? -1 : 1); orb.position.y = 4 + Math.sin(t * 1.8) * 0.5; beam.material.opacity = 0.13 + Math.sin(t * 2.2) * 0.04; });
      // 旗幟
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2, bx = f.x + Math.cos(a) * 9.5, bz = f.z + Math.sin(a) * 9.5;
        this.scene.add(makeBanner(TEAM_COL[team], bx, bz, this.updaters));
      }
    });
  }

  buildBridge() {
    const g = new THREE.Group();
    const stone = new THREE.MeshStandardMaterial({ color: '#a19784', roughness: 0.9, flatShading: true });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.6, 22), stone); deck.position.y = 0.35; deck.receiveShadow = true; g.add(deck);
    for (const s of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.8, 22), stone); rail.position.set(s * 4.6, 1.0, 0); g.add(rail);
      for (let k = -2; k <= 2; k++) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.6, 0.7), stone); post.position.set(s * 4.6, 1.2, k * 5); g.add(post);
        const lion = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 6), new THREE.MeshStandardMaterial({ color: '#c9a35a', metalness: 0.6, roughness: 0.35 })); lion.position.set(s * 4.6, 2.2, k * 5); g.add(lion);
      }
    }
    g.rotation.y = -Math.PI / 4;
    g.traverse((o) => { if (o.isMesh) o.castShadow = this.hi; });
    this.scene.add(g);
  }

  buildMountains() {
    const mtM = new THREE.MeshStandardMaterial({ color: '#4a4f55', flatShading: true, roughness: 1 });
    const snowM = new THREE.MeshStandardMaterial({ color: '#d8dde4', flatShading: true, roughness: 0.8 });
    const edge = S / 2;
    for (let i = 0; i < 96; i++) {
      const side = i % 4, t = (Math.floor(i / 4) / 24) * 2 - 1;
      const out = edge + 14 + Math.random() * 10, along = t * (edge + 20);
      const [x, z] = side === 0 ? [along, -out] : side === 1 ? [out, along] : side === 2 ? [along, out] : [-out, along];
      const h = 14 + Math.random() * 20, r = 9 + Math.random() * 7;
      const mt = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), mtM); mt.position.set(x, h / 2 - 1, z); mt.rotation.y = Math.random() * 6; this.scene.add(mt);
      if (h > 24) { const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.32, h * 0.3, 6), snowM); cap.position.set(x, h - 1 - h * 0.15 + 0.05, z); cap.rotation.y = mt.rotation.y; this.scene.add(cap); }
    }
  }

  // ── 環境粒子：螢火蟲與飄落花瓣 ───────────────────
  buildAmbient() {
    const mk = (n, color, size) => {
      const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3);
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
      pts.frustumCulled = false; this.scene.add(pts);
      const seed = Array.from({ length: n }, () => [rand(-40, 40), rand(0.6, 4.5), rand(-40, 40), rand(0, 6.28), rand(0.4, 1.2)]);
      return { geo, pos, seed, n };
    };
    const ff = mk(this.hi ? 180 : 70, '#ffe08a', 0.55);
    const petals = mk(this.hi ? 140 : 50, '#ff9ec0', 0.42);
    this.updaters.push((dt, t, cam) => {
      const W = 80;
      for (const [sys, fall] of [[ff, false], [petals, true]]) {
        for (let i = 0; i < sys.n; i++) {
          const s = sys.seed[i];
          let x = s[0], z = s[2];
          if (fall) { s[1] -= dt * 0.7 * s[4]; s[0] += dt * 1.2; s[2] += dt * 0.5; if (s[1] < 0) { s[1] = rand(5, 9); } }
          // 在鏡頭附近循環
          const wx = ((x - cam.x) % W + W * 1.5) % W - W / 2 + cam.x, wz = ((z - cam.z) % W + W * 1.5) % W - W / 2 + cam.z;
          const ox = fall ? Math.sin(t * 2 + s[3]) * 0.6 : Math.sin(t * s[4] + s[3]) * 1.6;
          const oy = fall ? 0 : Math.sin(t * 1.3 * s[4] + s[3] * 2) * 0.6;
          sys.pos[i * 3] = wx + ox; sys.pos[i * 3 + 1] = s[1] + oy; sys.pos[i * 3 + 2] = wz + Math.cos(t * s[4] + s[3]) * (fall ? 0.4 : 1.6);
        }
        sys.geo.attributes.position.needsUpdate = true;
      }
    });
  }

  update(dt, t, cam) { for (const u of this.updaters) u(dt, t, cam); }
}

export function makeBanner(color, x, z, updaters) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 6.5, 6), new THREE.MeshStandardMaterial({ color: '#3b2a1a' }));
  pole.position.y = 3.25;
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.6, 6), new THREE.MeshStandardMaterial({ color: '#d8a640', metalness: 0.8, roughness: 0.3 })); top.position.y = 6.7;
  const geo = new THREE.PlaneGeometry(1.6, 3, 6, 1); geo.translate(0.8, 0, 0);
  const flag = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.25 }));
  flag.position.set(0.05, 4.7, 0);
  g.add(pole, top, flag); g.position.set(x, 0, z);
  if (updaters) {
    const base = geo.attributes.position.array.slice(), ph = Math.random() * 6;
    updaters.push((dt, t) => {
      const a = geo.attributes.position.array;
      for (let i = 0; i < a.length; i += 3) a[i + 2] = Math.sin(t * 3 + base[i] * 2 + ph) * 0.25 * base[i];
      geo.attributes.position.needsUpdate = true;
    });
  }
  return g;
}

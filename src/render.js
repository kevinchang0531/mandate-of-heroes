// Three.js 畫面：地圖、單位模型、技能特效、血條。只讀取 game 的狀態，不改動它。
import * as THREE from 'three';
import { MAP, GAME, ELEMENTS, KINGDOMS } from './config.js';

const TEAM_COL = GAME.teams.map((t) => new THREE.Color(t.color));
const elCol = (el) => new THREE.Color(ELEMENTS[el] || '#ffffff');
const S = MAP.size;

export class Renderer {
  constructor(canvas, game, { lowSpec = false } = {}) {
    this.game = game;
    this.lowSpec = lowSpec;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !lowSpec, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, lowSpec ? 1.25 : 1.75));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = !lowSpec;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#1b2330');
    this.scene.fog = new THREE.Fog('#2a3140', 70, 150);
    this.camera = new THREE.PerspectiveCamera(42, 1, 0.5, 400);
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
    this.buildGround();
    this.buildDecor();
    this.buildIndicator();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = this.renderer.domElement.clientWidth || window.innerWidth, h = this.renderer.domElement.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.portrait = h > w;
    this.camera.updateProjectionMatrix();
  }

  // ── 場景 ─────────────────────────────────────────
  buildLights() {
    this.scene.add(new THREE.HemisphereLight('#cfe0ff', '#3a3020', 1.2));
    const sun = new THREE.DirectionalLight('#ffe2b0', 2.2);
    sun.position.set(-30, 60, 25);
    sun.castShadow = !this.lowSpec;
    sun.shadow.mapSize.set(2048, 2048);
    const c = sun.shadow.camera; c.left = -45; c.right = 45; c.top = 45; c.bottom = -45; c.near = 1; c.far = 160;
    sun.shadow.bias = -0.0008;
    this.scene.add(sun, sun.target);
    this.sun = sun;
  }

  buildGround() {
    const N = 2048, cv = document.createElement('canvas'); cv.width = cv.height = N;
    const g = cv.getContext('2d');
    const P = (x) => (x / S + 0.5) * N;
    // 草地底色與雜訊
    const grd = g.createRadialGradient(N / 2, N / 2, N * 0.1, N / 2, N / 2, N * 0.75);
    grd.addColorStop(0, '#4f6b33'); grd.addColorStop(1, '#2f4426');
    g.fillStyle = grd; g.fillRect(0, 0, N, N);
    for (let i = 0; i < 26000; i++) {
      const x = Math.random() * N, y = Math.random() * N, r = Math.random() * 6 + 1;
      g.fillStyle = `rgba(${30 + Math.random() * 60},${60 + Math.random() * 60},${20 + Math.random() * 30},${0.08 + Math.random() * 0.12})`;
      g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
    // 河流（左上到右下）
    g.save(); g.lineCap = 'round';
    g.strokeStyle = '#2b4f6e'; g.lineWidth = P(16) - P(0);
    g.beginPath(); g.moveTo(P(-110), P(-110)); g.bezierCurveTo(P(-40), P(-25), P(40), P(25), P(110), P(110)); g.stroke();
    g.strokeStyle = '#3f7396'; g.lineWidth = P(10) - P(0); g.stroke();
    g.strokeStyle = 'rgba(160,210,235,0.25)'; g.lineWidth = P(3) - P(0); g.setLineDash([30, 50]); g.stroke(); g.setLineDash([]);
    g.restore();
    // 兵線土路
    for (const pts of Object.values(MAP.lanes)) {
      g.lineJoin = 'round'; g.lineCap = 'round';
      for (const [w, col] of [[13, '#6b5636'], [9.5, '#8d7347'], [5, 'rgba(170,140,95,0.5)']]) {
        g.strokeStyle = col; g.lineWidth = P(w) - P(0);
        g.beginPath(); pts.forEach(([x, z], i) => (i ? g.lineTo(P(x), P(z)) : g.moveTo(P(x), P(z)))); g.stroke();
      }
    }
    // 兩方本陣廣場
    MAP.bases.forEach((b, t) => {
      g.fillStyle = '#5d5a52'; g.beginPath(); g.arc(P(b.x), P(b.z), P(26) - P(0), 0, 7); g.fill();
      g.strokeStyle = GAME.teams[t].color; g.lineWidth = 6; g.beginPath(); g.arc(P(b.x), P(b.z), P(24) - P(0), 0, 7); g.stroke();
      g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 3;
      for (let k = 0; k < 8; k++) { g.beginPath(); g.arc(P(b.x), P(b.z), P(4 + k * 3) - P(0), 0, 7); g.stroke(); }
      const f = MAP.fountains[t];
      g.fillStyle = t === 0 ? 'rgba(242,193,78,0.35)' : 'rgba(192,75,255,0.35)';
      g.beginPath(); g.arc(P(f.x), P(f.z), P(GAME.fountainRadius) - P(0), 0, 7); g.fill();
    });
    // 中央八卦紋
    g.save(); g.translate(P(0), P(0)); g.strokeStyle = 'rgba(255,230,160,0.28)'; g.lineWidth = 5;
    const u = N / S;
    g.fillStyle = 'rgba(255,230,160,0.28)';
    for (let k = 0; k < 8; k++) {
      g.rotate(Math.PI / 4);
      for (let j = 0; j < 3; j++) {
        const y = (8 + j * 1.2) * u, broken = (k >> j) & 1;   // 八卦：每一爻是實線或斷線
        if (broken) { g.fillRect(-2.5 * u, y, 2 * u, 0.6 * u); g.fillRect(0.5 * u, y, 2 * u, 0.6 * u); }
        else g.fillRect(-2.5 * u, y, 5 * u, 0.6 * u);
      }
    }
    g.beginPath(); g.arc(0, 0, 6 * u, 0, 7); g.stroke();
    g.restore();
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    this.mapCanvas = cv;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(S, S), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
    this.scene.add(ground);
    // 外圍的地面延伸，避免看到虛空
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(S * 3, S * 3), new THREE.MeshStandardMaterial({ color: '#1f2a1c', roughness: 1 }));
    outer.rotation.x = -Math.PI / 2; outer.position.y = -0.05; this.scene.add(outer);
    // 河面反光
    const water = new THREE.Mesh(new THREE.PlaneGeometry(14, S * 1.5), new THREE.MeshStandardMaterial({ color: '#5fa8d8', transparent: true, opacity: 0.22, roughness: 0.15, metalness: 0.3 }));
    water.rotation.x = -Math.PI / 2; water.rotation.z = Math.PI / 4; water.position.y = 0.05; this.scene.add(water);
    this.water = water;
  }

  onLane(x, z, pad) {
    for (const pts of Object.values(MAP.lanes)) for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
      const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
      const px = ax + dx * t - x, pz = az + dz * t - z;
      if (px * px + pz * pz < pad * pad) return true;
    }
    return false;
  }

  buildDecor() {
    // 樹林（instanced）
    const trunkG = new THREE.CylinderGeometry(0.25, 0.35, 1.6, 6);
    const leafG = new THREE.ConeGeometry(1.6, 3.8, 7);
    const trunkM = new THREE.MeshStandardMaterial({ color: '#4a3524', roughness: 1 });
    const leafM = new THREE.MeshStandardMaterial({ color: '#2d5a32', roughness: 0.9, flatShading: true });
    const spots = [];
    for (let i = 0; i < 4000 && spots.length < (this.lowSpec ? 450 : 900); i++) {
      const x = (Math.random() - 0.5) * (S + 30), z = (Math.random() - 0.5) * (S + 30);
      if (this.onLane(x, z, 10)) continue;
      if (Math.abs(x - z) < 13 && Math.abs(x) < 115) continue; // 河道
      if (MAP.bases.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < 30 * 30)) continue;
      if (x * x + z * z < 12 * 12) continue;
      spots.push([x, z, 0.7 + Math.random() * 0.8]);
    }
    const trunks = new THREE.InstancedMesh(trunkG, trunkM, spots.length), leaves = new THREE.InstancedMesh(leafG, leafM, spots.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
    spots.forEach(([x, z, s], i) => {
      m.compose(new THREE.Vector3(x, 0.8 * s, z), q, new THREE.Vector3(s, s, s)); trunks.setMatrixAt(i, m);
      m.compose(new THREE.Vector3(x, (1.6 + 1.9) * s, z), q.setFromEuler(new THREE.Euler(0, Math.random() * 6, 0)), new THREE.Vector3(s, s * (0.9 + Math.random() * 0.4), s)); leaves.setMatrixAt(i, m);
      col.setHSL(0.27 + Math.random() * 0.08, 0.45, 0.22 + Math.random() * 0.12); leaves.setColorAt(i, col);
      q.identity();
    });
    leaves.castShadow = trunks.castShadow = !this.lowSpec;
    this.scene.add(trunks, leaves);
    // 岩石
    const rockG = new THREE.DodecahedronGeometry(1, 0), rockM = new THREE.MeshStandardMaterial({ color: '#77736a', flatShading: true, roughness: 1 });
    const rocks = new THREE.InstancedMesh(rockG, rockM, 140);
    for (let i = 0; i < 140; i++) {
      let x, z; do { x = (Math.random() - 0.5) * S; z = (Math.random() - 0.5) * S; } while (this.onLane(x, z, 8) || MAP.bases.some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < 28 * 28));
      const s = 0.5 + Math.random() * 1.6;
      m.compose(new THREE.Vector3(x, s * 0.3, z), q.setFromEuler(new THREE.Euler(Math.random(), Math.random() * 6, Math.random())), new THREE.Vector3(s, s * 0.7, s));
      rocks.setMatrixAt(i, m);
    }
    rocks.castShadow = !this.lowSpec; this.scene.add(rocks);
    // 外圍山脈
    const mtM = new THREE.MeshStandardMaterial({ color: '#3a3f46', flatShading: true, roughness: 1 });
    // 沿著地圖外框（正方形）排一圈山，離可走範圍至少 14
    const edge = S / 2;
    for (let i = 0; i < 96; i++) {
      const side = i % 4, t = (Math.floor(i / 4) / 24) * 2 - 1;
      const out = edge + 14 + Math.random() * 10, along = t * (edge + 20);
      const [x, z] = side === 0 ? [along, -out] : side === 1 ? [out, along] : side === 2 ? [along, out] : [-out, along];
      const h = 12 + Math.random() * 16, r = 9 + Math.random() * 7;
      const mt = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), mtM);
      mt.position.set(x, h / 2 - 1, z); mt.rotation.y = Math.random() * 6;
      this.scene.add(mt);
    }
    // 河上的石橋（中路）
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(10, 0.5, 18), new THREE.MeshStandardMaterial({ color: '#8a8070', roughness: 0.9 }));
    bridge.position.set(0, 0.2, 0); bridge.rotation.y = -Math.PI / 4; bridge.receiveShadow = true; this.scene.add(bridge);
    // 兩方泉水的光柱與旗幟
    MAP.fountains.forEach((f, t) => {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(3, 4.5, 30, 24, 1, true), new THREE.MeshBasicMaterial({ color: TEAM_COL[t], transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }));
      beam.position.set(f.x, 15, f.z); this.scene.add(beam);
      const altar = new THREE.Mesh(new THREE.CylinderGeometry(5, 6, 1, 8), new THREE.MeshStandardMaterial({ color: '#6d665a' }));
      altar.position.set(f.x, 0.5, f.z); altar.receiveShadow = true; this.scene.add(altar);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2, bx = f.x + Math.cos(a) * 10, bz = f.z + Math.sin(a) * 10;
        this.scene.add(this.makeBanner(TEAM_COL[t], bx, bz));
      }
    });
  }

  makeBanner(color, x, z) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 6, 6), new THREE.MeshStandardMaterial({ color: '#3b2a1a' }));
    pole.position.y = 3;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 3), new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.15 }));
    flag.position.set(0.85, 4.3, 0);
    g.add(pole, flag); g.position.set(x, 0, z);
    return g;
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
    const g = new THREE.Group(), body = new THREE.Group();
    const team = TEAM_COL[u.team], main = new THREE.Color(u.def.color), skin = '#e0b48a';
    const kc = new THREE.Color(KINGDOMS[u.def.kingdom]);
    const big = u.role === 'tank' ? 1.22 : u.role === 'fighter' ? 1.08 : 1.0;
    const legM = this.mat('#2a241e');
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.9, 6), legM); legL.position.set(-0.22, 0.45, 0);
    const legR = legL.clone(); legR.position.x = 0.22;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 1.05, 8), this.mat(main, { metalness: 0.35 })); torso.position.y = 1.4;
    const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.6, 8, 1, true), this.mat(kc, { side: THREE.DoubleSide })); skirt.position.y = 0.95; skirt.rotation.x = Math.PI;
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.07, 6, 16), this.mat('#c9a44a', { metalness: 0.7 })); belt.position.y = 0.98; belt.rotation.x = Math.PI / 2;
    const padG = new THREE.SphereGeometry(0.28, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const padL = new THREE.Mesh(padG, this.mat(team, { metalness: 0.5 })); padL.position.set(-0.55, 1.85, 0); padL.scale.set(1.2, 0.8, 1.1);
    const padR = padL.clone(); padR.position.x = 0.55;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), this.mat(skin)); head.position.y = 2.2;
    const helm = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.45, 8), this.mat(main, { metalness: 0.5 })); helm.position.y = 2.5;
    const plume = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.6, 5), this.mat(team, { emissive: team, emissiveIntensity: 0.4 })); plume.position.y = 2.9;
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.5), this.mat(team, { side: THREE.DoubleSide, emissive: team, emissiveIntensity: 0.08 }));
    cape.position.set(0, 1.25, -0.42); cape.rotation.x = 0.12;
    const arm = new THREE.Group(); arm.position.set(0.62, 1.7, 0);
    const armMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.75, 6), this.mat(main)); armMesh.position.y = -0.3; arm.add(armMesh);
    const weapon = this.makeWeapon(u.def.weapon, elCol(u.def.skills[0].el)); weapon.position.set(0, -0.65, 0.1); arm.add(weapon);
    body.add(legL, legR, torso, skirt, belt, padL, padR, head, helm, plume, cape, arm);
    if (u.role === 'mage' || u.role === 'support') { const robe = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.5, 10, 1, true), this.mat(main, { side: THREE.DoubleSide })); robe.position.y = 0.75; robe.rotation.x = Math.PI; body.add(robe); legL.visible = legR.visible = false; }
    body.scale.setScalar(1.15 * big);
    body.traverse((o) => { if (o.isMesh) o.castShadow = !this.lowSpec; });
    g.add(body);
    // 腳下的陣營光圈
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.0, 1.25, 32), new THREE.MeshBasicMaterial({ color: u.isPlayer ? '#7dff9a' : team, transparent: true, opacity: u.isPlayer ? 0.9 : 0.6, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08; g.add(ring);
    g.userData = { body, legL, legR, arm, cape, ring, kind: 'hero', h: 3.6 * big };
    this.addBars(g, u, 2.4, 0.3, 3.9 * big);
    this.addLabel(g, u, 4.5 * big);
    return g;
  }

  makeWeapon(type, glow) {
    const g = new THREE.Group();
    const wood = this.mat('#5a3a22'), steel = this.mat('#cfd6de', { metalness: 0.85, roughness: 0.3 });
    const glowM = new THREE.MeshStandardMaterial({ color: glow, emissive: glow, emissiveIntensity: 0.9, metalness: 0.6, roughness: 0.3 });
    const shaft = (len) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, len, 6), wood); return m; };
    switch (type) {
      case 'spear': { const s = shaft(3.2); const tip = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.6, 6), glowM); tip.position.y = 1.9; g.add(s, tip); g.rotation.x = 0.25; break; }
      case 'glaive': case 'halberd': {
        const s = shaft(3.2); const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.45), glowM); blade.position.set(0, 1.7, 0.18);
        g.add(s, blade); if (type === 'halberd') { const b2 = blade.clone(); b2.position.z = -0.18; g.add(b2); } g.rotation.x = 0.25; break;
      }
      case 'axe': case 'twin': { for (const z of [-0.25, 0.25]) { const s = shaft(1.4); s.position.z = z; const h = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.5), glowM); h.position.set(0, 0.6, z + (z > 0 ? 0.2 : -0.2)); g.add(s, h); } break; }
      case 'hammer': { const s = shaft(2.0); const h = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.7, 8), glowM); h.rotation.z = Math.PI / 2; h.position.y = 1.0; g.add(s, h); break; }
      case 'blade': case 'sword': { const hilt = shaft(0.4); const b = new THREE.Mesh(new THREE.BoxGeometry(0.06, type === 'blade' ? 1.4 : 1.2, type === 'blade' ? 0.22 : 0.12), glowM); b.position.y = 0.85; g.add(hilt, b); break; }
      case 'bow': { const b = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.05, 6, 16, Math.PI), glowM); b.rotation.z = Math.PI / 2; b.position.y = 0.3; g.add(b); break; }
      case 'throw': { for (let i = 0; i < 3; i++) { const k = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.45, 4), glowM); k.position.set(0, 0.2, -0.2 + i * 0.2); g.add(k); } break; }
      case 'fan': { const f = new THREE.Mesh(new THREE.CircleGeometry(0.55, 12, 0, Math.PI), new THREE.MeshStandardMaterial({ color: '#f4f0e6', emissive: glow, emissiveIntensity: 0.35, side: THREE.DoubleSide })); f.position.y = 0.45; g.add(shaft(0.4), f); break; }
      case 'staff': default: { const s = shaft(2.6); const orb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), glowM); orb.position.y = 1.4; g.add(s, orb); }
    }
    return g;
  }

  makeCreep(u) {
    const g = new THREE.Group(), body = new THREE.Group();
    const team = TEAM_COL[u.team];
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 0.45), this.mat(team.clone().multiplyScalar(0.7)));
    torso.position.y = 0.95;
    const legs = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.35), this.mat('#3a3026')); legs.position.y = 0.3;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), this.mat('#d8ae86')); head.position.y = 1.55;
    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.3, 6), this.mat(team)); hat.position.y = 1.78;
    body.add(torso, legs, head, hat);
    const arm = new THREE.Group(); arm.position.set(0.45, 1.2, 0);
    const w = u.type === 'archer'
      ? new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.04, 5, 12, Math.PI), this.mat('#6a4a2a'))
      : new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9, 0.12), this.mat('#c9ced4', { metalness: 0.8 }));
    if (u.type === 'archer') w.rotation.z = Math.PI / 2; else w.position.y = -0.3;
    arm.add(w); body.add(arm);
    if (u.type === 'melee') { const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.08, 10), this.mat(team)); shield.rotation.z = Math.PI / 2; shield.position.set(-0.45, 1.0, 0.1); body.add(shield); }
    body.traverse((o) => { if (o.isMesh) o.castShadow = !this.lowSpec; });
    g.add(body);
    g.userData = { body, arm, kind: 'creep', h: 2 };
    this.addBars(g, u, 1.2, 0.16, 2.3);
    return g;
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
    g.add(base, mid, r1, top, r2, gem, this.makeBanner(team, 1.6, 1.6));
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
    const col = u.isPlayer ? '#5dde6a' : isAlly ? '#4aa3ff' : '#ff4a4a';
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
    const txt = `${u.level}  ${u.name}`;
    g.strokeText(txt, 128, 32); g.fillStyle = u.team === this.game.player.team ? '#f6e7b8' : '#ffb4b4'; g.fillText(txt, 128, 32);
    L.tex.needsUpdate = true;
  }

  meshFor(u) {
    let m = this.meshes.get(u.id);
    if (!m) {
      m = u.type === 'hero' ? this.makeHero(u) : u.type === 'tower' ? this.makeTower(u) : u.type === 'core' ? this.makeCore(u) : this.makeCreep(u);
      m.position.set(u.x, 0, u.z);
      this.scene.add(m); this.meshes.set(u.id, m);
    }
    return m;
  }

  // ── 特效 ─────────────────────────────────────────
  addFx(obj, life, update) { this.scene.add(obj); this.fx.push({ obj, life, t: 0, update }); }

  ringFx(x, z, r, col, life = 0.5, fill = false, follow = null) {
    const geo = fill ? new THREE.CircleGeometry(1, 40) : new THREE.RingGeometry(0.85, 1, 48);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.2, z);
    this.addFx(m, life, (f, k) => {
      if (follow) { const u = this.unitById(follow); if (u) m.position.set(u.x, 0.2, u.z); }
      m.scale.setScalar(r * (fill ? 1 : 0.4 + 0.6 * k)); m.material.opacity = (fill ? 0.45 : 0.85) * (1 - k);
    });
  }

  pillarFx(x, z, r, col, life = 0.6) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.8, 6, 24, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.5, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.set(x, 3, z);
    this.addFx(m, life, (f, k) => { m.scale.set(1, 0.3 + k * 1.2, 1); m.material.opacity = 0.55 * (1 - k); });
  }

  particles(x, z, col, n = 14, spread = 2, life = 0.7, up = 5) {
    const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3), vel = [];
    for (let i = 0; i < n; i++) { pos[i * 3] = x; pos[i * 3 + 1] = 1; pos[i * 3 + 2] = z; vel.push([(Math.random() - 0.5) * spread * 4, Math.random() * up + 1, (Math.random() - 0.5) * spread * 4]); }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: col, size: 0.45, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    let last = 0;
    this.addFx(pts, life, (f, k) => {
      const dt = f.t - last; last = f.t;
      const a = geo.attributes.position.array;
      for (let i = 0; i < n; i++) { a[i * 3] += vel[i][0] * dt; a[i * 3 + 1] += vel[i][1] * dt; a[i * 3 + 2] += vel[i][2] * dt; vel[i][1] -= 9 * dt; }
      geo.attributes.position.needsUpdate = true; pts.material.opacity = 1 - k;
    });
  }

  unitById(id) { return this.game.units.find((u) => u.id === id); }

  consumeEvents(events) {
    for (const e of events) {
      if (e.type === 'death') {
        const col = e.utype === 'hero' ? '#ffffff' : '#bbbbbb';
        this.particles(e.x, e.z, col, e.utype === 'hero' ? 30 : 8, 1.5, 0.9);
        if (e.utype === 'tower' || e.utype === 'core') { this.particles(e.x, e.z, '#ffb060', 60, 4, 1.6, 10); this.shake = 0.8; }
      } else if (e.type === 'level') {
        this.pillarFx(e.x, e.z, 1.4, '#ffe680', 1.0);
      } else if (e.type === 'fx') this.skillFx(e);
    }
  }

  skillFx(e) {
    const col = elCol(e.el);
    switch (e.fx) {
      case 'burst':
        this.ringFx(e.x, e.z, e.r, col, 0.5); this.ringFx(e.x, e.z, e.r, col, 0.35, true);
        if (!e.soft) this.particles(e.x, e.z, col, 22, e.r * 0.4, 0.7);
        if (e.shake) this.shake = Math.max(this.shake, 0.4);
        break;
      case 'warn': this.ringFx(e.x, e.z, e.r, col, e.t || 0.4, true); break;
      case 'pulse': this.ringFx(e.x, e.z, e.r, col, 0.45, false, e.follow); break;
      case 'spark': this.particles(e.x, e.z, col, 10, 0.8, 0.4, 3); break;
      case 'blink': this.particles(e.x, e.z, col, 18, 0.6, 0.6, 6); this.ringFx(e.x, e.z, 1.6, col, 0.4); break;
      case 'stun': {
        const m = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.06, 6, 16), new THREE.MeshBasicMaterial({ color: '#ffe680' }));
        m.rotation.x = Math.PI / 2;
        this.addFx(m, e.t, (f) => { const u = this.unitById(e.follow); if (!u || !u.alive) { m.visible = false; return; } m.position.set(u.x, 3.4, u.z); m.rotation.z = f.t * 6; });
        break;
      }
      case 'slash': this.ringFx(e.x, e.z, e.r, col, 0.3); this.particles(e.x, e.z, col, 16, 1.2, 0.5, 4); break;
      case 'trail': {
        const u = this.unitById(e.follow);
        if (!u) break;
        let acc = 0;
        this.addFx(new THREE.Object3D(), e.t + 0.05, (f) => { acc += 1; if (acc % 2 === 0) this.particles(u.x, u.z, col, 4, 0.4, 0.4, 2); });
        break;
      }
      case 'buff': {
        const u = this.unitById(e.follow);
        if (!u) break;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 3.2, 20, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
        this.addFx(m, Math.min(e.t, 8), (f, k) => { if (!u.alive) { m.visible = false; return; } m.position.set(u.x, 1.6, u.z); m.material.opacity = 0.22 * (1 - k * 0.6) * (0.7 + 0.3 * Math.sin(f.t * 8)); });
        break;
      }
      case 'bolt': {
        const pts = [];
        for (let i = 0; i <= 8; i++) { const k = i / 8; pts.push(new THREE.Vector3(e.x1 + (e.x2 - e.x1) * k + (i % 8 ? (Math.random() - 0.5) * 1.2 : 0), 1.6 + (i % 8 ? Math.random() : 0), e.z1 + (e.z2 - e.z1) * k + (i % 8 ? (Math.random() - 0.5) * 1.2 : 0))); }
        const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: col, transparent: true }));
        this.addFx(line, 0.35, (f, k) => { line.material.opacity = 1 - k; });
        this.particles(e.x2, e.z2, col, 8, 0.6, 0.4, 3);
        break;
      }
      case 'cone': {
        const ang = e.ang * Math.PI / 180;
        const m = new THREE.Mesh(new THREE.CircleGeometry(e.r, 24, -ang / 2, ang), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
        m.rotation.x = -Math.PI / 2; m.rotation.z = e.dir - Math.PI / 2; m.position.set(e.x, 0.25, e.z);
        this.addFx(m, 0.3, (f, k) => { m.material.opacity = 0.6 * (1 - k); m.scale.setScalar(0.6 + 0.4 * k); });
        break;
      }
      case 'line': case 'lineHit': {
        const hit = e.fx === 'lineHit';
        const m = new THREE.Mesh(new THREE.PlaneGeometry(e.w, e.len), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: hit ? 0.8 : 0.25, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
        m.rotation.set(-Math.PI / 2, 0, e.dir + Math.PI);
        m.position.set(e.x + Math.sin(e.dir) * e.len / 2, 0.25, e.z + Math.cos(e.dir) * e.len / 2);
        this.addFx(m, hit ? 0.35 : e.t, (f, k) => { m.material.opacity = (hit ? 0.8 : 0.3) * (1 - (hit ? k : 0)); if (hit) m.scale.x = 1 + k; });
        if (hit) for (let i = 0; i < 5; i++) this.particles(e.x + Math.sin(e.dir) * e.len * i / 5, e.z + Math.cos(e.dir) * e.len * i / 5, col, 5, 0.5, 0.5, 3);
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
          ud.body.traverse((o) => { if (o.isMesh) { o.material.transparent = invisSelf; o.material.opacity = invisSelf ? 0.35 : 1; o.material.needsUpdate = true; } });
        }
        m.position.x += (u.x - m.position.x) * Math.min(1, dt * 20);
        m.position.z += (u.z - m.position.z) * Math.min(1, dt * 20);
        m.position.y = u.hop || 0;
        this.drawLabel(ud, u);
      } else if (u.type === 'tower' || u.type === 'core') {
        if (!u.alive) {
          if (!ud.ruined) { ud.ruined = true; m.traverse((o) => { if (o.isMesh && o.material.color) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.35); o.material.emissiveIntensity = 0; } if (o.isLight) o.intensity = 0; }); m.scale.y = 0.35; ud.bar.visible = false; }
        } else {
          if (ud.gem) { ud.gem.rotation.y += dt * 1.5; ud.gem.material.emissiveIntensity = game.targetable(u) === 'invuln' ? 0.3 : 1.2; }
          if (ud.flame) { ud.flame.scale.set(1 + Math.sin(game.time * 6) * 0.08, 1 + Math.sin(game.time * 9) * 0.15, 1); }
        }
      } else {
        m.visible = true;
        if (!u.alive) { m.position.y -= dt * 1.5; ud.bar.visible = false; }
        else { m.position.x += (u.x - m.position.x) * Math.min(1, dt * 20); m.position.z += (u.z - m.position.z) * Math.min(1, dt * 20); }
      }
      if (u.alive) {
        if (ud.body) {
          const cur = ud.body.rotation.y; let d = u.face - cur; d = Math.atan2(Math.sin(d), Math.cos(d));
          ud.body.rotation.y = cur + d * Math.min(1, dt * 14);
          const mv = (u.moving = Math.max(0, (u.moving || 0) - dt)) > 0;
          const t = game.time * 11;
          if (ud.legL) { ud.legL.rotation.x = mv ? Math.sin(t) * 0.6 : 0; ud.legR.rotation.x = mv ? -Math.sin(t) * 0.6 : 0; }
          ud.body.position.y = mv ? Math.abs(Math.sin(t)) * 0.12 : 0;
          if (ud.arm) ud.arm.rotation.x = u.anim > 0 ? -Math.sin((u.anim / 0.45) * Math.PI) * 1.8 : (mv ? Math.sin(t) * 0.3 : 0);
          if (ud.cape) ud.cape.rotation.x = 0.12 + (mv ? 0.35 : 0) + Math.sin(game.time * 3) * 0.05;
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
        const col = elCol(p.el);
        const size = p.atk ? 0.22 : p.big ? 0.75 : 0.45;
        m = new THREE.Mesh(new THREE.SphereGeometry(size, 10, 8), new THREE.MeshBasicMaterial({ color: col }));
        const glow = new THREE.Mesh(new THREE.SphereGeometry(size * 2.2, 10, 8), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.3, depthWrite: false, blending: THREE.AdditiveBlending }));
        m.add(glow);
        if (!p.atk) { const tail = new THREE.Mesh(new THREE.ConeGeometry(size * 1.4, size * 6, 8), glow.material); tail.rotation.x = -Math.PI / 2; tail.position.z = -size * 3; m.add(tail); }
        this.scene.add(m); this.projMeshes.set(p, m);
      }
      m.position.set(p.x, p.y || 1.3, p.z);
      if (p.vx !== undefined) m.rotation.y = Math.atan2(p.vx, p.vz);
    }
    for (const [p, m] of this.projMeshes) if (!live.has(p)) { this.scene.remove(m); this.projMeshes.delete(p); if (!p.atk) this.particles(m.position.x, m.position.z, m.material.color, 6, 0.5, 0.3, 2); }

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
        const inner = new THREE.Mesh(new THREE.RingGeometry(z.r * 0.5, z.r * 0.55, 8), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, depthWrite: false }));
        for (const o of [disc, ring, inner]) o.rotation.x = -Math.PI / 2;
        m.add(disc, ring, inner); m.userData = { inner };
        m.position.set(z.x, 0.18, z.z);
        this.scene.add(m); this.zoneMeshes.set(z, m);
      }
      m.userData.inner.rotation.z += dt * 1.5;
      if (Math.random() < dt * 14) this.particles(z.x + (Math.random() - 0.5) * z.r * 1.4, z.z + (Math.random() - 0.5) * z.r * 1.4, m.children[0].material.color, 3, 0.3, 0.6, 4);
    }
    for (const [z, m] of this.zoneMeshes) if (!liveZ.has(z)) { this.scene.remove(m); this.zoneMeshes.delete(z); }

    // 特效
    for (const f of this.fx) { f.t += dt; const k = Math.min(1, f.t / f.life); f.update && f.update(f, k); }
    this.fx = this.fx.filter((f) => { if (f.t >= f.life) { this.scene.remove(f.obj); f.obj.traverse?.((o) => { o.geometry?.dispose(); }); return false; } return true; });
    if (this.clickMark.material.opacity > 0) { this.clickMark.material.opacity -= dt * 2.5; this.clickMark.scale.multiplyScalar(1 - dt * 1.5); }
    if (this.water) this.water.material.opacity = 0.2 + Math.sin(game.time * 1.3) * 0.04;

    // 鏡頭跟隨
    const focus = this.cameraFocus || me;
    this.camTarget.lerp(new THREE.Vector3(focus.x, 0, focus.z), Math.min(1, dt * 6));
    const zoom = this.zoom * (this.portrait ? 1.35 : 1);
    const off = new THREE.Vector3(0, 40 * zoom, 27 * zoom);
    this.camera.position.copy(this.camTarget).add(off);
    if (this.shake > 0) { this.camera.position.x += (Math.random() - 0.5) * this.shake; this.camera.position.y += (Math.random() - 0.5) * this.shake; this.shake = Math.max(0, this.shake - dt * 2); }
    this.camera.lookAt(this.camTarget.x, 0, this.camTarget.z - 1.5);
    this.sun.position.set(this.camTarget.x - 30, 60, this.camTarget.z + 25);
    this.sun.target.position.copy(this.camTarget);
    this.renderer.render(this.scene, this.camera);
  }
}
const STRUCTV = { tower: 1, core: 1 };

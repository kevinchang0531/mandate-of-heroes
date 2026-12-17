// 野怪 3D 模型：灰狼／狼王、赤焰虎、青鸞、夔牛。山賊沿用兵卒模型換色（見 render.js）。
// 回傳 { body, extra(t, moving) }，extra 每幀呼叫，負責四足步態、翅膀拍動、呼吸等動作。
import * as THREE from 'three';

const MATS = new Map();
const M = (color, o = {}) => {
  const key = color + JSON.stringify(o);
  if (!MATS.has(key)) MATS.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.05, ...o }));
  return MATS.get(key);
};
const glowM = (color, k = 1.6) => M(color, { emissive: color, emissiveIntensity: k, roughness: 0.4 });
const add = (p, m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); p.add(m); return m; };

// 虎紋貼圖
let STRIPE = null;
function stripeTex() {
  if (STRIPE) return STRIPE;
  const c = document.createElement('canvas'); c.width = 128; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#e07a22'; g.fillRect(0, 0, 128, 64);
  g.fillStyle = '#1c1008';
  for (let i = 0; i < 9; i++) {
    const x = 8 + i * 13 + Math.random() * 4;
    g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + 7, 18, x - 2, 34); g.quadraticCurveTo(x + 5, 20, x + 4, 0); g.fill();
    g.beginPath(); g.moveTo(x, 64); g.quadraticCurveTo(x + 6, 46, x - 1, 32); g.quadraticCurveTo(x + 4, 46, x + 4, 64); g.fill();
  }
  STRIPE = new THREE.CanvasTexture(c); STRIPE.colorSpace = THREE.SRGBColorSpace;
  return STRIPE;
}

// 四足獸：身體、頭、耳、尾、四條腿（各自有髖關節可擺動）
function quadruped({ len, hgt, body, belly, head, eye, tail = 0.9, mane, stripes }) {
  const root = new THREE.Group();
  const bodyM = stripes ? M('#ffffff', { map: stripeTex() }) : M(body);
  const torso = add(root, new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), bodyM), 0, hgt, 0);
  torso.scale.set(len * 0.42, hgt * 0.42, len);
  add(root, new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), M(belly)), 0, hgt * 0.86, 0).scale.set(len * 0.36, hgt * 0.3, len * 0.8);
  if (mane) { const mn = add(root, new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), M(mane, { flatShading: true })), 0, hgt * 1.08, len * 0.32); mn.scale.set(len * 0.5, hgt * 0.55, len * 0.45); }
  const neck = new THREE.Group(); neck.position.set(0, hgt * 1.1, len * 0.48); root.add(neck);
  const hd = add(neck, new THREE.Mesh(new THREE.BoxGeometry(len * 0.32, len * 0.28, len * 0.34), stripes ? bodyM : M(head)), 0, len * 0.06, len * 0.1);
  add(neck, new THREE.Mesh(new THREE.BoxGeometry(len * 0.2, len * 0.16, len * 0.22), M(belly)), 0, -len * 0.02, len * 0.32);
  add(neck, new THREE.Mesh(new THREE.SphereGeometry(len * 0.035, 6, 5), M('#111')), 0, len * 0.04, len * 0.44);
  for (const s of [-1, 1]) {
    add(neck, new THREE.Mesh(new THREE.ConeGeometry(len * 0.07, len * 0.16, 4), M(head)), s * len * 0.11, len * 0.26, len * 0.02);
    add(neck, new THREE.Mesh(new THREE.SphereGeometry(len * 0.035, 6, 5), glowM(eye, 2.4)), s * len * 0.09, len * 0.12, len * 0.27);
  }
  void hd;
  const tl = new THREE.Group(); tl.position.set(0, hgt * 1.05, -len * 0.5); root.add(tl);
  const tm = add(tl, new THREE.Mesh(new THREE.CylinderGeometry(len * 0.035, len * 0.06, len * tail, 6), stripes ? bodyM : M(body)), 0, 0, -len * tail * 0.45);
  tm.rotation.x = Math.PI / 2 + 0.5;
  const legs = [];
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const l = new THREE.Group(); l.position.set(sx * len * 0.17, hgt * 0.95, sz * len * 0.32); root.add(l);
    add(l, new THREE.Mesh(new THREE.CylinderGeometry(len * 0.07, len * 0.05, hgt * 0.95, 6), stripes ? bodyM : M(body)), 0, -hgt * 0.47, 0);
    add(l, new THREE.Mesh(new THREE.BoxGeometry(len * 0.12, len * 0.06, len * 0.16), M('#2a2018')), 0, -hgt * 0.95, len * 0.03);
    legs.push(l);
  }
  const extra = (t, mv) => {
    const w = t * (mv ? 13 : 2);
    legs.forEach((l, i) => { l.rotation.x = mv ? Math.sin(w + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.6 : 0; });
    tl.rotation.y = Math.sin(t * 3) * 0.35;
    neck.rotation.x = mv ? Math.sin(w * 2) * 0.05 : Math.sin(t * 1.5) * 0.06;
    torso.scale.y = hgt * 0.42 * (1 + Math.sin(t * 2.5) * 0.03);
  };
  return { root, extra, neck };
}

export function buildNeutralModel(kind, shadows) {
  const body = new THREE.Group();
  let extra = null, h = 2;
  if (kind === 'wolf' || kind === 'alpha') {
    const big = kind === 'alpha';
    const q = quadruped({ len: big ? 2.4 : 1.8, hgt: big ? 1.0 : 0.75, body: big ? '#3a3e48' : '#6a6c72', belly: big ? '#9aa0aa' : '#b8b4ac', head: big ? '#3a3e48' : '#6a6c72', eye: big ? '#ff3020' : '#ffd040', mane: big ? '#22252c' : null });
    body.add(q.root); extra = q.extra; h = big ? 2.2 : 1.7;
  } else if (kind === 'tiger') {
    const q = quadruped({ len: 3.2, hgt: 1.25, body: '#e07a22', belly: '#f4e2c4', head: '#e07a22', eye: '#ffef60', stripes: true, tail: 1.1 });
    body.add(q.root); h = 2.8;
    // 身上燃著火焰
    const flames = [];
    for (let i = 0; i < 7; i++) {
      const f = add(body, new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.9, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? '#ff6a2a' : '#ffc040', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })), (Math.random() - 0.5) * 0.8, 2.0, -1 + i * 0.32);
      f.userData.keep = true; flames.push(f);
    }
    extra = (t, mv) => { q.extra(t, mv); flames.forEach((f, i) => { const k = 1 + Math.sin(t * 9 + i * 1.7) * 0.3; f.scale.set(k * 0.8, k, k * 0.8); f.position.y = 2.0 + Math.sin(t * 7 + i) * 0.08; }); };
  } else if (kind === 'crane') {
    // 青鸞：懸浮的神鳥，長頸、長尾羽、翅膀拍動
    const root = new THREE.Group(); body.add(root); h = 3.4;
    const plume = M('#2a9ad8', { emissive: '#0a3a5a', emissiveIntensity: 0.6, flatShading: true });
    const torso = add(root, new THREE.Mesh(new THREE.SphereGeometry(0.6, 14, 10), plume), 0, 2.0, 0); torso.scale.set(0.8, 0.8, 1.3);
    add(root, new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), M('#cfeefa')), 0, 1.85, 0.2).scale.set(0.6, 0.6, 1.0);
    const neck = add(root, new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 1.3, 8), plume), 0, 2.7, 0.55); neck.rotation.x = 0.45;
    const hd = add(root, new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), plume), 0, 3.3, 0.85);
    add(root, new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.55, 6), M('#e8c050', { metalness: 0.5 })), 0, 3.25, 1.2).rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) add(root, new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), glowM('#ffe060', 2.5)), s * 0.16, 3.36, 1.0);
    // 頭冠羽
    for (let i = 0; i < 3; i++) { const c = add(root, new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.5, 4), glowM('#6af0ff', 1.2)), (i - 1) * 0.08, 3.6, 0.75); c.rotation.x = -0.5; }
    void hd;
    // 尾羽
    const tail = new THREE.Group(); tail.position.set(0, 2.0, -0.7); root.add(tail);
    for (let i = 0; i < 5; i++) {
      const f = add(tail, new THREE.Mesh(new THREE.PlaneGeometry(0.3, 2.4), new THREE.MeshStandardMaterial({ color: i % 2 ? '#46c8ff' : '#2a7ad8', emissive: '#1a6aa0', emissiveIntensity: 0.8, side: THREE.DoubleSide })), (i - 2) * 0.18, -0.2, -1.1);
      f.rotation.x = -1.2; f.rotation.y = (i - 2) * 0.2;
    }
    // 翅膀
    const wings = [];
    for (const s of [-1, 1]) {
      const w = new THREE.Group(); w.position.set(s * 0.45, 2.2, 0); root.add(w);
      const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.quadraticCurveTo(1.2, 0.6, 2.6, 0.2); shape.lineTo(2.2, -0.2); shape.lineTo(1.8, -0.5); shape.lineTo(1.2, -0.6); shape.quadraticCurveTo(0.6, -0.6, 0, -0.3);
      const wm = add(w, new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: '#3ab0f0', emissive: '#1a5a90', emissiveIntensity: 0.7, side: THREE.DoubleSide })), 0, 0, 0);
      wm.rotation.x = -Math.PI / 2; wm.scale.x = s;
      wings.push({ w, s });
    }
    // 細腳
    for (const s of [-1, 1]) add(root, new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.0, 5), M('#e8c050')), s * 0.2, 1.1, 0.05);
    extra = (t, mv) => {
      const f = Math.sin(t * (mv ? 9 : 4.5));
      wings.forEach(({ w, s }) => { w.rotation.z = s * (0.2 + f * 0.55); });
      root.position.y = 0.35 + Math.sin(t * 2.2) * 0.25;
      tail.rotation.x = Math.sin(t * 2) * 0.12;
    };
  } else if (kind === 'kui') {
    // 夔牛：山一般大的獨足雷獸，一聲吼叫就是雷鳴
    const root = new THREE.Group(); body.add(root); h = 7.5;
    const hide = M('#2c3550', { flatShading: true, roughness: 0.9 });
    const torso = add(root, new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), hide), 0, 3.6, 0); torso.scale.set(2.0, 1.7, 2.6);
    add(root, new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), M('#4a5878', { flatShading: true })), 0, 4.9, 0.9).scale.set(1.9, 1.2, 1.4); // 肩峰
    // 雷紋
    for (let i = 0; i < 6; i++) { const r = add(root, new THREE.Mesh(new THREE.TorusGeometry(1.75 - Math.abs(i - 2.5) * 0.15, 0.06, 6, 24, Math.PI), glowM('#8fd8ff', 2)), 0, 3.6, -1.6 + i * 0.6); r.rotation.y = Math.PI / 2; r.rotation.z = Math.PI / 2; r.userData.keep = true; }
    const neck = new THREE.Group(); neck.position.set(0, 4.4, 2.3); root.add(neck);
    add(neck, new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.5, 1.7), hide), 0, 0, 0.6);
    add(neck, new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.8), M('#5a6888')), 0, -0.4, 1.5);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.16, 6, 14, Math.PI * 0.8), M('#e8dcc0', { roughness: 0.4 }));
      horn.position.set(s * 0.95, 0.8, 0.5); horn.rotation.set(0, s > 0 ? 0 : Math.PI, 0.3 * s); neck.add(horn);
      add(neck, new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), glowM('#bfe8ff', 3)), s * 0.5, 0.25, 1.45);
    }
    // 獨足（前方正中一條巨腿）＋後半身的鱗尾
    const leg = new THREE.Group(); leg.position.set(0, 2.8, 0.6); root.add(leg);
    add(leg, new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.6, 2.8, 10), hide), 0, -1.4, 0);
    add(leg, new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.5, 10), M('#1a1e2a')), 0, -2.65, 0);
    const tail = new THREE.Group(); tail.position.set(0, 3.2, -2.4); root.add(tail);
    let seg = tail;
    for (let i = 0; i < 5; i++) { const g = new THREE.Group(); g.position.set(0, -0.2, -0.65); seg.add(g); add(g, new THREE.Mesh(new THREE.SphereGeometry(0.55 - i * 0.08, 8, 6), hide), 0, 0, 0); seg = g; }
    add(seg, new THREE.Mesh(new THREE.OctahedronGeometry(0.5), glowM('#8fd8ff', 2.5)), 0, 0, -0.5);
    const light = new THREE.PointLight('#8fd8ff', 20, 16); light.position.set(0, 6, 1); root.add(light);
    extra = (t, mv) => {
      root.position.y = mv ? Math.abs(Math.sin(t * 6)) * 0.6 : Math.sin(t * 1.4) * 0.08; // 單腳蹦跳前進
      leg.scale.y = mv ? 1 - Math.abs(Math.sin(t * 6)) * 0.15 : 1;
      neck.rotation.x = Math.sin(t * 1.2) * 0.08;
      tail.rotation.y = Math.sin(t * 1.8) * 0.3;
      light.intensity = 14 + Math.sin(t * 13) * 4 + (Math.sin(t * 3.1) > 0.95 ? 30 : 0);
    };
  }
  body.traverse((o) => { if (o.isMesh) o.castShadow = shadows; });
  return { body, extra, h };
}

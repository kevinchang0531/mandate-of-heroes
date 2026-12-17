// 武將 3D 模型：甲冑、肩甲、頭盔與頭飾、鬍鬚、披風、長袍、背上物件、兵器。
// 每位武將的外觀差異寫在 STYLE；沒寫到的武將依職業給預設造型。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ── 造型表 ────────────────────────────────────────
// head：helm 頭盔／pheasant 雉翎冠／lion 獅盔／spiked 尖角盔／hood 頭巾／band 抹額／bun 髮髻（女）
//       scholar 綸巾／crown 小冠／turban 黃巾／feathers 羽冠／bald 光頭／messy 亂髮／sage 白髮髻
// beard：long 長髯／wild 虯髯／short 短鬚／thin 細鬚／white 白鬚／whitelong 白長鬚／stubble 鬍渣
const STYLE = {
  zhangfei: { skin: '#c4946c', beard: 'wild', head: 'helm', tassel: '#1a1a1a', shield: true },
  xuchu: { skin: '#cf9e6e', head: 'bald', beard: 'stubble', back: 'pelt', bare: true, shield: false },
  dianwei: { skin: '#b98a62', head: 'helm', beard: 'short', shield: true },
  huanggai: { head: 'helm', beard: 'white', shield: true },
  menghuo: { skin: '#9c6a44', head: 'feathers', beard: 'short', paint: true, shield: true },
  guanyu: { skin: '#b4473a', head: 'hood', hood: '#1f6b3a', beard: 'long', robeOver: true },
  lvbu: { head: 'pheasant', cape: '#7a1020' },
  machao: { head: 'lion', cape: '#f0f0f0' },
  zhangliao: { head: 'helm', tassel: '#2a3f6b' },
  weiyan: { head: 'spiked', beard: 'short' },
  zhaoyun: { head: 'helm', tassel: '#ffffff', cape: '#f4f6fa' },
  ganning: { head: 'band', band: '#b8862a', bells: true, cape: '#c9a040' },
  xiahoudun: { head: 'helm', eyepatch: true, beard: 'short' },
  taishici: { head: 'band', band: '#c03030' },
  jiangwei: { head: 'helm', tassel: '#2ad0c0' },
  huangzhong: { head: 'helm', beard: 'whitelong', quiver: true },
  xiahouyuan: { head: 'band', band: '#3a4a7a', quiver: true },
  sunshangxiang: { female: true, head: 'bun', ribbons: '#ff3050', quiver: true },
  zhurong: { female: true, skin: '#c08a60', head: 'feathers', paint: true },
  madai: { head: 'hood', hood: '#4a5530', quiver: true },
  zhouyu: { head: 'crown', back: 'qin' },
  simayi: { head: 'scholar', beard: 'thin' },
  luxun: { head: 'crown' },
  zhangjiao: { head: 'turban', beard: 'long', beardCol: '#6a6a6a' },
  zuoci: { head: 'sage', beard: 'whitelong', back: 'gourd' },
  zhugeliang: { head: 'scholar', beard: 'thin' },
  guojia: { head: 'scholar', back: 'gourd' },
  pangtong: { head: 'messy', beard: 'short' },
  huatuo: { head: 'sage', beard: 'whitelong', back: 'basket' },
  diaochan: { female: true, head: 'bun', ribbons: '#ff9ad0' },
};

// ── 共用貼圖 ──────────────────────────────────────
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  return t;
}
// 魚鱗／札甲紋（灰階，乘上材質色）
let LAMELLAR = null;
const lamellar = () => LAMELLAR || (LAMELLAR = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#5a5a5a'; g.fillRect(0, 0, w, h);
  const cw = 16, ch = 20;
  for (let r = 0; r < h / ch + 1; r++) for (let c = -1; c < w / cw + 1; c++) {
    const x = c * cw + (r % 2) * cw / 2, y = r * ch;
    const gr = g.createLinearGradient(x, y, x, y + ch);
    gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.7, '#c8c8c8'); gr.addColorStop(1, '#808080');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(x + 1, y); g.lineTo(x + cw - 1, y); g.lineTo(x + cw - 1, y + ch * 0.75); g.quadraticCurveTo(x + cw / 2, y + ch + 2, x + 1, y + ch * 0.75); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(30,30,30,0.7)'; g.lineWidth = 1.2; g.stroke();
    g.fillStyle = 'rgba(255,240,200,0.9)'; g.fillRect(x + cw / 2 - 1, y + 3, 2, 2);
  }
}, [4, 2]));
// 布料紋：細織紋（灰階）
let CLOTH = null;
const cloth = () => CLOTH || (CLOTH = canvasTex(64, 64, (g, w, h) => {
  g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 1); }
  g.strokeStyle = 'rgba(0,0,0,0.05)'; for (let y = 0; y < h; y += 3) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
}, [3, 3]));
// 袍子：底色＋下擺金邊＋前襟織帶（每位武將一張）
function robeTex(base, trim) {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 1); }
    // 雲紋
    g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 3;
    for (let i = 0; i < 10; i++) { const x = Math.random() * w, y = 60 + Math.random() * 150; g.beginPath(); g.arc(x, y, 10, Math.PI, 0); g.arc(x + 14, y, 6, Math.PI, 0); g.stroke(); }
    // 下擺（貼圖 v=0 在下）與上緣
    g.fillStyle = trim; g.fillRect(0, h - 26, w, 18); g.fillRect(0, 4, w, 8);
    g.fillStyle = 'rgba(0,0,0,0.35)'; for (let x = 0; x < w; x += 16) g.fillRect(x + 4, h - 22, 8, 10);
    // 前襟（u=0.25 附近朝正前方）
    g.fillStyle = trim; g.fillRect(w * 0.25 - 9, 0, 18, h);
  });
}
// 披風：底色、金邊、背後國號
function capeTex(base, kingdom) {
  const t = canvasTex(128, 192, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, base); gr.addColorStop(1, shade(base, -0.35));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 1); }
    g.strokeStyle = '#d8b050'; g.lineWidth = 6; g.strokeRect(3, -10, w - 6, h + 4);
    g.fillStyle = '#d8b050'; for (let x = 6; x < w; x += 14) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + 7, h - 10); g.lineTo(x + 14, h); g.fill(); }
    g.beginPath(); g.arc(w / 2, h * 0.42, 30, 0, 7); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fill(); g.strokeStyle = '#d8b050'; g.lineWidth = 3; g.stroke();
    g.fillStyle = '#f4dc9a'; g.font = 'bold 38px "Noto Serif TC", "PMingLiU", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(kingdom, w / 2, h * 0.42 + 2);
  });
  t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; // 從背後看是正字
  return t;
}
// 虎皮
let TIGER = null;
const tigerTex = () => TIGER || (TIGER = canvasTex(128, 128, (g, w, h) => {
  g.fillStyle = '#d98a2b'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#1e140c';
  for (let i = 0; i < 14; i++) { const y = i * 10 + Math.random() * 4; g.beginPath(); g.moveTo(0, y); g.quadraticCurveTo(w * 0.3, y + 6, w * 0.45, y + 2); g.lineTo(w * 0.45, y + 5); g.quadraticCurveTo(w * 0.3, y + 10, 0, y + 6); g.fill(); g.beginPath(); g.moveTo(w, y + 3); g.quadraticCurveTo(w * 0.7, y + 9, w * 0.55, y + 5); g.lineTo(w * 0.55, y + 8); g.quadraticCurveTo(w * 0.7, y + 12, w, y + 8); g.fill(); }
}));

function shade(hex, k) { const c = new THREE.Color(hex); return '#' + (k < 0 ? c.multiplyScalar(1 + k) : c.lerp(new THREE.Color('#ffffff'), k)).getHexString(); }

// 同一組參數只建一次材質，方便後面合併網格
function matCache(shared) {
  const cache = shared || new Map();
  return (color, o = {}) => {
    const key = (color instanceof THREE.Color ? color.getHexString() : String(color)) + '|' + Object.entries(o).map(([k, v]) => k + ':' + (v && v.isTexture ? v.uuid : v instanceof THREE.Color ? v.getHexString() : v)).join(',');
    if (!cache.has(key)) cache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.1, ...o }));
    return cache.get(key);
  };
}

// 把同一個群組裡、材質相同的靜態網格合併成一個，減少繪製次數
function mergeStatic(group) {
  const byMat = new Map();
  for (const c of [...group.children]) {
    if (c.isMesh && !c.userData.keep) { c.updateMatrix(); if (!byMat.has(c.material)) byMat.set(c.material, []); byMat.get(c.material).push(c); }
    else if (!c.isMesh) mergeStatic(c);
  }
  for (const [mat, list] of byMat) {
    if (list.length < 2) continue;
    const geos = list.map((m) => { let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); g.applyMatrix4(m.matrix); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; });
    const merged = mergeGeometries(geos);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = list[0].castShadow;
    list.forEach((m) => { group.remove(m); m.geometry.dispose(); });
    geos.forEach((g) => g.dispose());
    group.add(mesh);
  }
}

// ── 組件 ─────────────────────────────────────────
export function buildHeroModel(u, { team, kingdomColor, kingdomName, glow, shadows }) {
  const def = u.def, st = STYLE[def.id] || {};
  const role = u.role, robed = role === 'mage' || role === 'support';
  const main = new THREE.Color(def.color), dark = main.clone().multiplyScalar(0.55);
  const M = matCache();
  const metal = (color) => M(color, { metalness: 0.85, roughness: 0.32 });
  const gold = metal('#d4a443'), steel = metal('#c4ccd4'), iron = metal('#4a4d55');
  const skin = M(st.skin || '#e2b590', { roughness: 0.8 });
  const hairCol = '#17120e';
  const armorM = M(main, { map: lamellar(), metalness: 0.45, roughness: 0.45 });
  const trimM = M(kingdomColor, { map: cloth() });
  const body = new THREE.Group();
  const add = (parent, mesh, x = 0, y = 0, z = 0) => { mesh.position.set(x, y, z); parent.add(mesh); return mesh; };
  const glowM = new THREE.MeshStandardMaterial({ color: glow, emissive: glow, emissiveIntensity: 1.6, metalness: 0.4, roughness: 0.3 });
  const lathe = (pts, mat, seg = 14, p0 = 0, pl = Math.PI * 2) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg, p0, pl), mat);

  // 腿：以髖部為軸，擺動才自然
  const legs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group(); leg.position.set(s * 0.19, 0.95, 0);
    add(leg, new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.5, 8), robed ? trimM : M(dark)), 0, -0.25, 0);
    add(leg, new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.42, 8), M('#2a1e16')), 0, -0.68, 0);       // 靴
    add(leg, new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.34), M('#2a1e16')), 0, -0.9, 0.07);
    if (!robed) add(leg, new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), gold), 0, -0.47, 0.11);          // 護膝
    body.add(leg); legs.push(leg);
  }

  // 軀幹（札甲）與護心鏡
  const torso = lathe([[0, 0.98], [0.37, 1.0], [0.45, 1.18], [0.5, 1.48], [0.53, 1.72], [0.42, 1.88], [0.16, 1.96], [0, 1.97]], st.bare ? skin : robed ? M(main, { map: cloth() }) : armorM);
  torso.scale.z = 0.78; torso.userData.keep = true; body.add(torso);
  if (st.bare) { // 赤膊：只有斜背帶
    const strap = add(body, new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.1, 0.08), M('#5a3a22')), 0, 1.45, 0.36); strap.rotation.z = 0.6;
  } else if (robed) { // 交領
    const lap = M('#f2ead8', { map: cloth() });
    for (const sd of [-1, 1]) { const l = add(body, new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.62, 0.04), lap), sd * 0.1, 1.62, 0.37); l.rotation.set(-0.12, 0, sd * 0.5); }
    const sash = add(body, new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.5, 0.03), M('#d8b050')), 0.12, 0.8, 0.5); sash.rotation.x = -0.15;
  } else {
    add(body, new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.04, 16), gold), 0, 1.5, 0.39).rotation.x = Math.PI / 2;
    add(body, new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 12), glowM), 0, 1.5, 0.41).rotation.x = Math.PI / 2;
    const collar = add(body, new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.07, 6, 16), trimM), 0, 1.9, 0); collar.rotation.x = Math.PI / 2; collar.scale.y = 0.8;
  }
  // 腰帶與獸首帶扣
  const belt = add(body, new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.075, 6, 20), M('#3a2416')), 0, 1.02, 0); belt.rotation.x = Math.PI / 2; belt.scale.y = 0.8;
  add(body, new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), gold), 0, 1.02, 0.36).scale.z = 0.5;
  if (st.bells) for (let k = -2; k <= 2; k++) add(body, new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), gold), k * 0.15, 0.93, 0.32);

  // 下身：長袍或甲裙＋前擋
  if (robed || st.robeOver) {
    const robe = lathe([[0.44, 1.02], [0.5, 0.8], [0.6, 0.4], [0.7, 0.05], [0.72, 0.02]], M('#ffffff', { map: robeTex('#' + main.getHexString(), '#d8b050'), side: THREE.DoubleSide }), 18);
    robe.rotation.y = -Math.PI / 2; body.add(robe);
    if (robed) legs.forEach((l) => (l.visible = false));
  } else {
    const skirt = lathe([[0.44, 1.02], [0.5, 0.85], [0.58, 0.55]], M(kingdomColor, { map: lamellar(), metalness: 0.4, roughness: 0.5, side: THREE.DoubleSide }), 14);
    skirt.scale.z = 0.85; body.add(skirt);
    const apron = add(body, new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.5), M(st.cape || '#7a1c1c', { side: THREE.DoubleSide, map: cloth() })), 0, 0.73, 0.47); apron.rotation.x = -0.12;
  }

  // 肩甲（三層）、手臂
  const big = role === 'tank' ? 1.3 : role === 'fighter' ? 1.12 : robed ? 0.8 : 1;
  const arms = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * 0.58, 1.76, 0);
    if (robed) {
      add(arm, lathe([[0.1, 0], [0.14, -0.3], [0.26, -0.7], [0.28, -0.74]], M(main, { map: cloth(), side: THREE.DoubleSide }), 10)); // 大袖
    } else {
      add(arm, new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.11, 0.42, 8), st.bare ? skin : trimM), 0, -0.2, 0);
      add(arm, new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.1, 0.32, 8), st.bare ? M('#5a3a22') : steel), 0, -0.52, 0); // 護臂
    }
    add(arm, new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), skin), 0, -0.72, 0.02);
    if (!robed && !st.bare) {
      for (let k = 0; k < 3; k++) {
        const pad = add(arm, new THREE.Mesh(new THREE.SphereGeometry(0.27 - k * 0.03, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), k === 0 ? armorM : metal(k === 1 ? '#' + dark.getHexString() : '#d4a443')), s * 0.03, 0.06 - k * 0.12, 0);
        pad.scale.set(1.15 * big, 0.75, 1.05 * big); pad.rotation.z = -s * (0.35 + k * 0.12);
      }
      if (role === 'tank') { // 獸首吞肩
        add(arm, new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), gold), s * 0.05, 0.2, 0.12);
        for (const e of [-1, 1]) add(arm, new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 4), gold), s * 0.05 + e * 0.07, 0.32, 0.1);
      }
    } else if (st.back === 'pelt') {
      const pelt = add(arm, new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M('#ffffff', { map: tigerTex() })), 0, 0.02, 0); pelt.scale.set(1.2, 0.7, 1.1);
    }
    body.add(arm); arms.push(arm);
  }
  const [armL, armR] = arms;
  // 盾（坦克左手）
  if (st.shield ?? role === 'tank') {
    const sh = new THREE.Group();
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.07, 20), M(team, { metalness: 0.4 })); face.rotation.z = Math.PI / 2; sh.add(face);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.04, 6, 24), gold); rim.rotation.y = Math.PI / 2; sh.add(rim);
    const boss = add(sh, new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), gold), -0.05, 0, 0); boss.scale.x = 0.6;
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; add(sh, new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 4), gold), -0.04, Math.sin(a) * 0.32, Math.cos(a) * 0.32); }
    sh.position.set(-0.14, -0.55, 0.12); armL.add(sh);
  }

  // 頸、頭、五官
  add(body, new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.16, 8), skin), 0, 2.0, 0);
  const headG = new THREE.Group(); headG.position.set(0, 2.25, 0.02); body.add(headG);
  const face = add(headG, new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 12), skin)); face.scale.set(0.95, 1.08, 1);
  const eyeM = M('#120c08', { roughness: 0.3 });
  for (const s of [-1, 1]) {
    add(headG, new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 4), eyeM), s * 0.09, 0.03, 0.23);
    const brow = add(headG, new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.03), M(hairCol)), s * 0.09, 0.1, 0.24); brow.rotation.z = s * -0.25;
  }
  if (st.eyepatch) { add(headG, new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 10), M('#111')), -0.09, 0.03, 0.245).rotation.x = Math.PI / 2; const str = add(headG, new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.012, 4, 24), M('#111'))); str.rotation.set(0.2, 0, 0.5); }
  if (st.paint) for (const s of [-1, 1]) add(headG, new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.025, 0.02), M('#e8e0d0', { emissive: '#e8e0d0', emissiveIntensity: 0.2 })), s * 0.12, -0.04, 0.235);
  if (!st.female && st.head !== 'bald') add(headG, new THREE.Mesh(new THREE.SphereGeometry(0.275, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), M(st.beard?.startsWith('white') || st.head === 'sage' ? '#e8e8e8' : hairCol)), 0, 0.02, -0.03).rotation.x = -0.4;
  // 鬍鬚
  const beardCol = st.beardCol || (st.beard && st.beard.startsWith('white') ? '#ecebe6' : hairCol);
  const bM = M(beardCol, { roughness: 0.9 });
  const beardCone = (len, w, x = 0, rz = 0) => { const b = add(headG, new THREE.Mesh(new THREE.ConeGeometry(w, len, 6), bM), x, -0.2 - len / 2 + 0.05, 0.16); b.rotation.set(Math.PI + 0.25, 0, rz); return b; };
  switch (st.beard) {
    case 'long': case 'whitelong': beardCone(0.75, 0.14); beardCone(0.4, 0.06, -0.12, 0.25); beardCone(0.4, 0.06, 0.12, -0.25); break;
    case 'wild': for (let k = -2; k <= 2; k++) beardCone(0.32 + Math.random() * 0.1, 0.08, k * 0.07, k * -0.35); break;
    case 'short': case 'white': beardCone(0.22, 0.13); break;
    case 'thin': beardCone(0.3, 0.04); break;
    case 'stubble': { const s = add(headG, new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 6, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45), M('#3a2a20')), 0, -0.02, 0.05); s.scale.set(1.05, 1, 1.05); break; }
  }
  if (st.beard && st.beard !== 'stubble') for (const s of [-1, 1]) { const m = add(headG, new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.22, 4), bM), s * 0.08, -0.08, 0.23); m.rotation.z = s * 2.2; } // 八字鬍

  // 頭盔／頭飾
  const crestM = metal(st.head === 'lion' ? '#d8dde4' : role === 'tank' ? '#4a4d55' : '#' + main.clone().lerp(new THREE.Color('#c0c0c0'), 0.4).getHexString());
  const tassel = (y, col) => { const t = add(headG, new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 8), M(col || '#c0202a', { roughness: 0.95 })), 0, y, 0); t.rotation.x = Math.PI; return t; };
  let sway = null;
  switch (st.head || (robed ? 'scholar' : 'helm')) {
    case 'helm': case 'spiked': case 'lion': {
      const dome = add(headG, new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52), crestM), 0, 0.04, 0);
      dome.scale.y = 1.1;
      const brim = add(headG, new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 6, 20), gold), 0, 0.06, 0); brim.rotation.x = Math.PI / 2;
      add(headG, lathe([[0.31, 0.06], [0.33, -0.12], [0.36, -0.3]], M(kingdomColor, { map: lamellar(), side: THREE.DoubleSide, metalness: 0.4 }), 12, Math.PI * 0.62, Math.PI * 0.76), 0, 0, -0.02).scale.z = 0.9; // 護頸
      const front = add(headG, new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 3), gold), 0, 0.28, 0.24); front.rotation.x = -0.4;
      const spike = add(headG, new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.32, 6), gold), 0, 0.46, 0);
      sway = tassel(0.52, st.tassel);
      if (st.head === 'spiked') for (const s of [-1, 1]) { const h = add(headG, new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.35, 6), iron), s * 0.24, 0.3, 0); h.rotation.z = -s * 0.7; }
      if (st.head === 'lion') { add(headG, new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), gold), 0, 0.22, 0.27); for (let k = 0; k < 7; k++) { const a = (k / 6 - 0.5) * 2.4; const m = add(headG, new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 4), gold), Math.sin(a) * 0.13, 0.22 + Math.cos(a) * 0.13, 0.25); m.rotation.z = -a; } }
      void spike; break;
    }
    case 'pheasant': { // 紫金冠＋雉雞翎
      add(headG, new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.2, 10, 1, true), gold), 0, 0.22, 0);
      add(headG, new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), glowM), 0, 0.26, 0.24);
      const plumes = new THREE.Group(); plumes.position.set(0, 0.3, 0); headG.add(plumes);
      for (const s of [-1, 1]) {
        const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.12, 0, 0.02), new THREE.Vector3(s * 0.35, 0.7, -0.1), new THREE.Vector3(s * 0.55, 1.3, -0.45), new THREE.Vector3(s * 0.62, 1.6, -0.95)]);
        plumes.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.035, 5), M('#f0e6d0', { emissive: '#7a1020', emissiveIntensity: 0.2 })));
        for (let k = 1; k < 8; k++) { const p = curve.getPoint(k / 8); const band = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 4), M('#3a1a10')); band.position.copy(p); plumes.add(band); }
      }
      sway = plumes; break;
    }
    case 'hood': {
      const hood = add(headG, new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 10, Math.PI * 0.5 + 0.9, Math.PI * 2 - 1.8, 0, Math.PI * 0.62), M(st.hood, { map: cloth(), side: THREE.DoubleSide })), 0, 0.03, -0.02);
      add(headG, new THREE.Mesh(new THREE.SphereGeometry(0.315, 14, 6, 0, Math.PI * 2, 0, Math.PI * 0.3), M(st.hood, { map: cloth() })), 0, 0.03, -0.02); hood.scale.set(1, 1.15, 1.05);
      for (const s of [-1, 1]) { const tail = add(headG, new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.5, 0.02), M(st.hood)), s * 0.08, -0.15, -0.3); tail.rotation.x = 0.3; }
      add(headG, new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), glowM), 0, 0.2, 0.28);
      break;
    }
    case 'band': {
      const b = add(headG, new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.04, 6, 20), M(st.band)), 0, 0.1, 0); b.rotation.x = Math.PI / 2 - 0.15;
      add(headG, new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), M(hairCol)), 0, 0.3, -0.06);
      for (const s of [-1, 1]) { const t = add(headG, new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.35, 0.02), M(st.band)), s * 0.05, -0.05, -0.3); t.rotation.set(0.5, 0, s * 0.2); }
      break;
    }
    case 'bun': { // 女性髮髻與髮簪、長髮
      add(headG, new THREE.Mesh(new THREE.SphereGeometry(0.285, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6), M(hairCol)), 0, 0.03, -0.02);
      for (const s of [-1, 1]) add(headG, new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), M(hairCol)), s * 0.16, 0.25, -0.05);
      const pin = add(headG, new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 5), gold), 0, 0.28, -0.05); pin.rotation.z = Math.PI / 2;
      add(headG, new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), glowM), 0.25, 0.28, -0.05);
      const hair = add(headG, new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.8, 0.08), M(hairCol)), 0, -0.35, -0.22); hair.rotation.x = 0.12;
      break;
    }
    case 'scholar': { // 綸巾
      const cap = add(headG, new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.24, 0.32), M('#1a1a22', { map: cloth() })), 0, 0.27, -0.02); cap.rotation.x = -0.1;
      add(headG, new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), M('#1a1a22')), 0, 0.04, -0.02);
      for (const s of [-1, 1]) { const r = add(headG, new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.45, 0.02), M('#1a1a22')), s * 0.1, 0.05, -0.32); r.rotation.x = 0.35; }
      break;
    }
    case 'crown': case 'sage': {
      add(headG, new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), M(st.head === 'sage' ? '#ececec' : hairCol)), 0, 0.3, -0.04);
      if (st.head === 'crown') { add(headG, new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.14, 8, 1, true), gold), 0, 0.36, -0.04); const p = add(headG, new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.4, 5), gold), 0, 0.37, -0.04); p.rotation.z = Math.PI / 2; }
      else { const p = add(headG, new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.36, 5), M('#5a3a22')), 0, 0.34, -0.04); p.rotation.z = Math.PI / 2; }
      break;
    }
    case 'turban': {
      const t = add(headG, new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.1, 8, 20), M('#e0c020', { map: cloth() })), 0, 0.14, 0); t.rotation.x = Math.PI / 2;
      add(headG, new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), M('#e0c020', { map: cloth() })), 0, 0.24, -0.02).scale.y = 0.7;
      for (const s of [-1, 1]) { const tail = add(headG, new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.02), M('#e0c020')), s * 0.08, -0.12, -0.3); tail.rotation.set(0.35, 0, s * 0.15); }
      add(headG, new THREE.Mesh(new THREE.OctahedronGeometry(0.06), glowM), 0, 0.2, 0.3);
      break;
    }
    case 'feathers': {
      const ring = add(headG, new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.05, 6, 20), gold), 0, 0.12, 0); ring.rotation.x = Math.PI / 2;
      const crown = new THREE.Group(); crown.position.set(0, 0.12, -0.02); headG.add(crown);
      const cols = ['#e04020', '#f0c020', '#20a060', '#2060d0'];
      for (let k = 0; k < 9; k++) { const a = (k / 8 - 0.5) * 2.6; const f = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.6, 4), M(cols[k % 4], { emissive: cols[k % 4], emissiveIntensity: 0.15 })); f.position.set(Math.sin(a) * 0.22, 0.3 + Math.cos(a) * 0.1, -0.08); f.rotation.z = -a * 0.6; f.scale.z = 0.3; crown.add(f); }
      sway = crown; break;
    }
    case 'messy': for (let k = 0; k < 9; k++) { const a = Math.random() * Math.PI * 2; const h = add(headG, new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 4), M(hairCol)), Math.cos(a) * 0.16, 0.22, Math.sin(a) * 0.16 - 0.04); h.rotation.set(Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8); } break;
    case 'bald': default: break;
  }

  // 披風（非長袍職業）：三段可擺動
  let cape = null;
  if (!robed && st.back !== 'pelt') {
    cape = new THREE.Group(); cape.position.set(0, 1.9, -0.5);
    const geo = new THREE.PlaneGeometry(0.95, 1.6, 4, 6); geo.translate(0, -0.8, 0);
    const pos = geo.attributes.position; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); pos.setZ(i, (x * x) * 0.45); pos.setX(i, x * (1 + -pos.getY(i) * 0.25)); }
    geo.computeVertexNormals();
    cape.add(new THREE.Mesh(geo, M('#ffffff', { map: capeTex(st.cape || '#' + team.getHexString(), kingdomName), side: THREE.DoubleSide })));
    body.add(cape);
  }

  // 背上物件
  if (st.quiver) { const q = add(body, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.7, 8), M('#5a3a22')), 0.18, 1.5, -0.38); q.rotation.z = -0.4; for (let k = 0; k < 4; k++) { const a = add(body, new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.12, 4), M('#f0f0f0')), 0.34 + k * 0.02, 1.88 + k * 0.01, -0.38 + (k - 1.5) * 0.04); a.rotation.z = -0.4; } }
  if (st.back === 'qin') { const q = add(body, new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.3, 0.08), M('#4a2a1a', { roughness: 0.4 })), 0, 1.4, -0.42); q.rotation.z = 0.7; for (let k = 0; k < 7; k++) { const s = add(body, new THREE.Mesh(new THREE.BoxGeometry(0.01, 1.2, 0.01), M('#f0e0b0', { emissive: '#ffd080', emissiveIntensity: 0.5 })), 0, 1.4, -0.37); s.rotation.z = 0.7; s.position.x += (k - 3) * 0.03; } }
  if (st.back === 'gourd') { add(body, new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), M('#c08a3a')), 0.35, 0.95, -0.2); add(body, new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), M('#c08a3a')), 0.35, 1.13, -0.2); }
  if (st.back === 'basket') { add(body, new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.5, 10, 1, true), M('#a07a40', { map: cloth(), side: THREE.DoubleSide })), 0, 1.45, -0.5); for (let k = 0; k < 4; k++) add(body, new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.3, 5), M('#4a9a4a')), (k - 1.5) * 0.1, 1.78, -0.5); }

  // 飄帶（女將）
  let ribbons = null;
  if (st.ribbons) {
    ribbons = new THREE.Group(); ribbons.position.y = 1.4; body.add(ribbons);
    const rm = M(st.ribbons, { emissive: st.ribbons, emissiveIntensity: 0.35, side: THREE.DoubleSide });
    for (const s of [-1, 1]) {
      const pts = []; for (let k = 0; k <= 10; k++) { const a = k / 10 * Math.PI * 1.4; pts.push(new THREE.Vector3(Math.cos(a) * 0.75 * s, 0.4 - k * 0.07 + Math.sin(a * 2) * 0.1, Math.sin(a) * 0.75 - 0.1)); }
      ribbons.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.035, 4), rm));
    }
  }

  // 兵器
  const weapon = buildWeapon(def.weapon, glow, M, metal);
  weapon.position.set(0, -0.72, 0.06);
  armR.add(weapon);

  if (sway) sway.userData.keep = true;
  body.traverse((o) => { if (o.isMesh) { o.castShadow = shadows; o.receiveShadow = false; } });
  mergeStatic(body);

  // 額外動畫：呼吸、披風與頭飾擺動、飄帶
  const extra = (t, mv) => {
    torso.scale.y = 1 + Math.sin(t * 2.2) * 0.012;
    if (sway) sway.rotation.x = Math.sin(t * 2.6) * 0.08 - (mv ? 0.2 : 0);
    if (ribbons) { ribbons.rotation.y = Math.sin(t * 1.4) * 0.3; ribbons.position.y = 1.4 + Math.sin(t * 2) * 0.05; }
    if (!mv) { armL.rotation.x = Math.sin(t * 1.6) * 0.05; armL.rotation.z = 0.08; }
    else armL.rotation.x = -Math.sin(t * 11) * 0.45;
    headG.rotation.y = Math.sin(t * 0.7) * 0.15;
  };
  return { body, legL: legs[0], legR: legs[1], arm: armR, armL, cape, extra };
}

// ── 兵器 ─────────────────────────────────────────
function shapeMesh(pts, depth, mat, curve = false) {
  const sh = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? (curve ? sh.quadraticCurveTo(x, y, x, y) : sh.lineTo(x, y)) : sh.moveTo(x, y)));
  sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: depth * 0.4, bevelSize: 0.015, bevelSegments: 1 });
  g.translate(0, 0, -depth / 2);
  return new THREE.Mesh(g, mat);
}
function crescent(r, w, a0, a1, mat, depth = 0.04) {
  const sh = new THREE.Shape();
  sh.absarc(0, 0, r, a0, a1, false);
  sh.absarc(w * 0.35, 0, r - w, a1, a0, true);
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: false }); g.translate(0, 0, -depth / 2);
  return new THREE.Mesh(g, mat);
}

export function buildWeapon(type, glow, M, metal) {
  const g = new THREE.Group();
  const wood = M('#4a2c18', { roughness: 0.7 }), lacquer = M('#7a1a14', { roughness: 0.35 });
  const gold = metal('#d4a443'), steel = metal('#dfe5ec');
  const glowM = new THREE.MeshStandardMaterial({ color: glow, emissive: glow, emissiveIntensity: 1.4, metalness: 0.7, roughness: 0.25 });
  const shaft = (len, r = 0.045, mat = lacquer) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
  const add = (m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); g.add(m); return m; };
  const redTassel = (y) => { const t = add(new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 8, 1, true), M('#c41e1e', { side: THREE.DoubleSide, roughness: 0.95 })), 0, y, 0); t.rotation.x = Math.PI; add(new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.02, 4, 10), gold), 0, y + 0.16, 0).rotation.x = Math.PI / 2; };
  switch (type) {
    case 'spear': {
      add(shaft(3.3)); add(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 6), gold), 0, -1.72, 0).rotation.x = Math.PI;
      add(shapeMesh([[0, 0], [0.11, 0.18], [0.06, 0.55], [0, 0.72], [-0.06, 0.55], [-0.11, 0.18]], 0.03, glowM), 0, 1.66, 0);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.14, 8), gold), 0, 1.62, 0);
      redTassel(1.45); g.rotation.x = 0.2; break;
    }
    case 'glaive': { // 偃月刀
      add(shaft(3.0)); add(new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.25, 6), gold), 0, -1.6, 0).rotation.x = Math.PI;
      add(shapeMesh([[0, 0], [0.12, 0], [0.32, 0.35], [0.36, 0.8], [0.18, 1.15], [0.24, 0.75], [0.1, 0.35], [0, 0.25]], 0.035, glowM), -0.04, 1.45, 0);
      add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), gold), 0.02, 1.5, 0);
      add(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.2, 5), gold), -0.08, 1.6, 0).rotation.z = 0.9;
      redTassel(1.3); g.rotation.x = 0.2; break;
    }
    case 'halberd': { // 方天畫戟
      add(shaft(3.4)); add(shapeMesh([[0, 0], [0.08, 0.2], [0, 0.6], [-0.08, 0.2]], 0.03, glowM), 0, 1.72, 0);
      for (const s of [-1, 1]) { const c = add(crescent(0.2, 0.07, -1.2, 1.2, glowM), s * 0.1, 1.78, 0); if (s < 0) c.rotation.z = Math.PI; }
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 8), gold), 0, 1.68, 0);
      redTassel(1.5); g.rotation.x = 0.2; break;
    }
    case 'axe': case 'twin': { // 雙戟／雙斧
      for (const z of [-0.28, 0.28]) {
        const h = new THREE.Group(); h.position.z = z; g.add(h);
        const s = shaft(1.5, 0.04); h.add(s);
        const head = type === 'axe' ? crescent(0.32, 0.14, -1.2, 1.2, glowM, 0.05) : shapeMesh([[0, 0], [0.05, 0.15], [0, 0.4], [-0.05, 0.15]], 0.03, glowM);
        head.position.set(type === 'axe' ? 0.05 : 0, 0.7, 0); h.add(head);
        if (type === 'twin') { const side = crescent(0.18, 0.06, -1.2, 1.2, glowM); side.position.set(0.12, 0.62, 0); h.add(side); }
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), gold); cap.position.y = -0.75; h.add(cap);
      }
      break;
    }
    case 'hammer': { // 錘
      add(shaft(2.1, 0.055, wood));
      const head = add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), metal('#8a6a3a')), 0, 1.15, 0);
      for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; const sp = add(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.25, 5), glowM), Math.cos(a) * 0.42, 1.15 + (k % 2 ? 0.18 : -0.18), Math.sin(a) * 0.42); sp.lookAt(0, 1.15 + (k % 2 ? 0.5 : -0.5), 0); sp.rotateX(-Math.PI / 2); }
      add(new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.04, 6, 20), gold), 0, 1.15, 0).rotation.x = Math.PI / 2;
      void head; break;
    }
    case 'blade': { // 大刀（環首）
      add(shaft(0.45, 0.04, wood), 0, -0.1, 0);
      add(new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.02, 6, 12), gold), 0, -0.4, 0);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.1), gold), 0, 0.15, 0);
      add(shapeMesh([[-0.05, 0], [0.09, 0], [0.14, 0.9], [0.06, 1.35], [-0.05, 1.05]], 0.03, glowM), 0, 0.17, 0);
      break;
    }
    case 'sword': { // 劍
      add(shaft(0.32, 0.035, wood), 0, -0.05, 0);
      add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 5), gold), 0, -0.24, 0);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.06, 0.08), gold), 0, 0.13, 0);
      add(shapeMesh([[-0.04, 0], [0.04, 0], [0.04, 1.0], [0, 1.14], [-0.04, 1.0]], 0.02, glowM), 0, 0.16, 0);
      const t = add(new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.25, 6), M('#c41e1e')), 0, -0.4, 0); t.rotation.x = Math.PI;
      break;
    }
    case 'bow': { // 反曲弓
      const pts = []; for (let k = 0; k <= 12; k++) { const v = k / 12 * 2 - 1; pts.push(new THREE.Vector3(0, v * 0.95, -0.28 + Math.abs(v) ** 0.7 * 0.28 - (Math.abs(v) > 0.85 ? (Math.abs(v) - 0.85) * 1.5 : 0))); }
      add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.035, 5), lacquer)).position.z = 0.25;
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.9, 4), M('#f0f0e0', { emissive: glow, emissiveIntensity: 0.6 })), 0, 0, 0.27);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.2, 6), gold));
      for (const y of [-0.95, 0.95]) add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), glowM), 0, y, 0.24);
      g.rotation.y = Math.PI / 2; break;
    }
    case 'throw': { // 飛刀
      for (let i = 0; i < 5; i++) { const k = add(shapeMesh([[0, 0], [0.04, 0.08], [0, 0.4], [-0.04, 0.08]], 0.015, glowM), 0, 0.05, -0.3 + i * 0.15); k.rotation.x = (i - 2) * 0.15; }
      break;
    }
    case 'fan': { // 羽扇
      add(shaft(0.4, 0.03, gold), 0, 0.1, 0);
      const fm = M('#f6f3ea', { emissive: glow, emissiveIntensity: 0.25, side: THREE.DoubleSide });
      for (let k = 0; k < 11; k++) { const a = (k / 10 - 0.5) * 1.5; const f = add(new THREE.Mesh(new THREE.CircleGeometry(0.11, 8), fm), Math.sin(a) * 0.3, 0.55 + Math.cos(a) * 0.25, 0); f.scale.set(0.6, 2.4, 1); f.rotation.z = -a; }
      add(new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), glowM), 0, 0.32, 0.02);
      break;
    }
    case 'staff': default: { // 錫杖
      add(shaft(2.8, 0.045, wood));
      add(new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.03, 6, 20), gold), 0, 1.65, 0);
      for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2; add(new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 4, 10), gold), Math.cos(a) * 0.26, 1.5 + Math.sin(a) * 0.05, Math.sin(a) * 0.05); }
      add(new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), glowM), 0, 1.65, 0);
      add(new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.2, 6), gold), 0, 1.95, 0);
    }
  }
  return g;
}

// ── 兵卒 ─────────────────────────────────────────
const CREEP_MATS = new Map();
export function buildCreepModel(type, team, shadows) {
  const M = matCache(CREEP_MATS);
  const metal = (c) => M(c, { metalness: 0.8, roughness: 0.35 });
  const body = new THREE.Group();
  const add = (p, m, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); p.add(m); return m; };
  const armor = M(team.clone().multiplyScalar(0.75), { map: lamellar(), metalness: 0.35, roughness: 0.5 });
  const legs = [];
  for (const s of [-1, 1]) { const l = new THREE.Group(); l.position.set(s * 0.14, 0.62, 0); add(l, new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.6, 6), M('#3a3026')), 0, -0.3, 0); add(l, new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.08, 0.24), M('#22180f')), 0, -0.58, 0.04); body.add(l); legs.push(l); }
  add(body, new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.27, 0.65, 8), armor), 0, 0.95, 0).scale.z = 0.8;
  add(body, new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.3, 8, 1, true), M('#5a4630', { side: THREE.DoubleSide })), 0, 0.58, 0);
  add(body, new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), M('#d8ae86')), 0, 1.45, 0);
  // 斗笠或鐵盔
  if (type === 'archer') { const hat = add(body, new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.2, 10), M('#c8a868', { map: cloth() })), 0, 1.65, 0); void hat; }
  else { add(body, new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), metal('#6a6e76')), 0, 1.5, 0); const t = add(body, new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 6), M('#c41e1e')), 0, 1.75, 0); t.rotation.x = Math.PI; }
  const arm = new THREE.Group(); arm.position.set(0.36, 1.2, 0); body.add(arm);
  add(arm, new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.45, 6), armor), 0, -0.2, 0);
  if (type === 'archer') {
    const pts = []; for (let k = 0; k <= 8; k++) { const v = k / 8 * 2 - 1; pts.push(new THREE.Vector3(0, v * 0.55, Math.abs(v) ** 0.8 * 0.18)); }
    const bow = add(arm, new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.025, 4), M('#6a4a2a')), 0, -0.4, 0.05); bow.rotation.y = Math.PI / 2;
    const q = add(body, new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.06, 0.5, 6), M('#5a3a22')), -0.12, 1.1, -0.28); q.rotation.z = 0.35;
  } else {
    add(arm, new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.8, 5), M('#4a2c18')), 0, -0.1, 0.05);
    add(arm, new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.25, 5), metal('#d8dde4')), 0, 0.9, 0.05);
    const sh = add(body, new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 12), M(team, { metalness: 0.3 })), -0.38, 0.95, 0.08); sh.rotation.z = Math.PI / 2;
    add(body, new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 5), metal('#d4a443')), -0.42, 0.95, 0.08);
  }
  body.traverse((o) => { if (o.isMesh) o.castShadow = shadows; });
  mergeStatic(body);
  return { body, arm, legL: legs[0], legR: legs[1] };
}

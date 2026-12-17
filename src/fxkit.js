// 特效用的程式生成貼圖：光暈、光環、法陣
import * as THREE from 'three';

function canvasTex(size, draw) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 柔和圓形光暈
export const glowTex = canvasTex(128, (g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.75)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
});

// 衝擊波光環
export const ringTex = canvasTex(256, (g, s) => {
  const gr = g.createRadialGradient(s / 2, s / 2, s * 0.3, s / 2, s / 2, s / 2);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.15)');
  gr.addColorStop(0.9, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
});

// 符文法陣：同心圓、八卦爻、放射線、外圈符紋
export const circleTex = canvasTex(512, (g, s) => {
  const c = s / 2; g.translate(c, c);
  g.strokeStyle = 'rgba(255,255,255,0.95)'; g.fillStyle = 'rgba(255,255,255,0.95)';
  const ring = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.stroke(); };
  ring(c * 0.97, 6); ring(c * 0.88, 2); ring(c * 0.62, 4); ring(c * 0.55, 1.5); ring(c * 0.2, 3);
  // 外圈符紋
  for (let i = 0; i < 48; i++) {
    g.save(); g.rotate((i / 48) * Math.PI * 2);
    const h = i % 3 === 0 ? 16 : 9;
    g.fillRect(-2, -c * 0.93, 4, h); if (i % 2) g.fillRect(-7, -c * 0.93 + h + 3, 14, 3);
    g.restore();
  }
  // 八卦
  for (let k = 0; k < 8; k++) {
    g.save(); g.rotate((k / 8) * Math.PI * 2);
    for (let j = 0; j < 3; j++) {
      const y = -c * 0.8 + j * 13;
      if ((k >> j) & 1) { g.fillRect(-26, y, 21, 7); g.fillRect(5, y, 21, 7); } else g.fillRect(-26, y, 52, 7);
    }
    g.restore();
  }
  // 放射線與內圈星形
  g.lineWidth = 2;
  for (let i = 0; i < 16; i++) { g.save(); g.rotate((i / 16) * Math.PI * 2); g.beginPath(); g.moveTo(0, -c * 0.22); g.lineTo(0, -c * 0.55); g.stroke(); g.restore(); }
  g.lineWidth = 3; g.beginPath();
  for (let i = 0; i <= 8; i++) { const a = (i * 3 / 8) * Math.PI * 2; const x = Math.sin(a) * c * 0.55, y = -Math.cos(a) * c * 0.55; i ? g.lineTo(x, y) : g.moveTo(x, y); }
  g.stroke();
});

export const additive = (color, opacity = 1, map = glowTex) => new THREE.MeshBasicMaterial({
  color, map, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
});
export const spriteMat = (color, opacity = 1) => new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });

// 河水著色器：波光、岸邊白浪
export function waterMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTime: { value: 0 }, uDeep: { value: new THREE.Color('#123f66') }, uShallow: { value: new THREE.Color('#2a6f96') } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uDeep; uniform vec3 uShallow; varying vec2 vUv;
      void main(){
        vec2 uv = vUv;
        float edge = smoothstep(0.0, 0.25, uv.x) * smoothstep(1.0, 0.75, uv.x);
        vec3 col = mix(uShallow, uDeep, edge);
        float w1 = sin(uv.y * 260.0 + uTime * 1.6 + sin(uv.x * 14.0 + uTime) * 2.0) * 0.5 + 0.5;
        float w2 = sin(uv.y * 170.0 - uTime * 1.1 + uv.x * 26.0) * 0.5 + 0.5;
        float w3 = sin(uv.y * 90.0 + uTime * 0.7 - uv.x * 9.0) * 0.5 + 0.5;
        col += vec3(0.1, 0.18, 0.24) * pow(w1 * w2, 4.0) * 0.6;
        col += vec3(0.6, 0.7, 0.8) * pow(w1 * w2 * w3, 24.0) * 0.45;
        float foam = (1.0 - smoothstep(0.0, 0.07, uv.x)) + (1.0 - smoothstep(0.0, 0.07, 1.0 - uv.x));
        col = mix(col, vec3(0.85, 0.95, 1.0), clamp(foam, 0.0, 1.0) * (0.55 + 0.35 * w3));
        float a = 0.88 * smoothstep(0.0, 0.02, uv.x) * smoothstep(1.0, 0.98, uv.x);
        gl_FragColor = vec4(col, a);
      }`,
  });
}

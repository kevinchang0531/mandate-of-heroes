// 由 src/config.js 產生生圖清單 art/manifest.json（每行一張：name、size、prompt）
// 用法：node tools/make_manifest.mjs
import { writeFileSync } from 'node:fs';
import { HEROES, ELEMENTS } from '../src/config.js';

const EL_NAME = { fire: 'fiery orange', thunder: 'electric blue', wind: 'pale green wind', water: 'deep blue water',
  gold: 'golden', shadow: 'violet shadow', jade: 'jade green', blood: 'crimson', earth: 'amber earth' };

const NO_TEXT = 'Absolutely no text, no letters, no Chinese characters, no watermark, no logo, no signature.';
const items = [];

for (const h of HEROES) {
  const main = h.skills[3].el;
  items.push({
    name: `portrait_${h.id}`,
    size: 'portrait orientation, about 2:3 aspect ratio',
    prompt: `Original character key art for a mythic fantasy Three Kingdoms era strategy-battle game. The character is ${h.id} (a Three Kingdoms figure): ${h.look}. ` +
      `Half-body heroic pose, facing slightly toward the viewer, centered with some headroom. Painterly semi-realistic digital painting, dramatic rim lighting, ` +
      `rich saturated colors, ancient Chinese mythic atmosphere, dark misty background with ${EL_NAME[main]} magical glow. ` +
      `Original design, not based on any existing video game. ${NO_TEXT}`,
  });
}
for (const h of HEROES) {
  const s = h.skills;
  items.push({
    name: `icons_${h.id}`,
    size: 'square, 1:1 aspect ratio',
    prompt: `A 2x2 grid of four square fantasy game ability icons, each icon filling exactly one quadrant edge to edge, with a thin dark gap line between quadrants. ` +
      `Ancient Chinese mythic painted style, bold readable silhouette in the center of each icon, glowing magical accents, dark vignette background. ` +
      `Top-left icon: ${s[0].ic}, ${EL_NAME[s[0].el]} glow. Top-right icon: ${s[1].ic}, ${EL_NAME[s[1].el]} glow. ` +
      `Bottom-left icon: ${s[2].ic}, ${EL_NAME[s[2].el]} glow. Bottom-right icon: ${s[3].ic}, ${EL_NAME[s[3].el]} glow, the most dramatic of the four. ` +
      `${NO_TEXT}`,
  });
}
items.push({
  name: 'keyart',
  size: 'landscape, about 3:2 aspect ratio',
  prompt: `Epic mythic fantasy Three Kingdoms battlefield at dusk: two armies, one under golden banners and one under violet banners, clash across three ` +
    `river-split roads leading to two giant bronze ritual cauldrons glowing with magic; arrow towers on hills, dragons of fire and thunder in the storm clouds. ` +
    `Painterly cinematic wide shot, dramatic lighting. ${NO_TEXT}`,
});

writeFileSync(new URL('../art/manifest.json', import.meta.url), JSON.stringify(items, null, 1));
console.log(`manifest: ${items.length} images`);

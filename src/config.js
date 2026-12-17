// 《天命群雄 Mandate of Heroes》— 所有可調數值集中在這個檔案。
// 改這裡的數字，重新整理頁面就會生效；不需要動其他程式碼。

export const GAME = {
  title: '天命群雄',
  subtitle: 'Mandate of Heroes',
  teams: [
    { id: 0, name: '天命軍', color: '#f2c14e', dark: '#7a5a12' },
    { id: 1, name: '逆命軍', color: '#c04bff', dark: '#4a1470' },
  ],
  startGold: 650,
  passiveGold: 3,          // 每秒自動獲得的金錢
  maxLevel: 15,
  ultLevel: 4,             // 大招（R）解鎖等級
  respawnBase: 6,          // 復活秒數 = respawnBase + 等級 × respawnPerLevel
  respawnPerLevel: 1.6,
  waveFirst: 4,            // 第一波兵卒出發秒數
  waveInterval: 26,        // 每波間隔秒數
  waveMelee: 3,
  waveArcher: 2,
  creepScalePerMin: 0.065, // 兵卒每分鐘成長比例
  xpRange: 14,             // 在這個距離內才分得到經驗
  skillScalePerLevel: 0.09,
  armorFactor: 4,          // 傷害倍率 = 100 / (100 + 護甲 × armorFactor)
  skillArmorRatio: 0.5,    // 技能傷害只吃一半護甲
  fountainRadius: 14,
  fountainHeal: 0.12,      // 泉水每秒回復最大值比例
  fountainDps: 450,
  shopRadius: 18,
  tpTime: 3.5,            // 傳送引導秒數（同樣會被打斷）
  tpCd: 50,               // 傳送冷卻秒數
  recallTime: 5,          // 回城引導秒數（移動、攻擊、施法、受傷、暈眩都會中斷）
};

// 每一級所需經驗（累積）
export const XP_TABLE = Array.from({ length: 16 }, (_, i) => (i <= 1 ? 0 : Math.round(90 * (i - 1) + 22 * (i - 1) * (i - 1))));

export const REWARD = {
  heroGold: 260, heroGoldPerLevel: 18, assistGold: 110,
  heroXp: 140, heroXpPerLevel: 32,
  meleeGold: 24, archerGold: 18, meleeXp: 34, archerXp: 28,
  towerGold: 180, towerTeamGold: 90,
};

export const ROLES = {
  tank:     { name: '坦克', hp: 920, hpLv: 112, mp: 300, mpLv: 25, atk: 52, atkLv: 4,   as: 1.2,  range: 2.4, spd: 6.8, armor: 10, armorLv: 1.5, regen: 3.0 },
  fighter:  { name: '戰士', hp: 800, hpLv: 100, mp: 300, mpLv: 28, atk: 60, atkLv: 5,   as: 1.1,  range: 2.5, spd: 7.0, armor: 7,  armorLv: 1.2, regen: 2.4 },
  assassin: { name: '刺客', hp: 680, hpLv: 86,  mp: 300, mpLv: 28, atk: 64, atkLv: 5.5, as: 1.0,  range: 2.3, spd: 7.4, armor: 5,  armorLv: 1.0, regen: 2.0 },
  marksman: { name: '射手', hp: 610, hpLv: 80,  mp: 320, mpLv: 28, atk: 58, atkLv: 6,   as: 1.0,  range: 8.5, spd: 6.8, armor: 4,  armorLv: 0.8, regen: 1.8 },
  mage:     { name: '法師', hp: 580, hpLv: 76,  mp: 460, mpLv: 42, atk: 46, atkLv: 3,   as: 1.25, range: 8.0, spd: 6.7, armor: 4,  armorLv: 0.8, regen: 1.8 },
  support:  { name: '輔助', hp: 650, hpLv: 86,  mp: 430, mpLv: 40, atk: 44, atkLv: 3,   as: 1.2,  range: 7.5, spd: 6.9, armor: 5,  armorLv: 1.0, regen: 2.2 },
};

export const KINGDOMS = { 魏: '#4a7bd6', 蜀: '#3fae5a', 吳: '#d6493d', 群: '#b9a27a' };

// 技能元素 → 特效顏色
export const ELEMENTS = {
  fire: '#ff6a2a', thunder: '#8fd8ff', wind: '#b6ffd0', water: '#4aa8ff',
  gold: '#ffd35a', shadow: '#a06bff', jade: '#46f0b0', blood: '#ff3550', earth: '#d9a45b',
};

// ── 技能效果模板 ───────────────────────────────────────────
// bolt  投射物      blast 指定地點爆炸   zone  持續區域     nova  自身周圍爆發
// dash  衝刺        blink 瞬移           leap  跳躍落地重擊 buff  自身強化
// team  友軍強化    strike 鎖定突襲     chain 連鎖彈跳     cone  前方扇形
// line  直線斬擊    aura  持續環身傷害
// 參數：cd 冷卻、mp 耗魔、range 施放距離、r 半徑、dmg 傷害、stun 暈眩秒、slow [比例,秒]、
// root 定身秒、knock 擊退距離、delay 延遲、dur 持續、dps 每秒傷害、heal 治療、shield 護盾、
// haste 加速比例、as 攻速比例、dr 減傷比例、ls 吸血比例、ab 攻擊力加成、inv 隱身秒、
// count 數量、spread 散射角度、pierce 穿透、w 寬度、len 長度、bounces 彈跳次數、miss 已損生命%傷害、
// dashTo 突進到目標、dist 距離、ang 扇形角度、hot 持續治療總量、el 元素、ic 圖示描述（生圖用）

const S = (name, kind, p) => ({ name, kind, ...p });

export const HEROES = [
  // ── 坦克 ──
  { id: 'zhangfei', name: '張飛', title: '燕人怒雷', kingdom: '蜀', role: 'tank', weapon: 'spear', color: '#2b2b33',
    look: 'burly black-bearded warrior with wild eyes, dark iron armor with tiger motifs, serpent spear crackling with thunder',
    skills: [
      S('震天怒吼', 'nova',  { cd: 8,  mp: 50,  r: 5,   dmg: 80,  slow: [0.4, 2], el: 'thunder', ic: 'roaring mouth emitting thunder shockwave' }),
      S('虎鬚鐵甲', 'buff',  { cd: 14, mp: 60,  dur: 4, shield: 170, dr: 0.2, el: 'earth', ic: 'iron tiger-face shield' }),
      S('蛇矛突陣', 'dash',  { cd: 11, mp: 60,  dist: 9, w: 2, dmg: 70, stun: 0.6, el: 'thunder', ic: 'serpent spear charging forward' }),
      S('斷橋一喝', 'nova',  { cd: 55, mp: 120, r: 8.5, dmg: 200, stun: 1.8, el: 'thunder', ic: 'broken bridge under giant thunder roar' }),
    ] },
  { id: 'xuchu', name: '許褚', title: '虎痴', kingdom: '魏', role: 'tank', weapon: 'hammer', color: '#6b4a2a',
    look: 'massive bare-chested strongman with tiger pelt over shoulders, huge bronze hammer, golden tiger spirit aura',
    skills: [
      S('裸衣衝撞', 'dash',  { cd: 10, mp: 55,  dist: 8, w: 2.2, dmg: 90, knock: 4, el: 'earth', ic: 'shoulder charge with dust burst' }),
      S('虎衛之盾', 'team',  { cd: 16, mp: 80,  r: 7, shield: 130, dur: 4, el: 'gold', ic: 'golden tiger guarding allies' }),
      S('虎痴擒摔', 'strike',{ cd: 12, mp: 60,  range: 3.2, dmg: 100, stun: 1.0, el: 'earth', ic: 'giant hands grabbing and slamming' }),
      S('虎癡狂暴', 'buff',  { cd: 60, mp: 100, dur: 6, dr: 0.4, ab: 40, aura: { r: 4, dps: 45 }, el: 'blood', ic: 'raging tiger spirit eyes glowing red' }),
    ] },
  { id: 'dianwei', name: '典韋', title: '古之惡來', kingdom: '魏', role: 'tank', weapon: 'axe', color: '#3d2a1e',
    look: 'towering fierce guardian with twin heavy halberd-axes, scarred face, black lamellar armor, crimson battle aura',
    skills: [
      S('雙戟飛擲', 'bolt',  { cd: 7,  mp: 45,  range: 12, dmg: 100, slow: [0.35, 1.5], w: 1.4, el: 'blood', ic: 'two spinning axes flying' }),
      S('惡來鐵壁', 'buff',  { cd: 15, mp: 70,  dur: 4, shield: 220, el: 'earth', ic: 'wall of iron shields' }),
      S('震地躍擊', 'leap',  { cd: 12, mp: 70,  range: 7, r: 3.2, dmg: 90, stun: 0.8, el: 'earth', ic: 'warrior leaping and cracking ground' }),
      S('死守轅門', 'buff',  { cd: 60, mp: 110, dur: 6, dr: 0.5, aura: { r: 5, dps: 60 }, el: 'blood', ic: 'lone guardian at fortress gate' }),
    ] },
  { id: 'huanggai', name: '黃蓋', title: '苦肉焚舟', kingdom: '吳', role: 'tank', weapon: 'staff', color: '#8a3a1e',
    look: 'grizzled veteran admiral with iron whip-staff, red scale armor, flames of a burning warship behind him',
    skills: [
      S('鐵鞭橫掃', 'cone',  { cd: 7,  mp: 45,  len: 6, ang: 70, dmg: 90, slow: [0.35, 1.5], el: 'earth', ic: 'iron whip sweeping arc' }),
      S('苦肉之計', 'buff',  { cd: 15, mp: 60,  dur: 4, shield: 160, haste: 0.3, el: 'blood', ic: 'scarred back with burning resolve' }),
      S('火船衝鋒', 'dash',  { cd: 12, mp: 70,  dist: 10, w: 2.4, dmg: 85, burn: 60, el: 'fire', ic: 'burning ship ramming forward' }),
      S('赤壁焚舟', 'line',  { cd: 55, mp: 120, len: 24, w: 3.4, dmg: 260, delay: 0.5, burn: 80, el: 'fire', ic: 'fleet of fire ships on river' }),
    ] },
  { id: 'menghuo', name: '孟獲', title: '南蠻王', kingdom: '群', role: 'tank', weapon: 'hammer', color: '#5a6b2a',
    look: 'jungle king with feathered headdress, war paint, bone and bronze armor, giant stone mace, spirit elephant behind',
    skills: [
      S('巨象踐踏', 'nova',  { cd: 9,  mp: 55,  r: 4.2, dmg: 90, stun: 0.7, el: 'earth', ic: 'elephant foot stomping ground' }),
      S('七擒不屈', 'buff',  { cd: 16, mp: 70,  dur: 5, shield: 180, hot: 160, el: 'jade', ic: 'seven broken chains glowing' }),
      S('蠻族投斧', 'bolt',  { cd: 7,  mp: 40,  range: 12, dmg: 90, slow: [0.4, 1.5], el: 'earth', ic: 'tribal axe spinning in air' }),
      S('萬象奔騰', 'dash',  { cd: 60, mp: 120, dist: 15, w: 4, dmg: 200, stun: 1.0, el: 'earth', ic: 'stampede of war elephants' }),
    ] },
  // ── 戰士 ──
  { id: 'guanyu', name: '關羽', title: '武聖', kingdom: '蜀', role: 'fighter', weapon: 'glaive', color: '#1f6b3a',
    look: 'majestic red-faced general with long flowing black beard, green robe over golden armor, green dragon crescent blade glowing jade',
    skills: [
      S('青龍斬', 'cone',    { cd: 6,  mp: 45,  len: 6.5, ang: 80, dmg: 120, el: 'jade', ic: 'green dragon blade slash arc' }),
      S('刮骨療毒', 'buff',  { cd: 16, mp: 60,  dur: 3, hot: 200, dr: 0.15, el: 'jade', ic: 'healing arm with jade glow' }),
      S('拖刀計', 'dash',    { cd: 10, mp: 55,  dist: 8, w: 2, dmg: 90, slow: [0.4, 2], el: 'jade', ic: 'blade dragging on ground sparks' }),
      S('水淹七軍', 'zone',  { cd: 55, mp: 120, range: 10, r: 8, dur: 5, dps: 70, slow: [0.45, 0.6], el: 'water', ic: 'great flood waves swallowing army' }),
    ] },
  { id: 'lvbu', name: '呂布', title: '飛將', kingdom: '群', role: 'fighter', weapon: 'halberd', color: '#7a1020',
    look: 'peerless warrior with pheasant-feather crown, crimson and black ornate armor, sky-piercer halberd, fiery red horse spirit',
    skills: [
      S('畫戟橫掃', 'nova',  { cd: 7,  mp: 45,  r: 4.5, dmg: 120, el: 'blood', ic: 'halberd spinning sweep' }),
      S('赤兔奔騰', 'buff',  { cd: 14, mp: 50,  dur: 3, haste: 0.5, el: 'fire', ic: 'red horse galloping in flames' }),
      S('轅門射戟', 'bolt',  { cd: 9,  mp: 55,  range: 16, dmg: 110, pierce: true, spd: 34, el: 'gold', ic: 'arrow striking halberd blade far away' }),
      S('天下無雙', 'leap',  { cd: 55, mp: 120, range: 10, r: 5, dmg: 280, stun: 1.2, el: 'blood', ic: 'warrior descending with crimson explosion' }),
    ] },
  { id: 'machao', name: '馬超', title: '錦馬超', kingdom: '蜀', role: 'fighter', weapon: 'spear', color: '#c9cfd8',
    look: 'handsome young cavalry general in silver lion-head armor, white cape, silver spear, western plains wind swirling',
    skills: [
      S('銀槍突刺', 'line',  { cd: 6,  mp: 40,  len: 8, w: 2, dmg: 110, el: 'wind', ic: 'silver spear thrust light streak' }),
      S('西涼鐵騎', 'buff',  { cd: 14, mp: 55,  dur: 4, haste: 0.4, as: 0.3, el: 'wind', ic: 'cavalry horses dust storm' }),
      S('馬踏連營', 'dash',  { cd: 11, mp: 60,  dist: 10, w: 2.2, dmg: 90, stun: 0.5, el: 'wind', ic: 'horse hooves trampling' }),
      S('神威天將', 'dash',  { cd: 55, mp: 120, dist: 18, w: 3.5, dmg: 240, knock: 5, el: 'wind', ic: 'divine general charging with storm' }),
    ] },
  { id: 'zhangliao', name: '張遼', title: '威震逍遙', kingdom: '魏', role: 'fighter', weapon: 'glaive', color: '#2a3f6b',
    look: 'stern disciplined general in dark blue armor, hooked glaive, eight hundred ghost soldiers silhouettes behind',
    skills: [
      S('逍遙破陣', 'dash',  { cd: 9,  mp: 50,  dist: 9, w: 2, dmg: 100, el: 'shadow', ic: 'breaking through formation lines' }),
      S('八百勇士', 'team',  { cd: 18, mp: 80,  r: 9, haste: 0.25, as: 0.25, dur: 4, el: 'gold', ic: 'eight hundred banners raised' }),
      S('威震八方', 'nova',  { cd: 9,  mp: 50,  r: 5, dmg: 80, slow: [0.5, 2], el: 'shadow', ic: 'fearsome glare shockwave' }),
      S('逍遙津奇襲', 'strike',{ cd: 50, mp: 110, range: 12, dashTo: true, dmg: 220, miss: 0.15, el: 'shadow', ic: 'night raid across river ford' }),
    ] },
  { id: 'weiyan', name: '魏延', title: '反骨', kingdom: '蜀', role: 'fighter', weapon: 'blade', color: '#4a2a5a',
    look: 'fierce ambitious general with heavy broad saber, spiked dark armor, defiant glare, purple flame aura',
    skills: [
      S('斷刃劈', 'cone',    { cd: 6,  mp: 40,  len: 5.5, ang: 75, dmg: 110, el: 'shadow', ic: 'broad saber cleaving' }),
      S('反骨', 'buff',      { cd: 15, mp: 55,  dur: 5, ls: 0.3, ab: 22, el: 'blood', ic: 'glowing bone spike on skull' }),
      S('子午谷奇兵', 'blink',{ cd: 12, mp: 60,  dist: 8, el: 'shadow', ic: 'mountain valley secret path' }),
      S('狂刀亂舞', 'buff',  { cd: 50, mp: 110, dur: 4, haste: 0.25, aura: { r: 4.5, dps: 95 }, el: 'blood', ic: 'whirlwind of sabers' }),
    ] },
  // ── 刺客 ──
  { id: 'zhaoyun', name: '趙雲', title: '常山龍膽', kingdom: '蜀', role: 'assassin', weapon: 'spear', color: '#e8eef5',
    look: 'graceful heroic general in white and silver dragon-scale armor, silver dragon spear, white horse spirit, light blue aura',
    skills: [
      S('龍膽刺', 'strike',  { cd: 7,  mp: 45,  range: 7, dashTo: true, dmg: 120, el: 'water', ic: 'silver dragon spear lunge' }),
      S('七進七出', 'buff',  { cd: 14, mp: 55,  dur: 3, haste: 0.4, dr: 0.3, el: 'wind', ic: 'lone rider through enemy army' }),
      S('銀龍迴旋', 'nova',  { cd: 8,  mp: 45,  r: 4, dmg: 95, el: 'water', ic: 'silver dragon coiling spin' }),
      S('龍膽亮銀', 'strike',{ cd: 45, mp: 110, range: 10, dashTo: true, dmg: 220, miss: 0.2, el: 'water', ic: 'dragon spirit striking from sky' }),
    ] },
  { id: 'ganning', name: '甘寧', title: '錦帆賊', kingdom: '吳', role: 'assassin', weapon: 'sword', color: '#b8862a',
    look: 'roguish river pirate general with bells on belt, brocade sail cape, twin curved sabers, moonlit night aura',
    skills: [
      S('錦帆鈴響', 'bolt',  { cd: 7,  mp: 40,  range: 11, dmg: 90, slow: [0.4, 1.5], el: 'gold', ic: 'golden bell ringing soundwave' }),
      S('百騎劫營', 'buff',  { cd: 16, mp: 60,  dur: 3, inv: 3, haste: 0.3, el: 'shadow', ic: 'shadow riders in night' }),
      S('夜襲', 'blink',     { cd: 11, mp: 55,  dist: 9, dmg: 70, r: 2.5, el: 'shadow', ic: 'crescent moon over dagger' }),
      S('劫營斬', 'strike',  { cd: 45, mp: 110, range: 8, dashTo: true, dmg: 250, el: 'shadow', ic: 'raid on burning camp tents' }),
    ] },
  { id: 'xiahoudun', name: '夏侯惇', title: '剛烈獨眼', kingdom: '魏', role: 'assassin', weapon: 'blade', color: '#30384a',
    look: 'one-eyed ferocious general with eyepatch, dark steel armor, heavy blade, blood red aura of unyielding will',
    skills: [
      S('剛烈斬', 'cone',    { cd: 6,  mp: 40,  len: 5, ang: 80, dmg: 110, el: 'blood', ic: 'brutal saber slash red' }),
      S('拔矢啖睛', 'buff',  { cd: 15, mp: 55,  dur: 4, hot: 140, ab: 25, el: 'blood', ic: 'arrow pulled from eye' }),
      S('獨眼突進', 'dash',  { cd: 9,  mp: 50,  dist: 8, w: 2, dmg: 100, el: 'shadow', ic: 'one glowing eye charging' }),
      S('剛烈', 'nova',      { cd: 45, mp: 110, r: 5, dmg: 230, stun: 1.0, el: 'blood', ic: 'explosion of fury crimson' }),
    ] },
  { id: 'taishici', name: '太史慈', title: '信義篤烈', kingdom: '吳', role: 'assassin', weapon: 'twin', color: '#7a2a2a',
    look: 'loyal warrior with twin short halberds, red cloth armor, determined face, sunrise gold aura',
    skills: [
      S('短戟連擲', 'bolt',  { cd: 7,  mp: 40,  range: 11, dmg: 90, count: 2, spread: 14, el: 'gold', ic: 'two short halberds thrown' }),
      S('篤烈之信', 'buff',  { cd: 14, mp: 45,  dur: 4, as: 0.5, el: 'gold', ic: 'oath scroll glowing' }),
      S('神亭酣戰', 'strike',{ cd: 10, mp: 55,  range: 6, dashTo: true, dmg: 110, stun: 0.5, el: 'gold', ic: 'two warriors clashing' }),
      S('天柱擎天', 'leap',  { cd: 50, mp: 110, range: 9, r: 4, dmg: 240, stun: 1.0, el: 'gold', ic: 'pillar of light from sky' }),
    ] },
  { id: 'jiangwei', name: '姜維', title: '麒麟兒', kingdom: '蜀', role: 'assassin', weapon: 'spear', color: '#2a6b6b',
    look: 'young brilliant strategist-warrior with qilin crest helmet, teal armor, spear with star charts glowing',
    skills: [
      S('麒麟突', 'dash',    { cd: 8,  mp: 45,  dist: 9, w: 2, dmg: 100, el: 'jade', ic: 'qilin beast leaping' }),
      S('志繼丞相', 'buff',  { cd: 15, mp: 60,  dur: 2, shield: 140, inv: 1.5, el: 'jade', ic: 'feather fan handed down' }),
      S('星陣', 'blast',     { cd: 8,  mp: 50,  range: 9, r: 3, dmg: 110, delay: 0.5, el: 'thunder', ic: 'star constellation circle' }),
      S('一計三賢', 'chain', { cd: 45, mp: 110, range: 9, bounces: 4, dmg: 200, el: 'jade', ic: 'three linked jade orbs' }),
    ] },
  // ── 射手 ──
  { id: 'huangzhong', name: '黃忠', title: '老當益壯', kingdom: '蜀', role: 'marksman', weapon: 'bow', color: '#a8862a',
    look: 'old but mighty archer with white beard, golden armor, enormous longbow, glowing golden arrow',
    skills: [
      S('定軍神箭', 'bolt',  { cd: 6,  mp: 45,  range: 16, dmg: 130, pierce: true, spd: 36, el: 'gold', ic: 'golden arrow piercing' }),
      S('百步穿楊', 'buff',  { cd: 14, mp: 50,  dur: 4, as: 0.5, el: 'gold', ic: 'arrow through willow leaf' }),
      S('老將翻身', 'dash',  { cd: 10, mp: 40,  dist: 6, el: 'wind', ic: 'old archer rolling' }),
      S('定軍山', 'line',    { cd: 50, mp: 110, len: 32, w: 2.6, dmg: 320, delay: 0.6, el: 'gold', ic: 'mountain split by giant arrow' }),
    ] },
  { id: 'xiahouyuan', name: '夏侯淵', title: '虎步疾行', kingdom: '魏', role: 'marksman', weapon: 'bow', color: '#3a4a7a',
    look: 'swift lean archer general in light blue leather armor, recurve bow, wind trails at his feet',
    skills: [
      S('三日五百', 'buff',  { cd: 12, mp: 40,  dur: 3, haste: 0.5, el: 'wind', ic: 'running feet with wind' }),
      S('連珠箭', 'bolt',    { cd: 6,  mp: 45,  range: 12, dmg: 80, count: 3, spread: 22, el: 'wind', ic: 'three arrows fanned' }),
      S('疾射', 'blast',     { cd: 9,  mp: 50,  range: 11, r: 3, dmg: 100, slow: [0.4, 2], el: 'wind', ic: 'arrow impact burst' }),
      S('箭雨', 'zone',      { cd: 45, mp: 110, range: 12, r: 6, dur: 3, dps: 95, slow: [0.35, 0.6], el: 'wind', ic: 'rain of arrows from sky' }),
    ] },
  { id: 'sunshangxiang', name: '孫尚香', title: '弓腰姬', kingdom: '吳', role: 'marksman', weapon: 'bow', color: '#d24a5a',
    look: 'spirited princess warrior with red ribbons, crimson and gold armor, ornate crossbow-bow, cherry petals swirling',
    skills: [
      S('梟姬箭', 'bolt',    { cd: 6,  mp: 40,  range: 12, dmg: 110, slow: [0.4, 1.5], el: 'fire', ic: 'crimson arrow with ribbon' }),
      S('結姻之誓', 'buff',  { cd: 14, mp: 50,  dur: 4, as: 0.4, haste: 0.2, el: 'fire', ic: 'two rings intertwined' }),
      S('翻身躍', 'dash',    { cd: 9,  mp: 35,  dist: 7, el: 'wind', ic: 'acrobatic flip' }),
      S('千斤弩', 'bolt',    { cd: 45, mp: 110, range: 22, dmg: 300, w: 2.2, stun: 1.0, knock: 3, spd: 30, el: 'fire', ic: 'massive ballista bolt' }),
    ] },
  { id: 'zhurong', name: '祝融', title: '火神後裔', kingdom: '群', role: 'marksman', weapon: 'throw', color: '#c2461e',
    look: 'fiery southern warrior queen with flame tattoos, feathered bronze armor, flying knives wreathed in fire',
    skills: [
      S('飛刀', 'bolt',      { cd: 5,  mp: 35,  range: 11, dmg: 75, count: 3, spread: 18, el: 'fire', ic: 'three flaming throwing knives' }),
      S('火神之血', 'buff',  { cd: 14, mp: 50,  dur: 5, ab: 25, as: 0.2, el: 'fire', ic: 'fire spirit heart' }),
      S('烈焰圈', 'blast',   { cd: 9,  mp: 55,  range: 10, r: 3.5, dmg: 100, burn: 60, el: 'fire', ic: 'ring of fire on ground' }),
      S('火神降世', 'zone',  { cd: 50, mp: 120, range: 11, r: 7, dur: 4, dps: 110, el: 'fire', ic: 'fire deity rising from volcano' }),
    ] },
  { id: 'madai', name: '馬岱', title: '伏兵', kingdom: '蜀', role: 'marksman', weapon: 'bow', color: '#6b7a3a',
    look: 'quiet hidden ambusher in olive camouflage armor, compact bow, hooded, shadows clinging around',
    skills: [
      S('伏擊箭', 'bolt',    { cd: 8,  mp: 45,  range: 12, dmg: 90, root: 1.2, el: 'jade', ic: 'arrow with binding vines' }),
      S('潛伏', 'buff',      { cd: 16, mp: 50,  dur: 2.5, inv: 2.5, haste: 0.2, el: 'shadow', ic: 'hidden archer in tall grass' }),
      S('回馬', 'dash',      { cd: 10, mp: 35,  dist: 6, el: 'wind', ic: 'horse turning back' }),
      S('吾敢殺汝', 'strike',{ cd: 45, mp: 110, range: 12, dmg: 250, miss: 0.25, el: 'blood', ic: 'sudden blade from behind' }),
    ] },
  // ── 法師 ──
  { id: 'zhouyu', name: '周瑜', title: '美周郎', kingdom: '吳', role: 'mage', weapon: 'sword', color: '#c23a2a',
    look: 'elegant handsome commander with guqin zither on back, red silk robes over light armor, fire swirling around elegant sword',
    skills: [
      S('火攻', 'bolt',      { cd: 5,  mp: 50,  range: 12, dmg: 140, burn: 50, el: 'fire', ic: 'fireball comet' }),
      S('琴音', 'nova',      { cd: 9,  mp: 60,  r: 5, dmg: 70, slow: [0.4, 2], el: 'water', ic: 'guqin zither soundwaves' }),
      S('烈焰', 'blast',     { cd: 8,  mp: 70,  range: 11, r: 3.5, dmg: 130, delay: 0.6, el: 'fire', ic: 'fire pillar eruption' }),
      S('赤壁烈焰', 'zone',  { cd: 50, mp: 140, range: 12, r: 9, dur: 4, dps: 120, el: 'fire', ic: 'red cliffs river ablaze' }),
    ] },
  { id: 'simayi', name: '司馬懿', title: '冢虎', kingdom: '魏', role: 'mage', weapon: 'staff', color: '#2a1f4a',
    look: 'cunning patient strategist with wolf-like gaze, dark violet robes, staff topped with wolf skull, shadow wolves around',
    skills: [
      S('狼顧', 'bolt',      { cd: 7,  mp: 55,  range: 12, dmg: 120, root: 1.0, el: 'shadow', ic: 'wolf head looking back' }),
      S('鷹視', 'blast',     { cd: 9,  mp: 65,  range: 11, r: 3, dmg: 120, stun: 0.8, delay: 0.7, el: 'shadow', ic: 'hawk eye glowing purple' }),
      S('隱忍', 'buff',      { cd: 16, mp: 60,  dur: 4, shield: 180, dr: 0.2, el: 'shadow', ic: 'closed eyes calm patience' }),
      S('天命歸晉', 'chain', { cd: 50, mp: 140, range: 11, bounces: 5, dmg: 240, stun: 0.5, el: 'shadow', ic: 'dark mandate seal' }),
    ] },
  { id: 'luxun', name: '陸遜', title: '火燒連營', kingdom: '吳', role: 'mage', weapon: 'sword', color: '#d26a2a',
    look: 'young scholar general in orange robes, holding scroll and slim sword, chain of fire camps burning behind',
    skills: [
      S('連營火', 'line',    { cd: 6,  mp: 50,  len: 12, w: 2.4, dmg: 120, el: 'fire', ic: 'line of fire spreading' }),
      S('書生步', 'blink',   { cd: 12, mp: 50,  dist: 8, el: 'wind', ic: 'scholar scroll teleport' }),
      S('炎陣', 'zone',      { cd: 10, mp: 70,  range: 10, r: 4, dur: 3, dps: 60, slow: [0.3, 0.6], el: 'fire', ic: 'fire formation circle' }),
      S('火燒連營', 'bolt',  { cd: 50, mp: 140, range: 16, dmg: 160, count: 7, spread: 50, pierce: true, el: 'fire', ic: 'seven fire waves' }),
    ] },
  { id: 'zhangjiao', name: '張角', title: '天公將軍', kingdom: '群', role: 'mage', weapon: 'staff', color: '#d6b82a',
    look: 'mystic Taoist rebel sage with yellow turban and robes, talismans flying, lightning-crowned peach-wood staff',
    skills: [
      S('黃天雷', 'blast',   { cd: 6,  mp: 55,  range: 11, r: 3, dmg: 130, delay: 0.5, el: 'thunder', ic: 'yellow lightning strike' }),
      S('太平符', 'team',    { cd: 16, mp: 80,  r: 7, heal: 130, el: 'gold', ic: 'yellow talisman paper glowing' }),
      S('雷鍊', 'chain',     { cd: 9,  mp: 60,  range: 10, bounces: 3, dmg: 100, el: 'thunder', ic: 'chain lightning' }),
      S('蒼天已死', 'zone',  { cd: 55, mp: 140, range: 12, r: 8, dur: 3.5, dps: 115, slow: [0.6, 0.6], el: 'thunder', ic: 'storm sky collapsing' }),
    ] },
  { id: 'zuoci', name: '左慈', title: '烏角仙人', kingdom: '群', role: 'mage', weapon: 'staff', color: '#6ab0b0',
    look: 'ethereal immortal hermit with crane feathers, flowing white-teal robes, floating wine cup, mist and illusions',
    skills: [
      S('擲杯', 'bolt',      { cd: 6,  mp: 45,  range: 12, dmg: 110, slow: [0.45, 1.5], el: 'water', ic: 'flying wine cup' }),
      S('遁甲', 'blink',     { cd: 11, mp: 50,  dist: 10, el: 'jade', ic: 'turtle shell talisman portal' }),
      S('幻術', 'nova',      { cd: 10, mp: 65,  r: 5, dmg: 90, root: 1.0, el: 'jade', ic: 'illusion mirror clones' }),
      S('天書', 'blast',     { cd: 50, mp: 140, range: 13, r: 6, dmg: 300, delay: 1.2, el: 'jade', ic: 'heavenly book opening with light' }),
    ] },
  // ── 輔助 ──
  { id: 'zhugeliang', name: '諸葛亮', title: '臥龍', kingdom: '蜀', role: 'support', weapon: 'fan', color: '#e0e6d8',
    look: 'serene genius strategist in white crane-feather robes and scholar hat, feather fan, glowing eight trigram formation',
    skills: [
      S('羽扇清風', 'bolt',  { cd: 6,  mp: 45,  range: 12, dmg: 110, pierce: true, el: 'wind', ic: 'feather fan wind blade' }),
      S('借東風', 'team',    { cd: 18, mp: 80,  r: 10, haste: 0.35, dur: 4, el: 'wind', ic: 'east wind swirling banners' }),
      S('八卦陣', 'zone',    { cd: 12, mp: 70,  range: 10, r: 5, dur: 3, dps: 35, slow: [0.6, 0.6], el: 'jade', ic: 'bagua trigram circle' }),
      S('八陣圖', 'blast',   { cd: 50, mp: 140, range: 12, r: 7, dmg: 160, stun: 2.0, delay: 0.8, el: 'jade', ic: 'stone maze formation from above' }),
    ] },
  { id: 'guojia', name: '郭嘉', title: '鬼才', kingdom: '魏', role: 'support', weapon: 'fan', color: '#5a4a8a',
    look: 'pale brilliant advisor with sly smile, violet scholar robes, wine gourd, ghostly blue foresight flames',
    skills: [
      S('鬼謀', 'bolt',      { cd: 8,  mp: 55,  range: 12, dmg: 100, stun: 0.8, el: 'shadow', ic: 'ghost fire wisp' }),
      S('遺計', 'team',      { cd: 16, mp: 80,  r: 8, shield: 150, dur: 4, el: 'shadow', ic: 'sealed letter glowing' }),
      S('天妒', 'blast',     { cd: 9,  mp: 55,  range: 11, r: 3, dmg: 100, slow: [0.5, 2], el: 'shadow', ic: 'heaven jealous lightning cloud' }),
      S('十勝十敗', 'team',  { cd: 55, mp: 140, r: 14, heal: 240, shield: 150, dur: 4, el: 'gold', ic: 'ten winning tokens' }),
    ] },
  { id: 'pangtong', name: '龐統', title: '鳳雛', kingdom: '蜀', role: 'support', weapon: 'fan', color: '#8a5a2a',
    look: 'unkempt but wise strategist with phoenix feather cloak, brown robes, chained warships motif, phoenix fire',
    skills: [
      S('連環', 'chain',     { cd: 8,  mp: 55,  range: 10, bounces: 3, dmg: 90, slow: [0.4, 1.5], el: 'fire', ic: 'linked iron chains' }),
      S('落鳳', 'blast',     { cd: 10, mp: 65,  range: 11, r: 3.5, dmg: 150, stun: 1.0, delay: 1.0, el: 'fire', ic: 'phoenix diving down' }),
      S('鳳翼', 'blink',     { cd: 11, mp: 50,  dist: 8, el: 'fire', ic: 'phoenix wings spread' }),
      S('連環計', 'zone',    { cd: 50, mp: 130, range: 11, r: 7, dur: 3.5, dps: 60, root: 1.5, el: 'fire', ic: 'chained ships on fire' }),
    ] },
  { id: 'huatuo', name: '華佗', title: '神醫', kingdom: '群', role: 'support', weapon: 'staff', color: '#4a8a5a',
    look: 'kind elderly divine physician with herb basket, green robes, glowing silver needles, five animal spirits around',
    skills: [
      S('銀針', 'bolt',      { cd: 5,  mp: 35,  range: 12, dmg: 80, slow: [0.4, 1.5], el: 'jade', ic: 'silver acupuncture needles' }),
      S('青囊', 'team',      { cd: 12, mp: 70,  r: 7, heal: 170, el: 'jade', ic: 'green medicine pouch' }),
      S('麻沸散', 'blast',   { cd: 11, mp: 60,  range: 10, r: 3, dmg: 60, stun: 1.2, delay: 0.4, el: 'jade', ic: 'anesthetic herbal mist' }),
      S('五禽戲', 'team',    { cd: 50, mp: 130, r: 14, heal: 330, haste: 0.3, dur: 4, el: 'jade', ic: 'tiger deer bear ape crane spirits' }),
    ] },
  { id: 'diaochan', name: '貂蟬', title: '閉月', kingdom: '群', role: 'support', weapon: 'fan', color: '#e06aa0',
    look: 'enchanting dancer with flowing pink silk ribbons, moon hairpin, ornate fan, crescent moon and petals',
    skills: [
      S('閉月舞', 'nova',    { cd: 8,  mp: 50,  r: 4.5, dmg: 90, slow: [0.5, 2], el: 'water', ic: 'moon hidden behind cloud' }),
      S('離間', 'bolt',      { cd: 9,  mp: 55,  range: 11, dmg: 70, stun: 1.2, el: 'shadow', ic: 'heart split in two' }),
      S('輕舞', 'dash',      { cd: 9,  mp: 35,  dist: 7, el: 'wind', ic: 'silk ribbon swirl' }),
      S('連環舞', 'buff',    { cd: 50, mp: 120, dur: 4, haste: 0.2, aura: { r: 6, dps: 70, slow: 0.4 }, el: 'water', ic: 'dancing ribbons circle' }),
    ] },
];

// 裝備：tier 1 基礎、2 進階、3 神兵。from = 合成材料，cost 是總價（含材料），合成時只需補差價
export const ITEMS = [
  { id: 'boots',  tier: 1, name: '踏雲靴', cost: 350,  icon: '👢', stats: { spd: 1.0 }, desc: '移動速度 +1' },
  { id: 'blade',  tier: 1, name: '環首刀', cost: 420,  icon: '🗡️', stats: { atk: 18 }, desc: '攻擊力 +18' },
  { id: 'bow',    tier: 1, name: '鐵脊弓', cost: 480,  icon: '🏹', stats: { as: 0.25 }, desc: '攻擊速度 +25%' },
  { id: 'armor',  tier: 1, name: '魚鱗甲', cost: 500,  icon: '🛡️', stats: { armor: 8, hp: 120 }, desc: '護甲 +8、生命 +120' },
  { id: 'jade',   tier: 1, name: '和氏玉璧', cost: 520, icon: '💠', stats: { hp: 280 }, desc: '生命 +280' },
  { id: 'book',   tier: 1, name: '太公兵書', cost: 560, icon: '📜', stats: { sp: 0.15, mp: 150 }, desc: '技能傷害 +15%、魔力 +150' },
  { id: 'pill',   tier: 1, name: '九轉金丹', cost: 400, icon: '🔮', stats: { regen: 4, mpRegen: 3 }, desc: '每秒回血 +4、回魔 +3' },
  { id: 'bag',    tier: 1, name: '錦囊',   cost: 650,  icon: '🎴', stats: { cdr: 0.15 }, desc: '冷卻縮減 15%' },
  { id: 'halb',   tier: 2, name: '飲血戟', cost: 950,  icon: '🔱', from: ['blade', 'pill'], stats: { atk: 26, ls: 0.16, regen: 3 }, desc: '攻擊力 +26、吸血 16%、回血 +3' },
  { id: 'qinggang', tier: 2, name: '青釭劍', cost: 1100, icon: '⚔️', from: ['blade', 'blade'], stats: { atk: 46 }, desc: '攻擊力 +46' },
  { id: 'seal',   tier: 2, name: '傳國玉璽', cost: 1450, icon: '🏯', from: ['book', 'bag'], stats: { sp: 0.3, cdr: 0.15, mp: 200 }, desc: '技能傷害 +30%、冷卻縮減 15%、魔力 +200' },
  { id: 'tiger',  tier: 2, name: '虎符',   cost: 1150, icon: '🐯', from: ['armor', 'jade'], stats: { hp: 420, armor: 12 }, desc: '生命 +420、護甲 +12' },
  { id: 'windboots', tier: 2, name: '追風靴', cost: 1100, icon: '🥾', from: ['boots', 'bow'], stats: { spd: 1.6, as: 0.3 }, desc: '移動速度 +1.6、攻擊速度 +30%' },
  { id: 'crossbow', tier: 2, name: '諸葛連弩', cost: 1780, icon: '🎯', from: ['bow', 'bow', 'blade'], stats: { as: 0.65, atk: 20 }, desc: '攻擊速度 +65%、攻擊力 +20' },
  { id: 'pojun',  tier: 3, name: '破軍戟', cost: 2600, icon: '🪓', from: ['qinggang', 'halb'], stats: { atk: 85, ls: 0.2 }, desc: '攻擊力 +85、吸血 20%' },
  { id: 'zhenguo', tier: 3, name: '鎮國甲', cost: 2150, icon: '🏛️', from: ['tiger', 'pill'], stats: { hp: 600, armor: 18, regen: 9 }, desc: '生命 +600、護甲 +18、回血 +9' },
  { id: 'fan',    tier: 3, name: '臥龍羽扇', cost: 2600, icon: '🪶', from: ['seal', 'jade'], stats: { sp: 0.5, cdr: 0.2, hp: 320, mp: 260 }, desc: '技能傷害 +50%、冷卻縮減 20%、生命 +320、魔力 +260' },
];
export const INVENTORY_SIZE = 6;

export const UNITS = {
  melee:  { name: '刀兵', hp: 430, atk: 19, as: 1.1, range: 1.9, spd: 5.6, armor: 2, r: 0.7 },
  archer: { name: '弓兵', hp: 300, atk: 25, as: 1.4, range: 7.0, spd: 5.6, armor: 0, r: 0.6 },
  tower:  { name: '箭樓', hp: 2100, atk: 135, as: 1.0, range: 10.5, armor: 12, r: 2.0, heroRamp: 0.25 },
  tower2: { name: '箭樓', hp: 2600, atk: 155, as: 1.0, range: 10.5, armor: 14, r: 2.0, heroRamp: 0.25 },
  core:   { name: '帥鼎', hp: 4500, atk: 170, as: 0.9, range: 11, armor: 15, r: 3.6, heroRamp: 0.2 },
};

export const DIFFICULTY = {
  easy:   { name: '簡單', think: 0.55, skill: 0.35, dmg: 0.8,  retreat: 0.25, aggro: 0.7 },
  normal: { name: '普通', think: 0.32, skill: 0.6,  dmg: 1.0,  retreat: 0.3,  aggro: 1.0 },
  hard:   { name: '困難', think: 0.18, skill: 0.85, dmg: 1.12, retreat: 0.33, aggro: 1.25 },
};

// ── 地圖（x 向右，z 向下；天命軍在左下，逆命軍在右上）──
export const MAP = {
  size: 220,
  bases: [{ x: -86, z: 86 }, { x: 86, z: -86 }],
  fountains: [{ x: -96, z: 96 }, { x: 96, z: -96 }],
  // 三條路的路徑點：天命軍從頭走到尾，逆命軍反著走
  lanes: {
    top: [[-80, 72], [-83, 20], [-82, -40], [-78, -78], [-40, -82], [20, -83], [72, -80]],
    mid: [[-72, 72], [-36, 36], [0, 0], [36, -36], [72, -72]],
    bot: [[-72, 80], [-20, 83], [40, 82], [78, 78], [82, 40], [83, -20], [80, -72]],
  },
  // 天命軍的箭樓；逆命軍取 (-x, -z) 並把 top/bot 對調
  towers: [
    { lane: 'top', tier: 1, x: -82, z: -18 }, { lane: 'top', tier: 2, x: -82, z: 36 },
    { lane: 'mid', tier: 1, x: -20, z: 20 },  { lane: 'mid', tier: 2, x: -44, z: 44 },
    { lane: 'bot', tier: 1, x: 18, z: 82 },   { lane: 'bot', tier: 2, x: -36, z: 82 },
  ],
  cores: [{ x: -76, z: 76 }, { x: 76, z: -76 }],
  // 野怪營地（天命軍這一側；逆命軍那側取 (-x, -z)）。epic 在河道正中、雙方等距，只有一處
  camps: [
    { kind: 'bandit', x: -58, z: 2 },  { kind: 'wolf', x: -2, z: 58 },
    { kind: 'wolf', x: -44, z: 22 },   { kind: 'bandit', x: -22, z: 44 },
    { kind: 'tiger', x: -54, z: -28 }, { kind: 'crane', x: 28, z: 54 },
  ],
  epic: { kind: 'kui', x: -40, z: -40 },
};

// ── 野怪 ─────────────────────────────────────────
// 中立單位：不會主動攻擊，被武將打了才還手；被拉離營地太遠（leash）就回營、迅速回滿血
export const NEUTRALS = {
  bandit:  { name: '山賊', hp: 300, atk: 11, as: 1.2, range: 1.9, spd: 6, armor: 2, r: 0.7, gold: 30, xp: 34 },
  chief:   { name: '山賊頭目', hp: 540, atk: 19, as: 1.3, range: 2.1, spd: 6, armor: 4, r: 0.85, gold: 52, xp: 60 },
  wolf:    { name: '灰狼', hp: 270, atk: 12, as: 1.0, range: 1.8, spd: 7.5, armor: 1, r: 0.75, gold: 28, xp: 32 },
  alpha:   { name: '狼王', hp: 600, atk: 20, as: 1.1, range: 2.0, spd: 7.5, armor: 3, r: 1.0, gold: 55, xp: 64 },
  tiger:   { name: '赤焰虎', hp: 1500, atk: 32, as: 1.2, range: 2.4, spd: 7, armor: 6, r: 1.5, gold: 125, xp: 160, buff: 'tiger' },
  crane:   { name: '青鸞', hp: 1250, atk: 27, as: 1.25, range: 6.5, spd: 7, armor: 3, r: 1.3, gold: 125, xp: 160, buff: 'crane', el: 'wind' },
  kui:     { name: '夔牛', hp: 5200, atk: 95, as: 1.5, range: 3.2, spd: 6.5, armor: 14, r: 3.0, gold: 0, xp: 0,
             stomp: { cd: 6, r: 6.5, dmg: 150, stun: 0.9 } },
};
// 每種營地的成員與重生時間（秒）
export const CAMPS = {
  bandit: { name: '山賊營', units: ['chief', 'bandit', 'bandit'], respawn: 60, first: 25 },
  wolf:   { name: '狼穴', units: ['alpha', 'wolf', 'wolf'], respawn: 60, first: 25 },
  tiger:  { name: '赤焰虎巢', units: ['tiger'], respawn: 90, first: 45 },
  crane:  { name: '青鸞台', units: ['crane'], respawn: 90, first: 45 },
  kui:    { name: '雷澤', units: ['kui'], respawn: 240, first: 180 },
};
export const JUNGLE = {
  scalePerMin: 0.06,   // 野怪每分鐘成長比例（重生時套用）
  leash: 15,           // 被拉離營地超過這個距離就回營
  giveUp: 4,           // 目標持續打不到超過這麼多秒也回營
  // 擊殺增益（死亡即消失）
  buffs: {
    tiger: { name: '虎威', icon: '🐯', color: '#ff6a2a', dur: 90, desc: '攻擊力 +20、吸血 8%、普攻緩速 25%', ab: 20, ls: 0.08, hitSlow: 0.25 },
    crane: { name: '鸞息', icon: '🪶', color: '#46c8ff', dur: 90, desc: '冷卻縮減 +15%、法力回復 +6/秒', cdr: 0.15, mpr: 6 },
    kui:   { name: '天命所歸', icon: '⚡', color: '#c48bff', dur: 120, desc: '全隊攻擊 +25、技能傷害 +15%、生命回復 +10/秒', ab: 25, sp: 0.15, rg: 10, team: true },
  },
  kuiGold: 200, kuiXp: 320,  // 擊殺夔牛：全隊每人獲得
};

// 營地清單（含鏡像），scenery、game、ui 共用
export function campList() {
  const out = [];
  MAP.camps.forEach((c, i) => {
    out.push({ id: `c0_${i}`, kind: c.kind, side: 0, x: c.x, z: c.z });
    out.push({ id: `c1_${i}`, kind: c.kind, side: 1, x: -c.x, z: -c.z });
  });
  out.push({ id: 'epic', kind: MAP.epic.kind, side: -1, x: MAP.epic.x, z: MAP.epic.z, epic: true });
  return out;
}

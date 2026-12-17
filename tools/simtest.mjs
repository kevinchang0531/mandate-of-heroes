// 無畫面模擬測試：10 個電腦武將對打，檢查不會出錯、比賽會結束
import { Game } from '../src/game.js';
const diff = process.argv[2] || 'normal', runs = +(process.argv[3] || 3);
for (let r = 0; r < runs; r++) {
  const heroes = ['guanyu','zhaoyun','zhugeliang','lvbu','zhouyu','huangzhong'];
  const g = new Game({ playerHero: heroes[r % heroes.length], difficulty: diff });
  g.player.isPlayer = false; // 讓玩家也由 AI 控制
  let casts = {}, t0 = Date.now();
  while (g.winner === null && g.time < 40 * 60) {
    g.step(1 / 30);
    for (const e of g.events) if (e.type === 'cast') casts[e.kind] = (casts[e.kind] || 0) + 1;
    g.events = [];
  }
  const towers = [0, 1].map((t) => g.units.filter((u) => u.type === 'tower' && u.team === t && !u.alive).length);
  const hs = g.units.filter((u) => u.type === 'hero');
  console.log(`run${r} winner=${g.winner} time=${(g.time/60).toFixed(1)}min score=${g.score} towersLost=${towers} units=${g.units.length} lv=${hs.map(h=>h.level).join(',')} items=${hs.map(h=>h.items.length).join(',')} wall=${Date.now()-t0}ms`);
  console.log('  casts', JSON.stringify(casts));
}

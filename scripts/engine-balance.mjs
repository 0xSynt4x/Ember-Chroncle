// 真实引擎长跑抽样：新建角色自动推进，统计等级/遭遇/装备/传奇档位/通货。
// 用法：node scripts/engine-balance.mjs [--minutes=120] [--classes=ranger,warrior,witch]
import {createGame, advanceGame} from '../src/core/engine.mjs';
import {uniqueTier} from '../src/items/unique-tiers.mjs';

const arg = (name, fallback) => {
  const hit = process.argv.find(a => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
};
const minutes = Math.max(1, Number(arg('minutes', '120')) || 120);
const classes = arg('classes', 'ranger,warrior,witch').split(',').filter(Boolean);

for (const cls of classes) {
  const s = createGame(cls, 1234);
  s.running = true;
  s.autoAdvance = true; // 剧情推进口径；关掉会停在 1 区刷低级怪，数字失真
  s.autoSellTier = -1;
  s.autoSalvage = 'rare';
  const seen = new Set();
  const tiers = {};
  const t0 = Date.now();
  for (let min = 0; min < minutes; min++) {
    advanceGame(s, 60);
    for (const i of s.inventory) {
      if (i.rarity === 'unique' && !seen.has(i.id)) {
        seen.add(i.id);
        const tier = uniqueTier({id: i.uniqueId, english: (i.uniqueId || '').split('/').pop()});
        tiers[tier] = (tiers[tier] || 0) + 1;
      }
    }
    s.inventory = s.inventory.filter(i => i.rarity === 'unique');
  }
  const perHour = n => +(n / minutes * 60).toFixed(2);
  console.log(JSON.stringify({
    class: cls, minutes, level: s.level, zoneId: s.zoneId,
    encounters: s.kills, encountersPerMin: +(s.kills / minutes).toFixed(1),
    bossKills: s.bossKills, deaths: s.deaths,
    equipmentDrops: s.lootStats.drops, equipmentPerHour: perHour(s.lootStats.drops),
    uniques: seen.size, uniquesPerHour: perHour(seen.size),
    uniqueIntervalMin: seen.size ? +(minutes / seen.size).toFixed(1) : null,
    tiers,
    t5IntervalMin: tiers[5] ? +(minutes / tiers[5]).toFixed(1) : null,
    chaos: s.currency.chaos, chaosShard: s.currency['chaos-shard'] || 0,
    ancient: s.currency.ancient || 0,
    simMs: Date.now() - t0,
  }));
}

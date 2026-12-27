// 掉落模拟（plan 阶段 0/4）：按场景 Monte Carlo 输出装备/传奇各档/通货流速。
// 用法：node scripts/loot-sim.mjs [--minutes=6000] [--seed=1]
// 模型与引擎一致：每成员装备判定次数=数量倍率换算，稀有份额乘稀有倍率封顶，
// 传奇先按社区份额抽档；通货每成员基础率×成员系数×数量判定。
import {LOOT_TUNING, quantityMultiplier, rarityMultiplier, rollCount, rarityShares,
  campaignHiddenIIR}
  from '../src/core/loot-tuning.mjs';
import {CURRENCIES} from '../src/core/data.mjs';

const arg = (name, fallback) => {
  const hit = process.argv.find(a => a.startsWith(`--${name}=`));
  return hit ? Number(hit.split('=')[1]) : fallback;
};
const minutes = arg('minutes', 6000);
let seed = arg('seed', 1234567) >>> 0;
const roll = () => { // xorshift32，确定性
  seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
  return (seed >>> 0) / 4294967296;
};

// 场景：每分钟遭遇数、群规模分布、怪物档位占比、地图加成、玩家 IIQ/IIR、
// 角色等级（剧情隐藏 IIR 按等级叠加进玩家 IIR 原始值，69 级起为 0）
const SCENARIOS = [
  {name: '现状基线（旧口径）', legacy: true, encountersPerMinute: 20},
  {name: '剧情推进·1级', level: 1, encountersPerMinute: 9, pack: [6, 10], mapQuantity: 0, playerIIQ: 0, playerIIR: 0, bossEvery: LOOT_TUNING.bossEvery.campaign},
  {name: '剧情推进·34级', level: 34, encountersPerMinute: 9, pack: [6, 10], mapQuantity: 0, playerIIQ: 0, playerIIR: 0, bossEvery: LOOT_TUNING.bossEvery.campaign},
  {name: '剧情推进·68级', level: 68, encountersPerMinute: 9, pack: [6, 10], mapQuantity: 0, playerIIQ: 0, playerIIR: 0, bossEvery: LOOT_TUNING.bossEvery.campaign},
  {name: '异界刷图', level: 69, encountersPerMinute: 10, pack: [8, 12], mapQuantity: .8, playerIIQ: 0, playerIIR: 0, bossEvery: LOOT_TUNING.bossEvery.map},
  {name: '异界刷图+MF100/100', level: 69, encountersPerMinute: 10, pack: [8, 12], mapQuantity: .8, playerIIQ: 1, playerIIR: 1, bossEvery: LOOT_TUNING.bossEvery.map},
  {name: '范围构筑刷图（清群快30%）', level: 69, encountersPerMinute: 13, pack: [8, 12], mapQuantity: .8, playerIIQ: 0, playerIIR: 0, bossEvery: LOOT_TUNING.bossEvery.map},
];
const SIM_CURRENCIES = CURRENCIES.filter(c => c.rate > .0005 || ['chaos','exalt','divine','ancient'].includes(c.id));

function pickTier() {
  let r = roll();
  for (const tier of [5, 4, 3, 2, 1, 0]) {
    r -= LOOT_TUNING.tierShares[tier];
    if (r < 0) return tier;
  }
  return 5;
}

function simulateLegacy() {
  // 旧口径：每杀装备续判 25%（首领 60%），装备率 1.36%/首领 4%，传奇份额 0.05%×(1+档位稀有)
  let kills = 0, equip = 0, uniques = 0;
  const totalKills = minutes * 20;
  for (let i = 0; i < totalKills; i++) {
    kills++;
    const boss = i % 10 === 9;
    const r = roll();
    const kind = boss ? 'unique' : r < .05 ? 'rare' : r < .25 ? 'magic' : 'normal';
    const tier = {normal: [0, 0], magic: [.6, .6], rare: [2.2, 1.8], unique: [0, 0]}[kind];
    for (let n = 0; ; n++) {
      if (n > 0 && roll() >= (boss ? .6 : .25)) break;
      const p = boss ? .04 : Math.min(.032, .0136 * (1 + tier[0]));
      if (roll() >= p) continue;
      equip++;
      if (roll() < .0005 * (1 + tier[1])) uniques++;
    }
  }
  return {kills, equip, uniques, tiers: {}};
}

function simulate(sc) {
  const out = {members: 0, equip: 0, uniques: 0, tiers: {5: 0, 4: 0, 3: 0, 2: 0, 1: 0, 0: 0},
    currency: {}, bossUniques: 0, bosses: 0};
  const encounters = Math.round(minutes * sc.encountersPerMinute);
  const memberLoot = (kind, isBoss) => {
    out.members++;
    const inherent = LOOT_TUNING.inherent[kind];
    const qm = quantityMultiplier({playerIIQ: sc.playerIIQ, monsterQuantity: inherent.quantity,
      mapQuantity: sc.mapQuantity});
    const rm = rarityMultiplier({playerIIR: sc.playerIIR + campaignHiddenIIR(sc.level ?? 69),
      monsterRarity: inherent.rarity,
      mapRarity: sc.mapQuantity * LOOT_TUNING.mapRarityFactor});
    const shares = rarityShares(rm, isBoss);
    const rate = isBoss ? LOOT_TUNING.bossEquipmentRate : LOOT_TUNING.memberEquipmentRate;
    const rolls = rollCount(qm, roll);
    for (let i = 0; i < rolls; i++) {
      if (roll() >= rate) continue;
      out.equip++;
      if (roll() < shares.unique) {
        out.uniques++;
        out.tiers[pickTier()]++;
        if (isBoss) out.bossUniques++;
      }
    }
    // 通货：每成员判定，基础率×成员系数
    const cRolls = rollCount(qm, roll);
    for (let i = 0; i < cRolls; i++)
      for (const c of SIM_CURRENCIES)
        if (roll() < c.rate * LOOT_TUNING.currencyMemberFactor)
          out.currency[c.id] = (out.currency[c.id] || 0) + 1;
  };
  for (let e = 0; e < encounters; e++) {
    if (e % sc.bossEvery === sc.bossEvery - 1) { out.bosses++; memberLoot('unique', true); continue; }
    // 金怪/魔法基础几率与地图数量放大同引擎 rollMonsterRarity
    const rareChance = LOOT_TUNING.monsterRarityChance.rare * (1 + sc.mapQuantity);
    const magicChance = LOOT_TUNING.monsterRarityChance.magic * (1 + sc.mapQuantity * .5);
    const r = roll();
    const kind = r < rareChance ? 'rare' : r < rareChance + magicChance ? 'magic' : 'normal';
    const [lo, hi] = sc.pack;
    const size = lo + Math.floor(roll() * (hi - lo + 1));
    if (kind === 'rare') {
      memberLoot('rare', false);
      for (let i = 0; i < size; i++) memberLoot('normal', false);
    } else {
      for (let i = 0; i < size; i++) memberLoot(kind, false);
    }
  }
  return out;
}

const fmtInterval = (count) => count === 0 ? '未出' :
  minutes / count < 180 ? `${(minutes / count).toFixed(0)}分钟` : `${(minutes / count / 60).toFixed(1)}小时`;

for (const sc of SCENARIOS) {
  console.log(`\n== ${sc.name}（模拟 ${minutes} 分钟）==`);
  if (sc.legacy) {
    const r = simulateLegacy();
    console.log(`击杀 ${r.kills}，装备 ${r.equip}（${(r.equip / minutes).toFixed(2)}/分钟），` +
      `传奇 ${r.uniques}（间隔 ${fmtInterval(r.uniques)}，约 ${r.uniques ? Math.round(r.kills / r.uniques) : '-'} 杀一件）`);
    continue;
  }
  const r = simulate(sc);
  console.log(`成员 ${r.members}（${(r.members / minutes).toFixed(0)}/分钟），装备 ${r.equip}` +
    `（${(r.equip / minutes).toFixed(2)}/分钟），传奇 ${r.uniques}（间隔 ${fmtInterval(r.uniques)}）`);
  console.log('各档间隔：' + [5, 4, 3, 2, 1, 0].map(t => `T${t} ${fmtInterval(r.tiers[t])}`).join('，'));
  console.log(`首领传奇 ${r.bossUniques}/${r.bosses}（${(100 * r.bossUniques / Math.max(1, r.bosses)).toFixed(2)}%/首领）`);
  const top = Object.entries(r.currency).sort((a, b) => b[1] - a[1]).slice(0, 6);
  console.log('通货/小时（前6）：' + top.map(([id, n]) =>
    `${CURRENCIES.find(c => c.id === id)?.name || id} ${(n / minutes * 60).toFixed(1)}`).join('，'));
  for (const id of ['chaos', 'exalt', 'divine', 'ancient']) {
    const n = r.currency[id] || 0;
    console.log(`  ${CURRENCIES.find(c => c.id === id)?.name}: 间隔 ${fmtInterval(n)}`);
  }
  if (sc.mapQuantity) {
    // 每图通货收入：地图 40 场、10 场/分钟 = 4 分钟/图（洗图可持续核算）
    const maps = minutes * sc.encountersPerMinute / sc.bossEvery;
    const per = id => ((r.currency[id] || 0) / maps).toFixed(2);
    console.log(`每图通货收入：点金 ${per('alchemy')}、混沌 ${per('chaos')}、` +
      `凿子 ${per('chisel')}、改造 ${per('alteration')}、蜕变 ${per('transmute')}`);
  }
}

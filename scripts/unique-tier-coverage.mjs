// 社区传奇档位表覆盖报告（掉落 plan 第 6.1 节）。
// 按英文名把 src/data/unique-tier-data.mjs 的档位对齐到掉落池
// （POB_UNIQUES 中 uniqueInDropPool 为真的件），统计对上件数、各档件数与未对上清单。
// 用法：node scripts/unique-tier-coverage.mjs
import {POB_UNIQUES, uniqueInDropPool} from '../src/items/pob-uniques.mjs';
import {UNIQUE_TIERS, UNIQUE_TIER_OVERRIDES, UNIQUE_TIER_SOURCE} from '../src/data/unique-tier-data.mjs';

const pool = POB_UNIQUES.filter(uniqueInDropPool);
// 引擎口径：手动覆盖表优先，其次社区表，未收录默认 T3（此处只统计，不落默认值）。
const tierOf = english => UNIQUE_TIER_OVERRIDES[english] ?? UNIQUE_TIERS[english];

const matched = [];
const unmatched = [];
for (const def of pool) {
  const tier = tierOf(def.english);
  if (tier === undefined) unmatched.push(def);
  else matched.push({def, tier});
}

const byTier = [0, 0, 0, 0, 0, 0];
for (const {tier} of matched) byTier[tier]++;

const tableByTier = [0, 0, 0, 0, 0, 0];
for (const tier of Object.values(UNIQUE_TIERS)) tableByTier[tier]++;

// 表中有、池中无的英文名（药剂/酊剂/鱼竿等非装备池件，或名称口径差异）。
const poolNames = new Set(pool.map(def => def.english));
const notInPool = Object.keys(UNIQUE_TIERS).filter(name => !poolNames.has(name));

console.log(`来源：${UNIQUE_TIER_SOURCE.url}`);
console.log(`抓取日期：${UNIQUE_TIER_SOURCE.fetchedAt}；版本口径：${UNIQUE_TIER_SOURCE.version}`);
console.log(`社区表收录：${Object.keys(UNIQUE_TIERS).length} 件（T0 ${tableByTier[0]} / T1 ${tableByTier[1]} / T2 ${tableByTier[2]} / T3 ${tableByTier[3]} / T4 ${tableByTier[4]} / T5 ${tableByTier[5]}）`);
console.log(`掉落池：${pool.length} 件；对上 ${matched.length} 件（${(matched.length / pool.length * 100).toFixed(1)}%）；未对上 ${unmatched.length} 件（默认 T3）`);
console.log(`池内对上件各档：T0 ${byTier[0]} / T1 ${byTier[1]} / T2 ${byTier[2]} / T3 ${byTier[3]} / T4 ${byTier[4]} / T5 ${byTier[5]}`);
console.log(`表中有、池中无：${notInPool.length} 件${notInPool.length ? `（${notInPool.join('、')}）` : ''}`);
console.log(`手动核对件：${Object.entries(UNIQUE_TIER_OVERRIDES).map(([name, tier]) => `${name}=T${tier}`).join('，')}`);
console.log(`未对上清单（前 50，共 ${unmatched.length} 件）：`);
for (const def of unmatched.slice(0, 50)) {
  console.log(`  ${def.english}（${def.name}）${def.restricted ? ' [限定来源]' : ''}`);
}

// 传奇词条标注注册表生成器：work/unique-full-audit.json（逐条 status）
//   -> src/data/unique-line-registry.mjs（运行时单一真相源）。
//
// 重跑方式（后续批次把词条做生效后刷新标注与排除名单）：
//   node tools/unique-full-audit-gen.mjs      # 先刷新逐条审计状态
//   node tools/gen-unique-line-registry.mjs  # 再生成注册表
// 审计 json 与当前 pob-unique-data 不一致（件数/词条数/原文对不上）时直接报错，
// 不生成过期注册表。
//
// 标注口径（用户 2026-12-26 拍板，B13a 二次刷新补充）：
//   生效不标；纯外观 flavour 原文展示不标；不做系统（陷阱/地雷/位移/旗帜）
//   标「本游戏不做X」；工艺系统（附魔/涂油/熔炉树/隐式工艺/品质上限/
//   传奇洗词限制等未开放系统）标「工艺系统未开放」；未实现标「未生效」。
//   审计 flavour 是文本通道口径（无数值语义），标注层再细分为：工艺 38
//   （含 Cannot roll Modifiers of Non-X Damage Types 5 条，审计侧已由
//   restriction 重分类为 flavour，此处对 restriction 同样判定）、纯外观
//   21、真未实现 4（标未生效）、已实现系统状态描述/真机制 4（不标）。
//   含不做系统词条的传奇整件不掉落（从掉落池/王座兑换/远古石/污秽神话石/
//   追猎奖励一切渠道排除，渠道都走 pob-uniques 的 uniqueInDropPool）。
import {readFileSync, writeFileSync} from 'node:fs';
import {POB_UNIQUES} from '../src/data/pob-unique-data.mjs';

const audit = JSON.parse(readFileSync(new URL('../work/unique-full-audit.json', import.meta.url), 'utf8'));
const rows = audit.rows;

// 不做系统判定：与审计生成器 CATEGORIES 的 cut-system-* 正则一致，但对全部
// 词条生效（审计只给问题词条分类；mapped 的陷阱投掷速度、text-faithful 的
// 旗帜词条同样算相关）。陷阱/地雷分开标，两者都沾标「陷阱/地雷」。
const TRAP = /\bTrap\b|Traps/i;
const MINE = /\bMine\b|Mines/i;
const MOVEMENT = /Movement Skill|Travel Skill|Leap Slam|Blink Arrow|Lightning Warp|Flame Dash|Frostblink|Shield Charge|Whirling Blades|Phase Run|Withering Step|Bodyswap|Flicker Strike|Smoke Mine|\bDash\b|Cyclone/i;
const BANNER = /Banner/i;

// 工艺系统未开放（B13a 清单逐条归类，38 条）：附魔/符文锻造/全焰打造、
// 熔炉被动树、涂油、腐化后改造与隐式条数、额外附魔、隐式不可改、品质
// 上限，以及传奇洗词限制（Cannot roll Caster/Non-X Damage Types，传奇
// 在本游戏不能洗词缀，该限制无从触发）。只对 flavour/restriction 判定：
// 同类词条将来真接线（状态变 faithful 等）后自动回到生效不标。
const CRAFT = [
  /^Can be Enchanted\b/,
  /^Can have \d+ additional Runesmithing Enchantments$/,
  /^Can be Runesmithed\b/,
  /^Can be Allflame Crafted\b/,
  /Crucible Passive Skill Tree/,
  /^Cannot roll (?:Caster Modifiers|Modifiers of Non-\w+ Damage Types)$/,
  /^Can have a second Enchantment Modifier$/,
  /^Can have \d+ additional Enchantment Modifiers$/,
  /^This item can be anointed by Cassia$/,
  /^Can be modified while Corrupted$/,
  /^Can have up to \d+ Implicit Modifiers\b/,
  /^Has an additional Implicit Mod$/,
  /^Implicit Modifiers Cannot Be Changed$/,
  /^Maximum Quality is \d+%$/,
];
// flavour 里真未实现（4 条）：照亮来源、异能标签、连接免经验损失，
// 没有对应系统，如实标未生效，不冒充纯外观。
const FLAVOUR_UNIMPLEMENTED = [
  /^Light Radius is based on Energy Shield instead of Life$/,
  /^(?:Searing Exarch|Eater of Worlds) Item$/,
  /^Lose no Experience when you die\b/,
];
// flavour 里已真生效（4 条）：Venarius 全影响力（elder-shaper/pob-uniques
// hasInfluence 真读该行）与已实现系统的状态描述（Shaper Memory/Remembrance、
// Hungry Loop 吞宝石），不标注。
const FLAVOUR_EFFECTIVE = [
  /^Has Elder, Shaper and all Conqueror Influences$/,
  /^Shield with no Shaper Memory Summoned$/,
  /^Maximum \d+ Remembrance$/,
  /^Has not Consumed any Gems$/,
];

// 标注码：. 生效不标 / f 纯外观 flavour 原文不标 / c 工艺系统未开放 /
//         x 未生效 / t 本游戏不做陷阱 / n 本游戏不做地雷 /
//         g 本游戏不做陷阱/地雷 / v 本游戏不做位移 / b 本游戏不做旗帜
function codeFor(row) {
  const trap = TRAP.test(row.text), mine = MINE.test(row.text);
  if (trap && mine) return 'g';
  if (trap) return 't';
  if (mine) return 'n';
  if (MOVEMENT.test(row.text)) return 'v';
  if (BANNER.test(row.text)) return 'b';
  if (row.status === 'flavour' || row.status === 'restriction') {
    if (CRAFT.some(re => re.test(row.text))) return 'c';
    if (row.status === 'restriction') return 'x';
    if (FLAVOUR_UNIMPLEMENTED.some(re => re.test(row.text))) return 'x';
    if (FLAVOUR_EFFECTIVE.some(re => re.test(row.text))) return '.';
    return 'f';
  }
  if (row.mapped) {
    // mapped 但全部键下游无人消费 = 假生效，如实标未生效（接线后重跑即消失；
    // 现仅剩陷阱投掷速度 2 条，上面已按不做陷阱标注）。
    return row.keys?.length && row.deadKeys?.length === row.keys.length ? 'x' : '.';
  }
  // 文本忠实/估数值、授予触发描述符、状态模块 implemented-cut、条件
  // 求值、拼接尾巴：都已真生效（条件不成立时真零），不标注。
  if (['text-faithful', 'text-estimated', 'granted-trigger',
    'implemented-cut', 'conditional-eval', 'join-fragment'].includes(row.status)) return '.';
  return 'x'; // cut / null / restriction / text-deadkey
}

const SYSTEM_LABEL = {t: '陷阱', n: '地雷', g: '陷阱/地雷', v: '位移', b: '旗帜'};

const byItem = new Map();
for (const row of rows) {
  if (!byItem.has(row.itemId)) byItem.set(row.itemId, []);
  byItem.get(row.itemId)[row.index] = row;
}
// 零词条件（如 Tabula Rasa）在审计里没有行，件数按有词条的件算。
if (byItem.size !== POB_UNIQUES.filter(def => def.lines.length).length) {
  throw Error(`审计件数 ${byItem.size} 与传奇数据不一致，先重跑 node tools/unique-full-audit-gen.mjs`);
}

const notes = {};
const excluded = [];
const counts = {};
for (const def of POB_UNIQUES) {
  const itemRows = byItem.get(def.id) ?? [];
  if (itemRows.length !== def.lines.length ||
      itemRows.some((row, i) => !row || row.text !== def.lines[i].text)) {
    throw Error(`审计与传奇数据对不上：${def.english}，先重跑 node tools/unique-full-audit-gen.mjs`);
  }
  const codes = itemRows.map(codeFor).join('');
  notes[def.id] = codes;
  for (const code of codes) counts[code] = (counts[code] ?? 0) + 1;
  const systemCodes = new Set([...codes].filter(code => SYSTEM_LABEL[code]));
  if (systemCodes.has('g')) { systemCodes.delete('t'); systemCodes.delete('n'); }
  const systems = [...systemCodes].map(code => SYSTEM_LABEL[code]);
  if (systems.length) excluded.push({id: def.id, english: def.english, systems: systems.join('、')});
}

const total = Object.values(counts).reduce((a, b) => a + b, 0);
const header = `// 传奇词条标注注册表（生成文件，不要手改）。
// 生成：node tools/unique-full-audit-gen.mjs && node tools/gen-unique-line-registry.mjs
// 口径（用户 2026-12-26 拍板，B13a 二次刷新补充）：生效不标、纯外观
// flavour 原文展示不标、工艺系统标「工艺系统未开放」、不做系统标
// 「本游戏不做X」、未实现标「未生效」；含不做系统词条的传奇整件不掉落
// （工艺类不挡掉落）。
// UNIQUE_LINE_NOTES：每件传奇一条字符串，与 def.lines 逐条对齐的标注码：
//   . 生效不标 / f 纯外观 flavour 原文不标 / c 工艺系统未开放 / x 未生效 /
//   t 本游戏不做陷阱 / n 本游戏不做地雷 / g 本游戏不做陷阱/地雷 /
//   v 本游戏不做位移 / b 本游戏不做旗帜
// 当前计数（共 ${total} 条）：生效 ${counts['.'] ?? 0}、flavour ${counts.f ?? 0}、
// 工艺系统未开放 ${counts.c ?? 0}、未生效 ${counts.x ?? 0}、
// 不做系统 ${(counts.t ?? 0) + (counts.n ?? 0) + (counts.g ?? 0) + (counts.v ?? 0) + (counts.b ?? 0)}
// （陷阱 ${counts.t ?? 0}、地雷 ${counts.n ?? 0}、陷阱/地雷 ${counts.g ?? 0}、位移 ${counts.v ?? 0}、旗帜 ${counts.b ?? 0}）。
// EXCLUDED_UNIQUE_IDS：含不做系统词条、整件不掉落的传奇（${excluded.length} 件），
// 由标注码派生，与 UNIQUE_LINE_NOTES 同源；uniqueInDropPool 据此挡池。
`;
const body = [
  header,
  'export const UNIQUE_LINE_NOTES = {',
  ...POB_UNIQUES.map(def => `  ${JSON.stringify(def.id)}: ${JSON.stringify(notes[def.id])},`),
  '};',
  '',
  'export const EXCLUDED_UNIQUE_IDS = [',
  ...excluded.map(({id, english, systems}) => `  ${JSON.stringify(id)}, // ${english}（${systems}）`),
  '];',
  '',
].join('\n');
writeFileSync(new URL('../src/data/unique-line-registry.mjs', import.meta.url), body);
console.log(`注册表已生成：${POB_UNIQUES.length} 件 / ${total} 条`, counts);
console.log(`整件不掉落 ${excluded.length} 件：`);
for (const {english, systems} of excluded) console.log(`  ${english}（${systems}）`);

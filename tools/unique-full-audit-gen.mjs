// 传奇词条全量生效审计生成器（只读）。产出 work/unique-full-audit.json。
// 用法：node tools/unique-full-audit-gen.mjs && node tools/gen-unique-line-registry.mjs
// 状态口径：
//  mapped-*      生成器已映射（pob-uniques.mjs 通道）
//  granted-trigger 授予/触发技能描述符通道（unique-skills.mjs，按运行时
//                uniqueSkillDescriptors 实测；被排除技能如 Dash
//                不产生描述符，如实落到 cut）
//  implemented-cut 已在状态/系统模块真生效、文本通道 cut 防双计的词条
//                （unique-effects 的 *_IMPLEMENTED_LINES 清单，via 记清单名：
//                插槽注入/深渊/elder-shaper/B6 状态/B7 转化异常/B8 系统联动）
//  conditional-eval 条件求值通道（conditionalUniqueLineStats，多组宽松
//                ctx 任一返回非 null 即已接线；条件不成立时真零）
//  join-fragment 与上一条拼成一句求值的条件尾巴（pob-uniques JOIN_NEXT_LINE）
//  text-faithful 未映射但 uniqueLineStats 给忠实数值（数值随原文数字缩放、键下游有人消费）
//  text-estimated未映射、数值是硬编码估的/顶替通道（扰动原文数字输出不变，或无数字却给面板数值）
//  text-deadkey  未映射、给了数值但键下游无人消费（假生效）
//  cut           uniqueLineStats 返回 {cut:true}，真不生效
//  flavour       无数值语义（标注层在 gen-unique-line-registry 再细分为
//                工艺系统未开放/纯外观/真未实现/已实现状态描述）
//  restriction   只剩 {restriction:1}，限制本身未实现（pobUniqueStats 丢弃该键）
//  null          各通道都无结果，真不生效
// 旧 reserved 豁免（3.2 六件+深渊五件）已废除：elder-shaper/深渊模块真
// 生效后与其它件同口径逐条判定。
import {readFileSync, writeFileSync, readdirSync, statSync} from 'node:fs';
import {POB_UNIQUES} from '../src/data/pob-unique-data.mjs';
import {uniqueLineStats, conditionalUniqueLineStats} from '../src/items/unique-effects.mjs';
import {ascLineStats} from '../src/game/ascendancy-effects.mjs';
import {uniqueSkillDescriptors} from '../src/combat/unique-skills.mjs';
import {SUPPORT_ID_BY_NAME} from '../src/skills/unique-socketed.mjs';

// 从 unique-effects 源码抽 *_IMPLEMENTED_LINES 正则清单（每行一条正则
// 字面量）。清单是各批次「已在别处真生效、文本通道 cut 防双计」的登记表，
// 直接抽取避免审计侧再维护一份会漂移的副本。抽不到/为空直接报错，
// 不许静默把已生效词条误判未生效。
const effectsSource = readFileSync(
  new URL('../src/items/unique-effects.mjs', import.meta.url), 'utf8');
function implementedList(name) {
  const start = effectsSource.indexOf(`const ${name} = [`);
  const end = start < 0 ? -1 : effectsSource.indexOf('\n];', start);
  if (start < 0 || end < 0) throw Error(`unique-effects 里找不到 ${name}，审计判定需同步更新`);
  const patterns = effectsSource.slice(start, end).split('\n')
    .map(line => line.match(/^\s*\/(.+)\/,\s*$/)?.[1])
    .filter(Boolean)
    .map(source => new RegExp(source));
  if (!patterns.length) throw Error(`${name} 抽取为空，审计判定需同步更新`);
  return patterns;
}
const IMPLEMENTED_LISTS = [
  ['socketed-injection', 'SOCKETED_IMPLEMENTED_LINES'],
  ['abyss', 'ABYSS_IMPLEMENTED_LINES'],
  ['elder-shaper', 'ELDER_SHAPER_IMPLEMENTED_LINES'],
  ['unique-states', 'B6_IMPLEMENTED_LINES'],
  ['unique-conversion-ailments', 'B7_IMPLEMENTED_LINES'],
  ['unique-systems', 'B8_IMPLEMENTED_LINES'],
  ['special-rules', 'SPECIAL_IMPLEMENTED_LINES'],
].map(([via, name]) => [via, implementedList(name)]);

// 插槽辅助注入以辅助名能解析为准：解析不了的注入通道不产生效果，
// 不能因 SOCKETED 清单命中就标生效。（Cluster Trap 单数别名已在
// unique-socketed 注册，陷阱/地雷辅助正常注入。）
const SUPPORT_LINE = /^Socketed (?:Gems|Spells|Slam Gems|Minion Gems|Curse Gems|Melee Gems) are [Ss]upported by [Ll]evel \d+ (.+)$/;
const unresolvedSupport = text => {
  const match = text.match(SUPPORT_LINE);
  return match && !SUPPORT_ID_BY_NAME.get(match[1].trim().toLowerCase())
    ? match[1].trim() : null;
};

// 条件求值的宽松 ctx：形状镜像 pob-uniques uniqueConditionContext。
// 多组变体（主/副手/戒指位、血/沙姿态、全真/全假、state/final 两阶段）
// 任一返回非 null（含 {} 真零、{deferred}）即判定已接线；返回数值时
// 另查键下游消费，全死键按假生效处理。
function conditionCtx({phase = 'state', itemSlot = 'main', stance = 'blood', on = true} = {}) {
  const n = on ? 5 : 0;
  return {
    phase, isAttack: true,
    skillTags: ['法术', '攻击', '近战', '召唤', '诅咒', '猛击', '投射物', '弓',
      'spell', 'attack', 'melee', 'minion', 'curse', 'slam'],
    enemy: {present: on, bleeding: on, ignited: on, burning: on, poisoned: on,
      chilled: on, frozen: on, shocked: on, blinded: on, taunted: on,
      hindered: on, maimed: on, cursed: on, curseCount: on ? 3 : 0,
      curseExpiredFraction: on ? .5 : 0, fullLife: on, lowLife: on,
      witherStacks: on ? 15 : 0, poisonStacks: on ? 10 : 0,
      ailmentTypes: on ? 9 : 0},
    allies: {count: n * 4, minions: n * 3, zombies: n, skeletons: n,
      spectres: n, ragingSpirits: n, golems: n, totems: n, brands: n,
      corpses: n * 2},
    gear: {itemSlot, unarmed: on, dualWielding: on, emptyOffhand: on,
      shield: on, chest: on, magicRing: on, magicItem: on,
      uniqueCount: on ? 8 : 0, corruptedCount: on ? 8 : 0,
      allCorrupted: on, allShaper: on, allElder: on,
      influenceTypes: on ? 6 : 0, lifeModifiersOnOtherItems: on,
      whiteSockets: on ? 6 : 0, selfCursedVulnerability: on},
    charges: {power: n, frenzy: n, endurance: n,
      cap: {power: 5, frenzy: 5, endurance: 5}},
    player: {ailments: {ignite: on, chill: on, shock: on, freeze: on, bleed: on},
      rage: on ? 30 : 0, rageMax: 30, fortifyStacks: on ? 20 : 0, stance,
      flaskActive: on, energyShield: on ? 1000 : 0, physicalAegisUp: on,
      exertingWarcries: on ? 1 : 0},
    recent: () => on, recentCount: () => on ? 10 : 0,
    final: phase === 'final' ? {
      strength: 500, dexterity: 500, intelligence: 500, omniscience: 1500,
      lowLife: on, fullLife: on, lowMana: on, fullMana: on,
      lifeReservedPct: .5, reservedLife: 1000, reservedMana: 500,
      heraldCount: 3,
      uncappedResistance: {fire: 1.5, cold: 1.5, lightning: 1.5, chaos: 1},
      barrierMax: 1000, lifeRegenPerSecond: 500,
    } : null,
  };
}
const CONDITION_CTXS = [
  conditionCtx(), conditionCtx({phase: 'final'}),
  conditionCtx({itemSlot: 'off'}), conditionCtx({itemSlot: 'ring1'}),
  conditionCtx({itemSlot: 'ring2'}), conditionCtx({stance: 'sand'}),
  conditionCtx({on: false}), conditionCtx({phase: 'final', on: false}),
];
function conditionalResult(text) {
  let handled = null;
  for (const ctx of CONDITION_CTXS) {
    const result = conditionalUniqueLineStats(text, ctx);
    if (result == null) continue;
    if (result.deferred) { handled ??= result; continue; }
    if (Object.keys(result).length) return result;
    handled ??= result;
  }
  return handled;
}

// 与 pob-uniques unmappedUniqueText 的拼接规则一致：下一条是条件尾巴时
// 两条拼成一句求值，尾巴本身不再单独结算。
const JOIN_NEXT_LINE = /^(used an? (?:Sapphire|Ruby|Topaz|Amethyst) Flask Recently|your Skills have dealt a Critical Strike Recently|Fire, Cold, or Lightning Resistance, up to a maximum of [\d.]+%|Physical Damage per [\d.]+ Strength|your maximum number of Power Charges|of your Traps are Triggered by an Enemy)$/;

// 下游消费语料：src 下全部 .mjs，排除词条生产方本身
function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const p = `${dir}/${name}`;
    return statSync(p).isDirectory() ? walk(p) : p.endsWith('.mjs') ? [p] : [];
  });
}
const corpus = walk(new URL('../src', import.meta.url).pathname)
  .filter(p => !/unique-effects\.mjs|pob-unique-data\.mjs|ascendancy-effects\.mjs/.test(p))
  // pob-passive-effects.mjs is hand-written logic (passive condition
  // evaluation, e.g. Rigwald's Curse claw modifiers), not generated data.
  .filter(p => !p.includes('/src/data/')
    || p.endsWith('/src/data/pob-passive-effects.mjs'))
  .map(p => readFileSync(p, 'utf8')).join('\n');
// GemLevel 后缀键由 systems.mjs endsWith('GemLevel') + gem-levels.mjs 字段表动态消费
// 转化/额外伤害/属性需求键由 conversion.mjs、equipment-requirements.mjs
// 模板拼键动态消费（convert<From>To<To>、extra<From>As<To/RandomElement/
// ColdOrLightning>、weaponPhysAsExtra<To>、requirement<Attr><Flat|Pct>），
// 字面搜索找不到，按拼键形状判定并以语料里的模板串为据。
const DYNAMIC_KEY = /^(?:convert(?:Physical|Fire|Cold|Lightning|Chaos)To(?:Physical|Fire|Cold|Lightning|Chaos|RandomElement)|extra(?:Physical|Fire|Cold|Lightning|Chaos)As(?:Physical|Fire|Cold|Lightning|Chaos|RandomElement|ColdOrLightning)|extraPhys(?:Fire|Cold|Lightning|Chaos)|weaponPhysAsExtra(?:Fire|Cold|Lightning|Chaos)|requirement(?:Strength|Dexterity|Intelligence)(?:Flat|Pct))$/;
// 2026-12-27 补动态拼键（此前误判未生效）：异常资格
// <type>DamageCan/Cannot<Ailment> 与 cannot<Ailment>（conversion
// ailmentDamageTypes 模板）、dealNo<Type>/dealNoNon<Type>
// （conversion allowsDamage 模板）、avoid<Type>HitChance /
// flat<Type>Reduction / armorApplies<Type>（defense 模板）。
// 每类都要求语料里有对应模板串为据，模板没了自动回落未生效。
const DYNAMIC_TEMPLATES = [
  [/^(?:physical|fire|cold|lightning|chaos|elemental|all)DamageCan(?:Ignite|Chill|Freeze|Shock|Poison|Bleed|Scorch|Brittle|Sap)$/,
    "type + 'DamageCan' + name"],
  [/^(?:physical|fire|cold|lightning|chaos|elemental|all)DamageCannot(?:Ignite|Chill|Freeze|Shock|Poison|Bleed|Scorch|Brittle|Sap)$/,
    "type + 'DamageCannot' + name"],
  [/^cannot(?:Ignite|Chill|Freeze|Shock|Poison|Bleed|Scorch|Brittle|Sap)$/,
    "'cannot' + name"],
  [/^dealNo(?:Physical|Fire|Cold|Lightning|Chaos|Elemental)$/,
    "'dealNo' + cap(type)"],
  [/^dealNoNon(?:Physical|Fire|Cold|Lightning|Chaos|Elemental)$/,
    "'dealNoNon' + cap(other)"],
  [/^avoid(?:Physical|Fire|Cold|Lightning|Chaos)HitChance$/,
    "'avoid'+capType(type)+'HitChance'"],
  [/^flat(?:Physical|Fire|Cold|Lightning|Chaos)Reduction$/,
    "'flat'+capType(type)+'Reduction'"],
  [/^armorApplies(?:Physical|Fire|Cold|Lightning|Chaos)$/,
    "'armorApplies'+capType(type)"],
  [/^chanceToBe(?:Ignited|Shocked|Chilled|Frozen)$/,
    "'chanceToBe' + pastTense[key]"],
  [/^minionExtraPhysicalAs(?:Cold|Fire|Lightning|Chaos)$/,
    "'minionExtraPhysicalAs'+to[0].toUpperCase()+to.slice(1)"],
];
const consumed = key => new RegExp(`\\b${key}\\b`).test(corpus) ||
  (key.endsWith('GemLevel') && corpus.includes("endsWith('GemLevel')")) ||
  DYNAMIC_TEMPLATES.some(([re, tpl]) => re.test(key) && corpus.includes(tpl)) ||
  (DYNAMIC_KEY.test(key) && corpus.includes('convert${cap(from)}To${cap(to)}') &&
    corpus.includes('requirement${attribute}')) ||
  // 猛攻触发/条件线靠 line.onslaughtEvent/onslaughtCondition 侧字段实现
  ['onslaughtProc', 'onslaughtConditional'].includes(key);

const midText = line => {
  let i = 0;
  return line.text.replace(/\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/g,
    () => String((line.ranges[i].min + line.ranges[i++].max) / 2));
};
// 扰动：原文所有数字 ×2，看数值输出是否跟着变
const perturb = text => text.replace(/\d+(?:\.\d+)?/g, n => String(Number(n) * 2));

function classifyTextResult(text, result) {
  if (!result) return {status: 'null'};
  if (result.cut) return {status: 'cut'};
  if (result.flavour) return {status: 'flavour'};
  const numeric = Object.entries(result).filter(([, v]) => typeof v === 'number');
  const strings = Object.entries(result).filter(([, v]) => typeof v === 'string');
  if (!numeric.length) return {status: 'null', strings: strings.map(([k]) => k)};
  if (numeric.every(([k]) => k === 'restriction')) return {status: 'restriction'};
  const live = numeric.filter(([k]) => k !== 'restriction');
  const deadKeys = live.filter(([k]) => !consumed(k)).map(([k]) => k);
  if (deadKeys.length === live.length) return {status: 'text-deadkey', deadKeys};
  // 估数值判定：原文有数字但扰动后活数值全不变；或原文无数字却给非开关型面板数值
  const hasNumber = /\d/.test(text);
  const perturbed = uniqueLineStats(perturb(text));
  const flagLike = live.every(([, v]) => v === 1 || v === -1);
  let estimated = false;
  if (hasNumber && perturbed && !perturbed.cut) {
    const changed = live.some(([k, v]) => typeof perturbed[k] === 'number' && perturbed[k] !== v);
    if (!changed && !flagLike) estimated = true;
  }
  if (!hasNumber && !flagLike) estimated = true;
  // 作用域丢失：原文限定某类技能/异常强度，输出却是通用通道
  if (/Skills have|with .* Skills|Skill Effect|as though dealing|beam length|Splash Damage to Surrounding/i.test(text) &&
      live.some(([k]) => ['damagePct','skillDurationPct','attackSpeed','castSpeed','areaOfEffectPct','shockChance','moreDamagePct'].includes(k)))
    estimated = true;
  return {status: estimated ? 'text-estimated' : 'text-faithful',
    keys: live.map(([k]) => k), deadKeys,
    strings: strings.map(([k]) => k)};
}

// 机制分类（有序，先命中先算）
const CATEGORIES = [
  // 陷阱/地雷/旗帜已于 2026-12-27 实施，不再是已砍系统；只剩位移。
  ['cut-system-movement', '不做系统·位移', /Movement Skill|Travel Skill|Leap Slam|Blink Arrow|Lightning Warp|Flame Dash|Frostblink|Shield Charge|Whirling Blades|Phase Run|Withering Step|Bodyswap|Flicker Strike|Smoke Mine|\bDash\b|Cyclone/i, '与已拍板不做冲突'],
  ['trigger', '触发技能', /^Triggers?\b|Trigger a Socketed|Trigger Socketed|on Critical Strike$|Commandment/i, '需新机制（已有宝石触发通道可复用）'],
  ['granted', '授予技能', /^Grants\b/i, '需新机制'],
  ['socketed-support', '插槽辅助/插槽宝石', /Socketed .*Supported by|Socketed Gems|Level of Socketed|Quality of Socketed|Socketed .* Gems|Gems Socketed/i, '需新机制（插槽系统已有）'],
  ['curse-on-hit', '诅咒命中/诅咒系统', /Curse Enemies|Curse .* on (Hit|Block|Kill)|Hex|additional Curse|Curse Limit/i, '需新机制（诅咒系统已有）'],
  ['abyss-jewel', '深渊珠宝/眼珠宝', /Abyss Jewel|Eye Jewel/i, '需新系统（装备深渊孔）'],
  ['charge', '充能系统', /Charge/i, '需新机制（充能系统已有，专属充能需新增）'],
  ['conversion-extra', '转化/额外伤害', /as Extra|Converted|Convert|random Element|Deal no|Damage can (Shock|Ignite|Freeze|Chill|Poison|Bleed)|only deal Damage/i, '需新机制（伤害包通道已有）'],
  ['per-scaling', '每X缩放', /\bper\b|for each|for every/i, '小改映射~需新机制（取决于缩放源）'],
  ['cond-recent', '条件·最近', /Recently/i, '小改映射（recent 通道已有）'],
  ['cond-enemy-state', '条件·敌人状态', /against (Chilled|Frozen|Shocked|Ignited|Bleeding|Poisoned|Blinded|Cursed)|to (Chilled|Frozen|Shocked|Ignited|Bleeding|Poisoned|Blinded) Enemies|Enemies (Blinded|Chilled|Shocked|Ignited|Taunted|Cursed) by you|Cursed Enemies|Enemies you (Shock|Ignite|Chill|Freeze|Poison|Bleed)/i, '需新机制（敌人状态已有）'],
  ['cond-gear', '条件·装备构成', /Corrupted Item|opposite Ring|Left Ring|Right Ring|Unarmed|Main Hand|Off Hand|Elder Item|Shaper Item|Equipped|Socketed in (Red|Green|Blue)/i, '小改映射~需新机制'],
  ['cond-life-mana', '条件·生命魔力', /Low Life|Full Life|Low Mana|Reserved|no Life|no Mana|Unreserved/i, '小改映射'],
  ['cond-move-stand', '条件·移动站立', /stationary|while moving|while Moving|Movement Speed is/i, '需判定（单体挂机无移动）'],
  ['event-proc', '击杀/击中/格挡事件', /on Kill|on Hit|when you (Block|Kill|Hit|Stun|Cast|Use|Suppress)|On Killing|when .* dies|on Death/i, '需新机制（事件通道已有）'],
  ['minion', '召唤物专属', /Minion|Zombie|Skeleton|Spectre|Golem|Phantasm|Animated|Raging Spirit|Holy Relic|Skitterbot/i, '小改映射~需新机制'],
  ['flask', '药剂联动', /Flask/i, '小改映射~需新机制（药剂系统已有）'],
  ['nearby-ally', '附近/盟友/队伍', /Nearby|Allies|party|Presence/i, '需判定（单体挂机无队伍/距离）'],
  ['ailment', '异常专属', /Ignite|Shock|Chill|Freeze|Poison|Bleed|Wither|Impale|Scorch|Brittle|Sap|Maim|Blind|Hinder|Intimidate|Taunt|Ailment|Exposure|Ash|Frost|Decay|Corrupted Blood/i, '小改映射~需新机制'],
  ['block-evade', '格挡/闪避/压制联动', /Block|Dodge|Evade|Suppress|Ward/i, '小改映射~需新机制'],
  ['crit', '暴击联动', /Critical/i, '小改映射'],
  ['aura-reserve', '保留/光环/姿态', /Aura|Herald|Reservation|Blessing|Aspect|Stance|Blood Stance|Sand Stance/i, '小改映射~需新机制'],
  ['totem', '图腾', /Totem/i, '小改映射（图腾系统已有）'],
  ['corruption', '腐化相关', /Corrupt/i, '小改映射'],
  ['influence', '影响力', /Influence|Conqueror|Elder|Shaper/i, '小改映射'],
  ['projectile', '投射物行为/击退', /Knockback|Pierce|Fork|Chain|Projectile|Close Range|Weapon Range|Splash/i, '需判定~需新机制（单体无方向/穿透目标）'],
  ['restriction', '限制/负面条文', /^Cannot|^You cannot|disabled|Deal no|no Armour|is Zero|are Zero/i, '小改映射（逐件落实限制）'],
  ['warcry', '战吼/怒喝', /Warcry|Warcries|Exerted/i, '小改映射（战吼系统已有）'],
  ['vaal-soul', '瓦尔/灵魂', /Vaal|Soul/i, '小改映射~需新机制'],
  ['rage', '怒火', /Rage/i, '小改映射（怒火系统已有）'],
  ['stun', '晕眩', /Stun/i, '小改映射'],
  ['leech-recovery', '吸血/回复/再生', /Leech|Regenerat|Recover|Recoup|Life on|Mana on/i, '小改映射'],
  ['cost', '消耗/魔力', /Cost|Mana|Insufficient/i, '小改映射'],
  ['requirement', '属性需求', /Requirement/i, '小改映射'],
  ['experience-loot', '经验/掉落', /Experience|Item Quantity|Item Rarity|Identified/i, '小改映射'],
  ['ground', '地面效果', /Ground/i, '小改映射（地面系统已有）'],
  ['special-buff', '特殊增益/状态', /Onslaught|Tailwind|Elusive|Fortify|Fortification|Adrenaline|Phasing|Unholy Might|Arcane Surge|Rampage|Shrine|Conflux|Overload|Maddening|Insane|Sane|Her Embrace|Her Blessing|Divinity|Blessing/i, '需新机制（部分增益已有）'],
  ['explode-reflect', '爆炸/反射', /Explode|explode|Reflect/i, '需新机制（单体爆炸需判定收益）'],
  ['taken-as-resist', '承伤转化/抗性设定', /taken as|Resistance is|Resistances are|maximum Resistance|Resistance values|ignore Enemy.*Resistance|Penetrat/i, '小改映射~需新机制'],
  ['jewel-other', '珠宝（非深渊）', /Jewel/i, '需新机制'],
  ['enchant-quality', '附魔/品质/插槽数', /Enchant|Quality|Implicit Modifier|Socket/i, '小改映射~需判定'],
  ['brand-offering-link', '烙印/祭品/连接/契约', /Brand|Offering|Link|Pact|Retaliation/i, '小改映射~需新机制'],
  ['skill-specific', '特定技能强化', /Skills have|with .* Skills|Skill Effect|Repeat|Strike Skills|Slam|Bow Attacks|Arrow/i, '小改映射（按标签通道）'],
  ['attribute-special', '属性特殊', /Strength|Dexterity|Intelligence|Attribute|Omniscience/i, '小改映射'],
  ['other', '其他', /./, '逐条判定'],
];
const categorize = text => CATEGORIES.find(([, , re]) => re.test(text));

// unique-skills 描述符的 lineText 口径：首个区间代入掷值（审计取中值），
// 其余区间取下限。描述符不带词条序号，按此文本与词条逐条对账（同文
// 多条用计数袋，避免一条描述符顶两条词条）。
const descriptorText = line => {
  let text = line.text.replace(/\s+/g, ' ').trim();
  const value = line.ranges[0] ? (line.ranges[0].min + line.ranges[0].max) / 2 : null;
  if (value !== null) {
    text = text.replace(/\((\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)\)/g,
      (m, lo, hi) => String(value >= Number(lo) && value <= Number(hi) ? value : lo));
  }
  return text.replace(/\((\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)\)/g, '$1');
};

const rows = [];
for (const def of POB_UNIQUES) {
  const stubItem = {uniqueId: def.id,
    uniqueValues: def.lines.map(line => line.ranges.map(r => (r.min + r.max) / 2))};
  const descriptorBag = new Map();
  for (const descriptor of uniqueSkillDescriptors({equipment: {weapon: stubItem}})) {
    descriptorBag.set(descriptor.text, (descriptorBag.get(descriptor.text) ?? 0) + 1);
  }
  def.lines.forEach((line, index) => {
    const row = {item: def.english, itemId: def.id, slot: def.slot, index,
      text: line.text, implicit: !!line.implicit, mapped: !!line.mapped};
    if (line.mapped) {
      row.status = line.socketRule ? 'mapped-socket-rule'
        : (line.attribute || line.life || line.blockOverride) ? 'mapped-scaling'
        : (line.condition || line.recent || line.charge || line.skillTag ||
           line.meleeOnly || line.spellOnly || line.attackOnly) ? 'mapped-conditional'
        : 'mapped-plain';
      row.condition = line.condition || null;
      row.recent = line.recent || null;
      row.keys = line.keys || [];
      row.deadKeys = row.keys.filter(k => !consumed(k));
    } else {
      const text = midText(line);
      row.rolledText = text;
      // 判定顺序镜像运行时：授予/触发描述符与状态模块按原文检测，条件
      // 求值先于文本通道（pobUniqueStats），文本通道最后兜底。
      const descText = descriptorText(line);
      const unresolved = unresolvedSupport(line.text);
      if (descriptorBag.get(descText)) {
        descriptorBag.set(descText, descriptorBag.get(descText) - 1);
        row.status = 'granted-trigger'; row.via = 'unique-skills';
      } else if (!unresolved && IMPLEMENTED_LISTS.some(([via, patterns]) => {
        // 清单里混有原文口径（如 B8 的 \(96-120\) 字面区间）与掷值口径
        // （[\d.]+），两种文本都试。
        if (!patterns.some(re => re.test(line.text) || re.test(text))) return false;
        row.via = via;
        return true;
      })) {
        row.status = 'implemented-cut';
      } else if (JOIN_NEXT_LINE.test(line.text) && index > 0 && !def.lines[index - 1].mapped) {
        row.status = 'join-fragment'; row.via = 'pob-uniques-join';
      } else {
        const next = def.lines[index + 1];
        const joined = next && !next.mapped && JOIN_NEXT_LINE.test(next.text)
          ? `${text} ${midText(next)}` : text;
        const conditional = conditionalResult(joined);
        if (conditional != null) {
          const keys = Object.entries(conditional)
            .filter(([, v]) => typeof v === 'number').map(([k]) => k);
          const deadKeys = keys.filter(k => !consumed(k));
          row.via = 'conditional-eval';
          row.keys = keys; row.deadKeys = deadKeys;
          row.status = keys.length && deadKeys.length === keys.length
            ? 'text-deadkey' : 'conditional-eval';
        } else {
          // Runtime pobUniqueStats feeds the joined text to both
          // channels; mirror that here.
          let result = uniqueLineStats(joined);
          let via = 'unique-effects';
          if (!result) { result = ascLineStats(joined); via = result ? 'ascendancy-effects' : null; }
          Object.assign(row, classifyTextResult(joined, result), {via});
          if (unresolved) row.via = `socketed-unresolved:${unresolved}`;
        }
      }
      if (['cut','null','restriction','text-deadkey','text-estimated'].includes(row.status)) {
        const [id, label, , difficulty] = categorize(line.text);
        row.category = id; row.categoryLabel = label; row.difficulty = difficulty;
      }
    }
    rows.push(row);
  });
}

const count = (list, fn) => list.reduce((m, r) => (m[fn(r)] = (m[fn(r)] || 0) + 1, m), {});
const itemsOf = list => new Set(list.map(r => r.itemId)).size;
const byStatus = {};
for (const [status, n] of Object.entries(count(rows, r => r.status))) {
  byStatus[status] = {lines: n, items: itemsOf(rows.filter(r => r.status === status))};
}
const problem = rows.filter(r => r.category);
const byCategory = {};
for (const cat of CATEGORIES) {
  const list = problem.filter(r => r.category === cat[0]);
  if (!list.length) continue;
  const seen = new Set(); const examples = [];
  for (const r of list) {
    if (seen.has(r.text)) continue;
    seen.add(r.text);
    if (examples.length < 5) examples.push(`${r.item}: ${r.text}`);
  }
  byCategory[cat[0]] = {label: cat[1], difficulty: cat[3], lines: list.length,
    items: itemsOf(list), byStatus: count(list, r => r.status), examples};
}
const mappedDead = rows.filter(r => r.mapped && r.keys?.length && r.deadKeys.length === r.keys.length);
const mappedPartialDead = rows.filter(r => r.mapped && r.deadKeys?.length && r.deadKeys.length < r.keys.length);
const textDeadKeyFreq = {};
for (const r of rows.filter(r => r.status === 'text-deadkey'))
  for (const k of r.deadKeys) textDeadKeyFreq[k] = (textDeadKeyFreq[k] || 0) + 1;

const summary = {
  items: POB_UNIQUES.length, lines: rows.length,
  byStatus, byCategory,
  byVia: count(rows.filter(r => r.via), r => r.via),
  mappedAllDeadKeys: {lines: mappedDead.length, items: itemsOf(mappedDead),
    examples: mappedDead.slice(0, 10).map(r => `${r.item}: ${r.text} [${r.deadKeys}]`)},
  mappedPartialDeadKeys: {lines: mappedPartialDead.length, items: itemsOf(mappedPartialDead)},
  textDeadKeyFreq: Object.fromEntries(Object.entries(textDeadKeyFreq).sort((a, b) => b[1] - a[1])),
  mappedConditions: count(rows.filter(r => r.condition), r => r.condition),
  mappedRecent: count(rows.filter(r => r.recent), r => r.recent),
};
writeFileSync(new URL('../work/unique-full-audit.json', import.meta.url),
  JSON.stringify({summary, rows}, null, 1));
console.log(JSON.stringify(summary, null, 1));

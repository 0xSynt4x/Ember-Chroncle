// League crafting panels as pure logic over plain objects. No engine
// state, save format or UI is touched here: a caller owns `state`, passes
// it in, and every action either mutates it and returns {ok:true,...} or
// refuses with {ok:false,message} having changed nothing (atomic).
//
// State shape (all fields optional except what an action spends; see
// createLeagueState for a ready-made skeleton):
//   currency:            {exalt:n, chaos:n, ...}      plain currency map
//   essences:            {<essence id or key>: n}     e.g. 'hatred-7'
//   oils:                {<oil id>: n}                e.g. 'golden'
//   catalysts:           {<catalyst id>: n}           e.g. 'fertile'
//   lifeforce:           {wild:n, vivid:n, primal:n}
//   beasts:              [{id, kind, level, name?}]
//   imprints:            [{id, itemId, item}]         filled by beastCraft
//   metamorphParts:      [{id, part, level, mods:[text|{id,text}]}]
//   metamorph:           null | assembled encounter (see assembleMetamorph)
//   expeditionArtifacts: {<artifact id>: n}           e.g. 'grand-sun'
//   expeditionCoins:     {<reroll coin id>: n}
//   expeditionStock:     {<offer id>: remaining}      lazy, default 1
//   expeditionRerolls:   {<merchant id>: count}
//   inventory:           [item, ...]                  items resolved by id
//   inventoryCapacity:   optional number; split/merchant items respect it
//
// Items are the game's plain item objects ({id, baseId, slot, level,
// rarity, prefixes:[affix], suffixes:[affix], ...}). An action takes the
// item either directly as params.item or by params.itemId into
// state.inventory, and mutates that same object on success.
//
// Essence guaranteed mods and filler/tagged affix rolls reuse the real
// PoB mod tables (POB_ESSENCES + pob-mods), so produced affixes are
// ordinary affix objects. The other catalogs (oils, catalysts, harvest /
// beast recipes, merchants) are deliberately simplified subsets, not the
// full 3.19 tables; each entry is real data the actions below settle.

import {POB_ESSENCES} from '../data/pob-mod-data.mjs';
import {makePobMod, pobModsForItem, pobSpecialModsForItem, pobModText, rerollPobMod, rollPobMod} from '../items/pob-mods.mjs';
import {baseDefinition} from '../items/item-bases.mjs';
import {DOUBLE_CORRUPT_COST} from '../items/corruption.mjs';
import {ANOINT_OILS_319} from '../data/anoint-recipes-319.mjs';
import {TREE_NODES} from '../core/talent-tree.mjs';
import {failResult as fail} from '../core/util.mjs';
import {freshEntityId} from '../core/entity-ids.mjs';

// New league entities take a globally unique id from the caller's factory
// (the character namespace); direct panel use falls back to a fresh UUID.
const entityId=(params,prefix)=>typeof params?.uid==='function'?params.uid(prefix):freshEntityId(prefix);

export {DOUBLE_CORRUPT_COST};

// ---------------------------------------------------------------- catalogs

export const LEAGUE_PANELS = [
  {id:'essence', name:'精华工艺', action:'essence'},
  {id:'anoint', name:'涂油', action:'anoint'},
  {id:'harvest', name:'庄园工艺', action:'harvest'},
  {id:'beast', name:'野兽工艺', action:'beast'},
  {id:'metamorph', name:'异形组装', action:'metamorph-assemble'},
  {id:'expedition', name:'探险商人', action:'expedition-buy'},
  {id:'catalyst', name:'催化品质', action:'catalyst'},
  {id:'double-corruption', name:'双重腐化', action:'double-corrupt'},
];

// Chinese essence names mirror src/items/wardrobe.mjs (not imported: that
// module pulls in the engine/UI, this one must stay pure).
const ESSENCE_TIER_ZH = {Whispering:'低语', Muttering:'呢喃', Weeping:'哀泣', Wailing:'悲鸣',
  Screaming:'尖啸', Shrieking:'咆哮', Deafening:'震耳'};
const ESSENCE_TYPE_ZH = {Hatred:'憎恨', Woe:'悲伤', Greed:'贪婪', Contempt:'蔑视', Sorrow:'悲哀',
  Anger:'愤怒', Torment:'折磨', Fear:'恐惧', Suffering:'苦难', Rage:'狂怒', Wrath:'怒火',
  Doubt:'疑虑', Anguish:'痛苦', Loathing:'厌恶', Spite:'怨恨', Zeal:'热忱', Misery:'悲惨',
  Dread:'畏惧', Scorn:'轻蔑', Envy:'嫉妒', Hysteria:'歇斯底里', Insanity:'疯狂',
  Horror:'惊恐', Delirium:'谵妄'};
function essenceNameZh(name) {
  const m = /^(?:(\w+) )?Essence of (\w+)$/.exec(name || '');
  return m ? `${m[1] ? ESSENCE_TIER_ZH[m[1]] || '' : ''}${ESSENCE_TYPE_ZH[m[2]] || ''}精华` : '精华';
}

// One entry per real essence in the PoB data (104: 20 types x 7 tiers,
// plus Hysteria/Insanity/Horror/Delirium at tier 8). `key` is the short
// stock key ('hatred-7'); `id` is the metadata id. Either may key
// state.essences and either may be passed as params.essenceId.
export const ESSENCES = POB_ESSENCES.map(([id, name, type, tier, mods]) => ({
  id, name, nameZh: essenceNameZh(name), type, tier,
  key: `${/Essence of (\w+)$/.exec(name)[1].toLowerCase()}-${tier}`,
  mods: mods.map(([sourceId, types]) => ({sourceId, types: [...types]})),
}));
export const essenceById = id => ESSENCES.find(e => e.id === id || e.key === id || e.name === id) || null;

export const OILS = [
  ['clear','清澈圣油'], ['sepia','深褐圣油'], ['amber','琥珀圣油'], ['verdant','翠绿圣油'],
  ['teal','青绿圣油'], ['azure','蔚蓝圣油'], ['indigo','靛蓝圣油'], ['violet','紫罗兰圣油'],
  ['crimson','绯红圣油'], ['black','漆黑圣油'], ['opalescent','蛋白石圣油'],
  ['silver','白银圣油'], ['golden','黄金圣油'],
].map(([id, name]) => ({id, name}));

// Full 3.19 anoint recipes: every notable with a recipe in the 3.19
// tree data (392 notables; jewel sockets have no recipe and cannot be
// anointed). Stats/desc come from the tree node itself, so anointing
// grants exactly that notable. Amulets and rings both take recipes.
export const ANOINT_RECIPES = Object.values(TREE_NODES)
  .filter(n => n.kind === 'notable' && ANOINT_OILS_319[n.pobId])
  .map(n => ({id:`anoint-${n.pobId}`, pobId:n.pobId, notable:n.name,
    pobName:n.pobName, oils:[...ANOINT_OILS_319[n.pobId]],
    stats:{...(n.stats || {})}, desc:n.description || n.name}))
  .sort((a, b) => a.notable.localeCompare(b.notable, 'zh'));

// Harvest quality enchants, full original set (14): 8 body armour +
// 6 weapon. Quality no longer increases defences/physical damage;
// instead each grants its channel per quality step. Costs are the
// original crystallised lifeforce amounts.
export const QUALITY_ENCHANTS = [
  {id:'life', slot:'body', name:'生命', per:2, stat:'maxHp', value:1, cost:{wild:3250}, desc:'每 2% 品质 +1 最大生命'},
  {id:'mana', slot:'body', name:'魔力', per:2, stat:'bonusMana', value:1, cost:{primal:3250}, desc:'每 2% 品质 +1 最大魔力'},
  {id:'strength', slot:'body', name:'力量', per:2, stat:'strength', value:1, cost:{wild:3250}, desc:'每 2% 品质 +1 力量'},
  {id:'dexterity', slot:'body', name:'敏捷', per:2, stat:'dexterity', value:1, cost:{vivid:3250}, desc:'每 2% 品质 +1 敏捷'},
  {id:'intelligence', slot:'body', name:'智慧', per:2, stat:'intelligence', value:1, cost:{primal:3250}, desc:'每 2% 品质 +1 智慧'},
  {id:'fire-resistance', slot:'body', name:'火焰抗性', per:2, stat:'fireResistance', value:.01, cost:{wild:3250}, desc:'每 2% 品质 +1% 火焰抗性'},
  {id:'cold-resistance', slot:'body', name:'冰霜抗性', per:2, stat:'coldResistance', value:.01, cost:{vivid:3250}, desc:'每 2% 品质 +1% 冰霜抗性'},
  {id:'lightning-resistance', slot:'body', name:'闪电抗性', per:2, stat:'lightningResistance', value:.01, cost:{primal:3250}, desc:'每 2% 品质 +1% 闪电抗性'},
  {id:'weapon-range', slot:'weapon', name:'武器范围', per:10, stat:'meleeRange', value:.1, cost:{wild:5000}, desc:'每 10% 品质 +0.1 米武器范围'},
  {id:'area', slot:'weapon', name:'范围效果', per:4, stat:'areaPct', value:.01, cost:{wild:5000}, desc:'每 4% 品质 +1% 范围效果'},
  {id:'accuracy', slot:'weapon', name:'命中值', per:2, stat:'accuracyPct', value:.01, cost:{vivid:5000}, desc:'每 2% 品质 +1% 命中值'},
  {id:'attack-speed', slot:'weapon', name:'攻击速度', per:8, stat:'attackSpeed', value:.01, cost:{vivid:5000}, desc:'每 8% 品质 +1% 攻击速度'},
  {id:'critical', slot:'weapon', name:'暴击几率', per:4, stat:'critChancePct', value:.01, cost:{primal:5000}, desc:'每 4% 品质 +1% 暴击几率'},
  {id:'elemental', slot:'weapon', name:'元素伤害', per:2, stat:'elementalDamagePct', value:.01, cost:{primal:5000}, desc:'每 2% 品质 +1% 元素伤害'},
];
export const qualityEnchantById = id => QUALITY_ENCHANTS.find(e => e.id === id) || null;

// tags are the PoB modifier tags the quality enhances (3.19): fertile
// covers life AND mana, tempering is 'defences' (not 'defence'),
// noxious is physical/chaos DAMAGE, turbulent is elemental DAMAGE
// (plain 'elemental'/'chaos' would also scale resistances).
export const CATALYSTS = [
  {id:'abrasive', name:'研磨催化剂', tag:'attack', tags:['attack'], label:'攻击词缀'},
  {id:'accelerating', name:'加速催化剂', tag:'speed', tags:['speed'], label:'速度词缀'},
  {id:'fertile', name:'丰饶催化剂', tag:'life', tags:['life','mana'], label:'生命与魔力词缀'},
  {id:'imbued', name:'灌注催化剂', tag:'caster', tags:['caster'], label:'施法词缀'},
  {id:'intrinsic', name:'内在催化剂', tag:'attribute', tags:['attribute'], label:'属性词缀'},
  {id:'noxious', name:'剧毒催化剂', tag:'physical_damage', tags:['physical_damage','chaos_damage'], label:'物理与混沌伤害词缀'},
  {id:'prismatic', name:'棱光催化剂', tag:'resistance', tags:['resistance'], label:'抗性词缀'},
  {id:'tempering', name:'回火催化剂', tag:'defences', tags:['defences'], label:'防御词缀'},
  {id:'turbulent', name:'湍流催化剂', tag:'elemental_damage', tags:['elemental_damage'], label:'元素伤害词缀'},
  {id:'unstable', name:'不稳定催化剂', tag:'critical', tags:['critical'], label:'暴击词缀'},
];
export const catalystById = id => CATALYSTS.find(c => c.id === id) || null;
// Catalyst quality only exists on rings/amulets in 3.19 (belts gained
// catalyst quality in a later version). A stored catalyst anywhere
// else neither settles nor displays.
export const catalystApplies = item =>
  Boolean(item?.catalyst?.quality > 0 && ['ring','ring1','ring2','amulet'].includes(item.slot));
// The modifier tags an item's catalyst quality enhances, resolved from
// the catalyst id (the stored single `tag` cannot express fertile /
// noxious). Empty when no catalyst quality applies.
export function catalystTags(item) {
  if (!catalystApplies(item)) return [];
  return catalystById(item.catalyst.id)?.tags || [item.catalyst.tag];
}
// Original enhancement rounding: the bonus is floored in the
// modifier's raw display units, i.e. value + floor(value * q / 100).
// Integer values therefore settle at floor(value * (1 + q / 100))
// (48% resistance at 20% quality -> 57, +1 gem level stays +1),
// while fractional values (0.4% leech) are never floored to zero.
export const catalystEnhancedValue = (value, quality) =>
  value + Math.floor(value * quality / 100);
export const CATALYST_QUALITY_CAP = 20;

export const LIFEFORCE_TYPES = [
  {id:'wild', name:'野生生命力'}, {id:'vivid', name:'鲜活生命力'}, {id:'primal', name:'原始生命力'},
];
// tag: params.tag must be one of these for the tagged crafts.
export const HARVEST_TAGS = ['fire','cold','lightning','chaos','physical','life',
  'defence','speed','critical','attack','caster','resistance'];
export const HARVEST_CRAFTS = [
  {id:'reforge', name:'重铸稀有装备（可指定标签保证一条）', cost:{wild:75}, tagged:'optional'},
  {id:'augment', name:'添加一条指定标签词缀', cost:{vivid:1500}, tagged:true},
  {id:'remove-add', name:'移除一条词缀并添加指定标签词缀', cost:{primal:1500}, tagged:true},
  {id:'reroll-values', name:'重随机全部词缀数值', cost:{wild:50, vivid:50}},
  {id:'fracture', name:'随机分裂一条词缀', cost:{primal:10000}},
  {id:'quality-enchant', name:'品质附魔（武器/胸甲全 14 种）', cost:{}},
  {id:'keep-prefixes', name:'重铸稀有装备（保留前缀）', cost:{vivid:100}},
  {id:'keep-suffixes', name:'重铸稀有装备（保留后缀）', cost:{vivid:100}},
];

export const BEAST_CRAFTS = [
  {id:'imprint', name:'为魔法装备制作印记', beastKind:'craicic-chimeral', beastName:'奇美拉'},
  {id:'split', name:'将装备一分为二', beastKind:'fenumal-plagued-arachnid', beastName:'瘟疫蛛母'},
  {id:'add-prefix-remove-suffix', name:'添加前缀并移除后缀', beastKind:'farric-wolf-alpha', beastName:'狼王'},
  {id:'add-suffix-remove-prefix', name:'添加后缀并移除前缀', beastKind:'farric-lynx-alpha', beastName:'猞猁王'},
  {id:'corrupt-quality-30', name:'腐化装备并提升品质至 30%', beastKind:'craicic-vassal', beastName:'蟹族仆从'},
];

export const METAMORPH_PARTS = [
  {id:'brain', name:'大脑'}, {id:'eye', name:'眼睛'}, {id:'heart', name:'心脏'},
  {id:'lung', name:'肺'}, {id:'liver', name:'肝脏'},
];

export const EXPEDITION_MERCHANTS = [
  {id:'tujen', name:'图恩', faction:'black-scythe', coin:'exotic-coinage', coinName:'异国货币'},
  {id:'gwennen', name:'格温宁', faction:'sun', coin:'astragali', coinName:'占卜骨'},
  {id:'rog', name:'罗格', faction:'broken-circle', coin:'scrap-metal', coinName:'废金属'},
  {id:'dannig', name:'丹尼格', faction:'order', coin:'burial-medallion', coinName:'陪葬徽章'},
];
export const EXPEDITION_ARTIFACTS = EXPEDITION_MERCHANTS.flatMap(m =>
  ['lesser','greater','grand','exceptional'].map(tier => ({
    id:`${tier}-${m.faction}`, merchant:m.id, tier,
    name:`${{lesser:'低阶', greater:'高阶', grand:'宏伟', exceptional:'卓越'}[tier]}${m.name}文物`,
  })));
// reward: {currency:{...}} and/or {artifacts:{...}} and/or {item:{...template}}
export const EXPEDITION_OFFERS = [
  {id:'tujen-chaos', merchant:'tujen', name:'混沌石 ×5', cost:{'greater-black-scythe':2}, reward:{currency:{chaos:5}}},
  {id:'tujen-exalt', merchant:'tujen', name:'崇高石 ×1', cost:{'exceptional-black-scythe':1, 'grand-black-scythe':2}, reward:{currency:{exalt:1}}},
  {id:'tujen-regal', merchant:'tujen', name:'富豪石 ×3', cost:{'lesser-black-scythe':4}, reward:{currency:{regal:3}}},
  {id:'gwennen-ring', merchant:'gwennen', name:'未鉴定稀有戒指', cost:{'greater-sun':1},
    reward:{item:{baseId:'Metadata/Items/Rings/Ring1', slot:'ring1', rarity:'rare', level:80, prefixes:[], suffixes:[]}}},
  {id:'gwennen-chaos', merchant:'gwennen', name:'混沌石 ×3', cost:{'lesser-sun':3}, reward:{currency:{chaos:3}}},
  {id:'rog-alchemy', merchant:'rog', name:'点金石 ×4', cost:{'lesser-broken-circle':3}, reward:{currency:{alchemy:4}}},
  {id:'rog-divine', merchant:'rog', name:'神圣石 ×1', cost:{'exceptional-broken-circle':1}, reward:{currency:{divine:1}}},
  {id:'dannig-exchange', merchant:'dannig', name:'文物兑换：高阶太阳文物', cost:{'greater-order':1}, reward:{artifacts:{'greater-sun':1}}},
  {id:'dannig-vaal', merchant:'dannig', name:'瓦尔宝珠 ×2', cost:{'grand-order':1}, reward:{currency:{vaal:2}}},
  {id:'tujen-ancient', merchant:'tujen', name:'远古石 ×1', cost:{'exceptional-black-scythe':2}, reward:{currency:{ancient:1}}},
  {id:'tujen-chaos-shard', merchant:'tujen', name:'混沌石碎片 ×10', cost:{'lesser-black-scythe':2}, reward:{currency:{'chaos-shard':10}}},
  {id:'gwennen-amulet', merchant:'gwennen', name:'未鉴定稀有项链', cost:{'greater-sun':1},
    reward:{item:{baseId:'Metadata/Items/Amulets/Amulet1', slot:'amulet', rarity:'rare', level:80, prefixes:[], suffixes:[]}}},
  {id:'gwennen-regal', merchant:'gwennen', name:'富豪石 ×2', cost:{'lesser-sun':4}, reward:{currency:{regal:2}}},
  {id:'rog-exalt', merchant:'rog', name:'崇高石 ×1', cost:{'exceptional-broken-circle':2}, reward:{currency:{exalt:1}}},
  {id:'rog-chaos', merchant:'rog', name:'混沌石 ×4', cost:{'greater-broken-circle':1}, reward:{currency:{chaos:4}}},
  {id:'dannig-logbook', merchant:'dannig', name:'探险日志 ×1', cost:{'grand-order':2}, reward:{materials:{'expedition-logbook':1}}},
  {id:'dannig-coin', merchant:'dannig', name:'异国货币 ×2', cost:{'greater-order':1}, reward:{coins:{'exotic-coinage':2}}},
];

// Opening an expedition logbook yields artifacts for every merchant
// faction and tier (lesser 4 / greater 2 / grand 2 / exceptional 1),
// plus reroll coins and chaos. Artifacts have no other source, so the
// logbook must cover all 16 kinds or merchant offers stay unbuyable.
export const EXPEDITION_LOGBOOK_REWARDS = Object.freeze([
  ...EXPEDITION_ARTIFACTS.map(a => Object.freeze({
    id: a.id,
    count: {lesser: 4, greater: 2, grand: 2, exceptional: 1}[a.tier],
  })),
  ...EXPEDITION_MERCHANTS.map(m => Object.freeze({id: m.coin, count: 2})),
  Object.freeze({id: 'chaos', count: 2}),
]);

export function createLeagueState(overrides = {}) {
  return {
    currency:{}, essences:{}, oils:{}, catalysts:{},
    lifeforce:{wild:0, vivid:0, primal:0},
    beasts:[], imprints:[], metamorphParts:[], metamorph:null,
    expeditionArtifacts:{}, expeditionCoins:{}, expeditionStock:{}, expeditionRerolls:{},
    materials:{}, disabledEncounters:[],
    inventory:[], ...overrides,
  };
}
export const leagueCatalog = () => ({
  panels:LEAGUE_PANELS, essences:ESSENCES, oils:OILS, anointRecipes:ANOINT_RECIPES,
  catalysts:CATALYSTS, harvestCrafts:HARVEST_CRAFTS, harvestTags:HARVEST_TAGS,
  beastCrafts:BEAST_CRAFTS, metamorphParts:METAMORPH_PARTS,
  expeditionMerchants:EXPEDITION_MERCHANTS, expeditionArtifacts:EXPEDITION_ARTIFACTS,
  expeditionOffers:EXPEDITION_OFFERS, doubleCorruptCost:{...DOUBLE_CORRUPT_COST},
});

// ------------------------------------------------------------------ helpers

const ok = (message, extra = {}) => ({ok:true, message, ...extra});
const isCount = n => Number.isSafeInteger(n) && n >= 0;
function rngOf(params) {
  const rng = typeof params?.rng === 'function' ? params.rng : Math.random;
  return () => Math.min(.999999999, Math.max(0, rng()));
}
function resolveItem(state, params) {
  if (params?.item && typeof params.item === 'object') return params.item;
  if (params?.itemId !== undefined)
    return (state.inventory || []).find(item => item.id === params.itemId) || null;
  return null;
}
const affixesOf = item => [...(item.prefixes || []), ...(item.suffixes || [])];
function itemError(item, {rarities, jewellery = false} = {}) {
  if (!item) return '请选择装备。';
  if (!Array.isArray(item.prefixes) || !Array.isArray(item.suffixes)) return '装备数据无效。';
  if (rarities && !rarities.includes(item.rarity)) return `仅限${rarities.join('/')}装备。`;
  if (jewellery && !['ring','ring1','ring2','amulet'].includes(item.slot))
    return '催化剂仅限戒指或项链。';
  if (item.corrupted) return '已腐化装备不可用。';
  if (item.mirrored) return '镜像装备不可用。';
  if (item.protected) return '受保护装备不可用。';
  return '';
}
// Can `map` pay `cost` ({key:n})? Pure check, no mutation.
const canPay = (map, cost) => Object.entries(cost)
  .every(([key, n]) => isCount(map?.[key] ?? 0) && (map?.[key] ?? 0) >= n);
function pay(map, cost) { for (const [key, n] of Object.entries(cost)) map[key] -= n; }
function grant(map, gains) {
  for (const [key, n] of Object.entries(gains || {})) map[key] = (map[key] || 0) + n;
}
// Replace item's fields with the worked-on clone, keeping object identity
// (inventory and callers may hold the reference). A crafted item is no
// longer an untouched drop: clear the drop marker so the loot-filter
// catch-up sweep never sells league-crafted gear (essence/harvest/
// beast/restore all commit through here).
function commit(item, clone) {
  clone.drop = false;
  for (const key of Object.keys(item)) delete item[key];
  Object.assign(item, clone);
}
const usedGroups = item => new Set(affixesOf(item)
  .flatMap(a => [a.group, ...(a.modifierGroups || [])]).filter(Boolean));
function rollTagged(item, side, tag, rng) {
  const pool = pobModsForItem(item, side, usedGroups(item))
    .filter(def => (def.tags || []).includes(tag));
  if (!pool.length) return null;
  let roll = rng() * pool.reduce((sum, def) => sum + def.weight, 0);
  const def = pool.find(d => (roll -= d.weight) < 0) || pool.at(-1);
  return makePobMod(item, def.id, rng);
}
const inventoryFull = state => Number.isSafeInteger(state.inventoryCapacity) &&
  (state.inventory || []).length >= state.inventoryCapacity;

// ------------------------------------------------------------------ essence

// Reroll a normal/magic/rare item into a rare with the essence's
// guaranteed mod for its base type, filled to 4-6 affixes from the
// ordinary explicit pool. Fractured items are refused (reroll would
// destroy the fractured mod).
export function essenceCraft(state, params = {}) {
  const essence = essenceById(params.essenceId);
  if (!essence) return fail('请选择有效的精华。');
  const item = resolveItem(state, params);
  const error = itemError(item, {rarities:['normal','magic','rare']});
  if (error) return fail(error);
  if (affixesOf(item).some(a => a.fractured)) return fail('带分裂词缀的装备不能用精华重铸。');
  const stockKey = [essence.key, essence.id].find(key => (state.essences?.[key] ?? 0) >= 1);
  if (!stockKey) return fail(`缺少${essence.nameZh}。`);
  const rng = rngOf(params);
  const clone = structuredClone(item);
  const guaranteed = pobSpecialModsForItem(clone, 'essence')
    .find(def => def.essenceId === essence.id);
  const mod = guaranteed && makePobMod(clone, guaranteed.id, rng);
  if (!mod) return fail(`${essence.nameZh}对这件装备（基底/物等）没有保证词缀。`);
  clone.rarity = 'rare';
  clone.prefixes = []; clone.suffixes = [];
  clone[guaranteed.side].push(mod);
  const total = 4 + Math.floor(rng() * 3); // 4-6 affixes
  while (affixesOf(clone).length < total) {
    const sides = ['prefixes','suffixes'].filter(side => clone[side].length < 3);
    if (!sides.length) break;
    const side = sides[Math.floor(rng() * sides.length)];
    const filler = rollPobMod(clone, side, rng, usedGroups(clone));
    if (!filler) break;
    clone[side].push(filler);
  }
  state.essences[stockKey] -= 1;
  commit(item, clone);
  return ok(`${essence.nameZh}重铸完成，保证词缀已加入。`, {item, essence, affix:mod});
}

// Essence stash tab Upgrade button (official): 3 essences of the same
// type and tier -> 1 of the next tier, up to Deafening (tier 7).
// Special tier-8 essences cannot be upgraded.
export function essenceUpgrade(state, params = {}) {
  const essence = essenceById(params.essenceId);
  if (!essence) return fail('请选择要升级的精华。');
  if (essence.tier >= 7)
    return fail(`${essence.nameZh}已是最高阶，不能再升级。`);
  const next = ESSENCES.find(e => e.type === essence.type
    && e.tier === essence.tier + 1);
  if (!next) return fail(`${essence.nameZh}没有下一阶。`);
  state.essences ??= {};
  const have = (state.essences[essence.key] || 0)
    + (state.essences[essence.id] || 0);
  if (have < 3)
    return fail(`升级需要 3 枚${essence.nameZh}（持有 ${have}）。`);
  let need = 3;
  for (const key of [essence.key, essence.id]) {
    const take = Math.min(need, state.essences[key] || 0);
    if (take) { state.essences[key] -= take; need -= take; }
    if (!need) break;
  }
  state.essences[next.key] = (state.essences[next.key] || 0) + 1;
  return ok(`精华升级：3 枚${essence.nameZh}合成 1 枚${next.nameZh}。`,
    {essence, next});
}

// Blight stash tab Upgrade button (official): 3 oils of one kind ->
// 1 of the next kind, up to Golden Oil.
export function oilUpgrade(state, params = {}) {
  const idx = OILS.findIndex(o => o.id === params.oilId);
  if (idx < 0) return fail('请选择要升级的圣油。');
  if (idx >= OILS.length - 1)
    return fail(`${OILS[idx].name}已是最高阶，不能再升级。`);
  state.oils ??= {};
  const have = state.oils[OILS[idx].id] || 0;
  if (have < 3)
    return fail(`升级需要 3 瓶${OILS[idx].name}（持有 ${have}）。`);
  state.oils[OILS[idx].id] -= 3;
  state.oils[OILS[idx + 1].id] = (state.oils[OILS[idx + 1].id] || 0) + 1;
  return ok(`圣油升级：3 瓶${OILS[idx].name}合成 1 瓶${OILS[idx + 1].name}。`,
    {oil: OILS[idx], next: OILS[idx + 1]});
}

// ------------------------------------------------------------------- anoint

export function anoint(state, params = {}) {
  const recipe = ANOINT_RECIPES.find(r => r.id === params.recipeId || r.notable === params.notable);
  if (!recipe) return fail('请选择有效的涂油配方。');
  const item = resolveItem(state, params);
  const error = itemError(item);
  if (error) return fail(error);
  if (!['ring','ring1','ring2','amulet'].includes(item.slot)) return fail('仅限项链或戒指涂油。');
  const cost = {};
  for (const oil of recipe.oils) cost[oil] = (cost[oil] || 0) + 1;
  if (!canPay(state.oils, cost)) return fail('圣油不足。');
  pay(state.oils, cost);
  const replaced = item.anointment?.notable;
  item.drop = false; // 涂油算动过，过滤器补卖不再碰
  item.anointment = {recipeId:recipe.id, notable:recipe.notable, oils:[...recipe.oils], stats:{...recipe.stats}, desc:recipe.desc};
  return ok(`已涂油「${recipe.notable}」${replaced ? `，替换原「${replaced}」` : ''}。`,
    {item, recipe});
}

// ----------------------------------------------------------------- catalyst

// 3.19 quality gain is by rarity, not item level (the item-level
// formula is the 3.25 rework): normal +5, magic +2, rare/unique +1,
// capped at 20. Switching catalyst type restarts quality from 0.
export function applyCatalyst(state, params = {}) {
  const catalyst = CATALYSTS.find(c => c.id === params.catalystId);
  if (!catalyst) return fail('请选择有效的催化剂。');
  const item = resolveItem(state, params);
  const error = itemError(item, {jewellery:true});
  if (error) return fail(error);
  if (!canPay(state.catalysts, {[catalyst.id]:1})) return fail(`缺少${catalyst.name}。`);
  const same = item.catalyst?.id === catalyst.id;
  if (same && item.catalyst.quality >= CATALYST_QUALITY_CAP)
    return fail(`催化品质已达上限 ${CATALYST_QUALITY_CAP}%。`);
  const gain = item.rarity === 'normal' ? 5 : item.rarity === 'magic' ? 2 : 1;
  state.catalysts[catalyst.id] -= 1;
  item.drop = false; // 催化算动过，过滤器补卖不再碰
  item.catalyst = {id:catalyst.id, tag:catalyst.tag,
    quality: Math.min(CATALYST_QUALITY_CAP, (same ? item.catalyst.quality : 0) + gain)};
  return ok(`${catalyst.name}：${catalyst.label}品质 ${item.catalyst.quality}%。`,
    {item, catalyst});
}
// Nominal multiplier for affix values carrying `tag`. Settlement and
// display do NOT use this float directly: they enhance each raw value
// with catalystEnhancedValue so the floored result matches the
// tooltip exactly.
export const catalystMultiplier = (item, tag) =>
  catalystTags(item).includes(tag) ? 1 + item.catalyst.quality / 100 : 1;

// ------------------------------------------------------------------ harvest

export function harvestCraft(state, params = {}) {
  const craft = HARVEST_CRAFTS.find(c => c.id === params.craftId);
  if (!craft) return fail('请选择有效的庄园工艺。');
  const item = resolveItem(state, params);
  const error = itemError(item, {rarities:['rare']});
  if (error) return fail(error);
  const tag = params.tag;
  if ((craft.tagged === true || tag !== undefined) && !HARVEST_TAGS.includes(tag))
    return fail(`请选择标签：${HARVEST_TAGS.join('、')}。`);
  const qualityEnchant = craft.id === 'quality-enchant'
    ? qualityEnchantById(params.qualityType) : null;
  if (craft.id === 'quality-enchant' && !qualityEnchant)
    return fail('请选择品质附魔类型。');
  const cost = qualityEnchant ? qualityEnchant.cost : craft.cost;
  if (!canPay(state.lifeforce, cost)) return fail('生命力不足。');
  const rng = rngOf(params);
  const clone = structuredClone(item);
  const openSide = () => ['prefixes','suffixes'].find(side => clone[side].length < 3);
  const removeRandom = () => {
    const choices = affixesOf(clone).filter(a => !a.fractured);
    if (!choices.length) return null;
    const chosen = choices[Math.floor(rng() * choices.length)];
    const side = clone.prefixes.includes(chosen) ? 'prefixes' : 'suffixes';
    clone[side].splice(clone[side].indexOf(chosen), 1);
    return chosen;
  };

  if (craft.id === 'reforge') {
    const kept = affixesOf(clone).filter(a => a.fractured);
    const count = Math.max(4, affixesOf(clone).length);
    clone.prefixes = kept.filter(a => item.prefixes.includes(a));
    clone.suffixes = kept.filter(a => item.suffixes.includes(a));
    if (tag) {
      const side = openSide();
      const mod = side && rollTagged(clone, side, tag, rng);
      if (!mod) return fail(`该基底/物等没有可保证的「${tag}」词缀。`);
      clone[side].push(mod);
    }
    while (affixesOf(clone).length < count) {
      const sides = ['prefixes','suffixes'].filter(side => clone[side].length < 3);
      if (!sides.length) break;
      const side = sides[Math.floor(rng() * sides.length)];
      const filler = rollPobMod(clone, side, rng, usedGroups(clone));
      if (!filler) break;
      clone[side].push(filler);
    }
  } else if (craft.id === 'augment') {
    const side = openSide();
    if (!side) return fail('词缀已满，无法添加。');
    const mod = rollTagged(clone, side, tag, rng);
    if (!mod) return fail(`该基底/物等没有可添加的「${tag}」词缀。`);
    clone[side].push(mod);
  } else if (craft.id === 'remove-add') {
    if (!removeRandom()) return fail('没有可移除的非分裂词缀。');
    const side = openSide();
    const mod = side && rollTagged(clone, side, tag, rng);
    if (!mod) return fail(`该基底/物等没有可添加的「${tag}」词缀。`);
    clone[side].push(mod);
  } else if (craft.id === 'reroll-values') {
    for (const side of ['prefixes','suffixes'])
      clone[side] = clone[side].map(a => a.fractured ? a : rerollPobMod(clone, a, rng) || a);
  } else if (craft.id === 'fracture') {
    if (affixesOf(clone).length < 4) return fail('分裂需要至少 4 条词缀。');
    if (affixesOf(clone).some(a => a.fractured)) return fail('已有分裂词缀。');
    const choices = affixesOf(clone);
    choices[Math.floor(rng() * choices.length)].fractured = true;
  } else if (craft.id === 'keep-prefixes' || craft.id === 'keep-suffixes') {
    const keep = craft.id === 'keep-prefixes' ? 'prefixes' : 'suffixes';
    const other = keep === 'prefixes' ? 'suffixes' : 'prefixes';
    const kept = clone[other].filter(a => a.fractured);
    const target = Math.max(1, clone[other].length);
    clone[other] = kept;
    while (clone[other].length < target) {
      const mod = rollPobMod(clone, other, rng, usedGroups(clone));
      if (!mod) break;
      clone[other].push(mod);
    }
  } else if (craft.id === 'quality-enchant') {
    const wantSlot = qualityEnchant.slot === 'weapon' ? 'weapon' : 'body';
    if (clone.slot !== wantSlot)
      return fail(qualityEnchant.slot === 'weapon'
        ? '该品质附魔只能用于武器。' : '该品质附魔只能用于胸甲。');
    if (clone.qualityEnchant?.type === qualityEnchant.id)
      return fail('已有相同的品质附魔。');
    clone.qualityEnchant = {type:qualityEnchant.id};
  }
  pay(state.lifeforce, cost);
  commit(item, clone);
  return ok(`庄园工艺完成：${craft.name}。`, {item, craft});
}

// -------------------------------------------------------------------- beast

export function beastCraft(state, params = {}) {
  const craft = BEAST_CRAFTS.find(c => c.id === params.craftId);
  if (!craft) return fail('请选择有效的野兽工艺。');
  const item = resolveItem(state, params);
  const error = itemError(item);
  if (error) return fail(error);
  // Generic quality does nothing on jewellery/belts (their quality is
  // catalyst-typed or absent), so the 30% corrupt recipe refuses them
  // instead of stamping a misleading +30% that never settles.
  if (craft.id === 'corrupt-quality-30' &&
      (['ring','ring1','ring2','amulet','belt'].includes(item.slot) ||
       baseDefinition(item)?.type === 'Quiver'))
    return fail('腐化品质仅限武器或防具，首饰、腰带与箭袋没有通用品质。');
  const beasts = state.beasts || [];
  const beast = params.beastId !== undefined
    ? beasts.find(b => b.id === params.beastId)
    : beasts.find(b => b.kind === craft.beastKind);
  if (!beast || beast.kind !== craft.beastKind)
    return fail(`需要一只${craft.beastName}（${craft.beastKind}）。`);
  if (Number.isFinite(beast.level) && Number.isFinite(item.level) && beast.level < item.level)
    return fail('野兽等级低于装备物等。');
  const rng = rngOf(params);
  const clone = structuredClone(item);
  let extra = {};

  if (craft.id === 'imprint') {
    if (item.rarity !== 'magic') return fail('印记仅限魔法装备。');
    const imprint = {id:entityId(params,'imprint'), itemId:item.id, item:structuredClone(item)};
    (state.imprints ??= []).push(imprint);
    item.drop = false; // 花野兽做印记算动过，过滤器补卖不再碰
    extra = {imprint};
  } else if (craft.id === 'split') {
    if (!['magic','rare'].includes(item.rarity)) return fail('分裂仅限魔法或稀有装备。');
    if (item.split) return fail('已分裂装备不能再次分裂。');
    if (affixesOf(item).length < 2) return fail('至少需要 2 条词缀才能分裂。');
    if (!Array.isArray(state.inventory) || !state.inventory.includes(item))
      return fail('分裂需要装备在行囊中。');
    if (inventoryFull(state)) return fail('行囊已满。');
    const copy = structuredClone(item);
    copy.id = entityId(params,'item');
    delete copy.pos;
    if (copy.sockets) copy.sockets.gemIds.fill(null);
    if (Array.isArray(copy.abyssJewels)) copy.abyssJewels = copy.abyssJewels.map(() => null);
    for (const side of ['prefixes','suffixes']) {
      copy[side] = clone[side].filter((_, i) => i % 2 === 1);
      clone[side] = clone[side].filter((_, i) => i % 2 === 0);
    }
    clone.split = true; copy.split = true;
    copy.drop = false; // 分裂副本是打造产物，不是未动过的掉落
    commit(item, clone);
    state.inventory.push(copy);
    extra = {copy};
  } else if (craft.id === 'add-prefix-remove-suffix' || craft.id === 'add-suffix-remove-prefix') {
    if (item.rarity !== 'rare') return fail('仅限稀有装备。');
    const addSide = craft.id === 'add-prefix-remove-suffix' ? 'prefixes' : 'suffixes';
    const removeSide = addSide === 'prefixes' ? 'suffixes' : 'prefixes';
    if (clone[addSide].length >= 3) return fail('目标侧词缀已满。');
    const removable = clone[removeSide].filter(a => !a.fractured);
    if (!removable.length) return fail('没有可移除的非分裂词缀。');
    const chosen = removable[Math.floor(rng() * removable.length)];
    clone[removeSide].splice(clone[removeSide].indexOf(chosen), 1);
    const mod = rollPobMod(clone, addSide, rng, usedGroups(clone));
    if (!mod) return fail('该基底/物等没有可添加的词缀。');
    clone[addSide].push(mod);
    commit(item, clone);
    extra = {affix:mod, removed:chosen};
  } else if (craft.id === 'corrupt-quality-30') {
    clone.quality = 30;
    clone.corrupted = true;
    commit(item, clone);
  }
  state.beasts.splice(state.beasts.indexOf(beast), 1);
  return ok(`野兽工艺完成：${craft.name}。`, {item, craft, beast, ...extra});
}

// Spend a stored imprint to restore the item to its imprinted state
// (the item keeps its current id).
export function restoreImprint(state, params = {}) {
  const item = resolveItem(state, params);
  if (!item) return fail('请选择装备。');
  const imprints = state.imprints || [];
  const imprint = params.imprintId !== undefined
    ? imprints.find(i => i.id === params.imprintId)
    : imprints.find(i => i.itemId === item.id);
  if (!imprint) return fail('没有可用的印记。');
  if (imprint.itemId !== item.id)
    return fail('印记只能恢复制作印记的那件装备，不能跨装备使用。');
  const restored = structuredClone(imprint.item);
  restored.id = item.id;
  // Socketed gems/abyss jewels are physical items, not imprint state:
  // keep the references currently in the item, never resurrect the
  // snapshot's (those gems may have moved since the imprint was made).
  if (restored.sockets && item.sockets?.gemIds?.length === restored.sockets.gemIds.length)
    restored.sockets.gemIds = [...item.sockets.gemIds];
  else if (restored.sockets) restored.sockets.gemIds.fill(null);
  if (Array.isArray(restored.abyssJewels) && item.abyssJewels?.length === restored.abyssJewels.length)
    restored.abyssJewels = [...item.abyssJewels];
  else if (Array.isArray(restored.abyssJewels))
    restored.abyssJewels = restored.abyssJewels.map(() => null);
  commit(item, restored);
  state.imprints.splice(state.imprints.indexOf(imprint), 1);
  return ok('已用印记恢复装备。', {item, imprint});
}

// ---------------------------------------------------------------- metamorph

const partModText = mod => typeof mod === 'string' ? mod : mod?.text || mod?.id || '';
// Assemble one organ of each kind into an encounter stored on
// state.metamorph. params.partIds picks exact parts; otherwise the
// highest-level part of each kind is used.
export function assembleMetamorph(state, params = {}) {
  if (state.metamorph) return fail('已有未领取的 metamorph，先领取奖励。');
  const parts = state.metamorphParts || [];
  let chosen;
  if (params.partIds !== undefined) {
    if (!Array.isArray(params.partIds) || params.partIds.length !== METAMORPH_PARTS.length)
      return fail('需要大脑、眼睛、心脏、肺、肝脏各一件。');
    chosen = params.partIds.map(id => parts.find(p => p.id === id));
    if (chosen.some(p => !p) || new Set(chosen).size !== chosen.length)
      return fail('部件无效或重复。');
  } else {
    chosen = METAMORPH_PARTS.map(({id}) => parts.filter(p => p.part === id)
      .sort((a, b) => (b.level || 0) - (a.level || 0))[0]);
    if (chosen.some(p => !p)) return fail('需要大脑、眼睛、心脏、肺、肝脏各一件。');
  }
  if (new Set(chosen.map(p => p.part)).size !== METAMORPH_PARTS.length)
    return fail('需要大脑、眼睛、心脏、肺、肝脏各一件。');
  const mods = [...new Set(chosen.flatMap(p => (p.mods || []).map(partModText)).filter(Boolean))];
  const level = Math.round(chosen.reduce((sum, p) => sum + (p.level || 0), 0) / chosen.length);
  for (const part of chosen) state.metamorphParts.splice(state.metamorphParts.indexOf(part), 1);
  state.metamorph = {
    level, partIds: chosen.map(p => p.id), mods,
    reward: {chaos: 2 + mods.length, ...(mods.length >= 5 ? {regal:1} : {})},
  };
  return ok(`metamorph 组装完成（${level} 级，${mods.length} 条词缀）。`,
    {metamorph: state.metamorph});
}
export function claimMetamorph(state, params = {}) {
  if (!state.metamorph) return fail('没有可领取的 metamorph。');
  const rng = rngOf(params);
  const reward = {...state.metamorph.reward};
  if (rng() < .25) reward.vaal = (reward.vaal || 0) + 1; // lucky bonus
  grant(state.currency ??= {}, reward);
  const metamorph = state.metamorph;
  state.metamorph = null;
  return ok('metamorph 奖励已领取。', {metamorph, reward});
}

// --------------------------------------------------------------- expedition

const REROLL_PRICE_FACTORS = [1, 1.25, .85, 1.1];
export function expeditionOfferPrice(state, offer) {
  const factor = REROLL_PRICE_FACTORS[(state.expeditionRerolls?.[offer.merchant] || 0) % 4];
  return Object.fromEntries(Object.entries(offer.cost)
    .map(([key, n]) => [key, Math.max(1, Math.ceil(n * factor))]));
}
export const expeditionStockOf = (state, offerId) => state.expeditionStock?.[offerId] ?? 1;

export function expeditionBuy(state, params = {}) {
  const offer = EXPEDITION_OFFERS.find(o => o.id === params.offerId);
  if (!offer) return fail('请选择有效的商人货物。');
  if (expeditionStockOf(state, offer.id) < 1) return fail('该货物已售罄，刷新商人后再来。');
  const price = expeditionOfferPrice(state, offer);
  if (!canPay(state.expeditionArtifacts, price)) return fail('文物不足。');
  if (offer.reward.item && inventoryFull(state)) return fail('行囊已满。');
  pay(state.expeditionArtifacts, price);
  (state.expeditionStock ??= {})[offer.id] = expeditionStockOf(state, offer.id) - 1;
  grant(state.currency ??= {}, offer.reward.currency);
  grant(state.expeditionArtifacts, offer.reward.artifacts);
  grant(state.materials ??= {}, offer.reward.materials);
  grant(state.expeditionCoins ??= {}, offer.reward.coins);
  let item = null;
  if (offer.reward.item) {
    item = {...structuredClone(offer.reward.item), id:entityId(params,'item')};
    (state.inventory ??= []).push(item);
  }
  return ok(`已购买「${offer.name}」。`, {offer, price, item});
}
// Rerolling restocks that merchant's offers and rotates its prices.
export function expeditionReroll(state, params = {}) {
  const merchant = EXPEDITION_MERCHANTS.find(m => m.id === params.merchantId);
  if (!merchant) return fail('请选择有效的商人。');
  if (!canPay(state.expeditionCoins, {[merchant.coin]:1}))
    return fail(`缺少${merchant.coinName}。`);
  state.expeditionCoins[merchant.coin] -= 1;
  (state.expeditionRerolls ??= {})[merchant.id] =
    (state.expeditionRerolls[merchant.id] || 0) + 1;
  for (const offer of EXPEDITION_OFFERS.filter(o => o.merchant === merchant.id))
    (state.expeditionStock ??= {})[offer.id] = 1;
  return ok(`${merchant.name}的货物已刷新。`, {merchant});
}

// ---------------------------------------------------------------- dispatcher

const ACTIONS = {
  'essence': essenceCraft, 'essence-upgrade': essenceUpgrade,
  'anoint': anoint, 'oil-upgrade': oilUpgrade, 'harvest': harvestCraft,
  'beast': beastCraft, 'restore-imprint': restoreImprint,
  'metamorph-assemble': assembleMetamorph, 'metamorph-claim': claimMetamorph,
  'expedition-buy': expeditionBuy, 'expedition-reroll': expeditionReroll,
  'catalyst': applyCatalyst,
};
export const LEAGUE_ACTIONS = Object.keys(ACTIONS);
export function leagueAction(state, action, params = {}) {
  const fn = ACTIONS[action];
  return fn ? fn(state, params) : fail(`未知的面板操作：${action}`);
}

// ------------------------------------------------------- single inventory
// Materials live ONLY in the league stock (essences/oils/catalysts/
// lifeforce/beasts/metamorphParts/expedition*/materials). Drops, encounter
// rewards and merchant rewards all credit through grantLeagueMaterial;
// panels spend from the same stock. There is no parallel currency account
// for these families.
export const OIL_CURRENCY_IDS = {
  'clear-oil':'clear','sepia-oil':'sepia','amber-oil':'amber',
  'verdant-oil':'verdant','teal-oil':'teal','azure-oil':'azure',
  'indigo-oil':'indigo','violet-oil':'violet','crimson-oil':'crimson',
  'black-oil':'black','opal-oil':'opalescent','silver-oil':'silver',
  'golden-oil':'golden',
};
export const MATERIAL_IDS = ['delirium-orb','timeless-map','expedition-logbook',
  'legion-emblem','incubator'];
export const MATERIAL_NAMES = {'delirium-orb':'谵妄宝珠','timeless-map':'永恒地图',
  'expedition-logbook':'探险日志','legion-emblem':'军团徽章','incubator':'孵化器'};
// Essence tier available at an area level (3.19-ish bands): low areas only
// drop low tiers; the special tier-8 essences stay rare at high level.
export function rollEssenceKey(level, rng = Math.random) {
  const maxTier = level >= 68 ? 7 : level >= 55 ? 6 : level >= 40 ? 5
    : level >= 28 ? 4 : level >= 18 ? 3 : level >= 10 ? 2 : 1;
  // Special tier-8 essences (Hysteria/Insanity/Horror/Delirium) join the
  // pool at map level with a low flat weight (doubled at 83+), so the
  // four special stash cells have a real source; below 68 they never roll.
  const pool = ESSENCES.filter(e => e.tier <= maxTier || (level >= 68 && e.tier === 8));
  // Weight higher tiers up as level rises, but never only the top tier.
  const weights = pool.map(e => e.tier === 8 ? (level >= 83 ? 2 : 1)
    : 1 + Math.max(0, e.tier - (maxTier - 2)) * 2);
  let roll = rng() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) { roll -= weights[i]; if (roll < 0) return pool[i].key; }
  return pool.at(-1).key;
}
// Credit `count` of drop id `id` into the league stock. Returns the
// Chinese label actually credited (specific essence/oil/catalyst/beast/
// organ), or null when `id` is not a league material (plain currency).
export function grantLeagueMaterial(league, id, count = 1, rng = Math.random, level = 68, uid = null) {
  if (!league || !Number.isSafeInteger(count) || count <= 0) return null;
  league.essences ??= {}; league.oils ??= {}; league.catalysts ??= {};
  league.lifeforce ??= {wild:0, vivid:0, primal:0};
  league.beasts ??= []; league.metamorphParts ??= [];
  league.expeditionArtifacts ??= {}; league.expeditionCoins ??= {};
  league.materials ??= {};
  if (id === 'essence') {
    const labels = [];
    for (let i = 0; i < count; i++) {
      const key = rollEssenceKey(level, rng);
      league.essences[key] = (league.essences[key] || 0) + 1;
      labels.push(essenceById(key).nameZh);
    }
    return labels.join('、');
  }
  const essence = essenceById(id);
  if (essence && (id === essence.key || id === essence.id)) {
    league.essences[essence.key] = (league.essences[essence.key] || 0) + count;
    return essence.nameZh;
  }
  if (OIL_CURRENCY_IDS[id] || OILS.some(o => o.id === id)) {
    const oilId = OIL_CURRENCY_IDS[id] || id;
    league.oils[oilId] = (league.oils[oilId] || 0) + count;
    return OILS.find(o => o.id === oilId).name;
  }
  if (id === 'catalyst' || CATALYSTS.some(c => c.id === id)) {
    const labels = [];
    for (let i = 0; i < count; i++) {
      const c = id === 'catalyst' ? CATALYSTS[Math.floor(rng() * CATALYSTS.length)]
        : CATALYSTS.find(x => x.id === id);
      league.catalysts[c.id] = (league.catalysts[c.id] || 0) + 1;
      labels.push(c.name);
    }
    return labels.join('、');
  }
  if (id === 'harvest-seed' || LIFEFORCE_TYPES.some(t => t.id === id)) {
    const labels = [];
    for (let i = 0; i < count; i++) {
      const t = id === 'harvest-seed'
        ? LIFEFORCE_TYPES[Math.floor(rng() * LIFEFORCE_TYPES.length)]
        : LIFEFORCE_TYPES.find(x => x.id === id);
      const amount = 25 + Math.floor(rng() * 50);
      league.lifeforce[t.id] = (league.lifeforce[t.id] || 0) + amount;
      labels.push(`${t.name} +${amount}`);
    }
    return labels.join('、');
  }
  if (id === 'beast' || BEAST_CRAFTS.some(c => c.beastKind === id)) {
    const labels = [];
    for (let i = 0; i < count; i++) {
      const craft = id === 'beast'
        ? BEAST_CRAFTS[Math.floor(rng() * BEAST_CRAFTS.length)]
        : BEAST_CRAFTS.find(c => c.beastKind === id);
      league.beasts.push({id:typeof uid==='function'?uid('beast'):freshEntityId('beast'),
        kind:craft.beastKind, name:craft.beastName, level});
      labels.push(craft.beastName);
    }
    return labels.join('、');
  }
  if (id === 'metamorph-organ' || METAMORPH_PARTS.some(p => p.id === id)) {
    const labels = [];
    for (let i = 0; i < count; i++) {
      const part = id === 'metamorph-organ'
        ? METAMORPH_PARTS[Math.floor(rng() * METAMORPH_PARTS.length)]
        : METAMORPH_PARTS.find(p => p.id === id);
      league.metamorphParts.push({id:typeof uid==='function'?uid('organ'):freshEntityId('organ'),
        part:part.id, level, mods:[]});
      labels.push(`化身${part.name}`);
    }
    return labels.join('、');
  }
  if (EXPEDITION_ARTIFACTS.some(a => a.id === id)) {
    league.expeditionArtifacts[id] = (league.expeditionArtifacts[id] || 0) + count;
    return EXPEDITION_ARTIFACTS.find(a => a.id === id).name;
  }
  if (EXPEDITION_MERCHANTS.some(m => m.coin === id)) {
    league.expeditionCoins[id] = (league.expeditionCoins[id] || 0) + count;
    return EXPEDITION_MERCHANTS.find(m => m.coin === id).coinName;
  }
  if (MATERIAL_IDS.includes(id)) {
    league.materials[id] = (league.materials[id] || 0) + count;
    return MATERIAL_NAMES[id];
  }
  return null;
}
export const isLeagueMaterialId = id => id === 'essence' || id === 'catalyst'
  || id === 'harvest-seed' || id === 'beast' || id === 'metamorph-organ'
  || !!OIL_CURRENCY_IDS[id] || MATERIAL_IDS.includes(id)
  || EXPEDITION_ARTIFACTS.some(a => a.id === id)
  || EXPEDITION_MERCHANTS.some(m => m.coin === id);

// Guaranteed-mod preview for an essence on a target item (Chinese line),
// or null when the essence has no guaranteed mod for that base/ilvl.
export function essenceGuaranteedText(essenceId, item) {
  const essence = essenceById(essenceId);
  if (!essence || !item) return null;
  const def = pobSpecialModsForItem(item, 'essence')
    .find(d => d.essenceId === essence.id);
  if (!def) return null;
  const mod = makePobMod(item, def.id, () => .5);
  return mod ? pobModText(mod) : null;
}

// Validate/normalize a save-loaded league stock. Unknown keys are dropped
// (aliases cleaned), counts must be non-negative integers, entity lists
// are shape-checked. Throws Error with a Chinese message on bad data.
export function normalizeLeagueState(raw) {
  const fail = () => { throw Error('赛季材料库存无效。'); };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) fail();
  const out = createLeagueState();
  const counts = (value, allowed) => {
    if (value === undefined) return {};
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail();
    const map = {};
    for (const [key, n] of Object.entries(value)) {
      if (!allowed.has(key)) continue; // alias/unknown key: clean, don't keep
      if (!Number.isSafeInteger(n) || n < 0 || n > 1e9) fail();
      if (n > 0) map[key] = n;
    }
    return map;
  };
  out.essences = counts(raw.essences, new Set(ESSENCES.map(e => e.key)));
  out.oils = counts(raw.oils, new Set(OILS.map(o => o.id)));
  out.catalysts = counts(raw.catalysts, new Set(CATALYSTS.map(c => c.id)));
  out.lifeforce = {wild:0, vivid:0, primal:0,
    ...counts(raw.lifeforce, new Set(LIFEFORCE_TYPES.map(t => t.id)))};
  out.expeditionArtifacts = counts(raw.expeditionArtifacts,
    new Set(EXPEDITION_ARTIFACTS.map(a => a.id)));
  out.expeditionCoins = counts(raw.expeditionCoins,
    new Set(EXPEDITION_MERCHANTS.map(m => m.coin)));
  out.materials = counts(raw.materials, new Set(MATERIAL_IDS));
  out.expeditionStock = counts(raw.expeditionStock,
    new Set(EXPEDITION_OFFERS.map(o => o.id)));
  out.expeditionRerolls = counts(raw.expeditionRerolls,
    new Set(EXPEDITION_MERCHANTS.map(m => m.id)));
  const list = (value, check) => {
    if (value === undefined) return [];
    if (!Array.isArray(value) || value.length > 512) fail();
    for (const entry of value) if (!check(entry)) fail();
    return structuredClone(value);
  };
  out.beasts = list(raw.beasts, b => b && typeof b.id === 'string'
    && BEAST_CRAFTS.some(c => c.beastKind === b.kind)
    && Number.isInteger(b.level) && b.level >= 1 && b.level <= 100);
  out.metamorphParts = list(raw.metamorphParts, p => p && typeof p.id === 'string'
    && METAMORPH_PARTS.some(x => x.id === p.part)
    && Number.isInteger(p.level) && p.level >= 1 && p.level <= 100
    && Array.isArray(p.mods));
  out.imprints = list(raw.imprints, i => i && typeof i.id === 'string'
    && typeof i.itemId === 'string' && i.item && typeof i.item === 'object');
  if (raw.metamorph !== undefined && raw.metamorph !== null) {
    const m = raw.metamorph;
    if (!m || typeof m !== 'object' || !Number.isInteger(m.level)
      || !Array.isArray(m.mods) || !m.reward || typeof m.reward !== 'object') fail();
    out.metamorph = structuredClone(m);
  }
  if (raw.disabledEncounters !== undefined) {
    if (!Array.isArray(raw.disabledEncounters)
      || raw.disabledEncounters.some(id => typeof id !== 'string')) fail();
    out.disabledEncounters = [...new Set(raw.disabledEncounters)];
  }
  for (const key of ['imprintSeq','splitSeq','expeditionSeq'])
    if (Number.isSafeInteger(raw[key]) && raw[key] >= 0) out[key] = raw[key];
  return out;
}

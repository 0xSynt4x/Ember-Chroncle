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
import {makePobMod, pobModsForItem, pobSpecialModsForItem, rerollPobMod, rollPobMod, rollRange} from '../items/pob-mods.mjs';
import {corruptionPool, DOUBLE_CORRUPT_COST} from '../items/corruption.mjs';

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
  Anger:'愤怒', Torment:'折磨', Fear:'恐惧', Suffering:'苦难', Rage:'狂怒', Wrath:'愤怒',
  Doubt:'疑虑', Anguish:'痛苦', Loathing:'厌恶', Spite:'怨恨', Zeal:'热忱', Misery:'苦难',
  Dread:'恐惧', Scorn:'轻蔑', Envy:'嫉妒', Hysteria:'歇斯底里', Insanity:'疯狂',
  Horror:'恐惧', Delirium:'谵妄'};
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

// Simplified anoint recipes (notable + the three oils it costs). Amulets
// take any recipe; rings take the same recipe in this panel.
export const ANOINT_RECIPES = [
  {id:'constitution', notable:'体魄', oils:['crimson','crimson','golden']},
  {id:'heart-of-flame', notable:'烈焰之心', oils:['crimson','crimson','crimson']},
  {id:'heart-of-ice', notable:'寒冰之心', oils:['azure','azure','azure']},
  {id:'heart-of-thunder', notable:'雷霆之心', oils:['teal','teal','teal']},
  {id:'whispers-of-doom', notable:'厄运低语', oils:['golden','golden','golden']},
  {id:'charisma', notable:'魅力', oils:['golden','opalescent','azure']},
  {id:'influence', notable:'影响力', oils:['silver','silver','silver']},
  {id:'solipsism', notable:'唯我论', oils:['black','black','black']},
  {id:'tranquility', notable:'宁静', oils:['azure','azure','opalescent']},
  {id:'cleansed-thoughts', notable:'纯净思想', oils:['sepia','sepia','sepia']},
  {id:'diamond-skin', notable:'钻石皮肤', oils:['sepia','amber','verdant']},
  {id:'finesse', notable:'灵巧', oils:['clear','sepia','amber']},
];

export const CATALYSTS = [
  {id:'abrasive', name:'研磨催化剂', tag:'attack', label:'攻击词缀'},
  {id:'accelerating', name:'加速催化剂', tag:'speed', label:'速度词缀'},
  {id:'fertile', name:'丰饶催化剂', tag:'life', label:'生命与魔力词缀'},
  {id:'imbued', name:'灌注催化剂', tag:'caster', label:'施法词缀'},
  {id:'intrinsic', name:'内在催化剂', tag:'attribute', label:'属性词缀'},
  {id:'noxious', name:'剧毒催化剂', tag:'chaos', label:'物理与混沌持续伤害词缀'},
  {id:'prismatic', name:'棱光催化剂', tag:'resistance', label:'抗性词缀'},
  {id:'tempering', name:'回火催化剂', tag:'defence', label:'防御词缀'},
  {id:'turbulent', name:'湍流催化剂', tag:'elemental', label:'元素伤害词缀'},
  {id:'unstable', name:'不稳定催化剂', tag:'critical', label:'暴击词缀'},
];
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
  {id:'quality-enchant', name:'品质附魔（攻击/防御/速度）', cost:{vivid:200}},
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
];

export function createLeagueState(overrides = {}) {
  return {
    currency:{}, essences:{}, oils:{}, catalysts:{},
    lifeforce:{wild:0, vivid:0, primal:0},
    beasts:[], imprints:[], metamorphParts:[], metamorph:null,
    expeditionArtifacts:{}, expeditionCoins:{}, expeditionStock:{}, expeditionRerolls:{},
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

const fail = message => ({ok:false, message});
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
  if (jewellery && !['ring','ring1','ring2','amulet','belt'].includes(item.slot))
    return '仅限戒指、项链或腰带。';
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
// (inventory and callers may hold the reference).
function commit(item, clone) {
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
  item.anointment = {recipeId:recipe.id, notable:recipe.notable, oils:[...recipe.oils]};
  return ok(`已涂油「${recipe.notable}」${replaced ? `，替换原「${replaced}」` : ''}。`,
    {item, recipe});
}

// ----------------------------------------------------------------- catalyst

// Quality gain shrinks with item level (simplified): +3 below 50,
// +2 at 50-79, +1 at 80+. Switching catalyst type restarts quality.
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
  const gain = (item.level ?? 1) >= 80 ? 1 : (item.level ?? 1) >= 50 ? 2 : 3;
  state.catalysts[catalyst.id] -= 1;
  item.catalyst = {id:catalyst.id, tag:catalyst.tag,
    quality: Math.min(CATALYST_QUALITY_CAP, (same ? item.catalyst.quality : 0) + gain)};
  return ok(`${catalyst.name}：${catalyst.label}品质 ${item.catalyst.quality}%。`,
    {item, catalyst});
}
// Multiplier an engine should apply to affix values carrying `tag`.
export const catalystMultiplier = (item, tag) =>
  item?.catalyst?.tag === tag ? 1 + item.catalyst.quality / 100 : 1;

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
  if (!canPay(state.lifeforce, craft.cost)) return fail('生命力不足。');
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
  } else if (craft.id === 'quality-enchant') {
    const type = params.qualityType;
    if (!['attack','defence','speed'].includes(type)) return fail('请选择品质附魔类型。');
    if (clone.qualityEnchant?.type === type) return fail('已有相同的品质附魔。');
    clone.qualityEnchant = {type};
  }
  pay(state.lifeforce, craft.cost);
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
    state.imprintSeq = (state.imprintSeq || 0) + 1;
    const imprint = {id:`imprint-${state.imprintSeq}`, itemId:item.id, item:structuredClone(item)};
    (state.imprints ??= []).push(imprint);
    extra = {imprint};
  } else if (craft.id === 'split') {
    if (!['magic','rare'].includes(item.rarity)) return fail('分裂仅限魔法或稀有装备。');
    if (item.split) return fail('已分裂装备不能再次分裂。');
    if (affixesOf(item).length < 2) return fail('至少需要 2 条词缀才能分裂。');
    if (!Array.isArray(state.inventory) || !state.inventory.includes(item))
      return fail('分裂需要装备在行囊中。');
    if (inventoryFull(state)) return fail('行囊已满。');
    const copy = structuredClone(item);
    state.splitSeq = (state.splitSeq || 0) + 1;
    copy.id = `${item.id}-split-${state.splitSeq}`;
    for (const side of ['prefixes','suffixes']) {
      copy[side] = clone[side].filter((_, i) => i % 2 === 1);
      clone[side] = clone[side].filter((_, i) => i % 2 === 0);
    }
    clone.split = true; copy.split = true;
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
  const restored = structuredClone(imprint.item);
  restored.id = item.id;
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
  let item = null;
  if (offer.reward.item) {
    state.expeditionSeq = (state.expeditionSeq || 0) + 1;
    item = {...structuredClone(offer.reward.item), id:`expedition-${offer.id}-${state.expeditionSeq}`};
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

// ----------------------------------------------------------- double corrupt

// Locus-of-Corruption style altar, gated on literal confirmation and
// DOUBLE_CORRUPT_COST (2 exalted orbs, charged on every confirmed
// attempt including destruction; refusals charge nothing). Four equally
// likely outcomes: destroyed / double-implicit / white-sockets / brick.
export function doubleCorruption(state, params = {}) {
  const item = resolveItem(state, params);
  const error = itemError(item, {rarities:['rare','unique']});
  if (error) return fail(error);
  if (affixesOf(item).some(a => a.fractured)) return fail('带分裂词缀的装备不可用。');
  if (params.confirm !== true) return fail('请先确认永久损毁风险。');
  if (!canPay(state.currency, DOUBLE_CORRUPT_COST))
    return fail(`双重腐化需要 ${DOUBLE_CORRUPT_COST.exalt} 颗崇高石开启。`);
  const pool = corruptionPool(item);
  if (new Set(pool.map(def => def.group)).size < 2)
    return fail('此基底与物等没有两组可用腐化隐式。');
  const rng = rngOf(params);
  pay(state.currency, DOUBLE_CORRUPT_COST);
  const outcome = ['destroyed','double-implicit','white-sockets','brick'][Math.floor(rng() * 4)];

  if (outcome === 'destroyed') {
    const index = (state.inventory || []).indexOf(item);
    if (index >= 0) state.inventory.splice(index, 1);
    else { item.destroyed = true; item.prefixes = []; item.suffixes = []; }
    return ok('双重腐化：装备永久销毁。', {item, outcome});
  }
  const clone = structuredClone(item);
  clone.corrupted = true;
  if (outcome === 'double-implicit') {
    let candidates = pool;
    const mods = [];
    while (candidates.length && mods.length < 2) {
      let roll = rng() * candidates.reduce((sum, def) => sum + def.weight, 0);
      const def = candidates.find(d => (roll -= d.weight) < 0) || candidates.at(-1);
      mods.push({id:def.id, values:def.ranges.map(bounds => rollRange(bounds, rng))});
      candidates = candidates.filter(d => d.group !== def.group);
    }
    clone.corruptionMods = mods;
  } else if (outcome === 'white-sockets') {
    if (clone.sockets?.colors?.length)
      clone.sockets.colors = clone.sockets.colors.map(() => '白');
  } else { // brick: same base, rare, six fresh affixes
    clone.rarity = 'rare';
    delete clone.uniqueId; delete clone.uniqueValues; delete clone.corruptionMods;
    delete clone.anointment; delete clone.catalyst;
    if (clone.baseName) clone.name = clone.baseName;
    clone.prefixes = []; clone.suffixes = [];
    for (const side of ['prefixes','suffixes'])
      while (clone[side].length < 3) {
        const mod = rollPobMod(clone, side, rng, usedGroups(clone));
        if (!mod) break;
        clone[side].push(mod);
      }
  }
  commit(item, clone);
  return ok(`双重腐化：${{ 'double-implicit':'获得两条腐化隐式。',
    'white-sockets':'全部插槽变为白色。', brick:'装备被重铸为同基底稀有装备。' }[outcome]}`,
    {item, outcome});
}

// ---------------------------------------------------------------- dispatcher

const ACTIONS = {
  'essence': essenceCraft, 'anoint': anoint, 'harvest': harvestCraft,
  'beast': beastCraft, 'restore-imprint': restoreImprint,
  'metamorph-assemble': assembleMetamorph, 'metamorph-claim': claimMetamorph,
  'expedition-buy': expeditionBuy, 'expedition-reroll': expeditionReroll,
  'catalyst': applyCatalyst, 'double-corrupt': doubleCorruption,
};
export const LEAGUE_ACTIONS = Object.keys(ACTIONS);
export function leagueAction(state, action, params = {}) {
  const fn = ACTIONS[action];
  return fn ? fn(state, params) : fail(`未知的面板操作：${action}`);
}

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LEAGUE_PANELS, LEAGUE_ACTIONS, ESSENCES, essenceById, OILS, ANOINT_RECIPES,
  CATALYSTS, HARVEST_CRAFTS, BEAST_CRAFTS, METAMORPH_PARTS, EXPEDITION_OFFERS,
  DOUBLE_CORRUPT_COST, createLeagueState, leagueCatalog, leagueAction,
  essenceCraft, anoint, applyCatalyst, catalystMultiplier, harvestCraft,
  beastCraft, restoreImprint, assembleMetamorph, claimMetamorph,
  expeditionBuy, expeditionReroll, expeditionOfferPrice, rollEssenceKey,
} from '../src/game/league-panels.mjs';
import {rollPobMod, validatePobMod} from '../src/items/pob-mods.mjs';

const seq = values => { let i = 0; return () => values[Math.min(i++, values.length - 1)]; };
const ring = (patch = {}) => ({
  id:'ring-1', baseId:'Metadata/Items/Rings/Ring1', baseName:'锻铁戒指',
  slot:'ring1', level:80, rarity:'rare', prefixes:[], suffixes:[], ...patch,
});
function rareRing() {
  const item = ring();
  const groups = new Set();
  for (const side of ['prefixes','suffixes'])
    while (item[side].length < 2) {
      const mod = rollPobMod(item, side, seq([.13, .47, .71, .29, .83, .59]), groups);
      assert.ok(mod, side);
      item[side].push(mod);
      groups.add(mod.group);
    }
  return item;
}
const affixCount = item => item.prefixes.length + item.suffixes.length;

test('catalog exposes every panel, the real essence table and the 2-exalt gate', () => {
  assert.deepEqual(LEAGUE_PANELS.map(p => p.id),
    ['essence','anoint','harvest','beast','metamorph','expedition','catalyst','double-corruption']);
  assert.equal(ESSENCES.length, 104);
  assert.equal(new Set(ESSENCES.map(e => e.key)).size, 104);
  assert.equal(essenceById('hatred-7').name, 'Deafening Essence of Hatred');
  assert.equal(essenceById('hysteria-8').tier, 8);
  assert.ok(OILS.length >= 13 && ANOINT_RECIPES.length >= 10);
  assert.ok(CATALYSTS.length >= 10 && HARVEST_CRAFTS.length >= 5 && BEAST_CRAFTS.length >= 5);
  assert.equal(METAMORPH_PARTS.length, 5);
  assert.ok(EXPEDITION_OFFERS.length >= 8);
  assert.deepEqual(DOUBLE_CORRUPT_COST, {exalt:2});
  const catalog = leagueCatalog();
  assert.equal(catalog.essences, ESSENCES);
  assert.deepEqual(catalog.doubleCorruptCost, {exalt:2});
  assert.ok(!LEAGUE_ACTIONS.includes('double-corrupt'), '双重腐化走铸造页同一实现');
  assert.equal(leagueAction(createLeagueState(), 'nope').ok, false);
});

test('essence craft rerolls to rare with the real guaranteed mod and spends one essence', () => {
  const item = ring({rarity:'normal', level:86}); // deafening mod needs ilvl 82+
  const state = createLeagueState({essences:{'hatred-7':2}, inventory:[item]});
  const result = essenceCraft(state, {itemId:'ring-1', essenceId:'hatred-7', rng:seq([.5, .2, .7, .1, .9, .3, .6])});
  assert.ok(result.ok, result.message);
  assert.equal(state.essences['hatred-7'], 1);
  assert.equal(item.rarity, 'rare');
  assert.ok(affixCount(item) >= 4 && affixCount(item) <= 6);
  const guaranteed = [...item.prefixes, ...item.suffixes].find(a => a.artisan === 'essence');
  assert.ok(guaranteed, 'guaranteed essence affix present');
  assert.match(guaranteed.id, /^essence:0:7:/);
  for (const side of ['prefixes','suffixes'])
    for (const affix of item[side]) validatePobMod(item, side, affix);
  // Refusals are atomic: no stock, unique item, fractured item.
  for (const [patch, stock] of [[{}, {}], [{rarity:'unique'}, {'hatred-7':1}]]) {
    const target = ring(patch);
    const s = createLeagueState({essences:stock, inventory:[target]});
    const before = structuredClone(s);
    assert.equal(essenceCraft(s, {item:target, essenceId:'hatred-7'}).ok, false);
    assert.deepEqual(s, before);
  }
  const fractured = rareRing();
  fractured.prefixes[0].fractured = true;
  const s = createLeagueState({essences:{'hatred-7':1}, inventory:[fractured]});
  assert.equal(essenceCraft(s, {item:fractured, essenceId:'hatred-7'}).ok, false);
  assert.equal(s.essences['hatred-7'], 1);
});

test('anoint spends the recipe oils, replaces an existing anointment, refuses atomically', () => {
  const amulet = ring({id:'amu-1', slot:'amulet'});
  const state = createLeagueState({oils:{teal:1, violet:1, golden:1}, inventory:[amulet]});
  const result = anoint(state, {item:amulet, recipeId:'anoint-55485'});
  assert.ok(result.ok, result.message);
  assert.equal(amulet.anointment.notable, '体质');
  assert.deepEqual(state.oils, {teal:0, violet:0, golden:0});
  const before = structuredClone(state);
  assert.equal(anoint(state, {item:amulet, recipeId:'anoint-55485'}).ok, false);
  assert.deepEqual(state, before);
  const boots = ring({slot:'boots'});
  const s2 = createLeagueState({oils:{sepia:3}, inventory:[boots]});
  assert.equal(anoint(s2, {item:boots, recipeId:'cleansed-thoughts'}).ok, false);
  assert.equal(s2.oils.sepia, 3);
});

test('catalyst quality caps at 20, switching type restarts it, multiplier follows the tag', () => {
  // 3.19 gain is by rarity (normal +5 / magic +2 / rare+unique +1),
  // not item level (that formula is the 3.25 rework).
  const item = ring({level:40}); // rare: +1 per use at any item level
  const state = createLeagueState({catalysts:{fertile:25, abrasive:1}, inventory:[item]});
  assert.ok(applyCatalyst(state, {item, catalystId:'fertile'}).ok);
  assert.deepEqual(item.catalyst, {id:'fertile', tag:'life', quality:1});
  assert.equal(catalystMultiplier(item, 'life'), 1.01);
  assert.equal(catalystMultiplier(item, 'mana'), 1.01, 'fertile covers life and mana');
  assert.equal(catalystMultiplier(item, 'attack'), 1);
  for (let i = 0; i < 19; i++) assert.ok(applyCatalyst(state, {item, catalystId:'fertile'}).ok);
  assert.equal(item.catalyst.quality, 20);
  const left = state.catalysts.fertile;
  assert.equal(applyCatalyst(state, {item, catalystId:'fertile'}).ok, false);
  assert.equal(state.catalysts.fertile, left, 'capped refusal spends nothing');
  assert.ok(applyCatalyst(state, {item, catalystId:'abrasive'}).ok);
  assert.deepEqual(item.catalyst, {id:'abrasive', tag:'attack', quality:1});
  const boots = ring({slot:'boots'});
  assert.equal(applyCatalyst(state, {item:boots, catalystId:'fertile'}).ok, false);
  // Normal/magic gains, and belts refuse without spending (3.19
  // catalysts are ring/amulet only).
  const normal = ring({rarity:'normal'}), magic = ring({rarity:'magic'});
  const belt = ring({slot:'belt'});
  const s2 = createLeagueState({catalysts:{fertile:3}, inventory:[normal, magic, belt]});
  assert.ok(applyCatalyst(s2, {item:normal, catalystId:'fertile'}).ok);
  assert.equal(normal.catalyst.quality, 5);
  assert.ok(applyCatalyst(s2, {item:magic, catalystId:'fertile'}).ok);
  assert.equal(magic.catalyst.quality, 2);
  assert.equal(applyCatalyst(s2, {item:belt, catalystId:'fertile'}).ok, false);
  assert.equal(s2.catalysts.fertile, 1, 'belt refusal spends nothing');
  assert.equal(belt.catalyst, undefined);
});

test('harvest remove-add / reforge / fracture / reroll-values settle and spend lifeforce', () => {
  const item = rareRing();
  const state = createLeagueState({
    lifeforce:{wild:1000, vivid:5000, primal:40000}, inventory:[item]});
  const before = affixCount(item);
  // 3.19 has no augment; remove-add life costs 17500 primal.
  assert.equal(harvestCraft(state, {item, craftId:'augment', tag:'life'}).ok, false);
  const swapped = harvestCraft(state, {item, craftId:'remove-add', tag:'life', rng:seq([.4, .6, .2])});
  assert.ok(swapped.ok, swapped.message);
  assert.equal(affixCount(item), before);
  assert.equal(state.lifeforce.primal, 22500);

  const reforged = harvestCraft(state, {item, craftId:'reforge', tag:'fire', rng:seq([.2, .8, .35, .65, .15, .55, .45, .75])});
  assert.ok(reforged.ok, reforged.message);
  assert.equal(item.rarity, 'rare');
  assert.ok(affixCount(item) >= 4);
  assert.equal(state.lifeforce.wild, 925);

  assert.ok(harvestCraft(state, {item, craftId:'reroll-values', rng:seq([.9])}).ok);
  assert.equal(state.lifeforce.wild, 875);

  const fractured = harvestCraft(state, {item, craftId:'fracture', rng:seq([0])});
  assert.ok(fractured.ok, fractured.message);
  assert.equal([...item.prefixes, ...item.suffixes].filter(a => a.fractured).length, 1);
  assert.equal(state.lifeforce.primal, 12500);
  // Second fracture and unknown tag refuse without spending.
  const snapshot = structuredClone(state);
  assert.equal(harvestCraft(state, {item, craftId:'fracture'}).ok, false);
  assert.equal(harvestCraft(state, {item, craftId:'remove-add', tag:'nope'}).ok, false);
  assert.deepEqual(state, snapshot);
  const poor = createLeagueState({lifeforce:{wild:0, vivid:0, primal:0}, inventory:[rareRing()]});
  assert.equal(harvestCraft(poor, {item:poor.inventory[0], craftId:'reforge'}).ok, false);
});

test('beast crafts: imprint/restore, split, add-remove, corrupt-to-30', () => {
  const magic = ring({rarity:'magic'});
  magic.prefixes.push(rollPobMod(magic, 'prefixes', seq([.3, .6])));
  const state = createLeagueState({
    beasts:[{id:'b1', kind:'craicic-chimeral', level:83}], inventory:[magic]});
  const imprinted = beastCraft(state, {item:magic, craftId:'imprint'});
  assert.ok(imprinted.ok, imprinted.message);
  assert.equal(state.beasts.length, 0);
  assert.equal(state.imprints.length, 1);
  magic.rarity = 'rare';
  magic.suffixes.push(rollPobMod(magic, 'suffixes', seq([.5, .5])));
  assert.ok(restoreImprint(state, {item:magic}).ok);
  assert.equal(magic.rarity, 'magic');
  assert.equal(magic.suffixes.length, 0);
  assert.equal(state.imprints.length, 0);

  const item = rareRing();
  const s2 = createLeagueState({
    beasts:[{id:'b2', kind:'fenumal-plagued-arachnid', level:90},
            {id:'b3', kind:'farric-wolf-alpha', level:90},
            {id:'b4', kind:'craicic-vassal', level:90}],
    inventory:[item]});
  const split = beastCraft(s2, {item, craftId:'split'});
  assert.ok(split.ok, split.message);
  assert.equal(s2.inventory.length, 2);
  assert.ok(item.split && split.copy.split);
  assert.equal(affixCount(item) + affixCount(split.copy), 4);
  assert.equal(beastCraft(s2, {item, craftId:'split'}).ok, false, 'no beast / already split');

  const target = rareRing();
  s2.inventory.push(target);
  const swapped = beastCraft(s2, {item:target, craftId:'add-prefix-remove-suffix', rng:seq([0, .4, .6])});
  assert.ok(swapped.ok, swapped.message);
  assert.equal(target.prefixes.length, 3);
  assert.equal(target.suffixes.length, 1);

  // Jewellery has no generic quality: the 30% corrupt recipe refuses
  // the ring and keeps the beast; armour takes it.
  const refused = beastCraft(s2, {item:target, craftId:'corrupt-quality-30'});
  assert.equal(refused.ok, false);
  assert.equal(target.corrupted, undefined);
  const armour = ring({id:'body-1', slot:'body'});
  s2.inventory.push(armour);
  const quality = beastCraft(s2, {item:armour, craftId:'corrupt-quality-30'});
  assert.ok(quality.ok, quality.message);
  assert.equal(armour.quality, 30);
  assert.equal(armour.corrupted, true);
  // Beast below item level refuses and is not consumed.
  const lowArmour = rareRing(); lowArmour.slot = 'body';
  const s3 = createLeagueState({
    beasts:[{id:'b5', kind:'craicic-vassal', level:10}], inventory:[lowArmour]});
  assert.equal(beastCraft(s3, {item:s3.inventory[0], craftId:'corrupt-quality-30'}).ok, false);
  assert.equal(s3.beasts.length, 1);
});

test('metamorph assemble consumes one organ of each kind; claim pays the reward once', () => {
  const parts = METAMORPH_PARTS.map((p, i) => ({
    id:`part-${p.id}`, part:p.id, level:80 + i, mods:[`词缀${i}`, '共同词缀']}));
  const state = createLeagueState({metamorphParts:[...parts]});
  const assembled = assembleMetamorph(state, {});
  assert.ok(assembled.ok, assembled.message);
  assert.equal(state.metamorphParts.length, 0);
  assert.equal(state.metamorph.mods.length, 6); // 5 unique + 1 shared, deduped
  assert.equal(assembleMetamorph(state, {}).ok, false, 'one at a time');
  const claimed = claimMetamorph(state, {rng:seq([.9])}); // no lucky vaal
  assert.ok(claimed.ok, claimed.message);
  assert.equal(state.currency.chaos, 8); // 2 + 6 mods
  assert.equal(state.currency.regal, 1);
  assert.equal(state.metamorph, null);
  assert.equal(claimMetamorph(state, {}).ok, false);
  const incomplete = createLeagueState({metamorphParts:parts.slice(0, 4)});
  assert.equal(assembleMetamorph(incomplete, {}).ok, false);
  assert.equal(incomplete.metamorphParts.length, 4, 'refusal consumes nothing');
});

test('expedition merchant: buy spends artifacts once, reroll restocks and rotates prices', () => {
  const state = createLeagueState({
    expeditionArtifacts:{'greater-black-scythe':4},
    expeditionCoins:{'exotic-coinage':1}});
  const offer = EXPEDITION_OFFERS.find(o => o.id === 'tujen-chaos');
  assert.deepEqual(expeditionOfferPrice(state, offer), {'greater-black-scythe':2});
  assert.ok(expeditionBuy(state, {offerId:'tujen-chaos'}).ok);
  assert.equal(state.currency.chaos, 5);
  assert.equal(state.expeditionArtifacts['greater-black-scythe'], 2);
  assert.equal(expeditionBuy(state, {offerId:'tujen-chaos'}).ok, false, 'sold out');
  assert.ok(expeditionReroll(state, {merchantId:'tujen'}).ok);
  assert.equal(state.expeditionCoins['exotic-coinage'], 0);
  assert.deepEqual(expeditionOfferPrice(state, offer), {'greater-black-scythe':3}); // x1.25 ceil
  assert.equal(expeditionBuy(state, {offerId:'tujen-chaos'}).ok, false, 'price rose past stock');
  assert.equal(expeditionReroll(state, {merchantId:'tujen'}).ok, false, 'no coin left');
  // Item offer lands in inventory; artifact exchange converts factions.
  const s2 = createLeagueState({expeditionArtifacts:{'greater-sun':1, 'greater-order':1}});
  const bought = expeditionBuy(s2, {offerId:'gwennen-ring'});
  assert.ok(bought.ok, bought.message);
  assert.equal(s2.inventory.length, 1);
  assert.equal(s2.inventory[0].rarity, 'rare');
  assert.ok(expeditionBuy(s2, {offerId:'dannig-exchange'}).ok);
  assert.equal(s2.expeditionArtifacts['greater-sun'], 1);
});

test('dispatcher routes panel actions', () => {
  const item = ring({level:40});
  const state = createLeagueState({catalysts:{fertile:1}, inventory:[item]});
  assert.ok(leagueAction(state, 'catalyst', {item, catalystId:'fertile'}).ok);
  assert.equal(item.catalyst.quality, 1);
});

test('essence upgrade: 3 same type+tier -> 1 next tier, cap at deafening', () => {
  const state = createLeagueState({essences:{'hatred-6':4, 'hatred-7':1, 'hysteria-8':3}});
  const r = leagueAction(state, 'essence-upgrade', {essenceId:'hatred-6'});
  assert.ok(r.ok, r.message);
  assert.equal(state.essences['hatred-6'], 1);
  assert.equal(state.essences['hatred-7'], 2);
  assert.equal(leagueAction(state, 'essence-upgrade', {essenceId:'hatred-6'}).ok, false, 'only 1 left');
  assert.equal(leagueAction(state, 'essence-upgrade', {essenceId:'hatred-7'}).ok, false, 'deafening is cap');
  assert.equal(leagueAction(state, 'essence-upgrade', {essenceId:'hysteria-8'}).ok, false, 'special cannot upgrade');
  assert.equal(state.essences['hysteria-8'], 3);
});

test('special tier-8 essences roll only in the high-level pool', () => {
  const special = ['hysteria-8', 'insanity-8', 'horror-8', 'delirium-8'];
  // Top of the weight range lands on the special essences at map level.
  assert.ok(special.includes(rollEssenceKey(68, () => .9999)));
  assert.ok(special.includes(rollEssenceKey(83, () => .9999)));
  // Below 68 they never roll, whatever the draw.
  for (const level of [1, 30, 55, 67])
    for (const r of [0, .25, .5, .75, .9999])
      assert.ok(!special.includes(rollEssenceKey(level, () => r)), `${level} ${r}`);
  // Ordinary essences still dominate at map level.
  assert.ok(!special.includes(rollEssenceKey(83, () => .5)));
});

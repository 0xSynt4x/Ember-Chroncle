import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, perform, serializeGame, deserializeGame} from '../src/core/engine.mjs';
import {benchRecipes, benchCost, craftedAffixes, lockedSide, META_GROUPS, unlockBenchRecipe, unlockBenchRecipesForUnveil, isBenchRecipeUnlocked, benchRecipeSource} from '../src/items/crafting-bench.mjs';
import {pobMod, makePobMod} from '../src/items/pob-mods.mjs';
import {POST_319_BENCH_RECIPES} from '../src/data/version-exclusions.mjs';
import {benchView} from '../src/ui/bench-view.mjs';

const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;');
function game() {
  const s = createGame('scion', 4242); s.level = 100;
  for (const id of ['alteration','chaos','regal','exalt','divine','scour','annul','augment','transmute','alchemy','gemcutter','vaal'])
    s.currency[id] = 100;
  // Most tests exercise crafting mechanics, not unlock sources.
  for (let n = 1; pobMod(`bench:${n}`); n++) unlockBenchRecipe(s, `bench:${n}`);
  return s;
}
function rare(s, slot = 'body') {
  const item = generateItem(s, 80, 'rare', slot); s.inventory = [item];
  item.prefixes = item.prefixes.slice(0, 1); item.suffixes = item.suffixes.slice(0, 1);
  return item;
}
const recipe = (s, item, kind) => benchRecipes(s, item).find(r => r.meta?.kind === kind);
const plain = (s, item, side) => benchRecipes(s, item).find(r => !r.meta && !r.blocked && (!side || r.mod.side === side));

test('bench craft charges currency, one crafted limit, remove costs scour', () => {
  const s = game(), item = rare(s);
  const r = plain(s, item);
  const before = {...s.currency};
  assert.equal(perform(s, 'bench', {id:item.id, mod:r.mod.id}).ok, true);
  for (const [id, n] of Object.entries(r.cost)) assert.equal(s.currency[id], before[id] - n);
  assert.equal(craftedAffixes(item).length, 1);
  assert.equal(plain(s, item), undefined, 'second crafted blocked without multimod');
  assert.equal(perform(s, 'bench', {id:item.id, mod:'remove'}).ok, true);
  assert.equal(craftedAffixes(item).length, 0);
  assert.equal(s.currency.scour, before.scour - 1);
});

test('multimod allows 3 crafted total including itself, meta costs divine', () => {
  const s = game(), item = rare(s);
  const multi = recipe(s, item, 'multimod');
  assert.deepEqual(multi.cost, {divine:2});
  assert.equal(perform(s, 'bench', {id:item.id, mod:multi.mod.id}).ok, true);
  assert.equal(perform(s, 'bench', {id:item.id, mod:plain(s, item, 'prefixes').mod.id}).ok, true);
  assert.equal(perform(s, 'bench', {id:item.id, mod:plain(s, item, 'suffixes').mod.id}).ok, true);
  assert.equal(craftedAffixes(item).length, 3);
  assert.equal(plain(s, item), undefined);
  assert.equal(s.currency.divine, 98);
});

test('prefix lock: chaos rerolls suffixes only, scour keeps prefixes, annul avoids locked side', () => {
  const s = game(), item = rare(s);
  assert.equal(perform(s, 'bench', {id:item.id, mod:recipe(s, item, 'multimod').mod.id}).ok, true);
  assert.equal(perform(s, 'bench', {id:item.id, mod:recipe(s, item, 'lock-prefixes').mod.id}).ok, true);
  assert.equal(lockedSide(item), 'prefixes');
  const prefixes = structuredClone(item.prefixes);
  assert.equal(perform(s, 'craft', {id:item.id, currency:'chaos'}).ok, true);
  assert.deepEqual(item.prefixes, prefixes, 'chaos keeps locked prefixes');
  assert.equal(lockedSide(item), null, 'lock consumed by chaos');
  // Re-lock and scour: suffixes cleared, prefixes stay.
  item.suffixes = item.suffixes.slice(0, 1);
  assert.equal(perform(s, 'bench', {id:item.id, mod:recipe(s, item, 'lock-prefixes').mod.id}).ok, true);
  assert.equal(perform(s, 'craft', {id:item.id, currency:'scour'}).ok, true);
  assert.deepEqual(item.prefixes, prefixes);
  assert.equal(item.suffixes.length, 0);
});

test('cannot roll attack/caster meta present with divine cost; magic items can bench', () => {
  const s = game(), item = rare(s, 'weapon');
  for (const kind of ['no-attack','no-caster','lock-suffixes']) {
    const r = recipe(s, item, kind);
    assert.ok(r, kind); assert.deepEqual(r.cost, META_GROUPS[r.mod.group].cost);
  }
  const magic = generateItem(s, 80, 'magic', 'body'); s.inventory = [magic];
  magic.prefixes = []; magic.suffixes = magic.suffixes.slice(0, 1);
  const r = plain(s, magic, 'prefixes');
  assert.equal(perform(s, 'bench', {id:magic.id, mod:r.mod.id}).ok, true);
  assert.equal(magic.prefixes.length, 1);
});

test('insufficient currency rejects without side effects; bench view lists groups and costs', () => {
  const s = game(), item = rare(s);
  s.currency.divine = 0;
  const before = structuredClone(item);
  assert.equal(perform(s, 'bench', {id:item.id, mod:recipe(s, item, 'multimod').mod.id}).ok, false);
  assert.deepEqual(item, before);
  const html = benchView(s, item, esc);
  for (const text of ['元工艺','前缀','后缀','神圣石 ×2','工艺 0/1'])
    assert.ok(html.includes(text), text);
  const reloaded = deserializeGame(serializeGame(s));
  assert.ok(reloaded.inventory.length);
});

test('bench costs: 3.19 meta, starting and special exact, rank bands otherwise', () => {
  const cost = id => benchCost(pobMod(id));
  // 3.19 moved locks and multimod to 2 Divine; cannot-roll stayed 1 Exalted.
  assert.deepEqual(cost('bench:728'), {divine:2});
  assert.deepEqual(cost('bench:729'), {divine:2});
  assert.deepEqual(cost('bench:730'), {divine:2});
  assert.deepEqual(cost('bench:731'), {exalt:1});
  assert.deepEqual(cost('bench:732'), {exalt:1});
  assert.deepEqual(cost('bench:1'), {alteration:1});
  assert.deepEqual(cost('bench:2'), {transmute:1});
  assert.deepEqual(cost('bench:5'), {augment:1});
  assert.deepEqual(cost('bench:55'), {augment:3});
  assert.deepEqual(cost('bench:35'), {augment:3});
  assert.deepEqual(cost('bench:37'), {chaos:4});
  assert.deepEqual(cost('bench:41'), {chaos:4});
  assert.deepEqual(cost('bench:471'), {exalt:4});
  assert.deepEqual(cost('bench:628'), {exalt:4});
  assert.deepEqual(cost('bench:304'), {chaos:3});
  // Rank bands: Jun 1/3/8 chaos, location low ranks pay basic currency.
  const jun = [60, 72, 81].map(level =>
    benchCost({id:'bench:x', level, group:'x', tags:['unveiled_mod']}));
  assert.deepEqual(jun, [{chaos:1}, {chaos:3}, {chaos:8}]);
  assert.deepEqual(benchCost({id:'bench:x', level:30, group:'x', tags:[]}), {alchemy:2});
  assert.deepEqual(benchCost({id:'bench:x', level:81, group:'FireAddedAsChaos', tags:[]}), {vaal:8});
});

test('multimod item with 3 crafted mods survives save round trip', () => {
  const s = game(), item = rare(s);
  assert.equal(perform(s, 'bench', {id:item.id, mod:recipe(s, item, 'multimod').mod.id}).ok, true);
  assert.equal(perform(s, 'bench', {id:item.id, mod:plain(s, item, 'prefixes').mod.id}).ok, true);
  assert.equal(perform(s, 'bench', {id:item.id, mod:plain(s, item, 'suffixes').mod.id}).ok, true);
  assert.equal(craftedAffixes(item).length, 3);
  const reloaded = deserializeGame(serializeGame(s));
  const back = reloaded.inventory.find(i => i.id === item.id);
  assert.equal(craftedAffixes(back).length, 3);
  assert.deepEqual(reloaded.benchUnlocks, s.benchUnlocks);
  // Without the multimod affix, 2 crafted mods are still invalid.
  const raw = JSON.parse(serializeGame(s));
  const target = raw.inventory.find(i => i.id === item.id);
  target.suffixes = target.suffixes.filter(a => a.group !== 'ItemGenerationCanHaveMultipleCraftedMods');
  target.prefixes = target.prefixes.filter(a => a.group !== 'ItemGenerationCanHaveMultipleCraftedMods');
  assert.equal([...target.prefixes, ...target.suffixes].filter(a => a.crafted).length, 2);
  assert.throws(() => deserializeGame(JSON.stringify(raw)), /工艺词缀/);
});

test('all recipes open: location, prophecy and Jun crafts usable without unlocks', () => {
  const s = createGame('scion', 4242); s.level = 100;
  for (const id of Object.keys(s.currency)) s.currency[id] = 100;
  assert.deepEqual(s.benchUnlocks, []);
  const item = rare(s);
  const recipes = benchRecipes(s, item);
  assert.ok(recipes.every(r => r.unlocked), 'every listed recipe is open');
  assert.ok(!benchView(s, item, esc).includes('未解锁'), 'no lock label in UI');
  // Location recipe crafts directly.
  const location = recipes.find(r => r.source.kind === 'location' && !r.unmapped && !r.blocked);
  assert.ok(location);
  assert.equal(perform(s, 'bench', {id:item.id, mod:location.mod.id}).ok, true);
  assert.equal(perform(s, 'bench', {id:item.id, mod:'remove'}).ok, true);
  // Meta craft (prophecy source) crafts directly.
  const multi = recipe(s, item, 'multimod');
  assert.equal(multi.source.kind, 'prophecy');
  assert.equal(perform(s, 'bench', {id:item.id, mod:multi.mod.id}).ok, true);
  assert.equal(perform(s, 'bench', {id:item.id, mod:'remove'}).ok, true);
  // Jun recipe crafts without unveiling; unveil grant logic still records.
  const jun = recipes.find(r => r.source.kind === 'unveil' && !r.unmapped && !r.blocked);
  assert.ok(jun && isBenchRecipeUnlocked(s, jun.mod));
  assert.equal(perform(s, 'bench', {id:item.id, mod:jun.mod.id}).ok, true);
  const granted = unlockBenchRecipesForUnveil(s, {group: jun.mod.group});
  assert.ok(granted.includes(jun.mod.id));
  assert.deepEqual(unlockBenchRecipesForUnveil(s, {group: jun.mod.group}), []);
  assert.ok(unlockBenchRecipesForUnveil(s, {group:'MinimumEnduranceChargesAndOnKillChance'})
    .includes('bench:471'));
  assert.equal(benchRecipeSource(pobMod('bench:1')).kind, 'default');
  // Forged/legacy unlock lists still validate on load.
  const reloaded = deserializeGame(serializeGame(s));
  assert.deepEqual(reloaded.benchUnlocks, s.benchUnlocks);
});

test('3.20+ bench recipe forms are filtered out; already-crafted affixes stay', () => {
  const s = game();
  assert.equal(POST_319_BENCH_RECIPES.length, 15,
    'mana-regen 3.26, banner/warcry signature 3.25, ailment-duration 3.22, ' +
    'vaal/regen-hybrid/two-hand-block absent from PoB v2.21.1 ModMaster; ' +
    'weapon leech 44/45/46 reverted to 3.19 values and unsealed');
  for (const {id} of POST_319_BENCH_RECIPES) {
    assert.equal(isBenchRecipeUnlocked(s, pobMod(id)), false, id);
    assert.equal(unlockBenchRecipe(s, id), false, id);
  }
  // None of them appear in any recipe list.
  for (const slot of ['body','gloves','weapon']) {
    const item = generateItem(s, 100, 'rare', slot); s.inventory = [item];
    item.prefixes = item.prefixes.slice(0, 1); item.suffixes = item.suffixes.slice(0, 1);
    const ids = new Set(benchRecipes(s, item).map(r => r.mod.id));
    for (const {id} of POST_319_BENCH_RECIPES) assert.ok(!ids.has(id), `${slot} ${id}`);
  }
  // Direct craft attempt is refused and charges nothing.
  const item = rare(s);
  const before = {...s.currency};
  const refused = perform(s, 'bench', {id:item.id, mod:'bench:651'});
  assert.equal(refused.ok, false);
  assert.match(refused.message, /3\.20\+ 形态，已剔除/);
  assert.deepEqual(s.currency, before);
  // An affix crafted before the filter survives save/load untouched.
  const legacy = rare(s);
  legacy.prefixes = legacy.prefixes.slice(0, 1); legacy.suffixes = [];
  const affix = makePobMod(legacy, 'bench:651', () => 0.5);
  assert.ok(affix, 'definition retained for existing items');
  legacy.prefixes.push(affix);
  const reloaded = deserializeGame(serializeGame(s));
  const back = reloaded.inventory.find(i => i.id === legacy.id);
  assert.ok(back.prefixes.some(a => a.id === 'bench:651' && a.crafted));
});

test('unmapped recipes are labelled and cannot be crafted even when unlocked', () => {
  const s = game();
  const item = rare(s, 'helmet');
  const unmapped = benchRecipes(s, item).find(r => r.unmapped);
  assert.ok(unmapped, 'helmet has an unmapped focus recipe');
  assert.equal(unmapped.unlocked, true);
  assert.match(unmapped.blocked, /未结算/);
  const before = {...s.currency};
  const result = perform(s, 'bench', {id:item.id, mod:unmapped.mod.id});
  assert.equal(result.ok, false);
  assert.match(result.message, /未结算/);
  assert.deepEqual(s.currency, before);
  assert.ok(benchView(s, item, esc).includes('未结算'));
});

test('newly mapped bench stats settle: minimum charges craft is mapped', () => {
  const s = game(), item = rare(s, 'ring1');
  const minCharge = benchRecipes(s, item).find(r => r.mod.id === 'bench:471');
  assert.ok(minCharge && !minCharge.unmapped && !minCharge.blocked);
  assert.equal(perform(s, 'bench', {id:item.id, mod:'bench:471'}).ok, true);
  const affix = craftedAffixes(item).find(a => a.group === 'MinimumEnduranceCharges');
  assert.ok(affix);
  assert.equal(pobMod(affix.id).effects[0].stats[0], 'minEnduranceCharges');
});

test('bench recipe slots follow 3.19, not 3.26 (user rollback)', () => {
  const s = game();
  const has = (slot, id) => benchRecipes(s, rare(s, slot)).some(r => r.mod.id === id);
  // Resistances craftable on weapons again (3.26 removed).
  assert.equal(has('weapon', 'bench:2'), true, 'fire res on weapon');
  assert.equal(has('weapon', 'bench:683'), true, 'fire+chaos res on weapon');
  // AoE/projectile/melee hybrids back on amulet, off gloves.
  assert.equal(has('amulet', 'bench:714'), true, 'AoE hybrid on amulet');
  assert.equal(has('gloves', 'bench:714'), false, 'AoE hybrid not on gloves');
  assert.equal(has('amulet', 'bench:720'), true, 'melee hybrid on amulet');
  // Socketed-gem hybrids back on gloves (helmet kept).
  assert.equal(has('gloves', 'bench:531'), true, 'AoE gem hybrid on gloves');
  assert.equal(has('helmet', 'bench:531'), true, 'AoE gem hybrid on helmet');
  // Hybrid added elemental off amulet, ring/shield/quiver kept.
  assert.equal(has('amulet', 'bench:567'), false, 'added ele not on amulet');
  assert.equal(has('ring1', 'bench:567'), true, 'added ele on ring');
});

test('restored 3.19 recipes: flask belt, Gravicius/Korell signatures settle; unmapped labelled', () => {
  const s = game();
  s.currency.bauble = 100;
  // Flask-charge belt prefix (removed 3.21): both ranks listed, mapped,
  // exact costs, craftable and settling to flaskNoConsumeChance.
  const belt = rare(s, 'belt');
  const flaskRows = benchRecipes(s, belt)
    .filter(r => r.mod.group === 'FlaskChanceToNotConsumeCharges');
  assert.deepEqual(flaskRows.map(r => r.mod.id).sort(), ['bench:733', 'bench:734']);
  assert.ok(flaskRows.every(r => !r.unmapped && r.mod.side === 'prefixes'));
  assert.deepEqual(benchCost(pobMod('bench:733')), {bauble:3});
  assert.deepEqual(benchCost(pobMod('bench:734')), {chaos:3});
  belt.prefixes = belt.prefixes.slice(0, 1);
  const baubleBefore = s.currency.bauble;
  assert.equal(perform(s, 'bench', {id:belt.id, mod:'bench:733'}).ok, true);
  assert.equal(s.currency.bauble, baubleBefore - 3);
  const flaskAffix = craftedAffixes(belt)
    .find(a => a.group === 'FlaskChanceToNotConsumeCharges');
  assert.ok(flaskAffix && flaskAffix.value >= 0.05 && flaskAffix.value <= 0.06);
  assert.equal(pobMod(flaskAffix.id).effects[0].stats[0], 'flaskNoConsumeChance');
  // Unveil of the same group grants the restored recipes too.
  const s2 = game();
  assert.deepEqual(
    unlockBenchRecipesForUnveil(s2, {group:'FlaskChanceToNotConsumeCharges'}),
    [], 'already granted by game() unlock sweep');
  // Gravicius old signature on body armour, Korell on helmet: mapped
  // physical-taken-as lines, banner/warcry replacements absent.
  const body = generateItem(s, 100, 'rare', 'body'); s.inventory = [body];
  body.prefixes = body.prefixes.slice(0, 1); body.suffixes = body.suffixes.slice(0, 1);
  const grav = benchRecipes(s, body)
    .filter(r => r.mod.group === 'PhysicalDamageTakenAsFireAndLightningPercent');
  assert.deepEqual(grav.map(r => r.mod.id).sort(), ['bench:735', 'bench:736']);
  assert.ok(grav.every(r => !r.unmapped));
  assert.ok(!benchRecipes(s, body).some(r => r.mod.group === 'BannerEffect'));
  body.prefixes = body.prefixes.slice(0, 1);
  assert.equal(perform(s, 'bench', {id:body.id, mod:'bench:736'}).ok, true);
  const gravAffix = craftedAffixes(body)
    .find(a => a.group === 'PhysicalDamageTakenAsFireAndLightningPercent');
  assert.deepEqual(pobMod(gravAffix.id).effects.map(e => e.stats[0]),
    ['physicalTakenAsFire', 'physicalTakenAsLightning']);
  const helm = generateItem(s, 100, 'rare', 'helmet'); s.inventory = [helm];
  helm.prefixes = helm.prefixes.slice(0, 1); helm.suffixes = helm.suffixes.slice(0, 1);
  const korell = benchRecipes(s, helm)
    .filter(r => r.mod.group === 'PhysicalDamageTakenAsFirePercent');
  assert.deepEqual(korell.map(r => r.mod.id).sort(), ['bench:737', 'bench:738']);
  assert.ok(!benchRecipes(s, helm).some(r => r.mod.group === 'WarcryBuffEffect'));
  // Ailment-duration-while-focused: 3.19 values listed, focus group
  // stays unmapped (labelled, cannot craft, no charge).
  const ailment = benchRecipes(s, helm)
    .filter(r => r.mod.group === 'StatusAilmentsYouInflictDurationWhileFocused');
  assert.deepEqual(ailment.map(r => r.mod.id).sort(),
    ['bench:739', 'bench:740', 'bench:741']);
  assert.ok(ailment.every(r => r.unmapped));
  assert.match(pobMod('bench:741').lines[0], /\(61-70\)%/);
  const before = {...s.currency};
  assert.equal(perform(s, 'bench', {id:helm.id, mod:'bench:741'}).ok, false);
  assert.deepEqual(s.currency, before);
  // Animated Guardian drop craft restored as unmapped on body armour.
  const ag = benchRecipes(s, rare(s, 'body')).find(r => r.mod.id === 'bench:743');
  assert.ok(ag && ag.unmapped);
  assert.deepEqual(ag.cost, {chaos:1});
  // Restored crafted affixes survive save/load.
  s.inventory = [belt, body];
  const reloaded = deserializeGame(serializeGame(s));
  assert.ok(reloaded.inventory.find(i => i.id === belt.id)
    .prefixes.some(a => a.id === 'bench:733' && a.crafted));
  assert.ok(reloaded.inventory.find(i => i.id === body.id)
    .prefixes.some(a => a.id === 'bench:736' && a.crafted));
});

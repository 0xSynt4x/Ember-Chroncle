// 3.19 mod alignment regression (PoB v2.21.1): explicit/veiled/bench/
// essence lines, levels, groups and weights revert to 3.19; post-3.19
// forms are sealed out of rolling pools but stock affixes keep settling.
import assert from 'node:assert/strict';
import test from 'node:test';
import {ITEM_BASES} from '../src/data/item-base-data.mjs';
import {makePobMod, pobMod, pobModLines, pobModsForItem, pobModStats,
  pobSpecialModsForItem, validatePobMod} from '../src/items/pob-mods.mjs';
import {EXPLICIT_319_SEALED, VEILED_319_SEALED, BENCH_319_SEALED,
  ESSENCE_319_MODS} from '../src/data/mod-319-overrides.mjs';
import {POST_319_BENCH_RECIPES} from '../src/data/version-exclusions.mjs';

const low = () => 0;
function item(english, level = 100, influences = []) {
  const base = ITEM_BASES.find(row => row.english === english);
  assert.ok(base, english);
  return {baseId: base.id, level, influences,
    slot: base.slot === 'ring' ? 'ring1' : base.slot, prefixes: [], suffixes: []};
}
const poolIds = (english, side, influences) =>
  new Set(pobModsForItem(item(english, 100, influences), side).map(def => def.sourceId));
const specialIds = (english, source, influences) =>
  new Set(pobSpecialModsForItem(item(english, 100, influences), source).map(def => def.id));
const statsOf = (english, id, influences) => {
  const affix = makePobMod(item(english, 100, influences), id, low);
  assert.ok(affix, `${english} ${id}`);
  return pobModStats(affix);
};

test('life top tiers are 3.19: ring 70-79, amulet 80-89, belt 90-99', () => {
  for (const [english, top, line] of [
    ['Iron Ring', 'IncreasedLife7', '+(70-79) to maximum Life'],
    ['Amber Amulet', 'IncreasedLife8', '+(80-89) to maximum Life'],
    ['Leather Belt', 'IncreasedLife9', '+(90-99) to maximum Life'],
  ]) {
    const pool = pobModsForItem(item(english), 'prefixes')
      .filter(def => def.group === 'IncreasedLife');
    assert.equal(pool.at(-1).sourceId, top, english);
    assert.equal(pool.at(-1).lines[0], line, english);
    assert.equal(pool.at(-1).tier, 1, english);
  }
  assert.equal(pobMod('IncreasedLife12').lines[0], '+(120-129) to maximum Life');
});

test('sealed post-3.19 forms stay out of every rolling pool', () => {
  assert.equal(EXPLICIT_319_SEALED.length, 180);
  assert.equal(VEILED_319_SEALED.length, 33);
  assert.equal(BENCH_319_SEALED.length, 15);
  assert.equal(Object.keys(ESSENCE_319_MODS).length, 24);
  const bases = ['Iron Ring', 'Amber Amulet', 'Leather Belt', 'Iron Gauntlets',
    'Plate Vest', 'Rusted Sword', 'Driftwood Wand', 'Splintered Tower Shield',
    'Iron Hat', 'Iron Greaves', 'Serrated Arrow Quiver'];
  const influences = [[], ['shaper'], ['elder'], ['crusader'], ['hunter'],
    ['redeemer'], ['warlord']];
  for (const english of bases) {
    for (const influence of influences) {
      for (const side of ['prefixes', 'suffixes']) {
        const ids = poolIds(english, side, influence);
        for (const sealed of EXPLICIT_319_SEALED)
          assert.ok(!ids.has(sealed), `${english} ${influence} ${sealed}`);
      }
      const veiled = specialIds(english, 'veiled', influence);
      for (const sealed of VEILED_319_SEALED)
        assert.ok(!veiled.has(`veiled:${sealed}`), `${english} veiled ${sealed}`);
      // Bench recipes are filtered by crafting-bench via the version
      // list; the pool keeps them so craft attempts report the reason.
    }
  }
  assert.deepEqual(POST_319_BENCH_RECIPES.map(entry => entry.id).sort(),
    BENCH_319_SEALED.map(id => `bench:${id}`).sort());
  // Definitions remain for stock validation/settlement.
  for (const sealed of EXPLICIT_319_SEALED) assert.ok(pobMod(sealed), sealed);
});

test('supplement B: veiled slot weights, shaper quantity, reflect, bench mana cost', () => {
  // B1: hybrid added elemental veiled mods are not on amulets in 3.19;
  // area/projectile/melee hybrids are on amulets (not gloves), and the
  // gem-level hybrids regain gloves.
  const amuletVeiled = specialIds('Amber Amulet', 'veiled');
  for (const id of ['JunMasterVeiledAddedFireAndColdDamage',
    'JunMasterVeiledAddedFireAndLightningDamage',
    'JunMasterVeiledAddedColdAndLightningDamage'])
    assert.ok(!amuletVeiled.has(`veiled:${id}`), id);
  for (const id of ['JunMasterVeiledAreaDamageAndAreaOfEffect',
    'JunMasterVeiledProjectileDamageAndProjectileSpeed',
    'JunMasterVeiledMeleeDamageAndMeleeRange'])
    assert.ok(amuletVeiled.has(`veiled:${id}`), id);
  const gloveVeiled = specialIds('Iron Gauntlets', 'veiled');
  for (const id of ['JunMasterVeiledAreaDamageAndAreaOfEffect',
    'JunMasterVeiledProjectileDamageAndProjectileSpeed',
    'JunMasterVeiledMeleeDamageAndMeleeRange'])
    assert.ok(!gloveVeiled.has(`veiled:${id}`), id);
  for (const id of ['JunMasterVeiledSkillAreaOfEffectPercentAndAreaOfEffectGemLevel',
    'JunMasterVeiledProjectilePierceAndProjectileGemLevel',
    'JunMasterVeiledMeleeRangeAndMeleeGemLevel'])
    assert.ok(gloveVeiled.has(`veiled:${id}`), id);
  // B2: shaper amulet quantity is rollable again.
  const quantity = poolIds('Amber Amulet', 'suffixes', ['shaper']);
  assert.ok(quantity.has('ItemFoundQuantityIncreaseUber1'));
  assert.ok(quantity.has('ItemFoundQuantityIncreaseUber2'));
  assert.deepEqual(pobMod('ItemFoundQuantityIncreaseUber2').lines,
    ['(8-10)% increased Quantity of Items found']);
  // B3: hunter ring reflect is the 3.19 reduced form capped at 55;
  // the prevent form is sealed; Insanity essence reflect is 40.
  const hunterRing = poolIds('Iron Ring', 'prefixes', ['hunter']);
  assert.ok(hunterRing.has('ReflectedPhysicalDamageRingInfluence1'));
  assert.ok(hunterRing.has('ReflectedPhysicalDamageRingInfluence2_'));
  assert.ok(!hunterRing.has('PhysicalDamageCannotBeReflectedPercentRingInfluence1'));
  assert.deepEqual(pobMod('ReflectedPhysicalDamageRingInfluence2_').lines,
    ['You and your Minions take (46-55)% reduced Reflected Physical Damage']);
  const insanity = pobSpecialModsForItem(item('Iron Ring'), 'essence')
    .filter(def => def.essenceName?.includes('Insanity'));
  assert.deepEqual(insanity.map(def => def.lines[0]),
    ['You and your Minions take 40% reduced Reflected Damage']);
  // B4: bench 477-479 are the 3.19 reduced-mana-cost hybrid and settle.
  for (const [id, mana, reduced] of [['bench:477', 26, .03],
    ['bench:478', 31, .04], ['bench:479', 36, .05]]) {
    assert.equal(pobMod(id).group, 'ManaAndManaCostPercent', id);
    const stats = statsOf('Iron Ring', id).global;
    assert.equal(stats.bonusMana, mana, id);
    assert.equal(stats.manaDiscount, reduced, id);
  }
});

test('essence guaranteed mods follow the 3.19 mapping', () => {
  // Greed life on body armour uses the essence-only 3.19 tiers.
  const greed = pobSpecialModsForItem(item('Plate Vest'), 'essence')
    .filter(def => def.essenceName?.includes('Greed'));
  assert.ok(greed.length >= 7);
  assert.ok(greed.every(def => !def.sealed319));
  const top = greed.at(-1);
  assert.match(top.lines[0], /to maximum Life/);
  // Superseded current mapping stays registered but out of the pool.
  const pool = specialIds('Plate Vest', 'essence');
  for (const def of greed) assert.ok(pool.has(def.id), def.id);
  // Delirium amulet is Maximum Doom again. Like the passive side it
  // keeps its own value as maxDoomBonus with no Doom settlement yet;
  // it must not be approximated as curse effect.
  const delirium = pobSpecialModsForItem(item('Amber Amulet'), 'essence')
    .filter(def => def.essenceName?.includes('Delirium'));
  assert.deepEqual(delirium.map(def => def.lines[0]),
    ['Hexes you inflict have +10 to maximum Doom']);
  const deliriumStats = statsOf('Amber Amulet', delirium[0].id).global;
  assert.equal(deliriumStats.maxDoomBonus, 10);
  assert.equal(deliriumStats.curseEffectPct, undefined);
  assert.deepEqual(pobModLines(makePobMod(item('Amber Amulet'), delirium[0].id, low)),
    ['咒术最大末日值 +10（暂无实际效果：无末日值结算）']);
  // The +5 form settles the same way, value unchanged.
  const doom5 = {id:'MaximumDoomEssence1__', values:[5]};
  assert.equal(pobModStats(doom5).global.maxDoomBonus, 5);
  assert.equal(pobModStats(doom5).global.curseEffectPct, undefined);
  assert.deepEqual(pobModLines(doom5),
    ['咒术最大末日值 +5（暂无实际效果：无末日值结算）']);
});

test('old 3.19 wording still parses and settles', () => {
  assert.equal(statsOf('Driftwood Wand', 'SpellCriticalStrikeChance1')
    .global.spellCritChancePct, .1);
  assert.equal(statsOf('Leather Belt', 'ArmourPenetrationInfluence1', ['hunter'])
    .global.overwhelmPct, .08);
  assert.equal(pobMod('ArmourPenetrationInfluence1').group, 'ArmourPenetration');
  assert.equal(pobMod('MaximumDoomAmuletEssence1').group, 'MaximumDoom');
  assert.equal(pobMod('MaximumDoomAmuletEssence1').mapped, true);
  assert.equal(statsOf('Rusted Sword', 'LifeGainPerTargetLocal1').local.lifeOnHit, 2);
  assert.equal(statsOf('Amber Amulet', 'bench:720').global.meleeStrikeRange, .1);
  assert.equal(pobMod('IncreasedMeleeWeaponRangeUber1').mapped, true);
  assert.equal(statsOf('Iron Gauntlets', 'StrikeSkillsAdditionalTargetInfluence1', ['hunter'])
    .global.strikeAdditionalTargets, 1);
  assert.equal(statsOf('Plate Vest', 'SocketedActiveGemLevelInfluence1', ['warlord'])
    .global.socketedSkillGemLevel, 1);
  // Renamed supports grant the current gems.
  assert.equal(pobMod('SupportedByOnslaughtWeaponUber1').mapped, true);
  assert.equal(pobMod('IncreasedDurationBootsUber1').mapped, true);
  // Cannot be Chilled/Frozen constant forms.
  assert.equal(pobMod('veiled:JunMasterVeiledMovementVelocityAndCannotBeChilled__').mapped, true);
  assert.equal(pobMod('veiled:JunMasterVeiledAvoidFreeze_').mapped, true);
  assert.equal(pobMod('bench:657').mapped, true);
  // Bench weapon leech reverted and unsealed.
  assert.deepEqual(pobMod('bench:44').lines,
    ['(0.3-0.5)% of Physical Attack Damage Leeched as Life']);
  assert.ok(specialIds('Rusted Sword', 'bench').has('bench:44'));
  // Spell gem level two-hand tiers revert level and value.
  assert.equal(pobMod('GlobalSpellGemsLevelTwoHand1').level, 55);
  assert.deepEqual(pobMod('GlobalSpellGemsLevelTwoHand1').lines,
    ['+(1-2) to Level of all Spell Skill Gems']);
});

test('stock affixes above the 3.19 range keep validating and settling', () => {
  const ring = item('Iron Ring');
  const affix = makePobMod(ring, 'IncreasedLife7', low);
  affix.values = [110]; // rolled under the newer 100-114 table
  affix.value = 110;
  assert.equal(validatePobMod(ring, 'prefixes', affix), true);
  assert.equal(pobModStats(affix).global.maxHp, 110);
  // A sealed stock form also validates and settles.
  const sealed = makePobMod(ring, 'LifeLeechPermyriadSuffix1', low);
  assert.ok(sealed);
  assert.equal(validatePobMod(ring, 'suffixes', sealed), true);
  // Non-aligned forged values still fail strict validation.
  const forged = makePobMod(ring, 'AllAttributes1', low);
  forged.values = [999];
  assert.throws(() => validatePobMod(ring, 'suffixes', forged));
});

test('whole-batch 3.19 weights: multipliers, addsTags, veiled signature slots', async () => {
  const {EXPLICIT_319_OVERRIDES, VEILED_319_OVERRIDES, MOD_319_PENDING} =
    await import('../src/data/mod-319-overrides.mjs');
  // 580 explicit multiplier rows and 275 spawn-weight rows revert;
  // addsTags revert wholesale (482 explicit / 12 veiled); 44 veiled
  // weight rows revert (29 signature rows back to slot weights);
  // 8 veiled flask rows revert to suffix.
  const count = (overrides, field) =>
    Object.values(overrides).filter(o => o[field] !== undefined).length;
  assert.equal(count(EXPLICIT_319_OVERRIDES, 'multipliers'), 580);
  assert.equal(count(EXPLICIT_319_OVERRIDES, 'weights'), 275);
  assert.equal(count(EXPLICIT_319_OVERRIDES, 'addsTags'), 482);
  assert.equal(count(VEILED_319_OVERRIDES, 'weights'), 44);
  assert.equal(count(VEILED_319_OVERRIDES, 'addsTags'), 12);
  assert.equal(count(VEILED_319_OVERRIDES, 'side'), 8);
  assert.ok(!MOD_319_PENDING.includes('weight-multipliers-580'));
  assert.ok(!MOD_319_PENDING.includes('veiled-signature-weights'));
  // Atlas-base weights keep as-is by decision, no longer pending.
  assert.ok(!MOD_319_PENDING.includes('atlas-base-weights'));
  for (const [id, override] of Object.entries(VEILED_319_OVERRIDES))
    if (override.side !== undefined) {
      assert.equal(override.side, 1, id);
      assert.match(id, /Flask/, id);
      assert.equal(pobMod(`veiled:${id}`).side, 'suffixes', id);
    }
  // Multiplier behaviour both ways on a wand: an existing attack mod
  // halves caster-mod weight; an existing caster mod cuts attack-mod
  // weight to 65% (caster rows regain the has_caster_mod spawn tag).
  const wand = item('Driftwood Wand');
  const weightOf = (prefixes, id) => pobModsForItem(
    {...wand, prefixes}, 'prefixes').find(d => d.sourceId === id).weight;
  assert.equal(weightOf([], 'SpellDamageOnWeapon1'), 1500);
  assert.equal(weightOf([{id: 'LocalIncreasedPhysicalDamagePercent1'}],
    'SpellDamageOnWeapon1'), 750);
  assert.equal(weightOf([], 'LocalIncreasedPhysicalDamagePercent1'), 1000);
  assert.equal(weightOf([{id: 'SpellDamageOnWeapon1'}],
    'LocalIncreasedPhysicalDamagePercent1'), 650);
  // Signature veiled rows revert to v2.21.1 slot weights wholesale,
  // member-tag gate gone: Elreon ring/amulet 1500 enters the unveil
  // pool there, Gravicius body_armour 2000 likewise, Leo ring/belt.
  assert.deepEqual(pobMod('veiled:JunMasterVeiledReduceGlobalFlatManaCostChannelling_').weights,
    [['ring', 1500], ['amulet', 1500], ['default', 0]]);
  assert.deepEqual(pobMod('veiled:JunMasterVeiledPhysicalTakenAsFireAndLightning').weights,
    [['body_armour', 2000], ['default', 0]]);
  assert.deepEqual(pobMod('veiled:JunMasterVeiledAllDamage').weights,
    [['ring', 2000], ['belt', 2000], ['default', 0]]);
  assert.ok(specialIds('Iron Ring', 'veiled')
    .has('veiled:JunMasterVeiledReduceGlobalFlatManaCostChannelling_'));
  assert.ok(specialIds('Plate Vest', 'veiled')
    .has('veiled:JunMasterVeiledPhysicalTakenAsFireAndLightning'));
  assert.ok(!specialIds('Iron Ring', 'veiled')
    .has('veiled:JunMasterVeiledPhysicalTakenAsFireAndLightning'));
  // addsTags spot checks both directions: attack rows regain
  // has_attack_mod, the 10 rows the newer table tagged lose it.
  assert.deepEqual(pobMod('LocalIncreasedPhysicalDamagePercent1').addsTags,
    ['has_attack_mod']);
  assert.deepEqual(pobMod('SpellDamageOnWeapon1').addsTags,
    ['has_caster_mod']);
});

test('stock fallback keeps the influence guard', () => {
  // Aligned influence affix above the 3.19 range still validates on a
  // matching-influence item, but the stock fallback must not bless it
  // on an ordinary item or without its influence marker.
  const amulet = item('Amber Amulet', 100, ['redeemer']);
  const affix = makePobMod(amulet, 'SpellDamageSuppressedInfluence1', low);
  affix.values = [3]; // above the 3.19 fixed +2: strict fails, stock passes
  affix.value = .03;
  assert.equal(validatePobMod(amulet, 'suffixes', affix), true);
  assert.throws(() => validatePobMod(item('Amber Amulet'), 'suffixes', affix));
  assert.throws(() => validatePobMod(amulet, 'suffixes',
    {...affix, influence: undefined}));
  assert.throws(() => validatePobMod(item('Amber Amulet', 100, ['elder']),
    'suffixes', {...affix, influence: 'elder'}));
});

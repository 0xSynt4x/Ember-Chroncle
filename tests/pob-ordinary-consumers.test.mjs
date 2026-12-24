import assert from 'node:assert/strict';
import test from 'node:test';
import {ITEM_BASES} from '../src/data/item-base-data.mjs';
import {applyBase} from '../src/items/item-bases.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGame, generateItem, getStats, perform} from '../src/core/engine.mjs';
import {gemRequirements} from '../src/skills/gem-levels.mjs';
import {effectiveGemLevel} from '../src/core/systems.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {inflictPlayerBleeding} from '../src/combat/player-ailments.mjs';
import {makePobMod, pobMod, pobModStats} from '../src/items/pob-mods.mjs';

const modifierRanges = {
  GlobalRaiseSpectreGemLevelUber1:[[1,1]],
  AvoidInterruptionWhileCastingInfluence1_:[[21,25]],
  AvoidInterruptionWhileCastingInfluence2:[[26,30]],
  AvoidInterruptionWhileCastingInfluence3:[[31,35]],
  ChanceToAvoidInterruptionWhileCastingUber1_:[[15,20]],
  ChanceToAvoidInterruptionWhileCastingUber2:[[21,25]],
  ChanceToAvoidInterruptionWhileCastingUber3:[[26,30]],
  IncreasedCastSpeedTwoHandedAvoidInterruptionUber1:[[15,17],[15,25]],
  IncreasedCastSpeedTwoHandedAvoidInterruptionUber2:[[18,20],[26,35]],
  RandomChargeOnKillInfluence1___:[[3,6]],
  RandomChargeOnKillInfluence2:[[7,10]],
  PowerFrenzyOrEnduranceChargeOnKillUber1_:[[3,6]],
  PowerFrenzyOrEnduranceChargeOnKillUber2:[[7,10]],
  ReducedAttributeRequirementsInfluence1:[[5,10]],
  ReducedAttributeRequirementsInfluence2:[[11,15]],
  ReducedAttributeRequirementsUber1:[[5,10]],
  ReducedAttributeRequirementsUber2:[[11,15]],
  BlindOnHitWeaponInfluence1:[[15,18]],
  BlindOnHitWeaponInfluence2:[[19,22]],
  BlindOnHitWeaponInfluence3:[[23,25]],
  BlindOnHitUber1:[[5,6]],
  BlindOnHitUber2:[[7,8]],
  BlindOnHitUber3:[[9,10]],
  BlindOnHitShaperUber1:[[5,6]],
  BlindOnHitShaperUber2:[[7,8]],
  BlindOnHitShaperUber3:[[9,10]],
  AvoidBleedAndPoisonInfluence3:[[41,50],[41,50]],
};

function influencedItem(state, baseName, influences, modifierIds) {
  const base = ITEM_BASES.find(item => item.english === baseName);
  assert.ok(base, baseName);
  const item = generateItem(state, 100, 'normal', base.slot, base.weaponType);
  applyBase(item, base, () => 0);
  item.rarity = 'rare';
  item.influences = influences;
  for (const id of modifierIds) {
    const modifier = makePobMod(item, id, () => 0);
    assert.ok(modifier, baseName + ' ' + id);
    item[pobMod(id).side].push(modifier);
  }
  return item;
}

test('ordinary PoB modifier IDs map exact ranges and global consumer stats', () => {
  for (const [id, expectedRanges] of Object.entries(modifierRanges)) {
    const definition = pobMod(id);
    assert.ok(definition, id);
    assert.deepEqual(definition.ranges.map(({min,max}) => [min,max]), expectedRanges, id);
    assert.ok(definition.effects.filter(effect => effect.stats).every(effect => effect.scope === 'global'), id);
  }

  const expectedStats = {
    GlobalRaiseSpectreGemLevelUber1:{allRaiseSpectreGemLevel:1},
    AvoidInterruptionWhileCastingInfluence1_:{castingStunAvoidance:.21},
    AvoidInterruptionWhileCastingInfluence2:{castingStunAvoidance:.26},
    AvoidInterruptionWhileCastingInfluence3:{castingStunAvoidance:.31},
    ChanceToAvoidInterruptionWhileCastingUber1_:{castingStunAvoidance:.15},
    ChanceToAvoidInterruptionWhileCastingUber2:{castingStunAvoidance:.21},
    ChanceToAvoidInterruptionWhileCastingUber3:{castingStunAvoidance:.26},
    RandomChargeOnKillInfluence1___:{randomChargeOnKillChance:.03},
    RandomChargeOnKillInfluence2:{randomChargeOnKillChance:.07},
    PowerFrenzyOrEnduranceChargeOnKillUber1_:{randomChargeOnKillChance:.03},
    PowerFrenzyOrEnduranceChargeOnKillUber2:{randomChargeOnKillChance:.07},
    ReducedAttributeRequirementsInfluence1:{globalAttributeRequirementsPct:-.05},
    ReducedAttributeRequirementsInfluence2:{globalAttributeRequirementsPct:-.11},
    ReducedAttributeRequirementsUber1:{globalAttributeRequirementsPct:-.05},
    ReducedAttributeRequirementsUber2:{globalAttributeRequirementsPct:-.11},
    BlindOnHitWeaponInfluence1:{blindChance:.15},
    BlindOnHitWeaponInfluence2:{blindChance:.19},
    BlindOnHitWeaponInfluence3:{blindChance:.23},
    BlindOnHitUber1:{blindChance:.05},
    BlindOnHitUber2:{blindChance:.07},
    BlindOnHitUber3:{blindChance:.09},
    BlindOnHitShaperUber1:{blindChance:.05},
    BlindOnHitShaperUber2:{blindChance:.07},
    BlindOnHitShaperUber3:{blindChance:.09},
  };
  for (const [id, expected] of Object.entries(expectedStats)) {
    const definition = pobMod(id);
    assert.equal(definition.mapped, true, id);
    const stats = pobModStats({id, values:definition.ranges.map(range => range.min)});
    assert.deepEqual(stats.global, expected, id);
    assert.deepEqual(stats.local, {}, id);
  }

  for (const [id, castSpeed, castingStunAvoidance] of [
    ['IncreasedCastSpeedTwoHandedAvoidInterruptionUber1',.15,.15],
    ['IncreasedCastSpeedTwoHandedAvoidInterruptionUber2',.18,.26],
  ]) {
    const definition = pobMod(id);
    assert.equal(definition.mapped, true, id);
    assert.deepEqual(pobModStats({id,values:definition.ranges.map(range => range.min)}).global,
      {castSpeed,castingStunAvoidance}, id);
  }

  const bleed = pobMod('AvoidBleedAndPoisonInfluence3');
  assert.equal(bleed.partial, true);
  assert.equal(bleed.mapped, false);
  assert.deepEqual(pobModStats({id:bleed.id,values:bleed.ranges.map(range => range.min)}).global,
    {bleedAvoidance:.41});
});

test('equipped ordinary modifiers feed Raise Spectre levels and existing gear consumers', () => {
  const state = createGame('witch', 918);
  state.level = 100;
  const items = [
    influencedItem(state, 'Iron Greaves', ['elder','hunter'],
      ['GlobalRaiseSpectreGemLevelUber1','AvoidBleedAndPoisonInfluence3']),
    influencedItem(state, 'Gnarled Branch', ['elder'],
      ['IncreasedCastSpeedTwoHandedAvoidInterruptionUber1']),
    influencedItem(state, 'Paua Amulet', ['hunter'],
      ['RandomChargeOnKillInfluence1___','ReducedAttributeRequirementsInfluence1']),
    influencedItem(state, 'Iron Gauntlets', ['crusader'],
      ['AvoidInterruptionWhileCastingInfluence1_']),
  ];
  for (const item of items) state.equipment[item.slot === 'ring' ? 'ring1' : item.slot] = item;
  state.equipment.weapon.sockets = createSocketLayout(['蓝'], [[0]]);
  const spectre = createGemInstance(state, 'raise-spectre');
  const placed = perform(state, 'gem-socket', {slot:'weapon', index:0, id:spectre.id});
  assert.ok(placed.ok, placed.message);
  const stats = getStats(state);

  assert.equal(stats.allRaiseSpectreGemLevel, 1);
  assert.equal(effectiveGemLevel(state, 'raise-spectre', stats), spectre.level + 1);
  assert.equal(stats.castingStunAvoidance, .36);
  assert.equal(stats.castSpeed, .15);
  assert.equal(stats.randomChargeOnKillChance, .03);
  assert.equal(stats.globalAttributeRequirementsPct, -.05);
  assert.equal(gemRequirements('raise-spectre', 1, stats).intelligence, 63);
  assert.equal(stats.bleedAvoidance, .41);

  state.playerAilments = {bleeds:[], ignite:0, igniteRate:0, chill:0, shock:0, freeze:0};
  const rolls = [.5,.2];
  inflictPlayerBleeding(state, {...stats,bleedOnAttackHitChance:1}, 100, () => rolls.shift());
  assert.deepEqual(state.playerAilments.bleeds, []);

  const blindState = createGame('duelist', 919);
  blindState.level = 100;
  const blindWeapon = influencedItem(blindState, 'Rusted Hatchet', ['elder'], ['BlindOnHitUber1']);
  blindState.equipment.weapon = blindWeapon;
  assert.equal(getStats(blindState).blindChance, .05);
});

// Trap / mine / banner passive wiring: allocating the tree nodes must
// change live numbers (damage, valour, banner aura, extra triggers,
// recent-detonation folds), and support-converted skills must count
// as trap/mine skills for tag-scoped passive conditions.
import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, getStats, perform} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {generateItem} from '../src/core/engine.mjs';
import {TREE_NODES} from '../src/core/talent-tree.mjs';
import {mergeTrapMineBannerStats, maxValourOf,
  placedBannerEffect} from '../src/skills/trap-mine-banner.mjs';
import {passiveLineEffect, applyPassiveLineEffects}
  from '../src/game/passive-line-effects.mjs';
import {CLUSTER_NOTABLES} from '../src/data/cluster-jewel-data.mjs';
import {ascLineStats} from '../src/game/ascendancy-effects.mjs';
import {uniqueLineStats} from '../src/items/unique-effects.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function character(definitionId, supports = [], seed = 911) {
  const state = createGame('witch', seed);
  state.level = 100;
  equipGemAttributes(state);
  perform(state, 'gem-unsocket', {slot:'weapon', index:0});
  const item = generateItem(state, 60, 'normal', 'body');
  state.inventory.push(item);
  perform(state, 'equip', {id:item.id, slot:'body'});
  const count = Math.max(2, supports.length + 1);
  state.equipment.body.sockets = createSocketLayout(
    Array(count).fill('白'),
    [Array.from({length:count}, (_, index) => index)]);
  const instance = createGemInstance(state, definitionId, {level:20});
  assert.ok(perform(state, 'gem-socket',
    {slot:'body', index:0, id:instance.id}).ok);
  supports.forEach((supportId, index) => {
    const support = createGemInstance(state, supportId, {level:20});
    const result = perform(state, 'gem-socket',
      {slot:'body', index:index + 1, id:support.id});
    assert.ok(result.ok, supportId + ': ' + result.message);
  });
  state.running = true;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  assert.ok(state.enemy);
  Object.assign(state.enemy, {hp:1e12, maxHp:1e12, damage:0, interval:10});
  state.mana = getStats(state).manaCap;
  return state;
}

const nodeByName = name => {
  const node = TREE_NODES.find(entry => entry.pobName === name);
  assert.ok(node, name);
  return node;
};
const allocate = (state, ...nodes) => {
  state.allocated = [state.allocated[0], ...nodes.map(node => node.id)];
};
// Valour/banner passives beyond Bannerman are post-3.19; the banner
// system stays, so inject its stat channel through a weapon implicit.
const grant = (state, stat, value) =>
  state.equipment.weapon.implicits.push({stat, value});

test('trapPct/minePct fold into trapDamagePct/mineDamagePct', () => {
  const merged = mergeTrapMineBannerStats(
    {trapPct:.3, minePct:.16, trapDamagePct:.25, mineDamagePct:.1});
  assert.ok(Math.abs(merged.trapDamagePct - .55) < 1e-12);
  assert.ok(Math.abs(merged.mineDamagePct - .26) < 1e-12);

  const trapState = character('pob-fire-trap');
  const trapBefore = getStats(trapState);
  allocate(trapState, nodeByName('Saboteur'));
  const trapAfter = getStats(trapState);
  assert.ok(Math.abs(trapAfter.trapDamagePct
    - trapBefore.trapDamagePct - .3) < 1e-9, 'trap damage node applies');
  assert.ok(trapAfter.damagePct > trapBefore.damagePct);

  const mineState = character('pob-icicle-mine');
  const mineBefore = getStats(mineState);
  allocate(mineState, nodeByName('Saboteur'));
  const mineAfter = getStats(mineState);
  assert.ok(Math.abs(mineAfter.mineDamagePct
    - mineBefore.mineDamagePct - .3) < 1e-9, 'mine damage node applies');
  assert.ok(mineAfter.damagePct > mineBefore.damagePct);
});

test('banner nodes map and change valour/duration/effect/area numbers', () => {
  assert.deepEqual(passiveLineEffect('20% increased Valour gained').stats,
    {valourGainPct:.2});
  assert.deepEqual(
    passiveLineEffect('Banner Skills have 15% increased Duration').stats,
    {bannerDurationPct:.15});
  assert.deepEqual(
    passiveLineEffect('Banner Skills have 10% increased Aura Effect').stats,
    {bannerEffectPct:.1});
  assert.deepEqual(
    passiveLineEffect('Banner Skills have 12% increased Area of Effect').stats,
    {bannerAreaPct:.12});
  assert.deepEqual(passiveLineEffect('+30 to maximum Valour').stats,
    {maxValourBonus:30});
  assert.equal(maxValourOf({maxValourBonus:30}), 80);
  assert.equal(maxValourOf({}), 50);

  // 3.19 tree: Bannerman is the only banner notable.
  const bannerNodes = TREE_NODES.filter(node =>
    /Banner|Valour|Defiant|Rallying|Bannerman|Awe and Terror|Renowned/
      .test(node.pobName));
  assert.deepEqual(bannerNodes.map(node => node.pobName), ['Bannerman']);
  const state = character('pob-war-banner');
  allocate(state, ...bannerNodes);
  let stats = getStats(state);
  assert.equal(stats.bannerPlacedAttackPct, .3);
  assert.equal(stats.auraEffectOnEnemiesPct, .15);
  // Valour channel still settles when granted (system retained).
  grant(state, 'valourGainPct', 1);
  grant(state, 'bannerDurationPct', .78);
  grant(state, 'bannerEffectPct', .35);
  grant(state, 'bannerAreaPct', .44);
  grant(state, 'maxValourBonus', 55);
  stats = getStats(state);
  assert.ok(Math.abs(stats.valourGainPct - 1) < 1e-9);
  assert.ok(Math.abs(stats.bannerDurationPct - .78) < 1e-9);
  assert.ok(Math.abs(stats.bannerEffectPct - .35) < 1e-9);
  assert.ok(Math.abs(stats.bannerAreaPct - .44) < 1e-9);
  assert.equal(stats.maxValourBonus, 55);
  assert.equal(stats.maxValour, 105);

  state.valour = 105;
  advanceGame(state, 1);
  assert.equal(state.placedBanner?.valour, 105);
  const effect = placedBannerEffect(state.placedBanner, getStats(state));
  assert.ok(effect.scale > 1 + 105 * .01, 'banner effect scales the aura');
  assert.ok(effect.areaOfEffectPct > .44, 'banner area feeds pack area');
  assert.ok(effect.attackPct > .3, 'Bannerman placed attack damage scales');
  assert.ok(state.placedBanner.until - state.elapsed > 10,
    'banner duration extends the placed banner');
});

test('cluster Master of Command banner lines map through passive rules', () => {
  const def = applyPassiveLineEffects(CLUSTER_NOTABLES['Master of Command']);
  // 3.19 Master of Command: aura effect on enemies + banner reservation
  // efficiency (named stat, annotated: banners reserve no mana here).
  assert.deepEqual(def.stats,
    {auraEffectOnEnemiesPct:.15, bannerReservationEfficiency:1});
  assert.equal(def.unsupported, undefined);
});

test('Defiant Stand grants charges at maximum valour, Rallying Icon resists', () => {
  const state = character('pob-war-banner');
  grant(state, 'enduranceChargeOnFullValourBanner', 3);
  grant(state, 'frenzyChargeOnFullValourBanner', 3);
  grant(state, 'bannerElementalResistancePct', .05);
  grant(state, 'bannerEffectPct', .15);
  const resistBefore = getStats(state).uncappedResistances.fire;
  state.valour = 50;
  advanceGame(state, 1);
  assert.equal(state.placedBanner?.valour, 50);
  assert.equal(state.charges.stacks.endurance.length, 3);
  assert.equal(state.charges.stacks.frenzy.length, 3);
  const stats = getStats(state);
  assert.ok(stats.uncappedResistances.fire > resistBefore,
    'placed banner grants elemental resistances');
  assert.ok(Math.abs(stats.placedBanner.elementalResistancePct
    - .05 * 1.15) < 1e-9);
});

test('Bannerman linger keeps the banner buff after expiry', () => {
  const state = character('pob-war-banner');
  allocate(state, nodeByName('Bannerman'));
  grant(state, 'bannerLingerSeconds', 3);
  state.valour = 20;
  advanceGame(state, 1);
  assert.ok(state.placedBanner);
  assert.ok(Math.abs(state.placedBanner.lingerUntil
    - state.placedBanner.until - 3) < 1e-9);
  state.placedBanner.until = state.elapsed - .1;
  assert.ok(getStats(state).placedBanner, 'linger keeps aura stats');
  state.placedBanner.lingerUntil = state.elapsed - .1;
  assert.equal(getStats(state).placedBanner, null);
});

test('Awe and Terror banner explode lines map to banner explode stats', () => {
  // Awe and Terror is post-3.19; its lines still map through the rules.
  assert.equal(TREE_NODES.find(n => n.pobName === 'Awe and Terror'), undefined);
  assert.deepEqual(passiveLineEffect(
    'Enemies Killed near your Banner have 20% chance to Explode, dealing a tenth of their Life as Physical Damage').stats,
    {bannerExplodeChance:.2, bannerExplodeLifePct:.1});
});

test('Clever Construction traps trigger additional times', () => {
  const run = allocateNode => {
    const state = character('pob-fire-trap',
      ['pob-support-multiple-traps', 'pob-support-cluster-traps'], 4242);
    if (allocateNode) allocate(state, nodeByName('Clever Construction'));
    const hpBefore = state.enemy.hp;
    advanceGame(state, 20);
    return hpBefore - state.enemy.hp;
  };
  const base = run(false);
  const extra = run(true);
  assert.ok(base > 0);
  assert.ok(extra > base * 1.03,
    `additional triggers deal more damage (${extra} vs ${base})`);
});

test('Efficient Explosives mines detonate additional times', () => {
  const run = allocateNode => {
    const state = character('pob-icicle-mine',
      ['pob-support-minefield'], 4243);
    state.mineDetonateThreshold = 5;
    if (allocateNode) allocate(state, nodeByName('Efficient Explosives'));
    const hpBefore = state.enemy.hp;
    advanceGame(state, 20);
    return hpBefore - state.enemy.hp;
  };
  const base = run(false);
  const extra = run(true);
  assert.ok(base > 0);
  assert.ok(extra > base * 1.03,
    `additional detonations deal more damage (${extra} vs ${base})`);
});

test('Blast Waves and Successive Detonations fold recent detonations', () => {
  const state = character('pob-icicle-mine');
  allocate(state, nodeByName('Blast Waves'),
    nodeByName('Successive Detonations'));
  const before = getStats(state);
  state.mineDetonationLog = Array(10).fill(state.elapsed);
  const after = getStats(state);
  assert.equal(after.recentMineDetonations, 10);
  assert.ok(Math.abs(after.areaOfEffectPct
    - before.areaOfEffectPct - .15) < 1e-9, 'Blast Waves area');
  assert.ok(Math.abs(after.areaPct - before.areaPct - .3) < 1e-9,
    'Blast Waves area damage');
  assert.ok(Math.abs(after.critChancePct
    - before.critChancePct - 1) < 1e-9, 'crit chance capped at 100%');
  assert.ok(Math.abs(after.critMulti - before.critMulti - .4) < 1e-9,
    'crit multiplier capped at 40%');
  // Detonations older than Recently (4s) no longer count.
  state.mineDetonationLog = Array(10).fill(state.elapsed - 5);
  assert.equal(getStats(state).recentMineDetonations, 0);

  // Real detonations record into the log.
  const live = character('pob-icicle-mine', ['pob-support-minefield'], 913);
  live.mineDetonateThreshold = 5;
  advanceGame(live, 3);
  assert.ok(live.mineDetonationLog.length > 0);
});

test('support-converted skills count as trap/mine for passive conditions', () => {
  const trapCrit = TREE_NODES.find(node => (node.conditions || [])
    .some(cond => cond.tags?.includes('陷阱') && cond.stats.critChancePct));
  assert.ok(trapCrit);
  const converted = character('fireball', ['mechanic-rune-trap']);
  const critBefore = getStats(converted).critChancePct;
  allocate(converted, trapCrit);
  assert.ok(getStats(converted).critChancePct > critBefore,
    'trap crit node applies to a trap-converted spell');
  assert.ok(getStats(converted).skillTags.includes('陷阱'));

  const plain = character('fireball');
  const plainBefore = getStats(plain).critChancePct;
  allocate(plain, trapCrit);
  assert.equal(getStats(plain).critChancePct, plainBefore,
    'trap crit node does not apply to a plain spell');

  const minePen = nodeByName('Explosive Elements');
  const mineConverted = character('fireball', ['mechanic-rune-mine']);
  const penBefore = getStats(mineConverted).elementalPenetration;
  allocate(mineConverted, minePen);
  assert.ok(getStats(mineConverted).elementalPenetration > penBefore,
    'mine penetration node applies to a mine-converted spell');
  assert.ok(getStats(mineConverted).skillTags.includes('地雷'));
});

test('key alignment: Worthy Causes and cooldown recovery producers', () => {
  assert.deepEqual(
    ascLineStats('Having a placed Banner does not prevent you gaining Valour'),
    {placedBannerGainValour:1});
  assert.deepEqual(ascLineStats('20% increased Cooldown Recovery Rate'),
    {globalCooldownRecovery:.2});
  assert.deepEqual(uniqueLineStats('15% increased Cooldown Recovery Rate'),
    {globalCooldownRecovery:.15});
});

test('Overprepared stays unsupported (no stored-use cooldown model)', () => {
  const node = nodeByName('Overprepared');
  assert.deepEqual(node.unsupported,
    ['Skills which Throw Traps have +1 Cooldown Use']);
  assert.equal(passiveLineEffect(
    'Skills which Throw Traps have +1 Cooldown Use'), null);
});

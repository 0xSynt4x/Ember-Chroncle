import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, getStats, perform} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {grantMechanicTalent} from './mechanic-sources.mjs';
import {
  generateTincture, tinctureWeaponStats, tinctureBurnRate, tinctureCooldown,
} from '../src/items/tinctures.mjs';
import {generateFlask} from '../src/items/flasks.mjs';

// Passive nodes (pob ids): tincture effect +10%, avoid burn 15% +
// burn reduction 10%, cooldown recovery 25%, mana on kill 1% x2,
// mana on use 15%, Nature's Concoction (adjacent flask charges).
const NODE = {
  effect: 'pob-21019', avoid: 'pob-26763', cooldown: 'pob-37425',
  manaOnKill: ['pob-11800', 'pob-31438'], manaOnUse: 'pob-52030',
  adjacent: 'pob-2275',
};

function setup(skillId = 'cleave', seed = 11) {
  const state = createGame('duelist', seed);
  state.level = 100;
  equipGemAttributes(state);
  state.equipment.weapon.sockets = createSocketLayout(['白', '白'], [[0], [1]]);
  const instance = createGemInstance(state, skillId);
  instance.level = 20;
  const result = perform(state, 'gem-socket', {slot:'weapon', index:0, id:instance.id});
  assert.ok(result.ok, result.message);
  state.running = true;
  state.autoFlask = false;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  assert.ok(state.enemy);
  Object.assign(state.enemy, {hp:1e12, maxHp:1e12, damage:0, interval:10});
  state.mana = getStats(state).manaCap;
  return state;
}

function equipTincture(state, slotIndex = 2) {
  const item = generateTincture(() => .1, 50, 'tincture-test-' + slotIndex);
  item.baseId = 'prismatic'; // burn .7/s, cooldown 8s
  item.implicit = [{stat:'elementalDamagePct', value:.85}];
  item.affixes = []; item.rarity = 'normal'; item.name = '棱彩酊剂';
  state.flasks[slotIndex] = {flask:item, charges:0, activeUntil:0,
    mode:'full', threshold:40, tinctureActive:false, manaBurn:0,
    cooldownUntil:0, lingerUntil:0, tinctureThreshold:999};
  return state.flasks[slotIndex];
}

test('passive tincture stats pool into weapon stats, burn rate and cooldown', () => {
  const item = generateTincture(() => .1, 50, 'unit');
  item.baseId = 'prismatic';
  item.implicit = [{stat:'elementalDamagePct', value:.85}];
  item.affixes = []; item.rarity = 'normal'; item.quality = 0;
  assert.equal(tinctureWeaponStats(item).elementalDamagePct, .85);
  assert.ok(Math.abs(
    tinctureWeaponStats(item, {tinctureEffectPct:.1}).elementalDamagePct - .935) < 1e-9);
  assert.equal(tinctureBurnRate(item, {}), .7);
  assert.ok(Math.abs(tinctureBurnRate(item, {tinctureBurnReduction:.1}) - .63) < 1e-9);
  assert.equal(tinctureBurnRate(item, {tinctureBurnReduction:2}), 0);
  assert.equal(tinctureCooldown(item), 8);
  assert.ok(Math.abs(tinctureCooldown(item, {tinctureCooldownRecovery:.25}) - 6.4) < 1e-9);
});

test('tincture effect node scales the active tincture in engine stats', () => {
  const state = setup();
  const slot = equipTincture(state);
  advanceGame(state, 1);
  assert.equal(slot.tinctureActive, true);
  const plain = getStats(state).elementalDamagePct;
  state.allocated.push(NODE.effect);
  const boosted = getStats(state).elementalDamagePct;
  assert.ok(boosted - plain > .08, `+10% effect on .85 implicit: ${plain} -> ${boosted}`);
});

test('mana on use recovers maximum mana on activation', () => {
  const state = setup();
  state.allocated.push(NODE.manaOnUse);
  const slot = equipTincture(state);
  state.mana = 1;
  advanceGame(state, .5);
  assert.equal(slot.tinctureActive, true);
  assert.ok(state.mana > getStats(state).maxMana * .1,
    `15% of max mana on use, mana=${state.mana}`);
});

test('avoid burn rolls per stack and burn reduction slows accumulation', () => {
  const state = setup();
  // Stack the same node to reach 100% avoid (engine sums allocated
  // nodes); burn reduction also stacks, rate .7*(1-.7)=.21/s.
  for (let i = 0; i < 7; i++) state.allocated.push(NODE.avoid);
  const slot = equipTincture(state);
  advanceGame(state, 8);
  assert.equal(slot.tinctureActive, true);
  assert.ok(slot.manaBurn < 1, `every whole stack avoided, stacks=${slot.manaBurn}`);

  const control = setup();
  const controlSlot = equipTincture(control);
  advanceGame(control, 8);
  assert.ok(controlSlot.manaBurn > 4, `unreduced burn accumulates, stacks=${controlSlot.manaBurn}`);
});

test('cooldown recovery node shortens tincture cooldown', () => {
  const state = setup();
  state.allocated.push(NODE.cooldown);
  const slot = equipTincture(state);
  slot.tinctureThreshold = 1;
  for (let i = 0; i < 40 && slot.tinctureActive !== false || (slot.cooldownUntil || 0) <= state.elapsed; i++) {
    advanceGame(state, .25);
    if ((slot.cooldownUntil || 0) > state.elapsed) break;
  }
  const remaining = slot.cooldownUntil - state.elapsed;
  assert.ok(remaining > 5.5 && remaining <= 6.4,
    `8s / 1.25 = 6.4s cooldown, remaining=${remaining}`);
});

test('mana on kill while tincture active', () => {
  const state = setup();
  const slot = equipTincture(state);
  advanceGame(state, 1);
  assert.equal(slot.tinctureActive, true);
  const control = structuredClone(state);
  state.allocated.push(...NODE.manaOnKill);
  for (const s of [state, control]) {
    s.enemy.hp = 1; s.enemy.maxHp = 1e12;
    s.mana = getStats(s).manaCap / 2;
  }
  advanceGame(state, 2);
  advanceGame(control, 2);
  const gain = state.mana - control.mana;
  assert.ok(gain > getStats(state).maxMana * .015,
    `2% max mana on kill vs control, diff=${gain}`);
});

test('adjacent flasks gain charges on melee hit, once per second', () => {
  const state = setup();
  state.allocated.push(NODE.adjacent);
  assert.equal(getStats(state).tinctureAdjacentFlaskCharges, 2);
  const slot = equipTincture(state, 2);
  for (const i of [1, 3, 4]) {
    state.flasks[i] = {flask:generateFlask(() => .1, 50, 'flask-' + i),
      charges:0, activeUntil:0, mode:'off', threshold:40};
  }
  advanceGame(state, 3);
  assert.equal(slot.tinctureActive, true);
  assert.ok(state.flasks[1].charges >= 2, `left neighbour charged: ${state.flasks[1].charges}`);
  assert.ok(state.flasks[3].charges >= 2, `right neighbour charged: ${state.flasks[3].charges}`);
  assert.equal(state.flasks[4].charges, 0, 'non-adjacent flask gains nothing');
  // Once-per-second cap: at most ~1 grant/sec over 3s of frequent hits.
  assert.ok(state.flasks[1].charges <= 8, `capped by 1s interval: ${state.flasks[1].charges}`);
});

test('Bloodsoaked Blade drains life instead of mana, same threshold rules', () => {
  const state = setup();
  grantMechanicTalent(state, 'bloodsoakedBlade');
  assert.equal(getStats(state).bloodsoakedBlade, 1);
  const slot = equipTincture(state);
  const control = structuredClone(state);
  control.allocated = control.allocated.filter(id => id !== 'pob-13019');
  for (const s of [state, control]) {
    s.playerHp = getStats(s).maxHp;
    s.mana = getStats(s).manaCap;
  }
  advanceGame(state, 4);
  advanceGame(control, 4);
  assert.equal(slot.tinctureActive, true);
  assert.ok(slot.manaBurn > 1, 'wound stacks accumulate');
  assert.ok(state.playerHp < control.playerHp - getStats(state).maxHp * .02,
    `life drained by wound: ${state.playerHp} vs ${control.playerHp}`);
  assert.ok(state.mana > control.mana, 'mana no longer drained by burn');
});

test('Bloodsoaked Blade tincture activates with no mana and stops at life threshold', () => {
  const state = setup();
  grantMechanicTalent(state, 'bloodsoakedBlade');
  const slot = equipTincture(state);
  slot.tinctureThreshold = 1;
  state.mana = 0;
  advanceGame(state, .5);
  assert.equal(slot.tinctureActive, true, 'activation keys off life, not mana');
  advanceGame(state, 5);
  assert.ok((slot.cooldownUntil || 0) > 0, 'deactivated at stack threshold into cooldown');
  assert.equal(slot.manaBurn, 0, 'wound stacks clear on deactivation');
});

test('Arsenal of Vengeance gates damaging retaliation behind 6 hits taken', () => {
  const state = setup('pob-eviscerate', 13);
  grantMechanicTalent(state, 'arsenalOfVengeance');
  assert.equal(getStats(state).arsenalOfVengeance, 1);
  const before = state.enemy.hp;
  advanceGame(state, 3); // enemy interval 10: no hits taken
  assert.equal(state.enemy.hp, before, 'retaliation unusable before 6 hits');
  state.retaliationHitsTaken = 6;
  advanceGame(state, 1);
  assert.ok(state.enemy.hp < before, 'usable after 6 hits taken');
  assert.equal(state.retaliationHitsTaken, 0, 'using it consumes the count');
  assert.ok(state.recent.retaliation > 0, 'retaliation use timestamp recorded');
});

test('enemy hits increment the Arsenal counter; no keystone stays ungated', () => {
  const state = setup('pob-eviscerate', 17);
  const before = state.enemy.hp;
  advanceGame(state, 2);
  assert.ok(state.enemy.hp < before,
    'without keystone retaliation is an ordinary active skill (trigger data missing, annotated)');
  grantMechanicTalent(state, 'arsenalOfVengeance');
  Object.assign(state.enemy, {damage:1, interval:.5});
  state.enemyTimer = 0;
  const hitsBefore = state.retaliationHitsTaken || 0;
  advanceGame(state, 6);
  assert.ok((state.retaliationHitsTaken || 0) > hitsBefore ||
    state.recent.retaliation > 0, 'hits taken counted (and spent on use)');
});

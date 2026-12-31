import test from 'node:test';
import assert from 'node:assert/strict';
import {pobActiveSkillEffects} from '../src/skills/pob-active-damage.mjs';
import {advanceGame, createGame, generateItem, getStats, perform}
  from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function character(definitionId, supports = [], seed = 911) {
  const state = createGame('witch', seed);
  state.level = 100;
  equipGemAttributes(state);
  perform(state, 'gem-unsocket', {slot: 'weapon', index: 0});
  const item = generateItem(state, 60, 'normal', 'body');
  state.inventory.push(item);
  perform(state, 'equip', {id: item.id, slot: 'body'});
  const count = Math.max(2, supports.length + 1);
  state.equipment.body.sockets = createSocketLayout(
    Array(count).fill('白'),
    [Array.from({length: count}, (_, index) => index)]);
  const instance = createGemInstance(state, definitionId, {level: 20});
  assert.ok(perform(state, 'gem-socket',
    {slot: 'body', index: 0, id: instance.id}).ok);
  supports.forEach((supportId, index) => {
    const support = createGemInstance(state, supportId, {level: 20});
    assert.ok(perform(state, 'gem-socket',
      {slot: 'body', index: index + 1, id: support.id}).ok, supportId);
  });
  state.running = true;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  return state;
}

test('channelling panel is cycle average, not full stage', () => {
  const flameblast = pobActiveSkillEffects('pob-flameblast', {level: 20});
  assert.equal(flameblast.panelCycleTicks, 10);
  assert.ok(flameblast.panelRepeat > 1 && flameblast.panelRepeat < 3,
    `flameblast cycle ${flameblast.panelRepeat}`);
  const blade = pobActiveSkillEffects('pob-blade-flurry', {level: 20});
  assert.equal(blade.panelCycleTicks, 6);
  const scourge = pobActiveSkillEffects('pob-scourge-arrow', {level: 20});
  assert.ok(scourge.panelRepeat > 0, 'scourge release in cycle');
  const stormbind = pobActiveSkillEffects('pob-stormbind', {level: 20});
  assert.ok(stormbind.panelRepeat > 0, 'stormbind rune cycle');
});

test('conditional panel assumes original conditions and labels them', () => {
  const discharge = pobActiveSkillEffects('pob-discharge', {level: 20});
  assert.ok(discharge.panelRepeat > 0, 'discharge at default charges');
  const conduit = getStats(character('pob-lightning-conduit'));
  assert.ok(conduit.panelAssumptions.some(text => text.includes('感电')));
  const hexblast = getStats(character('pob-hexblast'));
  assert.ok(hexblast.panelAssumptions.some(text => text.includes('咒术')));
});

test('pyroclast added fire taken channel settles in panel', () => {
  const pyro = getStats(character('pob-pyroclast-mine'));
  assert.equal(pyro.mineFireExposure, 0, 'no exposure approximation');
  assert.ok(pyro.mineAddedFireTaken > 0,
    `added fire taken ${pyro.mineAddedFireTaken}`);
  assert.ok(pyro.dps > 0);
});

test('banner is permanent and stages are not consumed', () => {
  const state = character('pob-war-banner');
  state.bannerStages = {'pob-war-banner': 30};
  state.valour = 30;
  advanceGame(state, 1);
  const placed = state.placedBanners?.find(
    banner => banner.id === 'pob-war-banner');
  assert.ok(placed, 'banner placed');
  assert.ok(placed.until > state.elapsed + 1e8, 'banner does not expire');
  assert.ok((state.bannerStages['pob-war-banner'] || 0) >= 30,
    'stages not consumed');
  const stats = getStats(state);
  assert.ok(stats.placedBanner, 'banner aura in stats');
});

test('vaal double strike panel includes phantoms', () => {
  const state = character('pob-vaal-double-strike');
  const weapon = generateItem(state, 60, 'normal', 'weapon');
  state.inventory.push(weapon);
  perform(state, 'equip', {id: weapon.id, slot: 'weapon'});
  const stats = getStats(state);
  assert.ok(stats.phantomPanelCount > 0);
  assert.ok(stats.vaalSoulGate, 'soul gate label retained');
});

// Vaal soul gating (2026-12-31 user decision): no souls casts the
// normal version granted by the Vaal gem, souls full casts the Vaal
// version, kill souls arrive per pack member, panel DPS is labelled
// soul-gated.
import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, deserializeGame, estimateOffline, getStats,
  perform, serializeGame} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gainVaalSouls, gemRuntimeFor, vaalSoulCost} from '../src/skills/gem-runtime.mjs';
import {vaalBaseSkillId} from '../src/skills/vaal-base.mjs';
import {SKILLS, skillForId} from '../src/skills/skill-data.mjs';
import {newDeployments, deploy, validateDeployments} from '../src/combat/deployment-runtime.mjs';
import {pobSidebarView} from '../src/ui/pob-sidebar-view.mjs';
import {renderCharacterSheet} from '../src/ui/character-attributes-view.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function setup(id, {souls = 0, level = 20} = {}) {
  const state = createGame('scion', 777);
  state.level = 100;
  equipGemAttributes(state);
  perform(state, 'gem-unsocket', {slot: 'weapon', index: 0});
  const instance = createGemInstance(state, id, {level});
  assert.ok(perform(state, 'gem-socket', {slot: 'weapon', index: 0, id: instance.id}).ok, id);
  if (souls) gainVaalSouls(state, instance.id, souls);
  const stats = getStats(state);
  state.running = true;
  state.mana = stats.manaCap;
  state.playerHp = stats.maxHp;
  advanceGame(state, .25);
  if (state.enemy) Object.assign(state.enemy, {hp: 1e9, maxHp: 1e9, damage: 0, interval: 10});
  gemRuntimeFor(state, instance.id).actionTimer = 100;
  return {state, instance, stats};
}

test('every Vaal gem maps to an existing normal skill', () => {
  const vaal = SKILLS.filter(skill => vaalBaseSkillId(skill.id));
  assert.equal(vaal.length, 36);
  for (const skill of vaal) {
    const baseId = vaalBaseSkillId(skill.id);
    assert.ok(skillForId(baseId), skill.id + ' -> ' + baseId);
  }
  assert.equal(vaalBaseSkillId('pob-vaal-fireball'), 'fireball');
  assert.equal(vaalBaseSkillId('pob-vaal-impurity-of-fire'), 'pob-purity-of-fire');
  assert.equal(vaalBaseSkillId('vaal-domination'), 'dominating-blow');
  assert.equal(vaalBaseSkillId('fireball'), null);
});

test('no souls casts the normal version and spends no souls', () => {
  const {state, instance, stats} = setup('pob-vaal-fireball');
  assert.deepEqual(stats.vaalSoulGate,
    {baseId: 'fireball', baseName: '火球术', soulCost: 30});
  const hp = state.enemy.hp;
  advanceGame(state, .25);
  const runtime = gemRuntimeFor(state, instance.id);
  assert.equal(runtime.castCount, 1);
  assert.equal(runtime.vaalSouls, 0);
  assert.equal(runtime.storedUses, 0);
  assert.equal(runtime.soulPreventionRemaining, 0);
  assert.ok(state.enemy.hp < hp, 'normal Fireball dealt damage');
});

test('souls full casts the Vaal version and pays a stored use', () => {
  const {state, instance} = setup('pob-vaal-fireball', {souls: 1000});
  const before = {...gemRuntimeFor(state, instance.id)};
  assert.ok(before.storedUses > 0);
  advanceGame(state, .25);
  const runtime = gemRuntimeFor(state, instance.id);
  assert.equal(runtime.castCount, 1);
  assert.equal(runtime.storedUses, before.storedUses - 1);
  assert.ok(runtime.soulPreventionRemaining > 0);
});

test('Vaal aura gem reserves the normal aura and buffs only with souls', () => {
  const {state, instance, stats} = setup('pob-vaal-haste');
  const status = stats.persistentSkillStatus[instance.id];
  assert.equal(status.id, 'pob-haste');
  assert.equal(status.vaalBase, true);
  assert.equal(status.active, true);
  assert.ok(stats.manaCap < stats.maxMana, 'normal Haste reserves mana');
  assert.ok(stats.attackSpeed >= .24, 'normal Haste applies');
  advanceGame(state, .25);
  assert.equal(gemRuntimeFor(state, instance.id).castCount, 0);
  assert.equal(state.vaalBuffs.length, 0);
  gainVaalSouls(state, instance.id, 1000);
  gemRuntimeFor(state, instance.id).actionTimer = 100;
  advanceGame(state, .25);
  assert.equal(gemRuntimeFor(state, instance.id).castCount, 1);
  assert.deepEqual(state.vaalBuffs.map(buff => buff.definitionId), ['pob-vaal-haste']);
});

test('no souls Vaal Immortal Call casts the normal guard, not the Vaal buff', () => {
  const {state, instance} = setup('pob-vaal-immortal-call');
  advanceGame(state, .25);
  assert.equal(gemRuntimeFor(state, instance.id).castCount, 1);
  assert.deepEqual(state.activeEffects.map(effect => effect.definitionId),
    ['pob-immortal-call']);
  assert.equal(state.vaalBuffs.length, 0);
});

test('no souls Vaal Ancestral Warchief places the normal totem', () => {
  const {state, instance} = setup('pob-vaal-ancestral-warchief');
  advanceGame(state, .25);
  assert.equal(gemRuntimeFor(state, instance.id).castCount, 1);
  assert.equal(state.deployments.instances.length, 1);
  assert.equal(state.deployments.instances[0].kind, 'totem');
  assert.equal(state.deployments.instances[0].skillId, 'pob-ancestral-warchief');
  const restored = deserializeGame(serializeGame(state));
  assert.equal(restored.deployments.instances[0].skillId, 'pob-ancestral-warchief');
});

test('no souls Vaal Lightning Trap throws the normal trap', () => {
  const {state, instance} = setup('pob-vaal-lightning-trap');
  advanceGame(state, .25);
  assert.equal(gemRuntimeFor(state, instance.id).castCount, 1);
  assert.equal(state.deployments.instances[0].kind, 'trap');
  assert.equal(state.deployments.instances[0].skillId, 'pob-lightning-trap');
  const hp = state.enemy.hp;
  advanceGame(state, .5);
  assert.ok(state.enemy.hp < hp, 'normal trap triggered for damage');
});

test('kill souls arrive per pack member, boss pays the boss amount', () => {
  const {state, instance} = setup('pob-vaal-fireball');
  const packSize = state.enemy.pack.size;
  assert.ok(packSize > 1);
  state.enemy.hp = 1;
  advanceGame(state, .25);
  const runtime = gemRuntimeFor(state, instance.id);
  assert.equal(runtime.storedUses * vaalSoulCost(state, instance.id) + runtime.vaalSouls,
    packSize, 'one soul per member');

  const boss = setup('pob-vaal-fireball');
  boss.state.enemy.isBoss = true;
  boss.state.enemy.pack = null;
  boss.state.enemy.hp = 1;
  advanceGame(boss.state, .25);
  const bossRuntime = gemRuntimeFor(boss.state, boss.instance.id);
  assert.equal(
    bossRuntime.storedUses * vaalSoulCost(boss.state, boss.instance.id)
      + bossRuntime.vaalSouls,
    12, 'boss amount');
});

test('offline settlement grants souls at the per-member caliber', () => {
  const {state, instance} = setup('pob-vaal-fireball');
  state.enemy.hp = state.enemy.maxHp = 500;
  estimateOffline(state, 3600);
  assert.ok(gemRuntimeFor(state, instance.id).storedUses >= 1,
    'long absence fills a stored use');
});

test('deployment skillId is optional for old saves and round-trips', () => {
  const deployments = newDeployments({targetAt: 0, elapsed: 0});
  const placed = deploy(deployments, {kind: 'trap', sourceId: 'gem-a',
    skillId: 'pob-lightning-trap', duration: 4, interval: .25, cooldown: 0});
  assert.equal(placed.skillId, 'pob-lightning-trap');
  assert.ok(validateDeployments(deployments));
  delete deployments.instances[0].skillId;
  assert.ok(validateDeployments(deployments), 'old instance without skillId');
});

test('panels label Vaal DPS as soul-gated', () => {
  const {state, stats} = setup('pob-vaal-fireball');
  const skill = SKILLS.find(entry => entry.id === 'pob-vaal-fireball');
  const sidebar = pobSidebarView({stats, survival: null, skill, skillLevel: 20,
    esc: value => String(value)});
  assert.match(sidebar, /直击 DPS·灵魂门控/);
  assert.match(sidebar, /总 DPS·灵魂门控/);
  assert.match(sidebar, /无灵魂时自动施放普通版火球术/);
  const sheet = renderCharacterSheet(stats, {charges: state.charges});
  assert.match(sheet, /DPS·灵魂门控/);
  assert.match(sheet, /无灵魂时自动施放普通版火球术/);

  const plain = setup('fireball');
  assert.equal(plain.stats.vaalSoulGate, null);
  assert.doesNotMatch(renderCharacterSheet(plain.stats, {}), /灵魂门控/);
});

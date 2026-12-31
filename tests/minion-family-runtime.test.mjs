import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, createGame, deserializeGame, generateItem, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {onMinionSkillHit, woundAlly} from '../src/combat/allies.mjs';
import {minionFamilyRulesFor} from '../src/skills/minion-family-rules.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {TREE_NODES} from '../src/core/talent-tree.mjs';
import {supportBonuses} from '../src/core/systems.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';

const STEP = 0.25;
const ENEMY_HP = 1e12;

function character(skillId, seed = 6401) {
  const state = createGame('scion', seed);
  state.level = 100;
  equipGemAttributes(state);
  equipWeapon(state, skillId);
  selectSkill(state, skillId, 0);
  return state;
}

function equipWeapon(state, skillId) {
  const skill = SKILLS.find(candidate => candidate.id === skillId);
  assert.ok(skill, 'missing skill ' + skillId);
  if (skill.weapons.includes(state.equipment.weapon?.weaponType)) return;
  const weapon = generateItem(state, 1, 'normal', 'weapon', skill.weapons[0]);
  state.inventory.push(weapon);
  const result = perform(state, 'equip', {id:weapon.id, slot:'weapon'});
  assert.ok(result.ok, result.message);
}

function ensureLinkedSockets(state, count) {
  const item = state.equipment.weapon;
  const indexes = Array.from({length:count}, (_, index) => index);
  const linkedGroup = item.sockets?.linkGroups?.find(group => indexes.every(index => group.includes(index)));
  if (linkedGroup) return;
  const existing = [...(item.sockets?.gemIds ?? [])];
  const socketCount = Math.max(count, existing.length);
  item.sockets = createSocketLayout(Array(socketCount).fill('白'), [
    Array.from({length:socketCount}, (_, index) => index),
  ]);
  for (let index = 0; index < existing.length; index++) {
    if (existing[index] === null) continue;
    const result = perform(state, 'gem-socket', {slot:'weapon', index, id:existing[index]});
    assert.ok(result.ok, result.message);
  }
}

function socketGem(state, skillId, {index = 0, level = 20, quality = 0} = {}) {
  ensureLinkedSockets(state, index + 1);
  const instance = createGemInstance(state, skillId, {level, quality});
  const result = perform(state, 'gem-socket', {slot:'weapon', index, id:instance.id});
  assert.ok(result.ok, skillId + ': ' + result.message);
  if (SKILLS.find(skill => skill.id === skillId)?.effects?.minion) {
    state.allies.mode = 'minion';
    state.allies.sourceSkillId = skillId;
    state.allies.targetAt = state.enemy?.startedAt ?? null;
    state.allies.ready = state.elapsed;
    state.allies.castReadyAt = state.elapsed;
  }
  return instance;
}

function equippedGem(state, index = 0) {
  const instanceId = state.equipment.weapon.sockets.gemIds[index];
  return instanceId ? state.gemInstances[instanceId] : null;
}

function selectSkill(state, skillId, index = 0) {
  socketGem(state, skillId, {index});
  assert.equal(getStats(state).gemLayout.mainActive, true, skillId + ' should be active');
}

function startIdleEncounter(state) {
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  state.running = true;
  state.autoFlask = false;
  advanceGame(state, STEP);
  assert.ok(state.enemy, 'idle simulation should create an enemy');
  Object.assign(state.enemy, {hp:ENEMY_HP, maxHp:ENEMY_HP, damage:0, interval:100});
}

function advanceUntil(state, predicate, message, seconds = 40) {
  const deadline = state.elapsed + seconds;
  while (!predicate(state) && state.elapsed < deadline) advanceGame(state, STEP);
  assert.ok(predicate(state), message);
}

function setEnemyHp(state, hp) {
  if (!state.enemy) advanceGame(state, STEP);
  assert.ok(state.enemy, 'idle simulation should have an enemy');
  Object.assign(state.enemy, {hp, maxHp:hp, damage:0, interval:100});
}

function killNextEnemy(state, seconds = 15) {
  const kills = state.kills;
  const deadline = state.elapsed + seconds;
  while (state.kills === kills && state.elapsed < deadline) {
    if (!state.enemy) advanceGame(state, STEP);
    if (!state.enemy) continue;
    setEnemyHp(state, 1);
    advanceGame(state, STEP);
  }
  assert.ok(state.kills > kills, 'the current automatic build should kill its target');
}

function configAndRules(state) {
  const config = getStats(state).minionSpec;
  const gem = equippedGem(state);
  assert.ok(config, gem?.definitionId + ' should resolve its PoB minion config');
  // Runtime consumes effective quality (instance + socket-colour bonus)
  // via the gemQuality projection; mirror that here.
  return {config, rules:minionFamilyRulesFor(config.sourceId,
    {level:gem.level, quality:state.gemQuality[gem.definitionId] ?? gem.quality})};
}

function addSupport(state, id, quality = 20) {
  const emptyIndex = state.equipment.weapon.sockets.gemIds.findIndex(instanceId => instanceId === null);
  const index = emptyIndex < 0 ? state.equipment.weapon.sockets.gemIds.length : emptyIndex;
  socketGem(state, id, {index, quality});
}

function nextHitBy(state, actor, actionId) {
  const previousAt = state.allies.lastAllyHit?.at ?? -1;
  advanceUntil(state, current => current.allies.lastAllyHit?.at > previousAt &&
    current.allies.lastAllyHit.actor === actor &&
    (!actionId || current.allies.lastAllyHit.actionId === actionId),
  actor + ' should perform ' + (actionId || 'an action'));
  return state.allies.lastAllyHit;
}

function collectHitsByUnit(state, unitId, seconds, includeInitial = false) {
  const initial = state.allies.lastAllyHit;
  const hits = includeInitial && initial?.id === unitId && initial.event === 'hit' ? [initial] : [];
  let lastAt = initial?.id === unitId ? initial.at : -1;
  const deadline = state.elapsed + seconds;
  while (state.elapsed < deadline) {
    advanceGame(state, STEP);
    const hit = state.allies.lastAllyHit;
    if (hit?.id === unitId && hit.event === 'hit' && hit.at !== lastAt) {
      hits.push(hit);
      lastAt = hit.at;
    }
  }
  return hits;
}

test('坠落僵尸无需尸体，落地命中一次并死亡', () => {
  const state = character('summon-zombie-falling');
  startIdleEncounter(state);
  advanceUntil(state, current => current.allies.units.length > 0, 'falling zombie');
  const unit = state.allies.units[0];
  assert.equal(unit.onSummonAction, 'GAZombieCorpseGroundImpact');
  advanceGame(state, STEP);
  assert.equal(state.allies.hits, 1);
  assert.ok(state.enemy.directDamage > 0);
  assert.equal(state.allies.deaths, 1);
  assert.equal(state.allies.units.length, 0);
  assert.equal(state.allies.corpsesConsumed, 0);
});

test('骷髅法师按冷、火、雷轮换投射物法术', () => {
  const state = character('summon-skeletons-mages');
  startIdleEncounter(state);
  for (const element of ['Cold', 'Fire', 'Lightning']) {
    const hit = nextHitBy(state, 'RaisedSkeletonCaster', 'SkeletonMinionProjectile' + element);
    assert.ok(hit.damage > 0);
  }
});

test('陨石火焰魔像首次落地命中后留下燃烧地面并切换到喷火', () => {
  const state = character('summon-flame-golem-meteor');
  startIdleEncounter(state);
  const hit = nextHitBy(state, 'SummonedFlameGolem', 'FireElementalMeteorSummoned');
  assert.ok(hit.damage > 0);
  assert.ok(state.enemy.ailments.some(effect => effect.sourceActionId === hit.actionId && effect.damageType === 'fire'));
  const spray = nextHitBy(state, 'SummonedFlameGolem', 'FireElementalFlameRedSummoned');
  assert.equal(spray.id, hit.id);
  assert.ok(state.enemy.dotDamage > 0);
});

test('碎裂寒冰魔像低生命时先释放冰矛新星再自爆', () => {
  const state = character('summon-ice-golem-shattering');
  startIdleEncounter(state);
  advanceUntil(state, current => current.allies.units.length > 0, 'ice golem');
  const unit = state.allies.units[0];
  unit.hp = unit.maxHp / 4;
  advanceGame(state, STEP);
  assert.deepEqual(unit.lowLifeActionsFired, ['IceElementalSpearSummonedDeathNova', 'DeathExplodeIceElementalSummoned']);
  assert.equal(state.allies.hits, 2);
  assert.equal(state.allies.deaths, 1);
  assert.ok(state.enemy.chillTime > 0);
  assert.equal(state.allies.units.length, 0);
});

test('探测机兽在挂机中维持 PoB 冰缓与感电', () => {
  const state = character('summon-skitterbots', 6402);
  const {rules} = configAndRules(state);
  startIdleEncounter(state);
  advanceGame(state, 4);
  assert.equal(getStats(state).minionReservation.active, true);
  assert.deepEqual(state.allies.units.map(unit => unit.actor).sort(), [...rules.special.skitterbots.actors].sort());
  assert.ok(state.enemy.chillTime > 0 && state.enemy.chill > 0);
  assert.ok(state.enemy.shockTime > 0 && state.enemy.shock > 0);
});

test('召唤幻灵辅助可在普通命中技能下召唤、行动并存档', () => {
  const state = character('fireball', 6403);
  addSupport(state, 'summon-phantasm');
  const support = supportBonuses(state).minionSupport.phantasm;
  assert.ok(support.limit > 0 && support.rareUniqueHitChance > 0);
  startIdleEncounter(state);
  Object.assign(state.enemy, {rarity:'rare', hp:900_000_000, maxHp:900_000_000});
  advanceUntil(state, current => current.allies.units.some(unit => unit.family === 'support-phantasm'),
    'a rare enemy hit should create a support phantasm');
  const phantom = state.allies.units.find(unit => unit.family === 'support-phantasm');
  assert.equal(state.allies.mode, 'off');
  assert.ok(phantom.damageScale > 0);
  const previousHits = state.allies.hits;
  advanceUntil(state, current => current.allies.hits > previousHits,
    'the phantasm should attack while the selected skill is not a minion skill');
  state.enemy.interval = 2;
  assert.doesNotThrow(() => deserializeGame(serializeGame(state)));
});

test('Fresh Meat 激励期间召唤物按 PoB 数值降低物理承伤', () => {
  const state = character('summon', 6405);
  addSupport(state, 'fresh-meat');
  startIdleEncounter(state);
  advanceUntil(state, current => current.allies.units.length > 0,
    'skeletons should be summoned before checking Fresh Meat');
  const unit = state.allies.units[0];
  const stats = getStats(state);
  unit.hp = unit.maxHp;
  unit.frenzyUntil = state.elapsed + 2;
  woundAlly(state, stats, 100, unit);
  const freshLoss = unit.maxHp - unit.hp;
  unit.hp = unit.maxHp;
  unit.frenzyUntil = 0;
  woundAlly(state, stats, 100, unit);
  const normalLoss = unit.maxHp - unit.hp;
  assert.ok(freshLoss < normalLoss);
});

test('召唤物武器增伤词缀会提高实际骷髅命中伤害', () => {
  const encounterWithMinionDamage = withDamage => {
    const state = createGame('witch', 6406);
    state.level = 100;
    equipGemAttributes(state);
    const base = ITEM_BASES.find(item => item.english === 'Calling Wand');
    const weapon = generateItem(state, 100, 'normal', 'weapon', base.weaponType);
    applyBase(weapon, base, () => .5);
    weapon.rarity = 'rare';
    if (withDamage) weapon.suffixes.push(makePobMod(weapon, 'MinionDamageOnWeapon1', () => .99999));
    state.inventory.push(weapon);
    assert.ok(perform(state, 'equip', {id:weapon.id, slot:'weapon'}).ok);
    socketGem(state, 'summon');
    startIdleEncounter(state);
    advanceGame(state, 5);
    return state.allies.damage;
  };
  const baseDamage = encounterWithMinionDamage(false);
  const increasedDamage = encounterWithMinionDamage(true);
  assert.ok(increasedDamage > baseDamage * 1.18,
    'the PoB minion damage modifier should apply in the minion action loop');
});

test('召唤技能品质进入 PoB 单位上限与生命配置', () => {
  const state = character('summon-zombie');
  const normal = getStats(state).minionSpec;
  socketGem(state, 'summon-zombie', {quality:20});
  const quality = getStats(state).minionSpec;
  assert.equal(quality.limit, normal.limit + 1);
  assert.equal(quality.familyRules.quality, 20);
});

const golemStats = [
  ['summon-chaos-golem', [['chaosResistancePct', 'chaosResistance']]],
  ['summon-ice-golem', [['criticalStrikeChancePct', 'critChancePct'], ['accuracy', 'accuracy']]],
  ['summon-flame-golem', [['damagePct', 'damagePct'], ['areaOfEffectPct', 'areaPct']]],
  ['summon-lightning-golem', [['attackAndCastSpeedPct', 'attackSpeed'], ['attackAndCastSpeedPct', 'castSpeed'], ['manaRegenerationPerMinute', 'manaRegen']]],
  ['summon-stone-golem', [['lifeRegenerationPerMinute', 'regen'], ['defencesPct', 'armorPct'], ['defencesPct', 'evasionRatingPct'], ['defencesPct', 'energyShieldPct']]],
];

for (const [skillId, fields] of golemStats) {
  test(skillId + ' applies its PoB buff to live character stats', () => {
    const state = character(skillId, 6410);
    const before = getStats(state);
    const {rules} = configAndRules(state);
    const buffs = rules.special.golemBuffs;
    assert.ok(buffs);
    startIdleEncounter(state);
    advanceUntil(state, current => current.allies.units.some(unit => unit.kind === 'golem'),
      skillId + ' should automatically summon a golem');
    const after = getStats(state);
    let checkedDefense = false;
    for (const [sourceField, statField] of fields) {
      if ((buffs[sourceField] || 0) > 0) {
        assert.ok(after[statField] > before[statField],
          skillId + ' should raise ' + statField + ' from ' + sourceField);
        if (sourceField === 'defencesPct') checkedDefense = true;
      }
    }
    if (buffs.defencesPct) {
      const expected = before.evasionRatingPct + buffs.defencesPct / 100;
      assert.equal(after.evasionRatingPct, expected,
        'the PoB defence buff should enter the shared increased modifier once');
    }
    if ((buffs.defencesPct || 0) > 0) assert.ok(checkedDefense, 'the character should have a positive PoB defence to scale');
  });
}

test('拾荒食腐魔像消耗临时尸体释放强化骨刺，冷却时保留新尸体', () => {
  const state = character('summon-carrion-golem-scavenging');
  const desecrate = socketGem(state, 'pob-desecrate', {index: 1});
  gemRuntimeFor(state, desecrate.id).cooldownRemaining = 10000;
  startIdleEncounter(state);
  const first = nextHitBy(state, 'SummonedCarrionGolem', 'BoneGolemCascadeEmpowered');
  const unit = state.allies.units[0];
  assert.equal(unit.corpsesConsumed, 1);
  assert.equal(state.allies.corpses, 5, 'Desecrate floor replenishes');
  assert.equal(unit.nextCorpseActionAt, first.at + 5);
  advanceGame(state, 4.75);
  assert.equal(state.allies.corpses, 5);
  assert.equal(unit.corpsesConsumed, 1, 'cooldown keeps it from consuming again');
  advanceGame(state, STEP);
  assert.equal(state.allies.corpses, 5);
  assert.equal(unit.corpsesConsumed, 2);
  assert.equal(state.allies.lastAllyHit.actionId, first.actionId);
});

test('食腐魔像对同一 PoB 行动应用附近非魔像友军增伤', () => {
  const state = character('summon-carrion-golem', 6412);
  addSupport(state, 'summon-phantasm');
  const {rules} = configAndRules(state);
  const support = supportBonuses(state).minionSupport;
  startIdleEncounter(state);
  const first = nextHitBy(state, 'SummonedCarrionGolem');
  const actionId = first.actionId;
  assert.ok(actionId, 'minion hit events should identify the PoB action');

  const chance = support.phantasm.killChance;
  const attempts = Math.min(100, Math.ceil(Math.log(1e-6) / Math.log(1 - chance)) + 2);
  for (let index = 0; index < attempts &&
      !state.allies.units.some(unit => unit.family === 'support-phantasm'); index++) {
    killNextEnemy(state);
  }
  assert.ok(state.allies.units.some(unit => unit.family === 'support-phantasm'));
  setEnemyHp(state, ENEMY_HP);
  const next = nextHitBy(state, 'SummonedCarrionGolem', actionId);
  const nearby = state.allies.units.filter(unit =>
    unit.family !== 'summon-carrion-golem' && unit.family !== 'summon-reaper').length;
  const carrion = rules.special.carrion;
  const increased = Math.min(carrion.maximumNearbyMinionDamagePct,
    nearby * carrion.damagePerNearbyNonGolemMinionPct) / 100;
  const expectedRatio = (1 + support.damagePct + increased) / (1 + support.damagePct);
  // Compare against the same enemy without the nearby minion: the enemy
  // that produced the phantasm has different mitigation from `first`'s.
  state.allies.units = state.allies.units.filter(unit => unit.family !== 'support-phantasm');
  const without = nextHitBy(state, 'SummonedCarrionGolem', actionId);
  assert.ok(Math.abs(next.damage / without.damage - expectedRatio) < 0.03,
    'nearby-minion bonus should follow the PoB action and family rules, ratio=' +
      next.damage / without.damage + ' expected=' + expectedRatio + ' first=' + JSON.stringify(first) +
      ' next=' + JSON.stringify(next) + ' without=' + JSON.stringify(without) +
      ' nearby=' + nearby + ' action=' + actionId);
});

test('食腐魔像的物理附伤按增益效果缩放并只加给非魔像召唤物', () => {
  const state = character('summon-carrion-golem', 6420);
  socketGem(state, 'summon-carrion-golem', {quality:20});
  for (const pobId of [15167, 24872, 34506]) {
    const node = TREE_NODES.find(value => value.pobId === pobId);
    assert.ok(node, 'missing PoB node ' + pobId);
    state.allocated.push(node.id);
  }
  addSupport(state, 'summon-phantasm');
  const {rules} = configAndRules(state);
  startIdleEncounter(state);
  const chance = supportBonuses(state).minionSupport.phantasm.killChance;
  const attempts = Math.min(100, Math.ceil(Math.log(1e-6) / Math.log(1 - chance)) + 2);
  for (let index = 0; index < attempts &&
      !state.allies.units.some(unit => unit.family === 'support-phantasm'); index++) {
    killNextEnemy(state);
  }
  assert.ok(state.allies.units.some(unit => unit.family === 'support-phantasm'));

  const enabled = structuredClone(state);
  const disabled = structuredClone(state);
  const disabledGolem = disabled.allies.units.find(unit => unit.family === 'summon-carrion-golem');
  assert.ok(disabledGolem);
  disabledGolem.special.golemBuffs.addedPhysicalDamageMin = 0;
  disabledGolem.special.golemBuffs.addedPhysicalDamageMax = 0;
  setEnemyHp(enabled, ENEMY_HP);
  setEnemyHp(disabled, ENEMY_HP);

  const enabledStats = getStats(enabled);
  const effect = 1 + enabledStats.golemBuffEffectPct;
  assert.equal(enabledStats.minionAddedPhysicalDamageMin,
    rules.special.golemBuffs.addedPhysicalDamageMin * effect);
  assert.equal(enabledStats.minionAddedPhysicalDamageMax,
    rules.special.golemBuffs.addedPhysicalDamageMax * effect);

  const enabledPhantasmHit = nextHitBy(enabled, 'SummonedPhantasm');
  const disabledPhantasmHit = nextHitBy(disabled, 'SummonedPhantasm');
  assert.ok(enabledPhantasmHit.damage > disabledPhantasmHit.damage,
    'the active Carrion Golem should add physical damage to non-golem minion hits');

  const enabledGolemHit = nextHitBy(enabled, 'SummonedCarrionGolem');
  const disabledGolemHit = nextHitBy(disabled, 'SummonedCarrionGolem');
  assert.equal(enabledGolemHit.damage, disabledGolemHit.damage,
    'the physical damage buff must not add damage to golem hits');
});

test('开膛夺魂镰被动跟随，重施时才冲刺斩击', () => {
  const state = character('summon-reaper-eviscerating');
  startIdleEncounter(state);
  advanceUntil(state, current => current.allies.units.length > 0, 'reaper');
  const unit = state.allies.units[0];
  assert.equal(unit.attackMode, 'none');
  state.stunTimer = 3;
  advanceGame(state, 2);
  assert.equal(state.allies.hits, 0);
  const hit = nextHitBy(state, 'SummonedReaper', 'SummonedReaperUltimate');
  assert.equal(unit.id, hit.id);
  assert.equal(unit.recastAt, hit.at - STEP);
  assert.ok(hit.damage > 0);
});

test('夺魂镰吞噬支持召唤的友军并获得 PoB 临时增益', () => {
  const state = character('summon-reaper', 6414);
  addSupport(state, 'summon-phantasm');
  const {rules} = configAndRules(state);
  const consume = rules.special.reaper.consumeBuff;
  startIdleEncounter(state);
  advanceUntil(state, current => current.allies.units.some(unit => unit.family === 'summon-reaper'));
  const chance = supportBonuses(state).minionSupport.phantasm.killChance;
  const attempts = Math.min(100, Math.ceil(Math.log(1e-6) / Math.log(1 - chance)) + 2);
  for (let index = 0; index < attempts &&
      !state.allies.units.some(unit => unit.family === 'support-phantasm'); index++) {
    killNextEnemy(state);
  }
  assert.ok(state.allies.units.some(unit => unit.family === 'support-phantasm'));
  const phantasmIds = state.allies.units.filter(unit => unit.family === 'support-phantasm').map(unit => unit.id);
  advanceGame(state, Math.max(STEP, consume.cooldown + STEP));
  const reaper = state.allies.units.find(unit => unit.family === 'summon-reaper');
  assert.ok(reaper);
  assert.ok(reaper.reaperBuffUntil > state.elapsed);
  assert.ok(reaper.nextConsumeAt > state.elapsed);
  assert.ok(phantasmIds.some(id => !state.allies.units.some(unit => unit.id === id)),
    'the Reaper should remove the consumed minion id from the active army');
});

test('圣物只在玩家命中触发 PoB Nova，双方回复持续四秒并可存档恢复', () => {
  const state = character('summon-holy-relic', 6415);
  const {rules} = configAndRules(state);
  const beforeStats = getStats(state);
  state.playerHp = beforeStats.maxHp * 0.8;
  startIdleEncounter(state);
  advanceUntil(state, current => current.allies.units.some(unit => unit.actor === 'HolyLivingRelic'));
  const relic = state.allies.units.find(unit => unit.actor === 'HolyLivingRelic');
  assert.ok(relic.conditions.attackHitTrigger);
  assert.equal(getStats(state).regen, beforeStats.regen, 'the Relic should not grant regeneration before a hit');
  const stats = getStats(state);
  onMinionSkillHit(state, stats, supportBonuses(state, stats), {isAttack:true, amount:0});
  assert.equal(state.allies.holyRelicBoonUntil, 0, 'a missed attack must not start the boon');
  advanceUntil(state, current => current.allies.holyRelicBoonUntil > current.elapsed,
    'a player attack hit should activate the Relic boon');
  assert.equal(state.allies.lastAllyHit?.actor, 'HolyLivingRelic');
  const playerRegen = rules.special.holyRelic.playerLifeRegenerationPerMinute *
    rules.special.holyRelic.skillBuffEffectMultiplier / 60;
  assert.ok(Math.abs(getStats(state).regen - beforeStats.regen - playerRegen) < 1e-7);
  state.playerHp = getStats(state).maxHp * 0.4;
  const playerHpAtTrigger = state.playerHp;
  relic.hp = 1;
  relic.conditions.attackHitTrigger = false;
  advanceGame(state, STEP);
  assert.ok(state.playerHp > playerHpAtTrigger);
  assert.ok(relic.hp > 1, 'the minion regeneration must come from the live boon window');
  const until = state.allies.holyRelicBoonUntil;
  state.enemy.hp = 1e9;state.enemy.maxHp = 1e9;state.enemy.damage = 0;state.enemy.interval = 10;
  const restored = deserializeGame(serializeGame(state));
  assert.equal(restored.allies.holyRelicBoonUntil, until);
  assert.ok(getStats(restored).regen > beforeStats.regen, 'save and load should preserve an active boon');
  const restoredRelic = restored.allies.units.find(unit => unit.actor === 'HolyLivingRelic');
  assert.ok(restoredRelic);
  restoredRelic.hp = 1;
  advanceGame(restored, until - restored.elapsed + STEP);
  assert.ok(restored.elapsed > until);
  assert.equal(getStats(restored).regen, beforeStats.regen, 'player regeneration stops after four seconds');
  restoredRelic.hp = 1;
  advanceGame(restored, STEP);
  assert.equal(restoredRelic.hp, 1, 'minion regeneration stops after four seconds');
});

test('阵亡的普通魔像会按 PoB 自动重施入口补回', () => {
  const state = character('summon-flame-golem', 6416);
  const {config} = configAndRules(state);
  assert.equal(config.trigger, 'cast-and-resummon');
  startIdleEncounter(state);
  advanceUntil(state, current => current.allies.units.some(unit => unit.kind === 'golem'));
  const initial = state.allies.units.find(unit => unit.kind === 'golem');
  const id = initial.id;
  const deaths = state.allies.deaths;
  initial.hp = 0;
  advanceGame(state, STEP);
  assert.equal(state.allies.deaths, deaths + 1);
  const window = Math.max(config.castInterval || 0, config.cooldown || 0, getStats(state).interval) + 2;
  advanceUntil(state, current => current.allies.units.some(unit => unit.kind === 'golem' && unit.id !== id),
    'the normal automatic cast loop should replace the fallen golem', window);
});

test('角色真实阵亡和八秒复苏后保留主技能并自动重新召唤', () => {
  const state = character('summon-flame-golem', 6417);
  const {config} = configAndRules(state);
  startIdleEncounter(state);
  advanceUntil(state, current => current.allies.units.some(unit => unit.kind === 'golem'),
    'the initial golem should be automatically summoned');

  const initial = state.allies.units.find(unit => unit.kind === 'golem');
  const initialId = initial.id;
  const deaths = state.deaths;
  state.playerHp = 1;
  Object.assign(state.enemy, {hp:ENEMY_HP, maxHp:ENEMY_HP, damage:ENEMY_HP, interval:STEP});
  state.enemyTimer = 0;
  advanceUntil(state, current => current.deaths > deaths,
    'an actual enemy hit should kill the player', 10);

  assert.equal(state.running, true);
  assert.equal(state.allies.mode, 'minion');
    assert.equal(state.allies.sourceSkillId, equippedGem(state).definitionId);
  assert.equal(state.allies.units.length, 0);
  assert.ok(state.recovery > 0);
  const respawnWindow = state.recovery + Math.max(config.castInterval || 0, config.cooldown || 0,
    getStats(state).interval) + 3;
  advanceUntil(state, current => current.allies.mode === 'minion' &&
    current.allies.sourceSkillId === equippedGem(current).definitionId &&
    current.allies.units.some(unit => unit.kind === 'golem' && unit.id !== initialId),
  'the preserved main skill should cast a new golem after the recovery pause', respawnWindow);
});


import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, deserializeGame, generateItem, getStats,
  perform, serializeGame, validateSaveState} from '../src/core/engine.mjs';
import {CharacterStore, CHARACTER_KEY} from '../src/core/character-store.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {gemRuntimeFor, gainVaalSouls} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const storage = () => {
  const values = new Map();
  return {values, getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)};
};

function delayedCharacter() {
  const state = createGame('witch', 2077);
  state.level = 100;
  equipGemAttributes(state);
  const starter = state.equipment.weapon;
  assert.ok(perform(state, 'gem-unsocket', {itemId: starter.id, index: 0}).ok);
  const gems = {};
  for (const [slot, definitions] of Object.entries({
    weapon: ['pob-orb-of-storms', 'pob-support-arcane-surge'],
    body: ['pob-blade-vortex', 'pob-spark', 'pob-support-faster-casting'],
    helmet: ['pob-vaal-fireball'],
  })) {
    const item = slot === 'weapon' ? starter : generateItem(state, 1, 'normal', slot);
    state.equipment[slot] = item;
    item.sockets = createSocketLayout(definitions.map(() => '白'),
      [definitions.map((_, index) => index)]);
    definitions.forEach((definitionId, index) => {
      const gem = createGemInstance(state, definitionId);
      gems[definitionId] = gem;
      const result = perform(state, 'gem-socket', {slot, index, id: gem.id});
      assert.ok(result.ok, result.message);
    });
  }
  state.running = true;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp: 1e9, maxHp: 1e9, damage: 0, interval: 10});
  state.enemy.pack.lastHp = 1e9;
  gainVaalSouls(state, gems['pob-vaal-fireball'].id, 30);
  for (const gem of Object.values(gems)) {
    gemRuntimeFor(state, gem.id).actionTimer = 100;
  }
  advanceGame(state, .25);
  assert.ok(state.enemy.activeQueue?.length, '真实施放创建延迟结算队列');
  assert.ok(state.enemy.activeTimers?.length, '真实施放创建持续技能计时器');
  return {state, gems};
}

function settlement(state) {
  // Undefined source inputs are omitted by JSON; absence has the same meaning.
  return JSON.parse(JSON.stringify({elapsed: state.elapsed, seed: state.seed, actionCount: state.actionCount,
    hp: state.playerHp, mana: state.mana, enemyHp: state.enemy?.hp,
    pack: state.enemy?.pack, activeQueue: state.enemy?.activeQueue,
    activeTimers: state.enemy?.activeTimers, activeState: state.pobActiveSkillState,
    runtime: state.gemRuntime, spent: state.arcaneSurgeSpentByInstance || {}}));
}

test('多个主动技能的当前存档可直读与名册读入，后续延迟结算一致', () => {
  const {state} = delayedCharacter();
  const mem = storage(), store = new CharacterStore(mem);
  const id = store.create(state, '多主动');
  store.save(id, state);
  const loaded = new CharacterStore(mem).load(id);
  const exported = deserializeGame(serializeGame(state));
  assert.deepEqual(settlement(loaded), settlement(state));
  assert.deepEqual(settlement(exported), settlement(state));
  advanceGame(state, 2);
  advanceGame(loaded, 2);
  advanceGame(exported, 2);
  assert.deepEqual(settlement(loaded), settlement(state));
  assert.deepEqual(settlement(exported), settlement(state));
});

test('复制当前角色重发实例编号，保留延迟队列、计时器和秘能波动来源', () => {
  const {state, gems} = delayedCharacter();
  const mem = storage(), store = new CharacterStore(mem);
  const orbId = gems['pob-orb-of-storms'].id;
  state.arcaneSurgeSpentByInstance = {[orbId]: 2};
  store.create(state, '原角');
  const copy = deserializeGame(serializeGame(state));
  const beforeQueue = copy.enemy.activeQueue.length;
  const beforeTimers = copy.enemy.activeTimers.length;
  const oldIds = new Set(Object.keys(copy.gemInstances));
  const copyId = store.create(copy, '副本');
  assert.notEqual(copy.entityNamespace, state.entityNamespace);
  assert.equal(copy.enemy.activeQueue.length, beforeQueue);
  assert.equal(copy.enemy.activeTimers.length, beforeTimers);
  for (const action of [...copy.enemy.activeQueue, ...copy.enemy.activeTimers]) {
    assert.ok(copy.gemInstances[action.instanceId]);
    assert.equal(oldIds.has(action.instanceId), false, '动作指向复制后的实例');
  }
  const copiedOrbId = copy.equipment.weapon.sockets.gemIds[0];
  assert.deepEqual(copy.arcaneSurgeSpentByInstance, {[copiedOrbId]: 2});
  const reloaded = new CharacterStore(mem).load(copyId);
  assert.deepEqual(settlement(reloaded), settlement(copy));
  advanceGame(copy, 1);
  advanceGame(reloaded, 1);
  assert.deepEqual(settlement(reloaded), settlement(copy));
});

for (const [label, corrupt, expected] of [
  ['空装备仓库下的非法共享通货', roster => {roster.sharedCurrency.chaos = .5;}, /通货/],
  ['空装备仓库下的非法赛季库存', roster => {roster.sharedLeague.lifeforce.wild = -1;}, /赛季/],
  ['共享宝石非法等级', roster => {
    const [key, gem] = Object.entries(JSON.parse(roster.characters[0].save).gemInstances)[0];
    roster.sharedGemInstances[key] = {...gem, level: 0};
  }, /宝石/],
]) test(`${label}拒绝加载且不覆盖原始记录`, () => {
  const mem = storage(), store = new CharacterStore(mem);
  const id = store.create(createGame('witch', 61), '新角色');
  const roster = JSON.parse(mem.values.get(CHARACTER_KEY));
  assert.deepEqual(roster.sharedStash, []);
  corrupt(roster);
  const text = JSON.stringify(roster);
  mem.values.set(CHARACTER_KEY, text);
  const fresh = new CharacterStore(mem);
  assert.throws(() => fresh.load(id), expected);
  assert.equal(mem.values.get(CHARACTER_KEY), text);
});

test('非法主动技能快照在自动保存前拒绝，保留上一份可读记录', () => {
  const {state} = delayedCharacter();
  const mem = storage(), store = new CharacterStore(mem);
  const id = store.create(state, '校验');
  const text = mem.values.get(CHARACTER_KEY);
  state.enemy.activeQueue[0].options.trapSpeed = 0;
  assert.throws(() => validateSaveState(state), /主动技能/);
  assert.throws(() => store.save(id, state), /主动技能/);
  assert.equal(mem.values.get(CHARACTER_KEY), text);
  assert.ok(new CharacterStore(mem).load(id));
});

test('损坏的角色快照根值在合并共享库存前报错，不写回名册', () => {
  const mem = storage(), store = new CharacterStore(mem);
  const id = store.create(createGame('witch', 62), '格式校验');
  const roster = JSON.parse(mem.values.get(CHARACTER_KEY));
  for (const save of ['null', '[]', '1', '{']) {
    roster.characters[0].save = save;
    const text = JSON.stringify(roster);
    mem.values.set(CHARACTER_KEY, text);
    assert.throws(() => new CharacterStore(mem).load(id), /存档/);
    assert.equal(mem.values.get(CHARACTER_KEY), text);
  }
});

function singleDelayedSkill(id, {level = 1, empower = false, classId = 'witch', weaponType} = {}) {
  const state = createGame(classId, 2088);
  state.level = 100;
  equipGemAttributes(state);
  assert.ok(perform(state, 'gem-unsocket', {slot:'weapon', index:0}).ok);
  if (weaponType) state.equipment.weapon = generateItem(state, 1, 'normal', 'weapon', weaponType);
  state.equipment.weapon.sockets = createSocketLayout(empower ? ['白','白'] : ['白'],
    [empower ? [0,1] : [0]]);
  const gem = createGemInstance(state, id, {level});
  assert.ok(perform(state, 'gem-socket', {slot:'weapon', index:0, id:gem.id}).ok);
  if (empower) {
    const support = createGemInstance(state, 'pob-support-empower', {level:3});
    assert.ok(perform(state, 'gem-socket', {slot:'weapon', index:1, id:support.id}).ok);
  }
  state.running = true;
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp:1e9, maxHp:1e9, damage:0, interval:10});
  state.enemy.pack.lastHp = 1e9;
  gemRuntimeFor(state, gem.id).actionTimer = 100;
  advanceGame(state, .25);
  return {state, gem};
}

for (const [id, baseId] of [
  ['pob-vaal-blade-vortex', 'pob-blade-vortex'],
  ['pob-vaal-storm-call', 'pob-storm-call'],
  ['pob-vaal-cold-snap', 'pob-cold-snap'],
  ['pob-vaal-blight', 'pob-blight'],
]) test(`${id}无魂普通版的延迟动作与持续伤害可存读`, () => {
  const {state, gem} = singleDelayedSkill(id);
  assert.equal(gemRuntimeFor(state, gem.id).storedUses, 0);
  assert.ok([...(state.enemy.activeQueue || []).map(cast => cast.id),
    ...state.enemy.ailments.map(effect => effect.sourceActionId)].includes(baseId));
  validateSaveState(state);
  const loaded = deserializeGame(serializeGame(state));
  advanceGame(state, 1);
  advanceGame(loaded, 1);
  assert.deepEqual(settlement(loaded), settlement(state));
  const corrupt = JSON.parse(serializeGame(loaded));
  const action = corrupt.enemy.activeQueue?.[0] || corrupt.enemy.ailments[0];
  if (action) {
    if (action.options) action.id = 'pob-spark';
    else action.sourceActionId = 'pob-spark';
    assert.throws(() => deserializeGame(JSON.stringify(corrupt)), /主动技能/,
      '只允许该Vaal宝石自己的普通版映射，拒绝任意技能来源');
  }
});

test('Orb状态保留生效等级与品质来源，移除赋予并升级本体后仍按已施放计时器恢复', () => {
  const {state, gem} = singleDelayedSkill('pob-orb-of-storms', {empower:true});
  const original = state.enemy.activeTimers[0];
  assert.equal(original.options.level, 3);
  gemRuntimeFor(state, gem.id).cooldownRemaining = 100;
  for (let i = 0; i < 36; i++) advanceGame(state, 1);
  assert.ok(state.pobActiveSkillState[gem.id].orbHits > 10,
    '赋予提高上限，真实计时器超过裸1级的10次');
  assert.ok(perform(state, 'gem-unsocket', {slot:'weapon', index:1}).ok);
  gem.level = 2;
  gem.quality = 10;
  const snapshot = state.pobActiveSkillState[gem.id].source.orbHits;
  assert.equal(snapshot.level, 3);
  assert.equal(snapshot.quality, 0);
  validateSaveState(state);
  const loaded = deserializeGame(serializeGame(state));
  advanceGame(state, 4);
  advanceGame(loaded, 4);
  assert.deepEqual(settlement(loaded), settlement(state));
  const corrupt = JSON.parse(serializeGame(loaded));
  corrupt.pobActiveSkillState[gem.id].orbHits = 999;
  assert.throws(() => deserializeGame(JSON.stringify(corrupt)), /主动技能/,
    '仍按真实来源等级限制状态计数');
});

test('电光领域非orb计时器复用写读规则并拒绝伪造种类', () => {
  const {state} = singleDelayedSkill('pob-galvanic-field');
  assert.ok(state.enemy.activeTimers?.some(timer => timer.kind === 'wait-for-shock'));
  validateSaveState(state);
  const loaded = deserializeGame(serializeGame(state));
  advanceGame(state, .5);
  advanceGame(loaded, .5);
  assert.deepEqual(settlement(loaded), settlement(state));
  const corrupt = JSON.parse(serializeGame(loaded));
  corrupt.enemy.activeTimers[0].kind = 'volley';
  assert.throws(() => deserializeGame(JSON.stringify(corrupt)), /主动技能/);
});

test('碎骨真实施放的创伤使用3.19持续键，存读后按同一时钟消退', () => {
  const {state, gem} = singleDelayedSkill('pob-boneshatter', {weaponType:'mace'});
  assert.ok(gemRuntimeFor(state, gem.id).castCount > 0);
  const trauma = state.pobActiveSkillState[gem.id];
  assert.ok(trauma.trauma > 0);
  assert.ok(Number.isFinite(trauma.traumaUntil));
  assert.equal(trauma.traumaUntil, state.elapsed + 6);
  validateSaveState(state);
  const loaded = deserializeGame(serializeGame(state));
  advanceGame(state, 1);
  advanceGame(loaded, 1);
  assert.deepEqual(settlement(loaded), settlement(state));
});

test('火葬无亵渎时排除尸爆段，读档恢复相同的后续喷发队列', () => {
  const {state, gem} = singleDelayedSkill('pob-cremation');
  assert.ok(gemRuntimeFor(state, gem.id).castCount > 0);
  assert.ok(state.enemy.activeQueue.length);
  assert.ok(state.enemy.activeQueue.every(cast => cast.options.excludeCorpseSegments));
  validateSaveState(state);
  const loaded = deserializeGame(serializeGame(state));
  advanceGame(state, 2);
  advanceGame(loaded, 2);
  assert.deepEqual(settlement(loaded), settlement(state));
});

test('主动效果保存前同读档校验，过期效果及近期战吼窗口只在投影中过滤', () => {
  const {state} = singleDelayedSkill('pob-molten-shell');
  assert.equal(state.activeEffects.length, 1);
  const mem = storage(), store = new CharacterStore(mem);
  const id = store.create(state, '护盾校验');
  const before = mem.values.get(CHARACTER_KEY);
  const effect = state.activeEffects[0], originalPool = effect.absorbLeft;
  effect.absorbLeft = -1;
  assert.throws(() => validateSaveState(state), /主动效果状态无效/);
  assert.throws(() => store.save(id, state), /主动效果状态无效/);
  assert.equal(mem.values.get(CHARACTER_KEY), before);
  assert.ok(new CharacterStore(mem).load(id));

  effect.absorbLeft = originalPool;
  advanceGame(state, 10);
  state.activeEffects = [effect];
  state.warcryEvents = [{definitionId:'pob-enduring-cry', at:1}];
  validateSaveState(state);
  const loaded = deserializeGame(serializeGame(state));
  assert.deepEqual(loaded.activeEffects, []);
  assert.deepEqual(loaded.warcryEvents, []);
  assert.equal(state.activeEffects.length, 1, '保存不修改运行时效果数组');
  assert.equal(state.warcryEvents.length, 1, '保存不修改运行时事件数组');
});

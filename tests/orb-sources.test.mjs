import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chargeEvent, chargeSnapshot, grantSkillCharge, chargeSources, createCharges, fillCharges,
  rollChargeEvent, syncCharges, tickCharges,
} from '../src/combat/charges.mjs';
import {
  advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, runDummy, serializeGame,
} from '../src/core/engine.mjs';
import {exportBuild, importBuild} from '../src/core/builds.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {makePobMod, pobMod} from '../src/items/pob-mods.mjs';
import {TREE_NODES} from '../src/core/talent-tree.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';

const noDraw = () => assert.fail('该事件不应消耗随机数');
// Gem warcries only (self-selected warcry engine deleted): the warcry
// charge source is a socketed Enduring Cry gem, nothing else.
const enduringGemState = {
  equipment: {weapon: {sockets: {gemIds: ['cry-gem']}}},
  gemInstances: {'cry-gem': {id: 'cry-gem', definitionId: 'pob-enduring-cry'}},
};
const noWarcryGemState = {equipment: {}, gemInstances: {}};
const reload = s => deserializeGame(serializeGame(s));
function setActionTimer(s, value) {
  const active = equippedGemGroups(s).flatMap(group => group.active).find(member => member.instance);
  assert.ok(active, 'expected an equipped active gem instance');
  gemRuntimeFor(s, active.instance.id).actionTimer = value;
}

function socketActiveGem(s, instance) {
  assert.ok(instance, 'expected the starter active gem instance');
  const item = s.equipment.weapon;
  item.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
  const result = perform(s, 'gem-socket', {slot:'weapon', index:0, id:instance.id});
  assert.ok(result.ok, result.message);
}

test('命中、战吼和受击独立于六种获球几率，暴击击杀每色各判定两次', () => {
  const stats = {
    frenzyChargeOnCrit: .1, powerChargeOnCrit: .2, enduranceChargeOnCrit: .3,
    frenzyChargeOnKill: .4, powerChargeOnKill: .5, enduranceChargeOnKill: .6,
  };
  const sources = chargeSources(noWarcryGemState, stats, () => false);
  assert.equal(sources.warcry, false, 'no socketed Enduring Cry, no warcry source');
  const c = createCharges({enabled:true, sources});
  chargeEvent(c, 'boss-hit', {frenzy:1, power:1});
  assert.throws(() => chargeEvent(c, 'warcry', {endurance:3}), /Unknown charge event/);
  // Being hit grants nothing by itself and never consumes endurance.
  assert.deepEqual(c.stacks, {frenzy:[], power:[], endurance:[]});
  assert.equal(c.stats.generated, 0);
  const rolls = [.1, .19, .29, .39, .5, .59];
  rollChargeEvent(c, 'crit', stats, () => rolls.shift());
  assert.deepEqual(c.stacks, {frenzy:[], power:[10], endurance:[10]});
  chargeEvent(c, 'boss-kill', {power:1, endurance:1});
  rollChargeEvent(c, 'kill', stats, () => rolls.shift());
  assert.deepEqual(rolls, []);
  // The kill does not clear anything; power refreshes to a full 10 seconds.
  assert.deepEqual(c.stacks, {frenzy:[10], power:[10], endurance:[10,10]});
  assert.equal(c.stats.hits, 1);
  assert.equal(c.stats.kills, 1);
  assert.equal(c.stats.generated, 4);
});

test('关闭、缺少来源、错误事件、满层及必定获得均跳过随机判定', () => {
  const stats = {frenzyChargeOnCrit:1.2, powerChargeOnKill:.25, enduranceChargeOnCrit:-.1};
  const sources = chargeSources(enduringGemState, {...stats, callToArms:true}, () => false);
  assert.equal(sources.warcry, true, 'socketed Enduring Cry gem is the warcry charge source');
  // Call to Arms alone (no socketed cry) grants nothing; another cry
  // gem socketed does not count either.
  assert.equal(chargeSources(noWarcryGemState, {callToArms:true}, () => false).warcry, false);
  const otherCry = {
    equipment: {weapon: {sockets: {gemIds: ['cry-gem']}}},
    gemInstances: {'cry-gem': {id: 'cry-gem', definitionId: 'pob-intimidating-cry'}},
  };
  assert.equal(chargeSources(otherCry, {}, () => false).warcry, false);
  // An unsocketed Enduring Cry instance in the bag is not a source.
  assert.equal(chargeSources(
    {equipment: {}, gemInstances: enduringGemState.gemInstances}, {}, () => false).warcry, false);
  assert.equal(sources.frenzyChargeOnCrit, 1);
  assert.equal(sources.enduranceChargeOnCrit, 0);
  rollChargeEvent(createCharges(), 'kill', stats, noDraw);
  const c = createCharges({enabled:true, sources});
  assert.throws(() => rollChargeEvent(c, 'hit', stats, noDraw), /Unknown charge roll/);
  rollChargeEvent(c, 'crit', {...stats, powerChargeOnCrit:.5}, noDraw);
  rollChargeEvent(c, 'kill', {}, noDraw);
  assert.deepEqual(c.stacks, {frenzy:[10], power:[], endurance:[]});
  fillCharges(c);
  rollChargeEvent(c, 'kill', stats, noDraw);
  assert.deepEqual(chargeSnapshot(c).stacks, {frenzy:3, power:3, endurance:3});
});

test('辅助、战吼与概率来源可以叠加，替换同色来源保留原计时', () => {
  const stats = {frenzyChargeOnCrit:.25, enduranceChargeOnKill:.5};
  const sources = chargeSources(enduringGemState, stats, (type,id) => type === 'orb' && id === 'frenzy');
  const c = createCharges({enabled:true, sources});
  chargeEvent(c, 'hit', {frenzy:1});
  rollChargeEvent(c, 'crit', stats, () => .1);
  grantSkillCharge(c, 'endurance');
  rollChargeEvent(c, 'kill', stats, () => .1);
  tickCharges(c);
  syncCharges(c, stats);
  assert.deepEqual(c.stacks, {frenzy:[9.75,9.75], power:[], endurance:[9.75,9.75]});
  syncCharges(c, {frenzyChargeOnKill:.2});
  assert.deepEqual(c.stacks, {frenzy:[9.75,9.75], power:[], endurance:[]});
  syncCharges(c, {});
  assert.equal(c.enabled, false);
});

function act(s, action, payload) {
  const result = perform(s, action, payload);
  assert.ok(result.ok, result.message);
}

function equip(s, english, influences, ids) {
  const base = ITEM_BASES.find(row => row.english === english);
  const gear = generateItem(s, 100, 'normal', base.slot, base.weaponType);
  applyBase(gear, base);
  gear.rarity = 'rare';
  if (influences.length) gear.influences = influences;
  for (const id of ids) {
    const affix = makePobMod(gear, id, () => .999999);
    assert.ok(affix, id);
    gear[pobMod(id).side].push(affix);
  }
  s.inventory.push(gear);
  act(s, 'equip', {id:gear.id});
}

function encounter(classId) {
  const s = createGame(classId, 42);
  const activeInstance = equippedGemGroups(s).flatMap(group => group.active)
    .find(member => member.instance)?.instance;
  s.level = 100;
  if (classId === 'warrior') {
    equip(s, 'Rusted Hatchet', ['redeemer','shaper'], [
      'FrenzyChargeOnKillInfluenceMaven', 'EnduranceChargeOnKillInfluence2', 'GainEnduranceChargeOnCritUber1',
    ]);
  } else if (classId === 'templar') {
    equip(s, 'Driftwood Sceptre', ['redeemer'], ['PowerChargeOnKillInfluence2']);
  } else {
    equip(s, 'Crude Bow', ['shaper'], ['CriticalMultiplierSupportedTwoHandedUber2']);
    equip(s, 'Serrated Arrow Quiver', [], ['bench:551']);
  }
  socketActiveGem(s, activeInstance);
  // No orb strategy action exists: equipping a charge source enables
  // the charges by itself, and kills never clear them.
  assert.equal(s.charges.enabled, true);
  assert.equal('strategy' in s.charges, false);
  s.running = true;
  s.mana = getStats(s).manaCap;
  s.playerHp = getStats(s).maxHp;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e6, maxHp:1e6, interval:10});
  return s;
}

function strike(s, seed, kill = false) {
  if (kill) s.enemy.hp = 1;
  s.seed = seed;
  setActionTimer(s, getStats(s).interval);
  advanceGame(s, .25);
  assert.equal(s.lastHit.at, s.elapsed);
  assert.equal(s.kills, Number(kill));
}

test('双势力锈斧可击杀获绿红球和暴击获红球，升华词缀使绿球持续十五秒', () => {
  const s = encounter('warrior');
  const stats = getStats(s);
  assert.equal(stats.frenzyChargeOnKill, .1);
  assert.equal(stats.enduranceChargeOnKill, .1);
  assert.equal(stats.enduranceChargeOnCrit, .1);
  assert.equal(stats.frenzyChargeDurationPct, .5);
  const crit = structuredClone(s);
  strike(crit, 320);
  assert.equal(crit.lastHit.crit, true);
  assert.deepEqual(crit.charges.stacks, {frenzy:[], power:[], endurance:[10]});
  // Kill seed re-derived after combat RNG consumption changed (same as the
  // ranger case below); wiring verified by rate: ~19% any-charge, ~1% both.
  strike(s, 126, true);
  assert.equal(s.lastHit.crit, false);
  assert.deepEqual(s.charges.stacks, {frenzy:[15], power:[], endurance:[10]});
  assert.equal(s.charges.duration.frenzy, 15);
  assert.equal(s.charges.duration.endurance, 10);
  assert.deepEqual(s.charges.cap, {frenzy:3, power:3, endurance:3});
  assert.equal(s.charges.sources.frenzyChargeOnKill, .1);
  assert.equal(s.charges.sources.enduranceChargeOnKill, .1);
  assert.equal(s.charges.sources.enduranceChargeOnCrit, .1);
  assert.deepEqual(reload(s).charges, s.charges);
  const box = importBuild(exportBuild(s));
  assert.deepEqual(box.charges.sources, s.charges.sources);
  assert.deepEqual(box.charges.duration, s.charges.duration);
  assert.equal(box.charges.stats.generated, 0);
});

test('救赎者权杖仅在击杀时获蓝球，击杀后保留不清空', () => {
  const s = encounter('templar');
  assert.equal(getStats(s).powerChargeOnKill, .1);
  const boss = structuredClone(s);
  boss.enemy.isBoss = true;
  strike(boss, 14);
  assert.equal(boss.lastHit.crit, true);
  assert.equal(boss.charges.stats.generated, 0);
  strike(s, 15, true); // seed re-derived, see warrior case above
  // The killing blow grants the charge and nothing clears it afterwards.
  assert.deepEqual(s.charges.stacks.power, [10]);
  assert.equal(s.charges.stats.generated, 1);
  assert.equal(s.charges.stats.kills, 1);
  assert.equal(perform(s, 'orb', {id:'clear'}).ok, false);
  assert.deepEqual(s.charges.stacks.power, [10]);
});

test('塑界者弓和工艺箭袋分别提供暴击蓝绿球，卸下箭袋仅移除绿球', () => {
  const s = encounter('ranger');
  assert.equal(getStats(s).powerChargeOnCrit, .1);
  assert.equal(getStats(s).frenzyChargeOnCrit, .05);
  // Seeds re-derived after combat RNG consumption changed: non-crit,
  // crit gaining only frenzy, then crit gaining power.
  strike(s, 1);
  assert.equal(s.lastHit.crit, false);
  assert.equal(s.charges.stats.generated, 0);
  strike(s, 964);
  assert.equal(s.lastHit.crit, true);
  assert.deepEqual(s.charges.stacks.frenzy, [10]);
  strike(s, 417);
  assert.deepEqual(s.charges.stacks, {frenzy:[9.75], power:[10], endurance:[]});
  s.running = false;
  assert.equal(s.charges.sources.frenzyChargeOnCrit, .05);
  act(s, 'unequip', {id:s.equipment.offhand.id});
  assert.deepEqual(s.charges.stacks, {frenzy:[], power:[10], endurance:[]});
  assert.deepEqual(reload(s).charges, s.charges);
  assert.equal(s.charges.sources.powerChargeOnCrit, .1);
  assert.equal(s.charges.sources.frenzyChargeOnCrit, 0);
  assert.equal(getStats(s).mechanicAccess.orbs.powerChargeOnCrit, .1);
  act(s, 'unequip', {id:s.equipment.weapon.id});
  assert.equal(s.charges.enabled, false);
  assert.equal(perform(s, 'orb', {id:'retain'}).ok, false);
});

test('读档逐项重算获球来源，拒绝伪造几率或移除已有字段', () => {
  const s = encounter('warrior');
  for (const key of Object.keys(s.charges.sources).filter(key => key.includes('ChargeOn')&&typeof s.charges.sources[key]==='number')) {
    for (const chance of [undefined, null, true, -1, 1.1, .37]) {
      const copy = structuredClone(s);
      copy.charges.sources[key] = chance;
      assert.throws(() => reload(copy), /三色球/, `${key} ${chance}`);
    }
  }
});

test('概率获球在木桩中独立模拟，在线与离线按相同种子生成相同的球和掉落', () => {
  const s = encounter('warrior');
  s.enemy.hp = 1;
  s.seed = 23;
  setActionTimer(s, getStats(s).interval);
  const before = structuredClone(s);
  const options = {seconds:10, boss:true, full:true};
  assert.deepEqual(runDummy(s, options), runDummy(s, options));
  assert.deepEqual(s, before);
  const save = serializeGame(s);
  const offline = deserializeGame(save);
  const live = deserializeGame(save);
  claimOffline(offline, 120);
  for (let i = 0; i < 480; i++) advanceGame(live, .25);
  assert.ok(live.charges.stats.generated > 1);
  assert.equal(live.charges.stats.kills, live.kills);
  assert.deepEqual(offline, live);
});

test('随机三色球天赋自动启用，读档和离线结算保持一致', () => {
  const s = createGame('scion', 9182);
  s.level = 100;
  const target = TREE_NODES.find(node => node.pobId === 47471);
  act(s, 'allocate-path', {nodeId:target.id});
  for (const pobId of [35737,31137,47471]) {
    const node = TREE_NODES.find(candidate => candidate.pobId === pobId);
    assert.ok(s.allocated.includes(node.id), `missing allocated PoB node ${pobId}`);
  }
  assert.equal(getStats(s).randomChargeOnKillChance,.12);
  assert.equal(getStats(s).mechanicAccess.orb,true);
  assert.equal(s.charges.enabled,true);
  assert.equal(s.charges.sources.randomChargeOnKillChance,.12);
  assert.deepEqual(s.charges.duration, {frenzy:10, power:10, endurance:10});
  assert.deepEqual(s.charges.cap, {frenzy:3, power:3, endurance:3});

  const uiState = reload(s);
  assert.equal(uiState.charges.enabled,true);
  assert.equal(uiState.charges.sources.randomChargeOnKillChance,.12);
  assert.deepEqual(uiState.charges, s.charges);

  s.running = true;
  s.autoFlask = false;
  advanceGame(s,.25);
  assert.ok(s.enemy);
  Object.assign(s.enemy,{hp:1,maxHp:1,interval:10});
  setActionTimer(s, getStats(s).interval);
  const save = serializeGame(s);
  const restored = deserializeGame(save);
  assert.equal(getStats(restored).randomChargeOnKillChance,.12);
  assert.deepEqual(restored.charges,s.charges);

  const offline = deserializeGame(save), live = deserializeGame(save);
  claimOffline(offline,120);
  for (let i=0; i<480; i++) advanceGame(live,.25);
  assert.ok(offline.charges.stats.kills>0);
  assert.ok(offline.charges.stats.generated>0);
  assert.ok(offline.charges.stats.generated<=offline.charges.stats.kills);
  assert.equal(offline.charges.stats.kills,offline.kills);
  assert.deepEqual(offline,live);
});

test('PoB 两条随机格挡获球词缀沿用球体开关、读档和离线事件',()=>{
  for(const [id,influence] of [
    ['GainRandomChargeOnBlockInfluence1','hunter'],
    ['GainRandomChargeOnBlockUber1__','shaper'],
  ]){
    const s=createGame('warrior',9261);s.level=100;
    equip(s,'Splintered Tower Shield',[influence],[id]);
    assert.equal(getStats(s).randomChargeOnBlockChance,1,id);
    assert.equal(s.charges.enabled,true,id);
    assert.equal(s.charges.sources.randomChargeOnBlockChance,1,id);
    s.running=true;s.autoFlask=false;
    advanceGame(s,.25);
    assert.ok(s.enemy);
    Object.assign(s.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:.25,isBoss:false});
    s.enemyTimer=0;
    const save=serializeGame(s);
    const restored=reload(s);
    assert.deepEqual(restored.charges,s.charges);
    assert.equal(getStats(restored).randomChargeOnBlockChance,1,id);
    const offline=deserializeGame(save),live=deserializeGame(save);
    claimOffline(offline,120);
    for(let tick=0;tick<480;tick++)advanceGame(live,.25);
    assert.ok(offline.charges.stats.generated>0,id);
    assert.deepEqual(offline,live,id);
  }
});

test('发球来源登记表：逐来源 available 且 grant 真入账，源码发球键无漏登记', async () => {
  const {CHARGE_GRANT_SOURCES, chargeTypeAvailable} =
    await import('../src/combat/charges.mjs');
  const {readdirSync, readFileSync} = await import('node:fs');
  for (const [key, types] of Object.entries(CHARGE_GRANT_SOURCES)) {
    const stats = key === 'warcry' ? {} : {[key]: 1};
    const state = key === 'warcry' ? enduringGemState : noWarcryGemState;
    const fromGem = (kind, type) => kind === 'orb' && key === type;
    const sources = chargeSources(state, stats, fromGem);
    for (const type of ['frenzy', 'power', 'endurance'])
      assert.equal(chargeTypeAvailable(sources, type), types.includes(type),
        `${key} -> ${type}`);
    const c = createCharges({enabled: true, sources});
    syncCharges(c, sources, stats);
    assert.equal(c.enabled, true, `${key} keeps charges enabled`);
    for (const type of types) {
      grantSkillCharge(c, type, () => .99);
      const alt = {frenzy: 'affliction', power: 'absorption',
        endurance: 'brutal'}[type];
      assert.ok(c.stacks[type].length + c.alt[alt].length
        + c.alt.brine.length > 0, `${key} grants ${type}`);
    }
    // Sync again: granted stacks of an available colour are kept.
    syncCharges(c, sources, stats);
    for (const type of types)
      assert.ok(c.stacks[type].length + c.alt[
        {frenzy: 'affliction', power: 'absorption',
          endurance: 'brutal'}[type]].length + c.alt.brine.length > 0,
        `${key} keeps ${type} after sync`);
  }
  // Source scan: any grant-shaped stat key used in src must register.
  const allow = new Set([
    'frenzyChargeDurationPct', 'powerChargeDurationPct',
    'enduranceChargeDurationPct', 'enduranceChargeOnHitTaken', 'frenzyCharges', 'powerCharges',
    'enduranceCharges',
  ]);
  const found = new Set();
  const walk = dir => {
    for (const entry of readdirSync(dir, {withFileTypes: true})) {
      const path = `${dir}/${entry.name}`;
      if (entry.isDirectory()) { if (entry.name !== 'data') walk(path); }
      else if (entry.name.endsWith('.mjs'))
        for (const match of readFileSync(path, 'utf8')
            .matchAll(/\b(?:frenzy|power|endurance|random)Charge[A-Za-z]+\b/g))
          found.add(match[0]);
    }
  };
  walk('src');
  for (const key of found)
    assert.ok(key in CHARGE_GRANT_SOURCES || allow.has(key),
      `unregistered charge grant key: ${key}`);
});

import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {ITEM_BASES} from '../src/data/item-base-data.mjs';
import {applyBase} from '../src/items/item-bases.mjs';
import {affixesHaveGroupConflict} from '../src/items/affix-groups.mjs';
import {advanceGame,claimOffline,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {newUtility,retaliationInfo,tickUtility,utilityHit} from '../src/combat/combat-utility.mjs';
import {allyClock} from '../src/combat/allies.mjs';
import {runeClock} from '../src/skills/runes.mjs';
import {makePobMod,pobMod,pobModStats,pobModsForItem} from '../src/items/pob-mods.mjs';
import {TRIGGERS,trigger} from '../src/skills/triggers.mjs';
import {chooseWarcry,tickWarcries,warcryInfo} from '../src/skills/warcries.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {grantMechanicGem} from './mechanic-sources.mjs';

const SOURCE = new URL('../PathOfBuilding-dev/src/Data/ModExplicit.lua', import.meta.url);
const GLOBAL_MODS = [
  {id:'CooldownRecoveryInfluence1',slot:'boots',influence:'crusader',level:75,range:[6,10],weightKey:'boots_crusader',weight:500,affix:'of the Crusade'},
  {id:'CooldownRecoveryInfluence2',slot:'boots',influence:'crusader',level:80,range:[11,15],weightKey:'boots_crusader',weight:500,affix:'of the Crusade'},
  {id:'IncreasedCooldownRecoveryBootsUber1',slot:'boots',influence:'shaper',level:80,range:[10,15],weightKey:'boots_shaper',weight:500,affix:'of Shaping'},
  {id:'IncreasedCooldownRecoveryUber1',slot:'belt',influence:'shaper',level:75,range:[10,15],weightKey:'belt_shaper',weight:800,affix:'of Shaping'},
  {id:'IncreasedCooldownRecoveryUber2_',slot:'belt',influence:'shaper',level:84,range:[16,20],weightKey:'belt_shaper',weight:800,affix:'of Shaping'},
  {id:'CooldownRecoveryHighInfluence1',slot:'belt',influence:'crusader',level:75,range:[10,15],weightKey:'belt_crusader',weight:250,affix:'of the Crusade'},
  {id:'CooldownRecoveryHighInfluence2',slot:'belt',influence:'crusader',level:84,range:[16,20],weightKey:'belt_crusader',weight:250,affix:'of the Crusade'},
];
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, String(actual) + ' != ' + String(expected));

function fixtureItem(s, slot, influences, id, rng = () => .99999) {
  const base = ITEM_BASES.find(item => item.slot === slot);
  assert.ok(base, slot);
  const item = generateItem(s, 100, 'normal', slot);
  applyBase(item, base, () => 0);
  item.rarity = 'rare';
  item.prefixes = [];
  item.suffixes = [];
  item.influences = influences;
  const mod = makePobMod(item, id, rng);
  assert.ok(mod, slot + ' ' + id);
  item[pobMod(id).side].push(mod);
  return item;
}

function equipGlobal(s, id, influences = ['crusader']) {
  const def = GLOBAL_MODS.find(entry => entry.id === id);
  assert.ok(def, id);
  const item = fixtureItem(s, def.slot, influences, id);
  s.equipment[def.slot] = item;
  return item;
}

test('七条自然生成全局冷却恢复词缀与 PoB 原文、部位、势力、等级、权重和范围一致', async (t) => {
  if (!existsSync(SOURCE)) { t.skip('local PoB source snapshot not present'); return; }
  const source = await readFile(SOURCE, 'utf8');
  for (const expected of GLOBAL_MODS) {
    const def = pobMod(expected.id);
    assert.ok(def, expected.id);
    assert.equal(def.side, 'suffixes', expected.id);
    assert.equal(def.name, expected.affix, expected.id);
    assert.equal(def.group, 'GlobalCooldownRecovery', expected.id);
    assert.equal(def.level, expected.level, expected.id);
    assert.deepEqual(def.ranges.map(({min,max}) => [min,max]), [expected.range], expected.id);
    assert.deepEqual(def.effects.map(effect => effect.stats), [['globalCooldownRecovery']], expected.id);
    const weights = Object.fromEntries(def.weights);
    assert.equal(weights[expected.weightKey], expected.weight, expected.id);
    assert.equal(weights.default, 0, expected.id);
    const sourceLine = source.split('\\n').find(line => line.includes('["' + expected.id + '"]'));
    assert.ok(sourceLine, expected.id);
    assert.ok(sourceLine.includes('group = "GlobalCooldownRecovery"'), expected.id);
    assert.ok(sourceLine.includes('level = ' + expected.level), expected.id);
    assert.ok(sourceLine.includes('weightKey = { "' + expected.weightKey + '", "default", }'), expected.id);
    assert.ok(sourceLine.includes('weightVal = { ' + expected.weight + ', 0 }'), expected.id);
    assert.ok(sourceLine.includes('(' + expected.range[0] + '-' + expected.range[1] + ')% increased Cooldown Recovery Rate'), expected.id);
    const item = fixtureItem(createGame('ranger', 800), expected.slot, [expected.influence], expected.id);
    const entry = pobModsForItem(item, 'suffixes').find(candidate => candidate.id === expected.id);
    assert.ok(entry, expected.id + ' legal pool entry');
    assert.equal(entry.influence, expected.influence, expected.id);
    assert.equal(entry.weight, expected.weight, expected.id);
    const stats = pobModStats({id:expected.id, values:def.ranges.map(range => range.max)});
    assert.deepEqual(stats, {local:{},global:{globalCooldownRecovery:expected.range[1] / 100}}, expected.id);
  }
});

test('GlobalCooldownRecovery 词缀同组冲突，专属和非自然来源不误映射为全局', () => {
  const s = createGame('duelist', 801);
  const boots = fixtureItem(s, 'boots', ['crusader'], 'CooldownRecoveryInfluence1');
  const belt = fixtureItem(s, 'belt', ['shaper','crusader'], 'IncreasedCooldownRecoveryUber1');
  const secondBoot = makePobMod(boots, 'CooldownRecoveryInfluence2', () => .99999);
  const secondBelt = makePobMod(belt, 'CooldownRecoveryHighInfluence1', () => .99999);
  assert.ok(secondBoot && secondBelt);
  assert.equal(affixesHaveGroupConflict([...boots.suffixes, secondBoot], a => pobMod(a.id)), true);
  assert.equal(affixesHaveGroupConflict([...belt.suffixes, secondBelt], a => pobMod(a.id)), true);
  const warcry = pobMod('WarcryCooldownSpeedInfluence1');
  assert.ok(warcry);
  assert.equal(pobModStats({id:warcry.id,values:warcry.ranges.map(range => range.min)}).global.globalCooldownRecovery, undefined);
  const trap = pobMod('TrapCooldownRecoveryAndDurationEnhancedMod');
  assert.ok(trap);
  assert.equal(pobModStats({id:trap.id,values:trap.ranges.map(range => range.min)}).global.globalCooldownRecovery, undefined);
  const veiled = pobMod('veiled:JunMasterVeiledGlobalCooldownRecovery');
  assert.ok(veiled);
  assert.equal(veiled.mapped, false);
  assert.equal(pobModStats({id:veiled.id,values:veiled.ranges.map(range => range.min)}).global.globalCooldownRecovery, undefined);
  assert.equal(pobMod('IncreasedCooldownRecoveryBootsUberMaven_').mapped, false);
});

test('战吼、反击、战术和触发技使用全局恢复率，并在换装后保持已启动的截止时间', () => {
  const warcry = equipGemAttributes(createGame('duelist', 802));
  warcry.level = 70;
  equipGlobal(warcry, 'CooldownRecoveryInfluence1');
  assert.equal(chooseWarcry(warcry, 'intimidating').ok, true);
  const warcryStats = getStats(warcry);
  const warcryResult = warcryInfo(warcry, warcryStats);
  near(warcryResult.cooldown, 8 / (1 + (warcryStats.globalCooldownRecovery ?? 0) + (warcryStats.warcryCooldownRecovery ?? 0) + warcryResult.qualityCooldownRecovery));
  warcry.enemy = {startedAt:0,hp:1e9,maxHp:1e9,isBoss:false,rarity:'normal'};
  warcry.mana = 100;
  tickWarcries(warcry, warcryStats, .25);
  assert.ok(warcry.warcries.castRemaining > 0);
  while (warcry.warcries.castRemaining) {
    warcry.elapsed += .25;
    tickWarcries(warcry, warcryStats, .25);
  }
  const warcryCooldown = warcry.warcries.cooldown;
  warcry.equipment.boots = null;
  const unboostedWarcryStats = getStats(warcry);
  tickWarcries(warcry, unboostedWarcryStats, .25);
  near(warcry.warcries.cooldown, warcryCooldown - .25);

  const retaliation = createGame('duelist', 803);
  retaliation.level = 75;
  equipGlobal(retaliation, 'CooldownRecoveryInfluence1');
  retaliation.utility.retaliation = 'crushingFist';
  const retaliationStats = getStats(retaliation);
  const retaliationResult = retaliationInfo(retaliation, retaliationStats);
  near(retaliationResult.cooldown, 4 / (1 + (retaliationStats.globalCooldownRecovery ?? 0) + (retaliationStats.retaliationCooldownRecovery ?? 0)));
  retaliation.enemy = {hp:1e9,maxHp:1e9,isBoss:false,rarity:'normal',ailments:[]};
  retaliation.playerHp = retaliationStats.maxHp;
  utilityHit(retaliation, retaliationStats, true);
  tickUtility(retaliation, retaliationStats, .25, () => .99, () => {});
  assert.ok(retaliation.utility.castRemaining > 0);
  while (retaliation.utility.castRemaining) tickUtility(retaliation, retaliationStats, .25, () => .99, () => {});
  const retaliationCooldown = retaliation.utility.cooldown;
  retaliation.equipment.boots = null;
  const unboostedRetaliationStats = getStats(retaliation);
  tickUtility(retaliation, unboostedRetaliationStats, .25, () => .99, () => {});
  near(retaliation.utility.cooldown, retaliationCooldown - .25);

  const tactic = createGame('ranger', 804);
  tactic.level = 75;
  tactic.running = true;
  equipGlobal(tactic, 'CooldownRecoveryInfluence1');
  assert.equal(perform(tactic, 'flare').ok, true);
  near(tactic.flareReadyAt - tactic.elapsed, 18 / 1.1);
  const flareDeadline = tactic.flareReadyAt;
  tactic.equipment.boots = null;
  near(tactic.flareReadyAt, flareDeadline);
  const ward = createGame('ranger', 805);
  ward.level = 75;
  ward.running = true;
  equipGlobal(ward, 'CooldownRecoveryInfluence1');
  assert.equal(perform(ward, 'ward').ok, true);
  near(ward.guardCast.delay, 12 / 1.1);
  const wardDeadline = ward.wardReadyAt;
  ward.equipment.boots = null;
  near(ward.wardReadyAt, wardDeadline);

  const triggered = createGame('witch', 806);
  triggered.level = 75;
  triggered.running = true;
  equipGlobal(triggered, 'CooldownRecoveryInfluence1');
  grantMechanicGem(triggered, 'trigger', 'period');
  assert.deepEqual(triggered.triggers.active, ['period'], '有效来源自动启用触发技');
  advanceGame(triggered, .25);
  triggered.enemy.hp = triggered.enemy.maxHp = 1e9;
  const triggerStats = getStats(triggered);
  const triggerAt = triggered.elapsed;
  trigger(triggered, triggerStats, ['period'], () => {});
  near(triggered.triggers.ready.period - triggerAt, TRIGGERS.find(item => item.id === 'period').cooldown / 1.1);
});

test('酊剂、陷阱投掷、生命药剂、召唤物行动和主技能间隔不读取全局冷却恢复', () => {
  const s = createGame('duelist', 807);
  s.level = 75;
  s.utility = newUtility();
  s.utility.tincture = 'rosethorn';
  s.utility.active = true;
  s.utility.uses = 1;
  s.mana = 0;
  tickUtility(s, {tinctureCooldownRecovery:0,globalCooldownRecovery:.5,bloodsoakedBlade:false}, .25, () => .99, () => {});
  assert.equal(s.utility.tinctureCooldown, 8);
  const trap = runeClock('trap', {globalCooldownRecovery:.5,trapCooldownRecovery:.2});
  assert.equal(trap.regenSpeed, 1.2);
  const ally = {};
  const allyState = {allies:{mode:'pack',units:[ally]},elapsed:0};
  assert.equal(allyClock(allyState, {globalCooldownRecovery:.5,minionCastSpeed:0,minionAttackSpeed:0}, ally).interval, 1);
  const plain = createGame('ranger', 808);
  plain.level = 75;
  const baseInterval = getStats(plain).interval;
  equipGlobal(plain, 'CooldownRecoveryInfluence1');
  near(getStats(plain).interval, baseInterval);
  plain.running = true;
  plain.autoFlask = true;
  plain.playerHp = 1;
  plain.flaskCharges = 30;
  advanceGame(plain, .25);
  assert.equal(plain.flaskCooldown, 8);
});

test('活动战术冷却保存后在线与离线续算一致', () => {
  const source = createGame('ranger', 809);
  source.level = 75;
  source.running = true;
  equipGlobal(source, 'CooldownRecoveryInfluence1');
  assert.equal(perform(source, 'flare').ok, true);
  const saved = serializeGame(source);
  const live = deserializeGame(saved);
  const offline = deserializeGame(saved);
  advanceGame(live, .25);
  claimOffline(offline, .25);
  assert.deepEqual(offline, live);
  assert.ok(live.flareCast && live.flareReadyAt > live.elapsed);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceGame, createGame, deserializeGame, flaskFraction, generateItem, getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {makePobMod, pobMod} from '../src/items/pob-mods.mjs';
import {drainHit} from '../src/combat/survival.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {grantMechanicGem, grantMechanicTalent} from './mechanic-sources.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const low = () => 0;
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} ≠ ${expected}`);
const reload = s => deserializeGame(serializeGame(s));

function act(s, type, payload) {
  const result = perform(s, type, payload);
  assert.ok(result.ok, `${type} ${result.message}`);
}

function equip(s, english, influence, ids) {
  const base = ITEM_BASES.find(row => row.english === english);
  assert.ok(base, english);
  const slot = base.slot === 'ring' ? 'ring1' : base.slot;
  const gear = generateItem(s, 100, 'normal', slot, base.weaponType);
  applyBase(gear, base, low);
  gear.rarity = 'rare';
  gear.influences = [influence];
  for (const id of ids) {
    const affix = makePobMod(gear, id, low);
    assert.ok(affix, `${english} ${id}`);
    gear[pobMod(id).side].push(affix);
  }
  s.inventory.push(gear);
  act(s, 'equip', {id:gear.id, slot});
}

function character(classId = 'witch') {
  const s = createGame(classId, 42);
  s.level = 100;
  s.autoFlask = false;
  for (const slot of s.flasks) slot.mode = 'off';
  equipGemAttributes(s);
  equip(s, 'Leather Belt', 'elder', ['LifeRecoveryRateUber1']);
  if (classId === 'witch') equip(s, 'Simple Robe', 'crusader', ['EnergyShieldRecoveryRateBodyInfluence1']);
  if(!s.equipment.body)s.equipment.body=generateItem(s,1,'normal','body');
  s.equipment.body.sockets=createSocketLayout(['白','白'],[[0],[1]]);
  for(const [index,id,pool] of [[0,'pob-haste','life'],[1,'pob-vitality','mana']]){
    const instance=createGemInstance(s,id,{level:20});
    const socketed=perform(s,'gem-socket',{slot:'body',index,id:instance.id});
    assert.ok(socketed.ok,socketed.message);
    const reserved=perform(s,'gem-reservation',{instanceId:instance.id,pool});
    assert.ok(reserved.ok,reserved.message);
  }
  return s;
}

function encounter(build) {
  const s = reload(build);
  const stats = getStats(s);
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e6, maxHp:1e6, interval:10, damage:5});
  s.playerHp = stats.maxHp / 2;
  s.mana = stats.manaCap / 2;
  s.barrier = stats.barrierMax / 2;
  s.lastDamageAt = s.elapsed;
  return s;
}

function armPrimarySkill(s){
  const active=equippedGemGroups(s).flatMap(group=>group.active)[0];
  assert.ok(active,'the active gem should remain equipped');
  const runtime=gemRuntimeFor(s,active.instance.id);
  runtime.actionTimer=getStats(s).interval;
  runtime.cooldownRemaining=0;
}

function shieldBuild() {
  const s = character();
  const removed=perform(s,'gem-unsocket',{slot:'weapon',index:0});
  assert.ok(removed.ok,removed.message);
  equip(s, 'Twig Spirit Shield', 'shaper', [
    'AttackerTakesDamage4', 'ShieldSpellBlockPercentage1', 'RecoverLifePercentOnBlockUber1_',
    'RecoverManaPercentOnBlockUber1', 'RecoverEnergyShieldPercentOnBlockUber1',
  ]);
  // Reserve both pools so using the spendable caps as the recovery base would fail.
  return encounter(s);
}

function swing(s, seed) {
  s.seed = seed;
  s.enemyTimer = s.enemy.interval;
  advanceGame(s, .25);
  assert.equal(s.actionCount, 0);
}

// Each seed fixes the evasion, attack block and spell block rolls for one mixed swing.
for (const [label, seed, evaded, attackBlock, spellBlock] of [
  ['直接命中', 10000, false, false, false],
  ['闪避', 1, true, false, false],
  ['仅格挡攻击', 10061, false, true, false],
  ['仅格挡法术', 10025, false, false, true],
  ['同时格挡攻击与法术', 10188, false, true, true],
]) {
  test(`${label}时按物理命中结算反伤，单次挥击至多触发一次三种格挡回复`, () => {
    const s = shieldBuild();
    const stats = getStats(s);
    assert.ok(stats.maxHp < stats.fullLife && stats.manaCap < stats.maxMana && stats.barrierMax > 0);
    const {playerHp, mana, barrier} = s;
    const enemyHp = s.enemy.hp;
    swing(s, seed);
    assert.equal(s.enemy.swings, 1);
    assert.equal(s.lastWound?.at === s.elapsed, !evaded);
    assert.equal(s.recent.blockAttack === s.elapsed, attackBlock);
    assert.equal(s.recent.blockSpell === s.elapsed, spellBlock);
    const reflected = evaded || attackBlock ? 0 : 25;
    near(s.lastWound?.reflected ?? 0, reflected);
    near(enemyHp - s.enemy.hp, reflected);
    near(s.enemy.directDamage, reflected);
    const fraction = attackBlock || spellBlock ? .03 : 0;
    near(s.playerHp - playerHp + (s.lastWound?.amount ?? 0), stats.regen * .25 + stats.fullLife * fraction);
    near(s.mana - mana, stats.manaRegen * .25 + stats.maxMana * fraction);
    near(s.barrier - barrier + (s.lastWound?.absorbed ?? 0), stats.barrierMax * fraction);
  });
}

test('反伤击杀只记录剩余生命，下一帧和读档均不重复结算', () => {
  const s = shieldBuild();
  s.enemy.hp = 7;
  swing(s, 10000);
  assert.equal(s.lastWound.reflected, 7);
  assert.equal(s.kills, 1);
  assert.equal(s.recent.kill, s.elapsed);
  assert.equal(s.combatTelemetry.at(-1).direct, 7);
  assert.equal(s.combatTelemetry.at(-1).total, 7);
  const loaded = reload(s);
  advanceGame(loaded, .25);
  assert.equal(loaded.kills, 1);
  assert.equal(loaded.combatTelemetry.length, 1);
});

for (const [classId, echo, expected] of [['witch',false,8], ['witch',true,16], ['duelist',false,0]]) {
  test(`法术击回按每次命中瞬回 8 点，${classId}${echo ? ' 回响' : ''} 实际回复 ${expected} 点`, () => {
    const build = character(classId);
    if (echo) {
      build.equipment.weapon.sockets=createSocketLayout(['白','白'],[[0,1]]);
      const active=createGemInstance(build,'fireball',{level:1});
      const activeSocket=perform(build,'gem-socket',{slot:'weapon',index:0,id:active.id});
      assert.ok(activeSocket.ok,activeSocket.message);
      const support=createGemInstance(build,'echo',{level:1});
      const supportSocket=perform(build,'gem-socket',{slot:'weapon',index:1,id:support.id});
      assert.ok(supportSocket.ok,supportSocket.message);
    }
    equip(build, 'Iron Ring', 'crusader', ['LifeGainedOnSpellHitInfluence1']);
    const s = encounter(build);
    const stats = getStats(s);
    const before = s.playerHp;
    s.seed = 10000;
    armPrimarySkill(s);
    advanceGame(s, .25);
    assert.equal(s.lastHit.at, s.elapsed);
    assert.ok(s.lastHit.amount > 0);
    near(s.playerHp - before, stats.regen * .25 + expected);
  });
}

test('生命回复和护盾充能分别乘以 1.07 和 1.08，生命药剂持续回复', () => {
  const s = encounter(character());
  const stats = getStats(s);
  const control = structuredClone(s);
  control.equipment.belt.suffixes = [];
  control.equipment.body.suffixes = [];
  const base = getStats(control);
  assert.ok(base.regen > 0 && base.chargeRate > 0);
  near(stats.regen, base.regen * 1.07);
  near(stats.chargeRate, base.chargeRate * 1.08);
  const {playerHp, barrier} = s;
  s.elapsed += stats.chargeDelay;
  advanceGame(s, .25);
  near(s.playerHp - playerHp, base.regen * 1.07 * .25);
  near(s.barrier - barrier, base.chargeRate * 1.08 * .25);
  const before = s.playerHp;
  act(s, 'flask');
  near(s.playerHp, before);
  assert.ok(s.flaskHealing > 0);
  near(s.flaskHealingRate, stats.maxHp * flaskFraction(control, base) / 3);
});

test('持续药剂按生命恢复率放大每帧治疗，读档后仍只应用一次', () => {
  const build = character('ranger');
  const s = encounter(build);
  const control = structuredClone(s);
  const stats = getStats(s);
  const rate = stats.maxHp * flaskFraction(s, stats) / 3;
  act(s, 'flask');
  near(s.playerHp, control.playerHp);
  const loaded = reload(s);
  advanceGame(loaded, .25);
  advanceGame(control, .25);
  near(loaded.playerHp - control.playerHp, rate * 1.07 * .25);
});

test('物理偷取先按每秒上限截断，再乘生命恢复率，额外回复不提前消耗偷取池', () => {
  const build = character('duelist');
  equip(build, 'Iron Ring', 'crusader', ['LifeLeechPermyriadSuffix1']);
  const s = encounter(build);
  const stats = getStats(s);
  const cap = stats.maxHp * .15;
  near(stats.physicalLifeLeech, .002);
  near(stats.lifeLeechCap, cap);
  drainHit(s, stats, 1e6, 1);
  assert.equal(s.leech.life.length, 1);
  near(s.leech.life[0].rate, cap);
  const loaded = reload(s);
  advanceGame(loaded, .25);
  near(loaded.playerHp - s.playerHp, (stats.regen + cap * 1.07) * .25);
  near(loaded.lifeLog.lifeLeech, cap * 1.07 * .25);
  near(loaded.leech.life[0].remaining, cap * 2.75);
  near(loaded.leech.life[0].time, 2.75);
});

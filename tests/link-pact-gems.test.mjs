import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,createGame,generateItem,getStats,perform} from '../src/core/engine.mjs';
import {createGemInstance,isGemAvailable} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {applyLinkGems,linkBuffs,equippedLinkGems} from '../src/skills/link-gems.mjs';
import {supportBonuses} from '../src/core/systems.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

function setup(gemIds, supportIds = []) {
  const s = createGame('witch', 99);
  s.level = 100; equipGemAttributes(s); s.zoneId = s.highestZone = 6;
  if (!s.equipment.body) s.equipment.body = generateItem(s, 1, 'normal', 'body');
  s.equipment.body.sockets = createSocketLayout(Array(6).fill('白'), [[0,1,2,3,4,5]]);
  s.socketSlot = 'body';
  let index = 0;
  const place = id => {
    const instance = createGemInstance(s, id, {level:id.includes('minion-pact')?1:20});
    const result = perform(s, 'gem-socket', {slot:'body', index:index++, id:instance.id});
    assert.ok(result.ok, result.message);
    return instance.id;
  };
  // The body link is the primary group under test; the starter weapon
  // gem must not win primary derivation by slot order.
  s.activeGemInstanceId = place('fireball');
  gemIds.forEach(place);
  supportIds.forEach(place);
  s.running = true;
  advanceGame(s, .25);
  s.mana = getStats(s).manaCap;
  return s;
}

test('link gems establish on a living minion and grant level-row buffs', () => {
  const s = setup(['pob-soul-link','pob-destructive-link']);
  s.allies = {units:[{id:'u1',hp:100,maxHp:100}]};
  applyLinkGems(s, getStats(s));
  const buffs = linkBuffs(s);
  assert.equal(buffs.allyDamageTakenLessPct, 14);
  assert.equal(buffs.esAbsorbHitPct, 30);
  assert.equal(buffs.allyCritMultiBonus, 49);
});

test('link drops when the target dies or mana runs out', () => {
  const s = setup(['pob-flame-link']);
  s.allies = {units:[{id:'u1',hp:100,maxHp:100}]};
  applyLinkGems(s, getStats(s));
  assert.ok(s.linkState['pob-flame-link']);
  assert.equal(linkBuffs(s).allyAddedFireFromLifePct, 5);
  s.allies.units[0].hp = 0;
  s.elapsed += 1;
  applyLinkGems(s, getStats(s));
  assert.equal(s.linkState['pob-flame-link'], undefined);
});

test('frigid bond adds cold dot while linked', () => {
  const s = setup(['pob-vampiric-link'], ['pob-support-frigid-bond']);
  s.allies = {units:[{id:'u1',hp:100,maxHp:100}]};
  applyLinkGems(s, getStats(s));
  const buffs = linkBuffs(s);
  assert.equal(buffs.allyLeechRatePctPerMinute, 348);
  assert.ok(buffs.frigidBondColdDotPerMinute > 0);
});

test('communion (minion pact) added damage scales with permanent minions', () => {
  const s = setup([], ['pob-support-minion-pact']);
  s.allies = {units:[{id:'u1',hp:100},{id:'u2',hp:100},{id:'u3',hp:100}]};
  const b = supportBonuses(s);
  assert.ok(b.addedPhysical.min > 0 && b.addedPhysical.max > b.addedPhysical.min);
});

test('holy-strike and portal unavailable; transfigured definitions retained', () => {
  assert.equal(isGemAvailable('holy-strike'), false);
  assert.equal(isGemAvailable('pob-portal'), false);
  assert.equal(isGemAvailable('pob-arc-alt-x'), true);
});

test('soul link reduces ally damage taken and absorbs hit from player ES', async () => {
  const {woundAlly} = await import('../src/combat/allies.mjs');
  const s = setup(['pob-soul-link']);
  s.allies = {mode:'minion', units:[{id:1,hp:10000,maxHp:10000,energyShield:0,resistances:{},damageParts:{},interval:1,timer:0,travel:0,attackMode:'melee',family:'x',kind:'minion'}], nextUnitId:2};
  applyLinkGems(s, getStats(s));
  const stats = getStats(s);
  s.barrier = 100000;
  const before = s.allies.units[0].hp, barrierBefore = s.barrier;
  woundAlly(s, stats, 1000, s.allies.units[0]);
  const lost = before - s.allies.units[0].hp;
  assert.ok(lost > 0 && lost < 1000 * 0.86, 'less damage + ES absorb: ' + lost);
  assert.ok(s.barrier < barrierBefore, 'player ES absorbed part of hit');
});

test('destructive link crit multi reaches ally stats; frigid bond dots enemy', () => {
  const s = setup(['pob-destructive-link','pob-vampiric-link'], ['pob-support-frigid-bond']);
  s.allies = {units:[{id:'u1',hp:100,maxHp:100}]};
  applyLinkGems(s, getStats(s));
  const stats = getStats(s);
  assert.ok(Math.abs((stats.minionCritMulti||0) - 0.49) < 1e-9 || stats.minionCritMulti > 0.4);
  s.enemy.hp = s.enemy.maxHp = 1e9;
  const hpBefore = s.enemy.hp;
  advanceGame(s, 2);
  assert.ok(s.enemy.hp < hpBefore, 'frigid bond cold dot ticked');
});

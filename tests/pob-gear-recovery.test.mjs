import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame, createGame, deserializeGame, flaskFraction, generateItem,
  getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {applyBase, ITEM_BASES} from '../src/items/item-bases.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance, socketGemInstance} from '../src/skills/gem-instances.mjs';
import {drainHit} from '../src/combat/survival.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const reload = state => deserializeGame(serializeGame(state));
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

function setActiveActionTimer(state,value){
  for(const active of equippedGemGroups(state).flatMap(group=>group.active)){
    gemRuntimeFor(state,active.instance.id).actionTimer=value;
  }
}

function act(state, action, payload) {
  const result = perform(state, action, payload);
  assert.ok(result.ok, `${action} ${result.message}`);
}

function build(classId, ...targets) {
  const state = createGame(classId, 89);
  state.level = 100;
  state.currency.regret = 2;
  for (const id of targets) act(state, 'allocate-path', {nodeId: `pob-${id}`});
  return state;
}

function refund(state, id) {
  const control = structuredClone(state);
  act(control, 'refund-node', {nodeId: `pob-${id}`});
  return control;
}

function leechBuild() {
  const state = build('duelist', 36704, 22356, 65053);
  const stats = getStats(state);
  state.running = true;
  state.autoFlask = false;
  for (const slot of state.flasks) slot.mode = 'off';
  state.playerHp = stats.maxHp / 4;
  state.mana = stats.manaCap / 4;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp: 1e6, maxHp: 1e6, interval: 10, damage: 0});
  return state;
}

test('PoB 22356 and 65053 shorten each leech independently and preserve the amount owed per hit through reload', () => {
  const both = leechBuild();
  // 3.19 route: 50% life leech speed and 0.8% mana leech on the path;
  // Hematophagy adds 100% life leech speed, Essence Sap 0.5% attack
  // mana leech and 100% mana leech speed.
  for (const [trial, lifeSpeed, manaSpeed, manaFraction] of [
    [refund(both, 22356), .5, 1, .013],
    [refund(both, 65053), 1.5, 0, .008],
    [both, 1.5, 1, .013],
  ]) {
    let state = trial;
    const stats = getStats(state);
    near(stats.lifeLeechSpeedPct, lifeSpeed);
    near(stats.manaLeechSpeedPct, manaSpeed);
    for (const active of equippedGemGroups(state).flatMap(group => group.active)) {
      gemRuntimeFor(state, active.instance.id).actionTimer = stats.interval;
    }
    advanceGame(state, .25);
    assert.equal(state.lastHit.at, state.elapsed);
    const damage = state.lastHit.amount;
    assert.ok(damage > 0);
    // 0.4% attack life leech + 1.2% physical life leech on the 3.19 route.
    const lifeTotal = damage * .016, manaTotal = damage * manaFraction;
    const lifeTime = 3 / (1 + lifeSpeed), manaTime = 3 / (1 + manaSpeed);
    const {playerHp, mana} = state;
    for (const [pool, total, duration] of [['life', lifeTotal, lifeTime], ['mana', manaTotal, manaTime]]) {
      assert.equal(state.leech[pool].length, 1);
      const [instance] = state.leech[pool];
      near(instance.remaining, total);
      near(instance.rate, total / duration);
      near(instance.time, duration);
    }
    for (let tick = 1; tick <= 12; tick++) {
      setActiveActionTimer(state,0); // Isolate the first hit, including its partial final tick.
      advanceGame(state, .25);
      const seconds = tick / 4;
      near(state.playerHp, playerHp + stats.regen * seconds + lifeTotal * Math.min(1, seconds / lifeTime));
      near(state.mana, mana + stats.manaRegen * seconds + manaTotal * Math.min(1, seconds / manaTime));
      assert.equal(state.leech.life.length, Number(seconds < lifeTime));
      assert.equal(state.leech.mana.length, Number(seconds < manaTime));
      if (tick === 3) state = reload(state);
    }
    near(state.lifeLog.lifeLeech, lifeTotal);
    near(state.lifeLog.manaLeech, manaTotal);
  }
});

test('PoB 22356 and 65053 raise the shared recovery limits to 16.5% of life and 15% of mana per second', () => {
  const both = leechBuild();
  for (const [state, lifeFraction, manaFraction] of [
    [refund(both, 22356), .15, .15],
    [refund(both, 65053), .165, .10],
    [both, .165, .15],
  ]) {
    const stats = getStats(state);
    const lifeCap = stats.maxHp * lifeFraction, manaCap = stats.manaCap * manaFraction;
    near(stats.lifeLeechCap, lifeCap);
    near(stats.manaLeechCap, manaCap);
    drainHit(state, stats, 1000, 1);
    drainHit(state, stats, 1e7, 1);
    const loaded = reload(state);
    setActiveActionTimer(loaded,0);
    advanceGame(loaded, .25);
    near(loaded.playerHp - state.playerHp, (stats.regen + lifeCap) / 4);
    near(loaded.mana - state.mana, (stats.manaRegen + manaCap) / 4);
  }
});

function equipBase(state, english, slot) {
  const base = ITEM_BASES.find(item => item.english === english);
  assert.ok(base, english);
  const item = applyBase(generateItem(state, 100, 'normal', base.slot, base.weaponType), base);
  item.quality = 20;
  state.inventory.push(item);
  if(english==='Crude Bow'){
    item.sockets=createSocketLayout(['白'],[[0]]);
    const active=createGemInstance(state,'split');
    const socketed=socketGemInstance(state,{itemId:item.id,socketIndex:0,instanceId:active.id});
    assert.ok(socketed.ok,socketed.message);
  }
  act(state, 'equip', {id: item.id, slot});
}

test('PoB 2355 scales only the equipped shield’s three defences across shield swaps, quivers and removal', () => {
  const state = build('duelist', 2355);
  equipBase(state, 'Scale Vest');
  equipBase(state, 'Vine Circlet');
  const baseline = getStats(state);
  const defences = ['armor', 'evasionRating', 'energyShield'];
  assert.ok(defences.every(key => baseline[key] > 0));
  assert.equal(baseline.shieldDefencesPct, 0);
  for (const [name, boosted] of [
    ['Plank Kite Shield', ['armor', 'energyShield']],
    ['Goathide Buckler', ['evasionRating']],
    ['Twig Spirit Shield', ['energyShield']],
  ]) {
    equipBase(state, name);
    const active = getStats(reload(state)), control = getStats(refund(state, 2355));
    near(active.shieldDefencesPct, .4);
    near(active.block, control.block);
    for (const key of defences) {
      const contribution = control[key] - baseline[key];
      if (boosted.includes(key)) assert.ok(contribution > 0, `${name} ${key}`);
      near(active[key] - control[key], boosted.includes(key) ? contribution * .4 : 0);
    }
  }
  act(state, 'unequip', {id: state.equipment.offhand.id});
  assert.deepEqual(getStats(reload(state)), baseline);
  equipBase(state, 'Crude Bow');
  equipBase(state, 'Serrated Arrow Quiver');
  const withQuiver = getStats(reload(state));
  const withoutNode = getStats(refund(state, 2355));
  near(withQuiver.shieldDefencesPct, 0);
  for (const key of defences) near(withQuiver[key], withoutNode[key]);
});

test('PoB 12246 boosts the energy shield from a hybrid shield and leaves armour and helmet defences alone', () => {
  const state = build('witch', 12246);
  equipBase(state, 'Vine Circlet');
  const baseline = getStats(state);
  assert.ok(baseline.energyShield > 0);
  equipBase(state, 'Plank Kite Shield');
  const active = getStats(reload(state)), control = getStats(refund(state, 12246));
  assert.ok(control.energyShield > baseline.energyShield);
  assert.ok(control.armor > baseline.armor);
  near(active.shieldEnergyShieldPct, .3);
  near(active.energyShield - control.energyShield, (control.energyShield - baseline.energyShield) * .3);
  near(active.armor, control.armor);
  act(state, 'unequip', {id: state.equipment.offhand.id});
  assert.deepEqual(getStats(reload(state)), baseline);
});

test('PoB 15085 grants damage and speed only when the two equipped hands attack together', () => {
  const state = build('duelist', 15085);
  const baseline = getStats(state);
  near(baseline.dps, getStats(refund(state, 15085)).dps);
  equipBase(state, 'Rusted Hatchet', 'offhand');
  const active = getStats(reload(state)), control = getStats(refund(state, 15085));
  near(active.mainHandAttackPct, .6);
  near(active.offHandAttackSpeed, .3);
  near(active.attackPct - control.attackPct, .3);
  const relativeOffHandTime = (1 + control.attackSpeed) / (1 + control.attackSpeed + .3);
  near(active.interval, control.interval * (1 - control.offHandTimeShare + control.offHandTimeShare * relativeOffHandTime));
  assert.ok(active.interval < control.interval);
  assert.ok(active.damage > control.damage);
  assert.ok(active.dps > control.dps);
  act(state, 'unequip', {id: state.equipment.offhand.id});
  assert.deepEqual(getStats(reload(state)), baseline);
});

test('PoB 57240 adds five percentage points to the legacy flask effect before flask quality scales healing', () => {
  const state = build('ranger', 57240);
  // Bauble is single-bottle only; the global fallback fields are set
  // directly here to keep covering the legacy life-flask arithmetic.
  state.flaskQuality = 1;
  for (const enchanted of [false, true]) {
    if (enchanted) state.flaskEffect = .2;
    const roll = state.flaskEffect;
    for (const [trial, bonus] of [[reload(state), .05], [refund(state, 57240), 0]]) {
      const stats = getStats(trial);
      near(stats.flaskEffectPct, bonus);
      const fraction = .3 * 1.01 * (1 + roll + bonus);
      near(flaskFraction(trial), fraction);
      const hp = stats.maxHp / 4;
      trial.playerHp = hp;
      act(trial, 'flask');
      // Life flask recovery is over time: rate x duration is the total.
      near(trial.flaskHealingRate * trial.flaskHealing, stats.maxHp * fraction);
      assert.equal(trial.flaskCharges, enchanted ? 15 : 20);
    }
  }
});

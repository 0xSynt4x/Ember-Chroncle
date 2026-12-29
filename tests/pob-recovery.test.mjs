import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame, claimOffline, createGame, deserializeGame, flaskCost, flaskFraction, generateItem,
  getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {makePobMod, pobMod, pobModsForItem} from '../src/items/pob-mods.mjs';
import {applyBase, ITEM_BASES} from '../src/items/item-bases.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {drainHit} from '../src/combat/survival.mjs';
import {grantMechanicTalent} from './mechanic-sources.mjs';
import {resolveGemLevel} from '../src/skills/gem-levels.mjs';

const reload = s => deserializeGame(serializeGame(s));
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

function act(s, action, payload) {
  const result = perform(s, action, payload);
  assert.ok(result.ok, `${action} ${result.message}`);
}

function activeGem(s) {
  const active = equippedGemGroups(s).flatMap(group => group.active).find(member => member.instance);
  assert.ok(active, 'expected an equipped active gem instance');
  return active;
}

function readyActiveGem(s) {
  gemRuntimeFor(s, activeGem(s).instance.id).actionTimer = getStats(s).interval;
}

function holdActiveGem(s) {
  gemRuntimeFor(s, activeGem(s).instance.id).actionTimer = 0;
}

function socketMainGem(s, definitionId) {
  const item = s.equipment.weapon;
  if (item.sockets.gemIds[0] !== null) act(s, 'gem-unsocket', {slot:'weapon', index:0});
  const instance = createGemInstance(s, definitionId);
  act(s, 'gem-socket', {slot:'weapon', index:0, id:instance.id});
  return instance;
}

function build(classId, ...targets) {
  const s = createGame(classId, 61);
  s.level = 100;
  s.currency.regret = 3;
  for (const id of targets) {
    if (typeof id === 'function') id(s);
    else act(s, 'allocate-path', {nodeId: `pob-${id}`});
  }
  const stats = getStats(s);
  s.playerHp = stats.maxHp / 2;
  s.mana = stats.manaCap / 2;
  s.autoFlask = false;
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e6, maxHp: 1e6, interval: 10, damage: 0});
  return s;
}

function refund(s, id) {
  const control = structuredClone(s);
  act(control, 'refund-node', {nodeId: `pob-${id}`});
  return control;
}

function hit(s) {
  s.seed = 10000;
  readyActiveGem(s);
  advanceGame(s, .25);
  assert.equal(s.lastHit.at, s.elapsed);
  return s.lastHit.amount;
}

for (const [classId, id, lifePct, manaPct, flatES, esPct] of [
  ['duelist', 49379, .02, 0, 0, 0],
  ['duelist', 45067, 0, .02, 0, 0],
  ['witch', 1767, 0, 0, 15, 0],
  ['witch', 32176, 0, 0, 0, .02],
]) {
  test(`PoB ${id} recovers exactly the earned resources on a killing hit`, () => {
    const s = build(classId, id);
    s.barrier = 0;
    s.lastDamageAt = s.elapsed;
    const stats = getStats(s);
    const control = structuredClone(s);
    s.enemy.hp = 1;
    hit(control);
    hit(s);
    assert.equal(control.recent.kill, undefined);
    assert.equal(s.recent.kill, s.elapsed);
    near(s.playerHp - control.playerHp, stats.lifeOnKill + stats.maxHp * (.035 + lifePct));
    near(s.mana - control.mana, stats.manaOnKill + stats.maxMana * manaPct);
    near(s.barrier - control.barrier, Math.min(stats.barrierMax, flatES + stats.barrierMax * esPct));
    const resumed = reload(s);
    assert.deepEqual(resumed.recent, s.recent);
    near(resumed.playerHp, s.playerHp);
    near(resumed.mana, s.mana);
    near(resumed.barrier, s.barrier);
  });
}

test('PoB 62577 starts energy shield recharge at the first tick past 2 / 1.2 seconds, including after loading', () => {
  const s = build('witch', 62577);
  s.barrier = 0;
  s.lastDamageAt = s.elapsed;
  const control = refund(s, 62577);
  const stats = getStats(s);
  near(stats.chargeDelay, 2 / 1.2);
  near(getStats(control).chargeDelay, 2);
  advanceGame(s, 1.5);
  near(s.barrier, 0);
  const resumed = reload(s);
  advanceGame(resumed, .25);
  near(resumed.barrier, stats.chargeRate * .25);
  advanceGame(control, 1.75);
  near(control.barrier, 0);
  advanceGame(control, .25);
  near(control.barrier, getStats(control).chargeRate * .25);
});

test('PoB 18865 adds three percent of maximum life as base energy shield before scaling', () => {
  const s = build('witch', 18865);
  const active = getStats(s);
  const control = getStats(refund(s, 18865));
  near(active.energyShield - control.energyShield, active.fullLife * .03 * (1 + active.intelligence * .002 + active.energyShieldPct));
  assert.equal(active.barrierMax, Math.floor(active.energyShield));
  assert.equal(getStats(reload(s)).barrierMax, active.barrierMax);
});

test('PoB 44207 Testudo grants 30 life on block with equal incoming damage', () => {
  const s = build('duelist', 44207);
  const shield = generateItem(s, 1, 'normal', 'offhand');
  s.inventory.push(shield);
  act(s, 'equip', {id: shield.id});
  const control = refund(s, 44207);
  for (const state of [s, control]) {
    state.seed = 11928;
    state.enemyTimer = 10;
    state.enemy.damage = 20;
    holdActiveGem(state);
    advanceGame(state, .25);
    assert.equal(state.recent.block, state.elapsed);
  }
  near(s.lastWound.mitigated, control.lastWound.mitigated);
  near(s.playerHp - control.playerHp, 30);
  assert.deepEqual(reload(s).recent, s.recent);
});

test('PoB 65210 grants ten seconds of regeneration after a life flask with matching offline recovery', () => {
  const s = build('ranger', 65210);
  const base = getStats(s);
  s.playerHp = base.maxHp / 3;
  act(s, 'flask');
  assert.equal(s.recent.lifeFlask, s.elapsed);
  near(getStats(s).regen - base.regen, base.fullLife * .02);
  const away = reload(s);
  advanceGame(s, 9.75);
  near(getStats(s).regen - base.regen, base.fullLife * .02);
  const lastHp = s.playerHp;
  advanceGame(s, .25);
  near(getStats(s).regen, base.regen);
  near(s.playerHp - lastHp, base.regen * .25);
  claimOffline(away, 10);
  near(away.playerHp, s.playerHp);
  assert.deepEqual(away.recent, s.recent);
});

test('PoB 49969 times incoming armour and outgoing suppression independently in combat', () => {
  const s = build('duelist', 49969);
  const base = getStats(s);
  s.seed = 11928;
  s.enemyTimer = s.enemy.interval;
  s.enemy.damage = 20;
  holdActiveGem(s);
  advanceGame(s, .25);
  assert.equal(s.recent.hitTaken, s.elapsed);
  near(getStats(s).armorPct, base.armorPct + .3);
  near(getStats(s).evasionRatingPct, base.evasionRatingPct - .3);
  near(getStats(s).suppression, base.suppression);
  hit(s);
  assert.equal(s.recent.hitEnemy, s.elapsed);
  const resumed = reload(s);
  advanceGame(resumed, 3.5);
  near(getStats(resumed).armorPct, base.armorPct + .3);
  near(getStats(resumed).suppression, base.suppression + .15);
  advanceGame(resumed, .25);
  near(getStats(resumed).armorPct, base.armorPct);
  near(getStats(resumed).evasionRatingPct, base.evasionRatingPct);
  near(getStats(resumed).suppression, base.suppression + .15);
});

test('PoB 34591 grants hex doom through a save and refund, not curse gem levels', () => {
  // 3.19 Malicious Intent: +4 Doom and 20% damage against cursed enemies.
  // The +2 curse gem levels are a later version and must not apply.
  const s = build('witch', 34591);
  const gem = 'mechanic-curse-frailty';
  const active = getStats(reload(s));
  const control = getStats(reload(refund(s, 34591)));
  assert.equal((active.hexDoomBonus||0)-(control.hexDoomBonus||0), 4);
  assert.equal(resolveGemLevel(gem, 1, active, true).level, 1);
  assert.equal(resolveGemLevel(gem, 1, control, true).level, 1);
  const mainGem = activeGem(s);
  assert.equal(resolveGemLevel(mainGem.instance.definitionId, mainGem.instance.level, active, true).level, 1);
});

test('additional projectile affix and PoB 51881 accumulate the fractional opening lead between packs and exclude bosses', () => {
  // Multishot (13375) is post-3.19; a Warlord bow affix carries the same
  // +1 additional projectile in 3.19.
  const s = build('ranger', 51881, state => {
    const bow = state.equipment.weapon;
    bow.level = 100;
    bow.rarity = 'rare';
    bow.influences = ['warlord'];
    const affix = makePobMod(bow, 'AdditionalProjectileWeaponInfluence1_', () => 0);
    assert.ok(affix);
    bow[pobMod(affix.id).side].push(affix);
  });
  const stats = getStats(s);
  assert.equal(stats.additionalProjectiles, 1);
  assert.equal(stats.additionalArrows, 0);
  near(stats.packLead, .17);
  near(s.clearProgress, .17);
  const noAffix = structuredClone(s);
  noAffix.equipment.weapon[pobMod('AdditionalProjectileWeaponInfluence1_').side] =
    noAffix.equipment.weapon[pobMod('AdditionalProjectileWeaponInfluence1_').side]
      .filter(affix => affix.id !== 'AdditionalProjectileWeaponInfluence1_');
  near(getStats(noAffix).packLead, .07);
  near(getStats(noAffix).dps, stats.dps);
  near(getStats(refund(s, 51881)).packLead, .1);
  s.enemy.hp = 1;
  if (s.enemy.pack) s.enemy.pack.lastHp = 1;
  hit(s);
  const pack = reload(s), boss = structuredClone(pack);
  boss.zoneKills[boss.zoneId] = 19;
  holdActiveGem(boss);
  advanceGame(pack, .25);
  advanceGame(boss, .25);
  near(pack.clearProgress, .09);
  assert.equal(pack.lastHit.at, pack.elapsed);
  assert.ok(boss.enemy.isBoss);
  near(boss.clearProgress, .17);
  assert.ok(boss.lastHit.at < boss.elapsed);
});

test('PoB 44306 projectile speed and 5560 skill area each contribute to the opening lead', () => {
  for (const [classId, id, key, bonus] of [
    ['ranger', 44306, 'projectileSpeedPct', .1],
    ['witch', 5560, 'areaOfEffectPct', .12],
  ]) {
    const s = build(classId, id);
    const stats = getStats(reload(s)), base = getStats(refund(s, id));
    near(stats[key] - base[key], bonus);
    near(stats.packLead - base.packLead, .35 * bonus);
    near(s.clearProgress, stats.packLead);
  }
});

test('PoB 51440 extends sustained healing and 19858 accelerates its last fractional tick across saves', () => {
  for (const speed of [1, 1.3]) {
    const s = build('ranger', 51440, ...(speed === 1 ? [] : [19858]));
    const stats = getStats(s);
    near(stats.flaskDurationPct, .2);
    near(stats.flaskRecoveryRatePct, speed - 1);
    // No equipped life flask: it would auto-drink by its own settings in
    // the control as well and mask the legacy flask healing measured here.
    for (const slot of s.flasks) slot.flask = null;
    s.playerHp = stats.maxHp / 10;
    const control = structuredClone(s);
    const healing = stats.maxHp * flaskFraction(s, stats);
    act(s, 'flask');
    near(s.flaskHealing, 3.6 / speed);
    near(s.flaskHealingRate, healing * speed / 3);
    const resumed = reload(s);
    const wholeTicks = Math.floor(4 * 3.6 / speed);
    advanceGame(resumed, wholeTicks / 4);
    advanceGame(control, wholeTicks / 4);
    assert.ok(resumed.flaskHealing > 0 && resumed.flaskHealing < .25);
    near(resumed.playerHp - control.playerHp, resumed.flaskHealingRate * wholeTicks / 4);
    const last = reload(resumed);
    advanceGame(last, .25);
    advanceGame(control, .25);
    assert.equal(last.flaskHealing, 0);
    near(last.playerHp - control.playerHp, healing * 1.2);
    claimOffline(s, 4);
    advanceGame(last, 4 - (wholeTicks + 1) / 4);
    near(s.playerHp, last.playerHp);
  }
});

test('PoB 17788 increases normal and boss flask gains, retaining thousandths up to 30', () => {
  const s = build('ranger', 17788);
  near(getStats(s).flaskChargeGainPct, .1);
  for (const [boss, initial, boosted, plain] of [
    [false, .001, 1.101, 1.001], [true, .001, 4.401, 4.001], [false, 28.999, 30, 29.999],
  ]) {
    for (const [state, expected] of [[structuredClone(s), boosted], [refund(s, 17788), plain]]) {
      state.flaskCharges = initial;
      state.enemy.isBoss = boss;
      state.enemy.hp = 1;
      hit(state);
      assert.equal(state.kills, 1);
      assert.equal(state.flaskCharges, expected);
      assert.equal(reload(state).flaskCharges, expected);
    }
  }
  for (const flaskCharges of [-.001, .0001, 30.001]) {
    assert.throws(() => reload({...s, flaskCharges}), /药剂/);
  }
});

test('PoB 43491 reduces both flask costs and rejects a balance one thousandth short', () => {
  for (const [effect, base, cost] of [[0, 10, 9.5], [.25, 15, 14.25]]) {
    const s = build('ranger', 43491);
    s.flaskEffect = effect;
    near(getStats(s).flaskChargeUsePct, .05);
    assert.equal(flaskCost(refund(s, 43491)), base);
    assert.equal(flaskCost(s), cost);
    s.flaskCharges = cost - .001;
    const before = structuredClone(s);
    assert.equal(perform(s, 'flask').ok, false);
    assert.deepEqual(s, before);
    s.flaskCharges = cost;
    const loaded = reload(s);
    act(loaded, 'flask');
    assert.equal(loaded.flaskCharges, 0);
    assert.ok(loaded.flaskHealing > 0);
    assert.equal(reload(loaded).flaskCooldown, 8);
  }
});

test('PoB 41026 and 24256 snapshot guard duration and cooldown at cast time across refund and save', () => {
  const s = build('witch', 41026, 24256);
  act(s, 'ward');
  near(s.wardUntil - s.elapsed, 4.2);
  near(s.wardReadyAt - s.elapsed, 10);
  const resumed = reload(refund(s, 24256));
  near(resumed.wardUntil, s.wardUntil);
  near(resumed.wardReadyAt, s.wardReadyAt);
  assert.throws(() => reload({...resumed, wardUntil:resumed.wardUntil + .25}), /战术计时/);
  advanceGame(resumed, 9.75);
  assert.equal(perform(resumed, 'ward').ok, false);
  advanceGame(resumed, .25);
  act(resumed, 'ward');
  near(resumed.wardUntil - resumed.elapsed, 3);
  near(resumed.wardReadyAt - resumed.elapsed, 10);
});

test('stationary combat grants armour and mana regeneration while light radius affects pack transitions', () => {
  const armour = build('warrior', 54629);
  const stats = getStats(armour), base = getStats(refund(armour, 54629));
  near(stats.armorPct - base.armorPct, .5);
  near(stats.armor / base.armor, (1 + stats.armorPct) / (1 + base.armorPct));
  const mage = build('witch', 9432), control = refund(mage, 9432);
  const ordinary = getStats(control);
  advanceGame(mage, .25);
  advanceGame(control, .25);
  near(mage.mana - control.mana, (ordinary.manaRegen / (1 + ordinary.manaRegenPct)) * .3 / 4);
  const scouting = build('witch', 54694);
  near(getStats(scouting).packLead - getStats(refund(scouting, 54694)).packLead, .025);
});

test('PoB cold, lightning and elemental ailment duration and effect scale only their matching ailments', () => {
  // Ice Shot / Arc no longer carry invented fixed chill/shock (removed in
  // the source-backed skill conversion; chill strength is unmodelled), so
  // cold scaling is checked through freeze duration plus the chill-effect
  // stat, and shock through the shock-chance path. Chance-based ailments
  // are found by seed search instead of one fixed seed.
  const hitUntil = (s, predicate) => {
    for (let seed = 10000; seed < 10400; seed++) {
      const attempt = structuredClone(s);
      attempt.seed = seed;
      readyActiveGem(attempt);
      advanceGame(attempt, .25);
      if (attempt.lastHit.at === attempt.elapsed && predicate(attempt)) return attempt;
    }
    assert.fail('no seeded hit inflicted the ailment');
  };
  const cold = build('ranger', 14209, 13202, 42686, 8198);
  socketMainGem(cold, 'ice-shot');
  const coldStats = getStats(cold);
  near(coldStats.chillEffectPct, .1);
  near(coldStats.coldAilmentDurationPct, .2);
  near(coldStats.elementalAilmentDurationPct, .2);
  near(coldStats.nonDamagingAilmentEffect, .2);
  near(coldStats.lightningAilmentDurationPct, 0);
  const frozen = hitUntil(cold, s => s.enemy.frozen > 0);
  // Freeze duration: 1s base scaled by elemental + cold ailment duration.
  near(frozen.enemy.frozen, 1 + .2 + .2);
  near(reload(frozen).enemy.frozen, frozen.enemy.frozen);
  const lightning = build('witch', 26557, 42686);
  socketMainGem(lightning, 'lightning');
  const lightningStats = getStats(lightning);
  near(lightningStats.shockEffectPct, .5);
  near(lightningStats.lightningAilmentDurationPct, .5);
  near(lightningStats.coldAilmentDurationPct, 0);
  const shocked = hitUntil(lightning, s => s.enemy.shockTime > 0);
  // Chance-based shock: .1 base effect scaled by non-damaging + shock
  // effect; 2s base duration scaled by elemental + lightning duration.
  near(shocked.enemy.shock, .1 * (1 + .2 + .5));
  near(shocked.enemy.shockTime, 2 * (1 + .2 + .5));
  near(reload(shocked).enemy.shockTime, shocked.enemy.shockTime);
});

test('PoB 14001 raises the incoming stun threshold above a hit that would otherwise stun', () => {
  const base = build('warrior', 14001), baseControl = refund(base, 14001);
  // With the PoE life formula the old fixed 360 damage stuns through the
  // raised threshold too. Size the hit from max life so its stun chance
  // clears the 20% floor for the control but falls below it with 14001:
  // chance = 2*damage/(maxHp*(1+thresholdPct)).
  const damage = getStats(base).maxHp * .15;
  let s, control;
  // Small seeds make the first RNG draw near zero (the enemy swing is
  // evaded), so search from the range other fixtures use.
  for (let seed = 10000; seed <= 10200 && !s; seed++) {
    const candidate = structuredClone(base), candidateControl = structuredClone(baseControl);
    for (const state of [candidate, candidateControl]) {
      state.seed = seed;
      state.enemy.damage = damage;
      state.enemyTimer = state.enemy.interval;
      advanceGame(state, .25);
    }
    if (candidateControl.stunTimer > 0 && candidate.stunTimer === 0) {
      s = candidate; control = candidateControl;
    }
  }
  assert.ok(s, 'a seeded hit should stun the control but not the threshold build');
  near(s.lastWound.mitigated, control.lastWound.mitigated);
  near(getStats(s).stunThresholdPct - getStats(control).stunThresholdPct, .3); // 3.19 Unfaltering is +30%
  assert.equal(s.stunTimer, 0);
  near(control.stunTimer, .35);
});

for (const id of [24067,59866,63251]) {
  test(`PoB ${id} triggers on a suppressed spell hit and leaves unsuppressed hits alone`, () => {
    const s = build('shadow', 49515, id);
    if (id === 24067) {
      const robe = ITEM_BASES.find(base => base.english === "Mage's Vestment");
      const item = applyBase(generateItem(s, 100, 'normal', 'body'), robe);
      s.inventory.push(item);
      act(s, 'equip', {id:item.id});
      assert.ok(getStats(s).barrierMax > 50);
    }
    const control = refund(s, id);
    // Which seed suppresses depends on how many RNG draws a tick makes,
    // which shifts as mechanics are added/removed; search for one
    // suppressed and one unsuppressed landed hit instead of fixed seeds.
    const triggered = ([active, baseline]) => {
      const shield = state => state.barrier + state.lastWound.absorbed;
      return id === 24067 ? shield(active) - shield(baseline) > 0
        : id === 59866 ? active.flaskCharges - baseline.flaskCharges > 0
        : baseline.lastWound.mitigated - active.lastWound.mitigated > 0;
    };
    const cases = new Map();
    for (let seed = 10000; seed < 10400 && cases.size < 2; seed++) {
      const states = [structuredClone(s), structuredClone(control)];
      for (const state of states) {
        state.seed = seed;
        state.flaskCharges = state.barrier = 0;
        state.lastDamageAt = state.elapsed;
        state.enemy.damage = 80;
        state.enemyTimer = state.enemy.interval;
        advanceGame(state, .25);
      }
      if (!(states[0].lastWound.mitigated > 0)) continue;
      const suppressed = triggered(states);
      if (!cases.has(suppressed)) cases.set(suppressed, states);
    }
    assert.equal(cases.size, 2, 'seeded suppressed and unsuppressed hits');
    for (const [suppressed, states] of cases) {
      const [active, baseline] = states;
      near(active.lastWound.raw, baseline.lastWound.raw);
      near(baseline.lastWound.mitigated - active.lastWound.mitigated,
        suppressed && id === 63251 ? active.lastWound.raw * .35 * .03 : 0);
      const shield = state => state.barrier + state.lastWound.absorbed;
      near(shield(active) - shield(baseline), suppressed && id === 24067 ? 50 : 0);
      near(active.flaskCharges - baseline.flaskCharges, suppressed && id === 59866 ? 3 : 0);
      const loaded = reload(active);
      near(loaded.barrier, active.barrier);
      near(loaded.flaskCharges, active.flaskCharges);
    }
  });
}

test('PoB 49515 suppresses the spell portion and increases shield recharge after the two-second delay', () => {
  let s = build('shadow', 49515), control = refund(s, 49515);
  const stats = getStats(s), base = getStats(control);
  assert.ok(base.barrierMax > 0);
  assert.equal(stats.barrierMax, base.barrierMax);
  near(stats.suppression - base.suppression, .05);
  near(stats.chargeRate, base.chargeRate * 1.1);
  // Search for a seed whose hit lands unblocked and falls within the 5%
  // suppression chance; fixed seeds break when tick RNG draw counts shift.
  let pair = null;
  for (let seed = 10000; seed < 10800 && !pair; seed++) {
    const states = [structuredClone(s), structuredClone(control)];
    for (const state of states) {
      state.seed = seed;
      state.enemy.damage = 80;
      state.enemyTimer = state.enemy.interval;
      advanceGame(state, .25);
    }
    const [active, baseline] = states;
    if (active.lastDamageAt === active.elapsed && active.barrier === 0
      && Math.abs(baseline.lastWound.mitigated - active.lastWound.mitigated
        - active.lastWound.raw * .35 * .5) < 1e-8) pair = states;
  }
  assert.ok(pair, 'a seeded suppressed hit');
  [s, control] = pair;
  near(s.lastWound.raw, control.lastWound.raw);
  near(control.lastWound.mitigated - s.lastWound.mitigated, s.lastWound.raw * .35 * .5);
  for (const state of [s, control]) {
    advanceGame(state, 1.75);
    assert.equal(state.barrier, 0);
    const loaded = reload(state);
    advanceGame(loaded, .25);
    near(loaded.barrier, getStats(state).chargeRate * .25);
    claimOffline(loaded, 6);
    assert.equal(loaded.barrier, base.barrierMax);
  }
});

test('PoB 6043 and Prismatic Skin raise individual and shared caps only with enough resistance', () => {
  const s = build('warrior', 60031);
  const resists = state => {
    const {fireResistance, coldResistance, lightningResistance} = getStats(state);
    return [fireResistance, coldResistance, lightningResistance];
  };
  assert.deepEqual(resists(s), resists(refund(refund(s, 60031), 6043)));
  for (const slot of ['ring1', 'ring2']) {
    const ring = generateItem(s, 100, 'rare', slot);
    ring.prefixes = [];
    const pool = pobModsForItem(ring, 'suffixes');
    ring.suffixes = ['fireResistance', 'coldResistance', 'lightningResistance'].map(stat => {
      const def = pool.find(mod => mod.stat === stat && mod.tier === 1);
      assert.ok(def, `Missing T1 ${stat} for ${ring.baseId}`);
      return makePobMod(ring, def.id, () => .999);
    });
    s.inventory.push(ring);
    act(s, 'equip', {id: ring.id, slot});
  }
  const fire = refund(s, 60031), base = refund(fire, 6043);
  assert.deepEqual(resists(reload(base)), [.75, .75, .75]);
  assert.deepEqual(resists(reload(fire)), [.76, .75, .75]);
  assert.deepEqual(resists(reload(s)), [.78, .77, .77]);
  for (const state of [s, base]) {
    state.seed = 10000;
    state.enemy.damage = 100;
    state.enemyTimer = state.enemy.interval;
    advanceGame(state, .25);
  }
  near(base.lastWound.raw, s.lastWound.raw);
  near(base.lastWound.mitigated - s.lastWound.mitigated, s.lastWound.raw * .35 * .03);
});

// Spirit of War (27422) is post-3.19; 51420 is the 3.19 attack mana leech node.
const leechNodes = [36704, 29359, 51420];

test('attack leech uses actual life lost and the physical share after boss mitigation', () => {
  const s = build('shadow', ...leechNodes);
  const stats = getStats(s);
  near(stats.lifeLeech, .004);
  near(stats.manaLeech, .008);
  near(stats.physicalLifeLeech, .004);
  near(stats.physicalManaLeech, 0);
  const {physical, chaos} = stats.damageParts;
  assert.ok(physical > 0 && chaos > 0);
  // Standard boss: no physical reduction, 25% chaos resistance.
  const share = physical / (physical + chaos * .75);
  s.enemy.isBoss = true;
  const killing = structuredClone(s);
  killing.enemy.hp = 7;
  for (const state of [s, killing]) {
    const dealt = hit(state);
    assert.equal(dealt, state === killing ? 7 : state.lastHit.mitigated);
    for (const [pool, totalRate] of [['life', .004 + .004 * share], ['mana', .008]]) {
      const total = dealt * totalRate;
      assert.equal(state.leech[pool].length, 1);
      const [instance] = state.leech[pool];
      // stats.damageParts are rounded to 3 decimals for display while the
      // engine leeches from the unrounded parts, so the hand-computed total
      // is only accurate to a few 1e-6 here.
      assert.ok(Math.abs(instance.remaining - total) < 5e-6, `${instance.remaining} != ${total}`);
      assert.ok(Math.abs(instance.rate - total / 3) < 5e-6, `${instance.rate} != ${total / 3}`);
      assert.equal(instance.time, 3);
    }
    assert.deepEqual(reload(state).leech, state.leech);
  }
});

test('passive leech recovers over twelve ticks, survives a mid-effect save and matches offline combat', () => {
  const s = build('ranger', ...leechNodes);
  const dealt = hit(s), stats = getStats(s);
  assert.ok(dealt > 0);
  const hp = s.playerHp, mana = s.mana;
  // Split Arrow lands several segments in one action and each segment
  // creates its own leech instance, so the recoverable total is the sum of
  // the instances rather than the last segment's damage times the rate.
  const lifeGain = s.leech.life.reduce((total, instance) => total + instance.remaining, 0);
  const manaGain = s.leech.mana.reduce((total, instance) => total + instance.remaining, 0);
  assert.ok(s.leech.life.length > 1 && lifeGain > dealt * .008);
  near(manaGain / lifeGain, .008 / .008);
  let live = s;
  for (let frame = 1; frame <= 12; frame++) {
    // Keep the next hit out of the single-instance measurement.
    holdActiveGem(live);
    advanceGame(live, .25);
    near(live.playerHp, hp + stats.regen * frame / 4 + lifeGain * frame / 12);
    near(live.mana, mana + stats.manaRegen * frame / 4 + manaGain * frame / 12);
    if (frame === 6) {
      const save = serializeGame(live);
      live = deserializeGame(save);
      const stepped = deserializeGame(save), offline = deserializeGame(save);
      for (let tick = 0; tick < 40; tick++) advanceGame(stepped, .25);
      claimOffline(offline, 10);
      assert.ok(stepped.actionCount > live.actionCount);
      assert.deepEqual(offline, stepped);
    }
  }
  near(live.lifeLog.lifeLeech, lifeGain);
  near(live.lifeLog.manaLeech, manaGain);
  assert.deepEqual(live.leech.life, []);
  assert.deepEqual(live.leech.mana, []);
});

test('passive leech shares per-second limits and clears each full pool independently', () => {
  const s = build('ranger', ...leechNodes), stats = getStats(s);
  drainHit(s, stats, 1e7, 1);
  drainHit(s, stats, 1e7, 1);
  const hp = s.playerHp, mana = s.mana;
  holdActiveGem(s);
  advanceGame(s, .25);
  near(s.playerHp - hp, (stats.regen + stats.maxHp * .15) / 4);
  near(s.mana - mana, (stats.manaRegen + stats.manaCap * .10) / 4);
  s.playerHp = stats.maxHp;
  holdActiveGem(s);
  advanceGame(s, .25);
  assert.deepEqual(s.leech.life, []);
  assert.ok(s.leech.mana.length > 0);
  s.mana = stats.manaCap;
  holdActiveGem(s);
  advanceGame(s, .25);
  assert.deepEqual(s.leech.mana, []);
});

test('attack-only leech requires a live source through refunds, spell hits and save validation', () => {
  const s = build('duelist', 36704);
  hit(s);
  assert.ok(s.leech.life.length && s.leech.mana.length);
  const removed = refund(s, 36704);
  const caster = build('witch', ...leechNodes);
  hit(caster);
  for (const state of [removed, caster]) {
    assert.deepEqual(state.leech.life, []);
    assert.deepEqual(state.leech.mana, []);
    assert.deepEqual(reload(state).leech, state.leech);
    assert.throws(() => reload({...state, leech: s.leech}), /偷取/);
  }
});

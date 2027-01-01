import assert from 'node:assert/strict';
import test from 'node:test';
import {resolveConversions} from '../src/combat/conversion.mjs';
import {POB_SUPPORT_GEMS} from '../src/data/pob-support-gem-catalog.mjs';
import {pobLinkedSupportBonuses, pobSupportRuntimeEffect} from '../src/skills/pob-support-runtime.mjs';
import {pobSupportCostInfo, pobSupportReservation} from '../src/skills/pob-support-cost.mjs';
import {advancePobSupportEvent, pobSupportContext} from '../src/skills/pob-support-events.mjs';
import {
  pobSupportActionPlan, pobSupportAilment, pobSupportAura, pobSupportCooldown, pobSupportDamageOverTime,
  pobSupportDefences, pobSupportDeployment, pobSupportedGemProgress, pobSupportGainEdges,
  pobSupportHitResult, pobSupportMinion, pobSupportStatAdjustments,
} from '../src/skills/pob-support-actions.mjs';

const ids = new Map(POB_SUPPORT_GEMS.map(row => [row.effectId.slice(7), row.id]));
function linked(names, context = {}, level = 1, quality = 0) {
  return pobLinkedSupportBonuses(names.split(' ').map(name => {
    assert.ok(ids.has(name), name);
    return {definitionId: ids.get(name), effectiveLevel: level, quality};
  }), context);
}

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' vs ' + expected);
}

test('linked mana, life, reservation, temporary blessings and no-cost cases use independent rounding stages', () => {
  const mana = linked('Inspiration FasterCasting', {}, 1, 20);
  assert.equal(pobSupportCostInfo(13, mana).manaCost, 13); // 3.19 Inspiration -25% at L1
  const life = linked('Lifetap Inspiration');
  const cost = pobSupportCostInfo(10, life, {mana: 0, life: 36});
  assert.equal(cost.lifeCost, 36);
  assert.equal(cost.canPay, false);
  assert.equal(cost.manaCost, 0);
  assert.equal(pobSupportCostInfo(10, life, {mana: 0, life: 37}).canPay, true);
  assert.equal(pobSupportCostInfo(59, linked('CastOnDeath')).manaCost, 0);
  const converted = pobSupportReservation({manaReservationPercent: 25, manaReservationFlat: 30}, linked('Arrogance'), {lifeReservationEfficiency: 0.1});
  assert.deepEqual(converted, {lifeFlat: 60, lifePercent: 50, manaFlat: 0, manaPercent: 0});
  assert.equal(pobSupportReservation({}, linked('Blasphemy')).manaPercent, 35);
  const divine = linked('DivineBlessing');
  assert.equal(pobSupportCostInfo({manaReservationPercent: 25}, divine, {maxMana: 403}).manaCost, 191);
  assert.equal(pobSupportReservation({manaReservationPercent: 25}, divine).manaPercent, 0);
  assert.equal(pobSupportReservation({cost: {Mana: 10}}, linked('BlastchainMine'), {mineCount: 3}).manaFlat, 15);
  assert.equal(pobSupportRuntimeEffect(ids.get('Enlighten'), 1).manaMultiplier, null);
  assert.equal(pobSupportCostInfo(100, linked('Enlighten', {}, 3)).manaCost, 92);
});

test('resource-derived added damage uses the correct pool, paid cost and sacrifice', () => {
  const pools = {maxMana: 1000, reservedMana: 200, life: 1010};
  const lightning = linked('Archmage', pools);
  const cold = linked('Frostmage', pools);
  assert.equal(lightning.addedLightning.max, 15); // 3.19 Archmage flat added row
  assert.equal(cold.addedCold.max, 44);
  assert.equal(pobSupportCostInfo(5, lightning, pools).manaCost, 45);
  assert.equal(pobSupportCostInfo(5, cold, pools).manaCost, 15);
  const sacrifice = pobSupportCostInfo(10, linked('Sacrifice'), pools);
  assert.equal(sacrifice.lifeSacrifice, 202);
  assert.equal(sacrifice.addedChaos, 70);
  // Vaal Sacrifice is user-deferred (2026-12-25): it must not settle any
  // sacrifice while deferred, unlike the in-scope Sacrifice above.
  const vaalRow = POB_SUPPORT_GEMS.find(row => row.effectId === 'SupportVaalSacrifice');
  assert.equal(vaalRow.phaseStatus, 'deferred');
  assert.equal(vaalRow.phaseReason, 'user-deferred-mechanic');
  const vaal = pobSupportCostInfo(0, linked('VaalSacrifice'), {life: 123, energyShield: 50});
  assert.equal(vaal.lifeSacrifice, 0);
  assert.equal(vaal.energyShieldSacrifice, 0);
  const focus = linked('FocusedChannelling', {channelMs: 10000});
  assert.equal(focus.damage, 1.6);
  assert.equal(pobSupportCostInfo(10, focus).manaCost, 20);
});

test('fixed conversion and separate extra damage share the original packet in both directions', () => {
  for (const [support, from, to, key] of [
    ['PhysicalToLightning', 'physical', 'lightning', 'physicalToLightning'],
    ['ColdToFire', 'cold', 'fire', 'coldToFire'],
  ]) {
    const bonuses = linked(support, {}, 20);
    const result = resolveConversions({parts: {[from]: 100}, conversions: [{from, to, amount: bonuses[key]}], gained: pobSupportGainEdges(bonuses)});
    assert.equal(result.parts[from], 50);
    assert.equal(result.parts[to], 79);
    // Gain copies the original 100 before conversion removes 50. Check
    // both semantic records; presentation order is not part of settlement.
    assert.equal(result.steps.length,2);
    assert.deepEqual(result.steps.find(step=>step.kind==='convert'),
      {kind:'convert',from,to,amount:50,source:null});
    const gain=result.steps.find(step=>step.kind==='gain');
    assert.ok(gain,'gain has its own record');
    assert.deepEqual({kind:gain.kind,from:gain.from,to:gain.to},{kind:'gain',from,to});
    close(gain.amount,29);
    close(result.packets.find(packet=>packet.gain)?.amount,29);
  }
});

test('chain, fork, pierce, return and echo preserve per-projectile segments and return-only penalties', () => {
  const bonuses = linked('LesserMultipleProjectiles Chain Fork Pierce ReturningProjectiles SpellEcho');
  const plan = pobSupportActionPlan(bonuses);
  assert.equal(plan.shots, 3);
  assert.equal(plan.segments.length, 66);
  assert.equal(plan.segments.filter(segment => segment.kind === 'return').length, 12);
  assert.ok(plan.segments.every(segment => Math.abs(segment.hitMore - (segment.kind === 'return' ? 0.27 : 0.9)) < 1e-9)); // 3.19 Spell Echo 10% less
  assert.equal(pobSupportActionPlan(linked('GreaterFork'), {random: () => 0}).segments.length, 13);
  assert.equal(pobSupportActionPlan(linked('GreaterChain'), {chains: 3}).chains, 6);
  assert.equal(pobSupportActionPlan(linked('Barrage')).attackTimeFactor, 1.2); // 3.19: four projectiles, 5% each
  assert.equal(pobSupportActionPlan(linked('SpellCascade')).segments.length, 3);
  assert.equal(pobSupportActionPlan(linked('GreaterSpellCascade')).segments.length, 5);
  assert.equal(pobSupportActionPlan(linked('GreaterAncestralCall')).segments.length, 4);
  assert.equal(pobSupportActionPlan(linked('MeleeSplash')).segments[1].hitMore, 0.5);
});

test('Greater Spell Echo, Greater Multistrike, Ruthless and Fist of War assign per-action and per-repeat weights', () => {
  const echo = pobSupportActionPlan(linked('GreaterSpellEcho'));
  assert.deepEqual(echo.segments.map(segment => segment.hitMore), [1, 1.1, 1.2]);
  assert.deepEqual(echo.segments.map(segment => segment.areaFactor), [1, 1.2, 1.4]);
  const melee = linked('GreaterMultistrike Ruthless');
  const third = pobSupportActionPlan(melee, {actionNumber: 3});
  assert.equal(third.stunMs, 800);
  close(third.segments[3].hitMore, 0.8 * 1.66 * 1.7);
  close(pobSupportActionPlan(melee, {actionNumber: 2}).segments[3].hitMore, 0.8 * 1.66);
  const fist = linked('FistofWar');
  const state = {};
  advancePobSupportEvent(fist, state, {type: 'attack', now: 0});
  assert.equal(pobSupportActionPlan(fist, pobSupportContext(state, 2499)).segments[0].hitMore, 1);
  assert.equal(pobSupportActionPlan(fist, pobSupportContext(state, 2500)).segments[0].hitMore, 1.7);
});

test('deployment plans enforce lifetime, speed, detonation cascade, count, placement and owner attack gating', () => {
  const trap = pobSupportDeployment(linked('Trap MultipleTraps AdvancedTraps'), 'trap', {limit: 15, placementMs: 1150, ageMs: 4000});
  assert.equal(trap.count, 3);
  assert.equal(trap.limit, 18);
  assert.equal(trap.ready, false);
  assert.equal(trap.placementMs, 1000);
  close(trap.damageMore, 0.8 * 0.42);
  const mine = pobSupportDeployment(linked('BlastchainMine Minefield'), 'mine', {limit: 15, priorDetonations: 3});
  assert.equal(mine.count, 5);
  assert.equal(mine.detonationMs, 250);
  close(mine.damageMore, 0.4715);
  assert.equal(pobSupportDeployment(linked('HighImpactMine'), 'mine', {activeMines: 6}).doubleDamageChance, 0.12);
  assert.equal(pobSupportDeployment(linked('LocusMine'), 'mine', {distance: 29}).ready, false);
  const assembly = linked('SwiftAssembly');
  assert.deepEqual([0, 0.04, 0.10, 0.2].map(assemblyRoll => pobSupportDeployment(assembly, 'mine', {limit: 15, assemblyRoll}).count), [4, 3, 2, 1]);
  const totem = pobSupportDeployment(linked('BallistaTotem MultipleTotems FocusedBallista'), 'totem', {useIntervalMs: 500});
  assert.equal(totem.limit, 5);
  assert.equal(totem.count, 2);
  assert.equal(totem.useIntervalMs, 800);
  assert.equal(totem.ready, false);
  assert.equal(pobSupportDeployment(linked('Invention', {placedMs: 10000}), 'mine').damageMore, 2);
});

test('cooldown uses, brand timing, warcry speed and gem progression apply at their own stage', () => {
  const second = linked('SecondWind', {}, 20, 20);
  assert.equal(pobSupportCooldown(second, {cooldown: 2}).storedUses, 2);
  assert.equal(pobSupportCooldown(second, {cooldown: 2, instant: true}).storedUses, 1);
  const discardedRetaliation=linked('ExpertRetaliation', {}, 1, 20);
  assert.deepEqual(discardedRetaliation.sourceEffects??[],[],'discarded retaliation applies no linked source');
  assert.equal(pobSupportCooldown(discardedRetaliation,{cooldown:3}).cooldownMs,3000,
    'discarded retaliation cannot shorten the base cooldown');
  const brand = pobSupportStatAdjustments(linked('Swiftbrand'), {brandIntervalMs: 1300, attachedMs: 10000});
  assert.equal(brand.brandIntervalMs, 1000);
  assert.equal(brand.attachedMs, 3500);
  assert.equal(pobSupportStatAdjustments(linked('UrgentOrders'), {warcryTimeMs: 1500}).warcryTimeMs, 1000);
  const gem = {level: 19, quality: 10, xp: 100, cap: 40};
  assert.deepEqual(pobSupportedGemProgress(linked('Eclipse', {}, 3, 20), gem), {level: 20, quality: 22, supportXp: 200});
  const equipment = pobLinkedSupportBonuses([{definitionId: ids.get('Empower'), effectiveLevel: 3, grant: {}, quality: 20}]);
  assert.equal(pobSupportedGemProgress(equipment, gem).supportXp, 100);
});

test('hit, cull, leech, defence bypass and elemental ailment transfer respect target conditions', () => {
  const hit = {rarity: 'magic', life: 31, maxLife: 100, playerMaxLife: 500, damage: 2, attack: true};
  const cull = linked('CullTheWeak', {}, 1, 20);
  assert.equal(pobSupportHitResult(cull, hit).lifeGained, 10);
  assert.equal(pobSupportHitResult(cull, {...hit, rarity: 'rare'}).life, 29);
  assert.equal(pobSupportHitResult(linked('Pacifism'), {...hit, damage: 100}).life, 1);
  const leech = pobSupportHitResult(linked('LifeLeech ManaLeech EnergyLeech'), {...hit, life: 100, damage: 100});
  close(leech.lifeLeeched, 2);
  close(leech.manaLeeched, 2);
  close(leech.energyShieldLeeched, 1.5);
  const linkedAilments = pobSupportHitResult(linked('CrustaceousGrasp'), {...hit, chill: 0.22});
  assert.equal(linkedAilments.shock, 0.22);
  assert.equal(pobSupportHitResult(linked('LethalDose'), {...hit, poisoned: true}).poisons, 3);
  assert.equal(pobSupportHitResult(linked('LethalDose', {poisonStacks: 1}), {...hit, poisoned: true}).poisons, 1);
  const defence = pobSupportDefences(linked('FirePenetration InvertTheRules BlockChanceReduction'),
    {resistance: {fire: 0.3}, attackBlock: 0.4, blocked: true}, {invert: 0.2});
  assert.equal(defence.resistance.fire, -0.5);
  close(defence.attackBlock, 0.3);
  assert.equal(defence.overpoweredMs, 4000);
});

test('Sadism, Rupture and Bloodsoaked Banner keep time bases separate; Frigid Bond settles, deferred Vaal Temptation does not', () => {
  const ailment = {kind: 'bleed', dps: 100, durationMs: 8000};
  const fast = pobSupportAilment(linked('Sadism'), ailment);
  assert.deepEqual(fast, {dps: 160, durationMs: 1500, ruptureStacks: 0});
  const ruptured = pobSupportAilment(linked('Rupture'), {...ailment, critical: true, ruptureStacks: 1});
  assert.deepEqual(ruptured, {dps: 120, durationMs: 6400, ruptureStacks: 2});
  // Frigid Bond wired with Link (2026-12-26): level 1 beam cold DoT
  // 24884/min scaled by spell damage. Vaal Temptation stays deferred
  // (2026-12-25) and settles nothing.
  const frigidRow = POB_SUPPORT_GEMS.find(item => item.id === ids.get('FrigidBond'));
  assert.equal(frigidRow.phaseStatus, 'in-scope', 'FrigidBond');
  const vaalRow = POB_SUPPORT_GEMS.find(item => item.id === ids.get('VaalTemptation'));
  assert.equal(vaalRow.phaseStatus, 'deferred', 'VaalTemptation');
  assert.equal(vaalRow.phaseReason, 'user-deferred-mechanic', 'VaalTemptation');
  const bond = pobSupportDamageOverTime(linked('FrigidBond'), {inBeam: true, dps: 0, spellDamagePct: 0.5});
  close(bond.beamColdDps, 24884 / 60 * 1.5);
  const temptation = pobSupportDamageOverTime(linked('VaalTemptation'), {preventionMs: 2000, dps: 0});
  assert.equal(temptation.soulGainPreventionMs, 2000);
  assert.equal(temptation.selfPhysicalDamage, 0);
  const banner = linked('BloodsoakedBanner');
  const pulse = elapsedMs => pobSupportDamageOverTime(banner, {dps: 0, elapsedMs, valour: 5}).corruptedBloodDps;
  assert.equal(pulse(999), 0);
  close(pulse(1000), 1255 / 60 * 5);
  close(pulse(9000), 1255 / 60 * 5 * 8);
});

test('per-active thresholds, cooldowns and paid buffs survive split advancement and JSON restore', () => {
  const cwdt = linked('CastWhenDamageTaken', {}, 1, 20);
  const a = {}, b = {};
  const damage = (state, now, amount) => advancePobSupportEvent(cwdt, state, {type: 'damageTaken', now, damage: amount}).triggered;
  // 3.19 CWDT level-1 threshold is 528 damage.
  assert.equal(damage(a, 0, 520), false);
  assert.equal(damage(b, 1, 5), false);
  const restored = JSON.parse(JSON.stringify(a));
  assert.equal(damage(restored, 2, 10), true);
  assert.equal(damage(restored, 251, 1000), false);
  assert.equal(damage(restored, 252, 530), true);
  const state = {};
  const spell = linked('ArcaneSurge Inspiration');
  advancePobSupportEvent(spell, state, {type: 'paid', mana: 15, now: 10});
  assert.equal(pobSupportContext(state, 4009).arcaneSurge, true);
  assert.equal(pobSupportContext(state, 4010).arcaneSurge, false);
  assert.equal(state.inspirationCharges, 1);
  advancePobSupportEvent(spell, state, {type: 'paid', mana: 107, now: 20});
  assert.equal(state.inspirationCharges, 0);
  const life = linked('Lifetap Transfusion');
  const paid = advancePobSupportEvent(life, state, {type: 'paid', life: 431, now: 30});
  assert.equal(paid.minionSouls, 2);
  assert.equal(state.transfusionLife, 31);
  assert.equal(pobSupportContext(state, 4029).lifetap, true);
  assert.equal(pobSupportContext(state, 4030).lifetap, false);
});

test('on-stun, death, ward break, rare mark and Manaforged Arrows require their own events', () => {
  const fire = (name, event, state = {}, roll = 0) => advancePobSupportEvent(linked(name), state, {now: 0, ...event}, () => roll).triggered;
  assert.equal(fire('CastWhenStunned', {type: 'stun'}, {}, 0.5), false);
  assert.equal(fire('CastWhenStunned', {type: 'stun'}, {}, 0.49), true);
  assert.equal(fire('CastOnDeath', {type: 'stun'}), false);
  assert.equal(fire('CastOnDeath', {type: 'death'}), true);
  assert.equal(fire('CastOnWardBreak', {type: 'wardBreak'}), true);
  assert.equal(fire('MarkOnHit', {type: 'hit', attack: true, rareOrUnique: true}), true);
  assert.equal(fire('MarkOnHit', {type: 'hit', attack: true, rareOrUnique: false}), false);
  const state = {};
  const event = {type: 'otherBowCost', manaCost: 10, mana: 15};
  assert.equal(fire('ManaforgedArrows', {...event, sameSkill: true}, state), false);
  assert.equal(fire('ManaforgedArrows', event, state), false);
  assert.equal(fire('ManaforgedArrows', event, state), true);
});

test('seals, trauma, wildshards and overload expire against simulation milliseconds', () => {
  const state = {};
  const seal = linked('Unleash');
  const tick = (bonus, type, now, extra) => advancePobSupportEvent(bonus, state, {type, now, ...extra});
  tick(seal, 'tick', 0);
  tick(seal, 'tick', 899);
  const cast = tick(seal, 'cast', 2800);
  assert.equal(cast.sealsSpent, 3);
  assert.deepEqual(pobSupportActionPlan(seal, {seals: cast.sealsSpent}).segments.map(hit => hit.hitMore), [1, 0.5, 0.5, 0.5]);
  const trauma = linked('Trauma');
  assert.equal(tick(trauma, 'hit', 3000, {firstHit: true, melee: true}).selfPhysicalDamage, 13);
  assert.equal(tick(trauma, 'hit', 3001, {firstHit: true, melee: true}).selfPhysicalDamage, 26);
  assert.equal(pobSupportContext(state, 8000).trauma, 1);
  const gluttony = linked('Gluttony');
  for (let i = 1; i <= 10; i++) tick(gluttony, 'cast', 9000 + i);
  assert.equal(pobSupportContext(state, 13009).disgorge, true);
  assert.equal(pobSupportContext(state, 13010).disgorge, false);
  tick(linked('OverloadedIntensity'), 'intensityLost', 14000, {count: 13});
  assert.equal(pobSupportContext(state, 14000).overloadedIntensity, 2);
  assert.equal(pobSupportContext(state, 24000).overloadedIntensity, 0);
});

test('aura and minion effects stay scoped to the beneficiary and current guardian count', () => {
  const generosity = pobSupportAura(linked('Generosity'));
  assert.equal(generosity.selfEffect, 0);
  assert.equal(generosity.allyEffect, 1.2);
  assert.equal(pobSupportAura(linked('ScornfulHerald'), {herald: true}).selfEffect, 0);
  assert.equal(pobSupportAura(linked('EldritchBlasphemy'), {elapsedMs: 5000}).malignantMadness, true);
  assert.equal(pobSupportAura(linked('Hexpass'), {hexproof: true}).disablesCrit, true);
  const minion = count => pobSupportMinion(linked('Companionship Congregation', {minionCount: count}),
    {limit: 10, ownerIncoming: 100, incoming: 100});
  assert.equal(minion(1).redirected, 15);
  assert.equal(minion(1).incoming, 76);
  assert.equal(minion(2).redirected, 0);
  assert.equal(minion(2).limit, 13);
});

test('on-hit and on-kill rolls create scoped damage, durations, recovery and drops', () => {
  const hit = {type: 'hit', attack: true, melee: true, physicalDamage: 100, now: 0};
  const result = advancePobSupportEvent(linked('Decay Hallow Impale Blind Maim WitheringTouch'), {}, hit, () => 0);
  assert.equal(result.decay.dps, 120);
  assert.equal(result.impale.damage, 10);
  assert.equal(result.blind.chance, 0.1);
  assert.equal(result.wither.durationMs, 2000);
  assert.equal(result.maim.physicalTakenPct, 0.1);
  assert.deepEqual(result.hallow, {durationMs: 6000, extraPhysFire: 0.25});
  const kill = {type: 'kill', now: 1000, maxLife: 500, power: 10};
  const rewards = advancePobSupportEvent(linked('GreaterDevour Annhilation ItemRarity'), {}, kill, () => 0);
  assert.equal(rewards.life, 400);
  assert.equal(rewards.mana, 40);
  assert.equal(rewards.gainSoul, true);
  assert.equal(rewards.drops.rarity, 0.4);
  assert.deepEqual(rewards.explosion, {damage: 50, type: 'fire'});
});

const grantedCases = [
  ['Shockwave', 'hit', {melee: true}], ['VoidShockwave', 'hit', {melee: true}],
  ['ImpendingDoom', 'hexEnd'], ['PrismaticBurst', 'hit', {attack: true}],
  ['Flamewood', 'totemHitTaken'], ['SacredWisps', 'hit', {attack: true}],
  ['Pyre', 'hit', {melee: true, ignited: true}], ['Bonespire', 'warcry'],
  ['Foulgrasp', 'brandRecall'], ['Hiveborn', 'offering'], ['Fissure', 'slamImpact'],
  ['GreaterKineticInstability', 'hit', {attack: true, critical: true}],
  ['Crystalfall', 'slamImpact'], ['KineticInstability', 'kill', {attack: true}],
  ['LivingLightning', 'hit', {lightningDamage: 1}], ['Windburst', 'hit', {attack: true}],
  ['Hextoad', 'tick'],
];
for (const [name, type, details] of grantedCases) {
  test('Support' + name + ' emits its granted effect only on the source event', () => {
    const bonus = linked(name);
    const state = {};
    const expected = POB_SUPPORT_GEMS.find(row => row.id === ids.get(name)).sourceFields.secondaryEffectId;
    assert.deepEqual(advancePobSupportEvent(bonus, state, {type: 'tick', now: 0}).granted, []);
    if (name === 'Windburst') advancePobSupportEvent(bonus, state, {type: 'move', metres: 10, now: 0});
    if (name === 'Hextoad') advancePobSupportEvent(bonus, state, {type: 'hexStart', now: 0});
    const event = advancePobSupportEvent(bonus, state, {type, now: 1000, ...details}, () => 0);
    assert.deepEqual(event.granted.map(grant => grant.effectId), [expected]);
  });
}

test('SupportPredator focuses the current target and grants Signal Prey for active integration', () => {
  const bonus = linked('Predator');
  assert.equal(bonus.grantedEffects[0].effectId, 'SignalPrey');
  assert.equal(bonus.minionSupport.predator.focusCurrentTarget, 1);
  assert.equal(bonus.minionSupport.predator.focusedTargetDamageMore, 1.15);
});

test('support cost separates ES, fixed Vaal souls, percentage payments and per-second rates', () => {
  const support = linked('AddedFireDamage');
  const cost = pobSupportCostInfo({cost: {Mana: 14, Life: 14, ES: 14, Soul: 30}}, support, {energyShield: 15, souls: 30});
  assert.deepEqual([cost.manaCost, cost.lifeCost, cost.energyShieldCost, cost.soulCost], [16, 16, 16, 30]);
  assert.equal(cost.canPay, false);
  const percent = pobSupportCostInfo({cost: {ManaPercent: 5}}, support, {maxMana: 800});
  assert.equal(percent.manaCost, 48);
  const channel = pobSupportCostInfo({cost: {ManaPerMinute: 900}}, support);
  assert.equal(channel.manaCost, 0);
  assert.equal(channel.manaPerSecond, 18);
  const life = pobSupportCostInfo({cost: {ManaPerMinute: 900}}, linked('Lifetap'));
  assert.equal(life.lifePerSecond, 45);
  assert.equal(life.manaPerSecond, 0);
  const leech = pobSupportStatAdjustments(linked('LifeLeech ManaLeech EnergyLeech'), {attack: true});
  close(leech.lifeLeech, 0.02);
  close(leech.manaLeech, 0.02);
  close(leech.energyShieldLeech, 0.015);
});

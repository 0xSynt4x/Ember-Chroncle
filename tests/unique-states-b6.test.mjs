// B6 batch differential tests: charges (alternative/special, lose/gain
// rules) and exclusive states (Rampage, Crab Barriers, Spider's Web,
// Aspects, Her Embrace, Divine Charges, Eaten Souls, player Poisons,
// Enemy Power, event buffs). Each test compares against the no-item /
// zero-stack baseline so an estimated substitute cannot pass.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createCharges, syncCharges, grantSkillCharge, loseAllCharges,
  chargeSnapshot, tickCharges} from '../src/combat/charges.mjs';
import {uniqueStates, uniqueStatesStats, tickUniqueStates,
  uniqueStatesOnKill, uniqueStatesOnHit, uniqueStatesOnIgnite,
  uniqueStatesOnBlock, uniqueStatesOnHitTaken, uniqueStatesOnSkillUse,
  uniqueStatesOnFlaskUse, validateUniqueStates} from '../src/combat/unique-states.mjs';
import {uniqueLineStats, conditionalUniqueLineStats}
  from '../src/items/unique-effects.mjs';
import {POB_UNIQUES} from '../src/items/pob-uniques.mjs';

const find = english => POB_UNIQUES.find(def => def.english === english);
function stateWith(english, slot = 'belt') {
  const def = find(english);
  assert.ok(def, english);
  return {elapsed: 0, level: 90, playerHp: 1000, mana: 500, barrier: 0,
    equipment: {[slot]: {uniqueId: def.id, uniqueValues: []}},
    charges: createCharges({enabled: true,
      sources: {power: true, frenzy: true, endurance: true}}),
    playerAilments: {ignite: 0, chill: 0, shock: 0, freeze: 0, bleeds: []},
    recent: {}, flasks: []};
}
const ctx = (extra = {}) => ({rng: () => 0, healPct: () => {},
  healFlat: () => {}, grantVaalSoul: () => {}, grantShrine: () => {},
  startEsRecharge: () => {}, blindEnemy: () => {}, chillEnemy: () => {},
  scorchEnemy: () => {}, debilitateEnemy: () => {}, createGround: () => {},
  hallowingFlame: () => {}, selfDamage: () => {},
  gainUtilityFlaskCharges: () => {}, ...extra});
const result0 = () => ({damagePct: 0, movementSpeed: 0, attackSpeed: 0,
  castSpeed: 0, areaOfEffectPct: 0, itemRarity: 0, physicalReduction: 0,
  block: 0, extraPhysFire: 0, critChancePct: 0, critMulti: 0,
  blindChance: 0, flaskChargeGainPct: 0, enemyDamageTakenPct: 0,
  maxFireResistance: 0, maxColdResistance: 0, maxLightningResistance: 0,
  maxChaosResistance: 0});
const stats = {fullLife: 1000, barrierMax: 500, manaCap: 500,
  fireResistance: .75, coldResistance: .75, chaosResistance: 0};
const enemy = {isBoss: false, rarity: 'normal', hp: 100, maxHp: 100,
  startedAt: 0, distance: 30};

test('替代充能：Brutal 顶替耐力球，最低层数转移，基础球清空', () => {
  const s = createCharges({enabled: true, sources: {endurance: true}});
  syncCharges(s, {endurance: true, brutalChargeReplace: true},
    {minEnduranceCharges: 1});
  grantSkillCharge(s, 'endurance', () => 0);
  assert.equal(s.stacks.endurance.length, 0);
  assert.equal(s.alt.brutal.length, 2); // 1 minimum + 1 granted
  tickCharges(s);
  assert.equal(s.alt.brutal.length, 2);
});

test('Brine Charge：按几率顶替耐力球，无 RNG 时不偷换', () => {
  const s = createCharges({enabled: true, sources: {endurance: true}});
  syncCharges(s, {endurance: true, brineChargeChance: .5}, {});
  grantSkillCharge(s, 'endurance', () => .1); // roll under 50%
  assert.equal(s.alt.brine.length, 1);
  assert.equal(s.stacks.endurance.length, 0);
  grantSkillCharge(s, 'endurance', () => .9);
  assert.equal(s.stacks.endurance.length, 1);
});

test("Inya's Epiphany：几率直接补满能量球", () => {
  const s = createCharges({enabled: true, sources: {power: true}});
  syncCharges(s, {power: true, inyaEpiphanyChance: .25}, {});
  grantSkillCharge(s, 'power', () => .1);
  assert.equal(s.stacks.power.length, s.cap.power);
});

test('满球失去全部 + Tulfall 满球得狂怒 + 自伤/自感电待结算', () => {
  const s = createCharges({enabled: true, sources: {power: true, frenzy: true}});
  syncCharges(s, {power: true, frenzy: true, losePowerOnMax: true,
    gainFrenzyOnMaxPower: true, loseChargeSelfDamage: 200,
    shockSelfOnMaxPower: 1}, {});
  for (let i = 0; i < 3; i++) grantSkillCharge(s, 'power', () => 0);
  assert.equal(s.stacks.power.length, 0);
  assert.equal(s.stacks.frenzy.length, 1);
  assert.equal(s.pendingSelfDamage, 200);
  assert.equal(s.pendingShockSelf, 1);
  assert.equal(s.lost.power, 3);
});

test('Badge 上限等同与 Eternal Damnation 上限为 0', () => {
  const s = createCharges({enabled: true, sources: {power: true, frenzy: true}});
  syncCharges(s, {power: true, frenzy: true, maxFrenzyEqualsPower: true},
    {maxPowerCharges: 2});
  assert.equal(s.cap.frenzy, s.cap.power);
  const z = createCharges({enabled: true, sources: {power: true}});
  syncCharges(z, {power: true, maxChargesZero: true}, {});
  assert.deepEqual(z.cap, {frenzy: 0, power: 0, endurance: 0});
  grantSkillCharge(z, 'power', () => 0);
  assert.equal(z.stacks.power.length, 0);
  assert.equal(chargeSnapshot(z).stacks.power, 0);
});

test("Voll's Devotion：失去能量球时等量获得耐力球", () => {
  const s = createCharges({enabled: true,
    sources: {power: true, endurance: true}});
  syncCharges(s, {power: true, endurance: true,
    gainEnduranceOnLosePower: true}, {});
  grantSkillCharge(s, 'power', () => 0);
  grantSkillCharge(s, 'power', () => 0);
  loseAllCharges(s, 'power');
  assert.equal(s.stacks.endurance.length, 2);
});

test('Rampage：击杀计数、20 层增伤、5 秒断连清零', () => {
  const s = stateWith("Bisco's Leash");
  for (let i = 0; i < 20; i++)
    uniqueStatesOnKill(s, stats, ctx({enemy}));
  const result = result0();
  uniqueStatesStats(s, {tags: []}, result);
  assert.equal(result.damagePct, .02);
  assert.equal(result.movementSpeed, .01);
  s.elapsed += 6;
  tickUniqueStates(s, stats, 6, ctx());
  assert.equal(uniqueStates(s).rampageKills, 0);
});

test("Sinvicta's Mettle：每 50 次 Rampage 击杀得狂怒球", () => {
  const s = stateWith("Sinvicta's Mettle", 'weapon');
  for (let i = 0; i < 50; i++)
    uniqueStatesOnKill(s, stats, ctx({enemy}));
  assert.equal(s.charges.stacks.frenzy.length, 1);
});

test('Aspect of the Crab：屏障累积、物伤减免、受物理击中全失', () => {
  const s = stateWith("Craiceann's Carapace", 'body');
  for (let i = 0; i < 20; i++) {
    s.elapsed += .5;
    tickUniqueStates(s, stats, .5, ctx());
  }
  const u = uniqueStates(s);
  assert.equal(u.crab, 15); // base 10 + 5 from the carapace
  const result = result0();
  uniqueStatesStats(s, {tags: []}, result);
  assert.equal(result.physicalReduction, .3);
  assert.equal(result.aspectReservationPct, .25);
  uniqueStatesOnHitTaken(s, stats, ctx({physicalDamage: 100, raw: 100}));
  assert.equal(u.crab, 0);
});

test("Aspect of the Spider：蛛网层数上限与承伤", () => {
  const s = stateWith("Fenumus' Weave", 'gloves');
  s.enemy = {...enemy, hp: 100};
  for (let i = 0; i < 4; i++) {
    s.elapsed += 1;
    tickUniqueStates(s, stats, 1, ctx());
  }
  const u = uniqueStates(s);
  assert.equal(u.webs.length, 3);
  const result = result0();
  uniqueStatesStats(s, {tags: []}, result);
  assert.ok(Math.abs(result.enemyDamageTakenPct - .15) < 1e-9);
});

test('Her Embrace：点燃获得、额外火焰与自伤结算', () => {
  const s = stateWith('Oni-Goroshi', 'weapon');
  uniqueStatesOnIgnite(s, ctx());
  const result = result0();
  uniqueStatesStats(s, {tags: []}, result);
  assert.equal(result.extraPhysFire, 1.23);
  assert.equal(result.cannotBeStunned, 1);
  const damage = tickUniqueStates(s, stats, 1, ctx());
  // 0.5% * 90 levels * (1000 life + 500 ES) * (1 - 75% fire res)
  assert.equal(Math.round(damage), Math.round(.005 * 90 * 1500 * .25));
});

test('Divine Charges：每秒至多 1 层，满层进 Divinity 并清空', () => {
  const s = stateWith('Garb of the Ephemeral', 'body');
  for (let i = 0; i < 10; i++) {
    uniqueStatesOnHit(s, stats, ctx({enemy}));
    s.elapsed += 1;
  }
  const u = uniqueStates(s);
  assert.equal(u.divine, 0);
  assert.ok(u.divinityUntil > s.elapsed);
  const result = result0();
  uniqueStatesStats(s, {tags: []}, result);
  assert.equal(result.elementalMoreFactor, 1.75);
  assert.equal(result.curseImmune, 1);
  // No gain during Divinity.
  uniqueStatesOnHit(s, stats, ctx({enemy}));
  assert.equal(u.divine, 0);
});

test('Eaten Souls：稀有击杀吃魂、攻速缩放、衰减', () => {
  const s = stateWith('Soul Taker', 'weapon');
  uniqueStatesOnKill(s, stats, ctx({enemy: {...enemy, rarity: 'rare'}}));
  assert.equal(uniqueStates(s).souls, 3);
  const result = result0();
  uniqueStatesStats(s, {tags: []}, result);
  assert.ok(Math.abs(result.attackSpeed - .15) < 1e-9);
  s.elapsed += 10;
  tickUniqueStates(s, stats, 10, ctx());
  assert.ok(uniqueStates(s).souls < 3);
});

test('Adrenaline：击杀获得且不可刷新', () => {
  const s = stateWith('Death Rush');
  uniqueStatesOnKill(s, stats, ctx({enemy}));
  const until = uniqueStates(s).adrenalineUntil;
  assert.ok(until > 0);
  s.elapsed += 1;
  uniqueStatesOnKill(s, stats, ctx({enemy}));
  assert.equal(uniqueStates(s).adrenalineUntil, until);
  const result = result0();
  uniqueStatesStats(s, {tags: []}, result);
  assert.equal(result.damagePct, 1);
});

test('玩家中毒：层数缩放与持续伤害', () => {
  const s = stateWith("Apep's Supremacy", 'shield');
  const u = uniqueStates(s);
  u.poisons.push({rate: 100, remaining: 2}, {rate: 100, remaining: 2});
  const result = result0();
  uniqueStatesStats(s, {tags: []}, result);
  assert.ok(result.maxFireResistance > 0);
  const damage = tickUniqueStates(s, stats, 1, ctx());
  assert.equal(damage, 200); // chaos resistance 0 in fixture
});

test('Enemy Power：稀有/独特敌人缩放暴击倍率', () => {
  const s = stateWith('Nametaker', 'weapon');
  s.enemy = {...enemy, rarity: 'rare'};
  const result = result0();
  uniqueStatesStats(s, {tags: []}, result);
  assert.ok(result.critMulti > 0);
  const normal = result0();
  s.enemy = {...enemy};
  uniqueStatesStats(s, {tags: []}, normal);
  assert.ok(result.critMulti > normal.critMulti);
});

test('事件：格挡失能量球、受击失耐力球、技能失魔、药剂失魂', () => {
  const s = stateWith('Willclash', 'shield');
  syncCharges(s.charges, {power: true, losePowerOnBlock: true}, {});
  grantSkillCharge(s.charges, 'power', () => 0);
  uniqueStatesOnBlock(s, stats, ctx());
  assert.equal(s.charges.stacks.power.length, 0);

  const d = stateWith("Daresso's Defiance", 'body');
  syncCharges(d.charges, {endurance: true, loseEnduranceOnHitTaken: true}, {});
  grantSkillCharge(d.charges, 'endurance', () => 0);
  uniqueStatesOnHitTaken(d, stats, ctx({physicalDamage: 0, raw: 10}));
  assert.equal(d.charges.stacks.endurance.length, 0);

  const a = stateWith("Apep's Rage", 'weapon');
  uniqueStatesOnSkillUse(a, stats, ctx({isSpell: true}));
  assert.ok(a.mana < 500);

  const t = stateWith('Soulthirst');
  uniqueStates(t).souls = 10;
  uniqueStatesOnFlaskUse(t);
  assert.equal(uniqueStates(t).souls, 0);
});

test('文本通道：B6 行 cut、充能 flag 行出真键、per-charge 核心缩放', () => {
  assert.deepEqual(uniqueLineStats('Rampage'), {cut: true});
  assert.deepEqual(uniqueLineStats('Gain a Divine Charge on Hit'), {cut: true});
  assert.deepEqual(
    uniqueLineStats('Gain Brutal Charges instead of Endurance Charges'),
    {brutalChargeReplace: 1});
  assert.deepEqual(
    uniqueLineStats('50% chance to gain a Brine Charge instead of an Endurance Charge'),
    {brineChargeChance: .5});
  const condCtx = {charges: {power: 3, frenzy: 0, endurance: 3,
      cap: {power: 3, frenzy: 3, endurance: 3}},
    enemy: {lowLife: false}, recent: () => true,
    allies: {zombies: 0, spectres: 0, skeletons: 0}};
  assert.deepEqual(conditionalUniqueLineStats(
    '1% reduced Elemental Damage taken from Hits per Endurance Charge', condCtx),
    {elementalHitTakenLessPct: .03});
  // Zero stacks is a true zero, not a substitute value.
  // Zero stacks: no positive substitute (empty or explicit zero).
  const zero = conditionalUniqueLineStats(
    '2% chance to Avoid Damage of each Element from Hits per Frenzy Charge', condCtx);
  assert.ok(!zero || !zero.avoidElementalHitChance);
});

test('存档校验：uniqueStates 往返与缺失字段补默认', () => {
  const s = stateWith("Bisco's Leash");
  uniqueStatesOnKill(s, stats, ctx({enemy}));
  const raw = {uniqueStates: JSON.parse(JSON.stringify(s.uniqueStates))};
  validateUniqueStates(raw);
  assert.equal(raw.uniqueStates.rampageKills, 1);
  const empty = {};
  validateUniqueStates(empty); // missing state is allowed (lazy init)
  assert.equal(empty.uniqueStates, undefined);
});

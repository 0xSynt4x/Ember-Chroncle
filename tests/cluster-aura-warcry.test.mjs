import test from 'node:test';
import assert from 'node:assert/strict';
import {passiveLineEffect} from '../src/game/passive-line-effects.mjs';
import {CLUSTER_NOTABLES} from '../src/data/cluster-jewel-data.mjs';
import {applyAuras, tickBlessings} from '../src/skills/auras.mjs';
import {castVaalBuff} from '../src/skills/vaal-buffs.mjs';
import {resolvePobPersistentAuraGem} from '../src/skills/pob-persistent-effect-rules.mjs';
import {applyWarcryUseEffects, applyWarcryStats, exertWarcry} from '../src/skills/warcries.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createCharges, chargeSources, syncCharges} from '../src/combat/charges.mjs';
import {hallowingFlameExtra, newAscSys} from '../src/game/ascendancy-systems.mjs';
import {createGame, getStats, perform, advanceGame, serializeGame, deserializeGame} from '../src/core/engine.mjs';
import {SOCKETS, clusterNodeList} from '../src/game/jewels.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

const NOTABLES = [
  'Spiteful Presence', 'Destructive Aspect', 'Electric Presence', 'Volatile Presence',
  'Righteous Path', 'Pure Might', 'Pure Guile', 'Pure Aptitude', 'Self-Control',
  'Uncompromising', 'Sublime Form', 'Mortifying Aspect', 'Frantic Aspect',
  'Replenishing Presence', 'Introspection', 'Purposeful Harbinger',
  'Mob Mentality', 'Haunting Shout', 'Lead By Example', 'Warning Call',
  'Rattling Bellow', 'Fearsome Warrior', 'Shrieking Bolts',
];
// Holy Word / Fiery Aegis are post-3.19 notables: out of the 3.19 pool.

test('星团保留/光环与战吼大点 23 条全部映射，数值从词条文本解析', () => {
  for (const name of NOTABLES)
    assert.equal(CLUSTER_NOTABLES[name].unsupported, undefined, name);
  // Magnitudes parse from the line text, not hardcoded values.
  assert.deepEqual(passiveLineEffect('Hatred has 37% increased Mana Reservation Efficiency').stats,
    {hatredReservationEfficiency: .37});
  assert.deepEqual(passiveLineEffect('Purity of Ice has 61% increased Mana Reservation Efficiency').stats,
    {purityOfIceReservationEfficiency: .61});
  assert.deepEqual(passiveLineEffect('Non-Curse Aura Skills have 33% increased Duration').stats,
    {nonCurseAuraDurationPct: .33});
  assert.deepEqual(passiveLineEffect('Auras from your Skills have 12% increased Effect on you').stats,
    {auraEffectOnYouPct: .12});
  assert.deepEqual(passiveLineEffect(
    'Auras from your Skills have 8% increased Effect on you for each Herald affecting you, up to a maximum of 40%').stats,
    {auraEffectOnYouPerHeraldPct: .08, auraEffectOnYouPerHeraldCapPct: .4});
  assert.deepEqual(passiveLineEffect(
    'Warcries have 5% Chance to grant an Endurance, Frenzy or Power Charge per Power').stats,
    {warcryChargeChancePerPower: .05});
  assert.deepEqual(passiveLineEffect('Enemies Taunted by your Warcries are Intimidated').stats,
    {warcryTauntIntimidates: 1});
  assert.deepEqual(passiveLineEffect(
    'When you Warcry, you and nearby Allies gain Onslaught for 4 seconds').stats,
    {warcryOnslaughtDuration: 4});
  assert.deepEqual(passiveLineEffect(
    'Gain 25% increased Armour per 5 Power for 8 seconds when you Warcry, up to a maximum of 100%').stats,
    {warcryArmourPer5PowerPct: .25, warcryArmourDuration: 8, warcryArmourCapPct: 1});
  assert.deepEqual(passiveLineEffect('Exerted Attacks have 8% chance to deal Double Damage').stats,
    {exertedDoubleDamageChance: .08});
  assert.deepEqual(passiveLineEffect(
    '25% chance to Intimidate nearby Enemies for 4 seconds on Melee Kill').stats,
    {intimidateOnMeleeKillChance: .25, intimidateOnMeleeKillDuration: 4});
  assert.deepEqual(passiveLineEffect('10% chance to Taunt Enemies on Projectile Hit').stats,
    {tauntOnProjectileHitChance: .1});
  assert.deepEqual(passiveLineEffect('Your Warcries inflict Hallowing Flame').stats,
    {warcryHallowingFlame: 1});
  assert.deepEqual(passiveLineEffect(
    'Hallowing Flame you inflict has 1% increased magnitude per 2% Attack Block chance').stats,
    {hallowMagnitudePerBlockPct: .005});
  // All 13 named auras have their own channel in the generated data.
  const named = {
    'Spiteful Presence': 'hatredReservationEfficiency',
    'Destructive Aspect': 'prideReservationEfficiency',
    'Electric Presence': 'wrathReservationEfficiency',
    'Volatile Presence': 'angerReservationEfficiency',
    'Righteous Path': 'zealotryReservationEfficiency',
    'Pure Might': 'purityOfFireReservationEfficiency',
    'Pure Guile': 'purityOfIceReservationEfficiency',
    'Pure Aptitude': 'purityOfLightningReservationEfficiency',
    'Self-Control': 'disciplineReservationEfficiency',
    'Uncompromising': 'determinationReservationEfficiency',
    'Sublime Form': 'graceReservationEfficiency',
    'Mortifying Aspect': 'malevolenceReservationEfficiency',
    'Frantic Aspect': 'hasteReservationEfficiency',
  };
  for (const [name, key] of Object.entries(named))
    assert.ok(CLUSTER_NOTABLES[name].stats[key] > 0, `${name} ${key}`);
});

function selected(id, pool = 'mana', level = 20) {
  const source = resolvePobPersistentAuraGem(id, level, 0);
  return {id, instanceId: id + '-' + pool, pool, level,
    stats: source.stats, reservation: source.reservation};
}
function calculate(auras, bonuses = {}) {
  const stats = {
    intelligence: 0, maxMana: 1000, manaCap: 1000, maxHp: 1000, fullLife: 1000,
    armorPct: 0, regen: 0, resistance: 0, accuracy: 0, critChancePct: 0,
    spellDamagePct: 0, spellCritChancePct: 0, attackSpeed: 0, castSpeed: 0,
    movementSpeed: 0, manaRegen: 0, manaRecoveryMod: 1, manaRegenPct: 0,
    extraPhysFire: 0, damagePct: 0, ...bonuses,
  };
  applyAuras({level: 10, elapsed: 0}, stats, null, auras);
  return stats;
}

test('指定光环保留效率只作用于该光环的魔力保留', () => {
  const base = calculate([selected('pob-hatred'), selected('pob-wrath')]);
  const boosted = calculate([selected('pob-hatred'), selected('pob-wrath')],
    {hatredReservationEfficiency: .5});
  // Hatred reserves 50% of 1000 mana: 500 -> ceil(500 / 1.5) = 334.
  assert.equal(base.auraReservations['pob-hatred-mana'].cost, 500);
  assert.equal(boosted.auraReservations['pob-hatred-mana'].cost, 334);
  assert.equal(boosted.auraReservations['pob-wrath-mana'].cost,
    base.auraReservations['pob-wrath-mana'].cost);
  const purity = calculate([selected('pob-purity-of-fire')],
    {purityOfFireReservationEfficiency: .8});
  assert.equal(purity.auraReservations['pob-purity-of-fire-mana'].cost,
    Math.ceil(350 / 1.8));
  const pride = calculate([selected('pob-pride')], {prideReservationEfficiency: .5});
  assert.equal(pride.auraReservations['pob-pride-mana'].cost, 334);
});

test('仅对你的光环效果：玩家侧提高，盟友份额与捷增益不变', () => {
  const plain = calculate([selected('pob-determination')]);
  const boosted = calculate([selected('pob-determination')], {auraEffectOnYouPct: .1});
  // armorPct base is scaled by effect 1 -> 1.1, so exactly +10% relative.
  near(boosted.armorPct / plain.armorPct, 1.1);
  near(boosted.allyAura.armorPct, plain.allyAura.armorPct);
  // Herald buffs are not auras: effect-on-you does not scale them.
  const heraldPlain = calculate([selected('pob-herald-of-ash')]);
  const heraldBoosted = calculate([selected('pob-herald-of-ash')], {auraEffectOnYouPct: .4});
  near(heraldBoosted.extraPhysFire, heraldPlain.extraPhysFire);
  // Purposeful Harbinger: 8% per herald, capped at 40%.
  const two = calculate(
    [selected('pob-determination'), selected('pob-herald-of-ash'), selected('pob-herald-of-ice')],
    {auraEffectOnYouPerHeraldPct: .08, auraEffectOnYouPerHeraldCapPct: .4,
     maxMana: 10000, manaCap: 10000});
  near(two.auraEffectOnYou, .16);
  near(two.armorPct / plain.armorPct, 1.16);
  const capped = calculate(
    [selected('pob-determination'), selected('pob-herald-of-ash'),
     selected('pob-herald-of-ice'), selected('pob-herald-of-thunder')],
    {auraEffectOnYouPerHeraldPct: .2, auraEffectOnYouPerHeraldCapPct: .4,
     maxMana: 10000, manaCap: 10000});
  near(capped.auraEffectOnYou, .4);
});

test('非诅咒光环持续：神圣祝福与瓦尔光环延长，守卫不受影响', () => {
  const state = {elapsed: 1, blessingInstanceId: 'b', blessingCastInstanceId: 'b',
    blessingCastUntil: .5, blessingUntil: 0};
  const stats = {persistentSkillStatus: {b: {instanceId: 'b',
    blessing: {type: 'divine', duration: 10, cost: 0}}},
    skillDurationPct: 0, nonCurseAuraDurationPct: .2, castSpeed: 0, manaCap: 1000};
  assert.equal(tickBlessings(state, stats), true);
  near(state.blessingUntil, 13);
  const vaalState = {elapsed: 0, vaalBuffs: []};
  const haste = castVaalBuff(vaalState, {id: 'v', definitionId: 'pob-vaal-haste'},
    20, 0, 0, {nonCurseAuraDurationPct: .2});
  const plainState = {elapsed: 0, vaalBuffs: []};
  const plain = castVaalBuff(plainState, {id: 'v', definitionId: 'pob-vaal-haste'}, 20, 0, 0, {});
  near(haste.until / plain.until, 1.2);
  const guardState = {elapsed: 0, vaalBuffs: []};
  const guard = castVaalBuff(guardState, {id: 'g', definitionId: 'pob-vaal-immortal-call'},
    20, 0, 0, {nonCurseAuraDurationPct: .2});
  const guardPlainState = {elapsed: 0, vaalBuffs: []};
  const guardPlain = castVaalBuff(guardPlainState,
    {id: 'g', definitionId: 'pob-vaal-immortal-call'}, 20, 0, 0, {});
  near(guard.until, guardPlain.until);
});

// Gem warcries only: buffs/exerts live on activeEffects, the Warning
// Call armour buff on s.warcryArmourBuff{pct,until}.
function warcryState() {
  return {
    elapsed: 10, onslaughtUntil: 0, activeEffects: [],
    enemy: {hp: 100, maxHp: 100, startedAt: 0, intimidateUntil: 0},
    allies: {units: [{id: 1, hp: 50, onslaughtUntil: 0}, {id: 2, hp: 0, onslaughtUntil: 0}]},
    charges: createCharges({enabled: true}),
    ascSys: newAscSys(),
  };
}

test('战吼使用效果：随机球/猛攻/护甲/威吓/圣焰逐条生效', () => {
  // Mob Mentality: 5% per power; power 20 always grants one random charge.
  const s1 = warcryState();
  const rolls = [0, .99];
  applyWarcryUseEffects(s1, {warcryChargeChancePerPower: .05}, 20, 4, () => rolls.shift());
  const total = Object.values(s1.charges.stacks).reduce((n, list) => n + list.length, 0);
  assert.equal(total, 1);
  assert.equal(s1.charges.stacks.endurance.length, 1);
  // The notable alone keeps the charge system enabled.
  const sources = chargeSources({equipment: {}, gemInstances: {}},
    {warcryChargeChancePerPower: .05}, () => false);
  const synced = syncCharges(createCharges({enabled: true}), sources,
    {warcryChargeChancePerPower: .05});
  assert.equal(synced.enabled, true);
  assert.equal(synced.sources.warcryChargeChancePerPower, .05);
  // Lead By Example: player and living allies gain Onslaught.
  const s2 = warcryState();
  applyWarcryUseEffects(s2, {warcryOnslaughtDuration: 4}, 10, 4, () => 0);
  assert.equal(s2.onslaughtUntil, 14);
  assert.equal(s2.allies.units[0].onslaughtUntil, 14);
  assert.equal(s2.allies.units[1].onslaughtUntil, 0);
  // Warning Call: 25% per 5 power capped at 100%, 8 seconds, stored as
  // s.warcryArmourBuff{pct,until} against the elapsed clock.
  const s3 = warcryState();
  const warning = {warcryArmourPer5PowerPct: .25, warcryArmourDuration: 8, warcryArmourCapPct: 1};
  applyWarcryUseEffects(s3, warning, 12, 4, () => 0);
  near(s3.warcryArmourBuff.pct, .5);
  assert.equal(s3.warcryArmourBuff.until, s3.elapsed + 8);
  const r = {armorPct: .2, damagePct: 0};
  applyWarcryStats(s3, r);
  near(r.armorPct, .7);
  applyWarcryUseEffects(s3, warning, 40, 4, () => 0);
  near(s3.warcryArmourBuff.pct, 1);
  // Armour buff ages out by the clock: at/past `until` it adds nothing.
  s3.elapsed = s3.warcryArmourBuff.until - .25;
  const stillUp = {armorPct: .2, damagePct: 0};
  applyWarcryStats(s3, stillUp);
  near(stillUp.armorPct, 1.2);
  s3.elapsed = s3.warcryArmourBuff.until;
  const expired = {armorPct: .2, damagePct: 0};
  applyWarcryStats(s3, expired);
  near(expired.armorPct, .2);
  // Haunting Shout + Holy Word.
  const s4 = warcryState();
  applyWarcryUseEffects(s4, {warcryTauntIntimidates: 1, warcryHallowingFlame: 1}, 10, 6, () => 0);
  assert.equal(s4.enemy.intimidateUntil, 16);
  assert.equal(s4.ascSys.hallow, 1);
  assert.equal(s4.ascSys.hallowBuffUntil, 16);
  // Fiery Aegis magnitude: 50% block -> +25% magnitude on the 25% base.
  near(hallowingFlameExtra(s4, .5 * 100 * .005), .25 * 1.25);
});

test('竭尽攻击双倍伤害几率（Rattling Bellow）', () => {
  const heavy = SKILLS.find(skill => skill.id === 'heavy');
  const s = warcryState();
  // Empowered attacks live on the gem warcry's activeEffect.
  s.activeEffects = [{instanceId: 'cry', definitionId: 'pob-ancestral-cry',
    level: 20, quality: 0, at: 9, until: 13, empoweredLeft: 2}];
  assert.equal(exertWarcry(s, {exertedDoubleDamageChance: .08}, heavy, {}, () => .01)
    .doubleDamage, true);
  assert.equal(exertWarcry(s, {exertedDoubleDamageChance: .08}, heavy, {}, () => .5)
    .doubleDamage, false);
  assert.equal(s.activeEffects[0].empoweredLeft, 0);
  // Intimidating Cry exerts always double, no roll needed.
  s.activeEffects = [{instanceId: 'cry', definitionId: 'pob-intimidating-cry',
    level: 20, quality: 0, at: 9, until: 13, empoweredLeft: 1}];
  assert.equal(exertWarcry(s, {}, heavy, {}, () => .99).doubleDamage, true);
  assert.equal(s.activeEffects[0].empoweredLeft, 0);
  // Expired effects exert nothing.
  s.activeEffects = [{instanceId: 'cry', definitionId: 'pob-intimidating-cry',
    level: 20, quality: 0, at: 1, until: 10, empoweredLeft: 1}];
  assert.deepEqual(exertWarcry(s, {}, heavy, {}, () => 0),
    {doubleDamage: false, increased: 0});
});

// Socket a Megalomaniac carrying the given notables and allocate its ring.
function clusterGame(notables, classId = 'witch') {
  const s = createGame(classId, 21);
  s.level = 80;
  const socket = SOCKETS.find(x => x.region === classId && x.acceptsClusterJewel)
    || SOCKETS.find(x => x.acceptsClusterJewel);
  assert.ok(perform(s, 'allocate-path', {nodeId: socket.nodeId}).ok);
  const jewel = {id: 'mega', kind: 'cluster', size: 'medium', nodes: 4, sockets: 0,
    enchant: 'nothingness', level: 80, rarity: 'unique', unique: 'megalomaniac',
    name: 'Megalomaniac',
    affixes: notables.map(name => ({id: `notable:${name}`, side: 'prefixes', values: []}))};
  s.jewelBag = [jewel];
  s.jewels = {[socket.branch]: 'mega'};
  s.clusterAlloc = {[socket.branch]: clusterNodeList(jewel).map(node => node.index)};
  return s;
}

test('星团大点经珠宝结算进入 getStats（保留效率/捷光环效果）', () => {
  // Holy Word / Fiery Aegis left the pool with the 3.19 rollback.
  const s = clusterGame(['Spiteful Presence', 'Purposeful Harbinger']);
  const stats = getStats(s);
  near(stats.hatredReservationEfficiency, .5);
  near(stats.auraEffectOnYouPerHeraldPct, .08);
  near(stats.auraEffectOnYouPerHeraldCapPct, .4);
});

test('镶嵌战吼宝石自动释放触发使用效果并可存档恢复（护甲增益状态）', () => {
  const s = clusterGame(['Warning Call', 'Lead By Example', 'Haunting Shout'], 'duelist');
  equipGemAttributes(s);
  const instance = createGemInstance(s, 'heavy');
  assert.ok(perform(s, 'gem-socket', {slot: 'weapon', index: 0, id: instance.id}).ok);
  const cry = createGemInstance(s, 'pob-intimidating-cry', {level: 20});
  assert.ok(perform(s, 'gem-socket', {slot: 'weapon', index: 1, id: cry.id}).ok);
  assert.equal('warcries' in s, false, 'self-selected warcry state is gone');
  s.running = true;
  const stats = getStats(s);
  s.playerHp = stats.maxHp;
  s.mana = stats.manaCap;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e6, maxHp: 1e6, interval: 10, isBoss: true});
  advanceGame(s, 2);
  assert.ok(gemRuntimeFor(s, cry.id).castCount >= 1, '战吼宝石应已自动施放');
  // Boss power 20: 25% per 5 power reaches the 100% cap for 8 seconds.
  near(s.warcryArmourBuff.pct, 1);
  assert.ok(s.warcryArmourBuff.until > s.elapsed, 'Warning Call 护甲增益生效');
  near(getStats(s).armorPct - stats.armorPct, 1);
  assert.ok(s.onslaughtUntil > s.elapsed, 'Lead By Example 猛攻生效');
  assert.ok(s.enemy.intimidateUntil > s.elapsed, 'Haunting Shout 威吓生效');
  assert.equal(s.enemy.threat?.taunt?.kind, 'player', '战吼嘲讽当前目标');
  const loaded = deserializeGame(serializeGame(s));
  assert.deepEqual(loaded.warcryArmourBuff, s.warcryArmourBuff);
  assert.deepEqual(loaded.activeEffects, s.activeEffects);
});

test('近战击杀威吓与投射物命中嘲讽在战斗中触发', () => {
  // Fearsome Warrior x3 on a Megalomaniac: 75% on melee kill.
  const melee = clusterGame(
    ['Fearsome Warrior', 'Fearsome Warrior', 'Fearsome Warrior'], 'duelist');
  equipGemAttributes(melee);
  const heavy = createGemInstance(melee, 'heavy');
  assert.ok(perform(melee, 'gem-socket', {slot: 'weapon', index: 0, id: heavy.id}).ok);
  melee.running = true;
  let stats = getStats(melee);
  near(stats.intimidateOnMeleeKillChance, .75);
  melee.playerHp = stats.maxHp;
  melee.mana = stats.manaCap;
  let intimidated = false;
  for (let i = 0; i < 800 && !intimidated; i++) {
    advanceGame(melee, .25);
    if (melee.enemy?.intimidateUntil > melee.elapsed) intimidated = true;
    if (melee.playerHp < getStats(melee).maxHp * .5) melee.playerHp = getStats(melee).maxHp;
  }
  assert.ok(intimidated, '近战击杀后下一只敌人应被威吓');
  // Shrieking Bolts x3: 30% taunt on projectile hit.
  const bow = clusterGame(
    ['Shrieking Bolts', 'Shrieking Bolts', 'Shrieking Bolts'], 'ranger');
  equipGemAttributes(bow);
  const split = createGemInstance(bow, 'split');
  assert.ok(perform(bow, 'gem-socket', {slot: 'weapon', index: 0, id: split.id}).ok);
  bow.running = true;
  stats = getStats(bow);
  near(stats.tauntOnProjectileHitChance, .3);
  bow.playerHp = stats.maxHp;
  bow.mana = stats.manaCap;
  let taunted = false;
  for (let i = 0; i < 800 && !taunted; i++) {
    advanceGame(bow, .25);
    if (bow.enemy?.threat?.taunt?.kind === 'player') taunted = true;
    if (bow.playerHp < getStats(bow).maxHp * .5) bow.playerHp = getStats(bow).maxHp;
  }
  assert.ok(taunted, '投射物命中应嘲讽敌人');
});

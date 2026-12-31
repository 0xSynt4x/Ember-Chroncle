import test from 'node:test';
import assert from 'node:assert/strict';
import {createCharges} from '../src/combat/charges.mjs';
import {createGame, perform, passivePoints, getStats, serializeGame, deserializeGame} from '../src/core/engine.mjs';
import {exportBuild, importBuild} from '../src/core/builds.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {
  ACTIVE_EFFECT_DEFINITIONS, liveWarcryEffects, empoweredAttackCount,
  recentWarcryCount, resolveActiveEffect,
} from '../src/skills/active-effects.mjs';
import {
  applyWarcryStats, applyWarcryUseEffects, clearWarcryEffects, exertWarcry,
  warcryDamageTaken,
} from '../src/skills/warcries.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

// Gem warcries only: the self-selected warcry engine (chooseWarcry /
// improveWarcryQuality / tickWarcries / warcryInfo / s.warcries) was
// deleted. Socketed warcry gems auto-cast and pay mana; buffs/exerts
// live on s.activeEffects, Warning Call armour on s.warcryArmourBuff.

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
const skill = id => SKILLS.find(entry => entry.id === id);
const CRY_IDS = ['pob-intimidating-cry', 'pob-enduring-cry', 'pob-ancestral-cry'];

function effect(definitionId, empoweredLeft, {at = 9, until = 13, ...rest} = {}) {
  return {instanceId: 'cry', definitionId, level: 20, quality: 0, at, until,
    ...(empoweredLeft === undefined ? {} : {left: empoweredLeft}), ...rest};
}
function state(effects = [], elapsed = 10) {
  return {
    elapsed, activeEffects: effects,
    // Exerts sit in the separate pool; casts in the recent event log.
    warcryExerts: effects.filter(entry => entry.left > 0)
      .map(entry => ({definitionId: entry.definitionId,
        instanceId: entry.instanceId, left: entry.left})),
    warcryEvents: effects.map(entry => ({at: entry.at,
      definitionId: entry.definitionId,
      ...(entry.autoexerted ? {autoexerted: true} : {})})),
    enemy: {hp: 100, maxHp: 100, startedAt: 0, threat: {taunt: null}},
    charges: createCharges({enabled: true, sources: {warcry: true}}),
    playerHp: 200,
  };
}
function bonuses(s, options = {}) {
  const r = {armorPct: 0, damagePct: 0, meleePct: 0, ...options};
  applyWarcryStats(s, r);
  return r;
}

test('战吼宝石源表：3.19 八吼键名/耗魔/持续/冷却/品质，威力首领20其他10', () => {
  const expected = {
    'pob-enduring-cry': {duration: 2, empower: null, quality: {'skill_effect_duration_+%': 1}},
    'pob-rallying-cry': {duration: 5.9, empower: 5, quality: {'base_skill_area_of_effect_+%': 1}},
    'pob-infernal-cry': {duration: 5.9, empower: 6, quality: {'base_skill_area_of_effect_+%': 1}},
    'pob-intimidating-cry': {duration: 4.9, empower: 2, quality: {'base_cooldown_speed_+%': .5}},
    'pob-seismic-cry': {duration: 4.9, empower: 4, quality: {'base_cooldown_speed_+%': .5}},
    'pob-ancestral-cry': {duration: 4.9, empower: 8, quality: {'base_cooldown_speed_+%': .5}},
    'pob-battlemages-cry': {duration: 5.9, empower: 5, quality: {'base_skill_area_of_effect_+%': 1}},
  };
  for (const [id, want] of Object.entries(expected)) {
    const data = GEM_LEVEL_DATA[id];
    assert.ok(data, id);
    assert.equal(ACTIVE_EFFECT_DEFINITIONS[id].kind, 'warcry', id);
    assert.equal(data.naturalMaxLevel, 20, id);
    assert.deepEqual(data.qualityStats, want.quality, id);
    assert.ok(data.cooldowns.every(cooldown => cooldown === 8), id + ' cooldown 8s');
    assert.equal(data.levelRows[19].levelRequirement, 70, id);
    assert.equal(data.levelRows[19].manaCost, 19, id);
    for (const power of [10, 20]) {
      const resolved = resolveActiveEffect(id, 20, 0, {power});
      assert.ok(resolved, id + ' resolves at power ' + power);
      near(resolved.duration, want.duration);
      assert.equal(resolved.empowerCount, want.empower, id);
    }
  }
  assert.equal(resolveActiveEffect('pob-intimidating-cry', 20, 0).empowerDamageMultiplier, 2);
  // Per-5-power lines at non-boss power 10 (2 tiers) / boss 20 (4).
  near(resolveActiveEffect('pob-intimidating-cry', 20, 0, {power: 10}).stats.enemyPhysicalReductionPct, -.1);
  near(resolveActiveEffect('pob-intimidating-cry', 20, 0, {power: 20}).stats.enemyPhysicalReductionPct, -.2);
  near(resolveActiveEffect('pob-seismic-cry', 20, 0, {power: 20}).stats.stunThresholdReduction, .2);
  near(resolveActiveEffect('pob-ancestral-cry', 20, 0, {power: 10}).stats.armor, 514);
  near(resolveActiveEffect('pob-ancestral-cry', 20, 0, {power: 20}).stats.armor, 1028);
  near(resolveActiveEffect('pob-infernal-cry', 20, 0, {power: 20}).stats.enemyAshFireTakenPct, .12);
  const battlemage = resolveActiveEffect('pob-battlemages-cry', 20, 0, {power: 20}).stats;
  near(battlemage.critChancePct, .3);
  near(battlemage.battlemageSpellApplyPct, 1);
  // General's Cry wired 2026-12-31 (resident corpses): warcry kind,
  // 4.9s duration at level 20, no exerts of its own.
  assert.equal(ACTIVE_EFFECT_DEFINITIONS['pob-generals-cry'].kind, 'warcry');
  near(resolveActiveEffect('pob-generals-cry', 20, 0, {power: 10}).duration, 4.9);
  assert.equal(resolveActiveEffect('pob-generals-cry', 20, 0, {power: 10}).empowerCount, null);
});

test('自选战吼引擎已删：无 s.warcries，perform 旧动作拒绝', () => {
  const s = createGame('duelist', 42);
  assert.equal('warcries' in s, false);
  for (const [type, payload] of [
    ['warcry', {id: 'intimidating'}], ['warcry', {id: 'off'}],
    ['warcry-quality', {id: 'intimidating'}],
  ]) {
    assert.equal(perform(s, type, payload).ok, false, type);
    assert.equal('warcries' in s, false, type);
  }
});

test('威吓鼓舞只消耗合格近战行动，竭尽双倍并带竭尽增伤', () => {
  const s = state([effect('pob-intimidating-cry', 3)]);
  const r = {exertedAttackDamage: .2};
  for (const [id, repeat] of [['cyclone', 1], ['split', 1], ['fireball', 1]]) {
    assert.deepEqual(exertWarcry(s, r, skill(id), {repeat}),
      {doubleDamage: false, increased: 0, moreDamage: 1, warcries: [],
        packExtra: 0, combustLevel: 0, corruptingCry: null}, id);
  }
  assert.equal(empoweredAttackCount(s), 3, 'ineligible actions consume nothing');
  for (const id of ['double', 'heavy', 'cleave']) {
    const exerted = exertWarcry(s, r, skill(id), {});
    assert.equal(exerted.doubleDamage, true, id);
    assert.equal(exerted.increased, .2, id);
    assert.deepEqual(exerted.warcries, ['pob-intimidating-cry'], id);
  }
  assert.equal(empoweredAttackCount(s), 0);
  assert.deepEqual(exertWarcry(s, r, skill('heavy'), {}),
    {doubleDamage: false, increased: 0, moreDamage: 1, warcries: [],
      packExtra: 0, combustLevel: 0, corruptingCry: null});
});

test('先祖鼓舞仅打击可用；位移不可竭尽专精与不计数几率生效', () => {
  const s = state([effect('pob-ancestral-cry', 8)]);
  const r = {exertedAttackDamage: .35};
  assert.equal(exertWarcry(s, r, skill('cleave')).increased, 0);
  assert.equal(empoweredAttackCount(s), 8);
  const smiteExert = exertWarcry(s, r, skill('smite'));
  assert.equal(smiteExert.doubleDamage, false);
  assert.equal(smiteExert.increased, .35);
  assert.equal(empoweredAttackCount(s), 7);
  // Warcry mastery: travel skills cannot be exerted.
  const travel = SKILLS.find(entry => entry.tags.includes('位移')
    && entry.tags.includes('近战') && entry.tags.includes('攻击'));
  if (travel) {
    assert.deepEqual(
      exertWarcry(s, {...r, warcryCannotExertTravel: 1}, travel, {}).warcries, []);
    assert.equal(empoweredAttackCount(s), 7);
  }
  // Deidbell: chance for the exerted attack to not count.
  const deidbell = state([effect('pob-intimidating-cry', 2)]);
  assert.equal(exertWarcry(deidbell, {exertNotCountChance: .5},
    skill('heavy'), {}, () => .1).doubleDamage, true);
  assert.equal(empoweredAttackCount(deidbell), 2, 'not-count roll keeps the exert');
  exertWarcry(deidbell, {exertNotCountChance: .5}, skill('heavy'), {}, () => .9);
  assert.equal(empoweredAttackCount(deidbell), 1);
});

test('近期战吼按施放事件日志 4 秒滑动窗计数，与增益存活分离', () => {
  const s = state([effect('pob-intimidating-cry', 2, {at: 8, until: 11.4})]);
  s.enemy.warcryTauntUntil = 11;
  s.enemy.intimidateUntil = 11;
  const r = {damagePerRecentWarcry: .15, warcryTauntDamageTaken: .08};
  assert.equal(recentWarcryCount(s), 1);
  near(bonuses(s, r).damagePct, .15);
  // Taunted enemy: ascendancy +8%, Intimidating Cry +10% vs attacks.
  near(warcryDamageTaken(s, s.enemy, r, true), .18);
  near(warcryDamageTaken(s, s.enemy, r, false), .08);
  assert.equal(warcryDamageTaken(s, {}, r, true), 0);
  assert.equal(warcryDamageTaken(s,
    {threat: {taunt: {kind: 'totem', id: 1, until: 99}}}, r, true), 0,
    'totem taunt is not a warcry taunt');
  // Taunt window ends on its own clock even while the buff lives.
  s.enemy.warcryTauntUntil = 10;
  assert.equal(warcryDamageTaken(s, s.enemy, r, true), 0);
  s.enemy.warcryTauntUntil = 11;
  // A recast inside the window counts as a second cast even though
  // the buff entry is replaced.
  s.warcryEvents.push({at: 9.5, definitionId: 'pob-intimidating-cry'});
  assert.equal(recentWarcryCount(s), 2);
  near(bonuses(s, r).damagePct, .3);
  // Buff expiry ends neither the recent window nor the exert pool.
  s.elapsed = 11.5;
  assert.equal(liveWarcryEffects(s).length, 0);
  assert.equal(recentWarcryCount(s), 2);
  assert.equal(empoweredAttackCount(s), 2);
  // The 4s window slides by cast time.
  s.elapsed = 12.1;
  assert.equal(recentWarcryCount(s), 1);
  s.elapsed = 13.5;
  assert.equal(recentWarcryCount(s), 0);
  near(bonuses(s, r).damagePct, 0);
  // Autoexerted casts count as recent warcries too.
  const auto = state([effect('pob-intimidating-cry', 2, {at: 8, autoexerted: true})]);
  assert.equal(recentWarcryCount(auto), 1);
  near(bonuses(auto, r).damagePct, .15);
  assert.equal(empoweredAttackCount(auto), 2, 'autoexerted exerts still count');
});

test('Warning Call 护甲增益按威力封顶、按时钟过期', () => {
  const s = state();
  const warning = {warcryArmourPer5PowerPct: .25, warcryArmourDuration: 8,
    warcryArmourCapPct: 1};
  applyWarcryUseEffects(s, warning, 12, 4, () => 0);
  assert.deepEqual(s.warcryArmourBuff, {pct: .5, until: 18});
  near(bonuses(s).armorPct, .5);
  applyWarcryUseEffects(s, warning, 40, 4, () => 0);
  near(s.warcryArmourBuff.pct, 1, 'capped at 100%');
  s.elapsed = 17.75;
  near(bonuses(s).armorPct, 1);
  s.elapsed = 18;
  near(bonuses(s).armorPct, 0, 'expired at until');
});

test('clearWarcryEffects 只清战吼效果与护甲增益，保留其他主动效果', () => {
  const s = state([
    effect('pob-intimidating-cry', 2),
    effect('pob-enduring-cry', undefined),
    {instanceId: 'curse', definitionId: 'pob-enfeeble', level: 20, quality: 0, at: 9, until: 20},
  ]);
  s.warcryArmourBuff = {pct: .5, until: 18};
  clearWarcryEffects(s);
  assert.deepEqual(s.activeEffects.map(entry => entry.definitionId), ['pob-enfeeble']);
  assert.deepEqual(s.warcryExerts, []);
  assert.deepEqual(s.warcryEvents, []);
  assert.equal('warcryArmourBuff' in s, false);
  assert.equal(empoweredAttackCount(s), 0);
});

test('旧存档 warcries 字段读档删除，仅迁移存活的护甲增益；伪造护甲增益丢弃', () => {
  const s = createGame('duelist', 42);
  const baseArmorPct = getStats(s).armorPct;
  const legacy = JSON.parse(serializeGame(s));
  legacy.warcries = {id: 'intimidating',
    quality: {intimidating: 20, enduring: 0, ancestral: 0},
    casts: 99, exerts: 2, armourBuffPct: .5, armourBuffRemaining: 6};
  const loaded = deserializeGame(JSON.stringify(legacy));
  assert.equal('warcries' in loaded, false);
  assert.deepEqual(loaded.warcryArmourBuff, {pct: .5, until: loaded.elapsed + 6});
  near(getStats(loaded).armorPct - baseArmorPct, .5);
  // No live armour buff in the legacy record: nothing migrates.
  const plain = JSON.parse(serializeGame(s));
  plain.warcries = {id: 'off', quality: {}, armourBuffPct: 0, armourBuffRemaining: 0};
  const plainLoaded = deserializeGame(JSON.stringify(plain));
  assert.equal('warcries' in plainLoaded, false);
  assert.equal(plainLoaded.warcryArmourBuff, undefined);
  // A forged out-of-range armour buff is dropped, not honoured.
  const forged = JSON.parse(serializeGame(s));
  forged.warcryArmourBuff = {pct: 99, until: forged.elapsed + 9999};
  assert.equal(deserializeGame(JSON.stringify(forged)).warcryArmourBuff, undefined);
  // A valid current-format armour buff survives the round trip.
  const current = JSON.parse(serializeGame(s));
  current.warcryArmourBuff = {pct: .5, until: current.elapsed + 6};
  const currentLoaded = deserializeGame(JSON.stringify(current));
  assert.deepEqual(currentLoaded.warcryArmourBuff, {pct: .5, until: current.elapsed + 6});
});

test('构筑方案不再导出 warcry 字段，旧方案 warcry/warcryQuality 导入忽略', () => {
  const s = createGame('duelist', 46);
  s.level = 70;
  equipGemAttributes(s);
  const heavy = createGemInstance(s, 'heavy');
  assert.ok(perform(s, 'gem-socket', {slot: 'weapon', index: 0, id: heavy.id}).ok);
  const cry = createGemInstance(s, 'pob-enduring-cry', {level: 20});
  assert.ok(perform(s, 'gem-socket', {slot: 'weapon', index: 1, id: cry.id}).ok);
  const parsed = JSON.parse(exportBuild(s));
  assert.equal('warcry' in parsed.build, false);
  assert.equal('warcryQuality' in parsed.build, false);
  parsed.build.warcry = 'enduring';
  parsed.build.warcryQuality = {enduring: 20};
  const box = importBuild(JSON.stringify(parsed));
  assert.equal('warcries' in box, false);
  // The socketed Enduring Cry gem still drives the charge source.
  assert.equal(box.charges.sources.warcry, true);
});

test('战争召唤基石真消费天赋点', () => {
  const s = createGame('duelist', 42);
  s.level = 100;
  const before = passivePoints(s);
  const result = perform(s, 'allocate-path', {nodeId: 'pob-23090'});
  assert.ok(result.ok, result.message);
  assert.ok(s.allocated.includes('pob-23090'));
  // Every node on the route, keystone included, spends a real point.
  assert.equal(before - passivePoints(s), s.allocated.length - 1);
  assert.equal(getStats(s).callToArms, 1);
});

test('每5威力整档跳：威力12按2档、14同12、15跳3档', () => {
  const at = power => -resolveActiveEffect('pob-intimidating-cry', 20, 0, {power}).stats.enemyPhysicalReductionPct;
  near(at(12), at(10));
  near(at(14), at(12));
  near(at(15), at(10) * 1.5);
  near(at(4), 0);
  near(at(40), .3, 'capped at 6 tiers');
});

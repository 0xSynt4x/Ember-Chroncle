// 2026-12-27 spatial / enemy-source / flask-offering-focus / misc
// unique-line batch. Abstract mappings (user-approved) are documented
// per line in plan/传奇词条未生效清单.md; these tests assert the real
// channels, not just flag presence.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, getStats, advanceGame, perform}
  from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {POB_UNIQUES} from '../src/items/pob-uniques.mjs';
import {packMultiplier} from '../src/core/loot-tuning.mjs';
import {classifyEnemySource, enemySource}
  from '../src/combat/enemy-source.mjs';
import {incoming} from '../src/combat/defense.mjs';
import {uniqueSystemsStats, uniqueSystemsOnHit}
  from '../src/combat/unique-systems.mjs';
import {applyWarcryUseEffects} from '../src/skills/warcries.mjs';
import {uniqueSkillDescriptors} from '../src/combat/unique-skills.mjs';
import {itemSocketedLines} from '../src/skills/unique-socketed.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const find = english => POB_UNIQUES.find(def => def.english === english);
function game(classId = 'witch', seed = 7) {
  const s = createGame(classId, seed);
  s.level = 90;
  s.running = true;
  equipGemAttributes(s);
  return s;
}
function equip(s, english, slot) {
  const def = find(english);
  assert.ok(def, english);
  const item = generateItem(s, 100, 'unique', undefined, undefined, def.id);
  s.equipment[slot || (def.slot === 'ring' ? 'ring1' : def.slot)] = item;
  return item;
}
const fold = (s, skill = {id: 'fireball', tags: ['法术', '投射物']}) => {
  const result = {};
  uniqueSystemsStats(s, skill, result);
  return result;
};
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps,
  `${a} != ${b}`);

test('怪群通道：packExtraMultiplier 按权重进 packMultiplier 且封顶', () => {
  near(packMultiplier({packExtraMultiplier: .2}, {}), 1.2);
  near(packMultiplier({packExtraMultiplier: 5}, {}), 2.5);
});

test('Reach of the Council 四排箭按 1/4 份额结算', () => {
  const s = game('ranger');
  equip(s, 'Reach of the Council', 'weapon');
  const r = fold(s, {id: 'pob-split-arrow', tags: ['攻击', '投射物', '弓']});
  // pierce .05 + fork .05 + chain+2 .10 = .20 pack extra
  near(r.packExtraMultiplier, .2);
  near(r.projectileReturnChance, .25);
});

test('Voidwalker / Replica Voidwalker 相位投射物拓扑与避投射物', () => {
  const s = game();
  equip(s, 'Voidwalker', 'boots');
  let stats = getStats(s);
  assert.equal(stats.packExtraMultiplier || 0, 0);
  s.phasingUntil = s.elapsed + 10;
  stats = getStats(s);
  near(stats.packExtraMultiplier, 1); // pierce 5 x .2
  near(stats.avoidProjectilesWhilePhasingChance, .2);
  const s2 = game();
  equip(s2, 'Replica Voidwalker', 'boots');
  s2.phasingUntil = s2.elapsed + 10;
  near(getStats(s2).packExtraMultiplier, .2); // chain +1
});

test('Balefire 光束 / Astral 新星 / Meginord 与 Warrior 打击溅射门控', () => {
  let s = game();
  equip(s, 'Balefire', 'weapon');
  near(fold(s, {id: 'pob-scorching-ray', tags: ['法术']})
    .packExtraMultiplier, .05);
  assert.equal(fold(s).packExtraMultiplier || 0, 0);
  s = game();
  equip(s, 'Astral Projector', 'ring1');
  near(fold(s, {id: 'pob-ice-nova', tags: ['法术', '新星']})
    .packExtraMultiplier, .25);
  assert.equal(fold(s).packExtraMultiplier || 0, 0);
  s = game();
  equip(s, "Meginord's Vise", 'gloves');
  near(fold(s, {id: 'heavy-strike', tags: ['攻击', '近战', '打击']})
    .packExtraMultiplier, .5);
  assert.equal(fold(s).packExtraMultiplier || 0, 0);
  s = game();
  equip(s, "Warrior's Legacy", 'ring1');
  near(fold(s, {id: 'heavy-strike', tags: ['攻击', '近战', '打击']})
    .packExtraMultiplier, .5);
});

test("Esh's Mirror / The Halcyon 异常扩散到怪群", () => {
  let s = game();
  equip(s, "Esh's Mirror", 'offhand');
  s.enemy = {hp: 100, maxHp: 100, shock: .4, shockTime: 2};
  near(fold(s).packExtraMultiplier, .2);
  s.enemy.shockTime = 0;
  assert.equal(fold(s).packExtraMultiplier || 0, 0);
  s = game();
  equip(s, 'The Halcyon', 'amulet');
  s.enemy = {hp: 100, maxHp: 100, frozen: 1};
  near(fold(s).packExtraMultiplier, .25);
});

test('溅射尾行：愤怒之灵全额 / 活化召唤物 50% less', () => {
  let s = game();
  equip(s, 'Mark of the Red Covenant', 'helmet');
  s.allies.units = [{hp: 10, family: 'summon-raging-spirit'}];
  near(fold(s).packExtraMultiplier, .5);
  s.allies.units = [];
  assert.equal(fold(s).packExtraMultiplier || 0, 0);
  s = game();
  equip(s, 'Chains of Command', 'body');
  s.allies.units = [{hp: 10, family: 'animate-weapon'}];
  near(fold(s).packExtraMultiplier, .25);
});

test('Black Zenith 圆圈投射进怪群通道', () => {
  const s = game();
  const item = equip(s, 'Black Zenith', 'helmet');
  assert.equal(itemSocketedLines(item).projectileSpellCircle, true);
  item.sockets = createSocketLayout(['白'], [[0]]);
  const instance = createGemInstance(s, 'fireball', {level: 20});
  assert.ok(perform(s, 'gem-socket',
    {slot: 'helmet', index: 0, id: instance.id}).ok);
  for (const [slot, worn] of Object.entries(s.equipment)) {
    if (worn?.sockets && slot !== 'helmet')
      worn.sockets.gemIds = worn.sockets.gemIds.map(() => null);
  }
  near(getStats(s).packExtraMultiplier, .4);
});

test('The Fledgling 近身投射物不命中单体', () => {
  const s = game();
  equip(s, 'The Fledgling', 'helmet');
  assert.equal(getStats(s).projectileCloseRangeNoCollide, 1);
  advanceGame(s, .25);
  assert.ok(s.enemy);
  s.enemy.distance = 5;
  s.enemy.isBoss = true;
  s.enemy.packSize = 1;
  if (s.enemy.pack) { s.enemy.pack.alive = 1; s.enemy.pack.size = 1; }
  const hp = s.enemy.hp;
  advanceGame(s, 2);
  assert.equal(s.enemy.hp, hp);
});

test('Ancient Skull 低语 / Maw of Mischief 激进标志与低语掉血', () => {
  const s = game();
  equip(s, 'Ancient Skull', 'helmet');
  assert.equal(getStats(s).minionWhispersOnCrit, 1);
  const s2 = game();
  equip(s2, 'Maw of Mischief', 'helmet');
  assert.equal(getStats(s2).minionsAggressive, 1);
});

test("Lioneye's Vision 敌人投射物穿透打盟友（标志+来源份额）", () => {
  const s = game();
  equip(s, "Lioneye's Vision", 'body');
  assert.equal(getStats(s).enemyProjectilesPierceYou, 1);
  assert.ok(classifyEnemySource('骷髅猎手').projectileShare > 0);
});

test('Incandescent Heart 光照按 ES 比例', () => {
  const s = game();
  equip(s, 'Incandescent Heart', 'body');
  s.barrier = 0;
  const low = getStats(s);
  assert.equal(low.lightRadiusFromEs, 1);
  s.barrier = low.barrierMax;
  s.playerHp = 1;
  const high = getStats(s);
  assert.ok(high.lightRadiusPct > low.lightRadiusPct + .4,
    `${low.lightRadiusPct} -> ${high.lightRadiusPct}`);
});

test("Great Old One's Tentacles 穿刺反射几率折叠", () => {
  const s = game();
  equip(s, "Great Old One's Tentacles", 'gloves');
  near(getStats(s).impaleReflectChance, .5);
});

test('Algor Mortis 冰缓区 sap / Inextricable Fate 藤蔓与全伤害中毒', () => {
  let s = game();
  equip(s, 'Algor Mortis', 'gloves');
  const chance = getStats(s).sapInChillingAreaChance;
  assert.ok(chance >= .2 && chance <= .3, chance);
  s = game();
  equip(s, 'Inextricable Fate', 'boots');
  const stats = getStats(s);
  assert.equal(stats.vineNearbyStationary, 1);
  assert.equal(stats.poisonAllDamageVsVined, 1);
  // 藤蔓生长：敌人近身静止 2 秒后层数增加
  advanceGame(s, .25);
  s.enemy.distance = 5;
  advanceGame(s, 2);
  assert.ok((s.enemy.vineStacks || 0) >= 2,
    `vineStacks=${s.enemy.vineStacks}`);
});

test('Blackheart / Voidheart 逃跑：击中触发、首领免疫', () => {
  const s = game();
  equip(s, 'Blackheart', 'ring1');
  equip(s, 'Voidheart', 'ring2');
  const stats = getStats(s);
  near(stats.fleeOnHitChance, .2);
  s.enemy = {hp: 100, maxHp: 100, isBoss: false};
  uniqueSystemsOnHit(s, stats, {}, {rng: () => 0});
  assert.ok(s.enemy.fleeUntil > s.elapsed);
  s.enemy = {hp: 100, maxHp: 100, isBoss: true};
  uniqueSystemsOnHit(s, stats, {}, {rng: () => 0});
  assert.ok(!(s.enemy.fleeUntil > s.elapsed));
});

test('敌人来源分类：幽灵/动物/投射物份额', () => {
  assert.equal(classifyEnemySource('缚魂怨灵').kind, 'ghost');
  assert.equal(classifyEnemySource('巨钳蟹').kind, 'animal');
  assert.equal(classifyEnemySource('骷髅猎手').projectileShare, 1);
  assert.equal(classifyEnemySource('巨钳蟹').projectileShare, 0);
  assert.equal(enemySource({name: '无名之王'}).kind, 'ghost');
  assert.equal(enemySource({sourceKind: 'animal',
    sourceProjectileShare: 0}).kind, 'animal');
});

test('敌人细分承伤：幽灵增伤 / 投射物 flat / 动物 flat / 投射物护甲', () => {
  const base = {level: 90, zoneId: 0, elapsed: 0};
  const r = {armor: 0, reduction: 0, physicalReduction: 0,
    fireResistance: 0, coldResistance: 0, lightningResistance: 0,
    chaosResistance: 0, block: 0, spellBlock: 0};
  const plain = incoming({...base, enemy: {name: '强盗'}}, r, 1000,
    false, false);
  const ghost = incoming({...base, enemy: {name: '缚魂怨灵'}},
    {...r, ghostDamageTakenPct: .1}, 1000, false, false);
  near(ghost, plain * 1.1, 1e-6);
  const proj = incoming({...base, enemy: {name: '骷髅猎手'}},
    {...r, flatPhysicalTakenFromProjectiles: 150}, 1000, false, false);
  const projPlain = incoming({...base, enemy: {name: '骷髅猎手'}}, r,
    1000, false, false);
  near(projPlain - proj, 150, 1e-6);
  const animal = incoming({...base, enemy: {name: '巨钳蟹'}},
    {...r, flatPhysicalTakenFromAnimals: 45}, 1000, false, false);
  const animalPlain = incoming({...base, enemy: {name: '巨钳蟹'}}, r,
    1000, false, false);
  near(animalPlain - animal, 45, 1e-6);
  const armoured = {armor: 5000, reduction: .3, physicalReduction: 0,
    fireResistance: 0, coldResistance: 0, lightningResistance: 0,
    chaosResistance: 0, block: 0, spellBlock: 0};
  const vsProj = incoming({...base, enemy: {name: '骷髅猎手'}},
    {...armoured, armourVsProjectilesPct: 2}, 1000, false, false);
  const vsProjPlain = incoming({...base, enemy: {name: '骷髅猎手'}},
    armoured, 1000, false, false);
  assert.ok(vsProj < vsProjPlain, `${vsProj} < ${vsProjPlain}`);
  // 装备折叠数值
  let s = game();
  equip(s, "Lioneye's Remorse", 'offhand');
  near(getStats(s).flatPhysicalTakenFromProjectiles, 150);
  s = game();
  equip(s, "Titucius' Span", 'offhand');
  const t = getStats(s);
  assert.ok(t.flatPhysicalTakenFromProjectiles >= 50 &&
    t.flatPhysicalTakenFromProjectiles <= 80);
  near(t.armourVsProjectilesPct, 2);
  s = game('ranger');
  equip(s, 'Queen of the Forest', 'body');
  const q = getStats(s).flatPhysicalTakenFromAnimals;
  assert.ok(q >= 40 && q <= 50, q);
  s = game();
  equip(s, 'The Princess', 'weapon');
  near(getStats(s).ghostDamageTakenPct, .1);
  s = game();
  equip(s, "Mercenary's Lot", 'ring1');
  near(getStats(s).markedTargetDamageSharePct, .08);
});

test('Hyperboreus 聚焦：自动施放、暴击幸运、冰缓、CDR 专用键', () => {
  const s = game();
  equip(s, 'Hyperboreus', 'belt');
  let stats = getStats(s);
  assert.equal(stats.hasFocusSkill, 1);
  assert.equal(stats.focusChillNearby, 1);
  assert.equal(stats.focusCritLucky, 1);
  assert.ok(stats.focusCooldownRecoveryPct >= .35 &&
    stats.focusCooldownRecoveryPct <= .58,
    stats.focusCooldownRecoveryPct);
  advanceGame(s, 3);
  stats = getStats(s);
  assert.equal(stats.focused, 1);
  assert.equal(stats.critLucky, 1);
  assert.ok(s.enemy.chill >= .3 || s.recent.chillEnemy > 0,
    `chill=${s.enemy.chill}`);
});

test('Leash of Oblation 奉献每种一份标志', () => {
  const s = game();
  equip(s, 'Leash of Oblation', 'belt');
  assert.equal(getStats(s).offeringEachType, 1);
});

test("Mother's Embrace 召唤喝药减充能标志", () => {
  const s = game();
  equip(s, "Mother's Embrace", 'belt');
  const stats = getStats(s);
  assert.ok(stats.minionFlaskChargesLessPct >= .25 &&
    stats.minionFlaskChargesLessPct <= .4,
    stats.minionFlaskChargesLessPct);
  assert.ok(stats.minionFlaskDurationPct >= .5);
  assert.equal(stats.flasksApplyToMinions, 1);
});

test('The Iron Mass 三倍伤害需近期主手击中', () => {
  const s = game();
  equip(s, 'The Iron Mass', 'weapon');
  let stats = getStats(s);
  assert.ok(!(stats.minionFamilyMore?.skeleton > 0),
    JSON.stringify(stats.minionFamilyMore));
  s.recent.mainHandHit = s.elapsed;
  stats = getStats(s);
  near(stats.minionFamilyMore?.skeleton, 2);
});

test('Brinerot Flag 战吼奥术涌动按 power 增幅', () => {
  const s = game();
  equip(s, 'Brinerot Flag', 'offhand');
  const stats = getStats(s);
  assert.equal(stats.warcryArcaneSurge, 1);
  s.allies.units = [{hp: 10}];
  applyWarcryUseEffects(s, stats, 20, 4, () => .99);
  assert.ok(s.arcaneSurgeUntil > s.elapsed);
  near(s.arcaneSurgeEffectBonus, .4);
  assert.ok(s.allies.units[0].arcaneSurgeUntil > s.elapsed);
  near(s.allies.units[0].arcaneSurgeEffect, 1.4);
});

test("Maligaro's Lens 死亡回血折叠", () => {
  const s = game();
  equip(s, "Maligaro's Lens", 'offhand');
  near(getStats(s).allyRecoverOnDeathPct, .01);
});

test("Replica Maloney's Mechanism 触发冷却与持弓条件进描述符", () => {
  const s = game('ranger');
  equip(s, "Replica Maloney's Mechanism", 'offhand');
  const descriptor = uniqueSkillDescriptors(s)
    .find(d => d.socketKind === 'bow skill');
  assert.ok(descriptor, 'descriptor');
  assert.equal(descriptor.cooldown, 1);
  assert.equal(descriptor.requiresBow, true);
});

test('Fury Valve 投射物数转分裂目标', () => {
  const s = game();
  equip(s, 'Fury Valve', 'amulet');
  const stats = getStats(s);
  assert.equal(stats.furyValveSplit, 1);
  assert.equal(stats.additionalProjectiles, 0);
  assert.ok(stats.splitTargets >= 2, stats.splitTargets);
  near(stats.packExtraMultiplier, stats.splitTargets * .2);
});

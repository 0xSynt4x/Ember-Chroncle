// 2026-12-27 特殊规则批：异常/地面/光环/其他特殊规则 48 条中 38 条真实现，
// 钓鱼 2 条按拍板不做，另 8 条缺系统保持标注（见 plan 清单）。
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, getStats, advanceGame, perform}
  from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {POB_UNIQUES, pobUniqueStats, pobUniqueLines}
  from '../src/items/pob-uniques.mjs';
import {allyActionSpeed, inflictAllyAilment, minionDuration}
  from '../src/combat/allies.mjs';
import {exertWarcry} from '../src/skills/warcries.mjs';
import {flaskRecovery} from '../src/items/flasks.mjs';
import {tickFlaskRecovery} from '../src/combat/survival.mjs';
import {applyHostileGround, tickHostileGround}
  from '../src/game/ground-buffs.mjs';
import {inflictPlayerAilment} from '../src/combat/player-ailments.mjs';
import {uniqueSystemsTick} from '../src/combat/unique-systems.mjs';
import {skillWeaponReason, skillForId} from '../src/skills/skill-data.mjs';
import {passiveStats} from '../src/data/pob-passive-effects.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const find = english => POB_UNIQUES.find(def => def.english === english);
function game(classId = 'witch', seed = 7) {
  const s = createGame(classId, seed);
  s.level = 100;
  s.running = true;
  equipGemAttributes(s);
  // Astramentis so high-requirement uniques (Lioneye's Glare needs
  // 212 Dexterity) actually activate.
  const astramentis = find('Astramentis');
  s.equipment.amulet = generateItem(s, 100, 'unique', undefined,
    undefined, astramentis.id);
  return s;
}
function equip(s, english, slot) {
  const def = find(english);
  assert.ok(def, english);
  const item = generateItem(s, 100, 'unique', undefined, undefined, def.id);
  s.equipment[slot || (def.slot === 'ring' ? 'ring1' : def.slot)] = item;
  return item;
}
function lineCode(s, english, text) {
  const item = equip(s, english);
  const line = pobUniqueLines(item).find(l => l.original === text);
  assert.ok(line, `${english}: ${text}`);
  return line.code;
}

test('注册表：38 条生效，钓鱼与缺系统 8 条保持 x 标注', () => {
  const s = game();
  const implemented = [
    ['Sign of the Sin Eater',
      'Enemies inflict Elemental Ailments on you instead of nearby Allies'],
    ["Jorrhast's Blacksteel", '30% less Animate Weapon Duration'],
    ['Ichimonji', '10% increased Effect of Buffs on you'],
    ['Ichimonji', "Allies' Aura Buffs do not affect you"],
    ['Varunastra', 'Counts as all One Handed Melee Weapon Types'],
    ["Lioneye's Glare", 'Attacks you use yourself Repeat an additional time'],
    ["Xoph's Inception",
      "Arrows deal 30 to 50 Added Fire Damage for each time they've Pierced"],
    ['Cane of Kulemak', '(60-90)% increased Unveiled Modifier magnitudes'],
    ['Dawnbreaker',
      '-1% Chance to Block Attack Damage for every 200 Fire Damage taken from Hits Recently'],
    ["Mahuxotl's Machination", 'Everlasting Sacrifice'],
    ["Leper's Alms", 'Shared Suffering'],
    ['Plume of Pursuit',
      'Spell Skills always deal Critical Strikes on final Repeat'],
    ['Plume of Pursuit',
      'Spell Skills cannot deal Critical Strikes except on final Repeat'],
    ['Deidbell',
      'Skills which Exert an Attack have (20-40)% chance to not count that Attack'],
    ['Solaris Lorica', '25% reduced Chaos Damage taken over time'],
    ['The Snowblind Grace', '50% increased Arctic Armour Buff Effect'],
    ['Garb of the Ephemeral',
      "Nearby Allies' Action Speed cannot be modified to below Base Value"],
    ['Sin Trek', 'Enemies Cannot Leech Life From you'],
    ['Steppan Eard', '20% increased Movement Speed on Shocked Ground'],
    ['Steppan Eard', '50% increased Damage on Burning Ground'],
    ['Beacon of Madness',
      'Enemies you Kill while affected by Glorious Madness have a 40% chance to Explode, dealing a quarter of their Life as Chaos Damage'],
    ['Auxium',
      'Chill Effect and Freeze Duration on you are based on 100% of Energy Shield'],
    ['The Burden of Truth', 'Supreme Decadence'],
    ["Ryslatha's Coil", '(30-40)% more Maximum Physical Attack Damage'],
    ["Ryslatha's Coil", '(30-40)% less Minimum Physical Attack Damage'],
    ['Extractor Mentis',
      '5% chance to grant Onslaught to nearby Enemies on Kill'],
    ['Extractor Mentis',
      '5% chance to grant Chaotic Might to nearby Enemies on Kill'],
    ['Eyes of the Greatwolf',
      '(50-100)% increased Enchantment Modifier magnitudes'],
    ['The Felbog Fang',
      'Your Curses have 25% increased Effect if 50% of Curse Duration expired'],
    ["Perquil's Toe", 'Lightning Damage of Enemies Hitting you is Lucky'],
    ["Perquil's Toe", "Nearby Allies' Damage with Hits is Lucky"],
    ["Rigwald's Curse",
      'Modifiers to Claw Damage also apply to Unarmed Attack Damage with Melee Skills'],
    ["Rigwald's Curse",
      'Modifiers to Claw Attack Speed also apply to Unarmed Attack Speed with Melee Skills'],
    ["Rigwald's Curse",
      'Modifiers to Claw Critical Strike Chance also apply to Unarmed Critical Strike Chance with Melee Skills'],
    ['The Eternal Struggle', 'Searing Exarch Item'],
    ['The Eternal Struggle', 'Eater of Worlds Item'],
    ['The Eternal Struggle',
      'Kill Enemies that have 15% or lower Life on Hit if The Searing Exarch is dominant'],
    ['Call of the Void',
      'Enemies Chilled by your Hits can be Shattered as though Frozen'],
  ];
  assert.equal(implemented.length, 38);
  for (const [english, text] of implemented)
    assert.equal(lineCode(s, english, text), '.', `${english}: ${text}`);
  const inactive = [
    ['Replica Bated Breath', '50% increased Fishing Pool Consumption'],
    ['Replica Bated Breath', '20% increased Fishing Range'],
    ["Replica Alpha's Howl", 'You cannot be Hindered'],
    ['Allelopathy', 'You cannot be Hindered'],
    ['Mindspiral', 'Enemies Cannot Leech Mana From you'],
    ['The Vertex', 'Enemies Cannot Leech Mana From you'],
    ['The Infinite Pursuit',
      "Moving while Bleeding doesn't cause you to take extra Damage"],
    ['Bloodgrip',
      "Moving while Bleeding doesn't cause you to take extra Damage"],
    ["Shaper's Seed",
      'Nearby Allies gain 80% increased Mana Regeneration Rate'],
    ['Perandus Signet',
      '3% chance for Slain monsters to drop an additional Scroll of Wisdom'],
  ];
  for (const [english, text] of inactive)
    assert.equal(lineCode(s, english, text), 'x', `${english}: ${text}`);
});

test('Sign of the Sin Eater / Garb：盟友异常与行动速度下限', () => {
  const s = game();
  equip(s, 'Sign of the Sin Eater', 'weapon');
  assert.equal(getStats(s).signSinEaterRedirect, 1);
  const unit = {hp: 100, maxHp: 100};
  const stats = {enemyAilmentChance: 1};
  // dryRun 只判定不施加（重定向到玩家时盟友不受异常）
  assert.ok(inflictAllyAilment(s, stats, unit, 100, () => 0, {dryRun: true}));
  assert.equal(unit.igniteUntil, undefined);
  assert.ok(inflictAllyAilment(s, stats, unit, 100, () => 0));
  // Garb：冰缓/冰冻也不能把盟友行动速度压到基础值以下
  const chilled = {chillUntil: s.elapsed + 2, chillEffect: .3};
  assert.equal(allyActionSpeed(s, {}, chilled, 1), .7);
  assert.equal(allyActionSpeed(s, {allyActionSpeedFloor: 1}, chilled, 1), 1);
  const frozen = {freezeUntil: s.elapsed + 1};
  assert.equal(allyActionSpeed(s, {}, frozen, 1.2), 0);
  assert.equal(allyActionSpeed(s, {allyActionSpeedFloor: 1}, frozen, 1.2), 1);
  // Garb carries +600 Strength/Intelligence requirements, so assert the
  // produced key at the item channel; settlement is the helper above.
  const garb = equip(s, 'Garb of the Ephemeral', 'body');
  assert.equal(pobUniqueStats(garb, s, true).global.allyActionSpeedFloor, 1);
});

test("Jorrhast's Blacksteel：Animate Weapon 持续时间 30% less", () => {
  const spec = {family: 'animate-weapon', duration: 10};
  assert.equal(minionDuration(spec, {}), 10);
  assert.equal(minionDuration(spec, {animateWeaponDurationLessPct: .3}), 7);
  assert.equal(minionDuration({family: 'zombie', duration: 10},
    {animateWeaponDurationLessPct: .3}), 10);
  const s = game();
  equip(s, "Jorrhast's Blacksteel", 'weapon');
  assert.equal(getStats(s).animateWeaponDurationLessPct, .3);
});

test('Ichimonji：增益效果 +10%，盟友光环增益不影响你', () => {
  const s = game();
  const item = equip(s, 'Ichimonji', 'weapon');
  item.sockets = createSocketLayout(['白', '白'], [[0], [1]]);
  const stats = getStats(s);
  assert.equal(stats.buffEffectOnYouPct, .1);
  assert.equal(stats.alliesAuraBuffsDoNotAffectYou, 1);
  const haste = createGemInstance(s, 'pob-haste', {level: 20});
  assert.ok(perform(s, 'gem-socket',
    {slot: 'weapon', index: 0, id: haste.id}).ok);
  const withHaste = getStats(s);
  // Haste 攻速增益被增益效果放大（与无 Ichimonji 的同宝石对照见 auras 逻辑）
  assert.ok(withHaste.attackSpeed > stats.attackSpeed);
});

test('Varunastra：算全部单手近战武器类型（技能与天赋）', () => {
  const s = game('warrior');
  const item = equip(s, 'Varunastra', 'weapon');
  assert.equal(getStats(s).countsAsAllOneHandedMelee, 1);
  // 爪技能可用（Varunastra 本体是剑）
  const clawSkill = {weapons: ['claw']};
  assert.equal(skillWeaponReason(clawSkill, {weapon: item}), '');
  const bowSkill = {weapons: ['bow']};
  assert.notEqual(skillWeaponReason(bowSkill, {weapon: item}), '');
  // 爪天赋条件词缀命中
  const node = {stats: {}, conditions: [
    {weapons: ['claw'], stats: {physicalAttackPct: .12}}]};
  const skill = skillForId(s.skillId);
  assert.equal(passiveStats(node, s, skill, {}).physicalAttackPct, .12);
});

test("Lioneye's Glare：本人攻击额外重复一次", () => {
  const s = game('ranger');
  const item = equip(s, "Lioneye's Glare", 'weapon');
  item.sockets = createSocketLayout(['绿', '绿'], [[0, 1]]);
  const gem = createGemInstance(s, 'split', {level: 20});
  assert.ok(perform(s, 'gem-socket',
    {slot: 'weapon', index: 0, id: gem.id}).ok);
  const stats = getStats(s);
  assert.equal(stats.attackRepeatBonus, 1);
  s.mana = stats.manaCap;
  advanceGame(s, 5);
  assert.ok(s.actionCount > 0);
  assert.ok((s.enemy?.directDamage || 0) > 0 || s.kills > 0);
});

test("Xoph's Inception：穿透次数加火焰附加伤害", () => {
  const s = game('ranger');
  equip(s, "Xoph's Inception", 'weapon');
  advanceGame(s, .25);
  assert.ok(s.enemy);
  s.enemy.packSize = 4;
  s.enemy.ailments = [{kind: 'ignite', rate: 10, remaining: 4}];
  const burning = getStats(s);
  assert.equal(burning.xophPierces, 3);
  assert.ok(burning.attackFireMin >= 90, `fireMin=${burning.attackFireMin}`);
  s.enemy.ailments = [];
  const plain = getStats(s);
  assert.equal(plain.xophPierces || 0, 0);
});

test('Cane of Kulemak：三条揭露词缀生成并按倍率放大', () => {
  const s = game();
  const item = equip(s, 'Cane of Kulemak', 'weapon');
  assert.equal(item.unveiledMods.length, 3);
  const stats = pobUniqueStats(item, s, true);
  assert.ok(stats.global.unveiledMagnitudePct >= .6);
  assert.ok(stats.global.unveiledMagnitudePct <= .9);
  const lines = pobUniqueLines(item);
  assert.ok(lines.some(l => l.text.includes('揭露：')));
  assert.ok(getStats(s).damage >= 0);
});

test('Dawnbreaker：近期火焰击中承伤扣攻击格挡', () => {
  const s = game();
  equip(s, 'Dawnbreaker', 'offhand');
  const before = getStats(s).block;
  s.recentFireHitDamage = [{at: s.elapsed, amount: 1000}];
  const after = getStats(s).block;
  assert.ok(Math.abs((before - after) - .05) < 1e-9,
    `before=${before} after=${after}`);
  s.recentFireHitDamage = [{at: s.elapsed - 10, amount: 1000}];
  assert.equal(getStats(s).block, before);
});

test("Mahuxotl Everlasting Sacrifice：满盾牺牲换 +5 最大抗性", () => {
  const s = game();
  equip(s, "Mahuxotl's Machination", 'offhand');
  const stats = getStats(s);
  assert.ok(stats.everlastingSacrifice);
  assert.ok(stats.barrierMax > 0);
  s.barrier = stats.barrierMax;
  uniqueSystemsTick(s, stats, .25, {});
  // 首次观测到满盾即触发（wasFull 初始 false 的跃变）
  assert.equal(s.barrier, 0);
  assert.ok(s.everlastingSacrificeUntil > s.elapsed);
  const buffed = getStats(s);
  assert.ok(buffed.maxFireResistance >= stats.maxFireResistance + .04);
});

test("Leper's Alms Shared Suffering：命中施加自身异常并移除", () => {
  const s = game();
  equip(s, "Leper's Alms", 'offhand');
  assert.ok(getStats(s).ailmentSpread);
  advanceGame(s, .25);
  assert.ok(s.enemy);
  s.enemy.hp = s.enemy.maxHp = 1e9;
  s.playerAilments.ignite = 4;
  s.playerAilments.rate = 10;
  advanceGame(s, 2);
  assert.equal(s.playerAilments.ignite, 0);
  assert.ok(s.enemy.ailments.some(a => a.kind === 'ignite' && a.rate > 0));
});

test('Plume of Pursuit：法术只在最后一次重复暴击且必暴', () => {
  const s = game();
  equip(s, 'Plume of Pursuit', 'helmet');
  const stats = getStats(s);
  assert.equal(stats.plumeFinalRepeatCrit, 1);
  assert.equal(stats.plumeNonFinalNoCrit, 1);
  advanceGame(s, .25);
  s.enemy.hp = s.enemy.maxHp = 1e9;
  advanceGame(s, 3);
  // 单次重复即最后一次：命中必暴
  assert.equal(s.lastHit.crit, true);
});

test('Deidbell：鼓舞攻击几率不计数', () => {
  const s = game('warrior');
  equip(s, 'Deidbell', 'helmet');
  const chance = getStats(s).exertNotCountChance;
  assert.ok(chance >= .2 && chance <= .4);
  s.elapsed = 10;
  s.warcryExerts = [{instanceId:'deidbell-cry', definitionId:'pob-intimidating-cry', left:2}];
  const skill = {tags: ['攻击', '近战']};
  const support = {};
  exertWarcry(s, {exertNotCountChance: 1}, skill, support, () => 0);
  assert.equal(s.warcryExerts[0].left, 2);
  exertWarcry(s, {exertNotCountChance: 0}, skill, support, () => 0);
  assert.equal(s.warcryExerts[0].left, 1);
});

test('Solaris Lorica：混沌持续伤害少受 25%', () => {
  const s = game();
  equip(s, 'Solaris Lorica', 'body');
  const stats = getStats(s);
  assert.equal(stats.chaosDotTakenReducedPct, .25);
  applyHostileGround(s, 'desecrated', 4, 1000);
  s.playerHp = stats.maxHp;
  s.barrier = 0;
  const dealt = tickHostileGround(s, stats, 1);
  const plain = tickHostileGround(s,
    {...stats, chaosDotTakenReducedPct: 0}, 1);
  assert.ok(Math.abs(dealt / plain - .75) < 1e-9, `${dealt}/${plain}`);
});

test('Snowblind Grace：极地装甲增益效果 +50%', () => {
  const s = game();
  equip(s, 'The Snowblind Grace', 'body');
  assert.equal(getStats(s).arcticArmourBuffEffectPct, .5);
});

test('Sin Trek / Perquil：敌人吸血保护与闪电幸运键进面板', () => {
  const s = game();
  equip(s, 'Sin Trek', 'boots');
  assert.equal(getStats(s).lifeLeechProtect, 1);
  equip(s, "Perquil's Toe", 'amulet');
  const stats = getStats(s);
  assert.equal(stats.enemyLightningLucky, 1);
  assert.equal(stats.allyHitLucky, 1);
});

test('Steppan Eard：感电地面移速 / 燃烧地面伤害（地面常驻）', () => {
  const bare = game();
  const bareStats = getStats(bare);
  const s = game();
  equip(s, 'Steppan Eard', 'boots');
  const base = getStats(s);
  // 条件恒成立：无敌对地面已吃满，真实敌对地面不双计。
  assert.ok(Math.abs(base.movementSpeed - bareStats.movementSpeed - .5) < 1e-9);
  assert.ok(Math.abs(base.damagePct - bareStats.damagePct - .5) < 1e-9);
  applyHostileGround(s, 'shocked', 4);
  applyHostileGround(s, 'burning', 4, 100);
  const onGround = getStats(s);
  assert.ok(Math.abs(onGround.movementSpeed - base.movementSpeed) < 1e-9);
  assert.ok(Math.abs(onGround.damagePct - base.damagePct) < 1e-9);
});

test('Beacon / Extractor：击杀爆炸与给敌人增益键进面板', () => {
  const s = game();
  equip(s, 'Beacon of Madness', 'boots');
  equip(s, 'Extractor Mentis', 'amulet');
  const stats = getStats(s);
  assert.equal(stats.beaconMadnessExplodeChance, .4);
  assert.equal(stats.beaconMadnessExplodeLifePct, .25);
  assert.equal(stats.grantEnemyOnslaughtOnKillChance, .05);
  assert.equal(stats.grantEnemyChaoticMightOnKillChance, .05);
});

test('Auxium：冰缓/冰冻按 100% 能量护盾阈值', () => {
  const s = game();
  equip(s, 'Auxium', 'belt');
  const stats = getStats(s);
  assert.equal(stats.auxiumEsThresholdPct, 1);
  assert.ok(stats.barrierMax > 0);
  s.zoneId = 1; // cold region in the ailment model
  const raw = stats.barrierMax * 4;
  inflictPlayerAilment(s, {...stats, enemyAilmentChance: 1},
    raw, false, () => 0, {forceChance: true});
  assert.ok(s.playerAilments.chill > 0 || s.playerAilments.freeze > 0);
  if (s.playerAilments.chill > 0)
    assert.ok(s.playerAilments.chillEffect > 0);
});

test('Burden of Truth Supreme Decadence：药剂生命回复 -30% 且同量回盾', () => {
  const s = game();
  equip(s, 'The Burden of Truth', 'offhand');
  const stats = getStats(s);
  assert.ok(stats.supremeDecadence);
  const flask = {baseId: 'life-divine', quality: 0, prefixes: [], suffixes: []};
  const plain = flaskRecovery(flask, {});
  const decadent = flaskRecovery(flask, {supremeDecadence: 1});
  assert.ok(Math.abs(decadent.lifeTotal / plain.lifeTotal - .7) < 1e-9);
  // 持续回复 tick：生命与护盾同量恢复
  s.flasks = [{flask: {...flask, kind: 'life'}, lifeRate: 100,
    lifeRateUntil: s.elapsed + 4, manaRate: 0, manaRateUntil: 0}];
  s.playerHp = 1;
  s.barrier = 0;
  tickFlaskRecovery(s, {...stats, barrierMax: 10000, maxHp: 10000,
    lifeRecoveryMod: 1, vaalPact: 0}, 1, {flaskHealing: 0});
  assert.ok(s.barrier > 0);
  assert.ok(Math.abs((s.playerHp - 1) - s.barrier) < 1e-6);
});

test("Ryslatha's Coil：物理攻击 min/max 分别乘算", () => {
  const s = game('warrior');
  equip(s, "Ryslatha's Coil", 'belt');
  const stats = getStats(s);
  assert.ok(stats.physicalAttackMaxMorePct >= .3);
  assert.ok(stats.physicalAttackMinLessPct >= .3);
  assert.ok(stats.physicalAttackMax > stats.physicalAttackMin);
  assert.ok(stats.physicalRollMaxFactor > 1.1);
  assert.ok(stats.physicalRollMinFactor < .9);
});

test('Greatwolf：两条随机魔符附魔生成并按倍率放大', () => {
  const s = game();
  const item = equip(s, 'Eyes of the Greatwolf', 'amulet');
  assert.equal(item.talismanEnchants.length, 2);
  assert.notEqual(item.talismanEnchants[0], item.talismanEnchants[1]);
  const stats = pobUniqueStats(item, s, true);
  assert.ok(stats.global.enchantmentMagnitudePct >= .5);
  assert.ok(stats.global.enchantmentMagnitudePct <= 1);
  assert.ok(pobUniqueLines(item).some(l => l.text.includes('附魔：')));
});

test('Felbog Fang：诅咒过半后效果 +25%（只加一次）', () => {
  const s = game();
  equip(s, 'The Felbog Fang', 'weapon');
  const stats = getStats(s);
  assert.equal(stats.felbogCurseEffectPct, .25);
  advanceGame(s, .25);
  s.enemy.curseGems = {test: {appliedAt: s.elapsed - 3, duration: 4,
    scale: 1, until: s.elapsed + 1}};
  uniqueSystemsTick(s, stats, .25, {});
  assert.equal(s.enemy.curseGems.test.scale, 1.25);
  uniqueSystemsTick(s, stats, .25, {});
  assert.equal(s.enemy.curseGems.test.scale, 1.25);
});

test("Rigwald's Curse：爪天赋词缀徒手近战生效（分三线）", () => {
  const s = game('warrior');
  equip(s, "Rigwald's Curse", 'amulet');
  const stats = getStats(s);
  assert.equal(stats.rigwaldClawDamageToUnarmed, 1);
  s.equipment.weapon = null;
  const skill = {tags: ['攻击', '近战']};
  const node = {stats: {}, conditions: [{weapons: ['claw'],
    stats: {physicalAttackPct: .12, attackSpeed: .05,
      critChancePct: .2, accuracyPct: .1}}]};
  const result = passiveStats(node, s, skill, stats);
  assert.equal(result.physicalAttackPct, .12);
  assert.equal(result.attackSpeed, .05);
  assert.equal(result.critChancePct, .2);
  assert.equal(result.accuracyPct, undefined);
  // 无 Rigwald 时徒手不吃爪词缀
  assert.deepEqual(passiveStats(node, s, skill, {}), {});
});

test('Eternal Struggle：双异能隐式阶位、支配与斩杀', () => {
  const s = game();
  const item = equip(s, 'The Eternal Struggle', 'amulet');
  const {emberRank, ichorRank} = item.eternalStruggle;
  assert.ok(Math.max(emberRank, ichorRank) >= 3);
  assert.ok(Math.min(emberRank, ichorRank) <= 2);
  const stats = pobUniqueStats(item, s, true).global;
  assert.equal(Boolean(stats.dominantSearingExarch), emberRank > ichorRank);
  assert.equal(Boolean(stats.dominantEaterOfWorlds), ichorRank > emberRank);
  assert.equal(stats.eternalExarchCullPct, .15);
  const lines = pobUniqueLines(item);
  assert.equal(lines.filter(l => l.text.includes('异能隐式')).length, 2);
  assert.equal(lines.filter(l => l.text.includes('支配')).length, 1);
});

test('Call of the Void：冰缓击杀按冰冻粉碎结算', () => {
  const s = game();
  equip(s, 'Call of the Void', 'ring1');
  assert.equal(getStats(s).callOfVoidShatterChilled, 1);
  advanceGame(s, .25);
  assert.ok(s.enemy);
  s.enemy.chillTime = 4;
  s.enemy.chill = .2;
  s.enemy.hp = 1;
  const kills = s.kills;
  s.mana = getStats(s).manaCap;
  advanceGame(s, 10);
  assert.ok(s.kills > kills);
});

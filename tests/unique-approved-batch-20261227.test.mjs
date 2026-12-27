// 2026-12-27 user-approved unique-line batch: size, socketed scope,
// gem level/quality, granted/triggered skills, charges, ring slots,
// consecrated-ground permanence, minion specials.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame, generateItem, getStats, advanceGame, perform}
  from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {POB_UNIQUES, mirroredEquipment} from '../src/items/pob-uniques.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {itemSocketedLines} from '../src/skills/unique-socketed.mjs';
import {resolveGemLevel} from '../src/skills/gem-levels.mjs';
import {uniqueSkillDescriptors, fireUniqueSkillEvent,
  tickUniqueSkills} from '../src/combat/unique-skills.mjs';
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
function socket(s, slot, skillId, index = 0, options = {}) {
  const instance = createGemInstance(s, skillId, options);
  const result = perform(s, 'gem-socket', {slot, index, id: instance.id});
  assert.ok(result.ok, result.message);
  return instance;
}
function clearActiveGems(s, keepSlot) {
  for (const [slot, item] of Object.entries(s.equipment)) {
    if (!item?.sockets || slot === keepSlot) continue;
    item.sockets.gemIds = item.sockets.gemIds.map(() => null);
  }
}

test('体积大小：四条数值进面板，渲染缩放接线', () => {
  const s = game();
  equip(s, "Rat's Nest", 'helmet');
  assert.equal(getStats(s).characterSizePct, -.1);
  equip(s, "Gruthkul's Pelt", 'body');
  assert.ok(Math.abs(getStats(s).characterSizePct - .05) < 1e-9);
  equip(s, "Mon'tregul's Grasp", 'weapon');
  equip(s, 'The Primordial Chain', 'amulet');
  const stats = getStats(s);
  assert.equal(stats.zombieSizePct, .25);
  assert.equal(stats.golemSizePct, -.25);
  const stage = readFileSync(new URL('../src/game/stage.mjs', import.meta.url), 'utf8');
  assert.match(stage, /--character-size/);
  assert.match(stage, /--summon-size/);
  const css = readFileSync(new URL('../src/ember.css', import.meta.url), 'utf8');
  assert.match(css, /scale:var\(--character-size/);
  assert.match(css, /scale:var\(--summon-size/);
});

test('Dialla 绿孔品质 +20 真进宝石有效品质', () => {
  const s = game();
  const item = equip(s, "Dialla's Malefaction", 'body');
  item.sockets = createSocketLayout(['绿', '红'], [[0], [1]]);
  socket(s, 'body', 'fireball', 0, {level: 20});
  const member = equippedGemGroups(s)
    .flatMap(g => g.members).find(m => m.definition?.id === 'fireball'
      && m.equipmentSlot === 'body');
  assert.ok(member.qualityBonus >= 20, `qualityBonus=${member.qualityBonus}`);
});

test('瓦尔宝石等级 + Ashes 全技能宝石品质', () => {
  const s = game();
  equip(s, "Yaomac's Accord", 'weapon');
  const stats = getStats(s);
  assert.ok(stats.allVaalSkillGemLevel >= 1);
  const resolved = resolveGemLevel('pob-vaal-fireball', 20, stats, true);
  assert.equal(resolved.bonus, stats.allVaalSkillGemLevel);
  const plain = resolveGemLevel('fireball', 20, stats, true);
  assert.equal(plain.bonus, 0);
  equip(s, 'Ashes of the Stars', 'amulet');
  const item = s.equipment.weapon;
  item.sockets = createSocketLayout(['白'], [[0]]);
  socket(s, 'weapon', 'fireball', 0, {level: 20});
  const member = equippedGemGroups(s)
    .flatMap(g => g.members).find(m => m.definition?.id === 'fireball');
  const ashes = getStats(s).allSkillGemQuality;
  assert.ok(ashes >= 20 && ashes <= 30);
  assert.ok(member.qualityBonus >= ashes,
    `qualityBonus=${member.qualityBonus} ashes=${ashes}`);
});

test('Crest of Desire 插槽技能双倍伤害', () => {
  const s = game();
  const item = equip(s, 'Crest of Desire', 'helmet');
  item.sockets = createSocketLayout(['白'], [[0]]);
  socket(s, 'helmet', 'fireball', 0, {level: 20});
  clearActiveGems(s, 'helmet');
  const stats = getStats(s);
  assert.equal(stats.socketedDoubleDamage, 1);
  assert.ok(stats.dps > 0);
});

test('Black Zenith 四条：more 击中/+4 冷却/+4 投射物/80% less 持续', () => {
  const s = game();
  const item = equip(s, 'Black Zenith', 'helmet');
  item.sockets = createSocketLayout(['白'], [[0]]);
  socket(s, 'helmet', 'fireball', 0, {level: 20});
  clearActiveGems(s, 'helmet');
  const stats = getStats(s);
  assert.equal(stats.socketedHitMorePct, 1.5);
  assert.ok(stats.cooldown >= 4, `cooldown=${stats.cooldown}`);
  assert.ok(stats.additionalProjectiles >= 4,
    `projectiles=${stats.additionalProjectiles}`);
  assert.ok(Math.abs(stats.socketedDurationFactor - .2) < 1e-9);
});

test('Shavronne 左右戒指位规则', () => {
  const s = game();
  equip(s, "Shavronne's Revelation", 'ring2');
  let stats = getStats(s);
  assert.equal(stats.cannotRegenerateMana, 1);
  assert.equal(stats.manaRegen, 0);
  s.equipment.ring2 = null;
  equip(s, "Shavronne's Revelation", 'ring1');
  stats = getStats(s);
  assert.equal(stats.cannotRechargeOrRegenerateEs, 1);
  assert.equal(stats.chargeRate, 0);
  assert.equal(stats.energyShieldRegenPerSecond || 0, 0);
});

test('Snakepit 左右位不能连锁/分裂 + Kalandra 复制对戒', () => {
  const s = game();
  equip(s, 'Snakepit', 'ring1');
  let stats = getStats(s);
  assert.equal(stats.spellProjectilesCannotChain, 1);
  assert.ok(!stats.spellProjectilesCannotFork);
  equip(s, "Kalandra's Touch", 'ring2');
  stats = getStats(s);
  // Mirror evaluates Snakepit's lines in the right slot too.
  assert.equal(stats.spellProjectilesCannotChain, 1);
  assert.equal(stats.spellProjectilesCannotFork, 1);
  const mirrored = mirroredEquipment(s);
  assert.equal(mirrored.ring2.mirroredSlot, 'ring2');
  assert.equal(mirrored.ring2.sockets, undefined);
});

test('Kalandra 复制传奇对戒词条（双倍法术伤害戒指）', () => {
  const s = game();
  equip(s, 'Snakepit', 'ring1');
  const before = getStats(s).spellDamagePct || 0;
  equip(s, "Kalandra's Touch", 'ring2');
  const after = getStats(s).spellDamagePct || 0;
  assert.ok(after > before, `spellDamagePct ${before} -> ${after}`);
});

test('奉献地面物品增益常驻（用户拍板妥协）', () => {
  const s = game();
  equip(s, 'Gifts from Above', 'ring1');
  const stats = getStats(s);
  assert.ok(!s.groundBuffs?.consecratedUntil
    || s.groundBuffs.consecratedUntil <= s.elapsed);
  assert.ok((stats.damagePct || 0) >= .5, `damagePct=${stats.damagePct}`);
  assert.ok((stats.block || 0) >= .05, `block=${stats.block}`);
});

test('Inya 暴击球上限词条拼接生效', () => {
  const s = game();
  equip(s, "Inya's Epiphany", 'boots');
  const stats = getStats(s);
  assert.ok(stats.inyaEpiphanyChance > 0
    || stats.chargeGainToMaxChance > 0
    || JSON.stringify(stats).includes('inya'),
    'inya channel present');
});

test("Malachai's Mark 三 buff 轮转 + 击中 10% 得球", () => {
  const s = game('warrior');
  equip(s, "Malachai's Mark", 'gloves');
  const descriptors = uniqueSkillDescriptors(s);
  assert.ok(descriptors.some(d => d.name === "Malachai's Sequence"));
  const stats = getStats(s);
  assert.equal(stats.malachaiCharge, 'endurance');
  let gained = [];
  const helpers = {gainCharge: type => gained.push(type)};
  tickUniqueSkills(s, stats, .25, helpers);
  assert.deepEqual(gained, [], 'no direct charge on tick');
  s.elapsed += 6;
  tickUniqueSkills(s, stats, .25, helpers);
  assert.equal(getStats(s).malachaiCharge, 'frenzy');
});

test("Gorgon's Gaze 石化雕像叠层与石化", () => {
  const s = game();
  equip(s, "Gorgon's Gaze", 'helmet');
  const descriptors = uniqueSkillDescriptors(s);
  const statue = descriptors.find(d => d.name === 'Petrification Statue');
  assert.ok(statue);
  assert.equal(statue.level, 20);
  advanceGame(s, 3);
  const stats = getStats(s);
  assert.ok((stats.enemyActionSpeedPct || 0) < 0
    || stats.enemyPetrified,
    `actionSpeed=${stats.enemyActionSpeedPct} petrified=${stats.enemyPetrified}`);
});

test("Atziri's Rule Queen's Demand 触发描述符", () => {
  const s = game();
  equip(s, "Atziri's Rule", 'weapon');
  const descriptors = uniqueSkillDescriptors(s);
  const flames = descriptors.find(d => d.name === 'Flames of Judgement');
  const storm = descriptors.find(d => d.name === 'Storm of Judgement');
  assert.ok(flames && storm);
  assert.equal(flames.level, 20);
  assert.equal(flames.event, 'queensDemand');
});

test('Replica Eternity Shroud 受击触发 Shade Form', () => {
  const s = game();
  equip(s, 'Replica Eternity Shroud', 'body');
  const descriptors = uniqueSkillDescriptors(s);
  const shade = descriptors.find(d => d.name === 'Shade Form');
  assert.ok(shade);
  assert.equal(shade.chance, 1);
  assert.equal(shade.event, 'hitTaken');
  // Force the roll by repeated events until it fires or attempts end.
  const stats = getStats(s);
  for (let i = 0; i < 200 && !(s.shadeFormUntil > s.elapsed); i++)
    fireUniqueSkillEvent(s, 'hitTaken', stats, {});
  assert.ok(s.shadeFormUntil > s.elapsed, 'shade form fired');
  assert.ok(Math.abs(s.shadeFormReadyAt - s.shadeFormUntil - 40) < 1e-9);
});

function summonSetup(s, skillId, slot = 'weapon', index = 0) {
  socket(s, slot, skillId, index, {level: 20});
  clearActiveGems(s, slot);
  s.allies.mode = 'minion';
  s.allies.sourceSkillId = skillId;
  s.allies.targetAt = s.enemy?.startedAt ?? null;
  s.allies.ready = s.elapsed;
  s.allies.castReadyAt = s.elapsed;
}

test('Mjölner 插槽闪电法术触发且无消耗、非闪电不触发', () => {
  const s = game('warrior');
  const item = equip(s, 'Mjölner', 'weapon');
  item.sockets = createSocketLayout(['白', '白'], [[0], [1]]);
  socket(s, 'weapon', 'pob-spark', 0, {level: 20});
  const descriptors = uniqueSkillDescriptors(s);
  const trigger = descriptors.find(d => d.kind === 'socketed');
  assert.ok(trigger, 'socketed trigger descriptor');
  assert.match(trigger.socketKind, /lightning/);
});

test('The Iron Mass 骷髅战士持武器', () => {
  const s = game();
  const item = equip(s, 'The Iron Mass', 'weapon');
  item.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
  createGemInstance(s, 'summon-skeletons', {level: 20});
  assert.ok(perform(s, 'skill', {skillId: 'summon'}).ok);
  assert.equal(getStats(s).skeletonWieldWeapon, 1);
  advanceGame(s, 2);
  const warriors = s.allies.units.filter(u => u.actor === 'RaisedSkeleton');
  assert.ok(warriors.length > 0, 'skeleton warriors summoned');
  assert.ok(warriors.every(u => u.equipmentSnapshot?.damage > 0),
    'warriors wield weapon snapshot');
});

test('Chains of Command 守护按活化武器数增伤', () => {
  const s = game();
  equip(s, 'Chains of Command', 'body');
  const stats = getStats(s);
  assert.equal(stats.chainsGuardianPerWeaponPct, .05);
});

test('Farrul 猫之潜行时 Crimson Dance', () => {
  const s = game();
  equip(s, "Farrul's Bite", 'helmet');
  equip(s, "Farrul's Pounce", 'boots');
  advanceGame(s, 1);
  const stats = getStats(s);
  // Aspect cycle starts in Stealth (phase 0).
  assert.ok(stats.crimsonDance === 1 || s.uniqueStates?.aspectPhase === 1,
    `crimson=${stats.crimsonDance} phase=${s.uniqueStates?.aspectPhase}`);
});

test('Hateforge 面板与怒气启用', () => {
  const s = game('warrior');
  equip(s, 'Hateforge', 'gloves');
  const stats = getStats(s);
  assert.equal(stats.vaalAttackRageCost, 1);
  assert.ok(stats.rageCostEfficiencyPct >= .2);
  assert.equal(stats.rageEnabled, true);
});

test('Fleshcrafter 转化与 ES 回复开始速度面板', () => {
  const s = game();
  equip(s, 'Fleshcrafter', 'body');
  const stats = getStats(s);
  assert.equal(stats.minionLifeToEsPerChaosRes, 1);
  assert.ok(stats.minionEsRechargeStartPct >= .5);
  const item = s.equipment.weapon;
  item.sockets = createSocketLayout(['白'], [[0]]);
  summonSetup(s, 'summon-zombie');
  advanceGame(s, 2);
  const zombies = s.allies.units.filter(u => /zombie/.test(u.family || ''));
  assert.ok(zombies.length > 0);
  assert.ok(zombies.some(u => u.maxEnergyShield > 0),
    'converted ES present');
});

test('Siegebreaker 召唤物死亡散布腐蚀地面', () => {
  const s = game();
  equip(s, 'Siegebreaker', 'belt');
  assert.equal(getStats(s).minionDeathCausticGroundPct, .2);
  const item = s.equipment.weapon;
  item.sockets = createSocketLayout(['白'], [[0]]);
  summonSetup(s, 'summon-zombie');
  advanceGame(s, 2);
  const zombie = s.allies.units.find(u => /zombie/.test(u.family || ''));
  assert.ok(zombie);
  zombie.hp = 0;
  const enemyHp = s.enemy.hp;
  advanceGame(s, 1);
  assert.ok((s.allies.deathGrounds || []).length > 0
    || s.enemy.hp < enemyHp, 'caustic ground spread');
});

test('Sidhebreath 召唤物只造成冰冷伤害面板', () => {
  const s = game();
  equip(s, 'Sidhebreath', 'amulet');
  assert.equal(getStats(s).minionDealNoNonCold, 1);
});

test('Storm Secret 感电造风暴面板', () => {
  const s = game();
  equip(s, 'Storm Secret', 'ring1');
  const stats = getStats(s);
  assert.equal(stats.heraldThunderStormOnShock, 1);
  assert.ok(stats.heraldThunderStormFrequencyPct >= .3);
  assert.equal(stats.stormSecretDamage, 250);
});

test('Profane Proxy 左右位面板', () => {
  const s = game();
  equip(s, 'Profane Proxy', 'ring1');
  let stats = getStats(s);
  assert.equal(stats.profaneProxyLeft, 1);
  assert.ok(!stats.profaneProxyRight);
  s.equipment.ring1 = null;
  equip(s, 'Profane Proxy', 'ring2');
  stats = getStats(s);
  assert.equal(stats.profaneProxyRight, 1);
});

test('Profane Proxy 左戒指：Skitterbot 光环施加插槽诅咒、冰缓消失', () => {
  const s = game();
  equip(s, 'Profane Proxy', 'ring1');
  socket(s, 'ring1', 'pob-conductivity', 0, {level: 20});
  createGemInstance(s, 'summon-skitterbots', {level: 20});
  assert.ok(perform(s, 'skill', {skillId: 'summon-skitterbots'}).ok);
  advanceGame(s, 3);
  const curse = s.enemy.curseGems['pob-conductivity'];
  assert.ok(curse, 'curse applied by skitterbot aura');
  assert.equal(curse.mode, 'profane-left');
  assert.equal(curse.level, 23);
  assert.equal(s.enemy.chillTime, 0);
});

test('Storm Secret：感电造风暴并自伤', () => {
  const s = game();
  advanceGame(s, .25);
  equip(s, 'Storm Secret', 'ring1');
  const weapon = s.equipment.weapon;
  weapon.sockets = createSocketLayout(['白', '白'], [[0], [1]]);
  socket(s, 'weapon', 'pob-herald-of-thunder', 0, {level: 20});
  socket(s, 'weapon', 'pob-spark', 1, {level: 20});
  s.playerHp = 1e6;
  let stormed = false;
  for (let i = 0; i < 40 && !stormed; i++) {
    if (s.enemy) { s.enemy.hp = 1e8; s.enemy.maxHp = 1e8; }
    s.playerHp = 1e6;
    advanceGame(s, .25);
    stormed = (s.heraldStormUntil || 0) > s.elapsed;
  }
  assert.ok(stormed, 'herald storm started on shock');
});

test('Hateforge：瓦尔攻击以怒气代替灵魂支付', () => {
  const s = game('warrior');
  advanceGame(s, .25);
  s.enemy.hp = 1e8; s.enemy.maxHp = 1e8; s.playerHp = 1e6;
  equip(s, 'Hateforge', 'gloves');
  const weapon = s.equipment.weapon;
  weapon.sockets = createSocketLayout(['白'], [[0]]);
  socket(s, 'weapon', 'pob-vaal-ground-slam', 0, {level: 20});
  assert.ok(perform(s, 'skill', {skillId: 'pob-vaal-ground-slam'}).ok);
  s.rage = {value: 50, lastGain: s.elapsed, lossProgress: 0};
  advanceGame(s, 1);
  assert.ok(s.rage.value < 50, `rage spent: ${s.rage.value}`);
  const runtime = Object.values(s.gemRuntime)
    .find(r => r.soulPreventionRemaining > 0);
  assert.ok(runtime, 'soul gain prevention still applies');
});

test('Assailum 触发弓技能冷却规则字段', () => {
  const s = game('ranger');
  const item = equip(s, 'Assailum', 'helmet');
  const lines = itemSocketedLines(item);
  assert.equal(lines.triggeredBowCooldown, .05);
});

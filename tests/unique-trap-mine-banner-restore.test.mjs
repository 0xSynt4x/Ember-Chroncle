// 2026-12-27 传奇恢复批：陷阱/地雷/旗帜系统实施后 13 件传奇恢复进池。
// 位移件继续排除；Hand of the Lords (3.27) / The Arkhon's Tools (3.26)
// 按只到 3.19 继续排除。
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, getStats, advanceGame, perform}
  from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {POB_UNIQUES, uniqueInDropPool, uniqueExclusionReason}
  from '../src/items/pob-uniques.mjs';
import {UNIQUE_LINE_NOTES, EXCLUDED_UNIQUE_IDS}
  from '../src/data/unique-line-registry.mjs';
import {uniqueTier} from '../src/items/unique-tiers.mjs';
import {conditionalUniqueLineStats} from '../src/items/unique-effects.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const find = english => POB_UNIQUES.find(def => def.english === english);

// 档位照社区权重；Mirebough / Architect's Hand / Slavedriver's Hand
// 未对上社区表，按默认 T3。
const RESTORED = [
  ['Fencoil', 5], ['Mirebough', 3], ['Tremor Rod', 3],
  ["Kongming's Stratagem", 4], ['Jaws of Agony', 5], ['Curtain Call', 4],
  ['Perfidy', 3], ['Tinkerskin', 3], ["Architect's Hand", 3],
  ["Slavedriver's Hand", 3], ['Machina Mitts', 2], ['Deerstalker', 5],
  ['Sunblast', 2],
];
const MOVEMENT_EXCLUDED = [
  "Moonbender's Wing", 'Beltimber Blade', 'Arborix',
  'Temptation Step', 'Scornflux', 'The Stampede',
  'Replica Stampede', 'Gluttony', 'Badge of the Brotherhood',
  'Replica Badge of the Brotherhood', 'Star of Wraeclast',
];

function game(seed = 7, cls = 'witch') {
  const s = createGame(cls, seed);
  s.level = 100; s.running = true;
  equipGemAttributes(s);
  return s;
}
function equip(s, english, slot) {
  const def = find(english);
  const item = generateItem(s, 100, 'unique', undefined, undefined, def.id);
  s.equipment[slot || def.slot] = item;
  return item;
}
function socket(s, slot, id, index = 0) {
  const inst = createGemInstance(s, id, {level: 20});
  const r = perform(s, 'gem-socket', {slot, index, id: inst.id});
  assert.ok(r.ok, `${id}: ${r.message}`);
}
function clearGems(s, keep) {
  for (const [slot, item] of Object.entries(s.equipment))
    if (item?.sockets && slot !== keep)
      item.sockets.gemIds = item.sockets.gemIds.map(() => null);
}
function bodySkill(s, id) {
  const body = generateItem(s, 60, 'normal', 'body');
  s.inventory.push(body);
  perform(s, 'equip', {id: body.id, slot: 'body'});
  s.equipment.body.sockets = createSocketLayout(['白', '白', '白'], [[0, 1, 2]]);
  clearGems(s, 'body');
  socket(s, 'body', id);
}
function fight(s) {
  s.playerHp = getStats(s).maxHp;
  s.mana = getStats(s).manaCap;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e12, maxHp: 1e12, damage: 0, interval: 10});
  s.mana = getStats(s).manaCap;
}

test('恢复 13 件全进掉落池、档位登记、词条全生效标注', () => {
  for (const [english, tier] of RESTORED) {
    const def = find(english);
    assert.ok(def, english);
    assert.ok(uniqueInDropPool(def), english);
    assert.equal(uniqueExclusionReason(def), null, english);
    assert.ok(!EXCLUDED_UNIQUE_IDS.includes(def.id), english);
    assert.equal(uniqueTier(def), tier, english);
    assert.ok([...UNIQUE_LINE_NOTES[def.id]].every(code => code === '.'),
      `${english}: ${UNIQUE_LINE_NOTES[def.id]}`);
  }
  assert.equal(POB_UNIQUES.filter(uniqueInDropPool).length, 917);
});

test('位移 11 件仍排除（Bronn/Wildslash 不涉空间已恢复），3.20+ 两件仍按版本排除', () => {
  assert.equal(EXCLUDED_UNIQUE_IDS.length, MOVEMENT_EXCLUDED.length);
  for (const english of MOVEMENT_EXCLUDED) {
    const def = find(english);
    assert.ok(!uniqueInDropPool(def), english);
    assert.ok(EXCLUDED_UNIQUE_IDS.includes(def.id), english);
    // Scornflux / Replica Badge 同时是 3.20+ 新增，原因先报版本。
    assert.match(uniqueExclusionReason(def), /不做位移|只到 3\.19/, english);
  }
  for (const [english, version] of [
    ['Hand of the Lords', /3\.27/], ["The Arkhon's Tools", /3\.26/],
  ]) {
    const def = find(english);
    assert.ok(!uniqueInDropPool(def), english);
    assert.match(uniqueExclusionReason(def), version, english);
    assert.ok(!EXCLUDED_UNIQUE_IDS.includes(def.id), english);
  }
});

test('插槽辅助授予：Fencoil Trap / Mirebough Cluster Trap / Tremor Rod Blastchain Mine', () => {
  { // Fencoil: 插槽法术变陷阱并真造成伤害
    const s = game(11);
    const it = equip(s, 'Fencoil', 'weapon');
    it.sockets = createSocketLayout(['白'], [[0]]);
    clearGems(s, 'weapon');
    socket(s, 'weapon', 'fireball');
    const st = getStats(s);
    assert.equal(st.trapMode, true);
    assert.ok(st.trapSupport?.damageMore > 0);
    fight(s);
    advanceGame(s, 3);
    assert.ok(s.enemy.hp < 1e12, 'trap should deal damage');
  }
  { // Mirebough: Cluster Trap 额外 2 个、上限 15+5
    const s = game(11);
    const it = equip(s, 'Mirebough', 'weapon');
    it.sockets = createSocketLayout(['白'], [[0]]);
    clearGems(s, 'weapon');
    socket(s, 'weapon', 'fireball');
    const st = getStats(s);
    assert.equal(st.trapMode, true);
    assert.equal(st.trapSupport.additional, 2);
    assert.equal(st.trapLimitTotal, 20);
  }
  { // Tremor Rod: 插槽法术变地雷，可引爆两次
    const s = game(11);
    const it = equip(s, 'Tremor Rod', 'weapon');
    it.sockets = createSocketLayout(['白'], [[0]]);
    clearGems(s, 'weapon');
    socket(s, 'weapon', 'fireball');
    const st = getStats(s);
    assert.equal(st.mineMode, true);
    assert.equal(st.mineDetonateAdditionalTimes, 1);
  }
});

test('地雷引爆两次：Tremor Rod 伤害约为单次引爆两倍量级', () => {
  async function mineDamage(mode) {
    const s = game(11);
    if (mode === 'tremor') {
      const it = equip(s, 'Tremor Rod', 'weapon');
      it.sockets = createSocketLayout(['白'], [[0]]);
      clearGems(s, 'weapon');
      socket(s, 'weapon', 'fireball');
    } else { // Fencoil + 手插 Blastchain Mine 作单次引爆对照
      const it = equip(s, 'Fencoil', 'weapon');
      it.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
      clearGems(s, 'weapon');
      socket(s, 'weapon', 'fireball');
      socket(s, 'weapon', 'mechanic-rune-mine', 1);
    }
    fight(s);
    s.mineDetonateThreshold = 1;
    const hp = s.enemy.hp;
    advanceGame(s, 1);
    return hp - s.enemy.hp;
  }
  return (async () => {
    const tremor = await mineDamage('tremor');
    const plain = await mineDamage('plain');
    assert.ok(plain > 0, `plain ${plain}`);
    assert.ok(tremor > plain * 1.5, `tremor ${tremor} vs plain ${plain}`);
  })();
});

test('额外陷阱：Sunblast +2 且到期才触发；Architect 几率额外陷阱', () => {
  { // Sunblast: 不能被敌人触发，陷阱到期才爆
    const s = game(17);
    bodySkill(s, 'pob-fire-trap');
    equip(s, 'Sunblast', 'belt');
    const st = getStats(s);
    assert.equal(st.additionalTraps, 2);
    assert.equal(st.trapsCannotBeTriggeredByEnemies, 1);
    fight(s);
    let trap;
    for (let i = 0; i < 40 && !trap; i++) {
      advanceGame(s, .1);
      trap = s.deployments.instances.find(d => d.kind === 'trap');
    }
    assert.ok(trap, 'trap deployed');
    assert.equal(trap.count, 3); // 1 + 2
    assert.ok(trap.interval > .25, `expiry trigger interval ${trap.interval}`);
    advanceGame(s, 3);
    assert.ok(s.enemy.hp < 1e12, 'expiry trigger deals damage');
  }
  { // Architect's Hand: isolate one funded throw for each RNG outcome.
    const s = game(30);
    bodySkill(s, 'pob-fire-trap');
    equip(s, "Architect's Hand", 'gloves');
    const st = getStats(s);
    assert.ok(Math.abs(st.additionalTrapsChance - .05) < 1e-9);
    assert.equal(st.additionalTrapsMax, 4);
    fight(s);
    const instanceId = s.equipment.body.sockets.gemIds[0];
    // Both branches retain the original 5% chance and 1-4 extra range.
    // The old 60s fixed-seed run could legitimately miss every proc.
    for (const [seed, expectedCount] of [[1000,1], [1,2], [100,4]]) {
      const branch = structuredClone(s);
      branch.seed = seed;
      branch.enemyTimer = -100;
      gemRuntimeFor(branch, instanceId).actionTimer = getStats(branch).interval;
      const manaBefore = branch.mana;
      advanceGame(branch, .25);
      const traps = branch.deployments.instances.filter(d => d.kind === 'trap');
      assert.equal(traps.length, 1, `one throw for seed ${seed}`);
      assert.equal(traps[0].count, expectedCount, `trap count for seed ${seed}`);
      assert.ok(branch.mana < manaBefore, 'the actual throw spends mana');
    }
  }
});

test('Curtain Call 属性门槛：800 敏/智各 +1 额外地雷', () => {
  const dex = 'Skills which throw Mines throw up to 1 additional Mine if you have at least 800 Dexterity';
  const int = 'Skills which throw Mines throw up to 1 additional Mine if you have at least 800 Intelligence';
  const ctx = final => ({phase: 'final', final, enemy: {}});
  assert.deepEqual(conditionalUniqueLineStats(dex, ctx({dexterity: 900, intelligence: 0})),
    {additionalMines: 1});
  assert.deepEqual(conditionalUniqueLineStats(dex, ctx({dexterity: 100, intelligence: 0})), {});
  assert.deepEqual(conditionalUniqueLineStats(int, ctx({dexterity: 0, intelligence: 850})),
    {additionalMines: 1});
  const s = game(19);
  bodySkill(s, 'pob-fire-trap');
  equip(s, 'Curtain Call', 'helmet');
  const st = getStats(s);
  assert.ok(st.mineDetonationSpeed > 0);
  assert.ok(st.mineThrowSpeedPct < 0); // 投掷速度减少是真代价
});

test('触发得球与回复：Tinkerskin 触发得狂怒/回血回盾/相位', () => {
  const s = game(13);
  bodySkill(s, 'pob-fire-trap');
  equip(s, 'Tinkerskin', 'body');
  s.equipment.body.sockets = createSocketLayout(['白'], [[0]]);
  socket(s, 'body', 'pob-fire-trap');
  const st = getStats(s);
  assert.ok(Math.abs(st.frenzyChargeOnTrapTriggerChance - .15) < 1e-9);
  assert.equal(st.lifeOnTrapTriggerFlat, 100);
  assert.equal(st.energyShieldOnTrapTriggerFlat, 50);
  fight(s);
  s.playerHp = getStats(s).maxHp - 1000;
  s.barrier = 0;
  let maxFrenzy = 0, phasing = false;
  for (let i = 0; i < 120; i++) {
    advanceGame(s, .1);
    maxFrenzy = Math.max(maxFrenzy, s.charges.stacks.frenzy.length);
    if (s.phasingUntil > s.elapsed) phasing = true;
  }
  assert.ok(s.charges.enabled, 'trap charge source enables charges');
  assert.ok(maxFrenzy > 0, 'frenzy charge on trap trigger');
  assert.ok(phasing, 'phasing on trap trigger');
  assert.ok(s.barrier > 0, 'energy shield recovered on trap trigger');
});

test('Jaws of Agony：投掷得暴击球 + 授予熊陷阱减益；Kongming 触发致盲', () => {
  {
    const s = game(37);
    equip(s, 'Jaws of Agony', 'offhand');
    bodySkill(s, 'pob-fire-trap');
    const st = getStats(s);
    assert.ok(Math.abs(st.powerChargeOnTrapThrowChance - .25) < 1e-9);
    assert.ok(Math.abs(st.trapDamagePct - .25) < 1e-9);
    fight(s);
    let maxPower = 0, bear = false;
    for (let i = 0; i < 120; i++) {
      advanceGame(s, .1);
      maxPower = Math.max(maxPower, s.charges.stacks.power.length);
      if (s.enemy.bearTrapUntil > s.elapsed) bear = true;
    }
    assert.ok(maxPower > 0, 'power charge on trap throw');
    assert.ok(bear, 'granted Bear Trap applies debuff');
  }
  {
    const s = game(41);
    bodySkill(s, 'pob-fire-trap');
    equip(s, "Kongming's Stratagem", 'helmet');
    fight(s);
    advanceGame(s, 4);
    assert.ok(s.enemy.blindUntil > s.elapsed, 'Fog of War blinds on trap trigger');
  }
});

test('Deerstalker 投掷移速窗；Slavedriver 生命代替魔力；Machina 未引爆掉球；Perfidy 双旗帜', () => {
  { // Deerstalker: 插槽 Trap 辅助 + 投掷后移速
    const s = game(11);
    const it = equip(s, 'Deerstalker', 'boots');
    it.sockets = createSocketLayout(['白'], [[0]]);
    clearGems(s, 'boots');
    socket(s, 'boots', 'fireball');
    const st = getStats(s);
    assert.equal(st.trapMode, true);
    assert.ok(st.movementSpeedOnTrapThrowPct > 0);
    fight(s);
    advanceGame(s, 2);
    assert.ok(getStats(s).movementSpeed > st.movementSpeed,
      'movement speed window after trap throw');
  }
  { // Slavedriver's Hand: 陷阱技能生命消耗 + 随机球键 + 范围
    const s = game(23);
    bodySkill(s, 'pob-fire-trap');
    equip(s, "Slavedriver's Hand", 'gloves');
    const st = getStats(s);
    assert.equal(st.trapSkillsCostLife, 1);
    assert.ok(st.trapAreaOfEffectPct > 0);
    assert.ok(Math.abs(st.randomChargeOnTrapTriggerChance - .1) < 1e-9);
    fight(s);
    s.mana = 0;
    s.playerHp = getStats(s).maxHp;
    const hp0 = s.playerHp;
    advanceGame(s, 3);
    assert.ok(s.enemy.hp < 1e12, 'traps thrown paying life');
    assert.ok(s.playerHp < hp0, 'life spent instead of mana');
  }
  { // Machina Mitts: 地雷偷取键 + 未引爆每秒掉暴击球
    const s = game(31);
    bodySkill(s, 'fireball');
    equip(s, 'Machina Mitts', 'gloves');
    const st = getStats(s);
    assert.ok(st.mineDamageLifeLeechPct > 0);
    assert.equal(st.losePowerChargePerSecondNoDetonate, 1);
    fight(s);
    s.charges.enabled = true;
    s.charges.stacks.power = [4, 4];
    advanceGame(s, 3.2);
    assert.equal(s.charges.stacks.power.length, 0);
  }
  { // Perfidy 3.19: 双旗帜上限 + 近战阶段 + 两条随机旗帜增益
    const s = game(43, 'warrior');
    const item = equip(s, 'Perfidy', 'body');
    const st = getStats(s);
    assert.equal(st.bannerLimit, 2);
    assert.equal(st.meleeHitBannerStage, 1);
    assert.equal(item.perfidyBannerMods.length, 2);
    assert.equal(new Set(item.perfidyBannerMods.map(mod => mod.id)).size, 2);
  }
});

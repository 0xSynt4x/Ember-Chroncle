import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, claimOffline, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {empoweredAttackCount, liveWarcryEffects} from '../src/skills/active-effects.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

// Gem warcries only: a socketed warcry gem auto-casts and pays mana
// like the original; there is no self-selected warcry. Buffs/exerts
// live on s.activeEffects. Cast power is 20 against a boss, else 10.

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`);
const reload = s => deserializeGame(serializeGame(s));
const CRY = {
  intimidating: 'pob-intimidating-cry',
  enduring: 'pob-enduring-cry',
  ancestral: 'pob-ancestral-cry',
};

function action(s, type, payload) {
  const outcome = perform(s, type, payload);
  assert.ok(outcome.ok, outcome.message);
  return outcome;
}

// Heavy Strike in weapon socket 0, the warcry gem (level 20) in
// socket 1; both auto-cast on their own clocks.
function character(id, nodes = [], classId = 'duelist', {quality = 0} = {}) {
  const s = createGame(classId, 46);
  // Isolate warcry mana accounting from the starter mana flask's
  // flat slot recovery (covered by flask-recovery-regression).
  for (const slot of s.flasks) if (slot.flask?.baseId.startsWith('mana-')) slot.mode = 'off';
  assert.equal('warcries' in s, false);
  assert.equal(perform(s, 'warcry', {id}).ok, false, 'self-selected warcry action is gone');
  s.level = 70;
  equipGemAttributes(s);
  const heavy = createGemInstance(s, 'heavy');
  action(s, 'gem-socket', {slot: 'weapon', index: 0, id: heavy.id});
  let cry = null;
  if (id) {
    cry = createGemInstance(s, CRY[id], {level: 20, quality});
    action(s, 'gem-socket', {slot: 'weapon', index: 1, id: cry.id});
  }
  for (const node of nodes) action(s, 'allocate-path', {nodeId: `pob-${node}`});
  s.running = true;
  const stats = getStats(s);
  s.playerHp = stats.maxHp;
  s.mana = stats.manaCap;
  return {s, heavy, cry, stats};
}

function startEncounter(s, boss = false) {
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e6, maxHp: 1e6, interval: 10,
    isBoss: boss, rarity: boss ? 'unique' : 'normal'});
}
const cryEffect = s => liveWarcryEffects(s)[0];

test('镶嵌战吼宝石自动释放并耗魔：增益、嘲讽、鼓舞落 activeEffects，存档恢复一致', () => {
  const {s, heavy, cry, stats} = character('intimidating');
  startEncounter(s);
  // Heavy Strike fires first (0.75s), the cry on its own clock (1.0s):
  // 6 mana for Heavy, 19 for the level-20 cry, one tick of regen.
  advanceGame(s, .75);
  assert.equal(s.elapsed, 1);
  assert.equal(gemRuntimeFor(s, heavy.id).castCount, 1);
  assert.equal(gemRuntimeFor(s, cry.id).castCount, 1);
  near(s.mana, stats.manaCap - 6 - 17 + stats.manaRegen * .25);
  const effect = cryEffect(s);
  assert.equal(effect.definitionId, 'pob-intimidating-cry');
  assert.equal(effect.level, 20);
  near(effect.until - effect.at, 4.9);
  assert.equal(effect.power, 10, 'power snapshotted at cast');
  assert.equal(empoweredAttackCount(s), 2);
  assert.equal(empoweredAttackCount(s), 2);
  // Taunt is its own 3s window, shorter than the 4.9s buff.
  assert.equal(s.enemy.threat?.taunt?.kind, 'player');
  near(s.enemy.threat.taunt.until, effect.at + 3);
  near(s.enemy.warcryTauntUntil, effect.at + 3);
  // Non-boss power 10: enemy physical reduction penalty -10%.
  near(getStats(s).enemyPhysicalReductionPct, -.1);
  near(gemRuntimeFor(s, cry.id).cooldownRemaining, 7.75);
  const saved = reload(s);
  assert.deepEqual(saved.activeEffects, s.activeEffects);
  assert.equal('warcries' in saved, false);
  // Unsocketing stops future casts; the live buff/exerts run out
  // naturally instead of being cleared on the spot.
  action(s, 'gem-unsocket', {slot: 'weapon', index: 1});
  advanceGame(s, 9);
  assert.equal(gemRuntimeFor(s, cry.id).castCount, 1, 'no gem, no recast');
  assert.equal(liveWarcryEffects(s).length, 0, 'buff expired');
  near(getStats(s).enemyPhysicalReductionPct || 0, 0);
});

test('没有镶嵌战吼宝石就没有战吼；魔力不足时战吼等待、主技能照常，补魔后释放', () => {
  const bare = character(null);
  startEncounter(bare.s);
  advanceGame(bare.s, 2);
  assert.equal(bare.s.activeEffects.length, 0);
  assert.ok(gemRuntimeFor(bare.s, bare.heavy.id).castCount > 0);

  const {s, heavy, cry} = character('intimidating');
  startEncounter(s);
  s.mana = 0;
  advanceGame(s, .75);
  assert.equal(gemRuntimeFor(s, cry.id).castCount, 0, 'cry waits for mana');
  assert.ok(gemRuntimeFor(s, heavy.id).castCount > 0, 'main skill is not locked out');
  assert.equal(s.activeEffects.length, 0);
  s.mana = getStats(s).manaCap;
  advanceGame(s, 1);
  assert.equal(gemRuntimeFor(s, cry.id).castCount, 1);
  assert.ok(cryEffect(s), 'cry cast once mana was available');
});

test('战吼冷却 8 秒：第二次自动释放不早于冷却结束', () => {
  const {s, cry} = character('intimidating');
  startEncounter(s);
  advanceGame(s, 8.25); // elapsed 8.5, first cast was at 0.75
  assert.equal(gemRuntimeFor(s, cry.id).castCount, 1);
  advanceGame(s, .25); // elapsed 8.75, cooldown over
  assert.equal(gemRuntimeFor(s, cry.id).castCount, 2);
});

test('战吼威力按首领20/非首领10结算增益与鼓舞（3.19）', () => {
  for (const isBoss of [false, true]) {
    const power = isBoss ? 20 : 10;
    {
      const {s, cry} = character('intimidating');
      startEncounter(s, isBoss);
      advanceGame(s, .75);
      assert.equal(gemRuntimeFor(s, cry.id).castCount, 1);
      assert.equal(cryEffect(s).power, power);
      near(getStats(s).enemyPhysicalReductionPct, isBoss ? -.2 : -.1);
      assert.equal(empoweredAttackCount(s), 2);
    }
    {
      const {s, cry, stats} = character('enduring');
      startEncounter(s, isBoss);
      advanceGame(s, .75);
      assert.equal(gemRuntimeFor(s, cry.id).castCount, 1);
      assert.equal(cryEffect(s).power, power);
      const charges = isBoss ? 3 : 2;
      assert.equal(s.charges.enabled, true);
      assert.equal(s.charges.sources.warcry, true);
      assert.equal(s.charges.stacks.endurance.length, charges);
      // Buff: +2% all elemental resistances / physical reduction
      // per endurance charge; burst regen over 1 second.
      // +2% per charge from the buff on top of the charge itself.
      near(getStats(s).resistance - stats.resistance, .06 * charges);
      near(getStats(s).physicalReduction - (stats.physicalReduction || 0),
        .02 * charges);
      assert.ok(getStats(s).regen > stats.regen + 1000, 'life burst regen');
    }
    {
      const {s, cry, stats} = character('ancestral');
      startEncounter(s, isBoss);
      advanceGame(s, .75);
      assert.equal(gemRuntimeFor(s, cry.id).castCount, 1);
      assert.equal(cryEffect(s).power, power);
      assert.ok(getStats(s).armor > stats.armor + (isBoss ? 900 : 400),
        'flat armour per 5 power');
      assert.equal(empoweredAttackCount(s), 8);
    }
  }
});

test('威吓实际提高重击伤害：双倍、威吓承伤与物减惩罚叠加', () => {
  for (const [seed, ratio] of [[20000, 2.46], [147, 1.23]]) {
    const exerted = character('intimidating');
    startEncounter(exerted.s);
    advanceGame(exerted.s, .75);
    assert.equal(empoweredAttackCount(exerted.s), 2);
    const normal = character(null);
    startEncounter(normal.s);
    advanceGame(normal.s, .75);
    for (const run of [normal, exerted]) {
      gemRuntimeFor(run.s, run.heavy.id).actionTimer = getStats(run.s).interval;
      run.s.seed = seed;
      advanceGame(run.s, .25);
      assert.equal(run.s.lastHit.crit, false);
    }
    assert.equal(empoweredAttackCount(exerted.s), 1, 'one exert consumed');
    const observed = exerted.s.lastHit.amount / normal.s.lastHit.amount;
    assert.ok(Math.abs(observed - ratio) < .12, `seed ${seed}: ${observed} ≈ ${ratio}`);
  }
});

test('战吼宝石品质走棱石：逐点提升、满品质与缺棱石拒绝、读档保留', () => {
  const {s, cry} = character('intimidating');
  s.currency.gemcutter = 21;
  for (let i = 0; i < 20; i++)
    action(s, 'currency-use', {currency: 'gemcutter', id: CRY.intimidating});
  assert.equal(s.gemInstances[cry.id].quality, 20);
  assert.equal(s.currency.gemcutter, 1);
  const full = structuredClone(s);
  assert.equal(perform(s, 'currency-use',
    {currency: 'gemcutter', id: CRY.intimidating}).ok, false, 'quality capped at 20');
  assert.deepEqual(s, full);
  // The old self-selected quality action stays deleted.
  assert.equal(perform(s, 'warcry-quality', {id: 'intimidating'}).ok, false);
  const saved = reload(s);
  assert.equal(saved.gemInstances[cry.id].quality, 20);
  assert.equal(saved.currency.gemcutter, 1);
  // No gemcutter, no quality; unknown gem id rejected, state intact.
  const broke = character('enduring');
  broke.s.currency.gemcutter = 0;
  const before = structuredClone(broke.s);
  assert.equal(perform(broke.s, 'currency-use',
    {currency: 'gemcutter', id: CRY.enduring}).ok, false);
  assert.equal(perform(broke.s, 'currency-use',
    {currency: 'gemcutter', id: 'pob-no-such-gem'}).ok, false);
  assert.deepEqual(broke.s, before);
});

for (const id of ['intimidating', 'enduring', 'ancestral']) {
  test(`${id} 宝石力量需求未满足时暂停释放，主技能照常；补回属性自动释放，暂停中离线与在线一致`, () => {
    const {s, heavy, cry} = character(id, [], 'scion');
    const jewellery = ['ring1', 'ring2', 'amulet'].map(slot => s.equipment[slot]);
    for (const item of jewellery) action(s, 'unequip', {id: item.id});
    assert.ok(getStats(s).strength < 155, 'level-20 cry needs 155 strength');
    startEncounter(s);
    const save = serializeGame(s);
    const live = deserializeGame(save), offline = deserializeGame(save);
    for (let i = 0; i < 20; i++) advanceGame(live, .25);
    claimOffline(offline, 5);
    assert.deepEqual(offline, live);
    assert.equal(gemRuntimeFor(live, cry.id).castCount, 0, 'cry paused');
    assert.ok(gemRuntimeFor(live, heavy.id).castCount > 0, 'main skill keeps swinging');
    assert.equal(live.activeEffects.length, 0);
    for (const item of jewellery) action(live, 'equip', {id: item.id});
    advanceGame(live, 1);
    assert.equal(gemRuntimeFor(live, cry.id).castCount, 1, 'cry resumes once requirements met');
    assert.ok(cryEffect(live));
  });
}

test('坚决战吼通过实战产球和回复。战争召唤点出后增益照常', () => {
  const {s, stats} = character('enduring');
  assert.equal(s.charges.enabled, true);
  startEncounter(s, true);
  advanceGame(s, .75);
  assert.equal(s.charges.stacks.endurance.length, 3);
  near(getStats(s).resistance - stats.resistance, .18);
  assert.ok(getStats(s).regen > stats.regen + 1000, 'burst regen');
  s.playerHp = stats.maxHp / 2;
  const before = s.playerHp;
  advanceGame(s, .25);
  near(s.playerHp - before, getStats(s).regen * .25);
  assert.deepEqual(reload(s).charges, s.charges);
  const keystone = character('enduring', [23090]);
  assert.ok(getStats(keystone.s).callToArms);
  startEncounter(keystone.s, true);
  advanceGame(keystone.s, .75);
  assert.equal(gemRuntimeFor(keystone.s, keystone.cry.id).castCount, 1);
  assert.ok(cryEffect(keystone.s), 'buff applies with Call to Arms allocated');
  assert.equal(keystone.s.enemy.threat?.taunt?.kind, 'player');
  assert.ok(keystone.s.charges.stacks.endurance.length >= 1);
  // Power snapshots at cast: the first cast landed before the boss
  // flag was set (power 10, 2 charges); a recast against the boss
  // reads 20 and tops charges to the cap.
  assert.equal(cryEffect(keystone.s).power, 10);
  gemRuntimeFor(keystone.s, keystone.cry.id).cooldownRemaining = 0;
  gemRuntimeFor(keystone.s, keystone.cry.id).actionTimer = 1;
  advanceGame(keystone.s, .25);
  assert.equal(gemRuntimeFor(keystone.s, keystone.cry.id).castCount, 2);
  assert.equal(cryEffect(keystone.s).power, 20);
});

test('先祖战吼读取真实天赋：近期增伤、护甲、鼓舞逐项生效', () => {
  const {s, cry} = character('ancestral', [34973, 50858, 31257, 49445]);
  // Admonisher's recent-warcry damage is post-3.19; Warcry Mastery 12916
  // carries it in 3.19 at 20% per recent warcry.
  action(s, 'mastery', {group: 101, effect: 12916});
  const base = getStats(s);
  assert.equal(base.extraExerts, 1);
  near(base.warcryPower, .2);
  near(base.warcryTauntDamageTaken, .06);
  assert.equal(base.meleeDamagePerWarcrySecond, undefined, 'Escalation is post-3.19');
  near(base.damagePerRecentWarcry, .2);
  assert.ok(base.warcryBuffEffect >= .2);
  assert.ok(base.exertedAttackDamage > 0 && base.warcrySpeed >= .5);
  startEncounter(s, true);
  advanceGame(s, .75);
  assert.equal(gemRuntimeFor(s, cry.id).castCount, 1);
  // Source empower count 8 plus one extra exert from the tree, minus
  // the Heavy Strike that already consumed one; the buff is the boss
  // power-20 value scaled by warcry buff effect.
  assert.equal(empoweredAttackCount(s), 8);
  near(cryEffect(s).until - cryEffect(s).at, 4.9 * (1 + (base.warcryDuration || 0)) * (base.skillDurationFactor ?? 1));
  const active = getStats(s);
  near(active.damagePct - base.damagePct, .2, 'recent-warcry damage');
  // Boss power 20 x1.2 warcry power = 24 counted: flat armour
  // 257 per 5 power x4 tiers, scaled by warcry buff effect and the
  // armour increased pool.
  assert.ok(active.armor > base.armor + 1028, 'ancestral flat armour');
  near(active.resistance, base.resistance);
  advanceGame(s, 2);
  assert.ok(empoweredAttackCount(s) < 8, 'exerts are consumed by Heavy Strike');
});

test('20% 品质战吼宝石一刻钟离线与逐帧在线完整状态一致', () => {
  const {s, cry} = character('intimidating', [], 'duelist', {quality: 20});
  assert.equal(s.gemInstances[cry.id].quality, 20);
  s.autoAdvance = true;
  advanceGame(s, .25); // cry still winding up
  assert.equal(gemRuntimeFor(s, cry.id).castCount, 0);
  const save = serializeGame(s);
  const live = deserializeGame(save);
  const offline = deserializeGame(save);
  for (let i = 0; i < 3600; i++) advanceGame(live, .25);
  claimOffline(offline, 900);
  assert.ok(live.kills > 10, `kills ${live.kills}`);
  assert.ok(gemRuntimeFor(live, cry.id).castCount > 2, 'cry kept auto-casting');
  assert.deepEqual(offline, live);
});

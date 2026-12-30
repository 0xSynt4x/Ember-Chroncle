import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, createGame, generateItem, getStats, perform} from '../src/core/engine.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {onMinionSkillHit, tickAllies, woundAlly} from '../src/combat/allies.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {linkSupports} from './support-fixtures.mjs';

const STEP = .25;

function character(skillId, supports = [], seed = 61571) {
  const state = createGame('scion', seed);
  state.level = 100;
  equipGemAttributes(state);
  createGemInstance(state, skillId, {level:20});
  const skill = SKILLS.find(candidate => candidate.id === skillId);
  if (!skill.weapons.includes(state.equipment.weapon?.weaponType)) {
    const weapon = generateItem(state, 1, 'normal', 'weapon', skill.weapons[0]);
    state.inventory.push(weapon);
    assert.ok(perform(state, 'equip', {id:weapon.id, slot:'weapon'}).ok);
  }
  assert.ok(perform(state, 'skill', {skillId}).ok);
  if (supports.length) {
    for (const id of supports) createGemInstance(state, id, {level:20});
    linkSupports(state, supports);
  }
  assert.equal(getStats(state).gemLayout.mainActive, true);
  return state;
}

function startEncounter(state) {
  state.playerHp = getStats(state).maxHp;
  state.mana = getStats(state).manaCap;
  state.autoFlask = false;
  state.running = true;
  advanceGame(state, STEP);
  assert.ok(state.enemy);
  Object.assign(state.enemy, {hp:1e12, maxHp:1e12, damage:0, interval:100});
}

test('召唤中毒去平方化、剔玩家池、暴击 1.5 期望', () => {
  const unit = {id:1, hp:100, maxHp:100, family:'summon-zombie',
    kind:'minion', actorLevel:20, damageScale:1};
  const state = {elapsed:0, seed:12345, enemy:{hp:1e9, maxHp:1e9, ailments:[]},
    allies:{units:[unit]}, recent:{}};
  const stats = {
    minionPoisonChance:1, minionPct:1, minionDotMultiplier:0,
    // Player ailment pools must not leak into minion poison.
    poisonPct:10, dotPct:10, poisonDotMultiplier:10,
    minionSupport:{}, minionActionSupport:{increased:{poison:.5}},
  };
  const action = {id:'ZombieSlam', actionMode:'melee', critChancePct:100};
  onMinionSkillHit(state, stats, {}, {amount:1000, sourceUnitId:1, action,
    damageParts:{physical:1000}, equipmentOnly:true});
  const poison = state.enemy.ailments.find(a => a.kind === 'poison');
  assert.ok(poison, 'poison applied');
  // parts already carry the minion pool (1+minionPct=2); only the ailment
  // delta (2.5/2) joins, times the fixed crit-ailment 1.5 expectation.
  assert.ok(Math.abs(poison.rate - .3 * 1000 * 1.25 * 1.5) < 1e-9,
    `rate ${poison.rate}`);
});

function packHit(statsExtra = {}, enemyExtra = {}) {
  const unit = {id:1, hp:1000, maxHp:1000, timer:10, travel:0};
  const state = {elapsed:10, seed:999, zoneId:0, level:80, skillId:'summon',
    playerHp:1000, enemy:{hp:1e12, maxHp:1e12, startedAt:0, ailments:[],
      isBoss:true, act:10, inMap:true, ...enemyExtra},
    allies:{mode:'pack', units:[unit], damage:0, hits:0, deaths:0,
      targetAt:0, ready:0}, recent:{}};
  const stats = {triggerBase:10000, damageParts:{fire:1}, minionPct:0,
    globalIncrease:1, skillAuraDamagePct:0, allyAura:{}, minionSupport:{},
    fullLife:1000, maxHp:1000, ...statsExtra};
  let dealt = 0;
  tickAllies(state, stats, (e, kind, amount) => { if (kind === 'direct') dealt += amount; });
  return dealt;
}

test('召唤穿透隔离：玩家穿透/无视抗性不进召唤命中，召唤专属穿透生效', () => {
  const base = packHit();
  assert.ok(base > 0);
  assert.equal(packHit({elementalPenetration:1, firePenetration:1,
    ignoreFireResistance:1, overwhelmPct:1}), base);
  const cursed = {curseGems:{x:{until:100}}};
  assert.ok(packHit({minionPenetrateCursedPct:.08}, cursed) > base,
    'minion cursed penetration still applies');
});

test('旗帜友军光环：战争旗帜提高召唤近战伤害，恐惧旗帜给召唤格挡', () => {
  const run = banner => {
    const state = character('summon-zombie');
    startEncounter(state);
    if (banner) state.placedBanner = {id:banner, level:20, quality:0,
      valour:50, until:state.elapsed + 600, lingerUntil:state.elapsed + 600};
    advanceGame(state, 12);
    return state;
  };
  const base = run(null), war = run('pob-war-banner');
  assert.ok(war.allies.hits > 0 && base.allies.hits > 0);
  assert.ok(war.allies.damage / war.allies.hits
    > base.allies.damage / base.allies.hits * 1.05,
    'war banner melee physical more reaches minions');

  const unit = {id:1, hp:10000, maxHp:10000, family:'summon-zombie',
    kind:'minion', resistances:{fire:0, cold:0, lightning:0, chaos:0}};
  const mkState = () => ({elapsed:0, seed:4242, zoneId:0, level:80,
    playerHp:1000, enemy:{hp:1e9, maxHp:1e9, ailments:[]},
    allies:{mode:'minion', units:[unit]}, recent:{}});
  const loss = stats => {
    unit.hp = 10000; delete unit.blockedUntil;
    woundAlly(mkState(), stats, 1000, unit);
    return 10000 - unit.hp;
  };
  const plainLoss = loss({minionSupport:{}, fullLife:1000});
  const bannerLoss = loss({placedBanner:{blockPct:.5},
    minionSupport:{}, fullLife:1000});
  assert.ok(bannerLoss < plainLoss * .75,
    `dread banner block reached minion (${bannerLoss} vs ${plainLoss})`);
});

test('点燃暴击因子：必暴召唤的点燃带固定 1.5 倍而非被暴击倍率压低', () => {
  const state = character('summon-raging-spirit-enormity');
  startEncounter(state);
  let ignite = null;
  for (let i = 0; i < 240 && !ignite; i++) {
    advanceGame(state, STEP);
    ignite = state.enemy.ailments?.find(a => a.kind === 'ignite' && a.rate > 0);
  }
  assert.ok(ignite, 'guaranteed-crit spirit ignites');
  const unit = state.allies.units[0];
  assert.ok(unit?.sourceBaseDamage > 0);
  // Ignite rate is 90% of the fire hit base times the ailment delta and
  // the 1.5 crit factor; the old factor (0.3) put it far below the hit
  // base. A rate above the raw base proves the 1.5 is in.
  assert.ok(ignite.rate > unit.sourceBaseDamage * .5,
    `ignite rate ${ignite.rate} vs base ${unit.sourceBaseDamage}`);
});

test('献祭召唤暴击率去 60 cap', async () => {
  // Dark Pact style sacrifice skills roll crit in sacrificeHit; 3.19 has
  // no 60% crit cap, the natural cap is 100%.
  const {readFile} = await import('node:fs/promises');
  const source = await readFile(new URL('../src/combat/allies.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /Math\.min\(\.6,\(sourceCrit/);
  assert.match(source, /Math\.min\(1,\(sourceCrit\+flat\)/);
});

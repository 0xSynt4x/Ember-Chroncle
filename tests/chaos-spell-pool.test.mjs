import test from 'node:test';
import assert from 'node:assert/strict';
import {SKILLS, SUPPORTS} from '../src/skills/skill-data.mjs';
import {shopCatalog, shopEntry} from '../src/items/shop.mjs';
import {isGemAvailable, isSealedGemVariant} from '../src/skills/gem-instances.mjs';
import {post319GemVersion} from '../src/data/version-exclusions.mjs';
import {advanceGame, getStats, perform} from '../src/core/engine.mjs';
import {createTestGame} from './helpers.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';

const obtainable = gem => isGemAvailable(gem.id)
  && !isSealedGemVariant(gem.id) && !post319GemVersion(gem.id);
const chaosSpells = [...SKILLS, ...SUPPORTS].filter(gem => obtainable(gem)
  && (gem.tags || []).includes('混沌') && (gem.tags || []).includes('法术'));

test('3.19 混沌法术全集 19 颗进获取池，商店 18 颗瓦尔只掉落', () => {
  assert.equal(chaosSpells.length, 19);
  const ids = chaosSpells.map(gem => gem.id);
  assert.equal(new Set(ids).size, ids.length, 'id 不重复');
  const names = chaosSpells.map(gem => gem.name);
  assert.equal(new Set(names).size, names.length, '中文名不重复');
  for (const id of ['mechanic-curse-abyss', 'pob-desecrate', 'pob-contagion',
    'pob-wither', 'pob-blight', 'pob-vaal-blight', 'pob-bane',
    'pob-plague-bearer', 'pob-void-sphere', 'pob-hexblast',
    'pob-voltaxic-burst', 'pob-forbidden-rite', 'pob-alchemists-mark']) {
    assert.ok(ids.includes(id), id + ' 进获取池');
  }
  const shopChaos = shopCatalog().filter(entry =>
    (entry.tags || []).includes('混沌') && (entry.tags || []).includes('法术'));
  assert.equal(shopChaos.length, 18, '商店混沌法术 18 颗');
  assert.equal(shopEntry('pob-vaal-blight'), null, '瓦尔·枯萎不上架');
  for (const gem of chaosSpells) {
    assert.doesNotMatch(gem.name, /[A-Za-z]/, gem.id + ' 中文名');
    assert.doesNotMatch(gem.description, /^[A-Za-z' ]+$/, gem.id + ' 中文描述');
  }
});

test('传染：感染成员死亡时传染与灵魂吸取扩散刷新到存活成员', () => {
  const s = createTestGame('scion', 731);
  s.level = 100;
  equipGemAttributes(s);
  const weapon = s.equipment.weapon;
  weapon.sockets = socketLayoutWithMainLink(['白', '白', '白']);
  for (const [index, id] of ['pob-contagion', 'pob-essence-drain'].entries()) {
    const instance = createGemInstance(s, id, {level: 20});
    assert.ok(perform(s, 'gem-socket', {slot: weapon.slot, index, id: instance.id}).ok);
  }
  s.running = true;
  s.autoFlask = false;
  advanceGame(s, .25);
  assert.ok(s.enemy?.pack?.size > 1, '需要怪群');
  const deadline = s.elapsed + 30;
  const ailment = id => s.enemy?.ailments?.find(a =>
    a.kind === 'native-dot' && a.sourceActionId === id && a.remaining > 0);
  while (!(ailment('pob-contagion') && ailment('pob-essence-drain'))
      && s.elapsed < deadline) {
    s.playerHp = getStats(s).maxHp;
    s.mana = getStats(s).manaCap;
    if (s.enemy) Object.assign(s.enemy, {hp: 1e9, maxHp: 1e9, damage: 0});
    advanceGame(s, .25);
  }
  assert.ok(ailment('pob-contagion') && ailment('pob-essence-drain'), '两减益已上');
  // Age both debuffs, then kill exactly one pack member.
  for (const id of ['pob-contagion', 'pob-essence-drain'])
    ailment(id).remaining = Math.min(ailment(id).remaining, .5);
  const pack = s.enemy.pack;
  const aliveBefore = pack.size;
  pack.alive = aliveBefore;
  pack.looted = 0;
  s.enemy.hp = pack.memberHp * (aliveBefore - 1);
  s.enemy.maxHp = pack.memberHp * pack.size;
  pack.lastHp = s.enemy.hp + pack.memberHp;
  pack.phase = 'pool';
  pack.leaderAlive = false;
  s.enemy.damage = 0;
  for (const id of ['pob-contagion', 'pob-essence-drain']) ailment(id).rate = .001;
  s.mana = 0;
  advanceGame(s, .25);
  assert.ok(s.enemy.pack.alive < aliveBefore,
    '成员死亡 ' + JSON.stringify({alive: s.enemy.pack.alive, size: s.enemy.pack.size,
      hp: s.enemy.hp, memberHp: s.enemy.pack.memberHp, phase: s.enemy.pack.phase}));
  assert.ok(ailment('pob-contagion').remaining > .5, '传染扩散刷新');
  assert.ok(ailment('pob-essence-drain').remaining > .5, '灵魂吸取随传染扩散刷新');
});

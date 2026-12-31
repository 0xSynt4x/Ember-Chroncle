import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, getStats, advanceGame} from '../src/core/engine.mjs';
import {TREE_NODES} from '../src/core/data.mjs';
import {uniqueSkillHit} from '../src/combat/unique-skills.mjs';
import {tentacleWhipHit, voidShotHit} from '../src/combat/elder-shaper.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

function attackStats(overrides = {}) {
  return {
    weaponHands: [{damage: 100, attackFireMin: 20, attackFireMax: 20}],
    attackMin: 10, attackMax: 10,
    attackFireMin: 20, attackFireMax: 20,
    fireMin: 10, fireMax: 10,
    critChancePct: 0, critMulti: 1.5,
    ...overrides,
  };
}

test('granted attack separates weapon base from added damage effectiveness', () => {
  const state = {level: 70, charges: {stacks: {power: [], frenzy: [], endurance: []}}};

  // Doryani's Touch is unarmed: mean unarmed physical 5 at base
  // multiplier 1, plus mean added physical 10 at effectiveness 10.
  // The equipped weapon's 100 physical / 20 lightning must not enter.
  const doryani = uniqueSkillHit(state, attackStats({
    weaponHands: [{damage: 100, attackLightningMin: 20, attackLightningMax: 20}],
    attackFireMin: 0, attackFireMax: 0, fireMin: 0, fireMax: 0,
    attackLightningMin: 20, attackLightningMax: 20,
  }), {name: "Doryani's Touch", level: 20}, () => .99);
  near(doryani.amount, 105);
  near(doryani.parts.lightning, 1);

  // Toxic Rain level 40: weapon physical 100 x .908 and added physical
  // 10 x .91, then 60% converts to chaos. Weapon-local fire 20 x .908;
  // global added fire 10 x .91 (the attackFire total includes the local
  // 20, so only the generic 10 is global added fire).
  const toxic = uniqueSkillHit(state, attackStats(),
    {name: 'Toxic Rain', level: 40}, () => .99);
  near(toxic.amount, 127.16);
  near(toxic.parts.physical, 39.96 / 127.16);
  near(toxic.parts.chaos, 59.94 / 127.16);
  near(toxic.parts.fire, 27.26 / 127.16);
});

test('elder/shaper triggered attacks use the same weapon/added split', () => {
  // Tentacle Whip: weapon physical/fire x2.5, global added physical/fire x1.
  const tentacle = tentacleWhipHit(attackStats(), () => .99);
  near(tentacle.amount, 320);
  near(tentacle.parts.physical, 260);
  near(tentacle.parts.fire, 60);

  // Void Shot: every packet x.65 after 50% physical-to-cold conversion,
  // then 100% more area damage.
  const voidShot = voidShotHit(attackStats(), () => .99);
  near(voidShot.amount, 182);
  near(voidShot.parts.physical, 35.75);
  near(voidShot.parts.cold, 35.75);
  near(voidShot.parts.fire, 19.5);
});

test('sub-0.25s action interval acts more than four times per second', () => {
  const node = TREE_NODES.find(n => n.kind === 'small') || TREE_NODES[10];
  const saved = node.stats;
  node.stats = {attackSpeed: 9};
  try {
    const s = createGame('warrior', 7);
    s.level = 100;
    s.zoneId = 0;
    equipGemAttributes(s);
    s.allocated.push(node.id);
    const stats = getStats(s);
    assert.ok(stats.interval < .25, `interval ${stats.interval}`);
    s.running = true;
    s.autoFlask = false;
    s.enemy = {name: '靶', hp: 1e12, maxHp: 1e12, damage: 0, interval: 1e6,
      isBoss: false, actions: 0, ailments: [], chill: 0, chillTime: 0,
      shock: 0, shockTime: 0, stun: 0};
    s.playerHp = stats.maxHp;
    s.mana = 1e9;
    const main = Object.values(s.gemInstances)
      .find(g => g.definitionId === s.skillId);
    advanceGame(s, 1);
    const casts = gemRuntimeFor(s, main.id).castCount;
    assert.ok(casts > 4, `casts ${casts} in 1s at interval ${stats.interval}`);
    assert.ok(casts <= Math.ceil(1 / stats.interval) + 1,
      `casts ${casts} exceeds interval budget ${1 / stats.interval}`);
  } finally {
    node.stats = saved;
  }
});

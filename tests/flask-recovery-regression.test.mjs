import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, deserializeGame, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {tickFlaskRecovery} from '../src/combat/survival.mjs';
import {FLASK_BASES} from '../src/items/flasks.mjs';
import {tickManaFlask} from '../src/combat/mana-flask.mjs';

const reload = s => deserializeGame(serializeGame(s));
const stats = {
  vaalPact:false, lifeRecoveryMod:1, maxHp:1000, manaCap:500,
  barrierMax:0, fullLife:1000,
};
const slot = (lifeRate, lifeRateUntil, manaRate = 0, manaRateUntil = 0) => ({
  flask:{baseId:'life-small'}, lifeRate, lifeRateUntil, manaRate, manaRateUntil,
});

test('槽位生命回复只结算一次，镜像不回血、生存记录不双计', () => {
  const s = {
    elapsed:10, recovery:0, playerHp:500, mana:0, barrier:0,
    flasks:[slot(40, 13)], flaskHealing:3, flaskHealingRate:40,
    manaFlask:{remaining:0, rate:0}, allies:{units:[]},
  };
  const meter = {seconds:.25, active:0};
  tickFlaskRecovery(s, stats, .25, meter);
  assert.equal(s.playerHp, 510); // 40/s * .25, not twice
  assert.equal(meter.active, .25);
  assert.equal(s.flaskHealing, 2.75); // mirror of time left after the tick
  // At slot expiry the mirror is already zero: no tail payment.
  s.elapsed = 13;
  s.flaskHealing = 0;
  tickFlaskRecovery(s, stats, .25, meter);
  assert.equal(s.playerHp, 510);
  assert.equal(meter.active, .25);
});

test('槽位魔力回复与旧魔力药剂不叠加，旧药剂暂停保留', () => {
  const s = {
    elapsed:10, recovery:0, playerHp:500, mana:100, barrier:0,
    flasks:[slot(0, 0, 20, 13)], flaskHealing:0, flaskHealingRate:0,
    manaFlask:{remaining:3, rate:20}, allies:{units:[]},
  };
  tickFlaskRecovery(s, stats, .25, {seconds:.25, active:0});
  assert.equal(s.mana, 105); // slot rate only, not slot + legacy
  assert.equal(s.manaFlask.remaining, 3); // paused, not consumed
  // Without slot recovery the legacy flask settles on its own.
  s.flasks = [];
  tickFlaskRecovery(s, stats, .25, {seconds:.25, active:0});
  assert.equal(s.mana, 110);
  assert.equal(s.manaFlask.remaining, 2.75);
});

test('无槽位回复时旧生命药剂仍按自身速率结算一次', () => {
  const s = {
    elapsed:10, recovery:0, playerHp:500, mana:0, barrier:0,
    flasks:[], flaskHealing:1, flaskHealingRate:80,
    manaFlask:{remaining:0, rate:0}, allies:{units:[]},
  };
  const meter = {seconds:.25, active:0};
  tickFlaskRecovery(s, stats, .25, meter);
  assert.equal(s.playerHp, 520);
  assert.equal(s.flaskHealing, .75);
  assert.equal(meter.active, .25);
});

test('独立与战斗药剂入口共用末拍回复，转生命不包含额外回魔',()=>{
  const standalone={
    elapsed:10,recovery:0,playerHp:100,mana:0,barrier:0,
    flasks:[],flaskHealing:0,manaFlask:{remaining:.1,rate:100},
  };
  const combat=structuredClone(standalone);
  const r={...stats,manaRecoveryMod:1.5,lifeRecoveryMod:2,
    manaRecoveryDuringManaFlaskPct:.5,manaRegen:20,indigonManaRecoveryAsLife:true};
  tickManaFlask(standalone,r,.25);
  tickFlaskRecovery(combat,r,.25);
  assert.equal(combat.mana,23.5);
  assert.equal(combat.playerHp,130);
  assert.deepEqual(combat,standalone);
  assert.equal(combat.manaFlask.remaining,0);
  assert.equal(combat.manaFlask.rate,0);
});

test('每种药剂基底的近期饮用键都能读档', () => {
  const s = createGame('duelist', 46);
  for (const base of FLASK_BASES) s.recent['flask_' + base.id] = s.elapsed;
  const loaded = reload(s);
  for (const base of FLASK_BASES)
    assert.equal(loaded.recent['flask_' + base.id], s.elapsed, base.id);
});

test('实机槽位药剂回复后生存记录可读档且覆盖率不超 1', () => {
  const s = createGame('duelist', 46);
  s.level = 70;
  s.running = true;
  s.playerHp = 10;
  advanceGame(s, 10);
  assert.ok(s.lifeLog.active <= s.lifeLog.seconds,
    `${s.lifeLog.active} <= ${s.lifeLog.seconds}`);
  reload(s);
});

test('面板缓存与无缓存同种子长模拟结果一致', () => {
  const base = createGame('ranger', 75);
  base.running = true;
  advanceGame(base, 5);
  const cached = structuredClone(base);
  const plain = structuredClone(base);
  advanceGame(cached, 120);
  advanceGame(plain, 120, {statsCache:false});
  assert.deepEqual(cached, plain);
});

test('通用规则：满血也能喝生命药剂，判定层不因满血拒绝', () => {
  const s = createGame('warrior', 7);
  s.playerHp = getStats(s).maxHp;
  const outcome = perform(s, 'flask');
  assert.ok(outcome.ok, outcome.message);
  assert.ok(s.flaskHealing > 0);
  assert.equal(s.recent.lifeFlask, s.elapsed);
});

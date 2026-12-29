import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, getStats, perform} from '../src/core/engine.mjs';
import {POB_UNIQUES, pobUniqueLines, pobUniqueStats} from '../src/items/pob-uniques.mjs';
import {validateSockets} from '../src/items/sockets.mjs';
import {syncUniqueSockets} from '../src/items/unique-sockets.mjs';
import {grantWhiteSockets} from '../src/items/corruption.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const find = english => POB_UNIQUES.find(def => def.english === english);

function makeUnique(game, english) {
  const def = find(english);
  const item = generateItem(game, 100, 'unique', undefined, undefined, def.id);
  return {def, item, slot: def.slot === 'ring' ? 'ring1' : def.slot};
}

test('条件/未实现传奇词条不再无条件进面板，已接线词条标注同步刷新', () => {
  const game = createGame('witch', 42);
  game.level = 90;
  equipGemAttributes(game);

  // Presence of Chayula: life->ES conversion used to leak +20% damagePct;
  // B13b 接线后走 lifeConvertedToES 真通道，标注同步刷新为生效不标。
  const presence = makeUnique(game, 'Presence of Chayula');
  const presenceStats = pobUniqueStats(presence.item, game, true).global;
  assert.equal(presenceStats.damagePct, undefined);
  assert.equal(presenceStats.lifeConvertedToES, .2);
  const presenceLine = pobUniqueLines(presence.item)
    .find(line => line.original.includes('Converted to Energy Shield'));
  assert.equal(presenceLine.note, null);
  assert.doesNotMatch(presenceLine.text, /未生效/);
  // Mapped unconditional lines on the same item still work.
  assert.equal(presenceStats.chaosResistance, .6);

  // Command of the Pit: abyss-jewel conditions used to leak minionPct and
  // unconditional Arcane Surge on hit.
  const command = makeUnique(game, 'Command of the Pit');
  const before = getStats(game);
  const previous = game.equipment[command.slot];
  game.equipment[command.slot] = command.item;
  const after = getStats(game);
  game.equipment[command.slot] = previous;
  assert.equal((after.minionPct || 0) - (before.minionPct || 0), 0);
  assert.equal((after.arcaneSurgeOnHit || 0) - (before.arcaneSurgeOnHit || 0), 0);
  assert.ok(after.castSpeed > before.castSpeed, 'mapped cast speed still applies');

  // Profane Proxy: left/right ring slot lines used to leak curse effect.
  const proxy = makeUnique(game, 'Profane Proxy');
  assert.equal(pobUniqueStats(proxy.item, game, true).global.curseEffectPct, undefined);

  // Starcaller: random-element extra damage used to fold into moreDamagePct.
  const starcaller = makeUnique(game, 'Starcaller');
  assert.equal(pobUniqueStats(starcaller.item, game, true).global.moreDamagePct, undefined);
});

test('真条件与无条件词条保留：药剂期间词条按药剂状态生效，击中几率保留', () => {
  const game = createGame('witch', 43);
  game.level = 90;
  const dusktoe = makeUnique(game, 'Dusktoe');
  const idle = pobUniqueStats(dusktoe.item, game, true).global;
  assert.equal(idle.chaosResistance, undefined);
  game.flasks = [{activeUntil: game.elapsed + 5}];
  const active = pobUniqueStats(dusktoe.item, game, true).global;
  assert.equal(active.chaosResistance, .5);

  const disfavour = makeUnique(game, "Atziri's Disfavour");
  assert.equal(pobUniqueStats(disfavour.item, game, true).global.maimChance, .25);
});

test('3.2 六件与深渊五件已改真机制，文本通道不再泄漏', () => {
  const game = createGame('witch', 44);
  game.level = 90;
  // Abyss five: exemption removed, conditional lines settle through the
  // abyss socket system (tests/abyss-sockets.test.mjs), not this channel.
  const bubonic = makeUnique(game, 'Bubonic Trail');
  assert.equal(pobUniqueStats(bubonic.item, game, true).global.damagePct, undefined);
  const darkness = makeUnique(game, 'Darkness Enthroned');
  assert.equal(pobUniqueStats(darkness.item, game, true).global.damagePct, undefined);
  // 3.2 six: exemption removed, lines settle through
  // src/combat/elder-shaper.mjs (tests/elder-shaper-uniques.test.mjs).
  const voidforge = makeUnique(game, 'Voidforge');
  assert.equal(pobUniqueStats(voidforge.item, game, true).global.moreDamagePct, undefined);
  const indigon = makeUnique(game, 'Indigon');
  assert.equal(pobUniqueStats(indigon.item, game, true).global.damagePct, undefined);
  const disintegrator = makeUnique(game, 'Disintegrator');
  assert.equal(pobUniqueStats(disintegrator.item, game, true).global.damage, undefined);
});

test('固定颜色/锁定/无插槽传奇拒绝改孔，普通与固定孔数装备仍可染色', () => {
  const game = createGame('witch', 45);
  game.level = 90;
  game.currency.chromatic = 10;
  game.currency.jeweller = 10;
  game.currency.fusing = 10;

  for (const english of ['Tabula Rasa', 'Skin of the Loyal', 'Oni-Goroshi', 'Profane Proxy']) {
    const {item, slot} = makeUnique(game, english);
    game.equipment[slot] = item;
    const colors = [...item.sockets.colors];
    const chromatic = game.currency.chromatic;
    for (const currency of ['chromatic', 'jeweller', 'fusing']) {
      assert.equal(perform(game, 'craft', {id:item.id, currency}).ok, false,
        `${english} ${currency}`);
    }
    assert.deepEqual(item.sockets.colors, colors, english);
    assert.equal(game.currency.chromatic, chromatic, english);
    // Corruption white-socket outcome cannot recolour them either.
    grantWhiteSockets(game, item);
    assert.deepEqual(item.sockets.colors, colors, `${english} corruption`);
  }

  const kaom = makeUnique(game, "Kaom's Heart");
  game.equipment[kaom.slot] = kaom.item;
  assert.equal(perform(game, 'craft', {id:kaom.item.id, currency:'jeweller'}).ok, false);
  assert.equal(kaom.item.sockets, undefined);

  // Ordinary rare body armour can still be recoloured by chromatic orb.
  const rare = generateItem(game, 80, 'rare', 'body');
  game.equipment.body = rare;
  const chromaticBefore = game.currency.chromatic;
  assert.equal(perform(game, 'craft', {id:rare.id, currency:'chromatic'}).ok, true);
  assert.equal(game.currency.chromatic, chromaticBefore - 1);
  assert.ok(rare.sockets.colors.every(color => ['红','绿','蓝'].includes(color)));

  // Fixed socket count without fixed colour (Essence Worm) can be
  // recoloured, as in the original.
  const worm = makeUnique(game, 'Essence Worm');
  game.equipment[worm.slot] = worm.item;
  assert.equal(perform(game, 'craft', {id:worm.item.id, currency:'chromatic'}).ok, true);
  assert.ok(['红','绿','蓝'].includes(worm.item.sockets.colors[0]));
});

test('固定孔色校验与同步：旧布局转白袍恢复白孔，改色/拆连被校验拒绝', () => {
  const game = createGame('witch', 46);
  game.level = 90;
  const tabula = makeUnique(game, 'Tabula Rasa').item;
  tabula.sockets.colors = ['红', '绿', '蓝', '红', '绿', '蓝'];
  assert.throws(() => validateSockets(tabula), /插槽/);
  syncUniqueSockets(tabula);
  assert.deepEqual(tabula.sockets.colors, ['白', '白', '白', '白', '白', '白']);
  assert.doesNotThrow(() => validateSockets(tabula));

  const skin = makeUnique(game, 'Skin of the Loyal').item;
  skin.sockets.linkGroups = [[0], [1, 2, 3, 4, 5]];
  assert.throws(() => validateSockets(skin), /插槽/);
});

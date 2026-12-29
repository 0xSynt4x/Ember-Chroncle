import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, serializeGame, deserializeGame} from '../src/core/engine.mjs';
import {
  rollSocketCount, rollLinkGroups, socketColourChances, rollSocketColours,
} from '../src/items/socket-generation.mjs';
import {grantWhiteSockets} from '../src/items/corruption.mjs';
import {socketLimit, validateSockets} from '../src/items/sockets.mjs';
import {baseDefinition} from '../src/items/item-bases.mjs';
import {bagCard, itemDetail} from '../src/items/wardrobe.mjs';

function mulberry(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('dropped equipment rolls sockets; jewellery and quivers have none', () => {
  const s = createGame('ranger', 42);
  let socketed = 0;
  for (let i = 0; i < 200; i++) {
    const item = generateItem(s, 68, ['normal', 'magic', 'rare'][i % 3]);
    validateSockets(item);
    const cap = socketLimit(item);
    if (!cap) {
      assert.equal(item.sockets, undefined, `${item.baseName} should have no sockets`);
    } else {
      assert.ok(item.sockets.colors.length >= 1, `${item.baseName} dropped socketless`);
      assert.ok(item.sockets.colors.length <= cap);
      socketed++;
    }
  }
  assert.ok(socketed > 100, `only ${socketed}/200 socketed`);
});

test('socket count respects base cap and item-level thresholds', () => {
  const rng = mulberry(7);
  for (let i = 0; i < 500; i++) {
    assert.ok(rollSocketCount(6, 1, rng) <= 2);
    assert.ok(rollSocketCount(6, 24, rng) <= 3);
    assert.ok(rollSocketCount(4, 34, rng) <= 4);
    assert.ok(rollSocketCount(3, 100, rng) <= 3);
    assert.equal(rollSocketCount(0, 100, rng), 0);
  }
  // 6 sockets on a 6S base at ilvl 50+: weight 1 of 306.
  let six = 0;
  const trials = 30600;
  for (let i = 0; i < trials; i++) if (rollSocketCount(6, 68, rng) === 6) six++;
  assert.ok(six > trials / 306 * 0.6 && six < trials / 306 * 1.5, `6S count ${six}`);
});

test('link groups cover all sockets and a natural 6-link is rare', () => {
  const rng = mulberry(11);
  let sixLink = 0;
  const trials = 30600;
  for (let i = 0; i < trials; i++) {
    const groups = rollLinkGroups(6, 6, rng);
    assert.deepEqual(groups.flat(), [0, 1, 2, 3, 4, 5]);
    if (groups.length === 1) sixLink++;
  }
  assert.ok(sixLink > trials / 306 * 0.6 && sixLink < trials / 306 * 1.5,
    `6L count ${sixLink}`);
});

test('socket colours follow attribute requirements and are never white on drops', () => {
  const [red, green, blue] = socketColourChances({str: 180, dex: 0, int: 0});
  assert.ok(red > 0.8 && green < 0.1 && blue < 0.1);
  const hybrid = socketColourChances({str: 82, dex: 0, int: 42});
  assert.ok(Math.abs(hybrid[1] - 0.1) < 1e-9);
  assert.deepEqual(socketColourChances({}), [1 / 3, 1 / 3, 1 / 3]);
  const rng = mulberry(13);
  const colours = rollSocketColours(600, {str: 180, dex: 0, int: 0}, rng);
  assert.ok(colours.every(colour => ['红', '绿', '蓝'].includes(colour)));
  assert.ok(colours.filter(colour => colour === '红').length > 400);
  const s = createGame('ranger', 1234);
  for (let i = 0; i < 200; i++) {
    const item = generateItem(s, 68, ['normal', 'magic', 'rare'][i % 3]);
    assert.ok(!item.sockets?.colors.includes('白'), `${item.baseName} dropped with white socket`);
  }
});

test('white sockets only come from Vaal corruption', () => {
  const s = createGame('ranger', 77);
  const item = generateItem(s, 68, 'rare', 'body');
  assert.ok(!item.sockets.colors.includes('白'));
  const message = grantWhiteSockets(s, item);
  const whites = item.sockets.colors.filter(colour => colour === '白').length;
  assert.ok(whites >= 1 && whites <= item.sockets.colors.length);
  assert.match(message, /变为白色/);
  validateSockets(item);
});

test('unique items roll sockets within their rules', () => {
  const s = createGame('ranger', 99);
  for (let i = 0; i < 100; i++) {
    const item = generateItem(s, 80, 'unique');
    validateSockets(item);
    const cap = socketLimit(item);
    if (!cap) assert.equal(item.sockets, undefined);
    else assert.ok(item.sockets.colors.length >= 1 && item.sockets.colors.length <= cap,
      `${item.name} sockets ${item.sockets?.colors.length} cap ${cap}`);
  }
});

test('starting weapon keeps its guaranteed linked sockets and saves round-trip', () => {
  const s = createGame('shadow', 5);
  assert.equal(s.equipment.weapon.sockets.colors.length, 2);
  assert.deepEqual(s.equipment.weapon.sockets.linkGroups, [[0, 1]]);
  const item = generateItem(s, 68, 'rare', 'body');
  s.inventory.push(item);
  const restored = deserializeGame(serializeGame(s));
  const restoredItem = restored.inventory.find(entry => entry.id === item.id);
  assert.deepEqual(restoredItem.sockets, item.sockets);
});

test('equipment UI shows actual sockets and links', () => {
  const s = createGame('ranger', 3);
  const item = generateItem(s, 68, 'rare', 'body');
  s.inventory = [item];
  const esc = text => String(text);
  // 孔位只画孔位板（定版禁止「N 孔」文字标签），颜色逐孔对位。
  const coloursOf = html => [...html.matchAll(/data-color="(.)"/g)].map(m => m[1]);
  assert.deepEqual(coloursOf(bagCard(s, item, esc)), item.sockets.colors);
  const detail = itemDetail(s, item, null, esc, {detail: true});
  assert.deepEqual(coloursOf(detail.html), item.sockets.colors);
  assert.equal(baseDefinition(item).socketLimit, 6);
});

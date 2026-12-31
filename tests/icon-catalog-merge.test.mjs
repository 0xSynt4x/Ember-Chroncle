// Icon/gem catalogue merge cleanup (task C): one real-icon entry point
// with explicit candidate priority, one gear fallback path, and the
// gem catalogue's Chinese-name/description override order locked as
// behaviour (not implementation order).
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  poeIcon, gemIcon, currencyIcon, flaskIcon, gearIconImg, leagueIcon,
  jewelIcon, uniqueIconByEnglish,
} from '../src/ui/poe-icon.mjs';
import {gearArt, gearIcon, slotIconName} from '../src/ui/gear-art.mjs';

test('poeIcon is the single entry: first candidate hit wins, miss is empty', () => {
  assert.match(poeIcon(['gem', 'fireball']), /poe-icon-gem/);
  assert.equal(poeIcon(['gem', 'no-such-gem']), '');
  assert.equal(poeIcon(['no-such-kind', 'fireball']), '');
  assert.equal(poeIcon(), '');
  // Priority: an earlier miss falls through to the next candidate.
  assert.equal(
    poeIcon(['unique', 'no-such-unique'], ['base', 'Metadata/Items/Amulets/Amulet3']),
    gearIconImg({uniqueId: 'no-such-unique', baseId: 'Metadata/Items/Amulets/Amulet3'}));
  assert.match(gearIconImg({baseId: 'Metadata/Items/Amulets/Amulet3'}), /poe-icon-gear/);
  assert.equal(gearIconImg({}), '');
  assert.equal(gearIconImg(null), '');
});

test('named icon helpers keep their tables, classes and fallbacks', () => {
  assert.match(gemIcon('fireball'), /poe-icon poe-icon-gem/);
  assert.equal(gemIcon('no-such-gem'), '');
  assert.match(currencyIcon('alchemy'), /poe-icon-currency/);
  assert.match(leagueIcon('essences:scorn-5'), /poe-icon-league/);
  assert.equal(leagueIcon('no-such:league'), '');
  // Flask: unique art beats base art; base art is the fallback.
  assert.match(flaskIcon({unique: 'atziris-promise', baseId: 'amethyst'}), /poe-icon-flask/);
  assert.equal(
    flaskIcon({unique: 'no-such-flask', baseId: 'amethyst'}),
    flaskIcon({baseId: 'amethyst'}));
  assert.equal(flaskIcon(null), '');
  assert.match(uniqueIconByEnglish('Tabula Rasa'), /poe-icon-gear/);
  assert.equal(uniqueIconByEnglish('No Such Unique'), '');
});

test('jewel icon priority: own, same-base stand-in, generic, none without id', () => {
  assert.match(jewelIcon('anatomical-knowledge'), /poe-icon-jewel/);
  // A variant with its own fetched art uses it, not the same-base
  // stand-in (the stand-in map only fills variants lacking own art).
  assert.notEqual(jewelIcon('grand-spectrum-maximum-life'), jewelIcon('brawn'));
  // Unknown named jewel falls back to the generic jewel art.
  assert.equal(jewelIcon('unknown-jewel'), jewelIcon('anatomical-knowledge'));
  assert.equal(jewelIcon(''), '');
  assert.equal(jewelIcon(undefined), '');
});

test('gearArt: real icon wins, hand-drawn fallback otherwise', () => {
  const real = gearArt({slot: 'amulet', baseId: 'Metadata/Items/Amulets/Amulet3'});
  assert.match(real, /^<img class="poe-icon poe-icon-gear"/);
  for (const slot of ['weapon', 'offhand', 'helmet', 'body', 'gloves',
    'boots', 'belt', 'amulet', 'ring', 'ring1', 'ring2']) {
    assert.match(gearArt({slot, weaponType: 'sword'}), /^<svg class="gear-art"/, slot);
  }
  // Named ring art differs from the default ring; unknown slot/type is relic.
  assert.notEqual(gearArt({slot: 'ring', baseName: '珊瑚戒指'}), gearArt({slot: 'ring'}));
  assert.equal(gearArt({slot: 'weapon', weaponType: 'nope'}), gearArt(null));
  assert.notEqual(
    gearArt({slot: 'offhand', type: 'Quiver'}), gearArt({slot: 'offhand'}));
});

test('line-icon name priority: weapon type, quiver, slot, gem', () => {
  assert.equal(gearIcon({weaponType: 'bow', slot: 'weapon'}), 'bow');
  assert.equal(gearIcon({slot: 'offhand', type: 'Quiver'}), 'quiver');
  assert.equal(gearIcon({slot: 'ring1'}), 'ring');
  assert.equal(gearIcon({}), 'gem');
  assert.equal(gearIcon(null), 'gem');
  assert.equal(slotIconName('weapon'), 'sword');
  assert.equal(slotIconName('nope'), 'gem');
});


import assert from 'node:assert/strict';
import test from 'node:test';
import {POE_ICON_COVERAGE} from '../src/data/poe-icons.mjs';
import {gemIcon, currencyIcon, flaskIcon, gearIconImg} from '../src/ui/poe-icon.mjs';
import {gearArt} from '../src/ui/gear-art.mjs';

// Real PoE icons fetched from PoE Wiki CDN (tools/fetch-poe-icons.py).
// Coverage floors: misses keep the hand-drawn fallback art.
test('poe icon coverage floors', () => {
  assert.ok(POE_ICON_COVERAGE.gem.ok >= 500, JSON.stringify(POE_ICON_COVERAGE));
  assert.ok(POE_ICON_COVERAGE.currency.ok >= 65);
  assert.ok(POE_ICON_COVERAGE.flask.ok >= 45);
  assert.ok(POE_ICON_COVERAGE.base.ok >= 700);
  assert.ok(POE_ICON_COVERAGE.unique.ok >= 900);
});

test('icon helpers render webp img or empty fallback', () => {
  assert.match(gemIcon('fireball'), /<img class="poe-icon poe-icon-gem" src="data:image\/webp;base64,/);
  assert.match(currencyIcon('chaos'), /poe-icon-currency/);
  assert.match(flaskIcon({baseId: 'life-small'}), /poe-icon-flask/);
  assert.equal(gemIcon('no-such-gem'), '');
  assert.equal(gearIconImg({baseId: 'nope'}), '');
  // gearArt prefers the real icon, falls back to drawn SVG.
  assert.match(gearArt({slot: 'belt', baseId: 'Metadata/Items/Belts/Belt1'}), /poe-icon-gear|<svg/);
  assert.match(gearArt({slot: 'belt'}), /<svg/);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {POE_ICON_COVERAGE} from '../src/data/poe-icons.mjs';
import {gemIcon, currencyIcon, flaskIcon, gearIconImg} from '../src/ui/poe-icon.mjs';
import {gearArt} from '../src/ui/gear-art.mjs';
import {readFileSync} from 'node:fs';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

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

// Icon-to-cell fit: every footprint (1x3, 2x3, 2x4, 2x1, 1x2 flask)
// contain-fits inside its cell instead of sizing off the intrinsic
// image inside an auto grid track (long icons spilled/cropped).
test('gear icons contain-fit their cell for every footprint', () => {
  assert.match(css, /:is\(\.grid-item,\.doll-item\)>\.poe-icon-gear,\n:is\(\.grid-item,\.doll-item\)>svg\.gear-art\{position:absolute;inset:2px;width:calc\(100% - 4px\);height:calc\(100% - 4px\);object-fit:contain\}/);
  assert.match(css, /\.gem-doll-art>\.poe-icon-gear\{position:absolute;inset:2px;[^}]*object-fit:contain\}/);
  assert.match(css, /:is\(\.flask-slot,\.grid-item\.flask-cell\) \.flask-bottle \.poe-icon-flask\{width:auto;height:100%;max-width:100%;max-height:100%;object-fit:contain\}/);
  // Loot relic strip is 60px tall; a 2x4 icon must not exceed it.
  assert.match(css, /\.loot \.relic \.poe-icon-gear\{max-height:56px\}/);
});

test('gem icons show without coloured disc base, badges kept', () => {
  assert.match(css, /\.gem-disc:has\(\.poe-icon-gem\)\{background:none\}/);
  assert.match(css, /\.shop-gem-disc:has\(\.poe-icon-gem\)\{background:none;border-color:transparent\}/);
  assert.match(css, /\.gem-tile-icon:has\(\.poe-icon-gem\)\{background:none;border-color:transparent\}/);
  assert.match(css, /\.gem-disc-level\{position:absolute/);
  assert.match(css, /\.gem-tile-level\{position:absolute/);
});

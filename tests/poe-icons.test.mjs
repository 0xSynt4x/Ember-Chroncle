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

// Equipment icons show at natural pixel size, centred, no scaling to
// fill the cell (2026-12-29 user定版); max-width/height only cap
// oversize art (78px ring/amulet) and small-screen cells.
test('gear icons render at natural size, capped to their cell', () => {
  assert.match(css, /\.poe-icon-gear,svg\.gear-art\{width:auto;height:auto;max-width:100%;max-height:100%\}/);
  assert.doesNotMatch(css, /\.poe-icon-gear\{[^}]*width:100%/);
  assert.doesNotMatch(css, />\.poe-icon-gear[^{]*\{[^}]*position:absolute/);
  assert.match(css, /:is\(\.flask-slot,\.grid-item\.flask-cell\) \.flask-bottle \.poe-icon-flask\{width:auto;height:auto;max-width:100%;max-height:100%\}/);
  // Fallback SVG art carries a natural size too, belt on a 2:1 canvas.
  assert.match(gearArt({slot: 'belt'}), /viewBox="0 0 128 64" width="96" height="48"/);
  assert.match(gearArt({slot: 'helmet'}), /viewBox="0 0 64 64" width="64" height="64"/);
  // Loot relic strip is 60px tall; a 2x4 icon must not exceed it.
  assert.match(css, /\.loot \.relic \.poe-icon-gear\{max-height:56px\}/);
});

// Bag flask icons vanished: --cell (cell size, defined with cqw) was
// re-resolved inside the .grid-item container and collapsed negative,
// and the sample theme also used --cell for a background colour.
test('bag flask cell icon cannot collapse via --cell', () => {
  assert.match(css, /@property --cell\{syntax:'<length>';inherits:true;initial-value:48px\}/);
  assert.doesNotMatch(css, /--cell:#/);
  assert.match(css, /\.grid-item\.flask-cell \.flask-bottle\{width:100%;height:100%/);
  assert.match(flaskIcon({baseId: 'mana-small'}), /poe-icon-flask/);
  assert.match(flaskIcon({unique: 'lions-roar', baseId: 'granite'}), /poe-icon-flask/);
});

test('gem icons show without coloured disc base, badges kept', () => {
  assert.match(css, /\.gem-disc:has\(\.poe-icon-gem\)\{background:none\}/);
  assert.match(css, /\.shop-gem-disc:has\(\.poe-icon-gem\)\{background:none;border-color:transparent\}/);
  assert.match(css, /\.gem-tile-icon:has\(\.poe-icon-gem\)\{background:none;border-color:transparent\}/);
  assert.match(css, /\.gem-disc-level\{position:absolute/);
  assert.match(css, /\.gem-tile-level\{position:absolute/);
});

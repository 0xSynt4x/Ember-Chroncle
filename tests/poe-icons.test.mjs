import assert from 'node:assert/strict';
import test from 'node:test';
import {POE_ICON_COVERAGE, POE_ICONS_BASE, POE_ICONS_GEM} from '../src/data/poe-icons.mjs';
import {ITEM_BASES, UNIQUE_BASES} from '../src/data/item-base-data.mjs';
import {ITEM_BASE_EXTRA} from '../src/data/item-base-extra.mjs';
import {GEM_DEFINITIONS} from '../src/skills/gem-instances.mjs';
import {SKILLS, SUPPORTS} from '../src/core/data.mjs';
import {post319GemVersion} from '../src/data/version-exclusions.mjs';
import {gemIcon, currencyIcon, flaskIcon, gearIconImg} from '../src/ui/poe-icon.mjs';
import {gearArt} from '../src/ui/gear-art.mjs';
import {readFileSync} from 'node:fs';

const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

// Real PoE icons fetched from PoE Wiki CDN (tools/fetch-poe-icons.py).
// Coverage floors: misses keep the hand-drawn fallback art.
test('poe icon coverage floors', () => {
  assert.equal(POE_ICON_COVERAGE.gem.ok, POE_ICON_COVERAGE.gem.total, JSON.stringify(POE_ICON_COVERAGE));
  assert.ok(POE_ICON_COVERAGE.gem.ok >= 873);
  assert.ok(POE_ICON_COVERAGE.currency.ok >= 65);
  assert.ok(POE_ICON_COVERAGE.flask.ok >= 45);
  assert.ok(POE_ICON_COVERAGE.base.ok >= 853);
  assert.ok(POE_ICON_COVERAGE.unique.ok >= 1075);
});

// Regression (2026-12-30): catalog showed many drawn fallback icons
// because the fetch list only covered the in-scope denominator, missing
// awakened/transfigured catalog entries and warehouse/shop definitions.
test('every gem definition and visible catalog entry has a real icon', () => {
  const missingDefs = Object.keys(GEM_DEFINITIONS).filter(id => !POE_ICONS_GEM[id]);
  assert.deepEqual(missingDefs, []);
  const visible = [...SKILLS, ...SUPPORTS].filter(g => !post319GemVersion(g.id));
  assert.deepEqual(visible.filter(g => !POE_ICONS_GEM[g.id]).map(g => g.id), []);
  for (const id of ['cyclone', 'summon', 'summon-skeletons',
    'pob-support-awakened-added-fire-damage', 'summon-zombie-slamming']) {
    assert.match(gemIcon(id), /poe-icon-gem/, id);
  }
});

// Restored 3.19 gems recaptured with their own real art
// (2026-12-31): Onslaught Support must not reuse Momentum's icon
// (the Wiki file moved with the 3.21 rename; the pre-rename boot
// art comes from the file archive) and Vaal Ancestral Warchief
// must not reuse the base gem's gold totem (its own is red,
// PoEDB SlamTotemGemVaal).
test('restored 3.19 gems have their own icons, not stand-ins', () => {
  assert.ok(POE_ICONS_GEM['pob-support-onslaught']);
  assert.notEqual(POE_ICONS_GEM['pob-support-onslaught'],
    POE_ICONS_GEM['pob-support-momentum']);
  assert.ok(POE_ICONS_GEM['pob-vaal-ancestral-warchief']);
  assert.notEqual(POE_ICONS_GEM['pob-vaal-ancestral-warchief'],
    POE_ICONS_GEM['pob-ancestral-warchief']);
  assert.match(gemIcon('pob-support-onslaught'), /poe-icon-gem/);
  assert.match(gemIcon('pob-vaal-ancestral-warchief'), /poe-icon-gem/);
});

// 图标补图口径 (2026-12-31): PoEDB has the art, so every base —
// including unique-only bases (UNIQUE_BASES, e.g. Pearlescent Amulet)
// and each Two-Stone Ring variant — must carry its real icon, not the
// drawn fallback. Two-Stone Ring: user decision 2026-12-31, all three
// variants share the Fire/Cold (SapphireRuby) art.
test('every base and unique-only base has its real icon', () => {
  // ITEM_BASE_EXTRA hand-added droppable bases (extra/ring/Gold Ring,
  // extra/amulet/Gold Amulet, ...) were missing from the fetch list:
  // their pob/* twins had icons but the extra/* ids rendered fallback.
  const missing = [...ITEM_BASES, ...UNIQUE_BASES, ...ITEM_BASE_EXTRA]
    .filter(b => !POE_ICONS_BASE[b.id]).map(b => b.english);
  assert.deepEqual(missing, []);
  assert.equal(POE_ICON_COVERAGE.base.ok, POE_ICON_COVERAGE.base.total);
  assert.equal(POE_ICON_COVERAGE.base.total,
    ITEM_BASES.length + UNIQUE_BASES.length + ITEM_BASE_EXTRA.length);
  const byEnglish = new Map([...ITEM_BASES, ...UNIQUE_BASES].map(b => [b.english, b.id]));
  const twoStone = ['Two-Stone Ring', 'Two-Stone Ring (Cold/Lightning)',
    'Two-Stone Ring (Fire/Cold)'].map(en => POE_ICONS_BASE[byEnglish.get(en)]);
  assert.ok(twoStone.every(Boolean), '双玉三变体都要有图');
  assert.equal(new Set(twoStone).size, 1, '双玉三变体统一用火冰图');
  assert.equal(twoStone[0], POE_ICONS_BASE[byEnglish.get('Two-Stone Ring (Fire/Cold)')]);
  assert.ok(POE_ICONS_BASE[byEnglish.get('Pearlescent Amulet')], '珠光护身符要有图');
  assert.ok(POE_ICONS_BASE['extra/ring/Gold Ring'], '金光戒指要有图');
  assert.ok(POE_ICONS_BASE['extra/amulet/Gold Amulet'], '金光护身符要有图');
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
  // Loot relic strip is 60px tall; a tall weapon icon must not exceed it.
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
  assert.match(css, /\.gem-disc-level\{position:absolute/);
});

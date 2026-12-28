import assert from 'node:assert/strict';
import test from 'node:test';
import {POB_UNIQUES, pobUniqueLines, uniqueDisplayName} from '../src/items/pob-uniques.mjs';
import {pobMod, pobModText} from '../src/items/pob-mods.mjs';
import {POB_MOD_ROWS, POB_VEILED_ROWS, POB_BENCH_ROWS} from '../src/data/pob-mod-data.mjs';
import {modNameZh, englishNameZh} from '../src/items/equipment-text.mjs';
import {requirementMetaHtml} from '../src/ui/gem-display.mjs';
import {UNIQUE_FLASK_DEFS} from '../src/data/unique-flask-data.mjs';
import {UNIQUE_JEWEL_DEFS} from '../src/data/unique-jewel-data.mjs';

const english = text => /[A-Za-z]{2,}/.test(text || '');

test('unique equipment names and lines display in Chinese', () => {
  for (const def of POB_UNIQUES) {
    assert.ok(!english(uniqueDisplayName(def)), `${def.english} 名称仍英文`);
    const item = {uniqueId: def.id,
      uniqueValues: def.lines.map(line => line.ranges.map(r => (r.min + r.max) / 2))};
    for (const line of pobUniqueLines(item)) {
      assert.ok(!english(line.text), `${def.english} 词条仍英文: ${line.text}`);
    }
  }
});

test('modifier names and unsettled modifier text display in Chinese', () => {
  const ids = new Set();
  for (const rows of [POB_MOD_ROWS, POB_VEILED_ROWS, POB_BENCH_ROWS]) {
    for (const row of rows) ids.add(row[0]);
  }
  for (const id of ids) {
    const def = pobMod(id);
    if (!def) continue;
    assert.ok(!english(modNameZh(def.name)), `${id} 词缀名仍英文: ${def.name}`);
    const affix = {id, values: def.ranges.map(r => (r.min + r.max) / 2)};
    assert.ok(!english(pobModText(affix)), `${id} 词缀文本仍英文: ${pobModText(affix)}`);
  }
});

test('unique flask and jewel names display in Chinese', () => {
  for (const def of [...UNIQUE_FLASK_DEFS, ...UNIQUE_JEWEL_DEFS]) {
    assert.ok(!english(englishNameZh(def.name)), `${def.name} 名称仍英文`);
  }
});

test('gem requirement renders as one line with unmet entries red', () => {
  const model = {requirements: {level: 12, strength: 0, dexterity: 21, intelligence: 14},
    metaLines: ['耗魔 8']};
  const html = requirementMetaHtml(model,
    {level: 9, strength: 50, dexterity: 30, intelligence: 30}, String);
  assert.match(html, /plate-requirements">需求：<span class="req-unmet">等级 12<\/span> · <span class="">敏捷 21<\/span> · <span class="">智慧 14<\/span><\/div>/);
  assert.match(html, /gem-card-note">耗魔 8<\/div>/);
});

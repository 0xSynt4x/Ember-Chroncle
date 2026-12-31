import test from 'node:test';
import assert from 'node:assert/strict';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {GEM_DEFINITIONS} from '../src/skills/gem-instances.mjs';
import {ACTIVE_GEM_DESC_ZH} from '../src/data/active-gem-desc-zh.mjs';

// 2026-12-31 user decision: the 163 bulk-wired active gems get hand-written
// real Chinese descriptions instead of tag-string placeholders.
test('165 bulk active gems carry hand-written Chinese descriptions', () => {
  const entries = Object.entries(ACTIVE_GEM_DESC_ZH);
  assert.equal(entries.length, 165); // +General's Cry/Devouring Totem 2026-12-31
  for (const [id, description] of entries) {
    assert.ok(description.length >= 20, `${id} description too short`);
    assert.doesNotMatch(description, /[A-Za-z]{3,}/, `${id} description has English`);
    assert.equal(SKILLS.find(skill => skill.id === id)?.description, description, id);
    assert.equal(GEM_DEFINITIONS[id]?.description, description, id);
  }
});

test('no active skill keeps a tag-string placeholder description', () => {
  const placeholders = SKILLS.filter(skill => String(skill.description).startsWith('主动技能：'));
  assert.deepEqual(placeholders.map(skill => skill.id), []);
});

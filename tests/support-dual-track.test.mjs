import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {HAND_AUTHORED_SUPPORT_IDS} from '../src/core/systems.mjs';
import {ONSLAUGHT_SUPPORT_ID} from '../src/skills/restored-319-gems.mjs';

// The hand-authored support switch and the exclusion list for the PoB
// source-effect track are one declaration. Drift either way is a bug:
// a case without a list entry double-counts through the PoB track, a
// list entry without a case suppresses the PoB track with no
// hand-authored effect replacing it.
test('hand-authored support switch cases match the exclusion list', () => {
  const source = readFileSync(new URL('../src/core/systems.mjs', import.meta.url), 'utf8');
  const start = source.indexOf('switch(id){');
  const end = source.indexOf('sourceSkillDefinition?.support', start);
  assert.ok(start >= 0 && end > start, 'support switch located');
  const segment = source.slice(start, end);
  const cases = [...segment.matchAll(/case (?:'([^']+)'|(ONSLAUGHT_SUPPORT_ID)):/g)]
    .map(match => match[1] || ONSLAUGHT_SUPPORT_ID);
  assert.equal(new Set(cases).size, cases.length, 'no duplicate switch cases');
  assert.deepEqual([...cases].sort(), [...HAND_AUTHORED_SUPPORT_IDS].sort());
});

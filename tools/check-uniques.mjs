// Fast unique-item verification: coverage + equip every unique and compute
// stats. Seconds, not the hour-long full suite.
import {POB_UNIQUES} from '../src/data/pob-unique-data.mjs';
import {uniqueLineStats} from '../src/items/unique-effects.mjs';
import {ascLineStats} from '../src/game/ascendancy-effects.mjs';
import {createGame, getStats, generateItem} from '../src/core/engine.mjs';
let total = 0, mapped = 0, cut = 0, flavour = 0; const missing = [];
for (const u of POB_UNIQUES) for (const l of u.lines) {
  total++;
  if (l.mapped) { mapped++; continue; }
  let text = l.text;
  for (const r of l.ranges) text = text.replace(/\([\d.]+-[\d.]+\)/, String((r.min + r.max) / 2));
  const r = uniqueLineStats(text) || ascLineStats(text);
  if (r?.cut) cut++;
  else if (r?.flavour) flavour++;
  else if (r) mapped++;
  else missing.push(u.name + ' :: ' + text);
}
console.log(`lines ${total} mapped ${mapped} cut ${cut} flavour ${flavour} missing ${missing.length}`);
const s = createGame('ranger', 1); s.level = 80;
let ok = 0, fail = 0;
for (const u of POB_UNIQUES) {
  try {
    const item = generateItem(() => .5, 80, 'unique', u.slot === 'ring' ? 'ring1' : u.slot, u.weaponType, u.id);
    const slot = u.slot === 'ring' ? 'ring1' : u.slot;
    const prev = s.equipment[slot];
    s.equipment[slot] = item;
    const stats = getStats(s);
    if (!Number.isFinite(stats.dps) || !Number.isFinite(stats.maxHp)) throw new Error('non-finite stats');
    s.equipment[slot] = prev;
    ok++;
  } catch (e) { fail++; if (fail <= 5) console.log('FAIL', u.name, e.message); }
}
console.log(`equip-all uniques ok ${ok} fail ${fail}`);
if (missing.length) console.log(missing.slice(0, 20).join('\n'));

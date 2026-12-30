// Shared equipped-unique line scanning (循环优化第 1 批抽公用):
// unique-states, unique-systems and unique-conversion-ailments each
// carried an identical copy of equipped/findLines/has/rolled/sumRolled.
// Entries carry the union of the fields the three copies produced
// ({slot, item, def, index, text, match, values}); consumers only read
// fields, so the extra fields are inert.
import {pobUniqueDefinition, mirroredEquipment} from '../items/pob-uniques.mjs';

export function equippedUniques(s) {
  return Object.entries(mirroredEquipment(s))
    .filter(([, item]) => item)
    .map(([slot, item]) => ({slot, item, def: pobUniqueDefinition(item)}))
    .filter(entry => entry.def);
}

// All equipped lines matching a pattern:
// [{slot, item, def, index, text, match, values}]
export function findUniqueLines(s, pattern) {
  const out = [];
  for (const {slot, item, def} of equippedUniques(s)) {
    def.lines.forEach((line, index) => {
      const match = line.text.match(pattern);
      if (match) out.push({slot, item, def, index, text: line.text, match,
        values: item.uniqueValues?.[index] ?? []});
    });
  }
  return out;
}

export const hasUniqueLine = (s, pattern) =>
  findUniqueLines(s, pattern).length > 0;

// Rolled value of a "(a-b)" capture: uniqueValues carries the roll;
// fall back to the range midpoint when no roll is recorded.
export function rolledUniqueValue(entry, captureIndex = 1, valueIndex = 0) {
  const value = entry?.values?.[valueIndex];
  if (Number.isFinite(value)) return value;
  const capture = entry?.match?.[captureIndex] ?? '';
  const range = String(capture).match(/^(-?[\d.]+)-(-?[\d.]+)$/);
  if (range) return (Number(range[1]) + Number(range[2])) / 2;
  return Number(capture) || 0;
}

export const sumRolledUnique = (s, pattern, captureIndex = 1, valueIndex = 0) =>
  findUniqueLines(s, pattern)
    .reduce((sum, entry) => sum + rolledUniqueValue(entry, captureIndex, valueIndex), 0);

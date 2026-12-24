import {pobMod, pobModsForItem, makePobMod} from './pob-mods.mjs';
import {groupsUsedByAffixes, conflictsWithGroups} from './affix-groups.mjs';
import {random} from '../core/systems.mjs';

export const modDefinition = pobMod;
export const sourceMod = pobMod;
export const affixes = item => [...item.prefixes, ...item.suffixes];
export const usedAffixGroups = list => groupsUsedByAffixes(list, a => pobMod(a.id) || a);

export function rollAffix(s, item, pool, used = new Set()) {
  const choices = pool.filter(d => !conflictsWithGroups(d, used));
  if (!choices.length) return null;
  let roll = random(s) * choices.reduce((sum, d) => sum + d.weight, 0);
  const def = choices.find(d => (roll -= d.weight) < 0) || choices.at(-1);
  return makePobMod(item, def.id, () => random(s));
}

export function influenceOptions(item, influence) {
  const target = {...item, influences:[influence]};
  return pobModsForItem(target, undefined, usedAffixGroups(affixes(item)))
    .filter(d => d.influence === influence && item[d.side].length < 3);
}

// Only a requested guaranteed source is reserved. A normal chaos reroll keeps
// influence tags on the base and draws from the full weighted pool.
export function rareSourceOptions(item, requiredSource) {
  const fixed = affixes(item).filter(a => a.fractured);
  const used = usedAffixGroups(fixed);
  if (requiredSource && conflictsWithGroups(requiredSource, used)) return [];
  return [requiredSource ? [requiredSource] : []];
}

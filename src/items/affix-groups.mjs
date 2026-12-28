// An unrevealed veiled modifier is unknown: it occupies its affix slot but
// its stored group is not real yet, so it neither blocks other modifiers
// (crafting a group first blocks it from the unveil offer instead) nor
// conflicts with them.
export const isUnrevealedVeiled = affix =>
  affix?.artisan === 'veiled' && affix.unveiled !== true;

export function modifierGroups(def){
  return [...new Set([def?.group,...(def?.modifierGroups||[])].filter(group=>typeof group==='string'&&group.length))];
}

export function groupsUsedByAffixes(affixes,resolve=affix=>affix){
  return new Set(affixes.filter(affix=>!isUnrevealedVeiled(affix))
    .flatMap(affix=>modifierGroups(resolve(affix)||affix)));
}

export function conflictsWithGroups(def,groups){
  return modifierGroups(def).some(group=>groups.has(group));
}

export function conflictsWithAffixes(def,affixes,resolve=affix=>affix){
  const groups=groupsUsedByAffixes(affixes,resolve);
  return conflictsWithGroups(def,groups);
}

export function affixesHaveGroupConflict(affixes,resolve=affix=>affix){
  const used=new Set();
  for(const affix of affixes){
    if(isUnrevealedVeiled(affix))continue;
    for(const group of modifierGroups(resolve(affix)||affix)){
      if(used.has(group))return true;
      used.add(group);
    }
  }
  return false;
}

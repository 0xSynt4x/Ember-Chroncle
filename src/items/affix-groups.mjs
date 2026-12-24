export function modifierGroups(def){
  return [...new Set([def?.group,...(def?.modifierGroups||[])].filter(group=>typeof group==='string'&&group.length))];
}

export function groupsUsedByAffixes(affixes,resolve=affix=>affix){
  return new Set(affixes.flatMap(affix=>modifierGroups(resolve(affix)||affix)));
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
    for(const group of modifierGroups(resolve(affix)||affix)){
      if(used.has(group))return true;
      used.add(group);
    }
  }
  return false;
}

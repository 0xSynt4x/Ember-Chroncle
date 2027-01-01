import {random} from '../core/systems.mjs';
import {affixes,usedAffixGroups} from './source-mods.mjs';
import {isPobRestrictionAffix,makePobMod,rollPobMod} from './pob-mods.mjs';
import {rollMagicAffixCount,rollRareAffixCount} from './generation-shape.mjs';

// Reforge only the unprotected side. Reserved sources (veiled chaos)
// roll before the total count, preserving the existing RNG order.
export function reforgeUnlockedAffixes(s,item,locked,rarity,
  {requiredSource=null,preserveRestrictions=false}={}) {
  const other=locked==='prefixes'?'suffixes':'prefixes';
  item[other]=item[other].filter(a=>a.fractured
    ||preserveRestrictions&&isPobRestrictionAffix(a));
  if(requiredSource)item[other].push(makePobMod(item,requiredSource.id,()=>random(s)));
  const cap=rarity==='magic'?1:3;
  const total=(rarity==='magic'?rollMagicAffixCount:rollRareAffixCount)(()=>random(s));
  const want=Math.max(0,Math.min(cap,total-item[locked].length));
  while(item[other].length<want){
    const affix=rollPobMod(item,other,()=>random(s),usedAffixGroups(affixes(item)));
    if(!affix)break;
    item[other].push(affix);
  }
  item.rarity=rarity;
}

import {GEM_319_CATALOG,GEM_319_SOURCE} from '../src/data/gem-319-catalog.mjs';
import {GEM_DEFINITIONS,isGemAcquireable} from '../src/skills/gem-instances.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {ANCESTRAL_TOTEMS} from '../src/skills/ancestral-totems.mjs';
import {classifyGemScope} from '../src/skills/gem-scope.mjs';
import {shopCatalog} from '../src/items/shop.mjs';
import {gem319Name,gem319Key} from './gem-319-identity.mjs';
export {gem319Name,gem319Key} from './gem-319-identity.mjs';

export const gem319ByKey=new Map(GEM_319_CATALOG.map(row=>[
  gem319Key(row.name,row.tags.includes('support')),row]));
const definitions=Object.entries(GEM_DEFINITIONS).map(([id,gem])=>{
  const data=GEM_LEVEL_DATA[id]??GEM_LEVEL_DATA[gem.id];
  const name=ANCESTRAL_TOTEMS[id]?.englishName||ANCESTRAL_TOTEMS[gem.id]?.englishName
    ||data?.sourceGem?.name||gem.englishName||gem.name;
  const support=data?.sourceSkillDefinition?.support
    ??Boolean(data?.sourceGem?.tags?.includes('support')||gem.roles?.includes('support')
      ||gem.category==='support');
  return {id,name,support,key:gem319Key(name,support)};
});
// Keep unmatched sealed/newer definitions visible, and separately fail any
// acquirable definition that cannot be accounted for by a 3.19 source gem.
export const gem319Unknown=definitions.filter(gem=>!gem319ByKey.has(gem.key))
  .map(gem=>({...gem,acquirable:isGemAcquireable(gem.id)}));
const shopIds=new Set(shopCatalog().map(gem=>gem.id));
export const gem319Rows=GEM_319_CATALOG.map(source=>{
  const support=source.tags.includes('support');
  const key=gem319Key(source.name,support);
  const candidates=definitions.filter(gem=>gem.key===key);
  const scope=classifyGemScope(source);
  // The three old counterattacks are explicitly discarded. Cyclone is an
  // approved exception to discarding movement skills (docs/边界.md).
  const inBoundary=(scope.completionStatus==='in-scope'||source.name==='Cyclone')
    &&!['Vengeance','Riposte','Reckoning'].includes(source.name);
  const acquired=candidates.filter(gem=>isGemAcquireable(gem.id));
  return {...source,key,support,inBoundary,reason:inBoundary?null:scope.completionReason==='current-phase'
    ?'retaliation-discarded':scope.completionReason,
    projectIds:candidates.map(gem=>gem.id).sort(),
    acquisitionIds:acquired.map(gem=>gem.id).sort(),
    shopIds:acquired.filter(gem=>shopIds.has(gem.id)).map(gem=>gem.id).sort()};
});
export const gem319Summary={source:GEM_319_SOURCE,
  historicalBoundary:424,
  // Counts are per physical source gem, never alias ids or newer catalog rows.
  computedBoundary:gem319Rows.filter(r=>r.inBoundary).length,
  actualAcquirable:gem319Rows.filter(r=>r.acquisitionIds.length).length,
  actualShop:gem319Rows.filter(r=>r.shopIds.length).length,
  missing:gem319Rows.filter(r=>r.inBoundary&&!r.acquisitionIds.length).map(r=>r.name),
  outsideBoundary:gem319Rows.filter(r=>!r.inBoundary&&r.acquisitionIds.length).map(r=>r.name),
  unmappedAcquirable:gem319Unknown.filter(gem=>gem.acquirable),
};

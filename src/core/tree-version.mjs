// Current 3.19 passive-tree fingerprint. Historical allocations are rejected,
// never refunded or migrated on load.
import {TREE_NODES} from './talent-tree.mjs';
import {ASCENDANCY_TREES} from '../data/ascendancy-data.mjs';
import {MASTERY_TYPES} from '../data/pob-mastery-data.mjs';

// Fingerprint of everything an allocation can reference. FNV-1a over
// node ids, ascendancy node ids and mastery effect ids.
export function currentTreeVersion(){
  const parts=[...TREE_NODES.map(n=>n.id),
    ...Object.values(ASCENDANCY_TREES).flatMap(tree=>tree.map(n=>n.id)),
    ...Object.values(MASTERY_TYPES).flatMap(t=>t.effects.map(e=>e.effect))];
  let hash=0x811c9dc5;
  const text=parts.join(',');
  for(let i=0;i<text.length;i++){
    hash^=text.charCodeAt(i);
    hash=Math.imul(hash,0x01000193);
  }
  return `3.19:${(hash>>>0).toString(16)}`;
}
export const TREE_VERSION=currentTreeVersion();

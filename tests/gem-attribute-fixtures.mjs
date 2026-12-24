import {makePobMod} from '../src/items/pob-mods.mjs';
import {equipTestAttributes} from './support-fixtures.mjs';

// Three legal rare jewellery pieces cover every level-20 gem requirement,
// including the pure-attribute gems that need 155 of one attribute.
export function equipGemAttributes(s,tier=9){
  equipTestAttributes(s);
  for(const slot of ['ring1','ring2','amulet']){
    const item=s.equipment[slot];
    item.suffixes=['Strength','Dexterity','Intelligence'].map(name=>name+tier).map(id=>{
      const mod=makePobMod(item,id,()=>.99999);
      if(!mod)throw new Error(`Test attribute modifier unavailable: ${id} on ${item.baseName}`);
      return mod;
    });
  }
  return s;
}

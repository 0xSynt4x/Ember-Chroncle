// Explicit, well-equipped fixtures for crafting/progression regression tests.
// New-game assertions use engine.createGame directly in builds.test.mjs.
import {createGame,generateItem,compatibleHands} from '../src/core/engine.mjs';
import {applyBase,basesFor} from '../src/items/item-bases.mjs';
import {SLOTS} from '../src/core/data.mjs';
export function createTestGame(classId='ranger',seed=42){
  const s=createGame(classId,seed);
  for(const {id} of SLOTS)if(!s.equipment[id])s.equipment[id]=generateItem(s,1,'normal',id);
  const {weapon,offhand}=s.equipment;
  if(!compatibleHands(weapon,offhand)){
    const type=weapon.weaponType==='bow'?'Quiver':'Shield';
    const base=basesFor('offhand').find(b=>b.type===type);
    offhand.name=base.name;
    applyBase(offhand,base,()=>.5);
  }
  for(let i=0;i<9;i++)s.inventory.push(generateItem(s,1,i<3?'rare':i<7?'magic':'normal',SLOTS[i].id,i===0?s.equipment.weapon.weaponType:undefined));
  s.gold=240;
  Object.assign(s.currency,{transmute:8,alteration:10,augment:5,regal:1,alchemy:5,chaos:4,scour:5,whetstone:4,armourer:4});
  return s;
}

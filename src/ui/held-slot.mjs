// Independent cursor/held slot transaction (2026-12-30 B root fix).
// Picking up removes the entity from its origin container immediately;
// it exists only in the held slot until drop commits or cancel restores.
// The UI stages it back into a container only for the synchronous data
// action that commits the drop, then clears or re-holds the swap piece.
import {settleItem,allEquipment,locateItem,removeItem} from '../items/grid-layout.mjs';

const removeById=(list,id)=>{
  if(!Array.isArray(list))return null;
  const index=list.findIndex(item=>item?.id===id);
  return index<0?null:{item:list.splice(index,1)[0],index};
};
export function beginHeld(state,source){
  if(!state||!source?.id)return null;
  if(source.kind==='gem'){
    const instance=state.gemInstances?.[source.id]||state.sharedGemInstances?.[source.id];
    if(!instance)return null;
    if(source.from==='socket'){
      const item=allEquipment(state).find(candidate=>candidate.id===source.itemId);
      const index=Number(source.index);
      if(!item||item.sockets?.gemIds?.[index]!==source.id)return null;
      item.sockets.gemIds[index]=null;
      return {kind:'gem',id:source.id,item:instance,
        origin:{type:'socket',itemId:item.id,slot:source.slot,index}};
    }
    // Warehouse gems live in the instance table; exclusivity is the
    // held slot itself (no socket may reference it while held).
    const socketed=allEquipment(state).some(item=>
      (item.sockets?.gemIds||[]).includes(source.id));
    if(socketed)return null;
    return {kind:'gem',id:source.id,item:instance,origin:{type:'warehouse'}};
  }
  if(source.kind==='map'){
    const found=removeById(state.maps,source.id);
    return found?{kind:'map',id:source.id,item:found.item,
      origin:{type:'map-bag',index:found.index}}:null;
  }
  if(source.kind==='flask'){
    const slotIndex=(state.flasks||[]).findIndex(slot=>slot.flask?.id===source.id);
    if(slotIndex>=0){
      const slot=state.flasks[slotIndex],config={...slot},item=slot.flask;
      Object.assign(slot,{flask:null,charges:0,activeUntil:0,tinctureActive:false,
        manaBurn:0,cooldownUntil:0,lingerUntil:0,manaRate:0,lifeRate:0,
        lifeRateUntil:0,manaRateUntil:0,endEffect:null,curseAura:null});
      return {kind:'flask',id:source.id,item,
        origin:{type:'flask',slot:slotIndex,config,pos:item.pos?{...item.pos}:null}};
    }
    const found=removeById(state.flaskBag,source.id);
    return found?{kind:'flask',id:source.id,item:found.item,
      origin:{type:'bag',index:found.index,pos:found.item.pos?{...found.item.pos}:null}}:null;
  }
  const equipSlot=locateItem(state,source.id,{containers:['equip']})?.slot;
  if(equipSlot){
    const item=state.equipment[equipSlot];
    state.equipment[equipSlot]=null;
    return {kind:'item',id:source.id,item,
      origin:{type:'equip',slot:equipSlot,pos:item.pos?{...item.pos}:null}};
  }
  for(const [type,list] of [['bag',state.inventory],['stash',state.stash]]){
    const found=removeById(list,source.id);
    if(found)return {kind:'item',id:source.id,item:found.item,
      origin:{type,index:found.index,pos:found.item.pos?{...found.item.pos}:null}};
  }
  return null;
}

export function restoreHeld(state,held){
  if(!state||!held)return false;
  const {kind,item,origin}=held;
  if(kind==='gem'){
    if(origin.type==='socket'){
      const target=allEquipment(state).find(candidate=>candidate.id===origin.itemId);
      if(target&&!target.sockets.gemIds[origin.index]){
        target.sockets.gemIds[origin.index]=held.id;return true;
      }
    }
    return true; // warehouse instance table already owns it
  }
  if(kind==='map'){
    state.maps??=[];
    if(!state.maps.some(map=>map.id===held.id))
      state.maps.splice(Math.min(origin.index,state.maps.length),0,item);
    return true;
  }
  if(kind==='flask'){
    if(origin.type==='flask'&&state.flasks?.[origin.slot]
      &&!state.flasks[origin.slot].flask){
      Object.assign(state.flasks[origin.slot],origin.config);return true;
    }
    state.flaskBag??=[];
    if(!state.flaskBag.some(flask=>flask.id===held.id)){
      if(origin.pos)item.pos={...origin.pos};
      state.flaskBag.splice(Math.min(origin.index??state.flaskBag.length,
        state.flaskBag.length),0,item);
      settleItem(state,'bag',item);
    }
    return true;
  }
  if(origin.type==='equip'&&!state.equipment[origin.slot]){
    state.equipment[origin.slot]=item;return true;
  }
  const container=origin.type==='stash'?'stash':'bag';
  const list=container==='stash'?(state.stash??=[]):(state.inventory??=[]);
  if(!list.some(candidate=>candidate.id===held.id)){
    if(origin.pos)item.pos={...origin.pos};
    list.splice(Math.min(origin.index??list.length,list.length),0,item);
    settleItem(state,container,item);
  }
  return true;
}

// Stage into the container existing data actions expect, only for the
// synchronous commit. unstageHeld removes it again on failure.
export function stageHeld(state,held){
  if(!held)return;
  // Socket actions need the original reference to compute the complete
  // change (including swaps and removal of active sources). Pickup has
  // only detached it for the cursor; restore it for the synchronous action.
  if(held.kind==='gem'){restoreHeld(state,held);return;}
  const list=held.kind==='flask'?(state.flaskBag??=[])
    :held.kind==='map'?(state.maps??=[]):(state.inventory??=[]);
  if(!list.some(item=>item.id===held.id))list.push(held.item);
}
export function unstageHeld(state,held){
  if(!held)return;
  if(held.kind==='gem'){
    if(held.origin.type==='socket'){
      const item=allEquipment(state).find(candidate=>candidate.id===held.origin.itemId);
      if(item?.sockets?.gemIds?.[held.origin.index]===held.id)
        item.sockets.gemIds[held.origin.index]=null;
    }
    return;
  }
  removeById(state.maps,held.id);
  removeItem(state,held.id);
}

// Save-time guard: one physical entity, one container. Later copies of
// the same object/id are removed (first occurrence wins), so a rapid
// click race can never persist as a duplicated item.
export function repairDuplicateEntities(state){
  if(!state)return 0;
  const seen=new Set();let removed=0;
  const sweep=list=>{
    if(!Array.isArray(list))return;
    for(let i=list.length-1;i>=0;i--){
      const item=list[i];if(!item?.id)continue;
      if(seen.has(item.id)){list.splice(i,1);removed++;}
      else seen.add(item.id);
    }
  };
  for(const slot of Object.keys(state.equipment||{})){
    const item=state.equipment[slot];
    if(item?.id&&seen.has(item.id)){state.equipment[slot]=null;removed++;}
    else if(item?.id)seen.add(item.id);
  }
  sweep(state.inventory);sweep(state.stash);sweep(state.flaskBag);sweep(state.maps);
  for(const slot of state.flasks||[]){
    if(slot.flask?.id&&seen.has(slot.flask.id)){slot.flask=null;removed++;}
    else if(slot.flask?.id)seen.add(slot.flask.id);
  }
  return removed;
}

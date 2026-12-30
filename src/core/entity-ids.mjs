// Global entity identity.
//
// Every transferable/persistent entity (equipment, flask, gem, jewel, map,
// league beast/organ/imprint and log entry) carries an id that is unique
// across characters, not merely inside one save.  New entities use
// `<prefix>-<character namespace>-<sequence>`; the namespace is a UUID minted
// once per character, so two characters can never mint the same id, while a
// structured clone of one character stays deterministic (offline simulation
// must reproduce the online run).  Entities created without a character state
// fall back to a fresh UUID.  Legacy saves used per-character sequence ids
// (`gem-2` on every character) which collided in the shared stash;
// repairEntityIds() rewrites those in place and re-points every reference.

const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GLOBAL_ID_RE=/^(?:item|gem|flask|jewel|map|beast|organ|imprint|expedition|log)-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:-\d+)?$/i;

export function randomUuid(){
  if(globalThis.crypto?.randomUUID)return globalThis.crypto.randomUUID();
  const bytes=new Uint8Array(16);
  if(globalThis.crypto?.getRandomValues)globalThis.crypto.getRandomValues(bytes);
  else for(let i=0;i<16;i++)bytes[i]=Math.floor(Math.random()*256);
  bytes[6]=(bytes[6]&0x0f)|0x40;bytes[8]=(bytes[8]&0x3f)|0x80;
  const hex=[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
export function isEntityNamespace(value){return typeof value==='string'&&UUID_RE.test(value);}
export function isGlobalEntityId(value){return typeof value==='string'&&GLOBAL_ID_RE.test(value);}
export function freshEntityId(prefix){return `${prefix}-${randomUuid()}`;}

export function ensureEntityNamespace(state){
  if(!state||typeof state!=='object')return null;
  if(!isEntityNamespace(state.entityNamespace))state.entityNamespace=randomUuid();
  if(!Number.isSafeInteger(state.sequence)||state.sequence<0)state.sequence=0;
  return state.entityNamespace;
}

// Allocate the next globally unique id for a character state.  `taken` lets a
// caller that can see other containers (shared stash) skip ids already in use.
export function allocateEntityId(state,prefix,taken=null){
  if(!state||typeof state!=='object'||!('sequence' in state||'entityNamespace' in state||'equipment' in state))
    return freshEntityId(prefix);
  const namespace=ensureEntityNamespace(state);
  let id;
  do{
    state.sequence=(Number.isSafeInteger(state.sequence)?state.sequence:0)+1;
    id=`${prefix}-${namespace}-${state.sequence}`;
  }while(taken?.has?.(id));
  return id;
}

const isObject=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const asArray=value=>Array.isArray(value)?value:[];

// Collect every persistent entity in identity-priority order: shared-stash
// entities first (their identity is canonical for every character), then the
// character's own.  The same object reachable twice (runtime aliases) is
// collected once.
function collectEntities(state){
  const entities=[],seenObjects=new Set();
  const add=(kind,prefix,object,shared=false,table=null)=>{
    if(!isObject(object)||seenObjects.has(object))return;
    seenObjects.add(object);
    entities.push({kind,prefix,object,shared,table});
  };
  for(const item of asArray(state.stash))add('item','item',item,true);
  if(isObject(state.sharedGemInstances))
    for(const gem of Object.values(state.sharedGemInstances))add('gem','gem',gem,true,'sharedGemInstances');
  const league=isObject(state.league)?state.league:{};
  for(const beast of asArray(league.beasts))add('beast','beast',beast,true);
  for(const part of asArray(league.metamorphParts))add('organ','organ',part,true);
  for(const imprint of asArray(league.imprints))add('imprint','imprint',imprint,true);
  if(isObject(state.equipment))for(const item of Object.values(state.equipment))add('item','item',item);
  for(const item of asArray(state.inventory))add('item','item',item);
  for(const flask of asArray(state.flaskBag))add('flask','flask',flask);
  for(const slot of asArray(state.flasks))add('flask','flask',slot?.flask);
  if(isObject(state.gemInstances))
    for(const gem of Object.values(state.gemInstances))add('gem','gem',gem,false,'gemInstances');
  for(const jewel of asArray(state.jewelBag))add('jewel','jewel',jewel);
  for(const map of asArray(state.maps))add('map','map',map);
  add('map','map',state.activeMap?.item);
  for(const entry of asArray(state.log))add('log','log',entry);
  return entities;
}

export function entityIdsInState(state){
  return collectEntities(state).map(entity=>entity.object.id).filter(id=>typeof id==='string');
}

function allItems(state){
  const items=[];
  for(const item of asArray(state.stash))if(isObject(item))items.push({item,shared:true});
  if(isObject(state.equipment))for(const item of Object.values(state.equipment))if(isObject(item))items.push({item,shared:false});
  for(const item of asArray(state.inventory))if(isObject(item))items.push({item,shared:false});
  return items;
}

// Reference setters grouped by the id they point at, so a rename can re-point
// exactly the references that belong to the renamed entity.  Duplicate
// entities sharing one legacy id claim references in collection order: the
// first entity keeps the id and the first reference, the next renamed entity
// takes the next reference, and so on.
function collectReferences(state){
  const refs={gem:new Map(),jewel:new Map(),organ:new Map(),item:new Map()};
  const push=(kind,id,ref)=>{
    if(typeof id!=='string')return;
    if(!refs[kind].has(id))refs[kind].set(id,[]);
    refs[kind].get(id).push(ref);
  };
  for(const {item,shared} of allItems(state)){
    const gemIds=item.sockets?.gemIds;
    if(Array.isArray(gemIds))gemIds.forEach((id,index)=>push('gem',id,{shared,set:value=>{gemIds[index]=value;}}));
    const abyss=item.abyssJewels;
    if(Array.isArray(abyss))abyss.forEach((id,index)=>push('jewel',id,{shared,set:value=>{abyss[index]=value;}}));
  }
  if(isObject(state.jewels))for(const [slot,id] of Object.entries(state.jewels))
    push('jewel',id,{shared:false,set:value=>{state.jewels[slot]=value;}});
  const partIds=state.league?.metamorph?.partIds;
  if(Array.isArray(partIds))partIds.forEach((id,index)=>push('organ',id,{shared:true,set:value=>{partIds[index]=value;}}));
  for(const imprint of asArray(state.league?.imprints))if(isObject(imprint))
    push('item',imprint.itemId,{shared:true,imprint,set:value=>{imprint.itemId=value;if(isObject(imprint.item))imprint.item.id=value;}});
  return refs;
}

function renameKeyed(table,oldId,newId,object){
  if(!isObject(table))return;
  if(table[oldId]===object)delete table[oldId];
  table[newId]=object;
}

function renameOwnGemState(state,oldId,newId){
  const rekey=table=>{
    if(!isObject(table)||!Object.hasOwn(table,oldId))return;
    if(!Object.hasOwn(table,newId))table[newId]=table[oldId];
    delete table[oldId];
  };
  rekey(state.gemRuntime);
  rekey(state.pobActiveSkillState);
  if(state.activeGemInstanceId===oldId)state.activeGemInstanceId=newId;
  if(state.vaalCastInstanceId===oldId)state.vaalCastInstanceId=newId;
  for(const instance of asArray(state.deployments?.instances))
    if(isObject(instance)&&instance.sourceId===oldId)instance.sourceId=newId;
  const enemy=state.enemy;
  if(isObject(enemy)){
    for(const timer of asArray(enemy.timers))if(isObject(timer)&&timer.instanceId===oldId)timer.instanceId=newId;
    for(const queued of asArray(enemy.queue))if(isObject(queued)&&queued.instanceId===oldId)queued.instanceId=newId;
    if(isObject(enemy.ailments))for(const [key,ailment] of Object.entries(enemy.ailments)){
      if(!isObject(ailment)||ailment.instanceId!==oldId)continue;
      ailment.instanceId=newId;
      if(typeof ailment.key==='string'&&ailment.key.startsWith(`${oldId}:`))
        ailment.key=`${newId}:${ailment.key.slice(oldId.length+1)}`;
      if(key.startsWith(`${oldId}:`)){
        const nextKey=`${newId}:${key.slice(oldId.length+1)}`;
        if(!Object.hasOwn(enemy.ailments,nextKey))enemy.ailments[nextKey]=ailment;
        delete enemy.ailments[key];
      }
    }
  }
  for(const unit of asArray(state.allies?.units))if(isObject(unit)){
    if(unit.grantSourceId===oldId)unit.grantSourceId=newId;
    if(isObject(unit.grantRecovery)&&Object.hasOwn(unit.grantRecovery,oldId)){
      if(!Object.hasOwn(unit.grantRecovery,newId))unit.grantRecovery[newId]=unit.grantRecovery[oldId];
      delete unit.grantRecovery[oldId];
    }
  }
  if(isObject(state.lastHit)){
    if(state.lastHit.mineSourceId===oldId)state.lastHit.mineSourceId=newId;
    if(state.lastHit.activeSourceId===oldId)state.lastHit.activeSourceId=newId;
  }
}

const stripIdentity=item=>{
  if(!isObject(item))return null;
  const {id,pos,drop,...rest}=item;
  return JSON.stringify(rest);
};

// Repair duplicate / legacy ids in place.  Shared entities keep their
// identity unless they collide with an earlier shared entity; the character's
// own legacy (non-global) ids are rewritten into the character namespace.
// References follow the entity they belonged to.  Returns the rename count.
export function repairEntityIds(state,{forceOwn=false}={}){
  if(!isObject(state))return 0;
  ensureEntityNamespace(state);
  const entities=collectEntities(state);
  const refs=collectReferences(state);
  const claimed={gem:new Map(),jewel:new Map(),organ:new Map(),item:new Map()};
  const claimReference=(kind,oldId,shared)=>{
    const list=refs[kind]?.get(oldId)||[];
    const key=`${shared?'shared':'own'}:${oldId}`;
    const index=claimed[kind].get(key)||0;
    claimed[kind].set(key,index+1);
    // Prefer a reference from the same side (shared stash vs own gear); fall
    // back to positional order across both sides.
    const sameSide=list.filter(ref=>ref.shared===shared);
    return sameSide[index]||list[index]||null;
  };
  const seen=new Set();
  let renames=0;
  for(const entity of entities){
    const oldId=entity.object.id;
    const valid=typeof oldId==='string'&&oldId.length>0;
    const duplicate=valid&&seen.has(oldId);
    const legacy=!entity.shared&&(forceOwn||!isGlobalEntityId(oldId));
    // Claim this occurrence's reference even when the id is kept, so a later
    // duplicate claims the next reference instead of stealing the first.
    const claimedRef=valid&&['gem','jewel','organ','item'].includes(entity.kind)
      ?claimReference(entity.kind,oldId,entity.shared):null;
    if(valid&&!duplicate&&!legacy){seen.add(oldId);continue;}
    const newId=allocateEntityId(state,entity.prefix,seen);
    entity.object.id=newId;
    seen.add(newId);
    renames++;
    if(entity.table)renameKeyed(state[entity.table],oldId,newId,entity.object);
    if(!valid)continue;
    if(entity.kind==='gem'){
      const ref=claimedRef;
      // A gem may be socketed once; every socket reference on the same side
      // that pointed at the legacy id belongs to this instance when it is
      // the only instance on that side.  Positional claiming above already
      // consumed this entity's reference; re-point it.
      ref?.set(newId);
      if(!entity.shared)renameOwnGemState(state,oldId,newId);
    }else if(entity.kind==='jewel'||entity.kind==='organ'){
      claimedRef?.set(newId);
    }else if(entity.kind==='item'){
      const list=refs.item.get(oldId)||[];
      const match=list.find(ref=>ref.imprint&&stripIdentity(ref.imprint.item)===stripIdentity(entity.object));
      (match||claimedRef)?.set(newId);
      if(state.leagueUi?.selectedItemId===oldId&&!duplicate)state.leagueUi.selectedItemId=newId;
    }
  }
  // Never reuse a sequence number already present in this namespace.
  const suffix=new RegExp(`-${state.entityNamespace}-(\\d+)$`);
  for(const id of seen){
    const match=suffix.exec(id);
    if(match)state.sequence=Math.max(state.sequence,Number(match[1]));
  }
  return renames;
}

// An imported copy of a character shares the original namespace; give the
// copy a fresh namespace and rewrite only its own entities.  Shared stash,
// shared gems and shared league entities keep their canonical identity.
export function renamespaceOwnEntities(state){
  if(!isObject(state))return 0;
  state.entityNamespace=randomUuid();
  return repairEntityIds(state,{forceOwn:true});
}

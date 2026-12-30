import {serializeGame,deserializeGame,validateCharacterState,validateSharedState} from './engine.mjs';
import {normalizeGemOwnership} from '../skills/gem-instances.mjs';
import {repairEntityIds,renamespaceOwnEntities,isEntityNamespace} from './entity-ids.mjs';

export const CHARACTER_KEY='ember-chronicle-characters-v2';
export const CHARACTER_SCHEMA=2;

const NAME_MAX_LENGTH=24;
const CONTROL_CHARACTERS=/\p{Cc}/u;

// 仓库页全角色通用（2026-12-30 拍板）：装备仓库 + 通货 + 赛季库存
// 名册层存一份，载入注入 state、保存写回；商店/配方/工艺台扣
// state.currency、赛季工艺扣 state.league，注入后自动扣共享账。
// 遭遇开关（disabledEncounters）是角色偏好，不共享；技能石/珠宝/
// 地图仍角色内。旧存档不迁移：名册无共享字段时从空开始，不从
// 各角色存档合并，角色存档里的副本载入时被共享覆盖。
export const LEAGUE_SHARED_FIELDS=['essences','oils','catalysts','lifeforce',
  'beasts','imprints','metamorphParts','metamorph','expeditionArtifacts',
  'expeditionCoins','expeditionStock','expeditionRerolls','materials'];
const emptyLeagueStock=()=>({essences:{},oils:{},catalysts:{},
  lifeforce:{wild:0,vivid:0,primal:0},beasts:[],imprints:[],
  metamorphParts:[],metamorph:null,expeditionArtifacts:{},
  expeditionCoins:{},expeditionStock:{},expeditionRerolls:{},materials:{}});
const clone=value=>value==null?value:JSON.parse(JSON.stringify(value));
const plainObject=value=>value&&typeof value==='object'&&!Array.isArray(value);

// Normalize and validate one roster name without touching storage or any character.
// The normalized value is returned so callers can use the exact persisted spelling.
export function validateCharacterName(value){
  if(typeof value!=='string')throw Error('角色名称必须是文本。');
  const name=value.trim();
  if(!name||[...name].length>NAME_MAX_LENGTH||CONTROL_CHARACTERS.test(name)||name.includes('<')||name.includes('>'))throw Error('角色名称需为1-24个字符，且不能含控制字符或尖括号。');
  return name;
}

function readRoster(text){
  if(text==null)return {characters:[],sharedStash:null,sharedCurrency:null,sharedLeague:null,sharedGemInstances:null};
  let roster;
  try{roster=JSON.parse(text);}catch{throw Error('角色列表无法读取，请保留浏览器存档。');}
  const characters=roster?.characters,sharedStash=roster?.sharedStash??null,
    sharedCurrency=roster?.sharedCurrency??null,sharedLeague=roster?.sharedLeague??null,
    sharedGemInstances=roster?.sharedGemInstances??null;
  if(roster?.version!==CHARACTER_SCHEMA||!Array.isArray(characters)||characters.some(c=>!c||typeof c.id!=='string'||typeof c.name!=='string'||typeof c.save!=='string')||new Set(characters.map(c=>c.id)).size!==characters.length)throw Error('角色列表无效，请保留浏览器存档。');
  if(sharedStash!==null&&(!Array.isArray(sharedStash)||sharedStash.some(i=>!i||typeof i.id!=='string')))throw Error('共享仓库无效，请保留浏览器存档。');
  if(sharedCurrency!==null&&(!plainObject(sharedCurrency)||Object.values(sharedCurrency).some(v=>!Number.isFinite(v)||v<0)))throw Error('共享通货无效，请保留浏览器存档。');
  if(sharedLeague!==null&&!plainObject(sharedLeague))throw Error('共享赛季仓库无效，请保留浏览器存档。');
  if(sharedGemInstances!==null&&!plainObject(sharedGemInstances))throw Error('共享宝石仓库无效，请保留浏览器存档。');
  return {characters,sharedStash,sharedCurrency,sharedLeague,sharedGemInstances};
}

function checkedSnapshot(state){
  // Character snapshot omits the shared half (stash/currency/league
  // stock/shared gems live once at roster level; embedding them in
  // every character save duplicated megabytes toward the localStorage
  // quota). Structural validation replaces the old full deserialize
  // round-trip (which rebuilt the panel several times per autosave);
  // load/import still run deserializeGame's full validation. The
  // shared half is validated explicitly so a corrupt stash still
  // never persists, and id collisions are rejected.
  const save=serializeGame(state,{omitShared:true});
  const ids=validateCharacterState(state);
  validateSharedState(state,ids);
  return save;
}
const SHARED_KEYS=['sharedStash','sharedCurrency','sharedLeague','sharedGemInstances'];
// Serialized shared fragments: commit assembles the roster text from
// per-character and shared fragments instead of JSON.stringify-ing
// the whole roster (re-escaping every character save) on each save.
function sharedTextOf(shared){
  const text={};
  for(const key of SHARED_KEYS)
    if(shared?.[key]!=null)text[key]=JSON.stringify(shared[key]);
  return text;
}
function sharedFromText(text){
  const shared={};
  for(const key of SHARED_KEYS)
    shared[key]=text?.[key]!==undefined?JSON.parse(text[key]):null;
  return shared;
}
// Roster-card summary cached at save time: the start screen used to
// fully deserialize (and validate) every character save just to show
// class/level/area. The hash ties the summary to the exact save
// bytes; any mismatch falls back to a full load, so a corrupted save
// still shows as unreadable instead of being masked by its summary.
const saveHash=text=>{
  let hash=0x811c9dc5;
  for(let i=0;i<text.length;i++){hash^=text.charCodeAt(i);
    hash=Math.imul(hash,0x01000193);}
  return (hash>>>0).toString(16);
};
function summaryOf(state,save){
  return {classId:state.classId,ascendancy:state.ascendancy||null,
    level:state.level,zoneId:state.zoneId,kills:state.kills||0,
    running:!!state.running,lastSaved:Date.now(),
    weaponType:state.equipment?.weapon?.weaponType||null,
    hash:saveHash(save)};
}
export function characterSummary(character){
  const s=character?.summary;
  if(!plainObject(s)||typeof s.classId!=='string'
    ||!Number.isInteger(s.level)||s.level<1
    ||!Number.isInteger(s.zoneId)||s.zoneId<0||!Number.isFinite(s.kills)
    ||!Number.isFinite(s.lastSaved)||s.hash!==saveHash(character.save))
    return null;
  return s;
}

function conflict(){
  const error=Error('角色存档已在别处更新或删除。请先导出本页进度，再刷新页面。');
  error.code='CHARACTER_CONFLICT';
  return error;
}

// Characters keep separate snapshots; only the selected character claims
// offline time. The stash page (equipment/currency/league stock) is
// shared across characters, injected on load and written back on save.
export class CharacterStore {
  constructor(storage){
    this.storage=storage;
    this.text=storage.getItem(CHARACTER_KEY);
    const roster=readRoster(this.text);
    this.characters=roster.characters;
    // Parsed shared half is cached lazily: after a save it is dropped
    // and only the serialized fragments are kept, so autosave never
    // deep-clones or re-parses the stash. sharedSnapshot() re-parses
    // the fragments on the rare paths that need objects (load/create).
    this.shared={sharedStash:roster.sharedStash,
      sharedCurrency:roster.sharedCurrency,sharedLeague:roster.sharedLeague,
      sharedGemInstances:roster.sharedGemInstances};
    this.sharedText=null;
    this.characterText=new WeakMap();
    // Merging unrelated writes must not silently rebase an already loaded game.
    this.loaded=new WeakMap();
  }
  current(id,state){
    const text=this.storage.getItem(CHARACTER_KEY);
    // Unchanged roster text reuses the parsed copy: autosave used to
    // JSON.parse the whole roster (megabytes with a full stash) and
    // stringify the shared half twice for conflict detection.
    const same=text===this.text;
    let characters,shared=null,sharedText=null;
    if(same){characters=this.characters;shared=this.shared;sharedText=this.sharedText;}
    else{
      const roster=readRoster(text);
      characters=roster.characters;
      shared={sharedStash:roster.sharedStash,sharedCurrency:roster.sharedCurrency,
        sharedLeague:roster.sharedLeague,sharedGemInstances:roster.sharedGemInstances};
    }
    const character=characters.find(c=>c.id===id),cached=this.characters.find(c=>c.id===id);
    const original=this.loaded.get(state);
    if(!cached&&original?.id!==id)throw Error('找不到这个角色。');
    if(!character||character.save!==cached?.save||(original?.id===id&&original.save!==character.save))throw conflict();
    // Saving preserves a concurrent rename; renaming or deleting requires the same name.
    if(!state&&character.name!==cached.name)throw conflict();
    return {text,same,characters,character,shared,sharedText};
  }
  sharedSnapshot(){
    if(!this.shared)this.shared=sharedFromText(this.sharedText);
    return this.shared;
  }
  characterFragment(character){
    let text=this.characterText.get(character);
    if(text===undefined){
      text=JSON.stringify(character);
      this.characterText.set(character,text);
    }
    return text;
  }
  // shared may be null when only fragments are known (save path);
  // sharedText carries the exact serialized shared half either way.
  commit(characters,expected=this.text,shared=null,sharedText=null){
    const fragments=sharedText??sharedTextOf(shared??this.sharedSnapshot());
    const parts=SHARED_KEYS.filter(key=>fragments[key]!==undefined)
      .map(key=>`,"${key}":${fragments[key]}`).join('');
    const text=`{"version":${CHARACTER_SCHEMA},"characters":[${characters.map(c=>this.characterFragment(c)).join(',')}]${parts}}`;
    if(this.storage.getItem(CHARACTER_KEY)!==expected)throw conflict();
    this.storage.setItem(CHARACTER_KEY,text);
    this.text=text;
    this.characters=characters;
    this.shared=shared;
    this.sharedText=fragments;
  }
  // 把名册层共享仓库注入角色状态（载入/新建/导入同口径）。
  // 无共享字段（旧名册）从空开始，不迁移各角色存档里的副本。
  injectShared(state,shared=this.sharedSnapshot(),characters=this.characters,{characterId=null}={}){
    // An imported copy shares the original character's entity namespace;
    // the later copy gets a fresh namespace and its own entities are
    // rewritten, so the two characters can never mint colliding ids.
    if(isEntityNamespace(state.entityNamespace)){
      const namespaceOf=save=>/"entityNamespace":"([0-9a-f-]{36})"/.exec(save||'')?.[1];
      const selfIndex=characterId?characters.findIndex(c=>c.id===characterId):characters.length;
      const collision=characters.some((c,index)=>c.id!==characterId
        &&(characterId?index<selfIndex:true)
        &&namespaceOf(c.save)===state.entityNamespace);
      if(collision)renamespaceOwnEntities(state);
    }
    const before=(state.stash||[]).map(i=>i.id).join(',');
    state.stash=clone(shared.sharedStash||[]);
    const currency={};
    for(const id of Object.keys(state.currency||{}))
      currency[id]=shared.sharedCurrency?.[id]||0;
    for(const [id,count] of Object.entries(shared.sharedCurrency||{}))
      if(!(id in currency))currency[id]=count;
    state.currency=currency;
    state.league??={};
    const stock={...emptyLeagueStock(),...clone(shared.sharedLeague||{})};
    for(const field of LEAGUE_SHARED_FIELDS)state.league[field]=stock[field];
    // Shared-stash equipment carries socketed gems as physical items:
    // their instances live in the shared gem table, adopted by
    // whichever character unsockets them. Legacy rosters have no
    // shared table yet; harvest the instances from the other
    // characters' saves so existing socketed gems keep their real
    // definition/level instead of colliding with this character's
    // same-id gems (starter gem-2 vs another character's gem-2).
    state.sharedGemInstances=clone(shared.sharedGemInstances||{});
    const ownReferenced=new Set([...Object.values(state.equipment||{}),
      ...(state.inventory||[])].filter(Boolean)
      .flatMap(item=>item.sockets?.gemIds||[]).filter(Boolean));
    const stashRefs=[...new Set((state.stash||[])
      .flatMap(item=>item.sockets?.gemIds||[]).filter(Boolean))];
    const missing=stashRefs.filter(id=>!state.sharedGemInstances[id]);
    if(missing.length){
      // Deep harvest: an instance may sit nested anywhere in another
      // character's save (shared table under a mismatched key, old
      // sandbox copies), not only in the two top-level tables.
      const wanted=new Set(missing);
      const best=new Map();
      const harvest=(node,depth=0)=>{
        if(!node||typeof node!=='object'||depth>12)return;
        if(plainObject(node)&&wanted.has(node.id)
          &&typeof node.definitionId==='string'
          &&Number.isSafeInteger(node.level)
          &&Number.isSafeInteger(node.xp)
          &&Number.isSafeInteger(node.quality)){
          // Several stale copies may exist; keep the most progressed.
          const prev=best.get(node.id);
          const score=n=>n.level*1e9+n.xp*100+n.quality;
          if(!prev||score(node)>score(prev))best.set(node.id,clone(node));
          return;
        }
        for(const value of Object.values(node))harvest(value,depth+1);
      };
      harvest(state.sharedGemInstances);
      for(const character of characters||[]){
        let save=null;
        try{save=JSON.parse(character.save);}catch{/* skip */}
        if(save)harvest(save);
      }
      for(const [id,instance] of best){
        const own=state.gemInstances?.[id];
        // Own unreferenced gem with an identical harvested copy is
        // this character's own stash gem; a differing copy means the
        // stash gem is another character's same-id gem (collision),
        // so it enters the shared table and gets renamed there.
        const foreign=!own||ownReferenced.has(id)
          ||own.definitionId!==instance.definitionId
          ||own.level!==instance.level||own.xp!==instance.xp
          ||own.quality!==instance.quality;
        if(foreign)state.sharedGemInstances[id]=instance;
      }
    }
    normalizeGemOwnership(state);
    // Global identity: shared entities keep their id, this character's
    // legacy/duplicate ids are rewritten and references re-pointed.
    repairEntityIds(state);
    // 注入的仓库与角色原仓库不同（跨角色）时过一遍读档规范化，
    // 格位重叠等布局问题在显示前解决。
    if(before!==state.stash.map(i=>i.id).join(','))
      return deserializeGame(serializeGame(state));
    return state;
  }
  // Serialize the shared half straight from live state: the fragments
  // are the snapshot, so no deep clone is needed to isolate the cache
  // from later live mutations (objects are re-parsed lazily on load).
  extractSharedText(state){
    const league={};
    for(const field of LEAGUE_SHARED_FIELDS)
      league[field]=state.league?.[field]??emptyLeagueStock()[field];
    normalizeGemOwnership(state);
    return sharedTextOf({sharedStash:state.stash||[],
      sharedCurrency:state.currency||{},sharedLeague:league,
      sharedGemInstances:state.sharedGemInstances||{}});
  }
  create(state,name){
    checkedSnapshot(state); // 注入共享前先校验，坏候选不许被共享覆盖洗白
    const text=this.storage.getItem(CHARACTER_KEY);
    let characters,shared;
    if(text===this.text){characters=this.characters;shared=this.sharedSnapshot();}
    else{
      const roster=readRoster(text);
      characters=roster.characters;
      shared={sharedStash:roster.sharedStash,sharedCurrency:roster.sharedCurrency,
        sharedLeague:roster.sharedLeague,sharedGemInstances:roster.sharedGemInstances};
    }
    const injected=this.injectShared(state,shared,characters);
    state.stash=injected.stash;state.currency=injected.currency;
    state.league=injected.league;state.gemInstances=injected.gemInstances;
    state.sharedGemInstances=injected.sharedGemInstances;
    let characterName;
    if(name===undefined){
      let number=1;while(characters.some(c=>c.name===`烬行者 · ${number}`))number++;
      characterName=`烬行者 · ${number}`;
    }else characterName=validateCharacterName(name);
    if(characters.some(c=>c.name===characterName))throw Error('角色名称已存在。');
    const id=crypto.randomUUID(),save=checkedSnapshot(state),
      character={id,name:characterName,save,summary:summaryOf(state,save)};
    this.commit([...characters,character],text,null,this.extractSharedText(state));
    this.loaded.set(state,character);
    return id;
  }
  rename(id,name){
    const {text,characters,character,shared,sharedText}=this.current(id);
    const characterName=validateCharacterName(name);
    if(characters.some(c=>c.id!==id&&c.name===characterName))throw Error('角色名称已存在。');
    const renamed={...character,name:characterName};
    this.commit(characters.map(c=>c.id===id?renamed:c),text,shared,sharedText);
    return renamed;
  }
  load(id){
    const character=this.characters.find(c=>c.id===id);
    if(!character)throw Error('找不到这个角色。');
    const state=this.injectShared(deserializeGame(character.save),this.sharedSnapshot(),this.characters,{characterId:id});
    this.loaded.set(state,character);
    return state;
  }
  save(id,state){
    const {text,same,characters,character,shared}=this.current(id,state);
    // 共享仓库被别的标签页改过时，旧状态保存会覆盖对方进度：冲突拦截。
    // 名册文本与本页上次读写一致时不可能被别页改过，跳过整份比对；
    // 文本不同时只比共享片段，不整份 stringify 名册。
    if(!same){
      const incoming=sharedTextOf(shared),cached=this.sharedText??sharedTextOf(this.sharedSnapshot());
      if(SHARED_KEYS.some(key=>incoming[key]!==cached[key]))throw conflict();
    }
    normalizeGemOwnership(state);
    const save=checkedSnapshot(state);
    const updated={...character,save,summary:summaryOf(state,save)};
    this.commit(characters.map(c=>c.id===id?updated:c),text,null,
      this.extractSharedText(state));
    this.loaded.set(state,updated);
  }
  remove(id){
    const {text,characters,shared,sharedText}=this.current(id);
    // 删角色不删共享仓库。
    this.commit(characters.filter(c=>c.id!==id),text,shared,sharedText);
  }
}

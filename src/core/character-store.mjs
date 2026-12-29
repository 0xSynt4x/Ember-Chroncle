import {serializeGame,deserializeGame} from './engine.mjs';

export const CHARACTER_KEY='ember-chronicle-characters-v2';
export const CHARACTER_SCHEMA=2;

const NAME_MAX_LENGTH=24;
const CONTROL_CHARACTERS=/\p{Cc}/u;

// Normalize and validate one roster name without touching storage or any character.
// The normalized value is returned so callers can use the exact persisted spelling.
export function validateCharacterName(value){
  if(typeof value!=='string')throw Error('角色名称必须是文本。');
  const name=value.trim();
  if(!name||[...name].length>NAME_MAX_LENGTH||CONTROL_CHARACTERS.test(name)||name.includes('<')||name.includes('>'))throw Error('角色名称需为1-24个字符，且不能含控制字符或尖括号。');
  return name;
}

function readRoster(text){
  if(text==null)return {characters:[],sharedStash:null};
  let roster;
  try{roster=JSON.parse(text);}catch{throw Error('角色列表无法读取，请保留浏览器存档。');}
  const characters=roster?.characters,sharedStash=roster?.sharedStash??null;
  if(roster?.version!==CHARACTER_SCHEMA||!Array.isArray(characters)||characters.some(c=>!c||typeof c.id!=='string'||typeof c.name!=='string'||typeof c.save!=='string')||new Set(characters.map(c=>c.id)).size!==characters.length)throw Error('角色列表无效，请保留浏览器存档。');
  if(sharedStash!==null&&(!Array.isArray(sharedStash)||sharedStash.some(i=>!i||typeof i.id!=='string')))throw Error('共享仓库无效，请保留浏览器存档。');
  return {characters,sharedStash};
}

const cloneItems=items=>JSON.parse(JSON.stringify(items||[]));

function checkedSnapshot(state){
  const save=serializeGame(state);
  // Validate the actual bytes, without replacing the live game with a restored copy.
  deserializeGame(save);
  return save;
}

function conflict(){
  const error=Error('角色存档已在别处更新或删除。请先导出本页进度，再刷新页面。');
  error.code='CHARACTER_CONFLICT';
  return error;
}

// Characters keep separate snapshots; only the selected character claims offline time.
export class CharacterStore {
  constructor(storage){
    this.storage=storage;
    this.text=storage.getItem(CHARACTER_KEY);
    ({characters:this.characters,sharedStash:this.sharedStash}=readRoster(this.text));
    // Merging unrelated writes must not silently rebase an already loaded game.
    this.loaded=new WeakMap();
  }
  current(id,state){
    const text=this.storage.getItem(CHARACTER_KEY),{characters,sharedStash}=readRoster(text);
    const character=characters.find(c=>c.id===id),cached=this.characters.find(c=>c.id===id);
    const original=this.loaded.get(state);
    if(!cached&&original?.id!==id)throw Error('找不到这个角色。');
    if(!character||character.save!==cached?.save||(original?.id===id&&original.save!==character.save))throw conflict();
    // Saving preserves a concurrent rename; renaming or deleting requires the same name.
    if(!state&&character.name!==cached.name)throw conflict();
    return {text,characters,character,sharedStash};
  }
  commit(characters,expected=this.text,sharedStash=this.sharedStash){
    const text=JSON.stringify({version:CHARACTER_SCHEMA,characters,
      ...(sharedStash?{sharedStash}:{})});
    if(this.storage.getItem(CHARACTER_KEY)!==expected)throw conflict();
    this.storage.setItem(CHARACTER_KEY,text);
    this.text=text;
    this.characters=characters;
    this.sharedStash=sharedStash;
  }
  // 仓库全角色通用（PoE 原版同联盟共享）：名册层存一份，载入注入
  // state.stash、保存写回。旧存档没有共享仓库时，把各角色仓库按
  // 物品 id 合并去重后采用，不丢件。
  adoptSharedStash(characters,sharedStash){
    if(sharedStash)return sharedStash;
    const byId=new Map();
    for(const c of characters){
      try{for(const item of deserializeGame(c.save).stash||[]){
        // 物品 id 按角色序号生成，跨角色会撞号：同 id 同内容去重，
        // 同 id 不同物品改名保留，不丢件。
        const prev=byId.get(item.id);
        if(!prev)byId.set(item.id,item);
        else if(JSON.stringify(prev)!==JSON.stringify(item)){
          let n=2;while(byId.has(`${item.id}-s${n}`))n++;
          item.id=`${item.id}-s${n}`;byId.set(item.id,item);
        }
      }}catch{/* unreadable */}
    }
    return [...byId.values()];
  }
  injectSharedStash(state,sharedStash){
    const before=(state.stash||[]).map(i=>i.id).join(',');
    state.stash=cloneItems(sharedStash);
    // 共享仓库物品 id 可能与本角色行囊/装备撞号，注入时改名避开。
    const taken=new Set([...(state.inventory||[]),...(state.flaskBag||[]),
      ...Object.values(state.equipment||{}).filter(Boolean)].map(i=>i.id));
    for(const item of state.stash){
      if(taken.has(item.id)){
        let n=2;while(taken.has(`${item.id}-s${n}`))n++;
        item.id=`${item.id}-s${n}`;
      }
      taken.add(item.id);
    }
    // 注入的仓库与角色原仓库不同（跨角色/旧存档合并）时过一遍
    // 读档规范化，格位重叠等布局问题在显示前解决。
    if(before!==state.stash.map(i=>i.id).join(','))
      return deserializeGame(serializeGame(state));
    return state;
  }
  create(state,name){
    const text=this.storage.getItem(CHARACTER_KEY),{characters,sharedStash}=readRoster(text);
    const shared=this.adoptSharedStash(characters,sharedStash);
    state.stash=cloneItems(this.injectSharedStash(state,shared).stash);
    let characterName;
    if(name===undefined){
      let number=1;while(characters.some(c=>c.name===`烬行者 · ${number}`))number++;
      characterName=`烬行者 · ${number}`;
    }else characterName=validateCharacterName(name);
    if(characters.some(c=>c.name===characterName))throw Error('角色名称已存在。');
    const id=crypto.randomUUID(),character={id,name:characterName,save:checkedSnapshot(state)};
    this.commit([...characters,character],text,shared);
    this.loaded.set(state,character);
    return id;
  }
  rename(id,name){
    const {text,characters,character,sharedStash}=this.current(id);
    const shared=this.adoptSharedStash(characters,sharedStash);
    const characterName=validateCharacterName(name);
    if(characters.some(c=>c.id!==id&&c.name===characterName))throw Error('角色名称已存在。');
    const renamed={...character,name:characterName};
    this.commit(characters.map(c=>c.id===id?renamed:c),text,shared);
    return renamed;
  }
  load(id){
    const character=this.characters.find(c=>c.id===id);
    if(!character)throw Error('找不到这个角色。');
    const shared=this.adoptSharedStash(this.characters,this.sharedStash);
    this.sharedStash=shared;
    const state=this.injectSharedStash(deserializeGame(character.save),shared);
    this.loaded.set(state,character);
    return state;
  }
  save(id,state){
    const {text,characters,character}=this.current(id,state);
    const updated={...character,save:checkedSnapshot(state)};
    this.commit(characters.map(c=>c.id===id?updated:c),text,cloneItems(state.stash));
    this.loaded.set(state,updated);
  }
  remove(id){
    const {text,characters,sharedStash}=this.current(id);
    // 删角色不删共享仓库；旧存档先合并采用再删，仓库物品不丢。
    const shared=this.adoptSharedStash(characters,sharedStash);
    this.commit(characters.filter(c=>c.id!==id),text,shared);
  }
}

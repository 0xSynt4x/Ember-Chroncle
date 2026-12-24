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
  if(text==null)return [];
  let roster;
  try{roster=JSON.parse(text);}catch{throw Error('角色列表无法读取，请保留浏览器存档。');}
  const characters=roster?.characters;
  if(roster?.version!==CHARACTER_SCHEMA||!Array.isArray(characters)||characters.some(c=>!c||typeof c.id!=='string'||typeof c.name!=='string'||typeof c.save!=='string')||new Set(characters.map(c=>c.id)).size!==characters.length)throw Error('角色列表无效，请保留浏览器存档。');
  return characters;
}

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
    this.characters=readRoster(this.text);
    // Merging unrelated writes must not silently rebase an already loaded game.
    this.loaded=new WeakMap();
  }
  current(id,state){
    const text=this.storage.getItem(CHARACTER_KEY),characters=readRoster(text);
    const character=characters.find(c=>c.id===id),cached=this.characters.find(c=>c.id===id);
    const original=this.loaded.get(state);
    if(!cached&&original?.id!==id)throw Error('找不到这个角色。');
    if(!character||character.save!==cached?.save||(original?.id===id&&original.save!==character.save))throw conflict();
    // Saving preserves a concurrent rename; renaming or deleting requires the same name.
    if(!state&&character.name!==cached.name)throw conflict();
    return {text,characters,character};
  }
  commit(characters,expected=this.text){
    const text=JSON.stringify({version:CHARACTER_SCHEMA,characters});
    if(this.storage.getItem(CHARACTER_KEY)!==expected)throw conflict();
    this.storage.setItem(CHARACTER_KEY,text);
    this.text=text;
    this.characters=characters;
  }
  create(state,name){
    const text=this.storage.getItem(CHARACTER_KEY),characters=readRoster(text);
    let characterName;
    if(name===undefined){
      let number=1;while(characters.some(c=>c.name===`烬行者 · ${number}`))number++;
      characterName=`烬行者 · ${number}`;
    }else characterName=validateCharacterName(name);
    if(characters.some(c=>c.name===characterName))throw Error('角色名称已存在。');
    const id=crypto.randomUUID(),character={id,name:characterName,save:checkedSnapshot(state)};
    this.commit([...characters,character],text);
    this.loaded.set(state,character);
    return id;
  }
  rename(id,name){
    const {text,characters,character}=this.current(id);
    const characterName=validateCharacterName(name);
    if(characters.some(c=>c.id!==id&&c.name===characterName))throw Error('角色名称已存在。');
    const renamed={...character,name:characterName};
    this.commit(characters.map(c=>c.id===id?renamed:c),text);
    return renamed;
  }
  load(id){
    const character=this.characters.find(c=>c.id===id);
    if(!character)throw Error('找不到这个角色。');
    const state=deserializeGame(character.save);
    this.loaded.set(state,character);
    return state;
  }
  save(id,state){
    const {text,characters,character}=this.current(id,state);
    const updated={...character,save:checkedSnapshot(state)};
    this.commit(characters.map(c=>c.id===id?updated:c),text);
    this.loaded.set(state,updated);
  }
  remove(id){
    const {text,characters}=this.current(id);
    this.commit(characters.filter(c=>c.id!==id),text);
  }
}

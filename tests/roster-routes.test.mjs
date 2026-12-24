import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../src/core/engine.mjs';
import {CLASS_START_NODES,TREE_NODES,shortestTalentRoute} from '../src/core/talent-tree.mjs';
import {CharacterStore,CHARACTER_KEY,CHARACTER_SCHEMA,validateCharacterName} from '../src/core/character-store.mjs';

const memoryStorage=()=>{
  const values=new Map();
  return {values,getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
};

const graph=new Map(TREE_NODES.map(node=>[node.id,node.connections]));
function expectedRoute(starts,target){
  const queue=[...new Set(starts)].filter(id=>graph.has(id)).map(id=>[id]);
  const seen=new Set(queue.map(path=>path[0]));
  for(let i=0;i<queue.length;i++){
    const path=queue[i],last=path.at(-1);
    if(last===target)return path.slice(1);
    for(const next of graph.get(last))if(!seen.has(next)){
      seen.add(next);queue.push([...path,next]);
    }
  }
  return [];
}


test('character names trim and count Unicode code points at the 24-character boundary',()=>{
  assert.equal(validateCharacterName('  暮火😀  '),'暮火😀');
  const twentyFour='😀'.repeat(24);
  assert.equal(validateCharacterName(` ${twentyFour} `),twentyFour);
  assert.throws(()=>validateCharacterName('😀'.repeat(25)),/名称/);
  assert.throws(()=>validateCharacterName(' \t\n '),/名称/);
});

test('character names reject controls and markup while accepting ordinary Unicode',()=>{
  for(const invalid of ['火\u0000星','火\n星','火\u007f星','火<星','火>星'])assert.throws(()=>validateCharacterName(invalid),/名称/);
  assert.equal(validateCharacterName('  Жар·余烬  '),'Жар·余烬');
  assert.throws(()=>validateCharacterName(null),/名称/);
});

test('custom creation, default numbering, duplicate rejection and class/schema round-trip',()=>{
  const storage=memoryStorage(),store=new CharacterStore(storage);
  const customId=store.create(createGame('scion',17),'  暮火  ');
  const defaultId=store.create(createGame('warrior',18));
  assert.equal(store.characters.find(c=>c.id===customId).name,'暮火');
  assert.equal(store.characters.find(c=>c.id===defaultId).name,'烬行者 · 1');
  assert.throws(()=>store.create(createGame('ranger',19),' 暮火 '),/已存在/);
  assert.equal(JSON.parse(storage.values.get(CHARACTER_KEY)).version,CHARACTER_SCHEMA);
  assert.equal(CHARACTER_KEY,'ember-chronicle-characters-v2');
  const reloaded=new CharacterStore(storage);
  assert.equal(reloaded.load(customId).classId,'scion');
  assert.equal(reloaded.load(defaultId).classId,'warrior');
  const legacy=JSON.stringify({version:1,characters:[]});
  storage.setItem('ember-chronicle-characters-v1',legacy);
  new CharacterStore(storage);
  assert.equal(storage.values.get('ember-chronicle-characters-v1'),legacy);
});

test('rename trims, returns the character, preserves save bytes and permits retaining own name',()=>{
  const storage=memoryStorage(),store=new CharacterStore(storage),id=store.create(createGame('duelist',23),'暮火');
  const original=store.characters[0],save=original.save;
  const retained=store.rename(id,'  暮火  ');
  assert.equal(retained.name,'暮火');
  assert.equal(retained.save,save);
  assert.equal(store.characters[0].save,save);
  assert.notStrictEqual(retained,original);
  const renamed=store.rename(id,'  雨后  ');
  assert.equal(renamed,store.characters[0]);
  assert.equal(renamed.name,'雨后');
  assert.equal(renamed.save,save);
  const other=store.create(createGame('witch',24),'别名');
  assert.throws(()=>store.rename(id,' 别名 '),/已存在/);
  assert.equal(store.characters.find(c=>c.id===other).name,'别名');
  assert.equal(store.characters.find(c=>c.id===id).save,save);
});

test('failed roster storage leaves the original object, snapshot bytes and persisted roster unchanged',()=>{
  const storage=memoryStorage(),store=new CharacterStore(storage),id=store.create(createGame('ranger',31),'旧名');
  const original=store.characters[0],beforeCharacters=structuredClone(store.characters),beforeRaw=storage.values.get(CHARACTER_KEY);
  storage.setItem=()=>{throw Error('quota');};
  assert.throws(()=>store.rename(id,'新名'),/quota/);
  assert.deepEqual(store.characters,beforeCharacters);
  assert.strictEqual(store.characters[0],original);
  assert.equal(store.characters[0].save,original.save);
  assert.equal(storage.values.get(CHARACTER_KEY),beforeRaw);
  assert.throws(()=>store.create(createGame('witch',32),'另一个'),/quota/);
  assert.deepEqual(store.characters,beforeCharacters);
});

test('shortest talent route is an independent multi-source BFS preview',()=>{
  const target='warrior-1-10';
  const fromRoot=expectedRoute([CLASS_START_NODES.ranger],target);
  assert.ok(fromRoot.length>4);
  const starts=[CLASS_START_NODES.ranger,...fromRoot.slice(0,4)];
  assert.deepEqual(shortestTalentRoute(starts,'ranger',target),fromRoot.slice(4));
  assert.deepEqual(shortestTalentRoute(starts,'ranger',target),expectedRoute(starts,target));
  assert.deepEqual(shortestTalentRoute(['not-a-node'], 'ranger', target),expectedRoute([CLASS_START_NODES.ranger],target));
  assert.deepEqual(shortestTalentRoute(starts,'ranger','not-a-node'),[]);
});

test('zero-point talent previews do not spend or mutate allocation',()=>{
  const state=createGame('shadow',41),before=structuredClone(state),target='pob-5823';
  const route=shortestTalentRoute(state.allocated,state.classId,target);
  assert.equal(route.length,5);
  assert.deepEqual(route,expectedRoute(state.allocated,target));
  assert.deepEqual(state,before);
  assert.equal(state.allocated.length,1);
  assert.deepEqual(shortestTalentRoute(state.allocated,state.classId,CLASS_START_NODES.shadow),[]);
});

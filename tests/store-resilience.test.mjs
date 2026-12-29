import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,deserializeGame,serializeGame} from '../src/core/engine.mjs';
import {CharacterStore,CHARACTER_KEY,CHARACTER_SCHEMA} from '../src/core/character-store.mjs';

function memoryStorage(){
  const values=new Map();
  return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)};
}
const conflict={code:'CHARACTER_CONFLICT'};

test('a stale tab cannot autosave, import, rename or reset over another tab’s progress',()=>{
  const storage=memoryStorage(),first=new CharacterStore(storage),id=first.create(createGame('witch',1));
  const second=new CharacterStore(storage),old=second.load(id),cached=second.characters;
  const current=first.load(id);current.level=20;current.currency.chaos=4000;first.save(id,current);
  const before=storage.getItem(CHARACTER_KEY);
  const candidate=deserializeGame(serializeGame(createGame('ranger',2)));
  for(const attempt of [()=>second.save(id,old),()=>second.save(id,candidate),()=>second.rename(id,'新名'),()=>second.remove(id)]){
    assert.throws(attempt,conflict);
    assert.strictEqual(second.characters,cached);
    assert.equal(storage.getItem(CHARACTER_KEY),before);
  }
  assert.equal(new CharacterStore(storage).load(id).level,20);
});

test('independent saves keep other tabs’ progress, new characters, renames and deletions',()=>{
  const storage=memoryStorage(),first=new CharacterStore(storage);
  const a=first.create(createGame('ranger',1)),b=first.create(createGame('witch',2)),c=first.create(createGame('scion',3));
  const second=new CharacterStore(storage),oldB=second.load(b);
  const next=first.load(a);next.currency.chaos=1200;first.save(a,next);
  first.rename(b,'暮火');first.remove(c);const d=first.create(createGame('shadow',4),'新角色');
  oldB.currency.chaos=340;
  // 共享仓库已被另一标签页改动，旧状态保存冲突拦截，不覆盖对方进度。
  assert.throws(()=>second.save(b,oldB),conflict);
  const result=new CharacterStore(storage);
  assert.deepEqual(result.characters.map(x=>x.id),[a,b,d]);
  assert.equal(result.characters[1].name,'暮火');
  assert.equal(result.load(a).currency.chaos,1200);
  assert.equal(result.load(b).currency.chaos,1200,'通货全角色通用同一份');
  assert.equal(result.load(d).classId,'shadow');
});

test('saving an unrelated character does not make an old running game current',()=>{
  const storage=memoryStorage(),first=new CharacterStore(storage),a=first.create(createGame()),b=first.create(createGame());
  const second=new CharacterStore(storage),oldA=second.load(a),next=first.load(a);
  next.currency.chaos=500;first.save(a,next);
  assert.throws(()=>second.save(b,second.load(b)),conflict,
    '共享仓库已变，旧标签页保存不覆盖');
  assert.throws(()=>second.save(a,oldA),conflict);
  assert.equal(new CharacterStore(storage).load(a).currency.chaos,500);
});

test('a competing save between the initial read and commit is detected even with equal timestamps',()=>{
  const storage=memoryStorage(),store=new CharacterStore(storage),id=store.create(createGame());
  const old=store.load(id),cached=store.characters;
  const updated=JSON.parse(storage.getItem(CHARACTER_KEY));
  const game=JSON.parse(updated.characters[0].save);game.currency.chaos=900;
  updated.characters[0].save=JSON.stringify(game);
  updated.sharedCurrency={...updated.sharedCurrency,chaos:900};
  const beforeWrite=storage.getItem;
  storage.getItem=key=>{
    const current=beforeWrite(key);
    storage.getItem=beforeWrite;
    storage.setItem(CHARACTER_KEY,JSON.stringify(updated));
    return current;
  };
  assert.throws(()=>store.save(id,old),conflict);
  assert.throws(()=>store.save(id,old),conflict);
  assert.strictEqual(store.characters,cached);
  assert.equal(new CharacterStore(storage).load(id).currency.chaos,900);
});

test('stale creation uses current names, including the next available default',()=>{
  const storage=memoryStorage(),first=new CharacterStore(storage),second=new CharacterStore(storage);
  first.create(createGame());first.create(createGame(),'暮火');
  assert.throws(()=>second.create(createGame(),' 暮火 '),/已存在/);
  second.create(createGame());
  assert.deepEqual(new CharacterStore(storage).characters.map(c=>c.name),['烬行者 · 1','暮火','烬行者 · 2']);
});

test('deletion and unreadable rosters cannot be overwritten by stale writes',()=>{
  const storage=memoryStorage(),first=new CharacterStore(storage),id=first.create(createGame());
  const second=new CharacterStore(storage),old=second.load(id);
  first.remove(id);
  assert.throws(()=>second.save(id,old),conflict);
  assert.deepEqual(new CharacterStore(storage).characters,[]);
  for(const bad of ['', '{',JSON.stringify({version:CHARACTER_SCHEMA+1,characters:[]})]){
    storage.setItem(CHARACTER_KEY,bad);
    assert.throws(()=>new CharacterStore(storage));
    assert.throws(()=>second.create(createGame()));
    assert.throws(()=>second.save(id,old));
    assert.equal(storage.getItem(CHARACTER_KEY),bad);
  }
});

test('a candidate which cannot load never replaces a readable snapshot or creates a broken entry',()=>{
  const storage=memoryStorage(),store=new CharacterStore(storage),id=store.create(createGame());
  const before=storage.getItem(CHARACTER_KEY),candidate=store.load(id);
  candidate.currency.chaos=NaN;
  assert.throws(()=>store.save(id,candidate),/通货/);
  assert.throws(()=>store.create(candidate),/通货/);
  assert.equal(storage.getItem(CHARACTER_KEY),before);
  assert.equal(store.load(id).currency.chaos,0);
});

test('read or write failure leaves import candidate, cache and disk intact and allows a retry',()=>{
  const storage=memoryStorage(),store=new CharacterStore(storage),id=store.create(createGame('witch',1));
  const original=storage.getItem(CHARACTER_KEY),cached=store.characters;
  const candidate=deserializeGame(serializeGame(createGame('ranger',2))),copy=structuredClone(candidate);
  for(const method of ['getItem','setItem']){
    const originalMethod=storage[method];storage[method]=()=>{throw Error('storage unavailable');};
    assert.throws(()=>store.save(id,candidate),/storage unavailable/);
    storage[method]=originalMethod;
    assert.strictEqual(store.characters,cached);assert.deepEqual(candidate,copy);
    assert.equal(storage.getItem(CHARACTER_KEY),original);
  }
  store.save(id,candidate);candidate.currency.chaos=200;store.save(id,candidate);
  const restored=new CharacterStore(storage).load(id);
  assert.equal(restored.classId,'ranger');assert.equal(restored.currency.chaos,200);
});

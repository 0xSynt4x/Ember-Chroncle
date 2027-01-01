import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,createGame,getStats,perform,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {CLASSES} from '../src/core/data.mjs';
import {linkSupports} from './support-fixtures.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

function advanceHarmless(s,seconds){
  for(let i=0;i<seconds*4;i++){
    if(s.enemy)s.enemy.damage=0;
    advanceGame(s,.25);
  }
}

test('every starter class can recover from empty mana and keep auto-combat running',()=>{
  for(const {id} of CLASSES){
    const s=createGame(id,3);for(const slot of s.flasks)if(slot.flask?.baseId.startsWith('mana-'))slot.mode='off';const a=getStats(s);
    assert.equal(s.mana,a.manaCap);
    assert.ok(a.manaCost<=a.manaCap,id);
    assert.ok(a.manaRegen>0,id);
    s.mana=0;s.attackTimer=a.interval;
    assert.ok(perform(s,'toggle').ok);
    advanceGame(s,.25);
    assert.equal(s.actionCount,0,id);
    assert.equal(s.mana,a.manaRegen/4,id);
    // Restore the starter mana flask for the long run: exact-regen
    // isolation above, normal auto-drink survival below.
    for(const slot of s.flasks)if(slot.flask?.baseId.startsWith('mana-'))slot.mode='mana';
    advanceHarmless(s,60);
    const actions=s.actionCount,kills=s.kills;
    assert.ok(actions>0,id);assert.ok(kills>0,id);
    advanceHarmless(s,60);
    assert.ok(s.actionCount>actions,id);assert.ok(s.kills>kills,id);
    assert.equal(s.running,true,id);
    assert.equal(deserializeGame(serializeGame(s)).mana,s.mana,id);
  }
});
test('empty mana holds the ready action; echo costs once; no pause regeneration',()=>{
  const s=createGame('witch',42);for(const slot of s.flasks)if(slot.flask?.baseId.startsWith('mana-'))slot.mode='off';s.running=true;s.level=25;linkSupports(s,['echo']);
  advanceGame(s,.25);s.enemy.hp=s.enemy.maxHp=1e7;
  const a=getStats(s);s.mana=0;s.attackTimer=a.interval;
  advanceGame(s,.25);assert.equal(s.actionCount,0);assert.equal(s.mana,a.manaRegen/4);
  s.running=false;advanceGame(s,99);assert.equal(s.mana,a.manaRegen/4);
  s.running=true;s.mana=a.manaCost;advanceGame(s,.25);
  assert.equal(s.actionCount,1);assert.equal(s.enemy.actions,1);assert.ok(Math.abs(s.mana-a.manaRegen/4)<1e-8);
});
test('mana passives affect costs, hit recovery and natural regeneration',()=>{
  for(const [id,node,key,direction] of [['witch','pob-10835','manaCost',-1],['ranger','pob-49481','manaPerHit',1],['templar','pob-22315','manaRegen',1]]){
    const s=createGame(id,8);for(const slot of s.flasks)if(slot.flask?.baseId.startsWith('mana-'))slot.mode='off';if(id==='witch')equippedGemGroups(s).flatMap(g=>g.active)[0].instance.level=20;const before=getStats(s);s.allocated.push(node);const after=getStats(s);
    assert.ok((after[key]-before[key])*direction>0,node);
    if(id==='ranger'){
      assert.equal(after.manaPerHit-before.manaPerHit,3);
      s.running=true;advanceGame(s,.25);s.mana=10;
      // The cast clock lives on the gem runtime, not the legacy attackTimer.
      const active=equippedGemGroups(s).flatMap(group=>group.active)[0];
      gemRuntimeFor(s,active.instance.id).actionTimer=after.interval;
      advanceGame(s,.25);
      assert.ok(s.lastHit);
      // Burning Arrow is the current ranger starter. Mana gain applies
      // to actual hits, with no extra leader hits from pack coverage.
      const hits=s.lastHit.segment;
      assert.equal(hits,1);
      assert.ok(Math.abs(s.mana-(10+after.manaRegen/4-after.manaCost+after.manaPerHit*hits))<1e-8);
    }
  }
  const caster=createGame('witch',8);
  const base=getStats(caster);
  caster.allocated.push('pob-49481');
  assert.equal(getStats(caster).manaPerHit,base.manaPerHit);
});
test('new-save mana is required, zero survives, invalid data rejected and fixed steps agree',()=>{
  const s=createGame('witch',412);delete s.mana;
  assert.throws(()=>deserializeGame(serializeGame(s)),/魔力/);
  s.mana=-1;assert.throws(()=>deserializeGame(serializeGame(s)),/魔力/);
  s.mana=0;s.running=true;const a=deserializeGame(serializeGame(s));assert.equal(a.mana,0);
  const b=structuredClone(a);advanceGame(a,120);for(let i=0;i<480;i++)advanceGame(b,.25);
  for(const key of ['actionCount','mana','kills','seed','playerHp'])assert.equal(a[key],b[key],key);
});

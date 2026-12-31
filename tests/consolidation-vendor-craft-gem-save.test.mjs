import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem,perform,serializeGame,validateSaveState} from '../src/core/engine.mjs';
import {essenceNameZh} from '../src/items/essence-names.mjs';
import {ESSENCES} from '../src/game/league-panels.mjs';
import {LEAGUE_SHARED_FIELDS} from '../src/core/shared-fields.mjs';
import {isGemAcquireable} from '../src/skills/gem-instances.mjs';
import {sellPreview} from '../src/items/shop.mjs';

test('essence names: one table, no duplicate type names',()=>{
  assert.equal(essenceNameZh('Deafening Essence of Wrath'),'震耳怒火精华');
  assert.equal(ESSENCES.find(e=>e.name==='Deafening Essence of Wrath').nameZh,'震耳怒火精华');
  const types=new Set(ESSENCES.map(e=>e.nameZh.replace(/^.*?(?=[^低呢哀悲尖咆震])/,'').slice(-4)));
  assert.ok(types.size>=20);
});

test('shared fields: serialize omit uses the one list',()=>{
  const s=createGame('witch',11);
  const save=JSON.parse(serializeGame(s,{omitShared:true}));
  for(const field of LEAGUE_SHARED_FIELDS)assert.equal(field in save.league,false,field);
  assert.equal(save.stash,undefined);assert.equal(save.currency,undefined);
});

test('gem acquisition: one gate seals alt-z and post-3.19',()=>{
  assert.equal(isGemAcquireable('pob-bladefall-alt-z'),false);
  assert.equal(isGemAcquireable('pob-mana-infused-staff'),false);
  assert.equal(isGemAcquireable('fireball'),true);
});

test('vendor preview equals execution for recipe gains',()=>{
  const s=createGame('witch',12);
  const item=generateItem(s,68,'rare','body');
  item.sockets={colors:['红','绿','蓝','红','绿','蓝'],gemIds:[null,null,null,null,null,null],linkGroups:[[0,1,2,3,4,5]]};
  s.inventory=[item];const before=s.currency.fusing||0;
  assert.equal(sellPreview(s,item.id).gains.fusing,20);
  const result=perform(s,'shop-sell',{id:item.id});
  assert.equal(result.ok,true,result.message);
  assert.equal((s.currency.fusing||0)-before,20);
  assert.equal(s.inventory.includes(item),false);
});

test('save validation: one entry catches stash id collision',()=>{
  const s=createGame('witch',13);
  assert.equal(validateSaveState(s),true);
  s.stash=[structuredClone(s.inventory[0]||s.equipment.weapon)];
  assert.throws(()=>validateSaveState(s));
});

test('crafting finish: crafted item leaves sweep-sell scope',()=>{
  const s=createGame('witch',14);
  const item=generateItem(s,10,'normal','helmet');item.drop=true;
  s.inventory=[item];s.currency.transmute=1;
  const result=perform(s,'craft',{id:item.id,currency:'transmute'});
  assert.equal(result.ok,true,result.message);
  assert.equal(item.drop,false);
});

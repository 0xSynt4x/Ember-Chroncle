import test from 'node:test';
import assert from 'node:assert/strict';
import {CURRENCIES} from '../src/core/data.mjs';
import {createGame,generateItem,perform,serializeGame,deserializeGame,getStats,bulkSalvagePlan,advanceGame} from '../src/core/engine.mjs';
import {bountyOptions} from '../src/game/bounty.mjs';
import {expeditionOptions} from '../src/game/expedition.mjs';
import {pobSpecialModsForItem} from '../src/items/pob-mods.mjs';
import {usedAffixGroups} from '../src/items/source-mods.mjs';

test('no gold currency, shop prices or insurance lock remain; dominance orb is a real currency',()=>{
  const s=createGame('ranger',7);
  assert.equal('gold' in s,false);
  // 铸造页 70 种固定格位（用户定版）；支配石是原版真通货，不再是自创经济。
  assert.equal(CURRENCIES.length,70);
  assert.equal(CURRENCIES.some(c=>c.id==='dominance'),true);
  assert.equal(CURRENCIES.some(c=>c.id==='lock'),false);
  assert.ok(CURRENCIES.every(c=>!('price' in c)));
  for(const action of ['buy','elevate','fuse','reforge'])
    assert.equal(perform(s,action,{}).ok,false,action);
});

test('currency crafting and the bench charge only currency, no gold fee',()=>{
  const s=createGame('scion',11);s.level=100;
  const item=generateItem(s,85,'rare','body');s.inventory=[item];
  item.prefixes=item.prefixes.slice(0,2);item.suffixes=item.suffixes.slice(0,2);
  const [mod]=pobSpecialModsForItem(item,'bench',undefined,usedAffixGroups([...item.prefixes,...item.suffixes]));
  assert.ok(mod);
  for(const id of ['alteration','chaos','regal','exalt'])s.currency[id]=10;
  const currency={...s.currency};
  assert.ok(perform(s,'bench',{id:item.id,mod:mod.id}).ok);
  const spent=Object.keys(currency).filter(id=>s.currency[id]!==currency[id]);
  assert.ok(spent.length>=1&&spent.every(id=>s.currency[id]<currency[id]),'bench charges its recipe currency only');
  s.currency.chaos=1;
  assert.ok(perform(s,'craft',{id:item.id,currency:'chaos'}).ok);
  assert.equal(s.currency.chaos,0);assert.equal('gold' in s,false);
});

test('vendor sale pays currency shards, never gold',()=>{
  const s=createGame('ranger',13);
  const a=generateItem(s,20,'rare','helmet'),b=generateItem(s,20,'magic','boots');
  a.drop=b.drop=true;s.inventory=[a,b];
  const plan=bulkSalvagePlan(s);
  assert.equal(plan.count,2);assert.equal('gold' in plan,false);
  assert.ok(plan.gains['alteration-shard']>0);
  assert.ok(perform(s,'salvage-bulk',{ids:plan.ids}).ok);
  assert.equal(s.inventory.length,0);
  assert.ok(s.currency['alteration-shard']>0||s.currency.alteration>0);
  assert.equal('gold' in s,false);
});

test('camp rest is free',()=>{
  const s=createGame('ranger',17);
  s.playerHp=1;
  const result=perform(s,'heal');
  assert.ok(result.ok,result.message);
  assert.equal(s.playerHp,getStats(s).maxHp);
});

test('bounty repeats cost marks only',()=>{
  const s=createGame('witch',19);s.bosses[0]=8;
  assert.equal(bountyOptions(s)[0].repeatCount,2);
  assert.ok(perform(s,'bounty',{zoneId:0,kind:'repeat',slot:'boots'}).ok);
  assert.equal(bountyOptions(s)[0].marks,4);
  assert.ok(perform(s,'bounty',{zoneId:0,kind:'repeat',slot:'boots'}).ok);
  assert.equal(bountyOptions(s)[0].marks,0);
});

test('expedition chest pays original currency, scaled by route, depth and milestones',()=>{
  const s=createGame('ranger',23);s.bosses[s.bosses.length-1]=1;s.highestZone=s.bosses.length-1;
  const [safe,forge,abyss]=expeditionOptions(s);
  assert.deepEqual(safe.loot,{currency:{alteration:3}});
  assert.deepEqual(forge.loot,{currency:{alchemy:2}});
  assert.deepEqual(abyss.loot,{currency:{chaos:2}});
  assert.ok(perform(s,'expedition',{action:'start',route:'abyss'}).ok);
  s.expedition.run.kills=9;s.running=true;
  s.enemy={name:'测试首领',hp:0,maxHp:1,damage:0,interval:10,isBoss:true};
  s.attackTimer=2;
  advanceGame(s,.25);
  assert.equal(s.expedition.run.camp,true);
  const chaos=s.currency.chaos;
  assert.ok(perform(s,'expedition',{action:'return'}).ok);
  assert.equal(s.currency.chaos,chaos+2);
});

test('map supply costs chaos orbs; the self-made history jewel is gone',()=>{
  const s=createGame('ranger',29);s.level=100;s.highestZone=s.bosses.length-1;s.bosses[s.bosses.length-1]=1;
  assert.equal(perform(s,'map-buy').ok,false);
  s.currency.chaos=13;
  assert.ok(perform(s,'map-buy').ok);
  assert.equal(s.currency.chaos,10);assert.equal(s.maps.length,1);
  assert.equal(perform(s,'history',{op:'roll'}).ok,false);
  assert.equal(s.currency.chaos,10);assert.equal(s.historyJewel,undefined);
});

test('save/load round-trips without gold and strips legacy economy fields',()=>{
  const s=createGame('ranger',31);s.currency.chaos=5;
  const loaded=deserializeGame(serializeGame(s));
  assert.equal('gold' in loaded,false);assert.equal(loaded.currency.chaos,5);
  const legacy=JSON.parse(serializeGame(s));
  legacy.gold=99999;legacy.currency.dominance=4;legacy.currency.lock=1;
  if(legacy.inventory[0])legacy.inventory[0].insured=true;
  const stripped=deserializeGame(JSON.stringify(legacy));
  assert.equal('gold' in stripped,false);
  assert.equal(stripped.currency.dominance,4); // 真通货，读档保留
  assert.equal('lock' in stripped.currency,false);
});

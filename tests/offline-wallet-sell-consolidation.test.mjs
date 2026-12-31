import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem,estimateOffline,offlineModelExpectedKills,getStats} from '../src/core/engine.mjs';
import {grantCurrency,spendCurrency,canAffordCurrency,currencyBalance} from '../src/items/currency-wallet.mjs';
import {sellBlockReason,sellBlockMessage} from '../src/items/sell-eligibility.mjs';
import {vendorValue,extractRareSet,rareSetReward} from '../src/items/vendor.mjs';
import {stagedOffer} from '../src/items/vendor-recipes.mjs';
import {sellPreview} from '../src/items/shop.mjs';
import {baseDefinition} from '../src/items/item-bases.mjs';

test('currency wallet: atomic spend, no overdraft, shards merge 20->1',()=>{
  const s=createGame('witch',7);
  s.currency.chaos=2;s.currency.regal=0;
  assert.equal(canAffordCurrency(s,{chaos:2,regal:1}),false);
  assert.equal(spendCurrency(s,{chaos:2,regal:1}),false);
  assert.equal(currencyBalance(s,'chaos'),2); // nothing deducted
  assert.equal(spendCurrency(s,{chaos:2}),true);
  assert.equal(currencyBalance(s,'chaos'),0);
  assert.equal(spendCurrency(s,'chaos',1),false);
  s.currency['alteration-shard']=19;
  const received=grantCurrency(s,{'alteration-shard':3});
  assert.equal(s.currency.alteration,1);
  assert.equal(s.currency['alteration-shard'],2);
  assert.deepEqual(received,{alteration:1}); // 3 shards in, 20 merged out
});

test('sell eligibility: one reason for preview and direct checks',()=>{
  const s=createGame('witch',8);
  const item=generateItem(s,68,'rare','body');s.inventory=[item];
  assert.equal(sellBlockReason(item),null);
  assert.equal(sellPreview(s,item.id).ok,true);
  item.protected=true;
  assert.equal(sellBlockReason(item),'protected');
  assert.equal(sellPreview(s,item.id).message,sellBlockMessage(item,'protected'));
  item.protected=false;
  item.sockets={colors:['红'],gemIds:['gem-x'],linkGroups:[[0]]};
  assert.equal(sellBlockReason(item),'socketed');
  assert.equal(sellPreview(s,item.id).ok,false);
  s.stash=[item];s.inventory=[];
  assert.equal(sellBlockReason(item,{source:'stash'}),'stash');
  assert.equal(sellPreview(s,item.id).message,sellBlockMessage(item,'stash'));
});

const rareSet=(s,level,quality=0)=>{
  const items=['weapon','offhand','helmet','body','gloves','boots','belt','amulet','ring1','ring2']
    .map(slot=>{const item=generateItem(s,level,'rare',slot);
      item.quality=quality;return item;});
  return baseDefinition(items[0])?.twoHanded
    ?items.filter(i=>i.slot!=='offhand'):items;
};

test('rare set: vendor, staged window and reward share one caliber',()=>{
  const s=createGame('shadow',9);
  const set=rareSet(s,68,20);
  // Belt/amulet/rings carry no quality in the original: exempt from
  // the double reward even at quality 0.
  for(const item of set)
    if(['belt','amulet','ring1','ring2'].includes(item.slot))item.quality=0;
  const extracted=extractRareSet([...set]);
  assert.ok(extracted);
  assert.deepEqual(rareSetReward(extracted),{lowest:68,orb:'chaos',count:2});
  assert.deepEqual(vendorValue(set).gains,{chaos:2});
  assert.deepEqual(stagedOffer(set,[]).gains,{chaos:2});
  // Two offhands complete the weapon group in every path.
  const dual=rareSet(s,68).filter(i=>i.slot!=='weapon');
  dual.push(generateItem(s,68,'rare','offhand'));
  assert.ok(extractRareSet([...dual]));
  assert.deepEqual(vendorValue(dual).gains,{chaos:1});
});

test('offline model prices combined DPS and advances map/boss progress',()=>{
  const s=createGame('witch',10);s.running=true;s.level=30;s.zoneId=20;
  const stats=getStats(s);
  assert.ok(stats.combinedDps>=stats.dps);
  const beforeBoss=s.bossKills||0;
  const report=estimateOffline(s,3600);
  assert.ok(report.kills>0);
  assert.ok((s.bossKills||0)>beforeBoss,'boss cycles settle offline');
  assert.ok(offlineModelExpectedKills(s,600)>0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {SLOTS} from '../src/core/data.mjs';
import {createGame,generateItem,perform,serializeGame,deserializeGame,getStats,advanceGame,claimOffline} from '../src/core/engine.mjs';
import {pobModsForItem,pobSpecialModsForItem,validatePobMod,pobMod} from '../src/items/pob-mods.mjs';
import {affixesHaveGroupConflict} from '../src/items/affix-groups.mjs';
import {reforgeOffer} from '../src/items/reforge.mjs';
import {reforgeView} from '../src/ui/reforge-view.mjs';

const sides=['prefixes','suffixes'];
const tags=['any','life','attack','defense','caster'];
const reload=s=>deserializeGame(serializeGame(s));
function game(){
  const s=createGame('scion',587203);s.level=100;s.gold=1e8;s.currency.chaos=10000;
  return s;
}
function gear(s,slot='body',level=100,rarity='rare'){
  const item=generateItem(s,level,rarity,slot);s.inventory=[item];return item;
}
function reject(s,p){
  const before=structuredClone(s);
  assert.equal(perform(s,'reforge',p).ok,false,JSON.stringify(p));
  assert.deepEqual(s,before,JSON.stringify(p));
}
function roll(s,item,keep,tag){
  const side=keep==='prefixes'?'suffixes':'prefixes',before=structuredClone(item);
  const {gold,currency}=structuredClone({gold:s.gold,currency:s.currency});
  const {reason,fee,cost,choices}=reforgeOffer(s,item,keep,tag);
  assert.equal(reason,'');assert.ok(fee>0&&cost>0&&choices.length);
  const fixed=before[side].filter(a=>a.fractured),blocked=new Set([...before[keep],...fixed].map(a=>a.group));
  const pool=pobModsForItem(item,side,blocked);
  const labels=tag==='defense'?['defences','resistance','block']:[tag];
  assert.deepEqual(choices,pool.filter(d=>tag==='any'||labels.some(label=>d.tags.includes(label))));
  for(const d of choices){
    assert.ok(!blocked.has(d.group)&&d.level<=item.level&&d.side===side&&d.weight>0,d.id);
  }
  const result=perform(s,'reforge',{id:item.id,keep,tag});assert.ok(result.ok,result.message);
  assert.equal(s.gold,gold-fee);assert.deepEqual(s.currency,{...currency,chaos:currency.chaos-cost});
  assert.equal(item.rarity,'rare');assert.deepEqual(item[keep],before[keep]);
  assert.deepEqual(item[side].filter(a=>a.fractured),fixed);
  assert.ok(item[side].length>=Math.max(2,before[side].length)&&item[side].length<=3);
  const all=[...item.prefixes,...item.suffixes];assert.equal(affixesHaveGroupConflict(all,a=>pobMod(a.id)),false);
  const fresh=item[side].filter(a=>!a.fractured);
  assert.ok(fresh.some(a=>choices.some(d=>d.id===a.id)),`${item.slot}/${keep}/${tag}`);
  for(const a of fresh){
    assert.ok(pool.some(d=>d.id===a.id&&d.tier===a.tier),a.id);
    assert.equal(validatePobMod(item,side,a),true);
  }
  return fresh;
}

test('both keep directions honor fractures, slot and level limits, and guarantee a fresh targeted roll',()=>{
  const s=game(),seen=new Set();let empty=0;
  for(const {id} of SLOTS)for(const level of [1,100])for(const keep of sides)for(const tag of tags){
    const item=gear(s,id,level),side=keep==='prefixes'?'suffixes':'prefixes';
    item[side][0].fractured=true;
    const before=structuredClone(s),offer=reforgeOffer(s,item,keep,tag);assert.deepEqual(s,before);
    if(!offer.choices.length){
      assert.ok(offer.reason);reject(s,{id:item.id,keep,tag});empty++;continue;
    }
    roll(s,item,keep,tag);seen.add(tag);
  }
  assert.deepEqual(seen,new Set(tags));assert.ok(empty>0);
});

test('a real fracture survives reforge and reload, and the next roll replays exactly',()=>{
  const s=game(),item=gear(s);s.currency.fracture=1;
  assert.ok(perform(s,'craft',{id:item.id,currency:'fracture'}).ok);
  const side=sides.find(k=>item[k].some(a=>a.fractured));assert.ok(side);
  roll(s,item,side==='prefixes'?'suffixes':'prefixes','any');
  const loaded=reload(s);assert.deepEqual(loaded.inventory,[item]);
  roll(s,item,side,'any');roll(loaded,loaded.inventory[0],side,'any');
  assert.deepEqual(loaded.inventory,[item]);assert.equal(loaded.seed,s.seed);
});

test('invalid targets, protected gear and insufficient funds reject without spending or advancing RNG',()=>{
  const s=game(),opts={keep:'prefixes',tag:'any'};
  for(const rarity of ['normal','magic','unique'])reject(s,{...opts,id:gear(s,'body',100,rarity).id});
  const item=gear(s),p={...opts,id:item.id};
  for(const patch of [{id:'missing'},{keep:'both'},{tag:'unknown'}])reject(s,{...p,...patch});
  for(const key of ['insured','mirrored','corrupted']){
    const old=item[key];item[key]=true;reject(s,p);item[key]=old;
  }
  const {fee,cost}=reforgeOffer(s,item,p.keep,p.tag);
  s.gold=fee-1;reject(s,p);s.gold=fee;s.currency.chaos=cost-1;reject(s,p);
  s.currency.chaos=cost;roll(s,item,p.keep,p.tag);assert.equal(s.gold,0);assert.equal(s.currency.chaos,0);
});

test('a bench prefix survives keeping prefixes, then disappears when prefixes are rerolled; equipped stats survive reload',()=>{
  const s=game(),item=gear(s,'ring1');item.prefixes=[];item.suffixes.length=1;
  const mod=pobSpecialModsForItem(item,'bench','prefixes').find(d=>d.group==='IncreasedLife');
  assert.ok(perform(s,'bench',{id:item.id,mod:mod.id}).ok);
  roll(s,item,'prefixes','any');assert.ok(item.prefixes[0].crafted);
  const fresh=roll(s,item,'suffixes','life');assert.ok(!item.prefixes.some(a=>a.crafted));
  const life=fresh.find(a=>a.stat==='maxHp');assert.ok(life);
  assert.ok(perform(s,'equip',{id:item.id}).ok);
  const loaded=reload(s);assert.deepEqual(loaded.equipment.ring1,item);assert.deepEqual(getStats(loaded),getStats(s));
  const withMod=getStats(loaded).maxHp;
  loaded.equipment.ring1.prefixes=loaded.equipment.ring1.prefixes.filter(a=>a.id!==life.id);
  assert.ok(withMod>getStats(loaded).maxHp,life.id);
});

test('influence tags affect available rolls and the preview counts distinct groups',()=>{
  const s=game(),item=gear(s,'ring1');item.influences=['hunter'];
  const {choices}=reforgeOffer(s,item,'suffixes','life');
  assert.ok(choices.some(d=>d.influence==='hunter'));
  assert.ok(choices.every(d=>!d.influence||d.influence==='hunter'));
  assert.ok(reforgeView(s,item,String).includes(`生命 · ${new Set(choices.map(d=>d.group)).size} 组`));
  roll(s,item,'suffixes','life');
  assert.deepEqual(reload(s).inventory,[item]);
});

test('equipped reforge preserves health ratio and online/offline parity',()=>{
  const s=game(),item=gear(s,'ring1');assert.ok(perform(s,'equip',{id:item.id}).ok);
  s.playerHp=getStats(s).maxHp*.4;s.barrier=0;
  roll(s,item,'suffixes','life');assert.ok(Math.abs(s.playerHp/getStats(s).maxHp-.4)<1e-8);assert.equal(s.barrier,0);
  s.running=true;const a=reload(s),b=reload(s);advanceGame(a,3600);claimOffline(b,3600);
  assert.ok(a.kills>0);for(const key of ['kills','seed','playerHp','gold','inventory','equipment'])assert.deepEqual(a[key],b[key],key);
});

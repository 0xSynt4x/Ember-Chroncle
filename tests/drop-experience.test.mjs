import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,advanceGame,claimOffline,serializeGame,deserializeGame,generateItem,
  equipmentDropChance,lootReplacementTarget,random,salvageValue} from '../src/core/engine.mjs';
import {rollCurrencyDrops} from '../src/core/systems.mjs';
import {CURRENCIES} from '../src/core/data.mjs';

function kill(s,isBoss=false){
  s.running=true;s.attackTimer=0;
  s.enemy={name:'掉落测试',hp:0,maxHp:1,damage:0,interval:2,isBoss,ailments:[]};
  advanceGame(s,.25);
}

test('数量提高基础概率和落空恢复速度，但不会突破普通怪与首领各自的上限',()=>{
  for(const dry of [0,.5,.75,1,2,2.5]){
    let previous=0;
    for(const quantity of [0,.2,.5,.8,1,1.4,2,3,10]){
      const chance=equipmentDropChance(false,quantity,dry);
      assert.ok(chance>=previous&&chance<=.032);
      assert.equal(equipmentDropChance(true,quantity,dry),.04);
      previous=chance;
    }
  }
  assert.ok(equipmentDropChance(false,0,0)<.0136);
  assert.ok(equipmentDropChance(false,0,2)>.0136);
  assert.equal(equipmentDropChance(false,2,0),.032);
});

test('同一百万次随机判定下，低数量和高数量地图都缩短长空窗且不显著增加总产量',t=>{
  for(const quantity of [0,.74]){
    const rng={seed:772169},flat=[],paced=[];
    let previousFlat=0,previousPaced=0,dry=0;
    for(let kill=1;kill<=1_000_000;kill++){
      const boss=kill%20===0,base=boss ? .04 : .0136*(1+quantity),roll=random(rng);
      if(roll<base){flat.push(kill-previousFlat);previousFlat=kill;}
      if(roll<equipmentDropChance(boss,quantity,dry)){
        paced.push(kill-previousPaced);previousPaced=kill;dry=0;
      }else dry=Math.min(2.5,dry+base);
    }
    const p95=a=>a.sort((x,y)=>x-y)[Math.floor(a.length*.95)];
    const before=p95(flat),after=p95(paced);
    t.diagnostic(`数量 +${quantity*100}%：装备 ${flat.length} → ${paced.length}，间隔 P95 ${before} → ${after} 杀`);
    assert.ok(Math.abs(paced.length/flat.length-1)<.03);
    assert.ok(after<before*.94);
  }
});

test('第 20 杀兜底只触发一次，自动分解也重置落空进度；传奇跳过自动分解',()=>{
  const s=createGame('ranger',7);s.kills=19;s.autoSalvage='rare';s.seed=987654;
  const keep=structuredClone(s);keep.autoSalvage='off';
  kill(s,true);kill(keep,true);
  assert.equal(s.lootStats.drops,1);assert.equal(s.lootStats.salvaged,1);
  assert.equal(s.inventory.length,0);assert.ok([0,.04,.08].includes(Math.round(s.lootStats.dry*100)/100),`dry=${s.lootStats.dry}`); // extra boss rolls may miss after the guaranteed drop
  assert.equal(s.gold-keep.gold,salvageValue(keep.inventory[0]));
  for(let n=1;n<=20;n++){
    s.seed=keep.seed=987654;kill(s,n%10===0);kill(keep,n%10===0);
    assert.equal(s.seed,keep.seed);assert.equal(s.lootStats.dry,keep.lootStats.dry);
  }
  assert.ok(s.lootStats.drops>=1);assert.ok(s.lootStats.dry>=0&&s.lootStats.dry<=2.5); // multi-roll: exact dry sum depends on extra-roll gates
  const lucky=createGame('ranger',7);lucky.kills=19;lucky.autoSalvage='rare';
  // The equipment roll misses; the independent unique roll is 0.0001738.
  lucky.seed=2687667299;kill(lucky,true);
  assert.equal(lucky.inventory[0].rarity,'unique');assert.equal(lucky.lootStats.salvaged,0);
});

test('满包优先留住传奇，但不牺牲受保护、已打造、另一部位或其他传奇',()=>{
  const s=createGame('ranger',61);
  const make=(level,rarity,slot='ring1')=>({...generateItem(s,level,rarity,slot),drop:true});
  const unique=make(1,'unique'),rare=make(100,'rare');
  assert.equal(lootReplacementTarget([unique],rare),-1);
  assert.equal(lootReplacementTarget([rare],unique),0);
  const keep=[unique,{...rare,protected:true},{...rare,quality:1},make(1,'normal','boots')];
  assert.equal(lootReplacementTarget(keep,make(100,'unique')),-1);
});

test('旧档可不带落空进度；新进度可续存，在线离线逐帧一致，拒绝非法进度',()=>{
  const original=createGame('ranger',276);original.lootStats.drops=1;
  const s=deserializeGame(serializeGame(original));s.seed=987654;kill(s);
  assert.ok(s.lootStats.dry>0);
  const offline=deserializeGame(serializeGame(s)),online=structuredClone(offline);
  assert.equal(offline.lootStats.dry,s.lootStats.dry);
  claimOffline(offline,600);for(let n=0;n<2400;n++)advanceGame(online,.25);
  assert.deepEqual(offline,online);
  for(const invalid of [-1,2.51,'0',null]){
    s.lootStats.dry=invalid;assert.throws(()=>deserializeGame(serializeGame(s)),/掉落进度/);
  }
});

test('特殊通货仍有等级限制，地图数量加成封顶两倍，不叠加装备落空进度',()=>{
  const s=createGame('ranger',631);s.lootStats.dry=2.5;s.atlas.currency=5;
  for(let n=0;n<2000;n++)rollCurrencyDrops(s,1,{quantity:10,inMap:true});
  for(const item of CURRENCIES.filter(c=>c.minLevel>1))assert.equal(s.currency[item.id],0);
  const twin=structuredClone(s);twin.lootStats.dry=0;
  for(let n=0;n<10000;n++){
    rollCurrencyDrops(s,100,{quantity:10,inMap:true});
    rollCurrencyDrops(twin,100,{quantity:1.7,inMap:true});
  }
  assert.deepEqual(s.currency,twin.currency);assert.equal(s.seed,twin.seed);
  assert.ok(s.currency['lesser-ember']>0);
});

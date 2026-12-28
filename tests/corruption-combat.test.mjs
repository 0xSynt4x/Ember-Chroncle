import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem,perform,getStats,serializeGame,deserializeGame,advanceGame,claimOffline} from '../src/core/engine.mjs';
import {corruptionError,corruptionLines,grantCorruption} from '../src/items/corruption.mjs';
import {applyBase,ITEM_BASES,UNIQUE_BASES} from '../src/items/item-bases.mjs';
import {POB_UNIQUES} from '../src/items/pob-uniques.mjs';
import {gearStats} from '../src/items/equipment-stats.mjs';
import {socketGemInstance} from '../src/skills/gem-instances.mjs';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} != ${expected}`);
function equip(s,slot,base,corruptionMods){
  const item=generateItem(s,100,'normal',slot);
  applyBase(item,ITEM_BASES.find(def=>def.english===base));
  item.corrupted=true;
  item.corruptionMods=corruptionMods;
  s.inventory.push(item);
  const result=perform(s,'equip',{id:item.id});
  assert.ok(result.ok,result.message);
  return item;
}

for(const classId of ['duelist','witch'])test(`${classId} 基础暴击按攻击与法术区分，攻击击中回蓝只触发一次`,()=>{
  const s=createGame(classId,42);
  s.level=100;
  const before=getStats(s);
  equip(s,'gloves','Iron Gauntlets',[
    {id:'V2IncreasedAtackCriticalStrikeCorruption',values:[.52]},
    {id:'V2IncreasedSpellCriticalStrikeCorruption',values:[.77]},
  ]);
  equip(s,'ring1','Coral Ring',[{id:'V2ManaOnHitCorrupted',values:[6]}]);
  s.mana=50;
  s.running=true;
  const a=deserializeGame(serializeGame(s)),b=structuredClone(a);
  b.equipment.ring1=null;
  const attack=classId==='duelist';
  const r=getStats(a);
  near(r.critChance,before.critChance+(attack?.0052:.0077));
  assert.equal(r.manaPerHit,before.manaPerHit+(attack?6:0));
  for(let i=0;i<8&&!a.lastHit;i++){
    advanceGame(a,.25);
    advanceGame(b,.25);
  }
  assert.ok(a.lastHit?.amount>0);
  assert.deepEqual(a.lastHit,b.lastHit);
  near(a.mana-b.mana,attack?6:0);
});

test('腐化箭袋按物理伤害额外获得冰霜与闪电伤害，读档后两项都参与结算',()=>{
  const s=createGame('ranger',42);
  s.level=100;
  const before=getStats(s).damageParts;
  equip(s,'offhand','Serrated Arrow Quiver',[
    {id:'V2PhysicalDamageAddedAsColdCorrupted',values:[11]},
    {id:'V2PhysicalDamageAddedAsLightningCorrupted',values:[10]},
  ]);
  const {damageParts}=getStats(deserializeGame(serializeGame(s)));
  near(damageParts.physical,before.physical);
  near(damageParts.cold,before.physical*.11);
  near(damageParts.lightning,before.physical*.10);
});

test('戒指腐化持续伤害倍率提高流血和中毒秒伤，直击独立计算',()=>{
  const s=createGame('ranger',42);
  s.level=100;
  const before=getStats(s);
  equip(s,'ring1','Coral Ring',[{id:'V2DamageOverTimeMultiplierCorrupted',values:[15]}]);
  const after=getStats(deserializeGame(serializeGame(s)));
  assert.deepEqual(after.damageParts,before.damageParts);
  for(const kind of ['poison','bleed']){
    assert.ok(before.ailmentRates[kind]>0);
    near(after.ailmentRates[kind],before.ailmentRates[kind]*1.15);
  }
});

test('双属性词缀和全属性分别加算后向下取整，覆盖戒指基底原有生命',()=>{
  const s=createGame('scion',42);
  s.level=100;
  const before=getStats(s);
  equip(s,'ring1','Coral Ring',[
    {id:'V2IncreasedStrengthIntelligenceCorrupted_',values:[4,6]},
    {id:'V2IncreasedAllAttributesCorrupted',values:[5]},
  ]);
  const saved=deserializeGame(serializeGame(s));
  const r=getStats(saved);
  near(r.strengthPct,.09);
  near(r.dexterityPct,.05);
  near(r.intelligencePct,.11);
  assert.equal(r.strength,Math.floor(before.strength*1.09));
  assert.equal(r.dexterity,Math.floor(before.dexterity*1.05));
  assert.equal(r.intelligence,Math.floor(before.intelligence*1.11));
  assert.equal(gearStats(saved.equipment.ring1).global.maxHp,undefined);
});

test('盾牌腐化提升攻击格挡上限与四种抗性上限，法术格挡上限独立',()=>{
  const s=createGame('duelist',42);
  s.level=100;
  equip(s,'offhand','Splintered Tower Shield',[
    {id:'V2MaximumResistanceCorrupted',values:[1]},
    {id:'V2MaximumBlockCorruption',values:[1]},
  ]);
  const saved=deserializeGame(serializeGame(s));
  // Saturate the caps independently of the item's base and its rolled stats.
  saved.equipment.weapon.implicits=['block','spellBlock','resistance','chaosResistance'].map(stat=>({stat,value:2}));
  const r=getStats(saved);
  near(r.block,.76);
  near(r.spellBlock,.75);
  near(r.chaosResistance,.76);
  for(const key of ['fireResistance','coldResistance','lightningResistance'])near(r[key],r.resistCap+.01);
});

test('武器腐化只提高本地攻速与基础暴击，法术施放间隔和暴击保持不变',()=>{
  const s=createGame('witch',42);
  const wand=s.equipment.weapon;
  const before=getStats(s),raw=gearStats(wand);
  wand.corrupted=true;
  wand.corruptionMods=[
    {id:'V2LocalIncreasedAttackSpeedWandCorrupted_',values:[5]},
    {id:'V2LocalIncreasedCriticalStrikeChance1hCorrupted1',values:[18]},
  ];
  const saved=deserializeGame(serializeGame(s)),after=getStats(saved);
  const rolled=gearStats(saved.equipment.weapon);
  near(rolled.speed,raw.speed*1.05);
  near(rolled.crit,raw.crit*1.18);
  near(after.interval,before.interval);
  near(after.critChance,before.critChance);
});

test('腐化法杖的火焰法术等级作用于火球首击，换装和读档保留宝石自身进度',()=>{
  const s=createGame('witch',42);
  s.level=70;
  const cold=s.equipment.weapon;
  const fireballInstanceId=cold.sockets.gemIds[0];
  s.gemInstances[fireballInstanceId].xp=10;
  const fireballProgress=structuredClone(s.gemInstances[fireballInstanceId]);
  cold.corrupted=true;
  cold.corruptionMods=[{id:'V2GlobalIncreaseColdSpellSkillGemLevelCorrupted',values:[1]}];
  const fire=structuredClone(cold);
  fire.id=generateItem(s,1,'normal','weapon').id;
  fire.sockets.gemIds.fill(null);
  fire.corruptionMods=[{id:'V2GlobalIncreaseFireSpellSkillGemLevelCorrupted',values:[1]}];
  s.inventory.push(fire);

  function firstHit(state,expectedLevel){
    const saved=deserializeGame(serializeGame(state));
    assert.deepEqual(saved.gemInstances[fireballInstanceId],state.gemInstances[fireballInstanceId]);
    assert.equal(saved.gemInstances[fireballInstanceId].level,fireballProgress.level);
    assert.equal(getStats(saved).gemLevel,expectedLevel);
    saved.running=true;
    for(let i=0;i<16&&!saved.lastHit;i++)advanceGame(saved,.25);
    assert.ok(saved.lastHit?.raw>0);
    return saved.lastHit.raw;
  }

  const baseline=firstHit(s,1);
  const socketed=socketGemInstance(s,{itemId:fire.id,socketIndex:0,instanceId:fireballInstanceId});
  assert.ok(socketed.ok,socketed.message);
  assert.ok(perform(s,'equip',{id:fire.id}).ok);
  assert.ok(firstHit(s,2)>baseline);
  const returned=socketGemInstance(s,{itemId:cold.id,socketIndex:0,instanceId:fireballInstanceId});
  assert.ok(returned.ok,returned.message);
  assert.ok(perform(s,'equip',{id:cold.id}).ok);
  assert.equal(firstHit(s,1),baseline);
  assert.deepEqual(s.gemInstances[fireballInstanceId],fireballProgress);
});

test('传奇专属基底使用对应的腐化词池，天生腐化或镜像的传奇受保护',()=>{
  const s=createGame('witch',42);
  s.level=100;
  s.currency.vaal=3;s.currency.divine=3;
  s.inventory=UNIQUE_BASES.map(base=>{
    const def=POB_UNIQUES.find(entry=>entry.baseId===base.id);
    return generateItem(s,100,'unique',undefined,undefined,def.id);
  });
  for(const item of s.inventory){
    if(item.corrupted||item.mirrored){
      assert.match(corruptionError(s,item),/镜像或已腐化/);
      continue;
    }
    assert.equal(corruptionError(s,item),'',item.name);
    item.corrupted=true;
    grantCorruption(s,item,2);
    assert.equal(item.corruptionMods.length,2,item.name);
  }
  assert.deepEqual(deserializeGame(serializeGame(s)).inventory,s.inventory);
});

for(const double of [false,true])test(`corruption ${double?'pair':'single'} applies once, survives tainted chaos and offline combat`,()=>{
  const s=createGame('witch',931);s.level=100;s.currency.vaal=300;s.currency.divine=300;
  let item;
  for(let n=0;n<100;n++){
    item=generateItem(s,1,'rare','helmet');s.inventory=[item];
    assert.ok(perform(s,double?'double-corrupt':'craft',{id:item.id,currency:'vaal',confirm:true}).ok);
    if(item.corruptionMods)break;
  }
  const ids=structuredClone(item.corruptionMods);assert.equal(ids.length,double?2:1);
  assert.ok(perform(s,'equip',{id:item.id}).ok);
  const ref=structuredClone(s),helm=ref.equipment.helmet;
  helm.implicits=corruptionLines(helm).filter(line=>line.stat);delete helm.corruptionMods;
  assert.deepEqual(getStats(s),getStats(ref));s.running=true;
  const save=serializeGame(s),a=deserializeGame(save),b=deserializeGame(save);
  advanceGame(a,3600);claimOffline(b,3600);assert.ok(a.kills>0);
  assert.deepEqual(a,b);
  s.currency['tainted-chaos']=50;
  while(item.rarity==='rare'&&s.currency['tainted-chaos'])assert.ok(perform(s,'craft',{id:item.id,currency:'tainted-chaos'}).ok);
  assert.equal(item.rarity,'normal');assert.deepEqual(deserializeGame(serializeGame(s)).equipment.helmet.corruptionMods,ids);
});

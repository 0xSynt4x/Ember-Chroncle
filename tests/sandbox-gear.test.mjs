import test from 'node:test';
import assert from 'node:assert/strict';
import {makeSandbox} from '../src/core/sandbox.mjs';
import {editGear,filterGearBases,gearView} from '../src/core/sandbox-gear.mjs';
import {createGame,deserializeGame,advanceGame,claimOffline,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {SLOTS} from '../src/core/data.mjs';
import {makePobMod,pobModsForItem,pobModText,pobSpecialModsForItem,validatePobMod} from '../src/items/pob-mods.mjs';
import {ITEM_BASES,baseDefinition} from '../src/items/item-bases.mjs';

const byEnglish = name => ITEM_BASES.find(base => base.english === name);

test('sandbox search matches Chinese and English names and blocks empty results',()=>{
  const choices=['Driftwood Wand','Quartz Wand'].map(byEnglish).map(base=>({
    value:base.id,textContent:`${base.name} · ${base.requirements.level} 级 · ${base.english}`,
  }));
  const automatic={value:'',textContent:'自动选择基底'};
  const select={options:[automatic,...choices],value:''};
  const button={};
  const panel={querySelector:selector=>selector==='#sand-base'?select:button};
  const search=value=>filterGearBases({value,closest:()=>panel});
  search('  QUARTZ wand ');
  assert.equal(select.value,choices[1].value);
  assert.ok(choices[0].hidden&&choices[0].disabled);
  search('朽木');
  assert.equal(select.value,choices[0].value);
  search('不存在的法杖');
  assert.ok(button.disabled&&select.disabled);
  assert.equal(select.value,'');
  search('');
  assert.ok(!button.disabled&&!select.disabled);
  assert.ok(select.options.every(option=>!option.hidden));
});

test('sandbox choices and editing enforce the same slot, level and attributes (no class weapon gate)',()=>{
  const live=createGame('witch',931),s=makeSandbox(live);
  assert.equal(gearView(live,String,'weapon'),'');
  const quartz=byEnglish('Quartz Wand');
  const slot='weapon',op='blank';
  s.level=quartz.requirements.level-1;
  const low=gearView(s,String,slot);
  assert.match(low,/id="sand-base"/);
  assert.match(low,/id="sand-base-search"/);
  assert.ok(low.includes('Driftwood Wand'));
  const before=structuredClone(s);
  assert.ok(low.includes(`value="${byEnglish('Rusted Hatchet').id}"`),
    '武器无职业需求：女巫满足等级与三维即可选斧');
  for(const name of ['Quartz Wand','Iron Hat']){
    const baseId=byEnglish(name).id;
    assert.ok(!low.includes(`value="${baseId}"`));
    assert.equal(editGear(s,{slot,op,baseId}).ok,false,name);
    assert.deepEqual(s,before);
  }
  assert.equal(editGear(s,{slot,op,baseId:'invalid'}).ok,false);
  assert.deepEqual(s,before);
  s.level++;
  const missingInt=structuredClone(s);
  assert.ok(!gearView(s,String,slot).includes(`value="${quartz.id}"`));
  assert.equal(editGear(s,{slot,op,baseId:quartz.id}).ok,false);
  assert.deepEqual(s,missingInt);
  assert.ok(perform(s,'allocate-path',{nodeId:'pob-38176'}).ok);
  const ready=gearView(s,String,slot);
  const option=ready.split('<option').find(line=>line.includes(`value="${quartz.id}"`));
  assert.ok(option.includes(quartz.name)&&option.includes(quartz.english)&&option.includes('18 级'));
  assert.ok(editGear(s,{slot,op,baseId:quartz.id}).ok);
  const item=s.equipment.weapon;
  assert.equal(baseDefinition(item),quartz);
  assert.equal(item.level,s.level);
  assert.deepEqual(item.implicits.map(mod=>mod.stat),['coldMin','coldMax']);
  assert.deepEqual(item.prefixes,[]);
  assert.deepEqual(item.suffixes,[]);
});

test('试配副手在首个箭袋解锁前禁用，切换主手后按搭配筛选',()=>{
  const s=makeSandbox(createGame('ranger',931));
  const quiver=byEnglish('Serrated Arrow Quiver');
  const slot='offhand',op='blank';
  s.level=quiver.requirements.level-1;
  const html=gearView(s,String,slot);
  assert.match(html,/id="sand-base"[^>]*disabled/);
  assert.match(html,/data-op="blank"[^>]*disabled/);
  assert.match(html,/箭袋.*4 级/);
  const before=structuredClone(s);
  assert.equal(editGear(s,{slot,op}).ok,false);
  assert.deepEqual(s,before);
  s.level++;
  const ready=gearView(s,String,slot);
  assert.ok(ready.includes(quiver.english));
  assert.ok(!ready.includes('Goathide Buckler'));
  assert.ok(editGear(s,{slot,op}).ok);
  assert.equal(baseDefinition(s.equipment.offhand),quiver);
  assert.ok(editGear(s,{slot:'weapon',op,baseId:byEnglish('Glass Shank').id}).ok);
  assert.equal(s.equipment.offhand,null);
  const withDagger=gearView(s,String,slot);
  assert.ok(withDagger.includes('Goathide Buckler'));
  assert.ok(!withDagger.includes(quiver.english));
});

test('sandbox weapon swaps keep the socketed gem paused without fallback and keep inventory and combat RNG isolated',()=>{
  const live=createGame('scion',285),before=structuredClone(live),s=makeSandbox(live,true);
  assert.ok(perform(s,'support',{id:'guard'}).ok);
  const original=s.equipment.weapon;
  s.inventory.push({...structuredClone(original),id:'kept-in-bag'});
  s.inventoryLimit=s.inventory.length;
  const {skillId,seed,inventory}=s;
  const contents=structuredClone(inventory),supports=[...s.supports];
  const swap=baseId=>editGear(s,{slot:'weapon',op:'blank',baseId});
  assert.ok(swap(byEnglish('Driftwood Wand').id).ok);
  assert.equal(s.equipment.weapon.weaponType,'wand');
  // No fallback gem is swapped in: the same socketed gem stays, paused
  // by the incompatible trial weapon, and no saved-link state appears.
  assert.equal(s.skillId,skillId);
  assert.equal('savedLink' in s,false);
  assert.equal('sandboxSavedGem' in s,false);
  assert.ok(swap(original.baseId).ok);
  assert.equal(s.skillId,skillId);
  assert.equal(s.inventory,inventory);
  assert.deepEqual(s.inventory,contents);
  assert.equal(s.seed,seed);
  assert.deepEqual(live,before);
});

test('sandbox targets the selected ring slot and keeps the automatic base option',()=>{
  const s=makeSandbox(createGame('ranger',14),true);
  const ring=byEnglish('Coral Ring');
  assert.ok(editGear(s,{op:'blank',slot:'ring2',baseId:ring.id}).ok);
  assert.equal(baseDefinition(s.equipment.ring2),ring);
  assert.equal(s.equipment.ring1,null);
  const right=s.equipment.ring2;
  assert.ok(editGear(s,{op:'blank',slot:'ring1',baseId:''}).ok);
  assert.equal(s.equipment.ring2,right);
  assert.equal(s.equipment.ring1.rarity,'rare');
  assert.equal(s.inventory.length,0);
});

test('trial gear is isolated, tier bounded, reversible and excluded from save import',()=>{
  const live=createGame('witch',931),before=structuredClone(live),s=makeSandbox(live,true);
  assert.throws(()=>deserializeGame(serializeGame(s)),/沙盒/);
  assert.equal(editGear(live,{slot:'helmet',op:'blank'}).ok,false);
  const seed=s.seed;
  for(const {id:slot} of SLOTS)assert.ok(editGear(s,{slot,op:'blank'}).ok,slot);
  for(const [slot,maximum] of [['helmet',144],['body',189]]){
    const life=pobModsForItem(s.equipment[slot],'prefixes').find(def=>def.stat==='maxHp'&&def.tier===1);
    const base=getStats(s);
    const add=tier=>editGear(s,{op:'add',tier,slot,mod:life.series});
    assert.equal(add(0).ok,false);
    assert.ok(add('1').ok);
    const [rolled]=s.equipment[slot].prefixes;
    assert.equal(rolled.id,life.id);
    assert.equal(rolled.value,maximum);
    validatePobMod(s.equipment[slot],'prefixes',rolled);
    assert.ok(getStats(s).maxHp>base.maxHp);
    assert.equal(add(2).ok,false);
    assert.ok(editGear(s,{op:'remove',slot,mod:life.id}).ok);
    assert.deepEqual(getStats(s),base);
  }
  assert.equal(s.seed,seed);assert.deepEqual(live,before);
});

// 600s sim: a full hour at level 100 takes >400s of tick time in this
// VM (advance + offline), past the per-file harness timeout; parity and
// jewel-socketed fighting are what this test pins.
test('trial build with jewels can fight with exact offline parity',()=>{
  const live=createGame('witch',931),before=structuredClone(live),s=makeSandbox(live,true);
  assert.ok(perform(s,'allocate-path',{nodeId:'witch-1-5'}).ok);
  s.jewelBag.push({id:'sandbox-jewel',kind:'normal',base:'cobalt',level:50,
    rarity:'magic',affixes:[],name:'普通珠宝'});
  assert.ok(perform(s,'jewel',{branch:'witch',id:'sandbox-jewel'}).ok);
  s.running=true;const copy=structuredClone(s);advanceGame(s,600);claimOffline(copy,600);
  assert.ok(s.kills>0);assert.deepEqual(s,copy);assert.deepEqual(live,before);
});

test('trial gear excludes occupied essence groups and preserves fixed modifiers',()=>{
  const s=makeSandbox(createGame('scion',931),true);
  assert.ok(editGear(s,{slot:'amulet',op:'blank'}).ok);
  const item=s.equipment.amulet;
  const natural=pobModsForItem(item);
  const source=pobSpecialModsForItem(item,'essence').find(def=>natural.some(other=>other.group===def.group));
  item[source.side].push(makePobMod(item,source.id,()=>.5));
  const before=structuredClone(item);
  const html=gearView(s,String,'amulet');
  for(const def of natural.filter(other=>other.group===source.group)){
    assert.equal(editGear(s,{slot:'amulet',op:'add',mod:def.series,tier:def.tier}).ok,false);
    assert.ok(!html.includes(`value="${def.series}"`));
  }
  assert.equal(editGear(s,{slot:'amulet',op:'remove',mod:source.id}).ok,false);
  assert.deepEqual(s.equipment.amulet,before);
  const other=natural.find(def=>def.group!==source.group&&def.ranges.length>1);
  assert.ok(editGear(s,{slot:'amulet',op:'add',mod:other.id,tier:other.tier}).ok);
  const added=s.equipment.amulet[other.side].at(-1);
  assert.deepEqual(added.values,other.ranges.map(range=>range.max));
  assert.ok(gearView(s,String,'amulet').includes(pobModText(added)));
});

test('low level equipment offers exactly its legal PoB series and tiers',()=>{
  const s=makeSandbox(createGame('witch',931));
  const slot='weapon';
  assert.ok(editGear(s,{slot,op:'blank',baseId:byEnglish('Driftwood Wand').id}).ok);
  const item=s.equipment[slot],pool=pobModsForItem(item);
  const html=gearView(s,text=>String(text).replaceAll('"','&quot;'),slot);
  const select=html.split('id="sand-mod"')[1].split('</select>')[0];
  const options=[...select.matchAll(/<option value="([^"]+)" data-tiers="([^"]+)">/g)];
  assert.equal(options.length,new Set(pool.map(def=>def.series)).size);
  assert.ok(pool.some(def=>def.tier>1));
  for(const [,series,json] of options){
    const offered=JSON.parse(json.replaceAll('&quot;','"'));
    const allowed=pool.filter(def=>def.series===series).sort((a,b)=>a.tier-b.tier);
    assert.deepEqual(offered.map(([tier])=>tier),allowed.map(def=>def.tier));
    for(const [tier,label] of offered){
      const entry=allowed.find(def=>def.tier===tier);
      const copy=structuredClone(s);
      assert.ok(editGear(copy,{op:'add',slot,mod:series,tier}).ok);
      const [added]=copy.equipment[slot][entry.side];
      assert.equal(added.id,entry.id);
      assert.deepEqual(added.values,entry.ranges.map(range=>range.max));
      assert.ok(label.includes(pobModText(added)));
      validatePobMod(item,entry.side,added);
    }
  }
  const lower=pool.find(def=>def.tier>1);
  assert.equal(editGear(s,{slot,op:'add',mod:lower.id,tier:1}).ok,false);
  assert.deepEqual(item.prefixes,[]);
  assert.deepEqual(item.suffixes,[]);
});

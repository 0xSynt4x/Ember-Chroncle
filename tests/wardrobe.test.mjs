import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem,advanceGame,bulkSalvagePlan,perform,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {itemDetail,bagItems,bagCard,influenceName} from '../src/items/wardrobe.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {makePobMod,pobModsForItem,pobSpecialModsForItem} from '../src/items/pob-mods.mjs';
import {eldritchLines,rollEldritch} from '../src/items/pob-eldritch.mjs';
import {grantCorruption,corruptionLines} from '../src/items/corruption.mjs';
import {pobUniqueLines} from '../src/items/pob-uniques.mjs';
import {generateMap} from '../src/core/systems.mjs';

const filters={rarity:'all',slot:'all',query:''};
test('六种势力的中文名称可直接用于装备标签和确认框',()=>{
  const ids=['crusader','redeemer','hunter','warlord','shaper','elder'];
  assert.deepEqual(ids.map(influenceName),['圣战者','救赎者','狩猎者','督军','塑界者','裂界者']);
});

function candidate(s,english){
  const base=ITEM_BASES.find(b=>b.english===english);
  const slot=base.slot==='ring'?'ring1':base.slot;
  const item=generateItem(s,base.requirements.level,'normal',slot,base.weaponType);
  applyBase(item,base);
  s.inventory.push(item);
  return item;
}

test('hover and details show only unmet requirements in red, gem-card style',()=>{
  const s=createGame('witch',41);
  s.level=10;
  const item=candidate(s,'Quartz Wand');
  const detail=itemDetail(s,item,null,String,{detail:true});
  for(const {html} of [detail,itemDetail(s,item,null,String)]){
    assert.match(html,/石英法杖/);
    assert.doesNotMatch(html,/Quartz Wand/); // 全中文定版，不再带英文基底名
    assert.match(html,/法杖/);
    assert.match(html,/每秒攻击次数：<span class="prop-value">1\.45<\/span>/);
    assert.doesNotMatch(html,/PoB|游戏穿戴/);
    assert.match(html,/plate-requirements">需求：<span class="req-unmet">等级 18<\/span> · <span class="req-unmet">智慧 65<\/span>/);
    assert.match(html,/等级 18（还差 8）、智慧 65（还差 33）/);
  }
  // 孔位板在详情卡上逐孔对位；悬浮卡靠行囊格子上的孔位覆盖层。
  assert.match(detail.html,/aria-label="插槽：蓝孔、蓝孔、红孔"/);
  assert.match(detail.actions,/data-action="equip"[^>]*disabled/);
  assert.match(bagCard(s,item,String),/智慧 65（还差 33）/);
  assert.doesNotMatch(bagCard(s,item,String),/data-level=/);
  s.level=100;
  const sword=candidate(s,'Vaal Greatsword');
  const rejected=itemDetail(s,sword,null,String,{detail:true});
  assert.match(rejected.html,/瓦尔巨剑/);
  assert.match(rejected.html,/aria-label="插槽：绿孔"/);
  assert.doesNotMatch(rejected.html,/PoB|游戏穿戴/);
  assert.doesNotMatch(rejected.html,/职业不符/);
  assert.match(rejected.html,/力量/);
  assert.match(rejected.actions,/data-action="equip"[^>]*disabled/);
  const quiver=candidate(s,'Serrated Arrow Quiver');
  assert.doesNotMatch(itemDetail(s,quiver,null,String).html,/gem-socket/); // 箭袋无孔位板
});

test('hover compares with the worn piece without stat deltas, detail card stays single',()=>{
  const s=createGame('witch',52);
  s.level=100;
  const worn=candidate(s,'Moonstone Ring');
  s.equipment.ring1=worn;
  s.inventory.splice(s.inventory.indexOf(worn),1);
  const item=candidate(s,'Paua Ring');
  const hover=itemDetail(s,item,'ring1',String).html;
  assert.equal(hover.match(/class="plate /g).length,2);
  assert.match(hover,/plates paired/);
  assert.ok(hover.includes(`<h3>${worn.name}</h3>`));
  assert.ok(hover.includes(`<h3>${item.name}</h3>`));
  assert.match(hover,/已装备 · 左戒/);
  assert.match(hover,/新装备 · 左戒/);
  // No top stat-delta row (2026-12-30); bottom labels tell the pair apart.
  assert.doesNotMatch(hover,/class="impact"/);
  assert.match(hover,/plate-new[\s\S]*plate-compare-label">新装备<\/footer>/);
  assert.match(hover,/plate-equipped[\s\S]*plate-compare-label">已装备<\/footer>/);
  // DOM order is new-then-equipped; the hover layer flips visually so
  // the candidate stays on the mouse side.
  assert.ok(hover.indexOf('plate-new')<hover.indexOf('plate-equipped'));
  const {html,title}=itemDetail(s,item,'ring1',String,{detail:true});
  assert.equal(html.match(/class="plate /g).length,1);
  assert.ok(html.includes(`<h3>${item.name}</h3>`));
  assert.ok(!html.includes(`<h3>${worn.name}</h3>`));
  assert.doesNotMatch(html,/class="impact"|ring-target|换装对比|equipment-comparison/);
  assert.equal(title,'左戒');
  // Empty target slot: hover is just the candidate, no compare row.
  const empty=itemDetail(s,item,'ring2',String).html;
  assert.equal(empty.match(/class="plate /g).length,1);
  assert.doesNotMatch(empty,/class="impact"|plates paired/);
});
test('both rings share a filter but inspection and the equip button honor the chosen hand',()=>{
  const s=createGame('ranger',42);s.level=40;
  for(const id of ['ring1','ring2']){
    s.equipment[id]=generateItem(s,20,'rare',id);
    s.inventory.push(generateItem(s,32,'rare',id));
  }
  const before=structuredClone(s);
  for(const slot of ['ring1','ring2']){
    const rings=bagItems(s,{...filters,slot});assert.equal(rings.length,2);
    const item=rings[0],{html,actions}=itemDetail(s,item,slot,String,{detail:true});
    assert.ok(!html.includes(`<h3>${s.equipment[slot].name}</h3>`));
    assert.ok(html.includes(`<h3>${item.name.split(' · ')[0]}</h3>`));
    assert.ok(actions.includes(`data-slot="${slot}"`));
    assert.equal(html.match(/class="plate /g).length,1);
    assert.doesNotMatch(html.split('<details')[0],/范围 [^<]*·/);
    assert.doesNotMatch(itemDetail(s,item,slot,String).html,/范围 [^<]*·/);
    assert.match(itemDetail(s,item,slot,String,{advanced:true}).html,/范围/);
  }
  assert.deepEqual(s,before);
});
test('an unwearable piece explains the exact modifier level requirement without promising a swap',()=>{
  const s=createGame('ranger',10),i=candidate(s,'Iron Ring');
  i.level=100;i.rarity='magic';
  i.suffixes=[makePobMod(i,'Strength9',()=>0)];
  const {html,actions}=itemDetail(s,i,null,String,{detail:true});
  assert.match(html,/穿戴需要等级 65（还差 64）/);assert.doesNotMatch(html,/可穿戴|class="impact"/);
  assert.doesNotMatch(html,/PoB|游戏穿戴/);
  assert.match(html,/plate-requirements">需求：<span class="req-unmet">等级 65<\/span>/);
  assert.match(actions,/data-action="equip"[^>]*disabled/);
  assert.match(bagCard(s,i,String),/data-level="65"/);
});

test('one-handed weapons equip into the preferred hand, including the offhand inventory filter',()=>{
  const s=createGame('witch',10);
  const item=candidate(s,'Driftwood Wand');
  const twoHanded=candidate(s,'Vaal Greatsword');
  assert.deepEqual(bagItems(s,{...filters,slot:'offhand'}),[item]);
  const before=structuredClone(s);
  for(const slot of ['weapon','offhand']){
    const {html,actions}=itemDetail(s,item,slot,String,{detail:true});
    assert.doesNotMatch(html,/ring-target|比较/);
    assert.ok(html.includes(`data-slot="${slot}"`));
    assert.ok(actions.includes(`data-slot="${slot}"`));
    assert.doesNotMatch(actions,/data-action="equip"[^>]*disabled/);
  }
  assert.doesNotMatch(itemDetail(s,twoHanded,null,String,{detail:true}).html,/ring-target/);
  assert.deepEqual(s,before);
  assert.ok(perform(s,'equip',{id:item.id,slot:'offhand'}).ok);
  const worn=itemDetail(s,item,null,String,{detail:true});
  assert.ok(worn.html.includes('data-slot="offhand"'));
  assert.doesNotMatch(worn.html,/ring-target/);
  assert.match(worn.actions,/data-action="unequip"/);
});

test('hybrids expose each roll, the base-specific tier, spawn weights and blocked groups',()=>{
  const s=createGame('witch',51);s.level=100;
  const item=candidate(s,'Quartz Wand');
  item.level=100;item.rarity='rare';
  const hybrid='LocalIncreasedPhysicalDamagePercentAndAccuracyRating1';
  item.prefixes=[hybrid,'LocalAddedPhysicalDamage1'].map(id=>makePobMod(item,id,()=>0));
  // All ordinary Quartz Wand suffixes now resolve. Keep the unimplemented
  // triggered skill as a real essence roll in both compact and expanded views.
  item.suffixes=[makePobMod(item,'essence:20:8:FireBurstOnHitEssence1',()=>0)];
  const detail=itemDetail(s,item,null,String,{detail:true}).html;
  const advanced=itemDetail(s,item,null,String,{advanced:true}).html;
  for(const html of [detail,advanced]){
    assert.match(html,/物理伤害提高 15%/);
    assert.match(html,/命中值 \+16/);
    assert.match(html,/（未结算）/);
    assert.doesNotMatch(html,/局部/);
  }
  assert.doesNotMatch(detail.split('<details')[0],/前缀 T8|范围 [^<]*·|权重/);
  assert.match(advanced,/前缀 T8/);
  assert.match(advanced,/范围 物理伤害提高 15–19%/);
  assert.match(advanced,/命中值 16–20/);
  assert.match(advanced,/攻击附加 1 至 2–3 物理伤害/);
  assert.match(advanced,/自然生成 · 物等 1 起 · 权重 500/);
  assert.match(detail,/与已有 T8 词缀互斥/);
  assert.doesNotMatch(detail,/区域专属|区域词缀/);
  assert.doesNotMatch(advanced,/可洗词缀/);
  assert.deepEqual(bagItems(s,{...filters,query:'Quartz t8 命中值'}),[item]);
  assert.deepEqual(bagItems(s,{...filters,query:'T9 命中值'}),[]);
});

test('essence, bench, veiled and influenced rolls keep their source and modifier names',()=>{
  const s=createGame('witch',52);s.level=100;
  const item=candidate(s,'Quartz Wand');
  item.level=100;item.rarity='rare';item.influences=['crusader'];
  const options=['essence','bench','veiled'].map(source=>pobSpecialModsForItem(item,source)[0]);
  options.push(pobModsForItem(item).find(d=>d.influence==='crusader'));
  for(const def of options)item[def.side].push(makePobMod(item,def.id,()=>0));
  const html=itemDetail(s,item,null,String,{advanced:true}).html;
  for(const label of ['精华 · 低语憎恨精华','工艺台','隐匿','势力 · 圣战者'])assert.ok(html.includes(label),label);
  for(const def of options){
    if(def.artisan==='veiled'){
      // Unknown until unveiled: only the side is shown, never the mod.
      assert.ok(html.includes(def.side==='prefixes'?'隐匿前缀':'隐匿后缀'));
      assert.ok(!html.includes(def.group));
      continue;
    }
    assert.ok(!html.includes(def.name), def.name);
    assert.ok(html.includes(`权重 ${def.weight}`));
  }
});

test('六种势力通货与两种地图势力生成的装备在读档后可按势力与阶级搜索',()=>{
  for(const id of ['crusader','redeemer','hunter','warlord','shaper','elder']){
    const s=createGame('witch',931);
    s.level=100;
    
    const map=id==='shaper'||id==='elder';
    const item=generateItem(s,100,'rare','ring1',undefined,undefined,map?id:undefined);
    s.inventory.push(item);
    if(map){
      assert.ok(Object.hasOwn(s.currency,id),`${id} 崇高石通货存在`);
    }else{
      s.currency[id]=1;
      assert.ok(perform(s,'craft',{id:item.id,currency:id}).ok);
      assert.equal(s.currency[id],0);
    }
    const loaded=deserializeGame(serializeGame(s));
    const [gear]=loaded.inventory;
    assert.deepEqual(gear,item);
    assert.deepEqual(gear.influences,[id]);
    const roll=[...gear.prefixes,...gear.suffixes].find(a=>a.influence===id);
    const def=pobModsForItem(gear).find(d=>d.id===roll.id);
    const name=influenceName(id);
    const card=bagCard(loaded,gear,String);
    assert.ok(card.includes(name));
    assert.equal(card.includes('异界地图掉落'),map);
    const html=itemDetail(loaded,gear,null,String,{advanced:true}).html;
    assert.ok(html.includes(`势力 · ${name} · 物等 ${def.level} 起`));
    for(const query of [id,`${name} T${roll.tier}`,map?`${name} 异界地图掉落`:name]){
      assert.deepEqual(bagItems(loaded,{...filters,query}),[gear]);
    }
  }
});

test('T16 击杀实际掉落塑界者和裂界者稀有装备，同种子剧情击杀不附带地图势力',()=>{
  for(const [seed,id] of [[89,'shaper'],[62,'elder']])for(const map of [true,false]){
    const s=createGame('witch',930);
    s.level=100;
    s.zoneId=s.highestZone=s.bosses.length-1;
    s.bosses.fill(1);s.autoSalvage='off';s.autoSellTier=-1;
    if(map){
      s.maps.push(generateMap(s,16));
      assert.ok(perform(s,'map-start',{id:s.maps[0].id}).ok);
    }
    s.running=true;
    advanceGame(s,.25);
    s.seed=seed;
    Object.assign(s.enemy,{hp:1,ailments:[{kind:'bleed',rate:1e4,remaining:1}]});
    advanceGame(s,.25);
    const loaded=deserializeGame(serializeGame(s));
    assert.equal(loaded.kills,1);
    assert.deepEqual(loaded.inventory,s.inventory);
    if(map){
      const [drop]=loaded.inventory;
      assert.equal(drop.drop,true);
      assert.equal(drop.rarity,'rare');
      assert.deepEqual(drop.influences,[id]);
      assert.equal([...drop.prefixes,...drop.suffixes].some(a=>a.influence===id),true);
      assert.ok(bagCard(loaded,drop,String).includes(`${influenceName(id)} · 异界地图掉落`));
    }else{
      for(const drop of loaded.inventory){
        assert.deepEqual(drop.influences??[],[]);
        assert.equal([...drop.prefixes,...drop.suffixes].some(a=>a.influence),false);
      }
    }
  }
});

test('传奇自带双势力标记可检索且独立于稀有装备掉落来源',()=>{
  const s=createGame('witch',42);s.level=100;
  const chest=generateItem(s,100,'unique','body',undefined,'pob/unique/body/The Eternity Shroud');
  s.inventory.push(chest);
  const card=bagCard(s,chest,String);
  assert.match(card,/塑界者 · 裂界者/);
  assert.doesNotMatch(card,/异界地图掉落/);
  assert.deepEqual(bagItems(s,{...filters,query:'塑界者 裂界者'}),[chest]);
});

test('unique rolls replace the ordinary base implicit in filters, hover, and inspection',()=>{
  const s=createGame('witch',32);s.level=100;
  const item=generateItem(s,100,'unique','ring1',undefined,'pob/unique/ring/Circle of Ambition');
  s.inventory.push(item);
  assert.equal(item.implicits[0].stat,'resistance');
  const {html}=itemDetail(s,item,null,String,{detail:true});
  assert.match(html,/野心之环/);
  // 捷技能词条已接线生效，不再标未生效。
  assert.match(html,/雷霆之捷的增益效果提高/);
  assert.doesNotMatch(html,/（未生效）/);
  assert.doesNotMatch(html,/<b>隐式<\/b>|可洗词缀/);
  assert.doesNotMatch(itemDetail(s,item,null,String).html,/<b>隐式<\/b>/);
  assert.deepEqual(bagItems(s,{...filters,query:'Herald of Thunder'}),[item]);
  assert.deepEqual(bagItems(s,{...filters,query:'元素抗性 +9%'}),[]);
});

test('both real eldritch rolls replace the base implicit for search, cards, and the detail card',()=>{
  const s=createGame('witch',72);s.level=100;
  const item=candidate(s,'Astral Plate');
  assert.equal(item.implicits[0].stat,'resistance');
  item.eldritch.ember=rollEldritch(item,'ember',1,()=>0);
  item.eldritch.ichor=rollEldritch(item,'ichor',2,()=>0);
  const lines=eldritchLines(item);
  assert.equal(lines.length,2);
  assert.ok(itemDetail(s,item,null,String,{advanced:true}).html.includes(lines[0]));
  for(const html of [itemDetail(s,item,null,String).html,bagCard(s,item,String)]){
    for(const line of lines)assert.ok(html.includes(line.replace(/^(焚界者|灭界者) \d+ 阶 · /,'')),line);
    assert.doesNotMatch(html,/<b>隐式<\/b>|NaN/);
  }
  assert.deepEqual(bagItems(s,{...filters,query:'焚界者 灭界者'}),[item]);
  assert.deepEqual(bagItems(s,{...filters,query:'元素抗性'}),[]);
});
test('corruption replaces base, eldritch and unique implicits in item views and saved inventory search',()=>{
  for(const source of ['base','eldritch','unique']){
    const s=createGame('witch',777);s.level=100;
    const item=source==='unique'
      ?generateItem(s,100,'unique','weapon','wand','pob/unique/wand/Lifesprig')
      :candidate(s,'Astral Plate');
    s.inventory=[item];
    item.level=100;
    if(source==='eldritch')item.eldritch.ember=rollEldritch(item,'ember',1,()=>0);
    item.corrupted=true;
    const oldText=source==='unique'?pobUniqueLines(item).find(line=>line.implicit).original:
      source==='eldritch'?'焚界者':'元素抗性';
    assert.deepEqual(bagItems(s,{...filters,query:oldText}),[item]);
    grantCorruption(s,item,2);
    const saved=deserializeGame(serializeGame(s));
    const [gear]=saved.inventory;
    const lines=corruptionLines(gear).filter(line=>line.text);
    assert.ok(lines.length>=2);
    if(!lines.some(line=>line.text.includes(oldText)||line.name?.includes(oldText)))assert.deepEqual(bagItems(saved,{...filters,query:oldText}),[]);
    const card=bagCard(saved,gear,String);
    const detail=itemDetail(saved,gear,null,String,{detail:true}).html;
    const hover=itemDetail(saved,gear,null,String).html;
    for(const line of lines){
      assert.deepEqual(bagItems(saved,{...filters,query:line.text}),[gear]);
      assert.ok(detail.includes(line.text));
      assert.ok(itemDetail(saved,gear,null,String,{advanced:true}).html.includes(line.text));
      assert.ok(hover.includes(line.text));
    }
    assert.ok(card.includes(lines[0].text));
    for(const html of [detail,hover]){
      assert.equal(html.match(/<b>腐化<\/b>/g)?.length??0,0);
      assert.doesNotMatch(html,/焚界者|NaN|undefined/);
    }
  }
});

test('search does not mutate or reorder the bag or widen the salvage selection',()=>{
  const s=createGame('witch',23);
  for(const id of ['belt','ring1','ring2','helmet'])s.inventory.push(generateItem(s,10,'rare',id));
  s.inventory[1].protected=true;
  const before=structuredClone(s),matches=bagItems(s,{...filters,query:'稀有 戒指'});
  assert.equal(matches.length,2);
  assert.deepEqual(bulkSalvagePlan(s,{ids:matches.map(i=>i.id)}).ids,[s.inventory[2].id]);
  assert.deepEqual(s,before);
});
test('replaced loot is a fresh arrival even when the original slot is at the front',()=>{
  const s=createGame('ranger',101);s.level=40;s.running=true;
  const slots=Object.keys(s.equipment);
  while(s.inventory.length<s.inventoryLimit){
    const item=generateItem(s,1,'normal',slots[s.inventory.length%slots.length]);
    item.drop=true;s.inventory.push(item);
  }
  const original=new Set(s.inventory.map(i=>i.id));
  for(let n=0;n<300&&!s.lootStats.replacements;n++)advanceGame(s,1);
  assert.ok(s.lootStats.replacements);assert.equal(s.inventory.length,s.inventoryLimit);
  assert.equal(original.has(bagItems(s,filters).at(-1).id),false);
});

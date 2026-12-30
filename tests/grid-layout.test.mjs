import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,deserializeGame,generateItem,perform,serializeGame} from '../src/core/engine.mjs';
import {ITEM_BASES_ALL,UNIQUE_BASES,applyBase} from '../src/items/item-bases.mjs';
import {gridCell,organizeBag} from '../src/items/wardrobe.mjs';
import {
  SIZE_BY_TYPE,itemSize,shieldSize,bowSize,twoHandWeaponSize,oneHandWeaponSize,canPlace,findFreeSpot,ensureGridLayout,validateGridLayout,
  moveItem,organizeGrid,gridOccupancy,stashPageCount,settleItem,
} from '../src/items/grid-layout.mjs';

const ALL_BASES=[...ITEM_BASES_ALL,...UNIQUE_BASES];
function itemOnBase(s,english){
  const def=ALL_BASES.find(b=>b.english===english);
  assert.ok(def,`基底 ${english} 存在`);
  const slot=def.slot==='ring'?'ring1':def.slot;
  const item=generateItem(s,80,'rare',slot,def.weaponType);
  applyBase(item,def,()=>.5);
  return item;
}
const flask=(id,baseId='life-small')=>({id,baseId,name:baseId,level:1,rarity:'normal',quality:0,affixes:[]});

test('尺寸表与原版一致：腰带宽2高1，逐基底类型核对',()=>{
  const s=createGame('ranger',11);
  // 锁链腰带占 2 格（宽 2 高 1），不是 4 格。
  const chainBelt=itemOnBase(s,'Chain Belt');
  assert.deepEqual(itemSize(chainBelt),{w:2,h:1});
  const html=gridCell(s,chainBelt,String);
  assert.match(html,/grid-column:span 2;grid-row:span 1/);
  // Every base in the data resolves to the PoE1 footprint of its type;
  // thrusting swords (dexterity-only One Handed Sword) are the 1x4 ones.
  for(const def of ALL_BASES){
    const expected=def.type==='Shield'
      ?[shieldSize(def).w,shieldSize(def).h]
      :def.type==='Bow'
        ?[bowSize(def).w,bowSize(def).h]
      :twoHandWeaponSize(def)
        ?[twoHandWeaponSize(def).w,twoHandWeaponSize(def).h]
      :oneHandWeaponSize(def)
        ?[oneHandWeaponSize(def).w,oneHandWeaponSize(def).h]
        :SIZE_BY_TYPE[def.type];
    assert.ok(expected,`类型 ${def.type} 有尺寸定义`);
    assert.deepEqual(itemSize({slot:def.slot,baseId:def.id,weaponType:def.weaponType}),
      {w:expected[0],h:expected[1]},`${def.english} (${def.type})`);
  }
  const byEnglish=name=>itemSize(itemOnBase(s,name));
  assert.deepEqual(byEnglish('Jewelled Foil'),{w:1,h:4});
  assert.deepEqual(byEnglish('Glass Shank'),{w:1,h:3});
  assert.deepEqual(byEnglish('Driftwood Wand'),{w:1,h:3});
  assert.deepEqual(byEnglish('Nailed Fist'),{w:2,h:2});
  assert.deepEqual(byEnglish('Void Sceptre'),{w:2,h:3});
  // 双手斧/锤/剑、长杖原版 2x4，仅 Corroded Blade/Gnarled Branch
  // 例外 1x4（2026-12-31 用户拍板全修，Wiki+图标比例互证）；
  // 弓原版 2x4，仅粗制/短弓/林地/茂林四把例外 2x3。
  for(const name of ['Stone Axe','Vaal Axe','Driftwood Maul',
    'Coronal Maul','Longsword','Exquisite Blade','Primitive Staff',
    'Judgement Staff'])
    assert.deepEqual(byEnglish(name),{w:2,h:4},name+' 2x4');
  for(const name of ['Corroded Blade','Gnarled Branch'])
    assert.deepEqual(byEnglish(name),{w:1,h:4},name+' 例外 1x4');
  const twoHandDefs=ALL_BASES.filter(d=>twoHandWeaponSize(d));
  assert.equal(twoHandDefs.length,88,'双手斧锤剑长杖基底 88 件');
  assert.equal(twoHandDefs.filter(d=>twoHandWeaponSize(d).w===1).length,2,
    '1x4 双手例外恰两件');
  // 单手例外 1x3（2026-12-31 用户拍板全修，图标 32x96 互证）：
  // 共 17 件，同类非例外仍 2x3，细剑 1x4 不在此列。
  const slim1x3=['Rusted Hatchet',
    'Driftwood Club','Tribal Club','Spiked Club','Petrified Club',
    'Barbed Club','Ancestral Club','Tenderizer',
    'Rusted Sword','Copper Sword','Sabre','Variscite Blade','Cutlass',
    'Gemstone Sword','Corsair Sword','Ghostflame Blade',
    'Driftwood Sceptre'];
  for(const name of slim1x3)
    assert.deepEqual(byEnglish(name),{w:1,h:3},name+' 例外 1x3');
  for(const name of ['Jade Hatchet','Stone Hammer','Broad Sword',
    'Darkwood Sceptre','Hook Sword',"Charan's Sword"])
    assert.deepEqual(byEnglish(name),{w:2,h:3},name+' 非例外 2x3');
  const oneHandDefs=ALL_BASES.filter(d=>oneHandWeaponSize(d));
  assert.equal(oneHandDefs.filter(d=>{
    const s=oneHandWeaponSize(d);return s.w===1&&s.h===3;
  }).length,17,'1x3 单手例外恰 17 件');
  for(const name of ['Crude Bow','Short Bow','Grove Bow','Thicket Bow'])
    assert.deepEqual(byEnglish(name),{w:2,h:3},name+' 例外 2x3');
  for(const name of ['Long Bow','Composite Bow','Bone Bow','Recurve Bow',
    'Decurve Bow','Compound Bow','Ivory Bow','Citadel Bow','Ranger Bow',
    'Spine Bow','Maraketh Bow'])
    assert.deepEqual(byEnglish(name),{w:2,h:4},name+' 2x4');
  // 逐弓基底：例外恰好四把，其余全 2x4。
  const bowDefs=ALL_BASES.filter(d=>d.type==='Bow');
  assert.equal(bowDefs.filter(d=>bowSize(d).h===3).length,4,'2x3 弓恰四把');
  assert.ok(bowDefs.every(d=>bowSize(d).w===2));
  // 盾按家族原版占格（2026-12-31 用户拍板）：塔盾 2x4、圆/风筝 2x3、
  // 轻盾/法盾/钉盾 2x2；爪 2x2、权杖 2x3 上面已核。
  assert.deepEqual(byEnglish('Colossal Tower Shield'),{w:2,h:4});
  assert.deepEqual(byEnglish('Spiny Round Shield'),{w:2,h:3});
  assert.deepEqual(byEnglish('Archon Kite Shield'),{w:2,h:3});
  assert.deepEqual(byEnglish('Goathide Buckler'),{w:2,h:2});
  assert.deepEqual(byEnglish('Titanium Spirit Shield'),{w:2,h:2});
  assert.deepEqual(byEnglish('Supreme Spiked Shield'),{w:2,h:2});
  assert.deepEqual(byEnglish('Spiked Bundle'),{w:2,h:2});
  // 回退路径同口径：无基底时 weaponType 定爪/权杖/法杖（主副手一致），
  // 副手无 weaponType 且无基底（家族未知）走通用盾 2x2；只有 baseId
  // 也能按盾家族定尺寸。
  for(const slot of ['weapon','offhand']){
    assert.deepEqual(itemSize({slot,weaponType:'claw'}),{w:2,h:2},slot+' claw');
    assert.deepEqual(itemSize({slot,weaponType:'sceptre'}),{w:2,h:3},slot+' sceptre');
    assert.deepEqual(itemSize({slot,weaponType:'wand'}),{w:1,h:3},slot+' wand');
    assert.deepEqual(itemSize({slot,weaponType:'bow'}),{w:2,h:4},slot+' bow 回退 2x4');
    assert.deepEqual(itemSize({slot,weaponType:'staff'}),{w:2,h:4},slot+' staff 回退 2x4');
  }
  // axe/mace/sword 回退不分单双手：无双手标记按单手 2x3，
  // 带 twoHanded 标记（过滤器同口径字段）按双手 2x4。
  for(const weaponType of ['axe','mace','sword']){
    assert.deepEqual(itemSize({slot:'weapon',weaponType}),{w:2,h:3},
      weaponType+' 无标记回退 2x3');
    assert.deepEqual(itemSize({slot:'weapon',weaponType,twoHanded:true}),
      {w:2,h:4},weaponType+' 双手回退 2x4');
  }
  assert.deepEqual(itemSize({slot:'offhand'}),{w:2,h:2});
  const towerDef=ALL_BASES.find(b=>b.english==='Colossal Tower Shield');
  assert.deepEqual(itemSize({baseId:towerDef.id}),{w:2,h:4});
  // 药剂/酊剂 1x2，宝石/珠宝/通货 1x1。
  assert.deepEqual(itemSize(flask('f1')),{w:1,h:2});
  assert.deepEqual(itemSize({id:'t1',kind:'tincture',baseId:'oak',affixes:[]}),{w:1,h:2});
  assert.deepEqual(itemSize({id:'g1',definitionId:'fireball',level:1,xp:0,quality:0}),{w:1,h:1});
  assert.deepEqual(itemSize({id:'j1',kind:'normal',base:'cobalt',level:1,rarity:'rare'}),{w:1,h:1});
  assert.deepEqual(itemSize({id:'c1',kind:'currency'}),{w:1,h:1});
});

test('旧存档无坐标自动排布，碰撞与越界坐标被修复，有效坐标保留',()=>{
  const s=createGame('ranger',12);
  const belt=itemOnBase(s,'Chain Belt');
  const helm=itemOnBase(s,'Iron Hat');
  const ring=itemOnBase(s,'Iron Ring');
  const body=itemOnBase(s,'Plate Vest');
  helm.pos={x:5,y:3,page:0};           // valid: kept
  ring.pos={x:5,y:3,page:0};           // collides with helm: repaired
  body.pos={x:11,y:0,page:0};          // out of bounds (2 wide): repaired
  s.inventory.push(belt,helm,ring,body);    // belt has no position at all
  s.flaskBag.push(flask('f1'));
  const report=ensureGridLayout(s);
  assert.equal(report.bag.kept,1);
  assert.deepEqual(helm.pos,{x:5,y:3,page:0});
  for(const item of [...s.inventory,...s.flaskBag])assert.ok(item.pos,item.id);
  assert.deepEqual(validateGridLayout(s),{ok:true,problems:[]});
});

test('行囊内拖到空格、与单件交换、多件重叠与越界拒绝',()=>{
  const s=createGame('ranger',13);
  const belt=itemOnBase(s,'Chain Belt');belt.pos={x:0,y:0,page:0};
  const ring=itemOnBase(s,'Iron Ring');ring.pos={x:2,y:0,page:0};
  const helm=itemOnBase(s,'Iron Hat');helm.pos={x:4,y:0,page:0};
  s.inventory.push(belt,ring,helm);
  // Move to an empty cell.
  let moved=moveItem(s,ring.id,'bag',{x:0,y:4});
  assert.equal(moved.ok,true);
  assert.deepEqual(ring.pos,{x:0,y:4,page:0});
  // Swap with the single item under the drop rect (different sizes).
  moved=moveItem(s,belt.id,'bag',{x:4,y:0});
  assert.equal(moved.ok,true);
  assert.equal(moved.swapped,helm.id);
  assert.deepEqual(belt.pos,{x:4,y:0,page:0});
  assert.deepEqual(helm.pos,{x:0,y:0,page:0});
  // Dropping the 2x2 helm over belt+ring area overlaps two items: reject.
  ring.pos={x:6,y:0,page:0};
  moved=moveItem(s,helm.id,'bag',{x:5,y:0});
  assert.equal(moved.ok,false);
  assert.deepEqual(helm.pos,{x:0,y:0,page:0});
  // Out of bounds / negative / bag page: reject without side effects.
  for(const pos of [{x:11,y:0},{x:-1,y:0},{x:0,y:-2},{x:0,y:8},{x:1.5,y:0},{x:0,y:0,page:-1}]){
    assert.equal(moveItem(s,belt.id,'bag',pos).ok,false,JSON.stringify(pos));
    assert.deepEqual(belt.pos,{x:4,y:0,page:0});
  }
  assert.equal(canPlace(s,'bag',belt,{x:4,y:0},{ignore:new Set([belt.id])}).ok,true);
  assert.equal(canPlace(s,'bag',belt,{x:6,y:0}).ok,false);
  assert.ok(findFreeSpot(s,'bag',belt));
  assert.equal(gridOccupancy(s,'bag',0).get('4,0'),belt.id);
});

test('跨容器移动与交换：仓库分页、药剂不入仓、行囊满时只能交换',()=>{
  const s=createGame('ranger',14);
  const belt=itemOnBase(s,'Chain Belt');belt.pos={x:0,y:0,page:0};
  const helm=itemOnBase(s,'Iron Hat');helm.pos={x:0,y:0,page:2};
  s.inventory.push(belt);s.stash.push(helm);s.flaskBag.push(flask('f1'));
  ensureGridLayout(s);
  assert.equal(stashPageCount(s),8);
  // Bag -> stash page 3 empty cell.
  let moved=moveItem(s,belt.id,'stash',{x:10,y:19,page:3});
  assert.equal(moved.ok,true);
  assert.equal(s.inventory.includes(belt),false);
  assert.deepEqual(belt.pos,{page:3,x:10,y:19});
  // Stash -> bag onto the flask would swap containers: rejected, since
  // the flask cannot enter the stash.
  moved=moveItem(s,helm.id,'bag',{...s.flaskBag[0].pos});
  assert.equal(moved.ok,false); // flask would have to enter the stash
  assert.equal(s.stash.includes(helm),true);
  // Flasks cannot enter the stash at all.
  assert.equal(moveItem(s,'f1','stash',{x:0,y:0,page:0}).ok,false);
  // Bag full by item count: plain take rejected, swap allowed.
  s.inventoryLimit=s.inventory.length;
  assert.equal(moveItem(s,belt.id,'bag',{x:6,y:6}).ok,false);
  const ring=itemOnBase(s,'Iron Ring');ring.pos={x:6,y:6,page:0};
  s.inventory.push(ring);s.inventoryLimit=s.inventory.length;
  moved=moveItem(s,belt.id,'bag',{x:6,y:6});
  assert.equal(moved.ok,true);
  assert.equal(moved.swapped,ring.id);
  assert.equal(s.stash.includes(ring),true);
  assert.deepEqual(validateGridLayout(s),{ok:true,problems:[]});
});

test('自动整理重置坐标并按顺序紧凑排布',()=>{
  const s=createGame('ranger',15);
  const belt=itemOnBase(s,'Chain Belt');belt.pos={x:9,y:7,page:0};
  const ring=itemOnBase(s,'Iron Ring');ring.pos={x:3,y:5,page:0};
  s.inventory.push(belt,ring);s.flaskBag.push(flask('f1'));
  organizeGrid(s,'bag');
  assert.deepEqual(belt.pos,{x:0,y:0,page:0});
  assert.deepEqual(ring.pos,{x:2,y:0,page:0});
  assert.deepEqual(s.flaskBag[0].pos,{x:3,y:0,page:0});
  // organizeBag (the button) also resets positions after sorting.
  belt.pos={x:9,y:7,page:0};
  organizeBag(s);
  assert.deepEqual(validateGridLayout(s),{ok:true,problems:[]});
  assert.notDeepEqual(belt.pos,{x:9,y:7,page:0});
});

test('坐标随存档保存，旧存档读档补齐，perform 动作可手动摆放',()=>{
  const s=createGame('ranger',16);
  const belt=itemOnBase(s,'Chain Belt');
  s.inventory.push(belt);
  settleItem(s,'bag',belt);
  assert.equal(perform(s,'grid-move',{id:belt.id,container:'bag',x:7,y:6}).ok,true);
  assert.deepEqual(belt.pos,{x:7,y:6,page:0});
  assert.equal(perform(s,'stash-put',{id:belt.id,x:1,y:2,page:1}).ok,true);
  assert.deepEqual(belt.pos,{x:1,y:2,page:1});
  const restored=deserializeGame(serializeGame(s));
  assert.deepEqual(restored.stash.find(i=>i.id===belt.id).pos,{x:1,y:2,page:1});
  // Simulate a save from before grid positions existed.
  const raw=JSON.parse(serializeGame(s));
  for(const item of [...raw.inventory,...raw.stash,...raw.flaskBag])delete item.pos;
  const legacy=deserializeGame(JSON.stringify(raw));
  assert.ok(legacy.stash[0].pos);
  assert.deepEqual(validateGridLayout(legacy),{ok:true,problems:[]});
});

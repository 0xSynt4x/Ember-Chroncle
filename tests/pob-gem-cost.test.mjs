import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {MINION_GEM_DATA} from '../src/data/minion-gem-data.mjs';
import {gemManaCost,gemSupportManaMultiplier} from '../src/skills/gem-levels.mjs';
import {gemCostInfo,gemLevelInfo,supportSource} from '../src/core/systems.mjs';
import {SKILLS,SUPPORTS} from '../src/skills/skill-data.mjs';
import {advanceGame,claimOffline,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {makePobMod,pobMod} from '../src/items/pob-mods.mjs';
import {POB_UNIQUES,applyPobUnique} from '../src/items/pob-uniques.mjs';
import {socketInfo} from '../src/items/sockets.mjs';
import {paymentPool} from '../src/combat/survival.mjs';
import {POB_ACTIVE_GEMS} from '../src/data/pob-active-gem-catalog.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const reload = state => deserializeGame(serializeGame(state));

function placeGem(state,slot,index,definitionId,level=20,quality=0) {
  const instance=createGemInstance(state,definitionId,{level,quality});
  const result=perform(state,'gem-socket',{slot,index,id:instance.id});
  assert.ok(result.ok,result.message);
  return instance;
}

function equipGemGroup(state,skillId,supports=[],{slot='weapon',levels={}}={}) {
  if(slot==='body'&&!state.equipment.body)state.equipment.body=generateItem(state,1,'normal','body');
  if(slot==='body'&&state.equipment.weapon?.sockets?.gemIds?.[0]) {
    const result=perform(state,'gem-unsocket',{slot:'weapon',index:0});
    assert.ok(result.ok,result.message);
  }
  const socketCount=Math.max(2,supports.length+1);
  for(const [otherSlot,other] of Object.entries(state.equipment)) {
    if(otherSlot!==slot&&other?.sockets) other.sockets.gemIds=other.sockets.gemIds.map(()=>null);
  }
  const item=state.equipment[slot];
  state.socketSlot=slot;
  item.sockets=createSocketLayout(
    Array(socketCount).fill('白'),
    [Array.from({length:socketCount},(_,index)=>index)],
  );
  const members=[skillId,...supports];
  for(const [index,id] of members.entries())placeGem(state,slot,index,id,levels[id]??20);
}

function setGemValue(state,definitionId,field,value) {
  const group=equippedGemGroups(state).find(candidate=>candidate.members.some(
    member=>member.definition?.id===definitionId,
  ));
  const member=group?.members.find(candidate=>candidate.definition?.id===definitionId);
  assert.ok(member,definitionId+' should be socketed');
  member.instance[field]=value;
  const result=perform(state,'gem-socket',{
    slot:group.equipmentSlot,index:member.socketIndex,id:member.instance.id,
  });
  assert.ok(result.ok,result.message);
}

function character(classId='witch',supports=[],skillId) {
  const state = createGame(classId,3021);
  state.level = 100;
  for (const slot of state.flasks) slot.mode = 'off';
  equipGemAttributes(state);
  const active=equippedGemGroups(state).flatMap(group=>group.active)[0];
  const slot=supports.length>2?'body':'weapon';
  equipGemGroup(state,skillId??active.definition.id,supports,{slot});
  return state;
}

function primeActiveCast(state,interval=getStats(state).interval) {
  const active=equippedGemGroups(state).flatMap(group=>group.active)[0];
  gemRuntimeFor(state,active.instance.id).actionTimer=interval;
}

function equipPraxis(state) {
  const definition = POB_UNIQUES.find(item=>item.english==='Praxis');
  const ring = generateItem(state,100,'unique','ring1',undefined,definition.id);
  applyPobUnique(ring,definition.id,()=>0);
  state.inventory.push(ring);
  assert.ok(perform(state,'equip',{id:ring.id,slot:'ring1'}).ok);
}

test('所有主技能与已映射链接宝石逐级消耗来自指定 PoB 源文件',(t)=>{
  const mappedSupports=SUPPORTS.filter(gem=>GEM_LEVEL_DATA[gem.id]);
  const runtimeMinions=MINION_GEM_DATA.map(gem=>({...gem,id:gem.id==='summon-skeletons'?'summon':gem.id}));
  const expectedLevelIds=new Set([
    ...POB_ACTIVE_GEMS.map(gem=>gem.id),...SKILLS.map(gem=>gem.id),
    ...runtimeMinions.map(gem=>gem.id),...mappedSupports.map(gem=>gem.id),
  ]);
  // Ancestral totems restored from 3.19 carry their own level table
  // (src/skills/ancestral-totems.mjs), not a PoB import.
  for(const id of expectedLevelIds)
    assert.ok(GEM_LEVEL_DATA[id]||id.startsWith('pob-ancestral-'),id+' has a PoB level table');
  assert.ok(mappedSupports.some(gem=>gem.id==='minion-damage'));
  assert.ok(mappedSupports.some(gem=>gem.id==='minion-life'));
  assert.ok(mappedSupports.some(gem=>gem.id==='minion-speed'));
  for(const id of ['elemental-army','summon-phantasm','feeding-frenzy','predator','meat-shield','infernal-legion','fresh-meat'])assert.ok(mappedSupports.some(gem=>gem.id===id),`${id} has an imported PoB table`);
  for(const gem of MINION_GEM_DATA){
    const runtimeId=gem.id==='summon-skeletons'?'summon':gem.id;
    const table=GEM_LEVEL_DATA[runtimeId];
    assert.equal(table.minionGemId,gem.id,`${gem.id} references its PoB actor source`);
    assert.equal(table.minionSource,'minion-gem-data',gem.id);
    assert.equal(table.effect,gem.grantedEffect,`${gem.id} effect`);
    assert.equal(table.cap,gem.pob.levelRows.length,`${gem.id} level cap`);
    assert.equal(table.manaReservationPercents.length,gem.pob.levelRows.length,`${gem.id} mana reservation rows`);
    assert.equal(table.lifeReservationPercents.length,gem.pob.levelRows.length,`${gem.id} life reservation rows`);
    if(runtimeId!=='summon'&&!gem.pob.skillTypes.includes('Attack'))assert.equal(table.power,undefined,`${gem.id} cannot fall back to spell damage endpoints`);
  }
  if(!existsSync(new URL('../PathOfBuilding-dev/src/Data',import.meta.url))){
    return t.skip('local PathOfBuilding-dev source snapshot not present');
  }
  for (const id of expectedLevelIds) {
    const data=GEM_LEVEL_DATA[id];
    if(data.source===null){
      assert.equal(data.cap,0,id+' missing PoB source level rows');
      assert.ok(data.sourceUnavailableReason,id+' must explain its missing PoB source');
      assert.deepEqual(data.levelRows,[],id+' missing PoB level rows');
      continue;
    }
    const file = new URL(`../PathOfBuilding-dev/src/Data/${data.source}`,import.meta.url);
    const source = readFileSync(file,'utf8').replaceAll('\r\n','\n');
    const start = source.indexOf(`skills["${data.effect}"] = {\n`);
    assert.ok(start>=0,`${id} source ${data.source}`);
    const block = source.slice(start,source.indexOf('\n}',start));
    const rows = [...block.matchAll(/^\t\t\[(\d+)\] = \{ ([^\n]+)/gm)];
    assert.equal(rows.length,data.cap,id);
    assert.equal(data.sourceLevelRows.length,data.cap,id);
    for (const [index,row] of rows.entries()) {
      const costFields = row[2].match(/cost = \{([^}]*)\}/)?.[1] ?? '';
      const mana = costFields.match(/(?:^|[ ,])Mana = ([0-9.]+)/)?.[1];
      const multiplier = row[2].match(/manaMultiplier = (-?[0-9.]+)/)?.[1];
      const sourceFields = data.sourceLevelRows[index].sourceFields;
      assert.equal(sourceFields?.cost?.Mana,mana===undefined?undefined:Number(mana),id+' Mana Lv.'+(index+1));
      assert.equal(sourceFields?.manaMultiplier,multiplier===undefined?undefined:Number(multiplier),id+' multiplier Lv.'+(index+1));
    }
  }
});

test('核心主技能的 1、20、40 级魔力费用使用 PoB 等级表',()=>{
  const expected = {
    // 3.19 mana costs (PoB v2.21.1 level rows).
    split:[6,10,14],poison:[6,10,15],tornado:[8,10,13],'ice-shot':[6,10,14],
    cleave:[6,6,6],double:[5,5,5],cyclone:[2,2,2],reave:[6,6,6],heavy:[5,5,5],
    viper:[5,5,5],smite:[6,6,6],fireball:[6,25,33],frost:[5,21,28],lightning:[8,23,31],
    summon:[5,16,25],meteor:[13,25,33],divine:[3,5,6],void:[2,5,7],'soul-drain':[14,26,35],
  };
  for (const [id,costs] of Object.entries(expected))assert.deepEqual([1,20,40].map(level=>gemManaCost(id,level)),costs,id);
});

test('辅助倍率按 PoB 相对百分比解析，缺少费用与倍率保持源语义',()=>{
  assert.equal(gemSupportManaMultiplier('echo'),1.5);
  assert.equal(gemSupportManaMultiplier('pob-support-increased-area-of-effect'),1.3);
  assert.equal(gemSupportManaMultiplier('pob-support-enlighten',1),1);
  assert.equal(gemSupportManaMultiplier('pob-support-enlighten',2),.96);
  assert.equal(gemSupportManaMultiplier('haste',40),1.1);
  assert.equal(gemSupportManaMultiplier('multistrike'),1.5);
  assert.equal(gemSupportManaMultiplier('mechanic-rune-trap'),1.2);
  assert.equal(gemSupportManaMultiplier('mechanic-rune-mine'),.5);
  assert.equal(gemManaCost('haste',20),0);
  assert.equal(gemSupportManaMultiplier('fireball',20),1);
  assert.equal(gemManaCost('fireball',-1),6);
  assert.equal(gemManaCost('fireball',999),33);
  assert.equal(gemManaCost('fireball',20.8),25);
  for (const value of [NaN,Infinity,-Infinity,'20']) {
    assert.throws(()=>gemManaCost('fireball',value),/消耗等级无效/);
    assert.throws(()=>gemSupportManaMultiplier('echo',value),/消耗等级无效/);
  }
  assert.throws(()=>gemManaCost('missing',1),/缺少 PoB 宝石消耗数据/);
  assert.throws(()=>gemSupportManaMultiplier('missing-support',1),/缺少 PoB 宝石消耗数据/);
});

test('主技能消耗使用生效等级，辅助乘积先保留四位再向下取整',()=>{
  const state = character('duelist',['force','guard','leech','haste','precision'],'double');
  assert.deepEqual(gemCostInfo(state,getStats(state)),{base:5,multiplier:2.6769,cost:13});
  const fire = character();
  const stats = getStats(fire);
  assert.deepEqual(gemCostInfo(fire,stats),{base:25,multiplier:1,cost:25});
  const raised = {...stats,allFireSpellSkillGemLevel:2};
  assert.equal(gemLevelInfo(fire,'fireball',raised).level,22);
  assert.deepEqual(gemCostInfo(fire,raised),{base:26,multiplier:1,cost:26});
  setGemValue(fire,'fireball','quality',20);
  assert.deepEqual(gemCostInfo(fire,raised),{base:26,multiplier:1,cost:26});
});

test('真实装备词缀与手动同名辅助只计一次，失配或属性不足撤销倍率',()=>{
  const state = character('duelist');
  const gloves = generateItem(state,100,'normal','gloves');
  applyBase(gloves,ITEM_BASES.find(base=>base.english==='Iron Gauntlets'),()=>0);
  gloves.rarity = 'rare';
  gloves.influences = ['elder'];
  gloves.sockets = createSocketLayout(['白','白'],[[0,1]]);
  for (const id of ['IncreasedAttackSpeedUber3','BleedingDamageUber3']) {
    const mod = makePobMod(gloves,id,()=>0);
    assert.ok(mod,id);
    gloves[pobMod(id).side].push(mod);
  }
  state.inventory.push(gloves);
  assert.ok(perform(state,'equip',{id:gloves.id}).ok);
  const activeGroup=equippedGemGroups(state).find(group=>group.active.length>0);
  assert.ok(activeGroup);
  const main=activeGroup.active[0];
  assert.ok(perform(state,'gem-unsocket',{slot:activeGroup.equipmentSlot,index:main.socketIndex}).ok);
  equipGemGroup(state,'cleave',[],{slot:'gloves'});
  assert.equal(supportSource(state,'haste').kind,'affix');
  assert.deepEqual(gemCostInfo(state,getStats(state)),{base:6,multiplier:1.32,cost:7});
  placeGem(state,'gloves',1,'haste',20);
  assert.equal(supportSource(state,'haste').kind,'manual');
  assert.deepEqual(gemCostInfo(state,getStats(state)),{base:6,multiplier:1.32,cost:7});
  assert.deepEqual(gemCostInfo(reload(state),getStats(reload(state))),{base:6,multiplier:1.32,cost:7});
  state.equipment.gloves.sockets.colors[0] = '蓝';
  assert.equal(getStats(state).gemLayout.mainActive,true);
  assert.deepEqual(gemCostInfo(state,getStats(state)),{base:6,multiplier:1.32,cost:7});

  const fire = character('witch',['faster-casting']);
  setGemValue(fire,'faster-casting','level',20);
  const lowAttributes = {strength:100,dexterity:100,intelligence:110};
  const paused = socketInfo(fire,lowAttributes);
  assert.deepEqual(paused.active,[]);
  assert.deepEqual(gemCostInfo(fire,lowAttributes,paused),{base:25,multiplier:1,cost:25});
});

test('PoE 持续技能不改变主动技能费用',()=>{
  // insight and mechanic-curse-frailty were deleted with the other custom
  // mechanic gems; mechanic-rune-trap/mine remain user-deferred.
  for (const id of ['pob-haste']) {
    const state = character('witch',[id]);
    const stats = getStats(state);
    const group = equippedGemGroups(state).find(candidate=>candidate.members.some(
      member=>member.definition?.id===id,
    ));
    assert.ok(group,id);
    const definition=group.members.find(member=>member.definition?.id===id).definition;
    if(definition.roles?.includes('persistent')) {
      assert.ok(group.persistent.some(member=>member.definition?.id===id),id);
    } else if(definition.roles?.includes('active')) {
      assert.ok(group.active.some(member=>member.definition?.id===id),id);
    } else if(definition.roles?.includes('support')) {
      assert.ok(group.supports.some(member=>member.definition?.id===id),id);
    } else {
      assert.ok(stats.gemLayout.active.includes(id),id);
    }
    assert.deepEqual(gemCostInfo(state,stats),{base:25,multiplier:1,cost:25},id);
  }
});

test('正常属性入口按 PoB 顺序结算辅助、彩孔减费、效率与总费用修正',()=>{
  const state = character('witch',['echo','controlled','faster-casting','elemental-focus','crit-damage']);
  applyBase(state.equipment.amulet,ITEM_BASES.find(base=>base.english==='Onyx Amulet'),()=>.99999);
  const native = gemCostInfo(state,getStats(state));
  assert.deepEqual(native,{base:25,multiplier:3.9039,cost:97});
  assert.equal(getStats(state).manaCost,97);
  equipPraxis(state);
  const white = getStats(state);
  assert.equal(white.manaCostEfficiency,.2);
  assert.equal(white.manaCostFlat,-4);
  assert.equal(white.manaCost,77);
  state.equipment.body.sockets.colors[0]='蓝';
  const matched = getStats(state);
  assert.equal(matched.gemLayout.matched,1);
  assert.equal(matched.manaCost,75);
  assert.equal(getStats(reload(state)).manaCost,75);
});

test('实际自动主攻击支付真实宝石费用一次，回响与离线模拟使用同一规则',()=>{
  const state = character('witch',['echo']);
  assert.ok(perform(state,'toggle').ok);
  advanceGame(state,.25);
  state.enemy.hp=state.enemy.maxHp=1e7;
  state.enemy.interval=10;state.enemy.damage=0;
  const stats = getStats(state);
  assert.equal(stats.manaCost,37);
  state.mana=stats.manaCost;primeActiveCast(state,stats.interval);
  advanceGame(state,.25);
  assert.equal(state.actionCount,1);
  assert.equal(state.enemy.actions,1);
  assert.ok(Math.abs(state.mana-stats.manaRegen/4)<1e-8);

  state.mana=0;primeActiveCast(state,stats.interval);
  const offline = reload(state);
  advanceGame(state,60);
  claimOffline(offline,60);
  assert.ok(state.actionCount>1);
  for (const key of ['actionCount','mana','kills','seed','playerHp','elapsed']) {
    assert.equal(offline[key],state[key],key);
  }
});

test('真实传奇固定减费允许零消耗，零魔力主攻击仍自动释放',()=>{
  const state = character();
  setGemValue(state,'fireball','level',1);
  equipPraxis(state);
  // 3.19 level-1 Fireball costs 6, so one Praxis (-4) leaves 1; a second
  // Praxis in the other ring brings the fixed reduction to zero cost.
  const definition = POB_UNIQUES.find(item=>item.english==='Praxis');
  const ring2 = generateItem(state,100,'unique','ring2',undefined,definition.id);
  applyPobUnique(ring2,definition.id,()=>0);
  state.inventory.push(ring2);
  assert.ok(perform(state,'equip',{id:ring2.id,slot:'ring2'}).ok);
  const stats = getStats(state);
  assert.equal(gemCostInfo(state,stats).cost,6);
  assert.equal(stats.manaCost,0);
  state.mana=0;
  assert.equal(paymentPool(state,stats,false),'mana');
  assert.ok(perform(state,'toggle').ok);
  advanceGame(state,.25);
  state.mana=0;
  primeActiveCast(state,stats.interval);
  advanceGame(state,.25);
  assert.equal(state.actionCount,1);
  assert.ok(Math.abs(state.mana-stats.manaRegen/4)<1e-8);
  assert.equal(getStats(reload(state)).manaCost,0);
});

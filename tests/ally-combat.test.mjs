import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {SUPPORTS} from '../src/core/data.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {outgoing} from '../src/combat/defense.mjs';

const reload=s=>deserializeGame(serializeGame(s));
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const equalPersisted=(a,b)=>assert.deepEqual(JSON.parse(JSON.stringify(a)),JSON.parse(JSON.stringify(b)));
for(const id of ['mechanic-ally-totem','mechanic-rune-trap','mechanic-curse-hunt']){
  const base=GEM_LEVEL_DATA['mechanic-rune-trap'];
  GEM_LEVEL_DATA[id]={...base,effect:id,sourceGem:{...base.sourceGem,id,requirements:{str:0,dex:0,int:0}},sourceSkillDefinition:{...base.sourceSkillDefinition,requireSkillTypes:[],excludeSkillTypes:[],addSkillTypes:[]},sourceRequirements:{str:0,dex:0,int:0},requirements:Array(base.requirements.length).fill(0),attributeRequirements:base.attributeRequirements.map(()=>({strength:0,dexterity:0,intelligence:0})),requireSkillTypes:[],excludeSkillTypes:[],addSkillTypes:[]};
}
function socketGem(s,definitionId,{slot='weapon',index=0,level=1,quality=0}={}){
  const skill=SKILLS.find(candidate=>candidate.id===definitionId);
  if(skill&&!skill.weapons.includes(s.equipment.weapon?.weaponType)){
    const weapon=generateItem(s,1,'normal','weapon',skill.weapons[0]);s.inventory.push(weapon);
    assert.ok(perform(s,'equip',{id:weapon.id,slot:'weapon'}).ok);
  }
  const item=s.equipment[slot];
  if(item.sockets.colors.length<=index){
    const previous=[...item.sockets.gemIds];
    const count=index+1;
    item.sockets=createSocketLayout(Array(count).fill('白'),[Array.from({length:count},(_,socketIndex)=>socketIndex)]);
    for(let socketIndex=0;socketIndex<previous.length;socketIndex++)item.sockets.gemIds[socketIndex]=previous[socketIndex];
  }
  const instance=createGemInstance(s,definitionId,{level,quality});
  const result=perform(s,'gem-socket',{slot,index,id:instance.id});
  assert.ok(result.ok,`${definitionId}: ${result.message}`);
  if(skill?.effects?.minion){
    s.allies.mode='minion';
    s.allies.sourceSkillId=definitionId;
    s.allies.targetAt=s.enemy?.startedAt??null;
    s.allies.ready=s.elapsed;
    s.allies.castReadyAt=s.elapsed;
  }
  return instance;
}
function addMechanicSupport(s,type,id){
  const support=SUPPORTS.find(candidate=>candidate.mechanic?.type===type&&candidate.mechanic.id===id);
  assert.ok(support,`missing mechanic support ${type}:${id}`);
  s.level=Math.max(s.level,support.unlockLevel);
  if(type==='curse'&&id==='hunt'){
    if(!s.equipment.body){
      const body=generateItem(s,1,'normal','body');s.inventory.push(body);
      assert.ok(perform(s,'equip',{id:body.id,slot:'body'}).ok);
    }
    s.equipment.body.sockets=createSocketLayout(['白'],[[0]]);
    socketGem(s,support.id,{slot:'body',index:0,level:1});
    s.curses=['hunt'];
    return;
  }
  const emptyIndex=s.equipment.weapon.sockets.gemIds.findIndex(instanceId=>instanceId===null);
  const index=emptyIndex<0?s.equipment.weapon.sockets.gemIds.length:emptyIndex;
  socketGem(s,support.id,{index,level:1});
}
function removeMechanicSupport(s,id){
  for(const slot of ['weapon','body']){
    const index=s.equipment[slot]?.sockets?.gemIds?.findIndex(instanceId=>
      instanceId&&s.gemInstances[instanceId]?.definitionId===id)??-1;
    if(index<0)continue;
    const result=perform(s,'gem-unsocket',{slot,index});
    assert.ok(result.ok,result.message);
    return;
  }
}
function order(s,id){
  if(id==='recall'){
    const result=perform(s,'ally',{id});
    assert.ok(result.ok,`${id}: ${result.message}`);
    return;
  }
  const activeDefinitionId=s.gemInstances[s.equipment.weapon.sockets.gemIds[0]]?.definitionId;
  if(id==='pack'&&activeDefinitionId!=='summon'){
    s.level=Math.max(s.level,40);s.stunTimer=0;
    socketGem(s,'summon',{index:0,level:1});
    for(let i=0;i<3&&s.allies.units.length<2;i++)advanceGame(s,.25);
    s.stunTimer=60;
  }
  if(id==='totem'){
    if(activeDefinitionId==='summon')socketGem(s,'fireball',{index:0,level:1});
    addMechanicSupport(s,'ally','totem');
    s.allies.mode='totem';
    s.allies.sourceSkillId=null;
    s.allies.units=[];
    s.allies.targetAt=null;
    s.allies.ready=s.elapsed+4;
  }
  if(id==='off'){
    removeMechanicSupport(s,'mechanic-ally-totem');
  }
  assert.equal(s.allies.mode,id==='pack'?'minion':id,`${id} is derived from the current active source`);
}
function encounter(mode='pack',classId='witch'){
  const s=createGame(classId,732);
  s.running=true;s.autoFlask=false;
  advanceGame(s,.25);
  Object.assign(s.enemy,{hp:1e6,maxHp:1e6,interval:100,damage:10});
  s.stunTimer=60;
  order(s,mode);
  if(mode==='pack')assert.equal(s.allies.units.length,2);
  else{
    assert.equal(s.allies.ready,s.elapsed+4);
    advanceGame(s,3.75);assert.equal(s.allies.units.length,0);
    advanceGame(s,.25);assert.equal(s.allies.units.length,1);
  }
  return s;
}
function swing(s,seed=20000){
  s.seed=seed;s.enemyTimer=s.enemy.interval-.25;
  advanceGame(s,.25);
}

test('新建角色从未派出随从的状态开始，读档校验必需的队伍记录',()=>{
  const s=reload(createGame('ranger',732));
  assert.equal(s.allies.mode,'off');assert.deepEqual(s.allies.units,[]);
  for(const key of ['deaths','sacrifices','hits','damage'])assert.equal(s.allies[key],0);
  assert.equal(perform(s,'ally',{id:'bogus'}).ok,false);
  assert.deepEqual(s.allies,createGame('ranger',732).allies);
  const invalid=structuredClone(s);delete invalid.allies;
  assert.throws(()=>reload(invalid),/随从/);
});

for(const [mode,count,interval] of [['pack',2,1],['totem',1,1.5]]){
  test(`${mode} acts on its own clock while stunned player only regenerates mana`,()=>{
    const s=encounter(mode);s.mana=0;
    order(s,'recall');
    const hp=s.enemy.hp,{hits,damage}=s.allies,actions=s.actionCount;
    const travel=mode==='pack'?0:0;
    if(mode==='pack'){
      advanceGame(s,3);assert.ok(s.allies.hits>hits);
    }else{
      advanceGame(s,interval+travel-.25);assert.equal(s.allies.hits,hits);
      advanceGame(s,.25);assert.equal(s.allies.hits,hits+count);
      advanceGame(s,2*interval);assert.equal(s.allies.hits,hits+3*count);
    }
    assert.ok(s.enemy.hp<hp);near(hp-s.enemy.hp,s.allies.damage-damage);
    assert.equal(s.actionCount,actions);near(s.mana,getStats(s).manaRegen*(3*interval+travel));
  });

  test(`${mode} online ticks and offline simulation agree across encounters`,()=>{
    const live=createGame('witch',732);live.running=true;order(live,mode);
    const away=structuredClone(live);
    for(let i=0;i<240;i++)advanceGame(live,.25);
    claimOffline(away,60);
    assert.ok(live.allies.hits>0&&live.allies.damage>0);
    equalPersisted(away.allies,live.allies);assert.deepEqual(away.enemy,live.enemy);
    for(const key of ['elapsed','kills','seed','playerHp','mana','actionCount'])assert.equal(away[key],live[key],key);
  });
}

test('来源派生的骷髅保留攻速行动余量，读档离线 24 秒与在线一致',()=>{
  const s=encounter();
  assert.ok(perform(s,'allocate-path',{nodeId:'pob-25222'}).ok);
  near(getStats(s).minionAttackSpeed,.04);
  s.enemy.interval=10;s.enemy.damage=0;s.stunTimer=0;
  s.stunTimer=60;
  advanceGame(s,1.5);
  assert.ok(s.allies.hits>=2);
  assert.ok(s.allies.units.every(unit=>Number.isFinite(unit.timer)));
  s.stunTimer=.35;
  const saved=reload(s);
  equalPersisted(saved.allies,s.allies);
  advanceGame(s,24);claimOffline(saved,24);
  assert.ok(s.allies.hits>2);
  equalPersisted(saved.allies,s.allies);
  assert.deepEqual(saved.allies.units.map(unit=>unit.timer),s.allies.units.map(unit=>unit.timer));
});

for(const [classId,skillId,progress,hits,remainder] of [
  ['ranger','split',1.3125,21,0],
  ['witch','fireball',1.30,20,1.2]
]){
  test(`代施图腾按 ${skillId} 标签选择攻速或施法速度，读档后续算行动余量`,()=>{
    const s=encounter('totem',classId);
    assert.equal(s.gemInstances[s.equipment.weapon.sockets.gemIds[0]].definitionId,skillId);
    s.level=60;
    assert.ok(perform(s,'allocate-path',{nodeId:'pob-25732'}).ok);
    const stats=getStats(s);
    near(stats.totemAttackSpeed,.05);
    near(stats.totemCastSpeed,.04);
    s.enemy.interval=10;s.enemy.damage=0;s.stunTimer=0;
    advanceGame(s,1.25);
    near(s.allies.units[0].timer,progress);
    const saved=reload(s);
    equalPersisted(saved.allies,s.allies);
    for(let i=0;i<115;i++)advanceGame(s,.25);
    claimOffline(saved,28.75);
    assert.equal(s.allies.hits,hits);
    near(s.allies.units[0].timer,remainder);
    equalPersisted(saved.allies,s.allies);
  });
}

test('图腾专属速度独立于双侍从，纯图腾攻速对法术图腾无加成',()=>{
  const pack=encounter();
  pack.level=60;
  assert.ok(perform(pack,'allocate-path',{nodeId:'pob-25732'}).ok);
  advanceGame(pack,1.5);
  assert.ok(pack.allies.hits>=2);
  assert.ok(pack.allies.units.every(unit=>Number.isFinite(unit.timer)));

  const spell=encounter('totem');
  spell.level=60;
  assert.ok(perform(spell,'allocate-path',{nodeId:'pob-46291'}).ok);
  near(getStats(spell).totemAttackSpeed,.06);
  advanceGame(spell,1.5);
  assert.equal(spell.allies.hits,1);
  near(spell.allies.units[0].timer,0);
});

test('召唤物生命随天赋分配与返还更新，保留受伤比例',()=>{
  const s=encounter();
  const [front,back]=s.allies.units;
  front.hp*=.6;
  const previous=front.maxHp;
  assert.ok(perform(s,'allocate-path',{nodeId:'pob-9650'}).ok);
  const r=getStats(s);
  near(r.minionLifePct,.05);
  advanceGame(s,.25);
  assert.equal(front.maxHp,Math.round(previous*(1+r.minionLifePct)));
  assert.equal(back.hp,front.maxHp);near(front.hp,front.maxHp*.6);
  s.currency.regret=1;
  assert.ok(perform(s,'refund-node',{nodeId:'pob-9650'}).ok);
  advanceGame(s,.25);
  assert.equal(front.maxHp,previous);near(front.hp,previous*.6);
});

test('代施图腾读档后按图腾生命、伤害和独立行动间隔攻击',()=>{
  const s=encounter('totem');s.level=60;
  for(const nodeId of ['pob-25222','pob-11190'])assert.ok(perform(s,'allocate-path',{nodeId}).ok);
  const r=getStats(s);
  near(r.totemLifePct,.15);near(r.totemPct,.1);
  s.enemy.interval=10;s.stunTimer=0;
  advanceGame(s,.25);
  const restored=reload(s);
  assert.equal(restored.allies.units[0].maxHp,Math.round(r.fullLife*.55*1.15));
  restored.stunTimer=2;
  advanceGame(restored,1);assert.equal(restored.allies.hits,0);
  const expected=outgoing(restored,restored.enemy,r.triggerBase*.65*1.1,r.damageParts,undefined,r);
  advanceGame(restored,.25);assert.equal(restored.allies.hits,1);
  near(restored.allies.damage,expected);assert.equal(restored.allies.units[0].timer,0);
});

test('读档后图腾和陷阱命中同一目标，分别计算猎痕的诅咒效果加成',()=>{
  const s=encounter('totem');
  s.level=60;
  assert.ok(perform(s,'allocate-path',{nodeId:'pob-6109'}).ok);
  addMechanicSupport(s,'rune','trap');addMechanicSupport(s,'curse','hunt');
  s.stunTimer=0;s.attackTimer=getStats(s).interval;advanceGame(s,.25);
  s.enemy.curseUntil=s.elapsed+6;
  s.enemy.interval=10;
  s.stunTimer=0;
  const restored=reload(s);
  const stats=getStats(restored);
  near(stats.curseEffectPct,.05);
  const markedDamage=stats.triggerBase*(1+.12*1.05);
  restored.stunTimer=2;
  advanceGame(restored,1.5);
  assert.equal(restored.allies.hits,1);
  assert.equal(restored.runes.hits,3);
  near(restored.allies.damage,markedDamage*.65);
  near(restored.runes.damage,markedDamage*.45*3);
});

test('changing the active summon source removes its units; removing the totem support stops deployment',()=>{
  const s=encounter();order(s,'totem');
  assert.equal(s.allies.units.length,0);assert.equal(s.allies.ready,s.elapsed+4);
  advanceGame(s,3.75);assert.equal(s.allies.units.length,0);
  advanceGame(s,.25);assert.equal(s.allies.units.length,1);
  order(s,'off');assert.equal(s.allies.units.length,0);
  const hp=s.enemy.hp;advanceGame(s,6);
  assert.equal(s.enemy.hp,hp);assert.deepEqual(s.allies.units,[]);
});

test('an ally kill is credited once and the next encounter keeps the wounded unit',()=>{
  const s=encounter('totem'),hp=s.allies.units[0].maxHp*.75;
  s.allies.units[0].hp=hp;s.enemy.hp=.01;
  advanceGame(s,1.5);assert.equal(s.kills,1);assert.equal(s.actionCount,0);
  advanceGame(s,.25);assert.ok(s.enemy);assert.equal(s.kills,1);
  assert.equal(s.allies.units.length,1);near(s.allies.units[0].hp,hp);
});

test('recall heals surviving automatically deployed minions without changing their source',()=>{
  const s=encounter(),deadline=s.allies.ready;
  for(const unit of s.allies.units)unit.hp*=.75;
  const count=s.allies.units.length;
  assert.ok(perform(s,'ally',{id:'recall'}).ok);
  assert.equal(s.allies.mode,'minion');assert.equal(s.allies.units.length,count);
  assert.ok(s.allies.units.every(unit=>unit.hp===unit.maxHp&&unit.timer===0));
  assert.equal(s.allies.ready,deadline);
});

test('a destroyed totem returns after four seconds without sacrificing',()=>{
  const s=encounter('totem');s.allies.units[0].hp=.01;swing(s);
  assert.equal(s.allies.deaths,1);assert.equal(s.allies.sacrifices,0);
  assert.equal(s.allies.ready,s.elapsed+4);assert.equal(s.allies.units.length,0);
  advanceGame(s,3.75);assert.equal(s.allies.units.length,0);
  advanceGame(s,.25);assert.equal(s.allies.units.length,1);
  assert.equal(s.allies.units[0].hp,s.allies.units[0].maxHp);
});

test('save and pause preserve units and the twelve-second absolute recall cooldown',()=>{
  const s=encounter();s.stunTimer=0;s.enemy.interval=10;
  order(s,'recall');assert.equal(s.allies.recallAt,s.elapsed+12);
  swing(s);s.running=false;
  const restored=reload(s);advanceGame(restored,60);claimOffline(restored,60);
  assert.equal(restored.elapsed,s.elapsed);equalPersisted(restored.allies,s.allies);
  restored.running=true;restored.stunTimer=30;restored.enemy.interval=100;
  advanceGame(restored,11.5);
  const before=structuredClone(restored.allies);
  assert.equal(perform(restored,'ally',{id:'recall'}).ok,false);
  assert.deepEqual(restored.allies,before);
  advanceGame(restored,.25);order(restored,'recall');
  assert.equal(restored.allies.recallAt,restored.elapsed+12);
  assert.ok(restored.allies.units.every(u=>u.hp===u.maxHp&&u.timer===0));
});

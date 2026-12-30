import test from 'node:test';
import assert from 'node:assert/strict';
import {CLASSES,SKILLS,SUPPORTS,TREE_NODES,VERSION,ZONES} from '../src/core/data.mjs';
import {CLASS_RULES,WEAPON_TYPES} from '../src/core/class-rules.mjs';
import {CLASS_START_NODES,shortestTalentRoute,treeConnected} from '../src/core/talent-tree.mjs';
import {canUseSkill,canSupport} from '../src/skills/skill-data.mjs';
import {createGemInstance,gemDefinition,isGemAvailable} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equippedGemGroups,supportedActiveGems} from '../src/skills/gem-loadout.mjs';
import {createSocketLayout,resizeSocketLayout} from '../src/items/socket-layout.mjs';
import {setDeploymentTarget} from '../src/combat/deployment-runtime.mjs';
import {createGame,generateItem,perform,getStats,advanceGame,passivePoints,serializeGame,deserializeGame,canRefundNode,monsterStats,DROP_RULES,previewEquipment,wearRequirements} from '../src/core/engine.mjs';
import {supportBonuses} from '../src/core/systems.mjs';
import {exportBuild,importBuild} from '../src/core/builds.mjs';
import {makeSandbox} from '../src/core/sandbox.mjs';
import {editGear} from '../src/core/sandbox-gear.mjs';
import {pobModsForItem} from '../src/items/pob-mods.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {campaignQuestPointsForZone} from '../src/core/passive-points.mjs';

function linkedWeapon(s,count){
  const item=s.equipment.weapon;
  if(item.sockets.colors.length<count)resizeSocketLayout(item,count);
  item.sockets.linkGroups=[Array.from({length:count},(_,index)=>index)];
  return item;
}

function placeGem(s,definitionId,index,{level=1,quality=0}={}){
  const instance=createGemInstance(s,definitionId,{level,quality});
  const result=perform(s,'gem-socket',{slot:'weapon',index,id:instance.id});
  assert.ok(result.ok,`${definitionId}: ${result.message}`);
  return instance;
}

function setActiveGem(s,definitionId,{level=1,quality=0}={}){
  linkedWeapon(s,2);
  return placeGem(s,definitionId,0,{level,quality});
}

function setSupports(s,definitionIds,{level=1}={}){
  const group=equippedGemGroups(s).find(entry=>entry.active.length);
  assert.ok(group,'a support fixture needs an equipped active gem');
  const slot=group.equipmentSlot,item=s.equipment[slot];
  const count=group.active.length+definitionIds.length;
  if(item.sockets.colors.length<count)resizeSocketLayout(item,count);
  item.sockets.linkGroups=[Array.from({length:count},(_,index)=>index)];
  for(let index=1;index<item.sockets.gemIds.length;index++){
    if(item.sockets.gemIds[index]!==null){
      const result=perform(s,'gem-unsocket',{slot,index});
      assert.ok(result.ok,result.message);
    }
  }
  return definitionIds.map((id,index)=>placeGem(s,id,index+1,{level}));
}

function build(classId='scion',skillId='cleave',effects=[]){
  const s=createGame(classId,881);s.level=100;s.running=true;s.autoFlask=false;
  const skill=SKILLS.find(k=>k.id===skillId),weapon=skill.weapons[0];
  s.equipment.weapon=generateItem(s,1,'normal','weapon',weapon);
  s.equipment.weapon.sockets=createSocketLayout(['白','白'],[[0,1]]);
  equipGemAttributes(s);
  setActiveGem(s,skillId);
  s.allocated.push(...effects.map(effect=>TREE_NODES.find(n=>n.effect===effect).id));
  s.playerHp=getStats(s).maxHp*.5;
  s.enemy={name:'机制试验目标',hp:1e7,maxHp:1e7,damage:0,interval:10,isBoss:false,actions:0,ailments:[],chill:0,chillTime:0,shock:0,shockTime:0,stun:0};
  s.enemy.startedAt=s.elapsed;
  setDeploymentTarget(s.deployments,s.enemy.startedAt);
  return s;
}
function advanceEncounter(s,seconds){
  const steps=Math.round(seconds/.25);
  for(let step=0;step<steps;step++){
    advanceGame(s,.25);
  }
}
function actOnce(s){
  const active=equippedGemGroups(s).find(group=>group.active.length)?.active[0];
  assert.ok(active,'an action fixture needs an equipped active skill');
  gemRuntimeFor(s,active.instance.id).actionTimer=getStats(s).interval;
  advanceEncounter(s,.25);
}
test('specialized passives raise the matching ailment tick, not the direct hit',()=>{
  for(const [skill,kind,id] of [['heavy','bleed','pob-11568'],['viper','poison','pob-45810'],['fireball','ignite','pob-54396'],['fireball','ignite','pob-46289']]){
    const normal=build('scion',skill);if(kind==='bleed')setSupports(normal,['bleed-support']);
    const boosted=structuredClone(normal);boosted.allocated.push(id);
    assert.equal(getStats(normal).typedDamage,getStats(boosted).typedDamage);
    const tick=s=>s.enemy.ailments.find(a=>a.kind===kind)?.rate;
    for(let i=0;i<60&&!tick(normal);i++){actOnce(normal);actOnce(boosted);}
    assert.ok(tick(normal)>0,kind);
    const expected=getStats(boosted).ailmentRates[kind]/getStats(normal).ailmentRates[kind];
    assert.ok(expected>1,`${id} should increase ${kind}`);
    assert.ok(Math.abs(tick(boosted)/tick(normal)-expected)<1e-8,id);
  }
});
function routesFrom(classId){
  const map=new Map(TREE_NODES.map(n=>[n.id,n]));
  const routes=new Map([[CLASS_START_NODES[classId],[]]]);
  for(const [last,path] of routes){
    for(const id of map.get(last).connections){
      // Another class's starting node can never be allocated or traversed.
      if(map.get(id).kind==='start'&&id!==CLASS_START_NODES[classId])continue;
      if(!routes.has(id))routes.set(id,[...path,id]);
    }
  }
  return routes;
}

test('all seven new games contain exactly one plain class weapon, a charged life flask and no gifts',()=>{
  for(const c of CLASSES){
    const s=createGame(c.id,42),rule=CLASS_RULES[c.id],items=Object.values(s.equipment).filter(Boolean);
    assert.equal(items.length,1);assert.equal(items[0].slot,'weapon');assert.equal(items[0].level,1);assert.equal(items[0].rarity,'normal');assert.equal(items[0].baseName,rule.base);assert.equal(items[0].weaponType,rule.weapon);assert.equal(items[0].prefixes.length+items[0].suffixes.length,0);
    assert.deepEqual(s.inventory,[]);assert.equal('gold' in s,false);assert.ok(Object.values(s.currency).every(n=>n===0));assert.equal(s.flaskCharges,30);assert.equal(s.flaskQuality,0);assert.deepEqual(s.allocated,[CLASS_START_NODES[c.id]]);assert.equal(passivePoints(s),0);
    const active=equippedGemGroups(s).flatMap(group=>group.active);assert.equal(active.length,1);assert.equal(active[0].definition.id,rule.skill);assert.ok(canUseSkill(SKILLS.find(k=>k.id===active[0].definition.id),rule.weapon));
    const restored=deserializeGame(serializeGame(s));assert.deepEqual(restored.equipment,s.equipment);assert.equal(restored.inventory.length,0);
    s.running=true;advanceEncounter(s,600);assert.ok(s.kills>10,c.id);assert.ok(s.level>1,c.id);assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
  }
});
test('all classes start with zero spendable points and earn their first point at level two',()=>{
  for(const c of CLASSES){
    const s=createGame(c.id,42),first=TREE_NODES.find(n=>n.connections.includes(CLASS_START_NODES[c.id]));
    const before=structuredClone(s);assert.equal(perform(s,'allocate',{nodeId:first.id}).ok,false);assert.deepEqual(s,before);
    s.running=true;for(let frame=0;s.level===1&&frame<1200;frame++)advanceEncounter(s,.25);s.running=false;
    // Campaign quest rewards (PoE passive-point quests, abstracted per
    // zone boss) can land before level two: witch clears the first boss
    // (20-encounter cadence) while still level 1 after the xp cut.
    const questPoints=s.bosses.reduce((sum,clears,zone)=>sum+(clears>0?campaignQuestPointsForZone(zone):0),0);
    const budget=1+questPoints;
    assert.equal(s.level,2,c.id);assert.equal(passivePoints(s),budget,c.id);
    assert.ok(perform(s,'allocate',{nodeId:first.id}).ok);assert.equal(passivePoints(s),budget-1);
    assert.equal(passivePoints(deserializeGame(serializeGame(s))),budget-1);
    const forged=structuredClone(s);
    for(let n=0;n<budget;n++){
      const extra=TREE_NODES.find(node=>node.kind!=='start'&&!forged.allocated.includes(node.id)&&node.connections.some(id=>forged.allocated.includes(id)));
      forged.allocated.push(extra.id);
    }
    assert.throws(()=>deserializeGame(serializeGame(forged)),/天赋/);
    s.currency.regret=1;assert.ok(perform(s,'refund-node',{nodeId:first.id}).ok);assert.equal(passivePoints(s),budget);assert.deepEqual(s.allocated,[CLASS_START_NODES[c.id]]);
    for(let level=2;level<=100;level++){s.level=level;assert.equal(passivePoints(s),level-1+questPoints);}
  }
});
test('class choice is locked; ascendancy changes only with no points spent, rejected operations are atomic',()=>{
  const s=createGame('warrior',42),before=structuredClone(s);assert.equal(perform(s,'class',{classId:'ranger'}).ok,false);assert.deepEqual(s,before);
  assert.equal(perform(s,'ascend',{id:'juggernaut'}).ok,false);s.level=20;assert.ok(perform(s,'ascend',{id:'juggernaut'}).ok);
  // Same branch and another class's branch are rejected atomically; with
  // no ascendancy points spent the branch can be changed (PoE rule, the
  // refund-cost path is covered in passive-line-effects).
  const locked=structuredClone(s);for(const id of ['juggernaut','deadeye']){assert.equal(perform(s,'ascend',{id}).ok,false);assert.deepEqual(s,locked);}
  assert.ok(perform(s,'ascend',{id:'berserker'}).ok);assert.equal(s.ascendancy,'berserker');
});
test('weapons have no class requirement; only level and attributes gate equipping',()=>{
  for(const c of CLASSES)for(const type of Object.keys(WEAPON_TYPES)){
    const s=createGame(c.id,57),weapon=generateItem(s,1,'normal','weapon',type);weapon.sockets=createSocketLayout(['白'],[[0]]);s.inventory.push(weapon);const before=structuredClone(s),expected=wearRequirements(s,weapon).ok,r=perform(s,'equip',{id:weapon.id});
    assert.equal(r.ok,expected,`${c.id}/${type}: ${r.message}`);
    if(r.ok){
      assert.equal(s.equipment.weapon.id,weapon.id);
      // No weapon fallback skill: socketing a real gem is what drives it.
      const gem=createGemInstance(s,'fireball');
      assert.ok(perform(s,'gem-socket',{slot:'weapon',index:0,id:gem.id}).ok);
      assert.equal(equippedGemGroups(s).flatMap(group=>group.active).find(member=>member.instance.id===gem.id).definition.id,'fireball');
      assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
    }
    else assert.deepEqual(s,before);
  }
});
test('weapon swaps preserve socketed gem instances and allow an independent compatible loadout',()=>{
  const s=createGame('duelist',42);s.level=30;
  const cleave=setActiveGem(s,'cleave',{level:4});
  const [melee]=setSupports(s,['melee-physical'],{level:3});
  melee.xp=456;cleave.xp=123;
  const bow=generateItem(s,1,'normal','weapon','bow');bow.sockets=createSocketLayout(['白','白'],[[0,1]]);s.inventory.push(bow);
  assert.ok(perform(s,'equip',{id:bow.id}).ok);
  const iceShot=placeGem(s,'ice-shot',0);
  const projectileSupport=placeGem(s,'projectiles',1);
  assert.equal(s.equipment.weapon.id,bow.id);
  assert.equal(equippedGemGroups(s).flatMap(group=>group.active).find(member=>member.instance.id===iceShot.id).definition.id,'ice-shot');
  assert.deepEqual([s.gemInstances[cleave.id].level,s.gemInstances[cleave.id].xp],[4,123]);
  assert.deepEqual([s.gemInstances[melee.id].level,s.gemInstances[melee.id].xp],[3,456]);
  assert.equal(s.gemInstances[projectileSupport.id].definitionId,'projectiles');
  assert.ok(s.inventory.some(item=>item.id!==bow.id&&item.sockets?.gemIds?.includes(cleave.id)));
});
test('all main skills and supports have working requirements',()=>{
  assert.equal(new Set([...SKILLS,...SUPPORTS].map(g=>g.id)).size,SKILLS.length+SUPPORTS.length);
  for(const skill of SKILLS){
    if(!isGemAvailable(skill.id))continue;
    const s=build('scion',skill.id);s.running=false;setActiveGem(s,skill.id);assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
  }
  for(const g of SUPPORTS){
    if(!isGemAvailable(g.id))continue;
    if(!gemDefinition(g.id)?.roles?.includes('support'))continue;
    const skill=SKILLS.find(k=>isGemAvailable(k.id)&&canSupport(g,k));
    if(!skill){assert.ok(SKILLS.every(k=>!isGemAvailable(k.id)||!canSupport(g,k)));continue;}
    const s=build('scion',skill.id);const [support]=setSupports(s,[g.id]);const b=supportBonuses(s);assert.ok(Object.entries(b).filter(([,value])=>typeof value==='number').every(([,value])=>Number.isFinite(value)));assert.ok(Number.isFinite(b.damage)&&Number.isFinite(b.speed)&&Number.isFinite(b.repeat));
    const linked=equippedGemGroups(s).flatMap(group=>group.supports).find(member=>member.instance?.id===support.id);
    assert.ok(linked,`${g.id} instance ${support.id} remains in an equipped socket group`);
    assert.doesNotThrow(()=>deserializeGame(serializeGame(s)));
  }
});
test('equipment previews preserve independent socketed loadouts without changing live state',()=>{
  const s=createGame('duelist',42);s.level=30;setActiveGem(s,'cleave');setSupports(s,['melee-physical','guard']);
  const bow=generateItem(s,1,'normal','weapon','bow');bow.sockets=createSocketLayout(['白','白'],[[0,1]]);s.inventory.push(bow);
  const before=structuredClone(s),preview=previewEquipment(s,bow);assert.deepEqual(s,before);
  assert.ok(perform(s,'equip',{id:bow.id}).ok);assert.deepEqual(preview,getStats(s));
  assert.equal(equippedGemGroups(s).flatMap(group=>group.active).length,0);
  const iceShot=placeGem(s,'ice-shot',0);const projectile=placeGem(s,'projectiles',1);
  assert.deepEqual(equippedGemGroups(s).flatMap(group=>group.active).map(member=>member.instance.id),[iceShot.id]);
  assert.equal(equippedGemGroups(s).find(group=>group.active.length).supports[0].instance.id,projectile.id);
  assert.ok(s.inventory.some(item=>item.id!==bow.id&&item.sockets?.gemIds?.some(id=>before.gemInstances[id])));
  const wand=generateItem(s,1,'normal','weapon','wand');s.inventory.push(wand);const locked=structuredClone(s);
  assert.notEqual(previewEquipment(s,wand),null,'no class gate on weapons');assert.deepEqual(s,locked);
});
test('linked support instances use one group, retain PoB eligibility, and occupy the linked socket count',()=>{
  const melee=build('scion','cleave');
  const brute=setSupports(melee,['brutality','added-fire']);
  assert.equal(getStats(melee).damageParts.fire,0,'Brutality suppresses added elemental damage while both supports stay linked.');
  assert.deepEqual(equippedGemGroups(melee)[0].supports.map(member=>member.instance.id),brute.map(instance=>instance.id));

  const bow=build('ranger','split');
  setSupports(bow,['melee-physical']);
  assert.equal(supportBonuses(bow).meleePhysicalMore,1,'the melee support is ignored for a projectile bow skill.');

  const five=build('ranger','split');
  const ids=['haste','precision','leech','projectiles','guard'];
  const gems=setSupports(five,ids);
  assert.equal(equippedGemGroups(five)[0].indexes.length,6);
  assert.deepEqual(equippedGemGroups(five)[0].supports.map(member=>member.definition.id),ids);
  assert.equal(gems.length,5);
});

test('active and support instances in separate link groups never share support effects',()=>{
  const state=build('scion','fireball');
  const weapon=generateItem(state,100,'normal','weapon',state.equipment.weapon.weaponType);
  weapon.sockets=createSocketLayout(['白','白','白'],[[0],[1,2]]);
  state.equipment.weapon=weapon;
  const first=placeGem(state,'fireball',0);
  const second=placeGem(state,'ice-shot',1);
  const support=placeGem(state,'elemental-focus',2);
  const [fireGroup,iceGroup]=equippedGemGroups(state);

  assert.deepEqual(fireGroup.active.map(member=>member.instance.id),[first.id]);
  assert.deepEqual(fireGroup.supports,[]);
  assert.deepEqual(iceGroup.active.map(member=>member.instance.id),[second.id]);
  assert.deepEqual(iceGroup.supports.map(member=>member.instance.id),[support.id]);
  assert.deepEqual(supportedActiveGems(fireGroup,()=>true),[]);
  assert.deepEqual(supportedActiveGems(iceGroup,()=>true).map(link=>[link.activeInstanceId,link.supportInstanceId]),[[second.id,support.id]]);
});
test('seven roots reach every PoB node within the level 100 budget',()=>{
  assert.equal(new Set(Object.values(CLASS_START_NODES)).size,7);
  assert.equal(TREE_NODES.filter(n=>n.kind==='keystone').length,43);
  assert.equal(TREE_NODES.length,1748);
  for(const c of CLASSES){
    const s=createGame(c.id,42);s.level=100;assert.equal(passivePoints(s),99);
    const routes=routesFrom(c.id);
    assert.equal(routes.size,TREE_NODES.length-6);
    for(const [id,path] of routes){
      assert.ok(path.length<=33,`${c.id}/${id}`);
      assert.ok(treeConnected([s.allocated[0],...path],c.id));
    }
    assert.equal(perform(s,'allocate',{nodeId:`${c.id}-0-10`}).ok,false);
    for(let i=0;i<99;i++){const n=TREE_NODES.find(n=>n.kind!=='start'&&!s.allocated.includes(n.id)&&n.connections.some(id=>s.allocated.includes(id)));assert.ok(perform(s,'allocate',{nodeId:n.id}).ok);}
    assert.equal(passivePoints(s),0);const next=TREE_NODES.find(n=>n.kind!=='start'&&!s.allocated.includes(n.id)&&n.connections.some(id=>s.allocated.includes(id)));assert.equal(perform(s,'allocate',{nodeId:next.id}).ok,false);
  }
});
test('refund costs one regret per point, preserves adjacency and cannot reset class or ascendancy',()=>{
  const s=createGame('warrior',21);s.level=20;perform(s,'ascend',{id:'juggernaut'});
  const route=routesFrom(s.classId).get('pob-15868');
  assert.equal(route.length,3);
  for(const nodeId of route)assert.ok(perform(s,'allocate',{nodeId}).ok);
  let before=structuredClone(s);assert.equal(perform(s,'refund').ok,false);assert.deepEqual(s,before);assert.equal(canRefundNode(s,route[0]),false);
  s.currency.regret=3;before=structuredClone(s);assert.equal(perform(s,'refund-node',{nodeId:route[0]}).ok,false);assert.deepEqual(s,before);
  assert.ok(perform(s,'refund-node',{nodeId:route.at(-1)}).ok);assert.equal(s.currency.regret,2);assert.ok(perform(s,'refund').ok);assert.equal(s.currency.regret,0);assert.deepEqual(s.allocated,['start-warrior']);assert.equal(s.ascendancy,'juggernaut');
});
test('continuous and repeated damage, culling and fortify actually affect combat',()=>{
  // Viper Strike poisons on a 60% roll now, so give it a few swings.
  const s=build('scion','viper');for(let i=0;i<12;i++)actOnce(s);assert.ok(s.enemy.ailments.some(a=>a.kind==='poison'));const hp=s.enemy.hp;advanceEncounter(s,.25);assert.ok(s.enemy.hp<hp);
  // Ice Shot / Arc carry no invented fixed chill/shock any more
  // (source-backed conversion; chill strength is unmodelled), so a plain
  // hit inflicts neither without a chance source.
  const frost=build('scion','ice-shot');actOnce(frost);assert.equal(frost.enemy.chill,0);
  const shock=build('scion','lightning');actOnce(shock);assert.equal(shock.enemy.shock,0);
  const fire=build('scion','fireball');setSupports(fire,['elemental-focus']);actOnce(fire);assert.equal(fire.enemy.ailments.length,0);
  // Spell Echo repeats a plain spell (Void Echo channels now, so it is not eligible).
  const echo=build('scion','fireball');setSupports(echo,['echo']);assert.equal(supportBonuses(echo).repeat,2);actOnce(echo);assert.equal(echo.actionCount,1,'one use of the skill');
  const multi=build();setSupports(multi,['multistrike']);actOnce(multi);assert.equal(supportBonuses(multi).repeat,3);
  const fortify=build();setSupports(fortify,['fortify']);actOnce(fortify);assert.equal(fortify.fortifyStacks,1);assert.equal(fortify.fortifyTimer,6);
  const cull=build();setSupports(cull,['culling']);cull.enemy.hp=500;cull.enemy.maxHp=1e7;actOnce(cull);assert.equal(cull.kills,1);
});
test('blood magic pays skill costs from life, removes mana and cannot kill the player',()=>{
  const s=build('scion','heavy',['bloodMagic']);const stats=getStats(s);
  assert.equal(stats.maxMana,0);assert.equal(stats.manaCap,0);
  const hp=s.playerHp;actOnce(s);assert.ok(s.playerHp<hp);
  for(const slot of s.flasks)slot.flask=null; // no per-flask auto-drink masking the cost gate
  s.playerHp=1;const active=equippedGemGroups(s)[0].active[0];gemRuntimeFor(s,active.instance.id).actionTimer=getStats(s).interval;const enemyHp=s.enemy.hp;advanceEncounter(s,.25);assert.ok(s.playerHp>0);assert.equal(s.enemy.hp,enemyHp);
});
test('iron reflexes converts evasion rating to armour; ghost dance caps energy shield at evasion rating',()=>{
  const iron=build('scion','cleave',['ironReflexes']);iron.allocated.push(...TREE_NODES.filter(n=>n.stats?.evasionRating).slice(0,6).map(n=>n.id));assert.equal(getStats(iron).evasion,0);assert.ok(getStats(iron).armor>0);
  const ghost=build('scion','cleave',['ghostDance']);const stats=getStats(ghost);
  assert.ok(stats.barrierMax<=Math.floor(stats.evasionRating));
});
test('resolute technique always hits and never crits',()=>{
  const s=build('scion','cleave',['resoluteTechnique']);const stats=getStats(s);
  assert.equal(stats.critChance,0);assert.equal(stats.hitChance,1);
  for(let i=0;i<6;i++){actOnce(s);assert.equal(s.lastHit.crit,false);}
});
test('crimson dance changes the bleed stack limit; poison stacks are uncapped',()=>{
  const s=build('scion','heavy',['crimsonDance']),plain=build('scion','heavy');
  s.enemy.ailments=plain.enemy.ailments=Array.from({length:10},(_,i)=>({kind:'bleed',rate:i+1,remaining:1}));
  advanceEncounter(s,.25);advanceEncounter(plain,.25);
  assert.ok(Math.abs(s.enemy.dotDamage/plain.enemy.dotDamage-5.2)<1e-9,'Crimson Dance lets the eight strongest active bleeds deal damage');
  const poison=build('scion','viper');poison.enemy.ailments=Array.from({length:10},(_,i)=>({kind:'poison',rate:i+1,remaining:1}));
  advanceEncounter(poison,.25);assert.equal(poison.enemy.ailments.filter(a=>a.kind==='poison').length,10);
});
test('vaal pact disables life regeneration only; zealot oath regenerates a damage-absorbing shield',()=>{
  const vaal=build('scion','cleave',['vaalPact']);const hp=vaal.playerHp;advanceEncounter(vaal,1);assert.equal(vaal.playerHp,hp);
  assert.equal(perform(vaal,'flask').ok,true,'flask recovery works under Vaal Pact (3.19)');
  const shield=build('scion','cleave',['zealotsOath']);shield.allocated.push(...TREE_NODES.filter(n=>n.stats?.energyShield).slice(0,6).map(n=>n.id));const original=shield.playerHp;advanceEncounter(shield,1);assert.ok(shield.barrier>0);shield.enemy.damage=1;shield.enemy.interval=.25;shield.enemyTimer=1;advanceEncounter(shield,.25);assert.equal(shield.playerHp,original);
});
test('elemental overload grants more elemental damage for 8 seconds after a crit',()=>{
  const s=build('scion','fireball',['elementalOverload']);
  const before=getStats(s);assert.notEqual(before.elementalOverloadActive,true);
  s.elementalOverloadUntil={fireball:s.elapsed+8};
  const active=getStats(s);assert.equal(active.elementalOverloadActive,true);
  assert.ok(active.damageParts.fire>before.damageParts.fire*1.3);
});
test('perfect agony: hit damage 30% less, crit ailment DoT multiplier from crit modifiers',()=>{
  const agony=build('scion','viper',['perfectAgony']);const plain=build('scion','viper');
  assert.equal(getStats(agony).skillMultiplier,getStats(plain).skillMultiplier);
  assert.ok(Math.abs(getStats(agony).typedDamage/getStats(plain).typedDamage-.7)<.02);
  // Panel ailment rate is the non-crit rate; the bonus applies on crit.
  assert.equal(getStats(agony).ailmentRates.poison,getStats(plain).ailmentRates.poison);
});
test('point blank scales projectile damage by enemy distance',()=>{
  const near=build('scion','split',['pointBlank']);near.enemy.distance=5;
  const far=build('scion','split',['pointBlank']);far.enemy.distance=120;
  assert.ok(getStats(near).typedDamage>getStats(far).typedDamage*1.5);
});
test('arrow dancing doubles evasion rating against distant attackers only',()=>{
  const s=build('scion','split',['arrowDancing']);s.allocated.push(...TREE_NODES.filter(n=>n.stats?.evasionRating).slice(0,6).map(n=>n.id));s.enemy.distance=30;
  const distant=getStats(s);assert.equal(distant.arrowDancingProjectile,true);
  s.enemy.distance=5;const melee=getStats(s);assert.equal(melee.arrowDancingProjectile,false);
  assert.ok(distant.evasion>melee.evasion);
});
test('divine shield caps energy shield at armour',()=>{
  const s=build('scion','heavy',['divineShield']);const stats=getStats(s);
  assert.ok(stats.barrierMax<=stats.armor);
});
test('wind dancer reduces the first attack hit; glancing blows doubles block at 65% effect',()=>{
  const normal=build(),wind=build('scion','cleave',['windDancer']);
  for(const s of [normal,wind]){s.enemy.damage=100;s.enemy.interval=.25;s.enemyTimer=1;advanceEncounter(s,.25);}assert.ok(wind.playerHp>normal.playerHp);
  const block=build('scion','cleave',['glancingBlows']);const plain=build('scion','cleave');
  assert.ok(getStats(block).block>=getStats(plain).block);
  assert.equal(getStats(block).blockEffect,.65);
});
test('ghost dance gains shrouds over time and a life flask is non-stacking recovery over time',()=>{
  const ghost=build('scion','cleave',['ghostDance']);advanceEncounter(ghost,2.25);
  assert.ok(ghost.ghostShrouds>=1,'ghost dance must gain a shroud every 2 seconds');
  const s=build('scion','cleave');s.running=false;const hp=s.playerHp;assert.ok(perform(s,'flask').ok);assert.equal(s.playerHp,hp);assert.equal(s.flaskCharges,20);assert.equal(s.flaskHealing,3);assert.equal(perform(s,'flask').ok,false);s.running=true;advanceEncounter(s,3);assert.equal(s.flaskHealing,0);assert.ok(s.playerHp>hp+getStats(s).maxHp*.29);
});
test('large-step and quarter-second settlement match during active ailments and save round trips',()=>{
  const a=build('shadow','viper');
  const goal=TREE_NODES.find(node=>node.effect==='perfectAgony').id;
  for(const nodeId of routesFrom(a.classId).get(goal))assert.ok(perform(a,'allocate',{nodeId}).ok);
  setSupports(a,['poison-support','multistrike']);a.running=true;
  const b=structuredClone(a);advanceEncounter(a,60);for(let i=0;i<240;i++)advanceEncounter(b,.25);assert.deepEqual(a,b);assert.doesNotThrow(()=>deserializeGame(serializeGame(a)));
});
test('old versions, invalid socket definitions, disconnected trees and nonfinite effects are rejected',()=>{
  const s=createGame();for(const mutate of [s=>s.version=VERSION-1,s=>s.equipment.weapon.weaponType='sword',s=>s.gemInstances[s.equipment.weapon.sockets.gemIds[0]].definitionId='missing-gem',s=>s.allocated.push('warrior-0-10'),s=>s.barrier='Infinity',s=>s.actionCount=-1,s=>s.equipment.body={}]){const raw=structuredClone(s);mutate(raw);assert.throws(()=>deserializeGame(serializeGame(raw)));}
});
test('enemy stats stay unchanged and drop rules follow pack tuning',()=>{
  // 2026-12-27 定版：普通装备掉率 .02→.08；酊剂 3.23 新增整类封掉落入口。
  assert.deepEqual(DROP_RULES,{equipment:.08,bossEquipment:.04,rare:.16,magic:.52,bossRare:.65,unique:.028,exalt:.00002,divine:.00001,flask:.01});
  for(const z of ZONES){const m=monsterStats(z);assert.equal(m.maxHp,Math.round((60+z.level*13)*1.025**z.level));assert.equal(m.interval,1.9);}
});

test('shared builds round-trip every class into a paused sandbox without carrying wealth or inventory',()=>{
  for(const {id} of CLASSES){
    const live=createGame(id,821);
    live.level=12;live.running=true;live.currency.chaos=37;
    live.inventory.push(generateItem(live,10,'rare','boots'));
    const before=structuredClone(live),text=exportBuild(live);
    assert.equal(typeof text,'string');
    const packet=JSON.parse(text);
    assert.equal(packet.version,6);
    assert.equal(packet.build.classId,id);
    assert.equal(packet.build.level,12);
    assert.deepEqual(packet.build.equipment,live.equipment);
    for(const key of ['inventory','gold','currency']){
      assert.ok(!Object.hasOwn(packet,key)&&!Object.hasOwn(packet.build,key),key);
    }
    const box=importBuild(text);
    assert.equal(box.sandbox,true);assert.equal(box.running,false);
    assert.deepEqual(box.inventory,[]);assert.equal('gold' in box,false);
    assert.notEqual(box.currency.chaos,live.currency.chaos);
    for(const key of ['classId','level','equipment','gemInstances','allocated'])assert.deepEqual(box[key],before[key],`${id}: ${key}`);
    assert.throws(()=>serializeGame(box));
    assert.deepEqual(live,before);
  }
});

test('build v5 exports gem instances and reservation pools with reset combat runtime',()=>{
  const live=createGame('witch',822);
  const gem=createGemInstance(live,'pob-haste',{level:5});
  assert.ok(perform(live,'gem-socket',{slot:'weapon',index:1,id:gem.id}).ok);
  assert.ok(perform(live,'gem-reservation',{instanceId:gem.id,pool:'life'}).ok);
  live.gemRuntime[gem.id].actionTimer=1.25;
  live.gemRuntime[gem.id].castCount=3;
  const packet=JSON.parse(exportBuild(live));
  assert.equal(packet.version,6);
  assert.deepEqual(packet.build.gemInstances,live.gemInstances);
  assert.equal(packet.build.gemRuntime[gem.id].reservationPool,'life');
  assert.equal(packet.build.gemRuntime[gem.id].actionTimer,0);
  assert.equal(packet.build.gemRuntime[gem.id].castCount,0);
  for(const key of ['skillId','supports','gems','gemQuality','auraPools','auras','curses','triggerIds','ally','rune','socketSlot'])assert.equal(Object.hasOwn(packet.build,key),false,key);
  const copy=importBuild(JSON.stringify(packet));
  assert.equal(copy.gemRuntime[gem.id].reservationPool,'life');
  assert.equal(copy.gemRuntime[gem.id].actionTimer,0);
  assert.deepEqual(copy.gemInstances,live.gemInstances);
  // Trigger/curse order accessors were removed with those systems.
  assert.equal('triggerOrder' in getStats(copy).mechanicAccess,false);
  assert.equal('curseOrder' in getStats(copy).mechanicAccess,false);
});

test('战吼宝石品质经真实棱石入口保存到构筑，导入后相互独立，旧战吼字段导入忽略不导出',()=>{
  const live=createGame('duelist',98);
  live.level=70;
  equipGemAttributes(live);
  live.currency.gemcutter=9;
  const body=generateItem(live,70,'normal','body');
  body.sockets=createSocketLayout(Array(4).fill('白'),[[0,1,2,3]]);
  live.equipment.body=body;
  const cries={};
  for(const [index,id] of ['pob-intimidating-cry','pob-enduring-cry','pob-ancestral-cry'].entries()){
    const instance=createGemInstance(live,id,{level:20});
    cries[id]=instance;
    assert.ok(perform(live,'gem-socket',{slot:'body',index,id:instance.id}).ok);
  }
  for(const [id,quality] of [['pob-intimidating-cry',2],['pob-enduring-cry',3],['pob-ancestral-cry',4]]){
    for(let i=0;i<quality;i++)assert.ok(perform(live,'currency-use',{currency:'gemcutter',id}).ok);
  }
  assert.equal(live.currency.gemcutter,0);
  const qualities=state=>Object.fromEntries(Object.entries(cries)
    .map(([id,instance])=>[id,state.gemInstances[instance.id].quality]));
  const expected={'pob-intimidating-cry':2,'pob-enduring-cry':3,'pob-ancestral-cry':4};
  const saved=deserializeGame(serializeGame(live));
  assert.deepEqual(qualities(saved),expected);
  assert.equal(saved.warcries,undefined);
  const text=exportBuild(saved),a=importBuild(text),b=importBuild(text);
  const packet=JSON.parse(text);
  assert.equal(Object.hasOwn(packet.build,'warcry'),false);
  assert.equal(Object.hasOwn(packet.build,'warcryQuality'),false);
  assert.deepEqual(qualities(a),expected);
  a.gemInstances[cries['pob-intimidating-cry'].id].quality++;
  assert.deepEqual(qualities(b),expected);
  // Legacy self-selected warcry fields: accepted on import, ignored.
  for(const mutate of [
    p=>{p.build.warcry='intimidating';p.build.warcryQuality={intimidating:2,enduring:3,ancestral:4};},
    p=>p.build.warcryQuality={intimidating:21},
    p=>p.build.warcryQuality={ancestral:.5},
    p=>{p.build.warcry='bogus';p.build.warcryQuality={unknown:1};},
  ]){
    const legacy=JSON.parse(text);mutate(legacy);
    const imported=importBuild(JSON.stringify(legacy));
    assert.equal(imported.warcries,undefined);
    assert.deepEqual(qualities(imported),expected);
  }
});

test('max-level trial gear, socketed jewel and talent path survive sharing into independent copies',()=>{
  const live=createGame('witch',931),before=structuredClone(live),trial=makeSandbox(live,true);
  assert.ok(perform(trial,'allocate-path',{nodeId:'witch-1-5'}).ok);
  trial.jewelBag=[{id:'trial-jewel',kind:'normal',base:'cobalt',level:50,rarity:'magic',
    affixes:[{id:'PercentIncreasedLifeJewel',side:'prefixes',values:[7]}],name:'试验珠宝'}];
  assert.ok(perform(trial,'jewel',{branch:'witch',id:'trial-jewel'}).ok);
  assert.ok(editGear(trial,{slot:'body',op:'blank'}).ok);
  const life=pobModsForItem(trial.equipment.body,'prefixes').find(def=>def.stat==='maxHp'&&def.tier===1);
  assert.ok(editGear(trial,{slot:'body',op:'add',tier:life.tier,mod:life.series}).ok);
  const expected=structuredClone(trial),text=exportBuild(trial),a=importBuild(text),b=importBuild(text);
  assert.equal(a.level,100);assert.equal(a.sandbox,true);assert.equal(a.running,false);
  assert.equal(getStats(a).maxHp,getStats(expected).maxHp);
  for(const key of ['equipment','allocated'])assert.deepEqual(a[key],expected[key],key);
  // Global-id repair rewrites the hand-written trial jewel id on import;
  // the socket reference must follow the jewel in the bag.
  assert.equal(a.jewels.witch,a.jewelBag[0].id);
  assert.match(a.jewelBag[0].id,/^jewel-[0-9a-f-]{36}-\d+$/);
  a.equipment.body.prefixes.length=0;a.allocated.pop();delete a.jewels.witch;
  for(const key of ['equipment','allocated'])assert.deepEqual(b[key],expected[key],key);
  assert.equal(b.jewels.witch,b.jewelBag[0].id);
  assert.deepEqual(trial,expected);assert.deepEqual(live,before);
});

test('build importer rejects malformed input, live saves, wrong versions and invalid build choices',()=>{
  const live=createGame('ranger',57),text=exportBuild(live);
  for(const input of ['','{','null','[]','{}',serializeGame(live)])assert.throws(()=>importBuild(input));
  for(const [reason,mutate] of Object.entries({
    version:p=>p.version=1,
    oldBuildFields:p=>p.build.auraPools={prism:'life'},
    classId:p=>p.build.classId='unknown',
    level:p=>p.build.level=101,
    unknownTalent:p=>p.build.allocated.push('missing-node'),
    overBudget:p=>p.build.allocated.push(...shortestTalentRoute([CLASS_START_NODES.ranger],'ranger','pob-4177')),
    disconnected:p=>{p.build.level=100;p.build.allocated.push('warrior-0-10');},
    wrongSlot:p=>p.build.equipment.weapon.slot='boots',
    malformedGear:p=>p.build.equipment.body={}
  })){
    const packet=JSON.parse(text);mutate(packet);
    assert.throws(()=>importBuild(JSON.stringify(packet)),reason);
  }
});

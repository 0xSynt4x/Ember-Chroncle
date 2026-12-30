import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {advanceGame,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {supportBonuses} from '../src/core/systems.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {renderCharacterSheet} from '../src/ui/character-attributes-view.mjs';
import {sparks} from '../src/combat/actors.mjs';

function setup(level=1){
  const s=createGame('witch',7);s.level=100;equipGemAttributes(s);s.zoneId=s.highestZone=6;
  if(!s.equipment.body)s.equipment.body=generateItem(s,1,'normal','body');
  s.equipment.weapon.sockets=createSocketLayout(Array(3).fill('白'),[[0,1,2]]);
  ['fireball','pob-support-arcane-surge'].forEach((id,index)=>{
    const instance=createGemInstance(s,id,{level});
    assert.ok(perform(s,'gem-socket',{slot:'weapon',index,id:instance.id}).ok);
    if(index===0)s.activeGemInstanceId=instance.id;
  });
  s.running=true;advanceGame(s,.25);
  Object.assign(s.enemy,{hp:1e12,maxHp:1e12,interval:10,monsterMods:[]});
  s.mana=getStats(s).manaCap;return s;
}

test('秘术增强耗魔累计触发涌动并按卡面回蓝',()=>{
  const s=setup(1),before=getStats(s);
  assert.equal(supportBonuses(s,before).arcaneSurge.threshold,15);
  for(let i=0;i<40&&!(s.arcaneSurgeUntil>s.elapsed);i++){s.mana=before.manaCap;advanceGame(s,.25);if(s.enemy)Object.assign(s.enemy,{hp:1e12,maxHp:1e12,interval:10});}
  assert.ok(s.arcaneSurgeUntil>s.elapsed,'surge triggered');
  const after=getStats(s),support=supportBonuses(s,after);
  assert.ok(Math.abs(support.more.spell-1.14)<1e-9,support.more.spell);
  assert.ok(Math.abs(support.castSpeed-1.2)<1e-9,support.castSpeed);
  assert.ok(Math.abs(after.manaRegen/before.manaRegen-1.3)<.02,`${before.manaRegen}->${after.manaRegen}`);
  s.running=false;if(s.enemy){s.enemy.hp=1000;s.enemy.maxHp=1000;}const saved=deserializeGame(serializeGame(s));
  assert.deepEqual(saved.arcaneSurgeSpentByInstance,s.arcaneSurgeSpentByInstance);
});

test('移速标注抢先量，CPU动画限流接线',()=>{
  const s=setup(1),stats=getStats(s);
  assert.match(renderCharacterSheet(stats,{charges:s.charges}),/普通怪群首击抢先/);
  assert.equal((sparks.match(/<i /g)||[]).length,8);
  const stage=readFileSync(new URL('../src/game/stage.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(stage,/getAnimations/);
  assert.match(stage,/DAMAGE_FLOAT_LIMIT=48/);
  assert.match(stage,/floatPools/);
  assert.match(stage,/summonSyncAt/);
});

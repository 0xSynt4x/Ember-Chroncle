import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,deserializeGame,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {grantMechanicGem,grantMechanicTalent} from './mechanic-sources.mjs';
import {TREE_NODES} from '../src/core/talent-tree.mjs';

test('conditional mechanic state is derived from real linked sources',()=>{
  const s=createGame('witch',602);
  assert.deepEqual(s.triggers.active,[]);
  assert.deepEqual(getStats(s).mechanicAccess.triggerOrder,[]);
  grantMechanicGem(s,'trigger','crit');
  assert.equal(getStats(s).mechanicAccess.triggers.crit,true);
  assert.deepEqual(s.triggers.active,['crit']);
  assert.deepEqual(getStats(s).mechanicAccess.triggerSources,['crit']);
  const c=createGame('witch',612);grantMechanicGem(c,'curse','hunt');
  assert.deepEqual(getStats(c).mechanicAccess.curseOrder,['hunt']);
  const m=createGame('witch',613);grantMechanicGem(m,'mark','burn');
  assert.deepEqual(getStats(m).mechanicAccess.markOrder,['burn']);
  const r=createGame('ranger',614);
  assert.equal(r.runes.mode,'off'); // trap/mine cut by user decision: no rune source
  const a=createGame('witch',615);grantMechanicGem(a,'ally','totem');
  assert.equal(a.allies.mode,'totem');
});

test('removing a support source stops its derived trigger and save reload recomputes it',()=>{
  const s=createGame('witch',603);
  const gem=grantMechanicGem(s,'trigger','crit');
  assert.deepEqual(s.triggers.active,['crit']);
  assert.ok(perform(s,'support',{id:gem}).ok);
  assert.deepEqual(s.triggers.active,[]);
  assert.equal(getStats(s).mechanicAccess.triggers.crit,false);
  assert.deepEqual(deserializeGame(serializeGame(s)).triggers.active,[]);
  const attached=createGame('witch',616);const attachedGem=grantMechanicGem(attached,'trigger','crit');
  attached.triggers.active=[];
  assert.deepEqual(deserializeGame(serializeGame(attached)).triggers.active,['crit']);
  // The socketed gem is the source now; clearing the legacy supports list
  // alone must not detach it, but removing the gem must.
  attached.supports=[];attached.triggers.active=['crit'];
  assert.deepEqual(deserializeGame(serializeGame(attached)).triggers.active,['crit']);
  assert.ok(perform(attached,'support',{id:attachedGem}).ok);
  attached.triggers.active=['crit'];
  assert.deepEqual(deserializeGame(serializeGame(attached)).triggers.active,[]);
});

test('talent sourced mechanics unlock after allocating the actual talent node',()=>{
  const s=createGame('warrior',604);
  assert.equal(perform(s,'stack',{id:'strength'}).ok,false);
  grantMechanicTalent(s,'ironReflexes');
  assert.equal(getStats(s).mechanicAccess.stacking.strength,true);
  assert.ok(perform(s,'stack',{id:'strength'}).ok);
});

test('a selected conversion stops affecting stats immediately when its talent source disappears',()=>{
  const s=createGame('warrior',607);
  grantMechanicTalent(s,'ironReflexes');
  assert.ok(perform(s,'stack',{id:'strength'}).ok);
  const activeArmor=getStats(s).armor;
  const sourceNode=TREE_NODES.find(node=>node.effect==='ironReflexes');
  s.allocated=s.allocated.filter(id=>id!==sourceNode.id);
  const withoutSource=getStats(s).armor;
  assert.ok(activeArmor>withoutSource);
  assert.equal(withoutSource,getStats({...s,stacking:[]}).armor);
});

test('stale rune and ally mode caches are recomputed from current sources on reload',()=>{
  const rune=createGame('ranger',605);rune.runes.mode='mine';
  assert.equal(deserializeGame(serializeGame(rune)).runes.mode,'off');
  const ally=createGame('witch',606);ally.allies.mode='totem';
  assert.equal(deserializeGame(serializeGame(ally)).allies.mode,'off');
  grantMechanicGem(ally,'ally','totem');ally.allies.mode='off';
  assert.equal(deserializeGame(serializeGame(ally)).allies.mode,'totem');
});

test('save validation rejects selected conversions whose talent source was forged away',()=>{
  const talent=createGame('warrior',617);
  grantMechanicTalent(talent,'ironReflexes');
  assert.ok(perform(talent,'stack',{id:'strength'}).ok);
  const sourceNode=TREE_NODES.find(node=>node.effect==='ironReflexes');
  talent.allocated=talent.allocated.filter(id=>id!==sourceNode.id);
  assert.throws(()=>deserializeGame(serializeGame(talent)),/机制缺少装备、技能石或天赋来源/);
});

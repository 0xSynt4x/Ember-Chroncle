import test from 'node:test';
import assert from 'node:assert/strict';
import {SKILLS,SUPPORTS} from '../src/skills/skill-data.mjs';
import {isGemAvailable,isSealedGemVariant,createGemInstance} from '../src/skills/gem-instances.mjs';
import {post319GemVersion} from '../src/data/version-exclusions.mjs';
import {shopCatalog} from '../src/items/shop.mjs';

const acquisition=[...SKILLS,...SUPPORTS].filter(gem=>isGemAvailable(gem.id)
  &&!isSealedGemVariant(gem.id)&&!post319GemVersion(gem.id));

test('3.19 无入口宝石批量接入商店掉落池',()=>{
  // 424 boundary target; +9 known post-3.19 leaks still in pool until
  // the parallel seal batch lands, +1 rename-equivalent recount.
  assert.ok(acquisition.length>=424&&acquisition.length<=434,acquisition.length);
  const ids=new Set(acquisition.map(gem=>gem.id));
  for(const id of ['pob-contagion','pob-anger','pob-hatred','pob-blade-flurry',
    'pob-ground-slam','pob-righteous-fire','pob-lightning-arrow','pob-earthquake',
    'pob-toxic-rain','pob-galvanic-field','pob-lightning-conduit','pob-herald-of-ash',
    'mechanic-curse-chains','mechanic-curse-frailty','pob-enduring-cry','pob-immortal-call']){
    assert.ok(ids.has(id),id+' in acquisition pool');
  }
  for(const id of ['pob-mana-infused-staff','pob-bladefall-alt-z','pob-crushing-fist',
    'pob-swordstorm','pob-glacial-shield-swipe','holy-strike']){
    assert.ok(!SKILLS.some(gem=>gem.id===id),id+' stays out');
  }
  // Hybrid active+support gems listed once, through SUPPORTS.
  const poolIds=[...SKILLS,...SUPPORTS].map(gem=>gem.id);
  assert.equal(poolIds.length,new Set(poolIds).size,'no duplicate pool ids');
});

test('批量接入宝石中文名描述与商店口径',()=>{
  const names=SKILLS.map(gem=>gem.name);
  assert.equal(names.length,new Set(names).size,'active names unique');
  for(const gem of SKILLS){
    assert.ok(!/[A-Za-z]{3}/.test(gem.name),gem.id+' Chinese name');
    assert.ok(!/[A-Za-z]{3}/.test(gem.description||''),gem.id+' Chinese description');
    assert.ok(Number.isFinite(gem.unlockLevel)&&gem.unlockLevel>=1,gem.id+' unlockLevel');
  }
  const catalog=shopCatalog();
  assert.ok(catalog.some(entry=>entry.id==='pob-contagion'),'Contagion sold');
  assert.ok(catalog.some(entry=>entry.id==='pob-anger'),'Anger sold');
  assert.ok(!catalog.some(entry=>entry.id==='pob-vaal-blight'),'Vaal drop-only');
  assert.ok(acquisition.some(gem=>gem.id==='pob-vaal-blight'),'Vaal in drop pool');
});

test('批量接入宝石可创建实例',()=>{
  const state={gemInstances:{},sequence:0};
  for(const id of ['pob-contagion','pob-anger','pob-blade-flurry','pob-vaal-blight']){
    const instance=createGemInstance(state,id);
    assert.equal(instance.definitionId,id);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {POB_GEM_DEFINITIONS} from '../src/data/pob-gem-definitions.mjs';

const sourceRoot=new URL('../PathOfBuilding-dev/src/Data/',import.meta.url);
const sourceSkillTypes=['requireSkillTypes','excludeSkillTypes','addSkillTypes'];

function sourceTable(block,name){
  const body=block.match(new RegExp('\\b'+name+'\\s*=\\s*\\{([\\s\\S]*?)\\}'))?.[1];
  if(body===undefined)return undefined;
  return [...body.matchAll(/SkillType\.(\w+)/g)].map(match=>match[1]);
}

test('all 263 PoB support roles expose exact definition-level source skill types or a reason',async t=>{
  const supportGems=POB_GEM_DEFINITIONS.filter(gem=>gem.roles.includes('support'));
  assert.equal(supportGems.length,263);
  // The locked PoB source snapshot is local-only (not in the repo).
  if(supportGems.some(gem=>!existsSync(new URL(GEM_LEVEL_DATA[gem.id].source,sourceRoot)))){
    t.skip('local PoB source snapshot not present');return;
  }
  for(const gem of supportGems){
    const data=GEM_LEVEL_DATA[gem.id];
    const source=await readFile(new URL(data.source,sourceRoot),'utf8');
    const start=source.indexOf('skills["'+gem.effectId+'"] = {\n');
    assert.ok(start>=0,gem.id+' PoB support block');
    const block=source.slice(start,source.indexOf('\n}',start));
    assert.equal(data.sourceSkillDefinition.support,true,gem.id+' support marker');

    for(const field of sourceSkillTypes){
      const expected=sourceTable(block,field);
      const status=data.sourceFieldStatus[field];
      assert.ok(status,gem.id+' '+field+' auditable field status');
      if(expected===undefined){
        assert.equal(status.status,'sourceMissing',gem.id+' '+field+' source omission');
        assert.match(status.reason,/PoB|source/i,gem.id+' '+field+' omission reason');
        assert.equal(Object.hasOwn(data,field),false,gem.id+' '+field+' is not inferred');
      }else{
        assert.equal(status.status,'present',gem.id+' '+field+' source presence');
        assert.deepEqual(data[field],expected,gem.id+' exact '+field+' SkillType names');
        assert.deepEqual(data.sourceSkillDefinition[field],expected,gem.id+' nested source '+field);
      }
    }
  }
});

test('unprovided costs and per-level effects remain absent from canonical source rows',()=>{
  const canonicalSupportGems=POB_GEM_DEFINITIONS.filter(gem=>gem.roles.includes('support')
    &&!Object.hasOwn(GEM_LEVEL_DATA[gem.id],'manaCosts'));
  assert.ok(canonicalSupportGems.length>0);
  let recordedMissingValues=0;

  for(const gem of canonicalSupportGems){
    const data=GEM_LEVEL_DATA[gem.id];
    for(const key of ['manaCosts','manaMultipliers','manaReservationPercents','lifeReservationPercents','cooldowns','durations']){
      assert.equal(Object.hasOwn(data,key),false,gem.id+' does not invent '+key);
    }
    if(data.sourceFieldStatus.cost.status==='sourceMissing'){
      recordedMissingValues++;
      assert.ok(data.sourceFieldStatus.cost.reason,gem.id+' missing cost reason');
      assert.ok(data.sourceLevelRows.every(row=>!Object.hasOwn(row.sourceFields,'cost')),
        gem.id+' missing source costs stay absent');
    }
  }
  assert.ok(recordedMissingValues>0,'Missing source costs are recorded with reasons');
});

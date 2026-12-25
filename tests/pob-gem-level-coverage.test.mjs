import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {GEM_LEVEL_DATA,GEM_LEVEL_LEGACY_EFFECTS,GEM_LEVEL_SOURCE_SHA256} from '../src/data/gem-level-data.mjs';
import {POB_ACTIVE_GEMS} from '../src/data/pob-active-gem-catalog.mjs';
import {POB_GEM_DEFINITIONS} from '../src/data/pob-gem-definitions.mjs';

const sourceRoot=new URL('../PathOfBuilding-dev/src/Data/',import.meta.url);
const sourceText=async path=>readFile(new URL(path,sourceRoot),'utf8');
// The locked PoB snapshot is not in the repo; source-comparison tests skip
// when it is absent instead of failing the whole file at import time.
let sourceMissing=false;
let skillFiles=[];
try{
  skillFiles=(await readdir(new URL('Skills/',sourceRoot))).filter(file=>file.endsWith('.lua')).sort();
}catch(error){
  if(error.code!=='ENOENT')throw error;
  sourceMissing=true;
}

function statTable(block,name){
  const body=block.match(new RegExp('\\b'+name+' = \\{([\\s\\S]*?)\\n\\t\\},'))?.[1];
  if(body===undefined)return undefined;
  const entries=[...body.matchAll(/\{\s*"([^"]+)"\s*,\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*\}/g)]
    .map(([,key,value])=>[key,Number(value)]);
  assert.equal(entries.length,[...body.matchAll(/\{\s*"/g)].length,name+' source entries must all parse');
  assert.equal(new Set(entries.map(([key])=>key)).size,entries.length,name+' source stats must be unique');
  return Object.fromEntries(entries);
}

function numericFields(text){
  return Object.fromEntries([...text.matchAll(/\b([A-Za-z_]\w*) = ([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/g)]
    .map(([,key,value])=>[key,Number(value)]));
}

function parseLevelRows(block){
  const stats=[...(block.match(/^\tstats = \{([\s\S]*?)\n\t\},/m)?.[1]??'').matchAll(/"([^"]+)"/g)]
    .map(match=>match[1]);
  return [...block.matchAll(/^\t\t\[(\d+)\] = \{ (.*?)levelRequirement = (\d+),([^\n]*)/gm)]
    .map((match,index)=>{
      const values=match[2].split(', ').filter(value=>value&&!value.includes('=')).map(Number);
      const fields=match[2]+match[4];
      const costMatch=fields.match(/\bcost = \{([^}]*)\}/);
      const interpolation=fields.match(/\bstatInterpolation = \{([^}]*)\}/)?.[1];
      const sourceFields=numericFields(fields.replace(/\bcost = \{[^}]*\}/,'').replace(/\bstatInterpolation = \{[^}]*\}/,''));
      sourceFields.levelRequirement=Number(match[3]);
      if(costMatch)sourceFields.cost=numericFields(costMatch[1]);
      const statInterpolation=interpolation===undefined?undefined:
        [...interpolation.matchAll(/[+-]?(?:\d+\.?\d*|\.\d+)/g)].map(value=>Number(value[0]));
      return {
        level:Number(match[1]),
        levelRequirement:Number(match[3]),
        values,
        statValues:Object.fromEntries(stats.slice(0,values.length).map((stat,valueIndex)=>[stat,values[valueIndex]])),
        ...(statInterpolation===undefined?{}:{statInterpolation}),
        sourceFields,
      };
    });
}

const gemMetadataById=new Map();
for(const match of (sourceMissing?'':await sourceText('Gems.lua')).matchAll(/^\t\[("[^\n]+")\] = \{\n([\s\S]*?)\n\t\},/gm)){
  const metadataId=JSON.parse(match[1]);
  const block=match[2];
  const effectId=block.match(/\bgrantedEffectId = "(\w+)"/)?.[1];
  if(effectId)gemMetadataById.set(metadataId,{
    effectId,
    secondaryEffectId:block.match(/\bsecondaryGrantedEffectId = "(\w+)"/)?.[1],
    requirements:{
      str:Number(block.match(/\breqStr = (\d+)/)?.[1]),
      dex:Number(block.match(/\breqDex = (\d+)/)?.[1]),
      int:Number(block.match(/\breqInt = (\d+)/)?.[1]),
    },
    naturalMaxLevel:Number(block.match(/\bnaturalMaxLevel = (\d+)/)?.[1]),
  });
}

const skillDefinitionsByEffect=new Map();
for(const file of skillFiles){
  const text=await sourceText('Skills/'+file);
  for(const match of text.matchAll(/^skills\["(\w+)"\] = \{\n([\s\S]*?)\n\}/gm)){
    const effectId=match[1];
    const rows=parseLevelRows(match[2]);
    const entries=skillDefinitionsByEffect.get(effectId)??[];
    entries.push({block:match[2],source:'Skills/'+file,rows});
    skillDefinitionsByEffect.set(effectId,entries);
  }
}

test('all 822 PoB gem definitions have one identity-matched level record',(t)=>{
  if(sourceMissing){ t.skip('local PoB source snapshot not present'); return; }
  assert.equal(POB_GEM_DEFINITIONS.length,822);
  assert.equal(new Set(POB_GEM_DEFINITIONS.map(gem=>gem.id)).size,822);
  assert.equal(new Set(POB_GEM_DEFINITIONS.map(gem=>gem.metadataId)).size,822);
  assert.equal(new Set(POB_GEM_DEFINITIONS.map(gem=>gem.effectId)).size,822);

  const sourceResources=new Set();
  for(const gem of POB_GEM_DEFINITIONS){
    const data=GEM_LEVEL_DATA[gem.id];
    assert.ok(data,'Missing level record for '+gem.id);
    assert.equal(data.sourceGem.id,gem.id,gem.id+' stable project id');
    assert.equal(data.sourceGem.metadataId,gem.metadataId,gem.id+' PoB metadata id');
    assert.equal(data.effect,gem.effectId,gem.id+' PoB effect id');
    assert.equal(data.sourceGem.effectId,gem.effectId,gem.id+' source gem effect id');
    assert.deepEqual(data.sourceGem.roles,gem.roles,gem.id+' roles');
    assert.deepEqual(data.sourceGem.tags,gem.tags,gem.id+' tags');
    assert.equal(data.sourceGem.phaseStatus,gem.phaseStatus,gem.id+' phase registration');
    assert.equal(data.sourceGem.attributeColorSourceStatus,gem.attributeColorSourceStatus,gem.id+' source color status');

    const metadata=gemMetadataById.get(gem.metadataId);
    assert.ok(metadata,gem.id+' PoB Gems.lua metadata');
    assert.equal(metadata.effectId,gem.effectId,gem.id+' effect-to-metadata pairing');
    assert.deepEqual(data.sourceGem.requirements,metadata.requirements,gem.id+' raw attribute requirements');
    assert.equal(data.naturalMaxLevel,metadata.naturalMaxLevel,gem.id+' natural max level');
    assert.equal(data.secondaryEffectId,metadata.secondaryEffectId,gem.id+' secondary granted effect from exact metadata');

    const sourceEntries=skillDefinitionsByEffect.get(gem.effectId)??[];
    assert.equal(sourceEntries.length,1,gem.id+' must resolve to one source skill definition');
    const source=sourceEntries[0];
    assert.equal(data.source,source.source,gem.id+' source file');
    assert.equal(data.cap,source.rows.length,gem.id+' source row count');
    assert.ok(data.cap>=metadata.naturalMaxLevel,gem.id+' has rows through natural maximum level');
    assert.equal(data.sourceLevelRows.length,source.rows.length,gem.id+' complete source rows');
    assert.deepEqual(data.requirements,source.rows.map(row=>row.levelRequirement),gem.id+' per-level character requirements');
    assert.deepEqual(data.sourceSkillDefinition.stats,
      [...(source.block.match(/^\tstats = \{([\s\S]*?)\n\t\},/m)?.[1]??'').matchAll(/"([^"]+)"/g)].map(match=>match[1]),
      gem.id+' source stat names');

    for(const [index,row] of source.rows.entries()){
      assert.deepEqual(data.sourceLevelRows[index],row,gem.id+' source level '+(index+1));
      for(const [resource,resourceStatus] of Object.entries(data.sourceFieldStatus.costResources)){
        const level=index+1;
        const listed=Object.hasOwn(row.sourceFields.cost??{},resource);
        if(listed){
          sourceResources.add(resource);
          assert.ok(resourceStatus.presentLevels.includes(level),gem.id+' level '+level+' '+resource+' source presence');
          assert.equal(resourceStatus.valuesByLevel[level],row.sourceFields.cost[resource],
            gem.id+' level '+(index+1)+' '+resource+' cost');
        }else if(Object.hasOwn(row.sourceFields,'cost')){
          assert.ok(resourceStatus.notApplicableLevels.includes(level),
            gem.id+' level '+level+' absent '+resource+' cost');
          assert.ok(resourceStatus.notApplicableReason,resource+' not-applicable reason');
        }else{
          assert.ok(resourceStatus.sourceMissingLevels.includes(level),
            gem.id+' level '+level+' unspecified '+resource+' cost');
          assert.ok(resourceStatus.sourceMissingReason,resource+' missing-source reason');
        }
      }
    }

    for(const field of ['qualityStats','constantStats']){
      const expected=statTable(source.block,field);
      const imported=data.sourceSkillDefinition[field];
      if(expected===undefined){
        assert.equal(imported.status,'sourceMissing',gem.id+' '+field+' omission');
        assert.ok(imported.reason,gem.id+' '+field+' omission reason');
      }else assert.deepEqual(imported,{status:'present',value:expected},gem.id+' '+field+' source values');
    }
  }

  for(const resource of ['Mana','Life','ES','Soul'])assert.ok(sourceResources.has(resource),resource+' source costs are imported');
  assert.ok(GEM_LEVEL_DATA['pob-vaal-fireball'].sourceFieldStatus.costResources.Rage,
    'Rage cost status is explicitly represented even when PoB does not list it');

  const canonicalRows=Object.entries(GEM_LEVEL_DATA).filter(([id,row])=>row.sourceGem?.id===id);
  assert.equal(canonicalRows.length,new Set(canonicalRows.map(([id])=>id)).size,
    'Each source gem appears once across canonical and retained runtime IDs');
  assert.equal(canonicalRows.length,822);
  assert.equal(POB_ACTIVE_GEMS.length,578);
  for(const gem of POB_ACTIVE_GEMS){
    assert.equal(GEM_LEVEL_DATA[gem.id].sourceGem.id,gem.id,gem.id+' active catalogue ID');
    assert.equal(GEM_LEVEL_DATA[gem.id].sourceGem.metadataId,gem.metadataId,gem.id+' active metadata ID');
    assert.deepEqual(GEM_LEVEL_DATA[gem.id].sourceGem.roles,gem.roles,gem.id+' active catalogue roles');
    assert.equal(GEM_LEVEL_DATA[gem.id].secondaryEffectId,gem.secondaryEffectId,
      gem.id+' secondary effect from PoB gem metadata');
  }
});

test('existing runtime IDs and PoB effect mappings remain present',()=>{
  assert.equal(Object.keys(GEM_LEVEL_LEGACY_EFFECTS).length,624);
  for(const [id,effectId] of Object.entries(GEM_LEVEL_LEGACY_EFFECTS)){
    assert.equal(GEM_LEVEL_DATA[id].effect,effectId,id+' existing project effect mapping');
  }
  assert.equal(GEM_LEVEL_DATA.fireball.effect,'Fireball');
  assert.equal(GEM_LEVEL_DATA['faster-casting'].effect,'SupportFasterCasting');
  assert.equal(GEM_LEVEL_DATA['pob-vaal-fireball'].secondaryEffectId,'Fireball');
});

test('level import hashes the exact read-only PoB source files',async(t)=>{
  if(sourceMissing){ t.skip('local PoB source snapshot not present'); return; }
  const files=['Gems.lua','Misc.lua',...skillFiles.map(file=>'Skills/'+file)];
  assert.equal(Object.keys(GEM_LEVEL_SOURCE_SHA256).length,files.length);
  for(const file of files){
    const key='PathOfBuilding-dev/src/Data/'+file;
    const digest=createHash('sha256').update(await sourceText(file)).digest('hex');
    assert.equal(GEM_LEVEL_SOURCE_SHA256[key],digest,key+' source SHA-256');
  }
});

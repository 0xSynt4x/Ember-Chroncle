// node tools/import-gem-levels.mjs [--check]
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readdir, readFile, writeFile} from 'node:fs/promises';
import {SKILLS, SUPPORTS} from '../src/skills/skill-data.mjs';
import {MINION_GEM_DATA} from '../src/data/minion-gem-data.mjs';
import {POB_ACTIVE_GEMS} from '../src/data/pob-active-gem-catalog.mjs';
import {POB_GEM_DEFINITIONS} from '../src/data/pob-gem-definitions.mjs';
import {POB_ACTIVE_ADAPTERS} from '../src/skills/pob-active-adapters.mjs';

const effects = {
  split:'SplitArrow', poison:'CausticArrow', tornado:'TornadoShot', 'ice-shot':'IceShot',
  cleave:'Cleave', double:'DoubleStrike', cyclone:'Cyclone', reave:'Reave', heavy:'HeavyStrike',
  viper:'ViperStrike', smite:'Smite', fireball:'Fireball', frost:'FreezingPulse', lightning:'Arc',
  summon:'SummonSkeletons', meteor:'Firestorm', divine:'DivineIre', void:'ScorchingRay', 'soul-drain':'Soulrend',
  guard:'SupportLifeGainOnHit', leech:'SupportDamageOnFullLife', haste:'SupportFasterAttacks',
  precision:'SupportIncreasedCriticalStrikes', 'crit-damage':'SupportIncreasedCriticalDamage',
  'faster-casting':'SupportFasterCasting', projectiles:'SupportFasterProjectiles', force:'SupportRuthless',
  'melee-physical':'SupportMeleePhysicalDamage', multistrike:'SupportMultistrike', fortify:'SupportFortify',
  'bleed-support':'SupportChanceToBleed', 'added-fire':'SupportAddedFireDamage', 'added-cold':'SupportAddedColdDamage',
  'added-lightning':'SupportAddedLightningDamage', 'phys-to-light':'SupportPhysicalToLightning',
  'cold-to-fire':'SupportColdToFire', brutality:'SupportBrutality', 'void-manip':'SupportVoidManipulation',
  'elemental-focus':'SupportElementalFocus', 'poison-support':'SupportChanceToPoison', 'added-chaos':'SupportAddedChaosDamage',
  'vile-toxins':'SupportVileToxins', combustion:'SupportCombustion', 'burning-damage':'SupportBurningDamage',
  hypothermia:'SupportHypothermia', 'deadly-ailments':'SupportDeadlyAilments', 'unbound-ailments':'SupportUnboundAilments',
  'swift-affliction':'SupportSwiftAffliction', 'more-duration':'SupportMoreDuration', 'less-duration':'SupportLessDuration',
  controlled:'SupportControlledDestruction', echo:'SupportSpellEcho', culling:'SupportCullingStrike',
  'mechanic-curse-frailty':'ElementalWeakness', 'mechanic-curse-chains':'TemporalChains',
  'mechanic-curse-abyss':'Despair', 'mechanic-rune-trap':'SupportTrap', 'mechanic-rune-mine':'SupportBlastchainMine',
  'minion-damage':'SupportMinionDamage', 'minion-life':'SupportMinionLife', 'minion-speed':'SupportMinionSpeed',
  'elemental-army':'SupportElementalArmy', 'summon-phantasm':'SupportSummonPhantasm',
  'divine-sentinel':'SupportDivineSentinel',
  'feeding-frenzy':'SupportFeedingFrenzy', predator:'SupportPredator', 'meat-shield':'SupportMeatShield',
  'infernal-legion':'SupportInfernalLegion', 'fresh-meat':'SupportFreshMeat',
  'flesh-offering':'FleshOffering', 'bone-offering':'BoneOffering', 'spirit-offering':'SpiritOffering',
  'dark-pact':'DarkPact', 'bodyswap-sacrifice':'BodyswapAltX',
};
const automaticMinionActions = new Set([
  'flesh-offering','bone-offering','spirit-offering','dark-pact','bodyswap-sacrifice',
]);
const nonDamageMinionActions = new Set(['flesh-offering','bone-offering','spirit-offering']);
const runtimeMinionId=gem=>gem.id==='summon-skeletons'?'summon':gem.id;
const minionGemById=new Map(MINION_GEM_DATA.map(gem=>[runtimeMinionId(gem),gem]));
const minionGemIds=new Set(minionGemById.keys());
for(const gem of MINION_GEM_DATA){
  const id=runtimeMinionId(gem);
  assert.ok(!Object.hasOwn(effects,id)||effects[id]===gem.grantedEffect,`Duplicate gem mapping for ${id}`);
  effects[id]=gem.grantedEffect;
}

const data = new URL('../PathOfBuilding-dev/src/Data/', import.meta.url);
const output = new URL('../src/data/gem-level-data.mjs', import.meta.url);
const skillFiles = (await readdir(new URL('Skills/', data))).filter(file => file.endsWith('.lua')).sort();
const paths = ['Gems.lua', 'Misc.lua', ...skillFiles.map(file => `Skills/${file}`)];
const sourceTexts = await Promise.all(paths.map(path => readFile(new URL(path, data), 'utf8')));
const sourceHashes = Object.fromEntries(paths.map((path, index) => [
  `PathOfBuilding-dev/src/Data/${path}`, createHash('sha256').update(sourceTexts[index]).digest('hex'),
]));
const [gems, misc, ...sources] = sourceTexts.map(text => text.replaceAll('\r\n', '\n'));
const allyDamage = misc.match(/data\.monsterAllyDamageTable = \{ ([^}]+)\}/)[1].split(',').filter(v => v.trim()).map(Number);
const monsterDamage = misc.match(/data\.monsterDamageTable = \{ ([^}]+)\}/)[1].split(',').filter(v => v.trim()).map(Number);
const allyLife = misc.match(/data\.monsterAllyLifeTable = \{ ([^}]+)\}/)[1].split(',').filter(v => v.trim()).map(Number);
const monsterLife = misc.match(/data\.monsterLifeTable = \{ ([^}]+)\}/)[1].split(',').filter(v => v.trim()).map(Number);
const monsterLife2 = misc.match(/data\.monsterLifeTable2 = \{ ([^}]+)\}/)[1].split(',').filter(v => v.trim()).map(Number);
const monsterLife3 = misc.match(/data\.monsterLifeTable3 = \{ ([^}]+)\}/)[1].split(',').filter(v => v.trim()).map(Number);
const base = Number(misc.match(/\["SkillDamageBaseEffectiveness"\] = ([\d.]+)/)[1]);
const increment = Number(misc.match(/\["SkillDamageIncrementalEffectiveness"\] = ([\d.]+)/)[1]);
const definitionsByMetadataId = new Map();
const definitionsByEffectId = new Map();
for (const match of gems.matchAll(/^\t\[("[^\n]+")\] = \{\n([\s\S]*?)\n\t\},/gm)) {
  const metadataId=JSON.parse(match[1]);
  const body=match[2];
  const effect = body.match(/\bgrantedEffectId = "(\w+)"/)?.[1];
  if (!effect) continue;
  const rawTags = body.match(/\btags = \{([^}]+)/)?.[1] || '';
  const attributes = Object.fromEntries(['Str','Dex','Int'].map(key => {
    const value = Number(body.match(new RegExp('\\breq' + key + ' = (\\d+)'))?.[1]);
    assert.ok(Number.isFinite(value), 'Missing req' + key + ' for ' + effect);
    return [key.toLowerCase(), value];
  }));
  const naturalMaxLevel = Number(body.match(/\bnaturalMaxLevel = (\d+)/)?.[1]);
  assert.ok(Number.isInteger(naturalMaxLevel), 'Missing naturalMaxLevel for ' + metadataId);
  const definition={metadataId,effectId:effect,tags:[...rawTags.matchAll(/(\w+) = true/g)].map(m => m[1]),
    attributes,naturalMaxLevel,
    name:JSON.parse(body.match(/\bname = ("(?:\\.|[^"\\])*")/)[1]),
    secondaryEffectId:body.match(/\bsecondaryGrantedEffectId = "(\w+)"/)?.[1],
    vaalGem:/\bvaalGem = true/.test(body)};
  assert.ok(!definitionsByMetadataId.has(metadataId), 'Duplicate PoB metadata id '+metadataId);
  definitionsByMetadataId.set(metadataId,definition);
  const effectDefinitions=definitionsByEffectId.get(effect)||[];
  effectDefinitions.push(definition);
  definitionsByEffectId.set(effect,effectDefinitions);
}
const skills = new Map();
for (const [index, source] of sources.entries()) {
  for (const block of source.matchAll(/^skills\["(\w+)"\] = \{\n([\s\S]*?)\n\}/gm)) {
    // Unrelated actor tables can reuse effect names. Gem effects are checked below.
    const previous = skills.get(block[1]);
    if (POB_GEM_DEFINITIONS.some(gem => gem.effectId === block[1])) {
      assert.ok(!previous, 'Duplicate gem effect source ' + block[1]);
    }
    skills.set(block[1], {block:block[2], source:paths[index + 2]});
  }
}

assert.equal(POB_GEM_DEFINITIONS.length, 822, 'PoB gem definition coverage changed');
assert.equal(new Set(POB_GEM_DEFINITIONS.map(gem => gem.id)).size, POB_GEM_DEFINITIONS.length, 'Duplicate PoB gem project id');
assert.equal(new Set(POB_GEM_DEFINITIONS.map(gem => gem.metadataId)).size, POB_GEM_DEFINITIONS.length, 'Duplicate PoB gem metadata id');
assert.equal(new Set(POB_GEM_DEFINITIONS.map(gem => gem.effectId)).size, POB_GEM_DEFINITIONS.length, 'Duplicate PoB gem effect id');
const definitionById = new Map(POB_GEM_DEFINITIONS.map(gem => [gem.id, gem]));
const definitionByEffect = new Map(POB_GEM_DEFINITIONS.map(gem => [gem.effectId, gem]));
const legacyProjectIds=new Set([
  ...SKILLS.map(gem=>gem.id),
  ...MINION_GEM_DATA.map(runtimeMinionId),
  ...SUPPORTS.filter(gem=>effects[gem.id]&&(gem.mechanic||gem.id!=='insight')).map(gem=>gem.id),
  ...POB_ACTIVE_GEMS.map(gem=>gem.id),
]);
const legacyEffectMap=Object.fromEntries([...legacyProjectIds].map(id=>
  [id,effects[id]??definitionById.get(id)?.effectId]));
assert.equal(legacyProjectIds.size,624,'Existing project level ID coverage changed');
assert.ok(Object.values(legacyEffectMap).every(effect=>typeof effect==='string'),'Missing existing PoB runtime effect mapping');
for (const gem of POB_ACTIVE_GEMS) {
  const definition = definitionById.get(gem.id);
  assert.ok(definition, 'Active catalogue gem missing from the 822 definitions: ' + gem.id);
  assert.equal(definition.metadataId, gem.metadataId, 'Metadata identity mismatch for ' + gem.id);
  assert.equal(definition.effectId, gem.effectId, 'Effect identity mismatch for ' + gem.id);
  assert.deepEqual(definition.roles, gem.roles, 'Gem roles mismatch for ' + gem.id);
  assert.equal(definitionsByMetadataId.get(gem.metadataId).secondaryEffectId, gem.secondaryEffectId,
    'Secondary granted effect mismatch for ' + gem.id);
}

const columns = {
  projectiles:[1], multistrike:[0,1], 'unbound-ailments':[1,0], 'vile-toxins':[0,1], 'less-duration':[0,1],
  'minion-speed':[0,1,2], 'elemental-army':[0,1,2], 'summon-phantasm':[0,1,2,3],
  'divine-sentinel':[0],
  'feeding-frenzy':[0,1], predator:[0,1], 'meat-shield':[0,1,2], 'infernal-legion':[0,1], 'fresh-meat':[0,1],
};
const supportFlags = {
  'summon-phantasm':['skill_can_own_support_ghosts'],
  'feeding-frenzy':['minion_larger_aggro_radius'],
  predator:['support_minion_use_focussed_target'],
  'meat-shield':['minions_are_defensive'],
};
const mechanicStats = {
  ElementalWeakness:['base_resist_all_elements_%'], TemporalChains:['temporal_chains_action_speed_+%_final'],
  Despair:['base_chaos_damage_resistance_%'], SupportTrap:['support_trap_damage_+%_final','trap_throwing_speed_+%'],
  SupportBlastchainMine:['support_gem_mine_damage_+%_final'],
};
const flatDamage = new Set(['added-cold','added-lightning','added-chaos','poison-support']);
const mainSkills = new Set([...SKILLS.map(skill => skill.id),...MINION_GEM_DATA.map(runtimeMinionId)]);
const catalogById = new Map(POB_ACTIVE_GEMS.map(gem => [gem.id, gem]));
assert.equal(catalogById.size, POB_ACTIVE_GEMS.length, 'Duplicate POB_ACTIVE_GEMS id');
assert.equal(new Set(POB_ACTIVE_GEMS.map(gem => gem.metadataId)).size, POB_ACTIVE_GEMS.length, 'Duplicate POB_ACTIVE_GEMS metadataId');
for(const gem of POB_ACTIVE_GEMS){
  const definition=definitionsByMetadataId.get(gem.metadataId);
  assert.ok(definition, 'Missing PoB gem metadata '+gem.id+' ('+gem.metadataId+')');
  assert.equal(definition.effectId,gem.effectId,'PoB identity pair mismatch for '+gem.id);
}
assert.equal(POB_ACTIVE_GEMS.length, 578, 'PoB active gem catalogue size changed from the audited 3.29 baseline');
const expectedCategoryCounts = {active:516, persistent:43, 'support-hybrid':19};
const actualCategoryCounts = Object.fromEntries(Object.keys(expectedCategoryCounts).map(category => [category, POB_ACTIVE_GEMS.filter(gem => gem.category === category).length]));
assert.deepEqual(actualCategoryCounts, expectedCategoryCounts, 'PoB active gem category coverage changed from the audited 3.29 baseline');
const directHitAdapterIds=new Set(Object.keys(POB_ACTIVE_ADAPTERS));
for(const id of directHitAdapterIds)assert.ok(catalogById.has(id),'Missing PoB direct-hit adapter catalog id '+id);
const automationEffects = new Set(['Automation', 'Spellslinger', 'Autoexertion']);
function compile(id, effect, secondary = false) {
  const catalogGem = catalogById.get(id);
  const sourceGem = definitionById.get(id) ?? definitionByEffect.get(effect);
  const definition = sourceGem
    ? definitionsByMetadataId.get(sourceGem.metadataId)
    : catalogGem ? definitionsByMetadataId.get(catalogGem.metadataId) : null;
  assert.ok(definition, 'Missing PoB gem definition for '+id+' / '+effect);
  assert.equal(secondary ? definition.secondaryEffectId : definition.effectId, effect,
    'PoB effect mismatch for '+id+' / '+definition.metadataId);
  const tags = definition.tags;
  const minionGem=minionGemById.get(id);
  const {block, source} = skills.get(effect) ?? {};
  assert.ok(block && tags.length, `Missing PoB skill or tags for ${effect}`);
  const skillStats=[...block.match(/^\tstats = \{([\s\S]*?)\n\t\},/m)?.[1]?.matchAll(/"([^"]+)"/g)??[]].map(match=>match[1]);
  const parsedRows = [...block.matchAll(/^\t\t\[(\d+)\] = \{ (.*?)levelRequirement = (\d+),([^\n]*)/gm)].map((match, index) => {
    assert.equal(+match[1], index + 1, `Non-contiguous level for ${effect}`);
    const values = match[2].split(', ').filter(value => value && !value.includes('=')).map(Number);
    const multiplier = Number(match[2].match(/baseMultiplier = ([\d.]+)/)?.[1] ?? 1);
    const fields = match[2] + match[4];
    const costMatch = fields.match(/\bcost = \{([^}]*)\}/);
    const cost = costMatch?.[1] ?? '';
    // CalcOffence starts each resource at zero. An absent manaMultiplier adds
    // no SupportManaMultiplier MORE modifier in CalcActiveSkill.
    const manaCost = Number(cost.match(/\bMana = ([\d.]+)/)?.[1] ?? 0);
    const manaMultiplier = Number(fields.match(/\bmanaMultiplier = ([+-]?[\d.]+)/)?.[1] ?? 0);
    // CalcOffence.lua uses the level's damageEffectiveness, then the skill's
    // damageEffectiveness modifier, then one. These selected main effects
    // have no skill-data override. baseEffectiveness is the separate native
    // damage interpolation factor used by CalcTools.lua.
    const addedDamageEffectiveness = Number(fields.match(/\bdamageEffectiveness = ([\d.]+)/)?.[1] ?? 1);
    const sourceCosts=Object.fromEntries([...cost.matchAll(/([A-Za-z]+) = ([+-]?[\d.]+)/g)].map(([,name,value])=>[name,Number(value)]));
    const manaReservationPercent=Number(fields.match(/\bmanaReservationPercent = ([+-]?[\d.]+)/)?.[1]??0);
    const lifeReservationPercent=Number(fields.match(/\blifeReservationPercent = ([+-]?[\d.]+)/)?.[1]??0);
    const manaReservationFlat=Number(fields.match(/\bmanaReservationFlat = ([+-]?[\d.]+)/)?.[1]??0);
    const lifeReservationFlat=Number(fields.match(/\blifeReservationFlat = ([+-]?[\d.]+)/)?.[1]??0);
    const cooldown=Number(fields.match(/\bcooldown = ([+-]?[\d.]+)/)?.[1]??0);
    const duration=Number(fields.match(/\bduration = ([+-]?[\d.]+)/)?.[1]??0);
    const sourceTiming=Object.fromEntries(['castTime','attackTime','baseAttackTime','attackSpeed','attackSpeedMultiplier','cooldown','duration'].flatMap(key=>{
      const value=fields.match(new RegExp('\\b'+key+' = ([+-]?[\\d.]+)'))?.[1];
      return value===undefined?[]:[[key,Number(value)]];
    }));
    const interpolation=fields.match(/\bstatInterpolation = \{([^}]*)\}/)?.[1]??'';
    const scalarFields=fields.replace(/\bcost = \{[^}]*\}/,'').replace(/\bstatInterpolation = \{[^}]*\}/,'');
    const sourceFields=Object.fromEntries([...scalarFields.matchAll(/\b([A-Za-z_]\w*) = ([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/g)]
      .map(([,key,value])=>[key,Number(value)]));
    sourceFields.levelRequirement=+match[3];
    if(costMatch)sourceFields.cost=Object.fromEntries([...cost.matchAll(/([A-Za-z_]\w*) = ([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/g)]
      .map(([,name,value])=>[name,Number(value)]));
    const statInterpolation=[...interpolation.matchAll(/[+-]?(?:\d+\.?\d*|\.\d+)/g)].map(value=>Number(value[0]));
    if(/\bstatInterpolation = \{/.test(fields))sourceFields.statInterpolation=statInterpolation;
    assert.ok(Number.isFinite(manaCost) && manaCost >= 0, `Invalid mana cost for ${effect}`);
    assert.ok(Number.isFinite(manaMultiplier) && manaMultiplier >= -100, `Invalid mana multiplier for ${effect}`);
    assert.ok(Number.isFinite(addedDamageEffectiveness) && addedDamageEffectiveness >= 0, `Invalid added damage effectiveness for ${effect}`);
    return {level:+match[1],values,multiplier,requirement:+match[3],manaCost,manaMultiplier,addedDamageEffectiveness,sourceCosts,sourceFields,sourceFieldPresence:{cost:!!costMatch},manaReservationPercent,lifeReservationPercent,manaReservationFlat,lifeReservationFlat,cooldown,duration,sourceTiming,soulPreventionDuration:Number(fields.match(/\bsoulPreventionDuration = ([+-]?[\d.]+)/)?.[1]??0),vaalStoredUses:Number(fields.match(/\bvaalStoredUses = ([+-]?[\d.]+)/)?.[1]??0),statValues:Object.fromEntries(skillStats.slice(0,values.length).map((stat,index)=>[stat,values[index]])),statInterpolation};
  });
  const rows=parsedRows;
  if(minionGem){
    assert.deepEqual(rows.map(({values,requirement,sourceCosts,manaReservationPercent,lifeReservationPercent})=>
      ({values,requirement,sourceCosts,manaReservationPercent,lifeReservationPercent})),
    minionGem.pob.levelRows.map(row=>({
      values:row.values,requirement:row.levelRequirement,sourceCosts:row.cost,
      manaReservationPercent:row.manaReservationPercent??0,lifeReservationPercent:row.lifeReservationPercent??0,
    })),
    'Regenerate minion-gem-data.mjs from PoB before importing '+effect);
  }
  assert.ok(rows.length >= definition.naturalMaxLevel, `Missing level rows for ${effect}`);
  const support = /\bsupport = true/.test(block);
  const damageBase = Number(block.match(/\bbaseEffectiveness = ([\d.]+)/)?.[1]);
  const growth = Number(block.match(/\bincrementalEffectiveness = ([\d.]+)/)?.[1]);
  const sourceTable = name => {
    const body = block.match(new RegExp('\\b' + name + ' = \\{([\\s\\S]*?)\\n\\t\\},'))?.[1];
    if (body === undefined) return undefined;
    const entries = [...body.matchAll(/\{\s*"([^"]+)"\s*,\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*\}/g)]
      .map(([,key,value])=>[key,Number(value)]);
    assert.equal(entries.length,[...body.matchAll(/\{\s*"/g)].length,'Unparsed ' + name + ' entry for ' + effect);
    assert.equal(new Set(entries.map(([key])=>key)).size,entries.length,'Duplicate ' + name + ' entry for ' + effect);
    return Object.fromEntries(entries);
  };
  const qualityStats=sourceTable('qualityStats');
  const constantStats=sourceTable('constantStats');
  const sourceSkillTypes=[...(block.match(/\bskillTypes = \{([\s\S]*?)\}/)?.[1]??'').matchAll(/SkillType\.(\w+)\] = true/g)].map(match=>match[1]);
  const sourceBaseFlags=[...(block.match(/\bbaseFlags = \{([\s\S]*?)\}/)?.[1]??'').matchAll(/(\w+)\s*=\s*true/g)].map(match=>match[1]);
  const sourceSkillDefinition={source,skillTypes:sourceSkillTypes,stats:skillStats,baseFlags:sourceBaseFlags,support};
  const minionSkillTypes=block.match(/\bminionSkillTypes = \{([^}]*)\}/)?.[1];
  if(minionSkillTypes!==undefined){
    sourceSkillDefinition.minionSkillTypes=[...minionSkillTypes.matchAll(/SkillType\.(\w+)\] = true/g)].map(match=>match[1]);
  }
  for(const key of ['cannotBeSupported','ignoreMinionTypes','unsupported']){
    if(new RegExp('^\t'+key+' = true,','m').test(block))sourceSkillDefinition[key]=true;
  }
  const definitionLevelSupportStatus={};
  if(support){
    for(const key of ['requireSkillTypes','excludeSkillTypes','addSkillTypes']){
      const field=block.match(new RegExp('\\b'+key+'\\s*=\\s*\\{([\\s\\S]*?)\\}'));
      if(!field){
        definitionLevelSupportStatus[key]={
          status:'sourceMissing',reason:'PoB marks this gem as a support but omits the ' + key + ' source field.',
        };
        continue;
      }
      sourceSkillDefinition[key]=[...field[1].matchAll(/SkillType\.(\w+)/g)].map(match=>match[1]);
      definitionLevelSupportStatus[key]={status:'present'};
    }
  }
  for(const [key,value] of [['qualityStats',qualityStats],['constantStats',constantStats]]){
    sourceSkillDefinition[key]=value===undefined
      ? {status:'sourceMissing',reason:'The PoB skill definition does not contain a ' + key + ' table.'}
      : {status:'present',value};
  }
  for(const key of ['baseEffectiveness','incrementalEffectiveness']){
    const raw=block.match(new RegExp('\\b'+key+' = ([+-]?[\\d.]+)'))?.[1];
    sourceSkillDefinition[key]=raw===undefined
      ? {status:'sourceMissing',reason:'The PoB skill definition does not contain ' + key + '.'}
      : {status:'present',value:Number(raw)};
  }
  const timingKeys=['castTime','attackTime','baseAttackTime','attackSpeed','attackSpeedMultiplier','cooldown','duration'];
  const firstLevelIndex=block.search(/^\t\t\[\d+\] = \{/m);
  const timingHeader=firstLevelIndex<0?block:block.slice(0,firstLevelIndex);
  const topLevelTiming=Object.fromEntries(timingKeys.flatMap(key=>{
    const value=timingHeader.match(new RegExp('\\b'+key+' = ([+-]?[\\d.]+)'))?.[1];
    return value===undefined?[]:[[key,Number(value)]];
  }));
  const timingByLevel=rows.map(row=>row.sourceTiming);
  sourceSkillDefinition.timing={topLevel:topLevelTiming,byLevel:timingByLevel};
  const levelFieldKeys=['cost','manaMultiplier','manaReservationPercent','lifeReservationPercent','manaReservationFlat','lifeReservationFlat','reservationPercent','cooldown','duration','soulPreventionDuration','vaalStoredUses','storedUses','attackSpeedMultiplier','castSpeed','baseMultiplier','damageEffectiveness','critChance','critMultiplier','cooldownRecovery','statInterpolation'];
  const sourceFieldStatus=Object.fromEntries(levelFieldKeys.map(key=>{
    const presentLevels=rows.filter(row=>row.sourceFieldPresence[key]??Object.hasOwn(row.sourceFields,key)).map(row=>row.level);
    const missingLevels=rows.filter(row=>!(row.sourceFieldPresence[key]??Object.hasOwn(row.sourceFields,key))).map(row=>row.level);
    if(missingLevels.length===0)return [key,{status:'present'}];
    const topLevelPresent=new RegExp('\\b'+key+'\\s*=').test(timingHeader);
    if(presentLevels.length===0&&topLevelPresent)return [key,{
      status:'notApplicable',reason:'PoB stores this value at skill-definition level and supplies no per-level override.',
    }];
    return [key,{
      status:'sourceMissing',missingLevels,
      reason:'The listed PoB level rows omit this optional source field. No numeric value is inferred.',
    }];
  }));
  const resourceNames=new Set(['Mana','Life','ES','Rage','Soul']);
  for(const row of rows)for(const name of Object.keys(row.sourceCosts))resourceNames.add(name);
  sourceFieldStatus.costResources=Object.fromEntries([...resourceNames].sort().map(resource=>{
    const presentRows=rows.filter(row=>Object.hasOwn(row.sourceCosts,resource));
    const notApplicableLevels=rows.filter(row=>row.sourceFieldPresence.cost
      &&!Object.hasOwn(row.sourceCosts,resource)).map(row=>row.level);
    const sourceMissingLevels=rows.filter(row=>!row.sourceFieldPresence.cost).map(row=>row.level);
    const status=presentRows.length===rows.length?'present'
      :presentRows.length?'mixed'
        :sourceMissingLevels.length?'sourceMissing':'notApplicable';
    return [resource,{
      status,
      presentLevels:presentRows.map(row=>row.level),
      notApplicableLevels,
      sourceMissingLevels,
      valuesByLevel:Object.fromEntries(presentRows.map(row=>[row.level,row.sourceCosts[resource]])),
      ...(notApplicableLevels.length?{notApplicableReason:'The PoB cost table for this level does not list this resource.'}:{}),
      ...(sourceMissingLevels.length?{sourceMissingReason:'The PoB level row contains no cost table, so this resource cost is unspecified.'}:{}),
    }];
  }));
  Object.assign(sourceFieldStatus,definitionLevelSupportStatus);
  for(const key of timingKeys){
    const topLevelPresent=Object.hasOwn(topLevelTiming,key);
    const levelPresent=rows.some(row=>Object.hasOwn(row.sourceTiming,key));
    sourceFieldStatus['timing.'+key]=topLevelPresent||levelPresent
      ? {status:'present',location:topLevelPresent&&levelPresent?'skill-definition-and-levels':topLevelPresent?'skill-definition':'level-rows'}
      : {status:'sourceMissing',reason:'No PoB skill-definition or level-row value is present for this timing field.'};
  }
  const sourceLevelRows=rows.map(row=>({
    level:row.level,levelRequirement:row.requirement,values:row.values,statValues:row.statValues,
    ...(Object.hasOwn(row.sourceFields,'statInterpolation')?{statInterpolation:row.sourceFields.statInterpolation}:{}),
    sourceFields:Object.fromEntries(Object.entries(row.sourceFields).filter(([key])=>key!=='statInterpolation')),
  }));
  if (secondary) {
    assert.ok(support && /isTrigger = true/.test(block),
      'Expected a trigger support for ' + effect);
    for (const key of ['requireSkillTypes', 'excludeSkillTypes', 'addSkillTypes']) {
      assert.ok(Array.isArray(sourceSkillDefinition[key]), 'Missing ' + key + ' for ' + effect);
    }
    return {effect, source, sourceSkillDefinition, sourceLevelRows, sourceFieldStatus,
      requireSkillTypes: sourceSkillDefinition.requireSkillTypes, excludeSkillTypes: sourceSkillDefinition.excludeSkillTypes,
      addSkillTypes: sourceSkillDefinition.addSkillTypes, isTrigger: true,
      supportGemsOnly: /supportGemsOnly = true/.test(block)};
  }
  const isLegacyProjectId=legacyProjectIds.has(id);
  const attributeRequirements=rows.map(({requirement})=>{
      const multiplier = value => {
        if (!value) return 0;
        const scale = support ? .5 : .7;
        const req = Math.round((20 + (requirement - 3) * 3) * (value / 100) ** .9 * scale);
        return req < 14 ? 0 : req;
      };
      return {
        strength:multiplier(definition.attributes.str),
        dexterity:multiplier(definition.attributes.dex),
        intelligence:multiplier(definition.attributes.int),
      };
  });
  const sourceGemRecord={
    id:sourceGem.id,metadataId:sourceGem.metadataId,effectId:sourceGem.effectId,name:sourceGem.name,
    tags:sourceGem.tags,roles:sourceGem.roles,variantTypes:sourceGem.variantTypes,
    phaseStatus:sourceGem.phaseStatus,phaseReason:sourceGem.phaseReason,
    definitionCategory:sourceGem.definitionCategory,attributeColors:sourceGem.attributeColors,
    attributeColorSourceStatus:sourceGem.attributeColorSourceStatus,
    requirements:definition.attributes,naturalMaxLevel:definition.naturalMaxLevel,
    ...(definition.secondaryEffectId?{secondaryEffectId:definition.secondaryEffectId}:{}),
  };
  const result={
    effect,source,tags,cap:rows.length,naturalMaxLevel:definition.naturalMaxLevel,
    sourceGem:sourceGemRecord,sourceSkillDefinition,sourceFieldStatus,sourceLevelRows,
    sourceRequirements:definition.attributes,
    requirements:rows.map(row=>row.requirement),
    skillTypes:catalogGem?.skillTypes?.length?catalogGem.skillTypes:sourceSkillTypes,
    ...(support?Object.fromEntries(['requireSkillTypes','excludeSkillTypes','addSkillTypes'].flatMap(key=>
      Array.isArray(sourceSkillDefinition[key])?[[key,sourceSkillDefinition[key]]]:[])):{}),
    ...(definition.secondaryEffectId?{secondaryEffectId:definition.secondaryEffectId}:{}),
    ...(automationEffects.has(effect) ? {secondarySupport: compile(id, definition.secondaryEffectId, true)} : {}),
    ...(definition.vaalGem?{vaalGem:true}:{}),
    ...(isLegacyProjectId?{
      manaCosts:rows.map(row=>row.manaCost),
      manaMultipliers:rows.map(row=>row.manaMultiplier),
      attributeRequirements,
    }:{}),
  };
  if (definition.naturalMaxLevel !== 20) result.naturalMaxLevel=definition.naturalMaxLevel;
  if(!result.skillTypes?.length)result.skillTypes=sourceSkillTypes;
  if(Object.keys(topLevelTiming).length||timingByLevel.some(value=>Object.keys(value).length))result.timing={
    units:{castTime:'seconds',attackTime:'seconds',baseAttackTime:'seconds',cooldown:'seconds',duration:'seconds',attackSpeedMultiplier:'percent',attackSpeed:'PoB-native'},
    variesByLevel:Object.fromEntries(timingKeys.map(key=>[key,timingByLevel.some(value=>Object.hasOwn(value,key))])),
    topLevel:topLevelTiming,byLevel:timingByLevel,
  };
  const noDamage = skillStats.includes('base_deal_no_damage');
  const damageCapable = !noDamage && (sourceSkillTypes.includes('Damage') || sourceSkillTypes.includes('Attack') || tags.includes('attack'));
  const dotStats=skillStats.filter(stat=>/(damage_over_time|damage_to_deal_per_minute|burning_ground)/i.test(stat) && rows.some(row=>Object.hasOwn(row.statValues,stat)));
  if (isLegacyProjectId&&directHitAdapterIds.has(id)) {
    const minimumStat = skillStats.find(stat => /^(?:spell|attack)_minimum_base_.*_damage$/.test(stat));
    const maximumStat = skillStats.find(stat => /^(?:spell|attack)_maximum_base_.*_damage$/.test(stat));
    assert.ok(minimumStat && maximumStat, `Missing PoB hit damage endpoints for ${effect}`);
    assert.ok(Number.isFinite(damageBase) && damageBase > 0 && Number.isFinite(growth) && growth >= 0, `Missing PoB native damage scaling for ${effect}`);
    result.effectiveness = damageBase;
    result.increment = growth;
    result.min = rows.map(row => row.statValues[minimumStat]);
    result.max = rows.map(row => row.statValues[maximumStat]);
    if (dotStats.length) result.dot = rows.map(row => row.statValues[dotStats[0]]);
  }
  if(dotStats.length)result.damageOverTimeStats=Object.fromEntries(dotStats.map(stat=>[stat,rows.map(row=>row.statValues[stat])]));
  result.levelRows=rows.map((row,index)=>({
    level:row.level, levelRequirement:row.requirement, attributes:attributeRequirements[index],
    values:row.values, statValues:row.statValues, statInterpolation:row.statInterpolation,
    cost:row.sourceCosts, manaCost:row.manaCost, manaMultiplier:row.manaMultiplier,
    manaReservationPercent:row.manaReservationPercent, lifeReservationPercent:row.lifeReservationPercent,
    ...(row.manaReservationFlat ? {manaReservationFlat:row.manaReservationFlat} : {}),
    ...(row.lifeReservationFlat ? {lifeReservationFlat:row.lifeReservationFlat} : {}),
    cooldown:row.cooldown, duration:row.duration,
    ...(Object.keys(row.sourceTiming??{}).length ? {sourceTiming:row.sourceTiming} : {}),
    ...(row.soulPreventionDuration ? {soulPreventionDuration:row.soulPreventionDuration} : {}),
    ...(row.vaalStoredUses != null ? {vaalStoredUses:row.vaalStoredUses} : {}),
  }));
  if(isLegacyProjectId){
    result.manaReservationPercents=rows.map(row=>row.manaReservationPercent);
    result.lifeReservationPercents=rows.map(row=>row.lifeReservationPercent);
    result.manaReservationFlats=rows.map(row=>row.manaReservationFlat||0);
    result.lifeReservationFlats=rows.map(row=>row.lifeReservationFlat||0);
    result.cooldowns=rows.map(row=>row.cooldown);
    result.durations=rows.map(row=>row.duration);
  }
  if(definition.naturalMaxLevel !== 20)result.naturalMaxLevel=definition.naturalMaxLevel;
  if(isLegacyProjectId&&id==='divine-sentinel'){
    const auraStats=[
      ['physical-as-fire','PhysicalDamageGainAsFire','physicalDamageGainAsFire',.01],
      ['physical-as-lightning','PhysicalDamageGainAsLightning','physicalDamageGainAsLightning',.01],
      ['life-regen','LifeRegenPercent','lifeRegenerationPct',1],
      ['mana-regen','ManaRegen','manaRegenerationPct',1],
      ['chaos-resistance','ChaosResist','chaosResistance',1],
      ['reduced-curse-effect','CurseEffectOnSelf','curseEffectIncPct',1],
    ];
    result.divineSentinelAuras=auraStats.map(([id,stat,key,scale])=>{
      const value=Number(block.match(new RegExp('mod\\("'+stat+'", "(?:BASE|INC)", ([+-]?[\\d.]+)'))?.[1]);
      assert.ok(Number.isFinite(value), 'Missing '+stat+' aura value for '+effect);
      return {id,[key]:value*scale};
    });
  }
  if(minionGem){
    assert.equal(minionGem.grantedEffect,effect,`PoB actor data source mismatch for ${id}`);
    result.minionGemId=minionGem.id;
    result.minionSource='minion-gem-data';
  }
  const sourceTables = isLegacyProjectId || support
    ? ['qualityStats','constantStats']
    : [];
  for (const table of sourceTables) {
    const body = block.match(new RegExp('\\b' + table + ' = \\{([\\s\\S]*?)\\n\\t\\},'))?.[1];
    if (!body) continue;
    const entries = [...body.matchAll(/\{\s*"([^"]+)",\s*([+-]?[\d.]+)\s*\}/g)]
      .map(([,name,value]) => [name,Number(value)]);
    assert.ok(entries.length, `Missing ${table} data for ${effect}`);
    assert.equal(new Set(entries.map(([name]) => name)).size, entries.length, `Duplicate ${table} stat for ${effect}`);
    result[table] = Object.fromEntries(entries);
  }
  if (isLegacyProjectId&&minionGem) {
    const actorLevelStat=skillStats.find(stat=>stat==='base_display_minion_actor_level'||stat==='raised_spectre_level');
    const actorLevels=rows.map(row=>Number.isFinite(row.statValues[actorLevelStat])?row.statValues[actorLevelStat]:row.requirement);
    const countStats=skillStats.filter(stat=>/number_of_.*_to_summon/.test(stat));
    const limitStats=[...new Set([
      ...skillStats.filter(stat=>/^base_number_of_.*_allowed$/.test(stat)),
      ...Object.keys(result.constantStats||{}).filter(stat=>/^base_number_of_.*_allowed$/.test(stat)),
    ])];
    const durationStats=['base_secondary_skill_effect_duration','base_skill_effect_duration','spectres_have_base_duration_ms'];
    const durationStat=durationStats.find(stat=>Number.isFinite(result.constantStats?.[stat]));
    const modifierStats=skillStats.filter(stat=>/minion.*(?:life|damage|attack_speed|cast_speed)/.test(stat));
    const actorStatModifiers=Object.fromEntries(modifierStats.filter(stat=>skillStats.includes(stat)).map(stat=>[stat,rows.map(row=>row.statValues[stat])]));
    const actorProfiles={};
    for(const [actorId,actor] of Object.entries(minionGem.pob.actors||{})){
      const lifeTable=actor.hostile?monsterLife:actor.lifeScaling==='AltLife1'?monsterLife2:actor.lifeScaling==='AltLife2'?monsterLife3:actor.life?allyLife:monsterLife;
      const damageTable=actor.hostile?monsterDamage:allyDamage;
      actorProfiles[actorId]={
        actor,
        actorLevel:actorLevels,
        lifeByLevel:actor.life==null?[]:actorLevels.map(level=>lifeTable[Math.max(0,Math.min(lifeTable.length-1,Math.trunc(level)-1))]*actor.life),
        damageByLevel:actor.damage==null?[]:actorLevels.map(level=>{
          const baseDamage=damageTable[Math.max(0,Math.min(damageTable.length-1,Math.trunc(level)-1))]*actor.damage;
          if(actor.baseDamageIgnoresAttackSpeed)return baseDamage;
          return Number.isFinite(actor.attackTime)?baseDamage*actor.attackTime:null;
        }),
        damageSpread:actor.damageSpread??null,
        damageFixup:actor.damageFixup??null,
      };
    }
    result.actorLevelStat=actorLevelStat??'levelRequirement';
    result.actorLevels=actorLevels;
    result.actorCountStats=countStats;
    result.actorLimitStats=limitStats;
    result.actorCounts=Object.fromEntries(countStats.map(stat=>[stat,rows.map(row=>row.statValues[stat])]));
    result.actorLimits=Object.fromEntries(limitStats.map(stat=>[stat,rows.map(row=>row.statValues[stat]??result.constantStats?.[stat]??null)]));
    result.actorStatModifiers=actorStatModifiers;
    result.actorProfiles=actorProfiles;
    result.durationStat=durationStat??null;
    result.durationSeconds=durationStat?result.constantStats[durationStat]/1000:null;
    result.levels=rows.map((row,index)=>({
      level:index+1,levelRequirement:row.requirement,attributes:result.attributeRequirements[index],
      values:row.values,statValues:row.statValues,statInterpolation:row.statInterpolation,
      manaCost:row.manaCost,manaMultiplier:row.manaMultiplier,cost:row.sourceCosts,
      manaReservationPercent:row.manaReservationPercent,lifeReservationPercent:row.lifeReservationPercent,
      cooldown:row.cooldown,duration:row.duration,
      soulPreventionDuration:row.soulPreventionDuration,vaalStoredUses:row.vaalStoredUses,
      count:Object.fromEntries(countStats.map(stat=>[stat,row.statValues[stat]])),
      limit:Object.fromEntries(limitStats.map(stat=>[stat,row.statValues[stat]??result.constantStats?.[stat]??null])),
      actorLevel:actorLevels[index],
    }));
    result.manaReservationPercents=rows.map(row=>row.manaReservationPercent);
    result.lifeReservationPercents=rows.map(row=>row.lifeReservationPercent);
    result.cooldowns=rows.map(row=>row.cooldown);
    result.skillDamage={
      baseEffectiveness:Number.isFinite(damageBase)?damageBase:null,
      incrementalEffectiveness:Number.isFinite(growth)?growth:null,
      levelDamageEffectiveness:rows.map(row=>row.addedDamageEffectiveness),
    };
  }
  if (isLegacyProjectId&&supportFlags[id]) {
    for (const stat of supportFlags[id]) assert.ok(block.includes(`"${stat}"`), `Missing ${stat} flag for ${effect}`);
    result.constantFlags = supportFlags[id];
  }
  if (isLegacyProjectId&&(mainSkills.has(id)||directHitAdapterIds.has(id))) {
    const skillOverrides = block.split('\n').filter(line => line.includes('damageEffectiveness') && !/^\s*\[\d+\] = \{/.test(line));
    assert.deepEqual(skillOverrides, [], 'Unmapped skill damage effectiveness override for ' + effect);
    assert.ok(!/\bskill\("damageEffectiveness"/.test(block), `Unmapped skill damage effectiveness override for ${effect}`);
    result.addedDamageEffectiveness = rows.map(row => row.addedDamageEffectiveness);
  }
  if (isLegacyProjectId&&automaticMinionActions.has(id)) {
    const sourceSkillTypes=[...block.match(/\bskillTypes = \{([^}]*)\}/)?.[1]?.matchAll(/SkillType\.(\w+)\] = true/g)??[]].map(match=>match[1]);
    const castTime=Number(block.match(/\bcastTime = ([\d.]+)/)?.[1]);
    assert.ok(Number.isFinite(castTime)&&castTime>0, 'Missing PoB cast time for '+effect);
    result.actionData={
      castTime,skillTypes:sourceSkillTypes,stats:skillStats,
      valuesByLevel:rows.map(row=>row.values),
      statValuesByLevel:rows.map(row=>row.statValues),
      statInterpolationByLevel:rows.map(row=>row.statInterpolation),
    };
  }
  const column = n => rows.map(row => row.values[n]);
  if (isLegacyProjectId&&id === 'combustion') {
    const constants = block.match(/\bconstantStats = \{([\s\S]*?)\n\t\},/)[1];
    const sourceStats = new Map([...constants.matchAll(/\{ "([^"]+)", ([+-]?[\d.]+) \}/g)]
      .map(match => [match[1], Number(match[2])]));
    const names = ['base_chance_to_ignite_%', 'ignites_apply_fire_resistance_+'];
    for (const name of names) assert.ok(Number.isFinite(sourceStats.get(name)), `Missing ${name} for ${effect}`);
    result.constantStats = Object.fromEntries(names.map(name => [name, sourceStats.get(name)]));
  }
  if (isLegacyProjectId&&(flatDamage.has(id) || id === 'poison' || id === 'soul-drain')) {
    result.effectiveness = damageBase;
    result.increment = growth;
    if (id !== 'poison') {
      result.min = column(id === 'soul-drain' ? 1 : 0);
      result.max = column(id === 'soul-drain' ? 2 : 1);
    }
    if (!tags.includes('support')) result.dot = column(0);
  }
  if (isLegacyProjectId&&mechanicStats[effect]) {
    const stats = [...block.match(/^\tstats = \{([\s\S]*?)\n\t\},/m)[1].matchAll(/"([^"]+)"/g)].map(match => match[1]);
    result.values = mechanicStats[effect].map(stat => {
      const index = stats.indexOf(stat);
      assert.ok(index >= 0, `Missing ${stat} for ${effect}`);
      return column(index);
    });
  } else if (isLegacyProjectId&&tags.includes('support')) {
    if (!flatDamage.has(id)) {
      const selectedColumns=columns[id] || [0];
      const valuesAvailable=selectedColumns.every(index=>rows.every(row=>Number.isFinite(row.values[index])));
      if(valuesAvailable)result.values=selectedColumns.map(column);
      else assert.ok(catalogGem, 'Missing mapped support values for ' + effect);
    }
  } else if (isLegacyProjectId&&damageCapable && tags.includes('attack')&&(!minionGemIds.has(id)||minionGemById.get(id).pob.skillTypes.includes('Attack'))) {
    result.power = rows.map(row => row.multiplier);
  } else if (isLegacyProjectId&&id === 'summon') {
    result.power = rows.map(row => allyDamage[row.values[2] - 1]);
  } else if (isLegacyProjectId&&directHitAdapterIds.has(id)) {
    const minimumStat = skillStats.find(stat => /^(?:spell|attack)_minimum_base_.*_damage$/.test(stat));
    const maximumStat = skillStats.find(stat => /^(?:spell|attack)_maximum_base_.*_damage$/.test(stat));
    result.power = rows.map(({requirement,statValues}) => {
      const steps = requirement - 1;
      const scale = (base + increment * steps) * damageBase * (1 + growth) ** steps;
      return (Math.round(scale * statValues[minimumStat]) + Math.round(scale * statValues[maximumStat])) / 2;
    });
  } else if (isLegacyProjectId&&damageCapable && id !== 'soul-drain'&&!minionGemIds.has(id)&&!nonDamageMinionActions.has(id) && Number.isFinite(damageBase) && damageBase > 0 && Number.isFinite(growth)) {
    // CalcTools.lua: interpolate each damage endpoint at the gem's required level.
    result.power = rows.map(({requirement, values}) => {
      const steps = requirement - 1;
      const scale = (base + increment * steps) * damageBase * (1 + growth) ** steps;
      if (id === 'void') return Math.round(scale * values[0]) / 60;
      return (Math.round(scale * values[0]) + Math.round(scale * values[1])) / 2;
    });
  }
  if(!minionGem)assert.ok(!JSON.stringify(result).includes('null'), `Missing number for ${effect}`);
  assert.ok(!result.power || result.power.every(value => value > 0), `Invalid damage for ${effect}`);
  return result;
}

const selectedById=new Map();
const runtimeMinionGems=MINION_GEM_DATA.map(gem=>({...gem,id:runtimeMinionId(gem)}));
for(const gem of [...runtimeMinionGems,...SKILLS,...SUPPORTS.filter(gem => effects[gem.id] && (gem.mechanic || gem.id !== 'insight'))])selectedById.set(gem.id,gem);
const selected=[...selectedById.values()];
const selectedIds=new Set(selected.map(gem=>gem.id));
for (const catalogGem of POB_ACTIVE_GEMS) {
  const existingEffect=effects[catalogGem.id];
  assert.ok(!existingEffect || existingEffect===catalogGem.effectId, 'Project id maps to different PoB effect: ' + catalogGem.id);
  effects[catalogGem.id]=catalogGem.effectId;
  if(!selectedIds.has(catalogGem.id)){
    selected.push({id:catalogGem.id});
    selectedIds.add(catalogGem.id);
  }
}
for(const gem of POB_GEM_DEFINITIONS){
  const existingEffect=effects[gem.id];
  assert.ok(!existingEffect||existingEffect===gem.effectId,'Project id maps to different PoB effect: '+gem.id);
  effects[gem.id]=gem.effectId;
  if(!selectedIds.has(gem.id)){
    selected.push({id:gem.id});
    selectedIds.add(gem.id);
  }
  assert.ok(skills.has(gem.effectId),'Missing PoB level source for '+gem.id+' / '+gem.metadataId);
}
// The project exposes the formal summon-skeletons directory ID while the
// existing combat state keeps summon as its runtime alias. Keep both indexes
// pointed at the same source-backed level rows.
if (!selectedIds.has('summon-skeletons')) {
  selected.push({id:'summon-skeletons'});
  selectedIds.add('summon-skeletons');
  effects['summon-skeletons']='SummonSkeletons';
}
assert.equal(selected.filter(({id})=>definitionById.has(id)).length,POB_GEM_DEFINITIONS.length,
  'Every source definition must have one level data record');
assert.equal(POB_GEM_DEFINITIONS.filter(gem=>skills.has(gem.effectId)).length,POB_GEM_DEFINITIONS.length,
  'Every source definition must have an exact PoB level table');
const entries = selected.map(({id}) => `  ${JSON.stringify(id)}: ${JSON.stringify(compile(id, effects[id]))}`);
const generated = `// Generated by tools/import-gem-levels.mjs from local PoB Gems.lua, Misc.lua, Skills/*.lua and minion-gem-data.mjs.
export const DAMAGE_BASE = ${base};
export const DAMAGE_INCREMENT = ${increment};
export const GEM_LEVEL_DATA = {
${entries.join(',\n')}
};
`;
const generatedWithSourceHashes=generated.replace(
  'export const GEM_LEVEL_DATA = {',
  'export const GEM_LEVEL_SOURCE_SHA256 = '+JSON.stringify(sourceHashes,null,2)+';'+String.fromCharCode(10)
  +'export const GEM_LEVEL_LEGACY_EFFECTS = '+JSON.stringify(legacyEffectMap,null,2)+';'+String.fromCharCode(10)
  +'export const GEM_LEVEL_DATA = {'
);
const generatedWithExclusions=generatedWithSourceHashes+'export const GEM_LEVEL_SOURCE_EXCLUSIONS = {};'+String.fromCharCode(10);
if (process.argv.includes('--check')) {
  const existing = (await readFile(output, 'utf8')).replaceAll('\r\n', '\n');
  assert.ok(existing === generatedWithExclusions, 'Run node tools/import-gem-levels.mjs to update gem levels');
} else {
  await writeFile(output, generatedWithExclusions);
}
console.log('PoB source gem definitions and level tables: '+POB_GEM_DEFINITIONS.length+'.');
console.log('Preserved project level IDs and effect mappings: '+legacyProjectIds.size+'.');

import test from 'node:test';
import assert from 'node:assert/strict';
import {ITEM_BASES,ITEM_BASES_ALL,UNIQUE_BASES,ITEM_BASE_SOURCE,baseDefinition,basesFor} from '../src/items/item-bases.mjs';
import {POB_MOD_ROWS,POB_BASE_TAG_IDS,POB_UNIQUE_BASE_TAG_IDS,POB_BASE_TAGS,POB_WEIGHT_TABLES} from '../src/data/pob-mod-data.mjs';
import {pobMod,pobModsForItem,pobSpecialModsForItem,rollPobMod} from '../src/items/pob-mods.mjs';
import {POB_CORRUPTION_ROWS,POB_CORRUPTION_WEIGHTS} from '../src/data/pob-corruption-data.mjs';
import {corruptionPool} from '../src/items/corruption.mjs';
import {POST_319_EXPLICIT_MOD_IDS,EXPLICIT_319_WEIGHT_OVERRIDES,EXPLICIT_319_RESIST_WEAPON_GROUPS} from '../src/data/version-exclusions.mjs';
import {EXPLICIT_319_OVERRIDES,EXPLICIT_319_SEALED} from '../src/data/mod-319-overrides.mjs';

const itemFor=(name,level=100)=>({baseId:ITEM_BASES.find(b=>b.english===name).id,level});
const pool=(name,stat,level)=>pobModsForItem(itemFor(name,level)).filter(d=>d.stat===stat);
const best=(name,stat)=>pool(name,stat).find(d=>d.tier===1);

test('all imported bases use the correct first-match corruption weights across the complete tag catalog',()=>{
  assert.equal(ITEM_BASES.length,ITEM_BASE_SOURCE.baseCount);
  assert.equal(UNIQUE_BASES.length,ITEM_BASE_SOURCE.uniqueBaseCount);
  assert.equal(new Set([...ITEM_BASES,...UNIQUE_BASES].map(base=>base.id)).size,ITEM_BASES.length+UNIQUE_BASES.length);
  const expectedByTag = POB_BASE_TAGS.map(({tags})=>{
    assert.ok(tags.includes('default'));
    const expected = [];
    for(const [id,,level,group,table] of POB_CORRUPTION_ROWS){
      const weight = POB_CORRUPTION_WEIGHTS[table].find(([tag])=>tags.includes(tag))?.[1];
      if(level<=100 && weight>0)expected.push([id,group,weight]);
    }
    return expected;
  });
  const seen = new Set();
  for(const [bases,tagIds] of [[ITEM_BASES,POB_BASE_TAG_IDS],[UNIQUE_BASES,POB_UNIQUE_BASE_TAG_IDS]]){
    assert.equal(tagIds.length,bases.length);
    for(const [index,base] of bases.entries()){
      const item = {baseId:base.id,level:100};
      assert.equal(baseDefinition(item),base);
      const tagId = tagIds[index];
      seen.add(tagId);
      const actual = corruptionPool(item).map(d=>[d.id,d.group,d.weight]);
      assert.deepEqual(actual,expectedByTag[tagId],base.english);
    }
  }
  assert.deepEqual(seen,new Set(POB_BASE_TAGS.keys()));
});

test('ordinary drops use only the ordinary base catalog for every slot and weapon type',()=>{
  assert.ok(ITEM_BASES.every(base=>!base.uniqueOnly));
  assert.ok(UNIQUE_BASES.every(base=>base.uniqueOnly));
  const slots = new Set([...ITEM_BASES,...UNIQUE_BASES].map(base=>base.slot));
  for(const slot of [...slots,'ring1','ring2']){
    const baseSlot = ['ring1','ring2'].includes(slot) ? 'ring' : slot;
    // Ordinary drops include the extra ordinary bases (ITEM_BASE_EXTRA),
    // not just the imported catalog.
    assert.deepEqual(basesFor(slot),ITEM_BASES_ALL.filter(base=>base.slot===baseSlot),slot);
  }
  const weaponTypes = new Set([...ITEM_BASES,...UNIQUE_BASES].map(base=>base.weaponType).filter(Boolean));
  for(const type of weaponTypes){
    assert.deepEqual(basesFor('weapon',type),ITEM_BASES_ALL.filter(base=>base.weaponType===type),type);
  }
});

test('each ordinary base uses the first matching PoB weight and multiplier, including zero',()=>{
  assert.equal(new Set(POB_MOD_ROWS.map(row=>row[0])).size,4221);
  const expectedByTag = new Map();
  for(const tagId of new Set(POB_BASE_TAG_IDS)){
    const tags=new Set(POB_BASE_TAGS[tagId].tags);
    const expected=[];
    for(const [id,rowSide,,,rowLevel,rowGroup,weights,multipliers] of POB_MOD_ROWS){
      // 3.19 回退（tools/align-mods-319.mjs）：3.19 不存在的形态封存，
      // 同 id 行等级/组/部位/权重/乘数以 PoB v2.21.1 为准；旧前缀偷取与
      // 武器抗性另按 version-exclusions 的 3.19 权重表。
      if(POST_319_EXPLICIT_MOD_IDS.has(id)||EXPLICIT_319_SEALED.includes(id))continue;
      const override=EXPLICIT_319_OVERRIDES[id];
      const level=override?.level??rowLevel;
      const group=override?.group||rowGroup;
      const side=override?.side??rowSide;
      const baseWeights=override?.weights||POB_WEIGHT_TABLES[weights];
      const table=EXPLICIT_319_WEIGHT_OVERRIDES[id]
        ??(EXPLICIT_319_RESIST_WEAPON_GROUPS[group]&&!baseWeights.some(([tag])=>tag==='weapon')
          ?[['weapon',EXPLICIT_319_RESIST_WEAPON_GROUPS[group]],...baseWeights]
          :baseWeights);
      const multiplier=(override?.multipliers??POB_WEIGHT_TABLES[multipliers])
        .find(([tag])=>tags.has(tag))?.[1]??100;
      const weight=(table.find(([tag])=>tags.has(tag))?.[1]??0)*multiplier/100;
      if(level<=100&&weight>0)expected.push([id,side?'suffixes':'prefixes',group,weight]);
    }
    expectedByTag.set(tagId,expected);
  }
  for(const [index,base] of ITEM_BASES.entries()){
    const actual=pobModsForItem({baseId:base.id,level:100});
    const expected=expectedByTag.get(POB_BASE_TAG_IDS[index]);
    assert.deepEqual(actual.map(d=>[d.id,d.side,d.group,d.weight]),expected,base.english);
  }
  const hybrid='LocalIncreasedPhysicalDamagePercentAndAccuracyRating1';
  const weight=(name,id)=>pobModsForItem(itemFor(name)).find(d=>d.id===id)?.weight;
  assert.equal(weight('Glass Shank','SpellDamageOnWeapon1'),undefined);
  assert.equal(weight('Driftwood Wand','SpellDamageOnWeapon1'),1500);
  // 3.19 乘数按 has_attack_mod/has_caster_mod 首匹配，空装备走
  // default 100：法杖混合物理词缀不再被武器类型乘数压到 500。
  assert.equal(weight('Driftwood Wand',hybrid),1000);
  assert.equal(weight('Rusted Hatchet',hybrid),1000);
});

test('weighted selection reaches both edges of every eligible interval after excluding groups',()=>{
  for(const name of ['Driftwood Wand','Iron Ring','Plate Vest'])for(const side of ['prefixes','suffixes']){
    const item=itemFor(name),used=new Set(['IncreasedLife','Strength','LocalAccuracyRating']);
    const choices=pobModsForItem(item,side).filter(d=>!used.has(d.group));
    const total=choices.reduce((sum,d)=>sum+d.weight,0);
    let cursor=0;
    for(const d of choices){
      for(const offset of [.01,.99]){
        const position=(cursor+d.weight*offset)/total;
        assert.equal(rollPobMod(item,side,()=>position,used).id,d.id);
      }
      cursor+=d.weight;
    }
    assert.equal(cursor,total);
  }
});

test('attributes and global accuracy and critical suffixes use base-specific PoB tiers',()=>{
  for(const stat of ['strength','dexterity','intelligence','allAttributes']){
    assert.equal(best('Iron Ring',stat).side,'suffixes');
  }
  assert.deepEqual(pool('Rawhide Boots','accuracy',40),[]);
  assert.deepEqual(pool('Goathide Buckler','accuracy',40).map(d=>d.tier),[5,4,3]);
  assert.equal(best('Paua Amulet','critChancePct').id,'CriticalStrikeChance6');
  assert.deepEqual(pool('Iron Ring','critChancePct'),[]);
  const amulet=best('Paua Amulet','critMulti'),weapon=best('Rusted Hatchet','critMulti');
  assert.equal(amulet.group,weapon.group);
  assert.equal(amulet.level,74);assert.equal(weapon.level,73);
});

test('local and global attack speed use distinct groups and base rankings',()=>{
  const axe=pool('Rusted Hatchet','localAttackSpeed');
  assert.deepEqual(axe.map(d=>[d.level,d.ranges[0].min,d.ranges[0].max]),[
    [1,5,7],[11,8,10],[22,11,13],[30,14,16],[37,17,19],[45,20,22],[60,23,25],[77,26,27],
  ]);
  assert.equal(best('Crude Bow','localAttackSpeed').level,37);
  assert.equal(best('Rusted Hatchet','localAttackSpeed').level,77);
  assert.notEqual(axe[0].group,best('Iron Ring','attackSpeed').group);
  assert.deepEqual(pool('Rawhide Boots','attackSpeed'),[]);
  assert.ok(pobSpecialModsForItem(itemFor('Iron Ring'),'bench').some(d=>d.stat==='attackSpeed'));
});

test('life, regeneration and resistance retain their source unlocks and discrete ranges',()=>{
  // 3.19 life tiers (PoB v2.21.1): shield top +(100-109), ring +(70-79).
  assert.equal(best('Splintered Tower Shield','maxHp').ranges[0].min,100);
  assert.equal(best('Iron Ring','maxHp').ranges[0].max,79);
  for(const [name,level,min,max] of [['Plate Vest',86,152.1,176],['Goathide Buckler',83,128.1,152]]){
    const mod=best(name,'regen');
    assert.equal(mod.level,level);assert.deepEqual(mod.ranges,[{min,max,step:.1}]);
    assert.equal(pool(name,'regen',level-1).some(d=>d.tier===1),false);
  }
  for(const name of ['Plate Vest','Rawhide Boots','Chain Belt'])assert.deepEqual(pool(name,'resistance'),[]);
  assert.equal(best('Goathide Buckler','resistance').level,85);
  assert.equal(best('Iron Ring','resistance').level,60);
});

test('flat defence modifiers use the scope of their source group',()=>{
  for(const [globalBase,localBase,stat] of [
    ['Chain Belt','Plate Vest','armor'],['Iron Ring','Rawhide Boots','evasionRating'],['Chain Belt','Simple Robe','energyShield'],
  ]){
    const global=best(globalBase,stat),local=best(localBase,stat);
    assert.notEqual(global.group,local.group);
    assert.equal(pobMod(global.id).effects[0].scope,'global');
    assert.equal(pobMod(local.id).effects[0].scope,'local');
  }
  assert.deepEqual(best('Iron Ring','evasionRating').ranges,[{min:151,max:170,step:1}]);
});

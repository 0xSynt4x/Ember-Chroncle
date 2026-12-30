import assert from 'node:assert/strict';
import test from 'node:test';
import {ITEM_BASES} from '../src/data/item-base-data.mjs';
import {POB_BASE_TAG_IDS} from '../src/data/pob-mod-data.mjs';
import {applyBase} from '../src/items/item-bases.mjs';
import {advanceGame,createGame,deserializeGame,generateItem,getStats,perform,runDummy,serializeGame} from '../src/core/engine.mjs';
import {affixesHaveGroupConflict} from '../src/items/affix-groups.mjs';
import {makePobMod,pobMod,pobModsForItem,pobModStats,pobModText,pobSpecialModsForItem,stepPobMod,validatePobMod} from '../src/items/pob-mods.mjs';
import {POB_UNIQUES,applyPobUnique,pobUniqueStats} from '../src/items/pob-uniques.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {grantMechanicTalent} from './mechanic-sources.mjs';
import {playerAilmentEffect} from '../src/combat/player-ailments.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {setDeploymentTarget} from '../src/combat/deployment-runtime.mjs';

const low = () => 0;
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} ≠ ${expected}`);
const reload = state => deserializeGame(serializeGame(state));
const persisted = state => JSON.parse(serializeGame(state));

function gear(state, english) {
  const base = ITEM_BASES.find(base => base.english === english);
  assert.ok(base, english);
  const slot = base.slot === 'ring' ? 'ring1' : base.slot;
  const item = generateItem(state, 100, 'normal', slot, base.weaponType);
  applyBase(item, base, low);
  item.rarity = 'rare';
  state.equipment[slot] = item;
  return item;
}

// Main-skill category comes from the socketed gem, so socket the skill on
// the current weapon (giving it a linked group first if it has none).
function selectSkill(state,skillId){
  const weapon=state.equipment.weapon;
  if(!weapon.sockets?.gemIds?.length)weapon.sockets=socketLayoutWithMainLink(['白','白']);
  const result=perform(state,'skill',{skillId});
  assert.ok(result.ok,skillId+': '+result.message);
}

function assertLegal(item) {
  assert.ok(!affixesHaveGroupConflict([...item.prefixes,...item.suffixes], affix => pobMod(affix.id)));
  for (const side of ['prefixes','suffixes']) {
    assert.ok(item[side].length <= 3);
    for (const affix of item[side]) assert.ok(validatePobMod(item, side, affix));
  }
}

function uniqueGear(state, english) {
  const definition = POB_UNIQUES.find(definition => definition.english === english);
  assert.ok(definition, english);
  const slot = definition.slot === 'ring' ? 'ring1' : definition.slot;
  const item = generateItem(state,100,'unique',slot,definition.weaponType,definition.id);
  applyPobUnique(item,definition,low);
  state.equipment[slot] = item;
  return item;
}

test('传奇原文中的所有物理攻击偷取均保留攻击限制，包括插槽条件', () => {
  let count = 0;
  for (const definition of POB_UNIQUES) {
    for (const line of definition.lines) {
      if (!line.text.includes('of Physical Attack Damage Leeched as')) continue;
      assert.equal(line.mapped,true,`${definition.english} ${line.text}`);
      assert.equal(line.attackOnly,true,`${definition.english} ${line.text}`);
      assert.deepEqual(line.keys,[line.text.includes('as Life') ? 'physicalLifeLeech' : 'physicalManaLeech']);
      count++;
    }
  }
  assert.equal(count,39);
  const state = createGame('duelist',574);
  const sword = uniqueGear(state,'Prismatic Eclipse');
  sword.sockets = socketLayoutWithMainLink(['蓝','蓝']);
  near(pobUniqueStats(sword,state,true).global.physicalManaLeech,.012);
  assert.equal(pobUniqueStats(sword,state,false).global.physicalManaLeech,undefined);
});

test('传奇攻击偷取在真实物理法术击中时关闭，泛用物理偷取与伤害偷取仍生成吸取实例', () => {
  for (const [skillId,generic] of [['heavy','none'],['divine','none'],['divine','physical'],['divine','all']]) {
    const state = createGame('templar',574);
    state.level = 100;
    equipGemAttributes(state);
    uniqueGear(state,'Slitherpinch');
    if (generic === 'physical') {
      const amulet = gear(state,'Paua Amulet');
      amulet.influences = ['hunter'];
      amulet.suffixes.push(makePobMod(amulet,'PhysicalDamageLifeLeechSuffixInfluence1',low));
    }
    if (generic === 'all') uniqueGear(state,'The Highwayman');
    const selected = perform(state,'skill',{skillId});
    assert.ok(selected.ok,selected.message);
    state.running = true;
    state.autoFlask = false;
    advanceGame(state,.25);
    Object.assign(state.enemy,{hp:1e8,maxHp:1e8,damage:1,interval:10});
    const stats = getStats(state);
    assert.ok(stats.damageParts.physical > 0,skillId);
    near(stats.physicalLifeLeech,skillId === 'heavy' ? .006 : generic === 'physical' ? .003 : 0);
    near(stats.physicalManaLeech,skillId === 'heavy' ? .004 : 0);
    near(stats.lifeLeech,generic === 'all' ? .01 : 0);
    state.playerHp = stats.maxHp / 2;
    state.mana = stats.manaCap / 2;
    const activeId=Object.values(state.gemInstances).find(gem=>gem.definitionId===skillId)?.id;
    gemRuntimeFor(state,activeId).actionTimer = stats.interval;
    for(let i=0;i<20&&!state.lastHit;i++)advanceGame(state,.25);
    assert.ok(state.lastHit,`${skillId} ${generic} should land a hit`);
    assert.equal(state.leech.life.length,skillId === 'heavy' || generic !== 'none' ? 1 : 0);
    assert.equal(state.leech.mana.length,skillId === 'heavy' ? 1 : 0);
    const loaded = reload(state);
    assert.deepEqual(loaded.leech,state.leech);
    near(getStats(loaded).physicalLifeLeech,stats.physicalLifeLeech);
  }
});

test('物理攻击偷取按主技能类别结算，局部词缀仍只计入持有武器的攻击', () => {
  const state = createGame('templar', 284);
  state.level = 100;
  const ring = gear(state, 'Iron Ring');
  ring.suffixes.push(makePobMod(ring, 'LifeLeechPermyriadSuffix1', low));
  ring.suffixes.push(makePobMod(ring, 'ManaLeechPermyriadSuffix1', low));
  selectSkill(state,'heavy');
  const attack = getStats(state);
  near(attack.physicalLifeLeech, .002);
  near(attack.physicalManaLeech, .002);
  selectSkill(state,'fireball');
  const spell = getStats(state);
  assert.equal(spell.physicalLifeLeech, 0);
  assert.equal(spell.physicalManaLeech, 0);
  assert.equal(spell.attackPhysicalLifeLeech, .002);
  assert.equal(spell.attackPhysicalManaLeech, .002);
  const loaded = reload(state);
  assert.equal(getStats(loaded).physicalManaLeech, 0);
  selectSkill(loaded,'heavy');
  near(getStats(loaded).physicalLifeLeech, .002);

  const weapon = gear(state, 'Driftwood Sceptre');
  weapon.suffixes.push(makePobMod(weapon, 'ManaLeechPermyriadLocalSuffix1', low));
  assert.deepEqual(pobModStats(weapon.suffixes[0]), {local:{physicalManaLeech:2.6 / 100},global:{}});
  selectSkill(state,'heavy');
  near(getStats(state).physicalManaLeech, .028);
  selectSkill(state,'fireball');
  assert.equal(getStats(state).physicalManaLeech, 0);
  const amulet = gear(state, 'Paua Amulet');
  amulet.influences = ['hunter'];
  amulet.suffixes.push(makePobMod(amulet, 'PhysicalDamageLifeLeechSuffixInfluence1', low));
  near(getStats(state).physicalLifeLeech, .003);
  selectSkill(state,'heavy');
  near(getStats(state).physicalLifeLeech, .005);
});

test('附近稀有传奇敌人的工艺与隐匿区间沿用单手和双手源表', () => {
  const state = createGame('warrior', 483);
  state.level = 100;
  for (const [english,source,id,min,max,key] of [
    ['Rusted Hatchet','bench','bench:537',17,21,'critMultiIfRareOrUniqueNearby'],
    ['Stone Axe','bench','bench:534',25,31,'critMultiIfRareOrUniqueNearby'],
    ['Rusted Hatchet','bench','bench:543',7,7,'attackSpeedIfRareOrUniqueNearby'],
    ['Stone Axe','bench','bench:540',14,16,'attackSpeedIfRareOrUniqueNearby'],
    ['Rusted Hatchet','veiled','veiled:JunMasterVeiledCriticalStrikeMultiplierIfRareOrUniqueEnemyNearby1h',36,40,'critMultiIfRareOrUniqueNearby'],
    ['Stone Axe','veiled','veiled:JunMasterVeiledCriticalStrikeMultiplierIfRareOrUniqueEnemyNearby2h',54,60,'critMultiIfRareOrUniqueNearby'],
    ['Rusted Hatchet','veiled','veiled:JunMasterVeiledAttackSpeedPercentIfRareOrUniqueEnemyNearby1h',12,15,'attackSpeedIfRareOrUniqueNearby'],
    ['Stone Axe','veiled','veiled:JunMasterVeiledAttackSpeedPercentIfRareOrUniqueEnemyNearby2h',27,30,'attackSpeedIfRareOrUniqueNearby'],
  ]) {
    const item = gear(state, english);
    const definition = pobSpecialModsForItem(item, source).find(mod => mod.id === id);
    assert.ok(definition?.mapped, id);
    assert.deepEqual(definition.ranges, [{min,max,step:1}], id);
    const affix = makePobMod(item,id,low);
    if (source === 'veiled') affix.unveiled = true; // unrevealed mods are inert
    assert.deepEqual(pobModStats(affix), {local:{},global:{[key]:min / 100}});
    assert.ok(validatePobMod(item,'suffixes',affix));
    assert.doesNotMatch(pobModText(affix), /未结算/);
    const other = gear(state, english === 'Stone Axe' ? 'Rusted Hatchet' : 'Stone Axe');
    assert.equal(makePobMod(other,id,low), null, id);
  }
});

test('猎人三种汇流为同级互斥变体，词缀行顺序不会伪造成可升级阶级', () => {
  const state = createGame('warrior',573);
  const item = gear(state,'Iron Hat');
  item.influences = ['hunter'];
  const variants = pobModsForItem(item,'suffixes').filter(mod => mod.group === 'SingleConflux');
  assert.deepEqual(variants.map(mod => [mod.id,mod.level,mod.tier,mod.weight]),[
    ['IgnitingConfluxInfluence1',80,1,500],
    ['ChillingConfluxInfluence1__',80,1,500],
    ['ShockingConfluxInfluence1_',80,1,500],
  ]);
  for (const definition of variants) {
    const affix = makePobMod(item,definition.id,low);
    for (const direction of [-1,1]) assert.equal(stepPobMod(item,affix,direction,low).id,definition.id);
    assert.ok(validatePobMod(item,'suffixes',affix));
  }
  const used = new Set(['SingleConflux']);
  assert.ok(!pobModsForItem(item,undefined,used).some(mod => mod.group === 'SingleConflux'));
  assert.deepEqual(pobModsForItem({...item,level:79},'suffixes').filter(mod => mod.group === 'SingleConflux'),[]);
});

test('工艺台真实加词缀后，首领遭遇激活附近条件，离场和读档同步撤销', () => {
  const state = createGame('warrior', 867);
  state.level = 100;
  state.currency.chaos = 100; // bench recipes charge real currency

  const item = gear(state, 'Rusted Hatchet');
  equipGemAttributes(state);
  selectSkill(state,state.skillId);
  const before = getStats(state);
  const crafted = perform(state, 'bench', {id:item.id,mod:'bench:537'});
  assert.ok(crafted.ok, crafted.message);
  const value = item.suffixes[0].values[0] / 100;
  assert.equal(getStats(state).critMulti, before.critMulti);
  assert.equal(getStats(state).rareOrUniqueEnemyNearby, false);
  state.zoneKills[0] = 19; // story boss every 20 packs
  state.running = true;
  advanceGame(state, .25);
  assert.equal(state.enemy.isBoss, true);
  const fighting = getStats(reload(state));
  near(fighting.critMulti - before.critMulti, value);
  assert.equal(fighting.rareOrUniqueEnemyNearby, true);
  state.enemy = null;
  setDeploymentTarget(state.deployments,null);
  const cleared = getStats(reload(state));
  assert.equal(cleared.critMulti, before.critMulti);
  assert.equal(cleared.rareOrUniqueEnemyNearby, false);
});

test('附近条件的攻击速度实际加快挂机首领输出，普通木桩输出相同', () => {
  const state = createGame('warrior', 674);
  state.level = 100;
  const item = gear(state, 'Stone Axe');
  equipGemAttributes(state);
  selectSkill(state,state.skillId);
  item.suffixes.push({...makePobMod(item,'veiled:JunMasterVeiledAttackSpeedPercentIfRareOrUniqueEnemyNearby2h',low),unveiled:true});
  const control = structuredClone(state);
  control.equipment.weapon.suffixes = [];
  for (const boss of [false,true]) {
    const options = {seconds:30,boss,full:false};
    const ordinary = runDummy(control, options);
    const boosted = runDummy(state, options);
    if (boss) assert.ok(boosted.total > ordinary.total, `${boosted.total} ≤ ${ordinary.total}`);
    else assert.equal(boosted.total, ordinary.total);
  }
});

test('分裂装备反复隐匿混沌重铸和真实势力掉落均保留源组互斥与阶级范围', () => {
  const state = createGame('warrior', 969);
  state.level = 100;
  
  state.currency['veiled-chaos'] = 40;
  const item = gear(state, 'Iron Ring');
  const fractured = {...makePobMod(item,'Strength1',low),fractured:true};
  item.suffixes.push(fractured);
  for (let count = 0; count < 40; count++) {
    const result = perform(state,'craft',{id:item.id,currency:'veiled-chaos'});
    assert.ok(result.ok,result.message);
    assert.deepEqual(item.suffixes.find(mod => mod.fractured),fractured);
    assert.equal([...item.prefixes,...item.suffixes].filter(mod => mod.artisan === 'veiled').length,1);
    assertLegal(item);
  }
  assert.deepEqual(reload(state).equipment.ring1,item);
  for (const influence of ['crusader','redeemer','hunter','warlord','shaper','elder']) {
    for (let count = 0; count < 8; count++) {
      const drop = generateItem(state, 100, 'rare', 'body', undefined, undefined, influence);
      assert.deepEqual(drop.influences,[influence]);
      assert.ok([...drop.prefixes,...drop.suffixes].some(mod => mod.influence === influence));
      assertLegal(drop);
    }
  }
});

test('全部底材标签与来源的同级变体共享阶级，升降阶保持源词缀机制', () => {
  const bases = new Map();
  ITEM_BASES.forEach((base,index) => bases.set(POB_BASE_TAG_IDS[index],base));
  const checked = new Set();
  const alternatives = new Set();
  const influenceSets = [[],...['crusader','redeemer','hunter','warlord','shaper','elder'].map(id => [id])];
  const mechanism = definition => definition.lines.join('\n')
    .replace(/-?\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)|-?\d+(?:\.\d+)?/g,'#')
    .replaceAll('an additional Arrow','# additional Arrows')
    .replaceAll('an additional Target','# additional Targets')
    // 3.19 bench/veiled forms: Cannot be Frozen/Chilled is the top rank
    // of the avoid-ailment series.
    .replaceAll('Cannot be Frozen','#% chance to Avoid being Frozen')
    .replaceAll('Cannot be Chilled','#% chance to Avoid being Chilled');
  for (const base of bases.values()) {
    for (const source of ['explicit','bench','veiled','essence']) {
      for (const influences of source === 'explicit' ? influenceSets : [[]]) {
        const item = {baseId:base.id,level:100,influences};
        const pool = source === 'explicit' ? pobModsForItem(item) : pobSpecialModsForItem(item,source);
        const families = new Map();
        for (const definition of pool) {
          if (!families.has(definition.series)) families.set(definition.series,[]);
          families.get(definition.series).push(definition);
        }
        for (const [series,family] of families) {
          const key = `${source}:${series}:${family.map(definition => definition.id).join(',')}`;
          if (checked.has(key)) continue;
          checked.add(key);
          for (const definition of family) {
            const equalLevel = family.filter(other => other.level === definition.level && other.essenceTier === definition.essenceTier);
            for (const other of equalLevel) assert.equal(other.tier,definition.tier,key);
            if (equalLevel.length > 1) equalLevel.forEach(other => alternatives.add(other.id));
            const affix = makePobMod(item,definition.id,low);
            for (const direction of [-1,1]) {
              const next = stepPobMod(item,affix,direction,low);
              assert.ok(validatePobMod(item,definition.side,next),key);
              if (next.id === definition.id) continue;
              const destination = family.find(other => other.id === next.id);
              assert.ok(destination,key);
              assert.equal(destination.tier,definition.tier + direction,key);
              assert.ok(destination.level !== definition.level || destination.essenceTier !== definition.essenceTier,key);
              assert.equal(mechanism(destination),mechanism(definition),key);
            }
          }
        }
      }
    }
  }
  assert.ok(checked.size > 1200,checked.size);
  assert.deepEqual([...alternatives].sort(),['ChillingConfluxInfluence1__','IgnitingConfluxInfluence1','ShockingConfluxInfluence1_','essence:2:7:IncreasedLifeEssenceBootsGloves1','essence:2:7:IncreasedLifeEssenceHelm1']); // 3.19 Greed essence life variants share a tier
});

test('图腾放置工艺、隐匿和精华保留各自的等级区间与词缀组', () => {
  const state = createGame('witch',874);
  for (const [english,source,id,level,tier,min,max] of [
    ['Wool Shoes','bench','bench:564',60,3,18,20],
    ['Wool Shoes','bench','bench:565',72,2,21,25],
    ['Wool Shoes','bench','bench:566',81,1,26,30],
    ['Paua Amulet','veiled','veiled:JunMasterVeiledSummonTotemCastSpeed_',60,1,36,40],
    ['Plate Vest','essence','essence:15:4:SummonTotemCastSpeedEssence1',42,4,21,25],
    ['Plate Vest','essence','essence:15:5:SummonTotemCastSpeedEssence2',58,3,26,30],
    ['Plate Vest','essence','essence:15:6:SummonTotemCastSpeedEssence3',74,2,31,35],
    ['Plate Vest','essence','essence:15:7:SummonTotemCastSpeedEssence4',82,1,36,45],
  ]) {
    const item = gear(state,english);
    const definition = pobSpecialModsForItem(item,source).find(mod => mod.id === id);
    assert.ok(definition?.mapped,id);
    assert.deepEqual([definition.level,definition.tier,definition.group],[level,tier,'SummonTotemCastSpeed'],id);
    assert.deepEqual(definition.ranges,[{min,max,step:1}],id);
    const affix = makePobMod(item,id,low);
    if (source === 'veiled') affix.unveiled = true; // unrevealed mods are inert
    assert.deepEqual(pobModStats(affix),{local:{},global:{totemPlacementSpeed:min / 100}},id);
    assert.doesNotMatch(pobModText(affix),/未结算/);
    assert.equal(makePobMod({...item,level:level-1},id,low),null,id);
    assert.ok(!pobSpecialModsForItem(item,source,undefined,new Set([affix.group])).some(mod => mod.group === affix.group),id);
    assert.equal(makePobMod(gear(state,'Iron Ring'),id,low),null,id);
  }
});

test('真实图腾工艺缩短自动放置等待，读档后继续挂机并提前产生图腾命中', () => {
  const state = createGame('witch',874);
  state.level = 100;
  state.currency.chaos = 100; // bench recipes charge real currency

  equipGemAttributes(state);
  const boots = gear(state,'Wool Shoes');
  assert.ok(perform(state,'bench',{id:boots.id,mod:'bench:566'}).ok);
  // mechanic-ally-totem was deleted; Ancestral Bond is the remaining
  // original totem source and grants +1 totem limit (capacity 2).
  grantMechanicTalent(state,'ancestralBond');
  const control = structuredClone(state);
  control.equipment.boots.suffixes = [];
  control.currency.regret = 1;
  assert.ok(perform(control,'refund-node',{nodeId:'pob-41970'}).ok);
  grantMechanicTalent(control,'ancestralBond');
  for (const trial of [state,control]) assert.equal(trial.allies.mode,'totem');
  const speed = boots.suffixes[0].value;
  near(state.allies.ready,4 / (1 + speed));
  const recalculatedControl=reload(control);
  assert.equal(recalculatedControl.allies.ready,4);
  const loaded = reload(state);
  for (const trial of [state,loaded,recalculatedControl]) {
    trial.running = true;
    advanceGame(trial,.25);
    Object.assign(trial.enemy,{hp:1e8,maxHp:1e8,interval:10,damage:0});
    advanceGame(trial,3);
  }
  assert.equal(state.allies.units.length,2);
  assert.equal(recalculatedControl.allies.units.length,0);
  assert.deepEqual(persisted(loaded).allies,persisted(state).allies);
  for (const trial of [state,loaded,recalculatedControl]) advanceGame(trial,1.5);
  assert.equal(state.allies.hits,2);
  assert.equal(recalculatedControl.allies.hits,0);
  assert.deepEqual(persisted(loaded).allies,persisted(state).allies);
  assert.deepEqual(loaded.enemy,state.enemy);
});

test('塑界图腾伤害词缀按原文强化自动代施图腾命中', () => {
  for (const classId of ['witch','ranger']) {
    const state = createGame(classId,875);
    state.level = 100;
    equipGemAttributes(state);
    const boots = gear(state,'Wool Shoes');
    boots.influences = ['shaper'];
    const affix = makePobMod(boots,'TotemDamageAttackUber1',low);
    assert.deepEqual(pobModStats(affix),{local:{'socketedSupport:pob-support-ballista-totem':18},global:{totemPct:.2}});
    assert.equal(pobMod(affix.id).mapped,true);
    boots.suffixes.push(affix);
    grantMechanicTalent(state,'ancestralBond');
    const control = structuredClone(state);
    control.equipment.boots.suffixes = [];
    assert.equal(getStats(state).dps,getStats(control).dps);
    for (const trial of [state,control]) {
      assert.equal(trial.allies.mode,'totem');
      trial.running = true;
      advanceGame(trial,.25);
      Object.assign(trial.enemy,{hp:1e8,maxHp:1e8,interval:10,damage:0});
      advanceGame(trial,5.25);
      assert.equal(trial.allies.hits,2);
    }
    near(state.allies.damage,control.allies.damage * 1.2);
    near(getStats(reload(state)).totemPct,.2);
  }
});

test('督军升华召唤物生命回复在挂机中逐帧恢复受伤侍从，读档延续回复', () => {
  const state = createGame('witch',876);
  state.level = 100;
  equipGemAttributes(state);
  const wand = gear(state,'Calling Wand');
  wand.sockets = socketLayoutWithMainLink(['白','白']);
  const helmet = gear(state,'Iron Hat');
  helmet.influences = ['warlord'];
  const affix = makePobMod(helmet,'MinionLifeInfluenceMaven',low);
  helmet.suffixes.push(affix);
  assert.equal(pobMod(affix.id).mapped,true);
  assert.deepEqual(pobModStats(affix),{local:{},global:{minionLifePct:.36,minionRegenPct:.01}});
  assert.deepEqual(pobMod(affix.id).ranges,[{min:36,max:40,step:1},{min:1,max:1.5,step:.1}]);
  const summon=createGemInstance(state,'summon',{level:20});
  assert.ok(perform(state,'gem-socket',{slot:'weapon',index:0,id:summon.id}).ok);
  assert.ok(perform(state,'skill',{skillId:'summon'}).ok);
  state.running = true;
  advanceGame(state,.25);
  Object.assign(state.enemy,{hp:1e8,maxHp:1e8,interval:10,damage:0});
  advanceGame(state,3.75);
  const unit = state.allies.units[0];
  assert.equal(unit.actorLevel,70);
  unit.hp /= 2;
  const hp = unit.hp;
  const loaded = reload(state);
  advanceGame(state,.25);
  advanceGame(loaded,.25);
  near(unit.hp-hp,unit.maxHp * .01 * .25);
  assert.deepEqual(persisted(loaded).allies,persisted(state).allies);
  assert.deepEqual(loaded.enemy,state.enemy);
});

test('冰缓感电效果工艺以负向属性接入角色异常状态，按源区间叠加', () => {
  const state = createGame('witch',877);
  state.level = 100;
  state.currency.chaos = 100; // bench recipes charge real currency

  for (const [id,min,max] of [['bench:230',24,30],['bench:231',31,40]]) {
    const boots = gear(state,'Wool Shoes');
    const definition = pobSpecialModsForItem(boots,'bench').find(mod => mod.id === id);
    assert.equal(definition.mapped,true);
    assert.deepEqual(definition.ranges,[{min,max,step:1}]);
    const affix = makePobMod(boots,id,low);
    assert.deepEqual(pobModStats(affix),{local:{},global:{chillEffectTakenPct:-min / 100,shockEffectTakenPct:-min / 100}});
    assert.doesNotMatch(pobModText(affix),/未结算/);
  }
  const boots = gear(state,'Wool Shoes');
  assert.ok(perform(state,'bench',{id:boots.id,mod:'bench:231'}).ok);
  const stats = getStats(reload(state));
  const reduction = boots.suffixes[0].values[0] / 100;
  near(stats.chillEffectTakenPct,-reduction);
  near(stats.shockEffectTakenPct,-reduction);
  const expected = Math.floor(20 * (1-reduction) + 1e-9) / 100;
  assert.equal(playerAilmentEffect(stats,'chill'),expected);
  assert.equal(playerAilmentEffect(stats,'shock'),expected);
});

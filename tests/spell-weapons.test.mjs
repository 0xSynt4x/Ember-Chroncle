import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {
  advanceGame, compatibleHands, createGame, deserializeGame, generateItem, getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {WEAPON_TYPES} from '../src/core/class-rules.mjs';
import {SKILLS, canUseSkill, skillWeaponReason} from '../src/skills/skill-data.mjs';
import {socketInfo} from '../src/items/sockets.mjs';
import {POB_UNIQUES, applyPobUnique} from '../src/items/pob-uniques.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';

const coverage = JSON.parse(readFileSync(new URL('../work/skill-gem-coverage-baseline.json', import.meta.url), 'utf8'));
const coverageRows = new Map(coverage.rows.map(row => [row.id, row]));
const allSpellSkills = SKILLS.filter(skill => skill.tags.includes('法术'));
const spellSkills = allSpellSkills.filter(skill => {
  const row = coverageRows.get(skill.id);
  return row?.phaseStatus === 'in-scope' && row.completionEligible;
});
const weaponRestrictions = /\bweaponTypes\s*=|SkillType\.(?:RequiresShield|RequiresStaff|DualWieldOnly)|force(?:SourceWeapon|MainHand|OffHand)\s*=\s*true/;
// The local PoB snapshot is not part of the repo; source-text assertions
// below only run when it is present, the combat coverage always runs.
function sourceBlocks(relativePath){
  const url=new URL('../PathOfBuilding-dev/src/Data/'+relativePath,import.meta.url);
  if(!existsSync(url))return null;
  const source=readFileSync(url,'utf8').replaceAll('\r\n','\n');
  return new Map([...source.matchAll(/^skills\["(\w+)"\] = \{\n([\s\S]*?)\n\}/gm)].map(match=>[match[1],match[2]]));
}
function sourceBlock(definition){
  return sourceBlocks(definition.source)?.get(definition.effect) ?? null;
}
const intBlocks=sourceBlocks('Skills/act_int.lua');
const STEP=.25;
const MINION_SKILL='summon-zombie';
const OFFERING_SKILLS=new Set(['flesh-offering','bone-offering','spirit-offering']);

function advanceUntil(s,predicate,message,seconds=30){
  const deadline=s.elapsed+seconds;
  while(!predicate(s)&&s.elapsed<deadline)advanceGame(s,STEP);
  assert.ok(predicate(s),message);
}

function prepareOfferingAction(s,skillId){
  socketGem(s, s.equipment.weapon, MINION_SKILL, {level:20});
  assert.ok(perform(s,'skill',{skillId:MINION_SKILL}).ok);
  s.playerHp=getStats(s).maxHp;
  s.mana=getStats(s).manaCap;
  s.running=true;
  s.autoFlask=false;
  advanceGame(s,STEP);
  assert.ok(s.enemy);
  Object.assign(s.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:10});
  advanceUntil(s,current=>current.allies.units.some(unit=>unit.kind==='zombie'),
    'the configured zombie should be summoned before an Offering');

  const corpsesProduced=s.allies.corpsesProduced;
  Object.assign(s.enemy,{hp:1,maxHp:1,damage:0,interval:10});
  advanceUntil(s,current=>current.allies.corpsesProduced>corpsesProduced,
    'an idle kill should provide a corpse for an Offering',10);
  assert.ok(s.allies.corpses>0);
  if(s.enemy)Object.assign(s.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:10});

  assert.ok(perform(s,'skill',{skillId}).ok);
  socketGem(s, s.equipment.weapon, skillId);
  s.playerHp=getStats(s).maxHp;
  s.mana=getStats(s).manaCap;
}

function equip(s, item, slot = 'weapon') {
  s.inventory.push(item);
  const result = perform(s, 'equip', {id:item.id, slot});
  assert.ok(result.ok, result.message);
}

function socketGem(s, item, definitionId, options = {}) {
  if (!item.sockets) item.sockets = socketLayoutWithMainLink(['白', '白']);
  const instance = Object.values(s.gemInstances).find(gem => gem.definitionId === definitionId) ??
    createGemInstance(s, definitionId, options);
  const result = perform(s, 'gem-socket', {slot:item.slot, index:0, id:instance.id});
  assert.ok(result.ok, result.message);
  return instance;
}

test('PoB 覆盖矩阵限定当前法术武器兼容测试范围', () => {
  for (const spell of allSpellSkills) {
    const row = coverageRows.get(spell.id);
    assert.ok(row, spell.id + ' must be registered in the source coverage matrix');
    assert.ok(row.roles.includes('active'), spell.id + ' must retain its active role');
    if (row.completionEligible) {
      assert.equal(row.phaseStatus, 'in-scope', spell.id);
      continue;
    }
    // Already-built transfigured gems stay usable (phase in-scope) while
    // deferred from the completion denominator.
    assert.ok(['in-scope', 'deferred', 'user-deferred'].includes(row.phaseStatus), spell.id);
    assert.notEqual(row.completionStatus, 'in-scope', spell.id);
  }
});

for (const spell of spellSkills) {
  test(spell.id + ' 按 PoB 支持武器入口选技、换装、挂机和存档', () => {
    const definition = GEM_LEVEL_DATA[spell.id];
    const block = sourceBlock(definition);
    if (block) {
      if(!definition.minionGemId)assert.doesNotMatch(block, weaponRestrictions,spell.id+' PoB spell source restriction');
    }
    const s = createGame('scion', 682);
    s.level = 100;
    equipGemAttributes(s);
    for (const weaponType of Object.keys(WEAPON_TYPES)) {
      const item = generateItem(s, 1, 'normal', 'weapon', weaponType);
      item.sockets = socketLayoutWithMainLink(['白', '白']);
      equip(s, item);
      socketGem(s, item, spell.id);
      const result = perform(s, 'skill', {skillId:spell.id});
      const supported=spell.weapons.includes(weaponType);
      assert.equal(canUseSkill(spell, weaponType),supported,spell.id+' '+weaponType);
      assert.equal(result.ok,supported,weaponType+': '+result.message);
      if(supported){
        assert.equal(s.skillId,spell.id);
        assert.equal(socketInfo(s,getStats(s)).mainActive,true);
      }
    }
    const mainType=spell.weapons.find(type=>type!=='bow')||spell.weapons[0];
    const mainItem = generateItem(s,1,'normal','weapon',mainType);
    mainItem.sockets = socketLayoutWithMainLink(['白', '白']);
    equip(s, mainItem);
    const activeInstance = socketGem(s, mainItem, spell.id);
    assert.ok(perform(s, 'skill', {skillId:spell.id}).ok);
    const main=s.equipment.weapon;
    const compatibleOffhand=spell.weapons
      .map(type=>generateItem(s,1,'normal','weapon',type))
      .find(item=>compatibleHands(main,item));
    if(compatibleOffhand)equip(s,compatibleOffhand,'offhand');
    assert.equal(s.equipment.weapon.weaponType,mainType);
    if(compatibleOffhand)assert.equal(s.equipment.offhand.weaponType,compatibleOffhand.weaponType);
    assert.equal(skillWeaponReason(spell, s.equipment), '');
    if(OFFERING_SKILLS.has(spell.id))prepareOfferingAction(s,spell.id);
    else{
      s.playerHp = getStats(s).maxHp;
      s.mana = getStats(s).manaCap;
      // Vaal skills need a stored soul before they can cast at all.
      if (spell.id.startsWith('pob-vaal-')) gemRuntimeFor(s, activeInstance.id).storedUses = 1;
      s.running = true;
      advanceGame(s, STEP);
      Object.assign(s.enemy, {hp:1e7,maxHp:1e7,damage:0,interval:10});
      const actions = s.actionCount;
      advanceUntil(s, current => current.actionCount > actions,
        spell.id + ' should perform an equipped combat action');
      const nativeDamageType = spell.id === 'pob-exsanguinate' ? 'physical' : spell.id === 'pob-essence-drain' ? 'chaos' : null;
      if (nativeDamageType) assert.ok(s.enemy.ailments.some(ailment => ailment.kind === 'native-dot' && ailment.damageType === nativeDamageType && ailment.rate > 0),spell.id+' applies its typed PoB native DoT');
      if (spell.id === 'pob-exsanguinate') {
        for (let hit = 0; hit < 4; hit++) {
          s.playerHp = getStats(s).maxHp;
          gemRuntimeFor(s, activeInstance.id).actionTimer = getStats(s).interval;
          advanceGame(s, STEP);
        }
        const stacks = s.enemy.ailments.filter(ailment => ailment.kind === 'native-dot' && ailment.damageType === 'physical' && ailment.sourceActionId === spell.id);
        assert.equal(stacks.length, 3, 'Exsanguinate retains exactly three physical DoT stacks');
        assert.ok(stacks.every(ailment => ailment.repeatPolicy === 'stacking' && ailment.maxStacks === 3));
      }
    }
    if(OFFERING_SKILLS.has(spell.id)){
      const previous=s.allies.lastAutoAction?.at??-1;
      advanceUntil(s,current=>current.allies.lastAutoAction?.skillId===spell.id&&
        current.allies.lastAutoAction.at>previous,spell.id+' should auto-cast with an army and corpse');
      assert.ok(s.allies.corpsesConsumed>0);
      assert.equal(s.allies.offering.skillId,spell.id);
    }
    const restored = deserializeGame(serializeGame(s));
    assert.equal(restored.skillId, spell.id);
    assert.equal(restored.gemInstances[activeInstance.id]?.definitionId, spell.id);
    assert.ok(restored.equipment.weapon.sockets.gemIds.includes(activeInstance.id));
    if (spell.id === 'pob-exsanguinate' || spell.id === 'pob-essence-drain') {
      assert.ok(restored.enemy.ailments.some(ailment => ailment.kind === 'native-dot' && ailment.rate > 0),spell.id+' typed native DoT survives save/load');
    }
    assert.equal(socketInfo(restored, getStats(restored)).mainActive, true);
  });
}

test('普通法术可由持剑角色选用，武器无职业需求只看等级与三维', () => {
  const warrior = createGame('warrior', 683);
  assert.ok(perform(warrior, 'skill', {skillId:'fireball'}).ok);
  assert.equal(socketInfo(warrior, getStats(warrior)).mainActive, true);
  const witch = createGame('witch', 684);
  // 定版:武器没有职业需求,只有等级与三维需求;满足需求即可穿戴。
  for (const [s, type] of [[warrior,'wand'],[witch,'claw']]) {
    const item = generateItem(s, 1, 'normal', 'weapon', type);
    s.inventory.push(item);
    const result = perform(s, 'equip', {id:item.id});
    assert.equal(result.ok, true, result.message);
    assert.equal(s.equipment.weapon.id, item.id);
  }
});

test('共用武器检查继续遵守 PoB 特殊法术的明确主副手限制', () => {
  const energyBlade = intBlocks?.get('EnergyBlade');
  if (energyBlade) assert.match(energyBlade, /weaponTypes = \{\s*\["One Handed Sword"\] = true,\s*\["Thrusting One Handed Sword"\] = true,\s*\["Two Handed Sword"\] = true,/);
  const restricted = {...spellSkills[0], weapons:['sword']};
  const sword = {slot:'weapon',weaponType:'sword'};
  const claw = {slot:'weapon',weaponType:'claw'};
  assert.equal(canUseSkill(restricted, 'sword'), true);
  assert.equal(canUseSkill(restricted, 'claw'), false);
  assert.match(skillWeaponReason(restricted, {weapon:claw}), /主手武器不支持/);
  assert.match(skillWeaponReason(restricted, {weapon:sword,offhand:claw}), /副手武器不支持/);
  assert.equal(skillWeaponReason(restricted, {weapon:sword,offhand:sword}), '');
});

test('Cybil’s Paw 经影刺者正常穿戴和火球选择入口后，实战法术命中回复 15 生命', () => {
  const s = createGame('shadow', 685);
  s.level = 100;
  s.autoFlask = false;
  for (const slot of s.flasks) slot.mode = 'off';
  equipGemAttributes(s);
  const definition = POB_UNIQUES.find(entry => entry.english === "Cybil's Paw");
  const item = generateItem(s, 100, 'unique', 'weapon', definition.weaponType, definition.id);
  applyPobUnique(item, definition.id, () => 0);
  item.sockets ??= socketLayoutWithMainLink(['白', '白']);
  equip(s, item);
  socketGem(s, item, 'fireball');
  const selected = perform(s, 'skill', {skillId:'fireball'});
  assert.ok(selected.ok, selected.message);
  assert.equal(socketInfo(s, getStats(s)).mainActive, true);
  s.playerHp = getStats(s).maxHp;
  s.mana = getStats(s).manaCap;
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e7,maxHp:1e7,damage:0,interval:10});
  s.playerHp = 40;
  s.seed = 10000;
  const actions = s.actionCount;
  const regen = getStats(s).regen;
  const actionStartedAt = s.elapsed;
  advanceUntil(s, current => current.actionCount > actions,
    'the socketed Fireball should hit during automatic combat');
  assert.ok(Math.abs(s.playerHp - (40 + regen * (s.elapsed - actionStartedAt) + 15)) < 1e-8);
  assert.ok(s.lastHit.amount > 0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {POB_ACTIVE_GEMS} from '../src/data/pob-active-gem-catalog.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {WEAPON_TYPES} from '../src/core/class-rules.mjs';
import {POB_ACTIVE_ADAPTERS, POB_ACTIVE_DAMAGE_REGISTRY, pobActiveEncounter} from '../src/skills/pob-active-adapters.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const catalogById = new Map(POB_ACTIVE_GEMS.map(gem => [gem.id, gem]));
const expectedIds = [
  'pob-ice-nova', 'pob-ethereal-knives', 'pob-exsanguinate',
  'pob-essence-drain', 'pob-frost-bolt', 'pob-rolling-magma',
  'pob-spark', 'pob-unearth', 'pob-ice-nova-alt-y', 'pob-ice-spear',
  'pob-vaal-fireball', 'pob-vaal-ice-nova', 'pob-arc-alt-x', 'pob-ice-nova-alt-x', // pob-fire-trap discarded 2026-12-26
];

const expectedDirectHitCandidates = [
  'pob-ice-nova', 'pob-frost-bolt', 'pob-glacial-hammer', 'pob-double-strike-alt-x',
  'pob-ground-slam', 'pob-shock-nova', 'pob-ethereal-knives', 'pob-purifying-flame',
  'pob-wave-of-conviction', 'pob-lightning-strike', 'pob-frenzy', 'pob-rolling-magma',
  'pob-spark', 'pob-unearth', 'pob-ice-nova-alt-y', 'pob-ice-spear',
  'pob-vaal-fireball', 'pob-vaal-ice-nova',
];
const sourceTags = {
  attack: '攻击', spell: '法术', melee: '近战', area: '范围', projectile: '投射物', duration: '持续',
  fire: '火焰', cold: '冰霜', lightning: '闪电', chaos: '混沌', physical: '物理', chaining: '连锁', nova: '新星', vaal: '瓦尔',
};

function sourceBlock(source, effectId) {
  const file = resolve(root, 'PathOfBuilding-dev/src/Data', source);
  const text = readFileSync(file, 'utf8');
  const marker = 'skills["' + effectId + '"] = {';
  const start = text.indexOf(marker);
  assert.notEqual(start, -1, 'PoB 源缺少 ' + effectId + '：' + source);
  const next = text.indexOf('\nskills["', start + marker.length);
  return text.slice(start, next === -1 ? undefined : next);
}

function sourceSkillTypes(block) {
  const line = block.match(/^\s*skillTypes\s*=\s*\{([^\n]*)/m)?.[1];
  assert.ok(line, 'PoB 源定义必须包含 skillTypes');
  return [...line.matchAll(/SkillType\.([A-Za-z0-9_]+)\]\s*=\s*true/g)].map(match => match[1]);
}

function translatedTags(gem) {
  return [...new Set(gem.tags.map(tag => sourceTags[tag]).filter(Boolean))];
}

test('十五张主动技能卡与候选直击技能均接入可执行的分段规则', t => {
  assert.deepEqual(Object.keys(POB_ACTIVE_ADAPTERS).filter(id => id !== 'pob-fire-trap').sort(), expectedIds.sort());
  const ids = [...new Set([...expectedIds, ...expectedDirectHitCandidates])];
  for (const id of ids) {
    const gem = catalogById.get(id);
    const result = POB_ACTIVE_DAMAGE_REGISTRY[id].resolve({weapon:{physical:100}, weaponIntervalSeconds:1});
    assert.equal(result.effectId, gem.effectId);
    assert.ok(result.segments.some(segment => segment.hit > 0));
  }
  if (ids.some(id => !existsSync(resolve(root, 'PathOfBuilding-dev/src/Data', catalogById.get(id).source)))) {
    t.skip('local PoB source snapshot not present');
    return;
  }
  for (const id of ids) {
    const gem = catalogById.get(id);
    assert.deepEqual(sourceSkillTypes(sourceBlock(gem.source, gem.effectId)), gem.skillTypes);
  }
});

test('来源字段、等级来源、单体命中与说明完整且使用中文', () => {
  for (const [id, adapter] of Object.entries(POB_ACTIVE_ADAPTERS).filter(([id]) => id !== 'pob-fire-trap')) { // discarded 2026-12-26
    const gem = catalogById.get(id);
    assert.ok(gem, id + ' 必须存在于正式主动宝石目录');
    assert.equal(adapter.id, id);
    assert.equal(gem.category, 'active');
    assert.equal(adapter.name.trim().length > 0, true);
    assert.match(adapter.name, /^[\u3400-\u9fff]+$/, id + ' 名称须为中文');
    assert.match(adapter.description, /[\u3400-\u9fff]/, id + ' 描述须为中文');
    assert.doesNotMatch(adapter.description, /[A-Za-z]/, id + ' 描述不得混入英文说明');
    const tags = translatedTags(gem);
    for (const tag of tags) assert.ok(adapter.tags.includes(tag), id + ' ' + tag);
    if (gem.tags.includes('trap')) assert.ok(adapter.tags.includes('陷阱'));
    assert.deepEqual(adapter.allowedWeaponTypes, Object.keys(WEAPON_TYPES));
    assert.equal(adapter.pob.effectId, gem.effectId);
    assert.equal(adapter.pob.source, gem.source);
    assert.deepEqual(adapter.pob.skillTypes, gem.skillTypes);
    assert.equal(adapter.levelData.id, id);
    assert.equal(adapter.levelData.source, 'GEM_LEVEL_DATA（由 PoB 等级行导入）');
    assert.equal(adapter.levelData.status, GEM_LEVEL_DATA[id] ? 'runtime-imported' : 'source-audited');
    assert.equal(adapter.levelData.metadataId, GEM_LEVEL_DATA[id]?.metadataId ?? null);
    assert.ok(adapter.supportedSourceEffects.length > 0, id + ' 必须列明支持的来源效果');
    assert.ok(adapter.supportedSourceEffects.every(item => /[\u3400-\u9fff]/.test(item)));
    assert.ok(adapter.unsupportedMechanics.length > 0, id + ' 必须列明未支持机制');
    assert.ok(adapter.unsupportedMechanics.every(item => /[\u3400-\u9fff]/.test(item)));
    assert.ok(pobActiveEncounter(id).segments.every(s => s.hitParts[adapter.mechanics.hit.damageType] > 0));
    assert.equal(adapter.mechanics.hit.damageSource, 'gem-level-data');
  }
});

test('每条动作间隔与 PoB castTime 精确一致，且来源武器限制一致', t => {
  if (Object.values(POB_ACTIVE_ADAPTERS).some(adapter =>
    !existsSync(resolve(root, 'PathOfBuilding-dev/src/Data', adapter.pob.source)))) {
    t.skip('local PoB source snapshot not present');
    return;
  }
  for (const [id, adapter] of Object.entries(POB_ACTIVE_ADAPTERS)) {
    const block = sourceBlock(adapter.pob.source, adapter.pob.effectId);
    assert.deepEqual(adapter.pob.skillTypes, sourceSkillTypes(block), id + ' skillTypes 必须与本地 PoB 一致');
    const castTime = Number(block.match(/^\s*castTime\s*=\s*([\d.]+)/m)?.[1]);
    assert.ok(Number.isFinite(castTime) && castTime > 0, id + ' 来源必须有有效 castTime');
    assert.equal(adapter.actionInterval.seconds, castTime);
    assert.equal(adapter.actionInterval.source, 'PoB castTime');
    assert.deepEqual(adapter.allowedWeaponTypes, Object.keys(WEAPON_TYPES));
    assert.doesNotMatch(block, /^\s*weaponTypes\s*=/m, id + ' 来源不应有限制武器类型');
    assert.doesNotMatch(block, /SkillType\.(?:RequiresShield|DualWieldOnly|RequiresStaff|RequiresBow)/);
  }
});

test('熔岩之球分别结算首次落地和每次连锁弹跳', () => {
  const adapter = POB_ACTIVE_ADAPTERS['pob-rolling-magma'];
  assert.equal(adapter.pob.effectId, 'RollingMagma');
  assert.equal(adapter.actionInterval.seconds, 0.7);
  assert.equal(adapter.mechanics.hit.damageType, 'fire');
  assert.deepEqual(pobActiveEncounter(adapter.id).segments.map(s => s.part), ['projectile', 'bounce', 'bounce']);
  assert.match(adapter.supportedSourceEffects.join(' '), /火焰基础伤害等级行/);
  assert.match(adapter.supportedSourceEffects.join(' '), /number_of_chains/);
  assert.match(adapter.unsupportedMechanics.join(' '), /碰撞几何/);
});

test('既有命中与持续效果约束仍明确', () => {
  assert.match(POB_ACTIVE_ADAPTERS['pob-ice-nova'].unsupportedMechanics.join(' '), /半径/);
  assert.equal(pobActiveEncounter('pob-ethereal-knives').segments.length, 10);
  assert.equal(POB_ACTIVE_ADAPTERS['pob-exsanguinate'].mechanics.ailment.maxStacks, 3);
  assert.match(POB_ACTIVE_ADAPTERS['pob-exsanguinate'].unsupportedMechanics.join(' '), /连锁/);
  assert.match(POB_ACTIVE_ADAPTERS['pob-essence-drain'].unsupportedMechanics.join(' '), /生命回复/);
  assert.doesNotMatch(POB_ACTIVE_ADAPTERS['pob-essence-drain'].unsupportedMechanics.join(' '), /蔓延/);
  assert.match(POB_ACTIVE_ADAPTERS['pob-frost-bolt'].unsupportedMechanics.join(' '), /穿透后的条件增伤/);
});

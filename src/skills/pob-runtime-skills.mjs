import {WEAPON_TYPES} from '../core/class-rules.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {POB_ACTIVE_GEMS} from '../data/pob-active-gem-catalog.mjs';
import {POB_GEM_DEFINITIONS} from '../data/pob-gem-definitions.mjs';
import {pobGemRuntimeProfile} from './pob-gem-runtime-profile.mjs';
import {pobActiveSkillEffects} from './pob-active-damage.mjs';
export {POB_ACTIVE_DAMAGE_REGISTRY, POB_ACTIVE_DAMAGE_TESTS, pobActiveEncounter, pobActiveDamageProfile,
  pobActiveSkillEffects, pobActiveExposure, applyPobActiveDot, advancePobActiveDots} from './pob-active-damage.mjs';
import {POB_PERSISTENT_EFFECT_GEMS} from './pob-persistent-effect-rules.mjs';
import {effectiveGemPhaseStatus} from './gem-scope.mjs';

const definitions = new Map(POB_GEM_DEFINITIONS
  .filter(definition => effectiveGemPhaseStatus(definition) === 'in-scope' && definition.roles.includes('active'))
  .map(definition => [definition.id, definition]));
const skillCache = new Map();
const vaalProfileCache = new Map();
const localizedNames = new Map(POB_PERSISTENT_EFFECT_GEMS.map(entry => [entry.id, entry.name]));
localizedNames.set('pob-tempest-shield', '暴风之盾');

// Category tags drive settlement (totem/strike/slam/bow/projectile/chain
// folds in engine and unique systems), so every PoB gem tag and skill
// type with a category meaning must map here. Rain skills carry no
// Projectile type in PoB, only ProjectileNumber/Speed, but their
// segments are projectiles and projectile modifiers apply to them.
const localizedTypes = {
  Attack:'攻击', Melee:'近战', MeleeSingleTarget:'近战', Spell:'法术', Minion:'召唤',
  CreatesMinion:'召唤', Duration:'持续', DamageOverTime:'持续', Area:'范围',
  Projectile:'投射物', ProjectileNumber:'投射物', ProjectileSpeed:'投射物',
  Chaining:'连锁', Chains:'连锁', Fire:'火焰', Cold:'冰霜', Lightning:'闪电',
  Chaos:'混沌', Physical:'物理', Warcry:'战吼', Movement:'位移', Travel:'旅行', Mine:'地雷',
  Trap:'陷阱', Trapped:'陷阱', RemoteMined:'地雷', trap:'陷阱', mine:'地雷', banner:'旗帜',
  Totem:'图腾', SummonsTotem:'图腾', Brand:'烙印', Vaal:'瓦尔', Curse:'诅咒', Mark:'印记',
  Aura:'光环', Herald:'捷', Stance:'姿态', Triggered:'触发', Counterattack:'反击', Retaliation:'反击', Banner:'旗帜',
  Strike:'打击', Slam:'猛击', Bow:'弓', WandAttack:'法杖', Guard:'守卫', Link:'连接',
  Arcane:'奥术', Critical:'暴击', Golem:'魔像', Offering:'祭献', Hex:'咒术',
  Blessing:'祝福', Nova:'新星', Orb:'法球', RandomElement:'随机元素',
  curse:'诅咒', hex:'咒术', channelling:'引导', trigger:'触发', nova:'新星', orb:'法球',
  attack:'攻击', spell:'法术', projectile:'投射物', melee:'近战', area:'范围', duration:'持续',
  fire:'火焰', cold:'冰霜', lightning:'闪电', chaos:'混沌', physical:'物理', minion:'召唤',
  aura:'光环', herald:'捷', stance:'姿态', vaal:'瓦尔', movement:'位移', travel:'旅行',
  strike:'打击', slam:'猛击', bow:'弓', guard:'守卫', link:'连接', arcane:'奥术',
  critical:'暴击', golem:'魔像', mark:'印记', brand:'烙印', totem:'图腾', warcry:'战吼',
  chaining:'连锁', random_element:'随机元素',
};
const weaponTypes = {
  'One Handed Axe':'axe', 'Two Handed Axe':'axe',
  'One Handed Mace':'mace', 'Two Handed Mace':'mace',
  'One Handed Sword':'sword', 'Two Handed Sword':'sword',
  'Thrusting One Handed Sword':'sword', Claw:'claw', Dagger:'dagger', Bow:'bow',
  Wand:'wand', Staff:'staff', Sceptre:'sceptre',
};
const attackTags = new Set(['Attack']);
const minionTags = new Set(['Minion', 'CreatesMinion', 'Offering']);


function inferredTags(definition, source) {
  const tags = new Set();
  for (const tag of definition.tags) {
    if (localizedTypes[tag]) tags.add(localizedTypes[tag]);
  }
  for (const type of source.skillTypes) {
    if (localizedTypes[type]) tags.add(localizedTypes[type]);
  }
  if (source.skillTypes.some(type => attackTags.has(type))) tags.add('攻击');
  if (source.skillTypes.some(type => minionTags.has(type))) tags.add('召唤');
  return [...tags];
}

function inferredWeapons(definition, profile) {
  const mapped = profile.weaponTypes.status === 'present'
    ? profile.weaponTypes.values.map(type => weaponTypes[type]).filter(Boolean)
    : [];
  if (!mapped.length) return Object.keys(WEAPON_TYPES);
  return [...new Set(mapped)];
}

function definitionIcon(definition, tags) {
  if (tags.includes('火焰')) return 'flame';
  if (tags.includes('冰霜')) return 'snow';
  if (tags.includes('闪电')) return 'bolt';
  if (tags.includes('混沌')) return 'ghost';
  if (definition.attributeColors?.includes('red')) return 'axe';
  if (definition.attributeColors?.includes('green')) return 'bow';
  if (tags.includes('召唤')) return 'ghost';
  return 'spark';
}

function baseInterval(rows) {
  const timing = rows.sourceSkillDefinition.timing;
  const castTime = timing?.topLevel?.castTime;
  if (Number.isFinite(castTime) && castTime > 0) return castTime;
  const attackTime = timing?.topLevel?.attackTime;
  if (Number.isFinite(attackTime) && attackTime > 0) return attackTime;
  return 1;
}

function sourceEffects(definition, source, profile) {
  const effects = {
    damageBase:'pob-gem-level-rows',
    sourceBacked:true,
    sourceCosts:profile.costs,
    sourceReservation:profile.reservation,
    sourceCooldown:profile.timing?.cooldown,
    sourceDamage:profile.damage,
    sourceHitCounts:profile.hitCounts,
  };
  const stats = profile.stats.merged;
  const damageEffects = pobActiveSkillEffects(definition.id, profile);
  if (damageEffects) {
    if (source.skillTypes.includes('Vaal')) effects.vaal = true;
    if (stats.corpse_explosion_monster_life_permillage_fire) effects.virtualCorpseFirePerMilleStat = 'corpse_explosion_monster_life_permillage_fire';
    if (stats.base_skill_effect_duration) effects.durationStat = 'base_skill_effect_duration';
    if (definition.secondaryEffectId) effects.secondaryEffectId = definition.secondaryEffectId;
    return {...effects, ...damageEffects};
  }
  const repeatStats = Object.entries(stats).filter(([stat]) =>
    /(?:additional_hits|number_of_repeats|repeat_count)/.test(stat));
  const extraHits = repeatStats.reduce((sum, [, value]) => sum + Math.max(0, value), 0);
  const projectileCount = profile.hitCounts.projectiles.count;
  if (extraHits > 0) effects.repeat = 1 + extraHits;
  if (projectileCount.status === 'present') {
    effects.repeat = Math.max(1, projectileCount.value);
  }
  const chainCount = profile.hitCounts.chains.sourceValues.reduce((sum, row) => sum + Math.max(0, row.value), 0);
  const bounceCount = profile.hitCounts.bounces.sourceValues.reduce((sum, row) => sum + Math.max(0, row.value), 0);
  if (chainCount || bounceCount) {
    effects.repeat = (effects.repeat || 1) * (1 + chainCount + bounceCount);
  }
  const corpseStat = Object.keys(stats).find(stat => stat.includes('corpse_explosion_monster_life_permillage_fire'));
  if (corpseStat) effects.virtualCorpseFirePerMilleStat = corpseStat;
  const durationStat = Object.keys(stats).find(stat => stat === 'base_skill_effect_duration');
  if (durationStat) effects.durationStat = durationStat;
  if (source.skillTypes.includes('Vaal')) effects.vaal = true;
  if (source.skillTypes.includes('Attack') && profile.damage.hitRanges.length === 0) {
    effects.weaponDamage = true;
    const sourceFields = profile.sourceEvidence.sourceLevelRow.sourceFields ?? {};
    effects.weaponDamageMultiplier = sourceFields.damageEffectiveness ?? sourceFields.baseMultiplier ?? 1;
  }
  if (definition.secondaryEffectId) effects.secondaryEffectId = definition.secondaryEffectId;
  return effects;
}

/** Return normalized, source-backed Vaal use data for one gem level. */
export function pobRuntimeVaalProfile(id, level = 1) {
  const cacheKey = id + ':' + level;
  if (vaalProfileCache.has(cacheKey)) return vaalProfileCache.get(cacheKey);

  const profile = pobGemRuntimeProfile(id, {level});
  if (!profile || !profile.skillTypes.includes('Vaal')) {
    vaalProfileCache.set(cacheKey, null);
    return null;
  }

  const {soulCost, storedUses, soulPreventionDuration} = profile.vaal;
  if (soulCost.status !== 'present' || storedUses.status !== 'present' ||
      soulPreventionDuration.status !== 'present' ||
      !Number.isSafeInteger(soulCost.value) || soulCost.value < 1 ||
      !Number.isSafeInteger(storedUses.value) || storedUses.value < 1 ||
      !Number.isFinite(soulPreventionDuration.value) || soulPreventionDuration.value < 0) {
    throw new Error('PoB Vaal runtime profile is incomplete: ' + id + '.');
  }

  const result = Object.freeze({
    soulCost:soulCost.value,
    storedUseCapacity:storedUses.value,
    soulPreventionDuration:soulPreventionDuration.value,
  });
  vaalProfileCache.set(cacheKey, result);
  return result;
}

/** Return a cached, source-backed active-skill shell for an in-scope PoB gem. */
export function pobRuntimeSkill(id, options = {}) {
  const cacheKey = [id, options.level ?? 1, options.quality ?? 0, options.actorLevel ?? ''].join(':');
  if (skillCache.has(cacheKey)) return skillCache.get(cacheKey);
  const definition = definitions.get(id);
  const rows = GEM_LEVEL_DATA[id];
  if (!definition || !rows?.sourceSkillDefinition) return null;
  const source = rows.sourceSkillDefinition;
  const profile = pobGemRuntimeProfile(id, options);
  const catalog = POB_ACTIVE_GEMS.find(entry => entry.id === id);
  const tags = inferredTags(definition, source);
  const attack = source.skillTypes.includes('Attack');
  const melee = source.skillTypes.includes('Melee') || source.skillTypes.includes('MeleeSingleTarget');
  const actionType = attack ? melee ? '近战' : '远程' : '法术';
  const levelRequirement = rows.sourceLevelRows?.[0]?.levelRequirement ?? 1;
  const skill = {
    id:definition.id,
    name:catalog?.name ?? definition.name,
    description:catalog?.description ?? definition.name,
    type:actionType,
    power:1,
    interval:baseInterval(rows),
    unlockLevel:levelRequirement,
    icon:definitionIcon(definition, tags),
    tags,
    weapons:inferredWeapons(definition, profile),
    effects:sourceEffects(definition, source, profile),
    bonuses:{},
    pob:{effect:definition.effectId, metadataId:definition.metadataId, source:rows.source,
      skillTypes:[...source.skillTypes], sourceBacked:true,
      requirements:structuredClone(rows.sourceGem.requirements),
      sourceLevelRequirements:[...rows.requirements],
      sourceFields:structuredClone(profile.sourceEvidence.sourceLevelRow.sourceFields ?? {}),
      phaseStatus:effectiveGemPhaseStatus(definition),
    },
  };
  skillCache.set(cacheKey, skill);
  return skill;
}

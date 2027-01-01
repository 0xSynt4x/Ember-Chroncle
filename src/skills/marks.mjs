import {AILMENT_RULES,createAilmentModel,applyAilment,advanceAilments,validateAilments} from '../combat/ailment-rules.mjs';
import {monsterModEffects} from '../combat/monster-mods.mjs';

// Impale (穿刺) and Withered (枯萎) only. The invented mark kinds
// (破甲/灼烧/易碎/衰弱 and the mark-gem 枯萎) were removed with their
// mechanic gems; impale chance now comes solely from passives/gear
// (stats.impaleChance) and Withered from minion/player sources below.
const model=createAilmentModel({wither:{...AILMENT_RULES.wither,enabled:true}});
export function witherPower(e,effectPct=0){
  const minion=e?.minionWither;
  const cap=e?.isBoss?AILMENT_RULES.wither.bossStacks:AILMENT_RULES.wither.maxStacks;
  // Player-inflicted Withered (Eternal Suffering / Unholy Might) uses the
  // original values: 6% increased chaos damage taken per stack, cap 15.
  const player=e?.playerWither;
  const playerPower=player?.remaining>0?Math.min(15,player.stacks)*.06:0;
  return ((minion?.strength||0)*Math.min(cap,minion?.stacks||0)+playerPower)
    *(1+effectPct);
}
// witherDurationPct ("Withered you Inflict expires X% slower", already
// converted to a duration multiplier in passive-line-effects) stretches
// every player-inflicted Withered application.
export function applyPlayerWither(e,duration=2,stats){
  if(!e)return 0;
  const current=e.playerWither?.remaining>0?e.playerWither.stacks:0;
  e.playerWither={stacks:Math.min(15,current+1),
    remaining:duration*Math.max(0,1+(stats?.witherDurationPct||0)+monsterModEffects(e).witherDurationPct)};
  return e.playerWither.stacks;
}
const puncture = AILMENT_RULES.puncture;
// The Impaler (3.19): 4 additional impales (5 layers total), and impaled
// enemies cannot be impaled again for 4 seconds.
const impalerLock = 4;
const impalerLayers = 5;
const hasEffectiveImpale = enemy => enemy?.impales?.some(layer => layer?.hits > 0 && layer?.remaining > 0) === true;

export function impaleStats(s, stats, targetWasImpaled = hasEffectiveImpale(s.enemy)) {
  const effect = (stats.impaleEffect || 0) + (targetWasImpaled ? 0 : stats.impaleEffectNonImpaled || 0)
    // Entropic Devastation: increased effect of impales inflicted with spells.
    + (stats.skillTags?.includes('法术') ? stats.impaleEffectSpellPct || 0 : 0);
  return {
    chance:Math.min(1, stats.impaleChance || 0),
    strength:puncture.strength * (1 + effect),
    hits:puncture.hits + (stats.impaleExtraHits || 0),
    duration:puncture.duration * (1 + (stats.impaleDurationPct || 0))
      * (1 - (stats.impaleDurationLessPct || 0)),
    layers:stats.theImpaler ? impalerLayers : 1,
  };
}

// Only the physical share of the original, pre-mitigation hit can be stored.
// Consume earlier layers first so a new impale can never trigger itself.
// Minion hits pass their own chance/physicalShare (Rotten Claws); the
// stored layers then also trigger on the player's physical hits, as in
// the original (impale is a debuff on the enemy, not per-attacker).
export function impaleHit(s, rolledAmount, stats, rng, options = {}) {
  const enemy = s.enemy;
  const physical = stats.damageParts?.physical;
  if (!enemy || !(rolledAmount > 0)) return 0;
  if (options.physicalShare === undefined && !(physical > 0)) return 0;
  const targetWasImpaled = hasEffectiveImpale(enemy);
  let bonus = 0;
  if (enemy.impales?.length) {
    for (const layer of enemy.impales) {
      bonus += layer.damage;
      layer.hits--;
    }
    // Woespike: chance on melee hit for the strongest impale to last
    // for one additional hit (rolled before expiry filtering, so an
    // impale on its last hit can be extended).
    if (options.melee && stats.impaleStrongestExtraHitChance
        && rng() < stats.impaleStrongestExtraHitChance) {
      const strongest = enemy.impales.reduce((a, b) => b.damage > a.damage ? b : a);
      strongest.hits++;
    }
    enemy.impales = enemy.impales.filter(layer => layer.hits > 0);
  }
  if (enemy.impaleLock > 0) return bonus;
  if (options.chance === undefined && !stats.impaleChance) return bonus;
  const base = impaleStats(s, stats, targetWasImpaled);
  const chance = options.chance ?? base.chance;
  const {strength, hits, duration, layers} = base;
  if (rng() >= chance) return bonus;
  const total = Object.values(stats.damageParts || {}).reduce((sum, part) => sum + part, 0);
  const share = options.physicalShare ?? (total > 0 ? physical / total : 0);
  const damage = rolledAmount * share * strength;
  enemy.impales ??= [];
  for (let i = 0; i < layers; i++) enemy.impales.push({damage, hits, remaining:duration});
  if (stats.theImpaler) enemy.impaleLock = impalerLock;
  return bonus;
}

export function applyMinionWither(e,chance,rng,duration){
  if(!e||!(chance>0))return false;
  const target={ailments:e.minionWither?[e.minionWither]:[]};
  if(!applyAilment(target,'wither',model,{boss:!!e.isBoss,random:rng,chance,
    duration:(duration??model.wither.duration)*Math.max(0,1+monsterModEffects(e).witherDurationPct)}))return false;
  if(target.ailments[0])e.minionWither=target.ailments[0];
  else delete e.minionWither;
  return true;
}
export function ageImpaleWither(e,dt,stats){
  if (e.impaleLock > 0) e.impaleLock = Math.max(0, e.impaleLock - dt);
  if (e.impales?.length) {
    for (const layer of e.impales) layer.remaining -= dt;
    e.impales = e.impales.filter(layer => layer.remaining > 0);
  }
  // Blackflame: withered does not expire on enemies ignited by you.
  const witherHeld = stats?.witherNoExpireOnIgnited
    && e.ailments?.some(a => a.kind === 'ignite' && a.remaining > 0 && a.rate > 0);
  if(e.playerWither&&!witherHeld){
    e.playerWither.remaining-=dt;
    if(e.playerWither.remaining<=0)delete e.playerWither;
  }
  if(e.minionWither&&!witherHeld){
    const target={ailments:[e.minionWither]};
    e.minionWither=advanceAilments(target,dt)[0];
    if(!e.minionWither)delete e.minionWither;
  }
}
export function validateImpaleWither(s){
  const layers = s.enemy?.impales;
  const lock = s.enemy?.impaleLock;
  // The main tree adds at most one hit and 50% duration. Each qualifying hit
  // can store five layers even if the player changes talents mid-encounter.
  const maxHits = puncture.hits + 6; // tree +1, Woespike extra hits
  if (lock !== undefined && (!Number.isFinite(lock) || lock < 0 || lock > impalerLock)) throw Error('穿刺冷却记录无效。');
  if (layers !== undefined && (!Array.isArray(layers) || layers.length > maxHits * impalerLayers || layers.some(layer =>
    !layer || !Number.isInteger(layer.hits) || layer.hits < 1 || layer.hits > maxHits ||
    !Number.isFinite(layer.remaining) || layer.remaining <= 0 || layer.remaining > puncture.duration * 1.5 ||
    !Number.isFinite(layer.damage) || layer.damage <= 0 || layer.damage > 1e9
  ))) throw Error('穿刺层数或伤害记录无效。');
  const minionWither=s.enemy?.minionWither,witheringRule=model.wither;
  const validMinionWither=minionWither===undefined||validateAilments([minionWither])&&
    minionWither.kind==='wither'&&minionWither.strength===witheringRule.strength&&
    minionWither.remaining<=witheringRule.duration&&
    minionWither.stacks<=(s.enemy.isBoss?witheringRule.bossStacks:witheringRule.maxStacks);
  const pw=s.enemy?.playerWither;
  const validPlayerWither=pw===undefined||(Number.isInteger(pw.stacks)&&pw.stacks>=1&&pw.stacks<=15&&
    Number.isFinite(pw.remaining)&&pw.remaining>0&&pw.remaining<=10);
  if(!validMinionWither||!validPlayerWither)throw Error('穿刺或枯萎记录无效。');
}

// --- Impale on the player (Readiness avoidance) ---
// Enemy sources supply their impale chance through monsterModEffects
// (impaleChance); layers mirror the enemy-side rules: each stores 10%
// of the physical hit and adds it to the next physical hits, 5 hits
// over 8 seconds. Avoidance rolls once per application.
export function inflictPlayerImpale(s, stats, physicalDamage, chance, rng) {
  if (stats.impaleImmune) return false;
  if (!(physicalDamage > 0) || !(chance > 0)) return false;
  if (rng() >= Math.min(1, chance)) return false;
  const avoidance = Math.min(1, Math.max(0, stats.impaleAvoidance || 0));
  if (avoidance > 0 && rng() < avoidance) return false;
  s.playerImpales ??= [];
  s.playerImpales.push({damage: physicalDamage * puncture.strength,
    hits: puncture.hits, remaining: puncture.duration});
  return true;
}
// Stored impale damage added to an incoming physical hit; consumes one
// hit from every live layer, like the enemy-side impaleHit.
export function consumePlayerImpales(s) {
  if (!s.playerImpales?.length) return 0;
  let bonus = 0;
  for (const layer of s.playerImpales) {
    if (layer.remaining > 0 && layer.hits > 0) {
      bonus += layer.damage;
      layer.hits--;
    }
  }
  s.playerImpales = s.playerImpales.filter(layer => layer.hits > 0 && layer.remaining > 0);
  return bonus;
}
export function agePlayerImpales(s, dt) {
  if (!s.playerImpales?.length) return;
  for (const layer of s.playerImpales) layer.remaining -= dt;
  s.playerImpales = s.playerImpales.filter(layer => layer.hits > 0 && layer.remaining > 0);
}

import {regionElement, suppressionFraction} from './defense.mjs';
import {loseResources} from './survival.mjs';

// Timers use combat seconds. Empowered hits roll once per incoming hit.
// Ignite applies its full rate for four combat seconds, paid continuously by ticks.
// A weaker ignite does not replace or refresh a stronger one.
// PoB Modules/Data.lua defines bleeding as 70% of physical attack damage
// per second for five seconds. The idle player is stationary in combat.
const durations = {ignite:4, freeze:1, chill:2, shock:2};
const maxDuration = 1e7;
const byElement = {fire:['ignite'], cold:['freeze', 'chill'], lightning:['shock']};
const labels = {ignite:'点燃', freeze:'冰冻', chill:'冰缓', shock:'感电'};
const specificDurationStats = {ignite:'igniteDurationTakenPct', freeze:'freezeDurationTakenPct', chill:'chillDurationTakenPct', shock:'shockDurationTakenPct'};
const effectLimits = {chill:.3, shock:.5};
export const newPlayerAilments = () => ({ignite:0, rate:0, freeze:0, chill:0, chillEffect:0, shock:0, bleeds:[]});
// Empowered (3.19 map pool) settles through stats.enemyAilmentChance.
const hasEmpoweredMap = (s,stats) => (stats?.enemyAilmentChance||0)>0;
const probability = (value, name) => {
  if (!Number.isFinite(value) || value < 0) throw Error(`角色${name}无效。`);
  // PoE chance modifiers add together. Once the total reaches certainty,
  // further avoidance or ailment chance has no additional effect.
  return Math.min(1, value);
};
const roll = random => {
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) throw Error('随机数无效。');
  return value;
};

function playerAilmentDuration(stats, key, element) {
  const values = [stats.ailmentDurationTakenPct ?? 0];
  if (['fire','cold','lightning'].includes(element)) values.push(stats.elementalAilmentDurationTakenPct ?? 0);
  if (specificDurationStats[key]) values.push(stats[specificDurationStats[key]] ?? 0);
  if (values.some(value => !Number.isFinite(value))) throw Error('角色异常持续时间修正无效。');
  const taken = values.reduce((sum, value) => sum + value, 0);
  let duration = (key === 'bleed' ? 5 : durations[key]) * Math.max(0, 1 + taken);
  // Solipsism: 2% reduced duration of elemental ailments per 15 intelligence.
  if (stats.solipsism && ['fire','cold','lightning'].includes(element))
    duration *= Math.max(0, 1 - .02 * Math.floor((stats.intelligence || 0) / 15));
  // Lethe Shade: 100% more duration of ailments on you.
  if (stats.letheShade) duration *= 2;
  // "X% reduced Bleed Duration on you" passive.
  if (key === 'bleed')
    duration *= Math.max(0, 1 - Math.min(1, stats.bleedDurationOnYouLessPct || 0));
  return duration;
}

// Empowered map ailments start at 20%. PoB applies on-self increased/reduced
// effect before rounding to whole percentage points and imposing each cap.
export function playerAilmentEffect(stats, key, state) {
  if (!Object.hasOwn(effectLimits, key)) throw Error('角色异常状态效果类型无效。');
  const taken = stats[key + 'EffectTakenPct'] ?? 0;
  if (!Number.isFinite(taken)) throw Error('角色异常状态效果修正无效。');
  // Auxium stores the threshold-based chill effect at infliction;
  // other chills use the empowered-map 20% base.
  const base = key === 'chill' && state?.chill > 0 && state.chillEffect > 0
    ? state.chillEffect * 100 : 20;
  const effect = Math.min(effectLimits[key], Math.floor(base * Math.max(0, 1 + taken) + 1e-9) / 100);
  // Winterweave: the effect of chill on you is reversed (action speed
  // penalty becomes a bonus; engine applies 1 - effect).
  return key === 'chill' && stats.chillReversed ? -effect : effect;
}

export function playerAilmentText(state = {}) {
  const text = Object.keys(labels).filter(key => state[key] > 0)
    .map(key => `${labels[key]} ${state[key].toFixed(2)} 秒`);
  const bleeds = state.bleeds ?? [];
  if (bleeds.length) text.push(`流血 ${Math.max(...bleeds.map(bleed => bleed.remaining)).toFixed(2)} 秒`);
  return text.join(' · ');
}

export function enemyCritMultiplier(stats) {
  if (stats.noExtraCritDamageTaken) return 1;
  return 1 + stats.enemyCritExtra * Math.max(0, 1 - stats.reducedExtraCritDamageTaken);
}

export function inflictPlayerAilment(s, stats, raw, suppressed, random,
    {forceChance = false, crit = false} = {}) {
  const chance = probability(stats.enemyAilmentChance, '异常状态几率');
  if (!Number.isFinite(raw)) throw Error('敌人命中伤害无效。');
  if (raw <= 0) return;
  const element = regionElement(s);
  const ailments = byElement[element];
  if (!ailments) throw Error('地图元素无效。');
  // "+X% chance to be Shocked/Ignited/..." (Font of Thunder, Sunspite,
  // Mokou's Embrace) adds its own infliction chance on enemy hits, even
  // outside empowered maps.
  const pastTense = {ignite:'Ignited', freeze:'Frozen', chill:'Chilled', shock:'Shocked'};
  const chanceToBe = key => probability(
    stats['chanceToBe' + pastTense[key]] ?? 0, '被异常状态几率');
  // Solerai's Radiance: blinded enemies cannot inflict damaging ailments
  // (ignite / bleed here; chill/freeze/shock are non-damaging).
  const blindedNoDamaging = stats.blindedEnemyNoDamagingAilments &&
    s.enemy?.blindUntil > s.elapsed;
  const empowered = hasEmpoweredMap(s,stats);
  // forceChance: Sign of the Sin Eater already rolled the ailment
  // against the ally; it lands on the player instead (immunity and
  // avoidance below still apply).
  if (!forceChance && !empowered && !ailments.some(key => chanceToBe(key) > 0)) return;
  if (!forceChance && empowered && chance === 0 && !ailments.some(key => chanceToBe(key) > 0)) return;
  const spell = raw * .25 * (suppressed ? 1 - suppressionFraction(stats) : 1);
  if (!Number.isFinite(spell)) throw Error('异常状态伤害无效。');
  if (spell <= 0) return;
  const state = s.playerAilments;
  for (const key of ailments) {
    if (blindedNoDamaging && key === 'ignite') continue;
    const keyChance = forceChance ? 1 : Math.min(1, (empowered ? chance : 0) + chanceToBe(key));
    if (keyChance === 0 || roll(() => random(s)) >= keyChance) continue;
    // Immunity (Cannot be Chilled / Unaffected by Ignite / ...).
    if (stats[key + 'Immune'] > 0) continue;
    const elementalAvoidance = probability(stats.elementalAilmentAvoidance, '元素异常避免几率');
    const specificAvoidance = probability(stats[key + 'Avoidance'], `${labels[key]}避免几率`);
    // Elemental and ailment-specific avoidance add together, capped at certainty.
    const critAvoidance = crit
      ? probability(stats.avoidAilmentsFromCritChance, '避免暴击异常几率') : 0;
    const avoidance = Math.min(1, elementalAvoidance + specificAvoidance + critAvoidance);
    if (avoidance === 1 || (avoidance > 0 && roll(() => random(s)) < avoidance)) continue;
    // Fire Attunement / Hibernator / Capacitor: cannot be re-ailmented if
    // ailmented recently (4 seconds).
    const cannotKey={ignite:'cannotIgnitedIfRecently',freeze:'cannotFrozenIfRecently',shock:'cannotShockedIfRecently'}[key];
    if(cannotKey&&stats[cannotKey]&&s.elapsed-(s.recent?.['player'+key]??-Infinity)<4)continue;
    // Shackles of the Wretched: cannot be re-ailmented for N seconds
    // after being ailmented.
    const reapplySeconds={ignite:stats.cannotReapplyIgnitedSeconds,
      freeze:stats.cannotReapplyFrozenSeconds,
      chill:stats.cannotReapplyChilledSeconds,
      shock:stats.cannotReapplyShockedSeconds}[key];
    if(reapplySeconds&&s.elapsed-(s.recent?.['player'+key]??-Infinity)<reapplySeconds)continue;
    // Wrapped in Flame: cannot be Chilled while Burning.
    if(key==='chill'&&stats.cannotChillWhileBurning&&state.ignite>0)continue;
    // "Ignited enemies cannot Ignite you" passive.
    if(key==='ignite'&&stats.ignitedEnemiesCannotIgniteYou
      &&s.enemy?.ailments?.some(a=>a.kind==='ignite'&&a.remaining>0&&a.rate>0))continue;
    let duration = playerAilmentDuration(stats, key, element);
    if (duration === 0) continue;
    // Auxium: chill effect and freeze duration are based on 100% of
    // Energy Shield instead of life. Original formulas: chill effect
    // E = 1/2 * (cold damage / threshold)^0.4 (min 5%, cap 30%);
    // freeze lasts 60ms per 1% of threshold dealt, discarded under
    // 0.3s, capped at 3s. Duration modifiers still apply on top.
    if (stats.auxiumEsThresholdPct > 0 && element === 'cold'
        && (key === 'chill' || key === 'freeze')) {
      const threshold = (stats.barrierMax || 0) * stats.auxiumEsThresholdPct;
      if (!(threshold > 0)) continue;
      const fraction = spell / threshold;
      if (key === 'chill') {
        const effect = Math.min(.3, .5 * Math.pow(fraction, .4));
        if (effect < .05) continue;
        state.chillEffect = effect;
      } else {
        const base = Math.min(3, .06 * fraction * 100);
        if (base < .3) continue;
        duration = base * Math.max(0, 1
          + (stats.ailmentDurationTakenPct ?? 0)
          + (stats.elementalAilmentDurationTakenPct ?? 0)
          + (stats.freezeDurationTakenPct ?? 0));
        if (duration === 0) continue;
      }
    }
    if (key === 'ignite') {
      const rate = spell * .9;
      if (rate < state.rate) continue;
      state.rate = rate;
    }
    state[key] = duration;
    if(s.recent)s.recent['player'+key]=s.elapsed;
  }
}

export function inflictPlayerBleeding(s, stats, physical, random) {
  const chance = probability(stats.bleedOnAttackHitChance ?? 0, '受攻击流血几率');
  const avoidance = probability(stats.bleedAvoidance ?? 0, '避免流血几率');
  if (!Number.isFinite(physical) || physical < 0) throw Error('敌人物理攻击伤害无效。');
  if (stats.blindedEnemyNoDamagingAilments && s.enemy?.blindUntil > s.elapsed) return;
  // "Bleeding enemies cannot inflict Bleeding on you" passive.
  if (stats.bleedingEnemiesCannotBleedYou
    && s.enemy?.ailments?.some(a => a.kind === 'bleed' && a.remaining > 0 && a.rate > 0)) return;
  if (stats.bleedImmune > 0 || chance === 0 || avoidance === 1 || physical === 0) return;
  if (roll(() => random(s)) >= chance) return;
  if (avoidance > 0 && roll(() => random(s)) < avoidance) return;
  const duration = playerAilmentDuration(stats, 'bleed', 'physical');
  const rate = physical * .7;
  if (duration) s.playerAilments.bleeds.push({rate, remaining:duration});
}

function validateBleeds(bleeds) {
  if (!Array.isArray(bleeds) || bleeds.some(bleed => !bleed || typeof bleed !== 'object' ||
      Array.isArray(bleed) || Object.keys(bleed).length !== 2 ||
      !Number.isFinite(bleed.rate) || bleed.rate <= 0 || bleed.rate > 1e7 ||
      !Number.isFinite(bleed.remaining) || bleed.remaining <= 0 || bleed.remaining > maxDuration)) {
    throw Error('角色流血记录无效。');
  }
}

export function tickPlayerAilments(s, stats, dt) {
  if (!Number.isFinite(dt) || dt < 0) throw Error('异常状态计时无效。');
  const state = s.playerAilments;
  if (!state || typeof state !== 'object' || Array.isArray(state)) throw Error('角色异常状态记录无效。');
  state.chillEffect ??= 0; // pre-Auxium saves/fixtures
  if (!Number.isFinite(state.chillEffect) || state.chillEffect < 0
      || state.chillEffect > .3) throw Error('角色冰缓效果无效。');
  validateBleeds(state.bleeds);
  if (Object.keys(durations).some(key => !Number.isFinite(state[key]) || state[key] < 0 || state[key] > maxDuration) ||
      !Number.isFinite(state.rate) || state.rate < 0 || (state.ignite > 0) !== (state.rate > 0) ||
      !Number.isFinite(stats.fireResistance) || !Number.isFinite(stats.lessDamageTaken) ||
      !Number.isFinite(stats.damageTakenFromDotPct)) {
    throw Error('角色异常状态计时或减伤数值无效。');
  }
  const damageTakenFromDot = Math.max(0, 1 + stats.damageTakenFromDotPct) * (stats.clusterDamageTakenMoreFactor || 1) * Math.max(0, 1 - (stats.damageTakenFromDotLessPct || 0));
  if(stats.cannotChillWhileBurning&&state.ignite>0)state.chill=0;
  for(const key of Object.keys(durations))
    if(stats[key+'Immune']>0)state[key]=0;
  if(!state.chill)state.chillEffect=0;
  if(!state.ignite)state.rate=0;
  // Lethe Shade: 50% less damage over time taken if it started in the past second.
  const takingDot = state.ignite > 0 || state.bleeds.length > 0;
  if (takingDot && s.letheDotSince === undefined) s.letheDotSince = s.elapsed;
  if (!takingDot) delete s.letheDotSince;
  const letheFactor = stats.letheShade && takingDot && s.elapsed - s.letheDotSince < 1 ? .5 : 1;
  const lessDamageTakenFromDot = Math.max(0, 1 - stats.lessDamageTaken) * letheFactor;
  if (state.ignite > 0) {
    const raw = state.rate * Math.min(dt, state.ignite);
    if (!Number.isFinite(raw)) throw Error('点燃伤害无效。');
    const mitigated = Math.max(0, raw * (1 - stats.fireResistance) * damageTakenFromDot * lessDamageTakenFromDot
      * Math.max(0, 1 - (stats.elementalDotDamageTakenLessPct || 0)));
    loseResources(s, stats, mitigated);
    Object.assign(s.lastWound, {kind:'ignite', raw, mitigated});
  }
  if (stats.bleedImmune > 0) {
    state.bleeds = [];
  }
  if (state.bleeds.length && s.playerHp > 0) {
    const reduction = stats.physicalReduction ?? 0;
    if (!Number.isFinite(reduction)) throw Error('角色流血减伤数值无效。');
    // Every application retains its own expiry. Only the strongest active
    // bleed deals damage, including when it expires part-way through a tick.
    const times = [...new Set([0, dt, ...state.bleeds.map(bleed => Math.min(dt, bleed.remaining))])].sort((a,b) => a-b);
    let raw = 0;
    for (let index = 1; index < times.length; index++) {
      const rate = state.bleeds.filter(bleed => bleed.remaining > times[index-1])
        .reduce((strongest, bleed) => Math.max(strongest, bleed.rate), 0);
      raw += rate * (times[index] - times[index-1]);
    }
    if (!Number.isFinite(raw)) throw Error('流血伤害无效。');
    // Apep's Supremacy: bleeding damage is taken as chaos, so chaos
    // resistance replaces physical reduction for the bleed tick.
    const bleedReduction = stats.bleedDamageTakenAsChaos
      ? Math.min(1, stats.chaosImmune ? 1 : stats.chaosResistance ?? 0)
      : Math.min(.9, Math.max(0, reduction));
    const mitigated = raw * (1 - bleedReduction) * damageTakenFromDot * lessDamageTakenFromDot
      * Math.max(0, 1 - (stats.physicalDotDamageTakenLessPct || 0));
    loseResources(s, stats, mitigated);
    Object.assign(s.lastWound, {kind:'bleed', raw, mitigated});
  }
  const expireFactor = 1 + Math.max(0, stats.debuffExpireFasterPct || 0);
  state.bleeds = state.bleeds.map(bleed => ({...bleed, remaining:bleed.remaining-dt*expireFactor})).filter(bleed => bleed.remaining > 0);
  for (const key of Object.keys(durations)) state[key] = Math.max(0, state[key] - dt*expireFactor);

  if (!state.ignite) state.rate = 0;
}

export function validatePlayerAilments(s) {
  const state = s.playerAilments;
  if (!state || typeof state !== 'object' || Array.isArray(state) || Object.keys(state).length !== 7 ||
      !Number.isFinite(state.rate) || state.rate < 0 || state.rate > 1e7 ||
      (state.ignite > 0) !== (state.rate > 0)) throw Error('角色异常状态记录无效。');
  if (!Number.isFinite(state.chillEffect) || state.chillEffect < 0
      || state.chillEffect > .3) throw Error('角色冰缓效果无效。');
  validateBleeds(state.bleeds);
  if (s.recovery && state.bleeds.length) throw Error('角色流血来源无效。');
  // Ailments also come from item lines (chance to be ailmented,
  // reflected ailments, self-ignite/chill on hit taken), not only
  // empowered maps, so any ailment timer is a valid save state.
  for (const key of Object.keys(durations)) {
    const value = state[key];
    if (!Number.isFinite(value) || value < 0 || value > maxDuration) {
      throw Error('角色异常状态或来源无效。');
    }
  }
}

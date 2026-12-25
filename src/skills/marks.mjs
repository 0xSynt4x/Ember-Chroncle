import {AILMENT_RULES,createAilmentModel,applyAilment,advanceAilments,validateAilments} from '../combat/ailment-rules.mjs';

export const MARKS=[
 ['puncture','穿刺','选用后提高物理命中的穿刺几率。每层记录触发时的物理伤害，后续物理命中逐次附加。',.55],
 ['armorBreak','破甲','每层降低敌人 8% 的现有物理减伤，与碎甲相乘。',.75],
 ['burn','灼烧','每秒造成触发直击基础值 10% 的火焰伤害，可与点燃共存。',.8],
 ['brittle','易碎','每层使敌人受到的后续直击伤害提高 5%。',.45],
 ['weaken','衰弱','每层使敌人造成的伤害降低 5%。',.6],
 ['wither','枯萎','每层使敌人受到的混沌伤害提高 5%，包括中毒与腐蚀地面。',.7]
].map(([id,name,desc,chance])=>({...AILMENT_RULES[id],id,name,desc,chance,enabled:true}));
const model=createAilmentModel(Object.fromEntries(MARKS.map(x=>[x.id,x])));
export const validMark=id=>id==='off'||id==='puncture';
export function markPower(e,id){
  const a=e?.marks?.find(mark=>mark.kind===id);
  if(id!=='wither')return a?.kind===id?a.strength*a.stacks:0;
  const marked=a?.kind===id?a:null,minion=e?.minionWither;
  const stacks=(marked?.stacks||0)+(minion?.stacks||0);
  const cap=e?.isBoss?AILMENT_RULES.wither.bossStacks:AILMENT_RULES.wither.maxStacks;
  // Player-inflicted Withered (Eternal Suffering / Unholy Might) uses the
  // original values: 6% increased chaos damage taken per stack, cap 15.
  const player=e?.playerWither;
  const playerPower=player?.remaining>0?Math.min(15,player.stacks)*.06:0;
  return Math.max(marked?.strength||0,minion?.strength||0)*Math.min(cap,stacks)+playerPower;
}
export function applyPlayerWither(e,duration=2){
  if(!e)return 0;
  const current=e.playerWither?.remaining>0?e.playerWither.stacks:0;
  e.playerWither={stacks:Math.min(15,current+1),remaining:duration};
  return e.playerWither.stacks;
}
const puncture = MARKS.find(mark => mark.id === 'puncture');
const impalerLock = 5;
const impalerLayers = 6;
const hasEffectiveImpale = enemy => enemy?.impales?.some(layer => layer?.hits > 0 && layer?.remaining > 0) === true;

export function impaleStats(s, stats, targetWasImpaled = hasEffectiveImpale(s.enemy)) {
  const effect = (stats.impaleEffect || 0) + (targetWasImpaled ? 0 : stats.impaleEffectNonImpaled || 0);
  return {
    chance:Math.min(1, (s.mark === 'puncture' ? puncture.chance : 0) + (stats.impaleChance || 0)),
    strength:puncture.strength * (1 + effect),
    hits:puncture.hits + (stats.impaleExtraHits || 0),
    duration:puncture.duration * (1 + (stats.impaleDurationPct || 0)),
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
    enemy.impales = enemy.impales.filter(layer => layer.hits > 0);
  }
  if (enemy.impaleLock > 0) return bonus;
  if (options.chance === undefined && s.mark !== 'puncture' && !stats.impaleChance) return bonus;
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

export function markHit(s,base,stats,support,rng,sourceIds=[]){
  const e=s.enemy;
  for(const kind of new Set(sourceIds)){
    if(!model[kind]||kind==='puncture'||kind==='burn'&&(support.elementalFocus||support.brutality||support.voidManip))continue;
    const target={ailments:e.marks??=[]};
    if(applyAilment(target,kind,model,{boss:e.isBoss,random:rng})){
      e.marks=target.ailments;
      const a=e.marks.find(mark=>mark.kind===kind);a.inherited=false;
      a.rate=kind==='burn'?base*a.strength*(1+stats.dotPct+(support.increased?.dot||0))*(support.dotMore||1)*(support.ailmentMore||1):0;
    }
  }
}
export function applyMinionWither(e,chance,rng,duration){
  if(!e||!(chance>0))return false;
  const target={ailments:e.minionWither?[e.minionWither]:[]};
  if(!applyAilment(target,'wither',model,{boss:!!e.isBoss,random:rng,chance,
    ...(duration?{duration}:{})}))return false;
  if(target.ailments[0])e.minionWither=target.ailments[0];
  else delete e.minionWither;
  return true;
}
export function ageMarks(e,dt){
  if (e.impaleLock > 0) e.impaleLock = Math.max(0, e.impaleLock - dt);
  if (e.impales?.length) {
    for (const layer of e.impales) layer.remaining -= dt;
    e.impales = e.impales.filter(layer => layer.remaining > 0);
  }
  if(e.playerWither){
    e.playerWither.remaining-=dt;
    if(e.playerWither.remaining<=0)delete e.playerWither;
  }
  if(e.minionWither){
    const target={ailments:[e.minionWither]};
    e.minionWither=advanceAilments(target,dt)[0];
    if(!e.minionWither)delete e.minionWither;
  }
  if(!e.marks?.length)return;
  e.marks=advanceAilments({ailments:e.marks},dt);
}
const area=s=>JSON.stringify([s.zoneId,s.riftTier,s.activeMap?.item?.id,s.expedition?.run?.floor]);
export function carryMark(s){
  const a=s.enemy?.marks?.[0];
  s.markCarry=a&&!a.inherited?{area:area(s),mark:{...a,remaining:Math.min(2,a.remaining),stacks:1,inherited:true}}:null;
}
export function inheritMark(s){
  if(s.markCarry&&s.markCarry.area===area(s))s.enemy.marks=[s.markCarry.mark];
  s.markCarry=null;
}
export function validateMarks(s){
  const layers = s.enemy?.impales;
  const lock = s.enemy?.impaleLock;
  // The main tree adds at most one hit and 50% duration. Each qualifying hit
  // can store six layers even if the player changes talents mid-encounter.
  const maxHits = puncture.hits + 1;
  if (lock !== undefined && (!Number.isFinite(lock) || lock < 0 || lock > impalerLock)) throw Error('穿刺冷却记录无效。');
  if (layers !== undefined && (!Array.isArray(layers) || layers.length > maxHits * impalerLayers || layers.some(layer =>
    !layer || !Number.isInteger(layer.hits) || layer.hits < 1 || layer.hits > maxHits ||
    !Number.isFinite(layer.remaining) || layer.remaining <= 0 || layer.remaining > puncture.duration * 1.5 ||
    !Number.isFinite(layer.damage) || layer.damage <= 0 || layer.damage > 1e9
  ))) throw Error('穿刺层数或伤害记录无效。');
  const valid=(a,boss)=>{
    const rule=model[a?.kind];
    if(!rule||a.kind==='puncture'||(a.kind!=='burn'&&a.rate!==0))return false;
    return validateAilments([a])&&a.strength===rule.strength&&a.remaining<=rule.duration&&a.stacks<=(boss?rule.bossStacks:rule.maxStacks)&&typeof a.inherited==='boolean'&&(!a.inherited||a.stacks===1&&a.remaining<=2)&&Number.isFinite(a.rate)&&a.rate>=0&&a.rate<=1e9;
  };
  const data=s.enemy?.marks,c=s.markCarry;
  const minionWither=s.enemy?.minionWither,witheringRule=model.wither;
  const validMinionWither=minionWither===undefined||validateAilments([minionWither])&&
    minionWither.kind==='wither'&&minionWither.strength===witheringRule.strength&&
    minionWither.remaining<=witheringRule.duration&&
    minionWither.stacks<=(s.enemy.isBoss?witheringRule.bossStacks:witheringRule.maxStacks);
  const pw=s.enemy?.playerWither;
  const validPlayerWither=pw===undefined||(Number.isInteger(pw.stacks)&&pw.stacks>=1&&pw.stacks<=15&&
    Number.isFinite(pw.remaining)&&pw.remaining>0&&pw.remaining<=10);
  if(!validMark(s.mark)||!validMinionWither||!validPlayerWither||data!==undefined&&(!Array.isArray(data)||data.length>MARKS.length-1||new Set(data.map(a=>a?.kind)).size!==data.length||data.some(a=>!valid(a,s.enemy.isBoss)))||c!==null&&(s.enemy||typeof c?.area!=='string'||c.area.length>256||!valid(c.mark,false)||!c.mark.inherited))throw Error('异常刻印记录无效。');
}

// --- Impale on the player (Readiness avoidance) ---
// Enemy sources supply their impale chance through monsterModEffects
// (impaleChance); layers mirror the enemy-side rules: each stores 10%
// of the physical hit and adds it to the next physical hits, 5 hits
// over 8 seconds. Avoidance rolls once per application.
export function inflictPlayerImpale(s, stats, physicalDamage, chance, rng) {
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

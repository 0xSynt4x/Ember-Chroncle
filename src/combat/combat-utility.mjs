import {baseDefinition} from '../items/item-bases.mjs';
import {gearStats} from '../items/equipment-stats.mjs';
import {calculateAilmentRates, convertHit, igniteBaseDuration} from './conversion.mjs';
import {strike} from './defense.mjs';
import {paymentPool,paySkillCost} from './survival.mjs';
import {mapBonuses} from '../core/systems.mjs';
import {rageEvent} from './rage.mjs';
import {rollBleedingHitCharge,rollChargeEvent} from './charges.mjs';

// PoB 3.29, Data/Bases/tincture.lua. Use the midpoint of variable implicits
// for the fixed, level-unlocked choices on the skills page.
export const TINCTURES = [
  {id:'prismatic', name:'棱彩酊剂', level:18, interval:.7, cooldown:8, stats:{elementalDamagePct:.85}},
  {id:'rosethorn', name:'玫瑰刺酊剂', level:18, interval:.7, cooldown:8, stats:{critChancePct:1.25}},
  {id:'ironwood', name:'铁木酊剂', level:18, interval:.9, cooldown:10, stats:{stunThresholdReduction:.4, stunDuration:.2}},
  {id:'ashbark', name:'灰树皮酊剂', level:32, interval:.6, cooldown:7, stats:{igniteChance:.25, ignitePct:.75}},
  {id:'poisonberry', name:'毒莓酊剂', level:45, interval:.7, cooldown:6, stats:{poisonChance:.2, poisonPct:.75}},
  {id:'bloodSap', name:'血树液酊剂', level:45, interval:.7, cooldown:6, stats:{bleedChance:.2, bleedPct:.75}},
];

// Data/Skills/act_str.lua, gem levels 1–20: character level, mana cost,
// attack damage multiplier, radius in decimetres (additional radius for Eviscerate).
export const RETALIATIONS = [
  {id:'crushingFist', name:'粉碎之拳', level:4, cooldown:4, speed:.7, levels:[
    [4,8,10.039,20], [6,8,10.461,20], [9,9,10.9,21], [12,9,11.358,21], [16,9,11.835,22],
    [20,10,12.332,22], [24,10,12.85,23], [28,10,13.39,23], [32,11,13.952,23], [36,11,14.538,24],
    [40,12,15.149,24], [44,12,15.785,25], [48,12,16.448,25], [52,13,17.139,25], [55,13,17.859,26],
    [58,13,18.609,26], [61,14,19.391,27], [64,14,20.205,27], [67,14,21.054,28], [70,14,21.938,28],
  ]},
  {id:'eviscerate', name:'剔骨', level:16, cooldown:3, speed:1, levels:[
    [16,7,6.745,0], [20,7,6.994,0], [24,7,7.253,0], [28,7,7.521,1], [31,8,7.8,1],
    [34,8,8.088,1], [37,8,8.387,1], [40,8,8.698,1], [43,8,9.02,2], [46,8,9.353,2],
    [49,9,9.699,2], [52,9,10.058,2], [55,9,10.43,3], [58,9,10.816,3], [60,9,11.217,3],
    [62,10,11.632,3], [64,10,12.062,3], [66,10,12.508,4], [68,10,12.971,4], [70,10,13.451,4],
  ]},
];

const tinctures = new Map(TINCTURES.map(item => [item.id, item]));
const retaliations = new Map(RETALIATIONS.map(item => [item.id, item]));
const attack = {tags:['攻击','近战','范围']};
const melee = weapon => !!weapon?.weaponType && !['wand','bow'].includes(weapon.weaponType);

export function newUtility() {
  return {
    tincture:'off', active:false, burn:0, burnProgress:0, tinctureCooldown:0, uses:0,
    retaliation:'off', hits:0, window:0, castRemaining:0, cooldown:0, casts:0, damage:0,
  };
}

export function resetUtility(s) {
  const {tincture, retaliation, uses, casts, damage} = s.utility;
  s.utility = {...newUtility(), tincture, retaliation, uses, casts, damage};
}

function stopTincture(u, r) {
  u.tinctureCooldown = tinctures.get(u.tincture).cooldown / (1 + (r.tinctureCooldownRecovery ?? 0));
  u.active = false;
  u.burn = u.burnProgress = 0;
}

export function chooseUtility(s, action, id, r) {
  const u = s.utility;
  const group = action === 'tincture' ? tinctures : action === 'retaliation' ? retaliations : null;
  const item = group?.get(id);
  if (!group || (!item && id !== 'off')) return {ok:false, message:'酊剂或反击技能选择无效。'};
  if (item && s.level < item.level) return {ok:false, message:`${item.name}需要角色达到 ${item.level} 级。`};
  if (u[action] !== id) {
    if (action === 'tincture' && u.active) stopTincture(u, r);
    if (action === 'retaliation') u.hits = u.window = u.castRemaining = 0;
    u[action] = id;
  }
  const label = action === 'tincture' ? '酊剂' : '反击';
  return {ok:true, message:item ? `已设置自动使用${item.name}。` : `已关闭自动${label}。`};
}

function recoverMana(s, r, ratio) {
  if (ratio) s.mana = Math.min(r.manaCap, s.mana + r.maxMana * ratio);
}

export function utilityKill(s, r) {
  if (s.utility.active) recoverMana(s, r, r.tinctureManaOnKill);
}

function burnInterval(item, r) {
  return item.interval / Math.max(.01, 1 - (r.tinctureBurnReduction ?? 0));
}

function tickTincture(s, r, dt, random) {
  const u = s.utility;
  dt -= u.tinctureCooldown;
  u.tinctureCooldown = Math.max(0, -dt);
  const item = tinctures.get(u.tincture);
  if (dt <= 0 || !item) return false;
  const pool = r.bloodsoakedBlade ? 'playerHp' : 'mana';
  const floor = r.bloodsoakedBlade ? 1 : 0;
  if (!melee(s.equipment.weapon) || s[pool] <= floor) {
    if (!u.active) return false;
    stopTincture(u, r);
    return true;
  }
  const activated = !u.active;
  if (activated) {
    if (!s.enemy) return false;
    u.active = true;
    u.uses++;
    recoverMana(s, r, r.tinctureManaOnUse);
  }
  const interval = burnInterval(item, r);
  const drain = (r.bloodsoakedBlade ? r.fullLife : r.maxMana) * .01;
  // A burn stack acquired partway through this tick only drains for its remainder.
  while (dt > 1e-10) {
    const step = Math.min(dt, (1 - u.burnProgress) * interval);
    s[pool] = Math.max(floor, s[pool] - u.burn * drain * step);
    dt -= step;
    if (s[pool] <= floor) {
      stopTincture(u, r);
      return true;
    }
    u.burnProgress += step / interval;
    if (u.burnProgress >= 1 - 1e-10) {
      u.burnProgress = 0;
      if (!r.tinctureAvoidBurn || random(s) >= r.tinctureAvoidBurn) u.burn++;
    }
  }
  return activated;
}

function addTincture(stats, item, r) {
  const effect = 1 + (r.tinctureEffectPct ?? 0);
  for (const [key,value] of Object.entries(item.stats)) stats[key] = (stats[key] ?? 0) + value * effect;
}

export function applyUtilityStats(s, r, skill) {
  const u = s.utility;
  if (!u) return;
  // Snapshot generic increases before the main skill's tags, spell bonuses and
  // linked supports are added. Retaliation has its own attack and gem scaling.
  if (u.retaliation !== 'off') {
    r.retaliationBase = {damagePct:r.damagePct, critChancePct:r.critChancePct, critMulti:r.critMulti};
  }
  if (!u.active || !melee(s.equipment.weapon) || !skill.tags.includes('攻击')) return;
  addTincture(r, tinctures.get(u.tincture), r);
}

function requirement(s, r, id) {
  if (r.ancestralBond) return '先祖魂约禁止亲自造成伤害';
  const weapon = baseDefinition(s.equipment.weapon);
  if (id === 'eviscerate') {
    if (!['sword','axe'].includes(weapon?.weaponType) || weapon.twoHanded || baseDefinition(s.equipment.offhand)?.type !== 'Shield') {
      return '需要单手剑或斧和盾牌';
    }
  } else if (weapon && !melee(weapon)) return '需要近战武器或空手';
  return '';
}

export function retaliationInfo(s, r) {
  const gem = retaliations.get(s.utility.retaliation);
  if (!gem) return null;
  const index = gem.levels.findLastIndex(([level]) => s.level >= level);
  const [,mana,multiplier,radius] = gem.levels[index];
  const eviscerate = gem.id === 'eviscerate';
  const rate = r.weaponRate ?? (s.equipment.weapon ? gearStats(s.equipment.weapon).speed : 1);
  return {
    gem, level:index+1, multiplier, hits:eviscerate ? 2 : 1, requirement:requirement(s, r, gem.id),
    radius:((eviscerate ? 28 : 0) + radius) * Math.sqrt(1 + (r.retaliationAreaPct ?? 0)) / 10,
    cost:Math.max(1, Math.round(mana * (1 - Math.min(.75, r.manaDiscount)) / (1 + r.manaCostEfficiency))),
    castTime:1 / (gem.speed * rate * (1 + r.attackSpeed + (r.retaliationSpeed ?? 0)) * (1 + r.actionSpeedPct)),
    cooldown:gem.cooldown / (1 + (r.globalCooldownRecovery ?? 0) + (r.retaliationCooldownRecovery ?? 0)),
    window:2 * (1 + (r.retaliationDurationPct ?? 0)),
  };
}

export function utilityHit(s, r, blocked) {
  const u = s.utility;
  if (u.retaliation === 'off' || s.playerHp <= 0 || requirement(s, r, u.retaliation)) return;
  if (r.arsenalOfVengeance) {
    if (++u.hits < 6) return;
  } else if (!blocked) return;
  u.hits = 0;
  u.window = 2 * (1 + (r.retaliationDurationPct ?? 0));
}

function retaliationDamage(s, r, info) {
  const hand = s.equipment.weapon && gearStats(s.equipment.weapon);
  const stats = {...r, ...r.retaliationBase};
  // The main skill may be a spell. In that case gearStats hasn't yet added the
  // weapon's local elemental damage, and the active tincture is attack-only.
  if (!r.weaponRate && hand) {
    for (const [key,value] of Object.entries(hand.weapon)) {
      if (key.startsWith('attack')) stats[key] = (stats[key] ?? 0) + value;
    }
  }
  if (s.utility.active && melee(s.equipment.weapon)) {
    const item = tinctures.get(s.utility.tincture);
    if (!r.weaponRate || item.id === 'rosethorn') addTincture(stats, item, r);
  }
  const generic = stats.damagePct + (r.retaliationDamagePct ?? 0);
  const mean = key => ((stats[key+'Min'] ?? 0) + (stats[key+'Max'] ?? 0)) / 2;
  const spread = key => ((stats[key+'Max'] ?? 0) - (stats[key+'Min'] ?? 0)) / 2;
  const added = type => (mean(type.toLowerCase()) + mean('attack'+type)) * info.multiplier;
  const {parts, basePackets} = convertHit({
    physicalBase:((hand?.weapon.damage ?? 3) + stats.attackDamage + mean('attack')) * info.multiplier,
    physicalSpread:((hand?.weapon.physicalSpread ?? 0) + spread('attack')) * info.multiplier,
    lightningSpread:(spread('lightning') + spread('attackLightning')) * info.multiplier,
    fireBase:added('Fire'), coldBase:added('Cold'), lightningBase:added('Lightning'), chaosBase:added('Chaos'),
    skill:attack, result:stats, globalIncrease:1 + generic + r.attackPct + r.meleePct + r.areaPct + r.strength * .002,
  });
  const hit = Object.values(parts).reduce((sum, value) => sum + value, 0);
  if (!(hit > 0)) return null;
  const rates = calculateAilmentRates({packets:basePackets, skill:attack, result:stats, genericIncrease:generic});
  const critChance = r.noCrit ? 0 : Math.min(.6, (hand?.crit ?? 0) * (1 + stats.critChancePct));
  const scale = (1 - mapBonuses(s).lessDamage) * (r.bloodSacrifice ? 1.35 : 1);
  return {hit, parts, rates, critChance, stats, scale};
}

function retaliationHit(s, r, info, random, recordDamage, ailmentAge) {
  const u = s.utility, enemy = s.enemy;
  const damage = retaliationDamage(s, r, info);
  if (!damage) return;
  const {hit, parts, rates, critChance, stats, scale} = damage;
  const eviscerate = info.gem.id === 'eviscerate';
  for (let i = 0; i < info.hits && enemy.hp > 0; i++) {
    const crit = critChance > 0 && random(s) < critChance;
    const amount = hit * scale * (1 + (r.rageAttackMore ?? 0)) * (crit ? stats.critMulti : 1);
    const lost = Math.min(enemy.hp, strike(s, enemy, amount, parts, null, r));
    if (!(lost > 0)) continue;
    rollBleedingHitCharge(s.charges, enemy, r, () => random(s), ailmentAge);
    rageEvent(s, r, 'retaliation');
    s.recent.hitEnemy = s.elapsed;
    if (crit) s.recent.crit = s.elapsed;
    enemy.hp -= lost;
    u.damage += lost;
    recordDamage(enemy, 'trigger', lost);
    if (!enemy.hp) {
      enemy.triggerKill = true;
      break;
    }
    const threshold = Math.max(.1, 1 - stats.stunThresholdReduction - (r.retaliationStunThresholdReduction ?? 0));
    const chance = 2 * lost / (enemy.maxHp * threshold);
    if (chance >= .2 && random(s) < chance) {
      let duration = .35 * (1 + stats.stunDuration + (r.retaliationStunDuration ?? 0));
      if (stats.doubleStunDurationChance > 0 && random(s) < Math.min(1, stats.doubleStunDurationChance)) duration *= 2;
      if (duration > 0) {
        enemy.stun = Math.max(enemy.stun ?? 0, duration);
        s.recent.stunEnemy = s.elapsed;
        rollChargeEvent(s.charges, 'stun', r, () => random(s));
        rollChargeEvent(s.charges, 'meleeStun', r, () => random(s));
      }
    }
    const ailmentScale = scale * (eviscerate ? 1 : .4) * (crit ? (r.perfectAgony ? stats.critMulti : 1.5) : 1);
    for (const [kind, seconds] of [['bleed',5], ['poison',2], ['ignite',igniteBaseDuration(stats)]]) {
      const guaranteed = (kind === 'bleed' && eviscerate) || (kind === 'ignite' && crit);
      const chance = stats[kind+'Chance'];
      if (!rates[kind] || (!guaranteed && (!chance || random(s) >= chance))) continue;
      const faster = 1 + stats[kind+'Faster'];
      const rate = rates[kind] * ailmentScale * (kind === 'bleed' && r.crimsonDance ? .5 : 1) * faster;
      const elementalDuration = kind === 'ignite' ? stats.elementalAilmentDurationPct : 0;
      const remaining = seconds * (1 + stats[kind+'DurationPct'] + elementalDuration) / faster;
      if (!(rate > 0 && remaining > 0)) continue;
      enemy.ailments ??= [];
      enemy.ailments.push({kind, rate, remaining});
      if (kind === 'ignite') rollChargeEvent(s.charges, 'attackIgnite', r, () => random(s));
    }
  }
}

function tickRetaliation(s, r, dt, random, recordDamage, frozen) {
  const u = s.utility;
  const window = u.window, delay = u.cooldown;
  u.window = Math.max(0, window - dt);
  u.cooldown = Math.max(0, delay - dt);
  if (u.retaliation === 'off') return false;
  if (!r.arsenalOfVengeance) u.hits = 0;
  if (requirement(s, r, u.retaliation)) {
    u.hits = u.window = u.castRemaining = 0;
    return false;
  }
  // A freeze still lets the retaliation window and cooldown expire, but it
  // pauses an in-flight cast and prevents a new one from starting.
  if (frozen) return false;
  if (!s.enemy || (!u.castRemaining && (s.stunTimer > 0 || delay >= dt || window <= delay))) return false;
  const info = retaliationInfo(s, r);
  if (!u.castRemaining) {
    if ((r.voraciousFlame || r.roilingTempest) && !retaliationDamage(s, r, info)) return false;
    const sacrifice = r.bloodSacrifice ? r.maxHp * .02 : 0;
    const pool = paymentPool(s, {...r, manaCost:info.cost}, true);
    if (!pool || s.playerHp <= sacrifice) return false;
    s.playerHp -= sacrifice;
    paySkillCost(s, {...r, manaCost:info.cost}, pool);
    s.recent.retaliation = s.elapsed;
    u.castRemaining = info.castTime;
    u.window = 0;
  }
  const remaining = u.castRemaining - (dt - delay);
  u.castRemaining = Math.max(0, remaining);
  if (remaining <= 0) {
    u.casts++;
    u.cooldown = Math.max(0, info.cooldown + remaining);
    retaliationHit(s, r, info, random, recordDamage, dt);
  }
  return true;
}

export function tickUtility(s, r, dt, random, recordDamage, frozen = false) {
  const u = s.utility;
  if (u.tincture === 'off' && u.retaliation === 'off' && !u.tinctureCooldown && !u.cooldown) {
    return {busy:false, changed:false};
  }
  const busy = tickRetaliation(s, r, dt, random, recordDamage, frozen);
  const changed = tickTincture(s, r, dt, random);
  return {changed, busy};
}

export function restoreUtility(s) {
  const u = s.utility;
  const valid = (value, max) => Number.isFinite(value) && value >= 0 && value <= max;
  const counter = value => Number.isSafeInteger(value) && value >= 0;
  const item = tinctures.get(u?.tincture), gem = retaliations.get(u?.retaliation);
  if (!u || (u.tincture !== 'off' && (!item || s.level < item.level)) ||
      (u.retaliation !== 'off' && (!gem || s.level < gem.level)) ||
      typeof u.active !== 'boolean' || !counter(u.uses) || !counter(u.burn) ||
      !valid(u.burnProgress,1) || u.burnProgress === 1 || !valid(u.tinctureCooldown,10) ||
      (u.active && (!item || !u.uses || u.tinctureCooldown)) || (!u.active && (u.burn || u.burnProgress)) ||
      (!u.uses && u.tinctureCooldown) || !counter(u.hits) || u.hits > 5 || !counter(u.casts) ||
      !valid(u.window,4) || !valid(u.castRemaining,4) || !valid(u.cooldown,4) ||
      !valid(u.damage,Number.MAX_VALUE) || (!u.casts && (u.damage || u.cooldown)) ||
      (!gem && (u.window || u.castRemaining || u.hits)) || (u.castRemaining && u.cooldown)) {
    throw Error('酊剂或反击技能记录无效。');
  }
}

const effectNames = {
  elementalDamagePct:'元素伤害', critChancePct:'暴击率', stunThresholdReduction:'降低敌人晕眩门槛',
  stunDuration:'晕眩时间', igniteChance:'点燃几率', ignitePct:'点燃伤害', poisonChance:'中毒几率',
  poisonPct:'中毒伤害', bleedChance:'流血几率', bleedPct:'流血伤害',
};
const seconds = value => `${Number(value.toFixed(2))} 秒`;
const percent = value => `${Number((100*value).toFixed(2))}%`;

function tinctureText(s, r, item) {
  const u = s.utility;
  if (!item) return '自动涂抹一种酊剂，强化近战武器攻击。切换酊剂共用冷却。';
  const bonuses = {};
  addTincture(bonuses, item, r);
  const effects = Object.entries(bonuses).map(([key, value]) => `${effectNames[key]} +${percent(value)}`);
  const burn = r.bloodsoakedBlade ? '流血创伤' : '魔力灼烧';
  const pool = r.bloodsoakedBlade ? '生命' : '魔力';
  const floor = r.bloodsoakedBlade ? 1 : 0;
  let status = '等待战斗';
  if (u.tinctureCooldown) status = `冷却 ${seconds(u.tinctureCooldown)}`;
  else if (!melee(s.equipment.weapon)) status = '需要近战武器';
  else if (u.active) status = `${burn} ${u.burn} 层 · 每秒消耗 ${u.burn}% 最大${pool}`;
  else if ((r.bloodsoakedBlade ? s.playerHp : s.mana) <= floor) status = `等待${pool}恢复`;
  const interval = seconds(burnInterval(item, r));
  const cooldown = seconds(item.cooldown / (1 + (r.tinctureCooldownRecovery ?? 0)));
  return `${status} · 已使用 ${u.uses} 次\n${effects.join(' · ')}\n每 ${interval} 施加一层${burn}，每层每秒消耗 1% 最大${pool}。${pool}剩 ${floor} 点时停用，冷却 ${cooldown}。`;
}

function retaliationText(s, r, info) {
  const u = s.utility;
  const trigger = r.arsenalOfVengeance ? `每被命中 6 次可用 · ${u.hits}/6` : '格挡时可用';
  if (!info) return `${trigger}。粉碎之拳重击单个区域，剔骨需要单手剑或斧和盾牌。`;
  const status = [];
  if (info.requirement) status.push(info.requirement);
  else {
    status.push(trigger);
    if (u.castRemaining) status.push(`施放中 ${seconds(u.castRemaining)}`);
    if (u.cooldown) status.push(`冷却 ${seconds(u.cooldown)}`);
    if (u.window) {
      status.push(`可用 ${seconds(u.window)}`);
      if (!paymentPool(s, {...r, manaCost:info.cost}, true)) status.push('等待魔力');
    }
  }
  const attack = info.hits === 2 ? '近身两波均命中，必定造成流血' : '异常状态伤害额外降低 60%';
  return `${status.join(' · ')}\n${info.level} 级 · ${info.cost} 魔力 · 施放 ${seconds(info.castTime)} · 冷却 ${seconds(info.cooldown)} · 可用时间 ${seconds(info.window)}\n每击 ${percent(info.multiplier)} 武器伤害 · 半径 ${Number(info.radius.toFixed(2))} 米 · ${attack}\n已反击 ${u.casts} 次 · 累计直击伤害 ${Math.round(u.damage)}`;
}

function utilityContent(s, r) {
  const item = tinctures.get(s.utility.tincture);
  const info = retaliationInfo(s, r);
  return {
    title:`武器酊剂与反击 · ${item?.name ?? '无酊剂'} · ${info?.gem.name ?? '无反击'}`,
    tincture:tinctureText(s, r, item),
    retaliation:retaliationText(s, r, info),
  };
}

const choices = {tincture:TINCTURES, retaliation:RETALIATIONS};
const off = {id:'off', name:'关闭', level:1};

export function utilityView(s, r) {
  const content = utilityContent(s, r);
  const groups = Object.entries(choices).map(([action, options]) => {
    const label = action === 'tincture' ? '武器酊剂' : '自动反击';
    const buttons = [off, ...options].map(({id, name, level}) => {
      const selected = s.utility[action] === id;
      const locked = s.level < level;
      return `<button type="button" class="btn small${selected ? ' primary' : ''}" data-action="${action}" data-id="${id}" aria-pressed="${selected}"${locked ? ' disabled' : ''}>${name}${locked ? ` · ${level} 级解锁` : ''}</button>`;
    }).join('');
    return `<div role="group" aria-label="${label}" style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0">${buttons}</div>
      <div data-utility="${action}" style="white-space:pre-line;font-variant-numeric:tabular-nums">${content[action]}</div>`;
  }).join('');
  return `<details class="guide" id="utility-panel" style="min-width:0;overflow-wrap:anywhere">
    <summary data-utility="title" style="cursor:pointer;color:var(--gold)">${content.title}</summary>${groups}
  </details>`;
}

export function updateUtilityView(s, r) {
  const panel = document.getElementById('utility-panel');
  if (!panel) return;
  const content = utilityContent(s, r);
  for (const field of panel.querySelectorAll('[data-utility]')) {
    const text = content[field.dataset.utility];
    if (text !== field.textContent) field.textContent = text;
  }
  for (const button of panel.querySelectorAll('button:disabled')) {
    const item = choices[button.dataset.action].find(option => option.id === button.dataset.id);
    if (item && s.level >= item.level) {
      button.disabled = false;
      button.textContent = item.name;
    }
  }
}

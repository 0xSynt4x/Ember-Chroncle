import {POB_PERSISTENT_EFFECT_GEMS, resolvePobPersistentAuraGem} from '../skills/pob-persistent-effect-rules.mjs';
import {gemRequirements} from '../skills/gem-levels.mjs';
import {equippedGemGroups} from '../skills/gem-loadout.mjs';
import {gemLevelCap, gemXpForLevel} from '../skills/gem-instances.mjs';
import {RATIO_STATS, STAT_NAMES} from '../core/data.mjs';
import {gemDisplayModel} from './gem-display.mjs';

const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const num=value=>new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2}).format(value);

function installedPersistentGems(state) {
  const supported = new Set(POB_PERSISTENT_EFFECT_GEMS.map(gem => gem.id));
  return equippedGemGroups(state).flatMap(group => group.persistent
    .filter(member => member.instance && supported.has(member.definition?.id))
    .map(member => ({...member, group})));
}

function effectsText(source, status, definition) {
  if (status.mine) {
    const mine = status.mine;
    const projectiles = mine.projectiles ? ' · 投射物 ' + mine.projectiles : '';
    return '已投放 ' + status.mineCount + ' 枚 · 每枚保留 ' + status.costPerMine + ' · 引爆 ' + num(mine.detonationDelay) + ' 秒' + projectiles;
  }
  if (status.stance) {
    const blood = status.stance === 'blood';
    const label = blood ? '血姿态' : '沙姿态';
    const bonus = definition.id === 'pob-blood-and-sand'
      ? (blood ? '近战范围伤害提高 ' + num(source.stats.bloodMeleeAreaDamage * 100) : '近战范围扩大 ' + num(source.stats.sandMeleeAreaSize * 100))
      : (blood ? '敌人物理击中承伤提高 ' + num(source.stats.bloodPhysicalHitTaken * 100) : '自身击中承伤降低 ' + num(-source.stats.sandHitTaken * 100));
    return label + ' · ' + bonus + '% · 切换冷却 ' + num(status.stanceCooldown) + ' 秒';
  }
  if (definition.id === 'pob-petrified-blood') return '防止半血以下 ' + num(source.stats.preventedBelowHalf * 100) + '% 的击中生命损失，其中 ' + num(source.stats.delayedLifeLossPct * 100) + '% 在 4 秒内扣除';
  if (definition.id === 'pob-arctic-armour') return '静止时物理击中减伤 ' + num(-source.stats.arcticPhysicalHitTaken * 100) + '% · 火焰击中减伤 ' + num(-source.stats.arcticFireHitTaken * 100) + '%';
  return Object.entries(source.stats).map(([key,value]) =>
    (STAT_NAMES[key]||key)+' '+(value>=0?'+':'')+(RATIO_STATS.includes(key)?num(value*100)+'%':num(value)))
    .join(' · ') || '当前等级没有已接入的数值效果';
}

function reservationText(source) {
  if (source.reservation.manaPct) return num(source.reservation.manaPct*100)+'% 最大资源';
  if (source.reservation.manaFlat) return num(source.reservation.manaFlat)+' 固定资源';
  return '等级表为 0';
}

function reservationButtons(instanceId, pool) {
  return ['mana','life','none'].map(option => {
    const selected = pool === option;
    const label = {mana:'魔力保留', life:'生命保留', none:'停用'}[option];
    return '<button type="button" class="btn small '+(selected?'primary':'')+'" data-action="gem-reservation" data-instance-id="'+esc(instanceId)+'" data-pool="'+option+'" aria-pressed="'+selected+'">'+label+'</button>';
  }).join('');
}

function persistentCard(state, stats, member) {
  const {definition, instance, qualityBonus} = member;
  const status = stats.persistentSkillStatus?.[instance.id] || {
    id:definition.id, instanceId:instance.id, active:false, pool:state.gemRuntime?.[instance.id]?.reservationPool||'mana', level:instance.level,
  };
  const quality = instance.quality + qualityBonus;
  const source = resolvePobPersistentAuraGem(definition.id, status.level||instance.level, quality);
  const required = gemRequirements(definition.id, status.level||instance.level, stats);
  const trainingCap = gemLevelCap(definition.id);
  const progress = instance.level===trainingCap
    ? '已达升级上限'
    : num(instance.xp)+' / '+num(gemXpForLevel(instance.level))+' 经验';
  const stateLabel = status.active
    ? '生效中 · 保留 '+num(status.reservation?.cost||0)+' '+(status.pool==='life'?'生命':'魔力')
    : status.pauseReason || '等待保留预算检查';
  const model = gemDisplayModel(definition.id, {level: status.level||instance.level, quality,
    name: definition.name, description: definition.description, tags: definition.tags});
  const modelLines = model ? [...model.metaLines, ...model.statLines, ...model.qualityLines] : [];
  const unsupported = [...definition.unsupportedMechanics,...definition.unsupportedQualityMechanics]
    .map(item=>item.reason).filter(Boolean);

  return '<article style="display:flex;flex-direction:column;gap:7px;min-width:0;padding:12px;border:1px solid '+(status.active?'#96784c':'#423929')+';background:#14171c;line-height:1.6;font-size:12px">'+
    '<strong style="font-size:15px;color:var(--gold)">'+esc(definition.name)+' · 等级'+(status.level||instance.level)+'</strong>'+
    '<div>'+esc(definition.description)+'</div>'+
    '<div class="muted">状态：'+esc(stateLabel)+' · 保留：'+esc(reservationText(source))+' · 属性需求：等级'+required.level+' / 力 '+required.strength+' / 敏 '+required.dexterity+' / 智 '+required.intelligence+'</div>'+
    (modelLines.length?'<div>'+modelLines.map(esc).join('<br>')+'</div>':'')+
    '<div>当前效果：'+esc(effectsText(source, status, definition))+'</div>'+
    '<div class="muted">有效品质 '+quality+'%（孔色 +'+qualityBonus+'%） · 实例经验 '+esc(progress)+'</div>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap" role="group" aria-label="'+esc(definition.name)+'保留池">'+reservationButtons(instance.id,status.pool)+'</div>'+
    (status.stance ? '<button type="button" class="btn small" data-action="gem-stance" data-instance-id="'+esc(instance.id)+'">切换为'+(status.stance==='blood'?'沙':'血')+'姿态</button>' : '')+
    (unsupported.length?'<details><summary class="muted">未适配机制 '+unsupported.length+' 项</summary><ul>'+unsupported.map(reason=>'<li>'+esc(reason)+'</li>').join('')+'</ul></details>':'')+
    '</article>';
}

export function auraView(state,getStats) {
  const stats=typeof getStats==='function'?getStats(state):(getStats||{});
  const installed=installedPersistentGems(state);
  const cards=installed.map(member=>persistentCard(state,stats,member)).join('');
  const active=installed.filter(member=>stats.persistentSkillStatus?.[member.instance.id]?.active).length;
  return '<details class="guide" id="aura-panel">'+
    '<summary style="cursor:pointer;color:var(--gold)">持续技能石 · '+active+'/'+installed.length+' 颗生效</summary>'+
    '<p>持续技能石随装备孔位自动启用，并按装备部位和孔位顺序尝试保留。资源不足或属性不符时暂停，条件恢复后自动重试。同名效果只保留最早成功启用的一份。</p>'+
    (cards?'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:10px">'+cards+'</div>':'<p class="muted">当前没有已装备且具有本阶段运行规则的持续技能石。</p>')+
    '</details>';
}

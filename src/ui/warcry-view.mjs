import {skillFor} from '../skills/skill-data.mjs';
import {paymentPool} from '../combat/survival.mjs';
import {WARCRIES, canExert, warcryInfo} from '../skills/warcries.mjs';

const seconds = value => `${Number(value.toFixed(2))} 秒`;
const choices = [{id:'off',name:'关闭',unlockLevel:1}, ...WARCRIES];

function status(s, r, info) {
  const w = s.warcries;
  if (!info) return '已关闭';
  if (info.requirementReason) return `已暂停 · 需要${info.requirementReason}`;
  if (w.castRemaining > 0) return `施放中 ${seconds(w.castRemaining)}`;
  if (w.cooldown > 0) return `冷却 ${seconds(w.cooldown)}`;
  if (!s.enemy || s.enemy.hp <= 0) return '等待目标';
  if (!paymentPool(s, {...r,manaCost:info.cost}, false)) return '等待资源';
  return '已就绪';
}

function description(s, r, info) {
  if (!info) return '威吓强化近战，坚决回复生命，先祖提高元素抗性。战吼按角色等级和最终属性自动选择基础等级。';
  const id = info.gem.id;
  const text = [];
  text.push(`基础 ${info.base} 级需要角色 ${info.requirements.level} 级、力量 ${info.requirements.strength}。`);
  if (info.next) text.push(`下一档基础 ${info.next.base} 级需要角色 ${info.next.requirements.level} 级、力量 ${info.next.requirements.strength}。`);
  if (id === 'intimidating') {
    text.push(`嘲讽期间目标受到的攻击伤害提高 10%。接下来 ${info.exerts} 次近战攻击造成双倍伤害。`);
    if (!r.callToArms) text.push('每 5 威力提高 3% 移动速度，最多计算 30 威力。');
  } else if (id === 'enduring') {
    if (!r.callToArms) {
      text.push('每 5 威力每秒回复 2% 最大生命，最多计算 25 威力。');
      text.push(s.charges.enabled ? '每 5 威力获得 1 颗耐力球。' : '开启三色球后，每 5 威力获得 1 颗耐力球。');
    }
  } else {
    text.push(`接下来 ${info.exerts} 次打击获得竭尽，可多打击 2 个目标。单体战斗仅触发竭尽天赋。`);
    if (!r.callToArms) text.push('每 5 威力提高 5% 元素抗性，每 10 威力提高 1% 元素抗性上限，最多计算 30 威力。');
  }
  if (r.callToArms) text.push('战争召唤使持续时间翻倍，取消自身增益和战吼产球。');
  if (info.exerts && !canExert(id, skillFor(s), {repeat:r.supportRepeats})) {
    text.push('当前主技能或重复辅助无法消耗竭尽。');
  }
  return text.join('');
}

function display(s, r) {
  const info = warcryInfo(s, r);
  const w = s.warcries;
  const name = info ? `${info.gem.name} ${info.level} 级 · 品质 ${info.quality}% · ` : '';
  const stats = info ? `${info.cost} 魔力 · 施放 ${seconds(info.castTime)} · 冷却 ${seconds(info.cooldown)} · 持续 ${seconds(info.duration)}` : '';
  const active = [];
  if (info) {
    if (info.bonus) active.push(`基础 ${info.base} 级 · 加成 ${info.bonus > 0 ? '+' : ''}${info.bonus} · 上限 ${info.cap}`);
    if (!info.socketed) active.push('主技能首孔未匹配，插槽加成暂停');
    active.push(`已施放 ${w.casts} 次`);
    if (w.buffRemaining && !r.callToArms) active.push(`${w.power} 威力`, `增益 ${seconds(w.buffRemaining)}`);
    if (w.tauntRemaining && s.enemy?.startedAt === w.targetStartedAt) active.push(`嘲讽 ${seconds(w.tauntRemaining)}`);
    if (info.exerts) active.push(`剩余竭尽 ${w.exerts} 次`);
  }
  return {
    title:`自动战吼 · ${name}${status(s, r, info)}`,
    stats,
    active:active.join(' · '),
    description:description(s, r, info),
  };
}

export function warcryView(s, r) {
  const content = display(s, r);
  const buttons = choices.map(({id,name,unlockLevel}) => {
    const locked = s.level < unlockLevel;
    const selected = id === s.warcries.id;
    return `<button type="button" class="btn small${selected ? ' primary' : ''}" data-action="warcry" data-id="${id}" aria-pressed="${selected}"${locked ? ' disabled' : ''}>${name}${locked ? ` · ${unlockLevel} 级解锁` : ''}</button>`;
  }).join('');
  return `<details id="warcry-panel" class="guide" style="min-width:0;overflow-wrap:anywhere">
    <summary data-warcry="title" style="cursor:pointer;color:var(--gold)">${content.title}</summary>
    <div role="group" aria-label="选择自动战吼" style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0">${buttons}</div>
    <strong data-warcry="stats" class="gold">${content.stats}</strong>
    <div data-warcry="active">${content.active}</div>
    <p data-warcry="description">${content.description}</p>
    <div style="display:flex;flex-wrap:wrap;gap:6px;margin:10px 0">${WARCRIES.map(gem => `<button type="button" class="btn small" data-action="warcry-quality" data-id="${gem.id}"${s.level < gem.unlockLevel || s.warcries.quality[gem.id] >= 20 || !(s.currency?.gemcutter > 0) ? ' disabled' : ''}>${gem.name} · 品质 ${s.warcries.quality[gem.id]}% · 棱石 +1%</button>`).join('')}</div>
    <div>每 1% 战吼品质提高 ${WARCRIES[0].qualityStats['base_cooldown_speed_+%']}% 冷却恢复速度，与天赋的冷却恢复速度相加。</div>
    <div>战斗中有有效目标、冷却结束且魔力足够时自动施放。当前挂机战斗按单体目标位于战吼范围内处理，普通、魔法、稀有、首领/唯一目标分别提供 1、2、10、20 威力。战吼共享主技能的连接部位，首孔匹配时享受插槽等级加成。基础等级自动选择角色等级与最终属性满足的最高一档，需求跟随 PoB 宝石表。装备加级提高效果，属性需求由基础等级决定。一级需求也未满足时自动暂停，属性补足后继续施放。施放期间主技能暂停，切换战吼共用冷却。</div>
  </details>`;
}

export function updateWarcryView(s, r) {
  const panel = document.getElementById('warcry-panel');
  if (!panel) return;
  const content = display(s, r);
  for (const field of panel.querySelectorAll('[data-warcry]')) {
    const text = content[field.dataset.warcry];
    if (text !== field.textContent) field.textContent = text;
  }
  for (const button of panel.querySelectorAll('[data-action="warcry"]')) {
    const gem = choices.find(item => item.id === button.dataset.id);
    if (button.disabled && s.level >= gem.unlockLevel) {
      button.disabled = false;
      button.textContent = gem.name;
    }
  }
  for (const button of panel.querySelectorAll('[data-action="warcry-quality"]')) {
    const gem = choices.find(item => item.id === button.dataset.id);
    const quality = s.warcries.quality[gem.id];
    button.disabled = s.level < gem.unlockLevel || quality >= 20 || !(s.currency?.gemcutter > 0);
    const text = `${gem.name} · 品质 ${quality}% · 棱石 +1%`;
    if (text !== button.textContent) button.textContent = text;
  }
}


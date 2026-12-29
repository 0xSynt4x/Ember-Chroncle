import {SLOTS,ZONES} from '../core/data.mjs';
import {HUNTS} from '../game/hunts.mjs';
import {pobUniqueDefinition,uniqueInDropPool,uniqueExclusionReason,pobUniqueLines,uniqueDisplayName} from '../items/pob-uniques.mjs';
import {baseDefinition} from '../items/item-bases.mjs';
import {effectiveBagLimit} from '../items/grid-layout.mjs';

const count=n=>n.toLocaleString('zh-CN');
const escapeText = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

export function legendDetails(def) {
  const base = baseDefinition(def);
  const ward = base.properties.ward;
  // Chinese lines at mid roll, same text as the equipment hover card.
  const preview = {uniqueId: def.id,
    uniqueValues: def.lines.map(line => line.ranges.map(r => (r.min + r.max) / 2))};
  const rows = pobUniqueLines(preview).map(line =>
    `<span>${line.implicit ? '隐式' : '显式'} · ${escapeText(line.text)}</span>`).join('');
  const rules = def.restrictions.filter(rule => !/[A-Za-z]{2,}/.test(rule)).join(' · ');
  const sockets = def.sockets?.replaceAll('R', '红').replaceAll('G', '绿')
    .replaceAll('B', '蓝').replaceAll('W', '白');
  return `<div class="legend-rule" style="overflow-wrap:anywhere">
    <b>${escapeText(uniqueDisplayName(def))} · ${escapeText(base.name)}</b>
    <span>需求等级 ${def.level}</span>
    ${ward ? `<span>基底结界 ${ward.min}–${ward.max}</span>` : ''}
    ${uniqueInDropPool(def)
      ? (rules ? `<span class="gold">来源 · ${escapeText(rules)}</span>` : '')
      : `<span class="gold">${uniqueExclusionReason(def)}${rules ? ` · ${escapeText(rules)}` : ''}</span>`}
    ${sockets ? `<span>原作插槽 ${escapeText(sockets)}</span>` : ''}${rows}
  </div>`;
}

export function huntView(s){
  const target=HUNTS.find(h=>h.id===s.hunt?.target);
  const busy=s.activeMap?'地图':s.expedition?.run?'远征':'';
  const full=s.inventory.length>=effectiveBagLimit(s);
  const rows=HUNTS.map(h=>{
    const selected=h===target,locked=h.zone>s.highestZone;
    const seals=s.hunt?.seals?.[h.id]??0;
    const action=locked?'区域未解锁':busy?`${busy}中`:selected?'取消追猎':'前往追猎';
    const claim=seals<40?`还差 ${40-seals} 枚`:full?'行囊已满':'兑换传奇';
    return `<section class="legend-rule" aria-label="${h.name}">
      <b>${h.name}（${SLOTS.find(p=>p.id===h.slot).name}）</b>
      <details><summary>词条</summary>${legendDetails(pobUniqueDefinition(h.uniqueId))}</details>
      <span class="${selected?'gold':'muted'}">${selected?'已选目标 · ':''}${ZONES[h.zone].name} · ${h.boss}</span>
      <div class="hunt-progress" style="align-items:center">
        <button type="button" class="btn" data-action="hunt" data-id="${h.id}" aria-label="${action}：${h.boss}" aria-pressed="${selected}"${locked||busy?' disabled':''}>${action}</button>
        <strong>印记 ${count(seals)}/40</strong>
        <button type="button" class="btn${seals>=40&&!full?' primary':''}" data-action="hunt-claim" data-id="${h.id}" aria-label="${claim}：${h.name}，消耗 40 枚专属印记"${seals<40||full?' disabled':''}>${claim}</button>
      </div>
    </section>`;
  }).join('');
  return `<details id="hunt-book" class="affix-guide" style="overflow-wrap:anywhere">
    <summary style="padding-block:12px">传奇追猎${target?` · ${target.boss}`:` · ${HUNTS.length} 款`}</summary>
    <div class="legend-book">
      <p class="muted">第 10 敌 = 专属首领（生命 +50% · 伤害 +15%）· 必得 1 印记 · 2% 掉落 · 40 兑换</p>
      ${rows}
    </div>
  </details>`;
}

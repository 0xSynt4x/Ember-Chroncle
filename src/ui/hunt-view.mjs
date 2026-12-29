import {SLOTS,ZONES,FINAL_ZONE} from '../core/data.mjs';
import {CLASS_RULES,WEAPON_TYPES} from '../core/class-rules.mjs';
import {bountyOptions} from '../game/bounty.mjs';
import {HUNTS} from '../game/hunts.mjs';
import {pobUniqueDefinition,uniqueInDropPool,uniqueExclusionReason,pobUniqueLines,uniqueDisplayName} from '../items/pob-uniques.mjs';
import {baseDefinition} from '../items/item-bases.mjs';
import {effectiveBagLimit} from '../items/grid-layout.mjs';

const option=(id,label,pick)=>`<option value="${id}"${id===pick?' selected':''}>${label}</option>`;
const count=n=>n.toLocaleString('zh-CN');
const unclaimed=o=>o.unlocked&&!o.firstClaimed;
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

function huntTarget(s,o){
  const here=o.zoneId===s.zoneId,locked=o.zoneId>s.highestZone;
  const blocked=locked?`击败${ZONES[o.zoneId-1].boss}解锁`:
    s.activeMap?'先结束地图':s.expedition?.run?'先结束远征':
    !s.equipment.weapon?'先装备主手':'';
  if(blocked)return `<p class="muted">${blocked}</p>`;
  const every=here&&s.riftTier?10:20;
  const left=every-s.zoneKills[o.zoneId]%every;
  const next=left===1?'只剩首领':`再胜 ${left} 场`;
  const action=here&&s.running?'<button type="button" class="text-btn" data-action="close-modal">返回战斗</button>':
    `<button type="button" class="btn small" data-action="hunt-zone" data-id="${o.zoneId}">${here?s.enemy?'继续追猎':'开始追猎':`前往${o.name}追猎`}</button>`;
  const note=!here&&s.enemy?'切区中断遭遇 · ':'';
  return `<div><div class="bounty-progress"><span>${here&&s.riftTier?`裂隙 ${s.riftTier} 层 · `:''}${next}，${o.unlocked?'印记 +1':'首通免费 +1 印记'}</span>${action}</div>
    <span class="muted">${note}${s.autoAdvance&&o.zoneId<ZONES.length-1?'自动推进开 · 可能切区':''}</span></div>`;
}

export function bountyView(s,zoneId,slot,weaponType){
  const offers=bountyOptions(s),latest=[...offers].reverse();
  const offer=offers.find(o=>o.zoneId===zoneId||String(o.zoneId)===zoneId)??latest.find(unclaimed)??latest.find(o=>o.canRepeat)??offers[s.zoneId];
  const part=SLOTS.find(x=>x.id===slot)??SLOTS[0],main=part.id==='weapon';
  const rule=CLASS_RULES[s.classId],equipped=s.equipment.weapon?.weaponType;
  const type=[weaponType,equipped,rule.weapon].find(id=>WEAPON_TYPES[id]);
  const zones=offers.map(o=>option(o.zoneId,`${o.name} · ${unclaimed(o)?'首通待领':o.canRepeat?'可兑换':o.zoneId>s.highestZone?'未解锁':!o.unlocked?'可首通':`${count(o.marks)}/${o.markCost} 印记`}`,offer.zoneId)).join('');
  const parts=SLOTS.map(x=>option(x.id,`${x.name} · ${s.equipment[x.id]?`物等 ${s.equipment[x.id].level}`:'空位'}`,part.id)).join('');
  const weapons=main?`<label>武器<select id="bounty-weapon">${Object.keys(WEAPON_TYPES).map(id=>option(id,WEAPON_TYPES[id].name,type)).join('')}</select></label>`:'';
  const missing=[];
  if(offer.marks<offer.markCost)missing.push(`${offer.markCost-offer.marks} 枚印记`);
  const body=`<div class="bounty-view">
    <div class="bounty-progress"><span>${offer.unlocked?'':'首通解锁'}</span><button class="text-btn" data-action="legends">传奇图鉴</button></div>
    <label class="bounty-zone">区域<select id="bounty-zone">${zones}</select></label>
    <div class="bounty-progress"><span>${offer.boss} · 击败 ${count(offer.bosses)} 次</span><span>印记 <strong>${count(offer.marks)}</strong></span></div>
    ${huntTarget(s,offer)}
    <div class="bounty-picks"><label>部位<select id="bounty-slot">${parts}</select></label>${weapons}</div>
    <div class="bounty-reward" aria-live="polite"><strong>${offer.rarity==='rare'?'稀有':'魔法'}${main?WEAPON_TYPES[type].name:part.name}</strong> · 物等 ${offer.itemLevel}</div>
    <div class="bounty-cost">${unclaimed(offer)?'首通免费':`${offer.markCost} 印记/件`}${offer.canRepeat?` · 可换 ${offer.repeatCount} 件`:!unclaimed(offer)&&missing.length?` · 还差 ${missing.join('、')}`:''}${offer.zoneId===FINAL_ZONE?'<div class="muted">裂隙计入 · 地图/远征不计</div>':''}</div>
    ${offer.full?'<p class="red" role="alert">行囊已满</p>':''}
  </div>`;
  const attrs=`data-action="claim-bounty" data-zone-id="${offer.zoneId}" data-slot="${part.id}"${main?` data-weapon-type="${type}"`:''}`;
  const button=(kind,label,enabled,primary)=>`<button type="button" class="btn${primary?' primary':''}" ${attrs} data-kind="${kind}"${enabled?'':' disabled'}>${label}</button>`;
  const actions=button('first',offer.firstClaimed?'首通已领':'领首通',offer.canFirst,offer.canFirst)+button('repeat','印记兑换',offer.canRepeat,offer.canRepeat&&!offer.canFirst);
  return {title:'首领悬赏',subtitle:`首通待领 ${offers.filter(unclaimed).length} 区 · 行囊 ${s.inventory.length}/${effectiveBagLimit(s)}`,body,actions};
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
      <div class="bounty-progress" style="align-items:center">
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

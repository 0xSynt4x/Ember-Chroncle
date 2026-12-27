import {SLOTS,ZONES} from '../core/data.mjs';
import {CLASS_RULES,WEAPON_TYPES} from '../core/class-rules.mjs';
import {bountyOptions} from '../game/bounty.mjs';
import {HUNTS} from '../game/hunts.mjs';
import {pobUniqueDefinition,uniqueInDropPool,uniqueExclusionReason,uniqueLineAnnotation} from '../items/pob-uniques.mjs';
import {baseDefinition} from '../items/item-bases.mjs';

const option=(id,label,pick)=>`<option value="${id}"${id===pick?' selected':''}>${label}</option>`;
const count=n=>n.toLocaleString('zh-CN');
const unclaimed=o=>o.unlocked&&!o.firstClaimed;
const escapeText = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

export function legendDetails(def) {
  const base = baseDefinition(def);
  const ward = base.properties.ward;
  const rows = def.lines.map((line, index) => {
    const tag = line.implicit ? '隐式' : '显式';
    // 标注注册表驱动：生效不标、纯外观 flavour 原文展示、工艺系统未开放/
    // 不做系统/未实现如实标。
    const {code, note} = uniqueLineAnnotation(def, index);
    const label = line.mapped
      ? `${line.local ? '本地·' : ''}${line.label}${note ? `（${note}）` : ''}`
      : note ?? (code === 'f' ? '原文' : '生效');
    return `<span class="${note ? 'muted' : ''}">${tag} · ${label}　${escapeText(line.text)}</span>`;
  }).join('');
  const rules = def.restrictions.map(rule => rule.replace(/(?:unique|normal|currency|magic|rare)\{([^}]+)\}/g,'$1')).join(' · ');
  return `<div class="legend-rule" style="overflow-wrap:anywhere">
    <b>${escapeText(def.english)} · ${escapeText(base.name)}（${escapeText(def.baseName)}）</b>
    <span>需求等级 ${def.level} · 掉落物等 ${def.dropLevel}${def.league ? ` · ${escapeText(def.league)}` : ''}</span>
    ${ward ? `<span>基底结界 ${ward.min}–${ward.max}</span>` : ''}
    ${uniqueInDropPool(def)
      ? (rules ? `<span class="gold">来源 · ${escapeText(rules)}</span>` : '')
      : `<span class="gold">${uniqueExclusionReason(def)}${rules ? ` · ${escapeText(rules)}` : ''}</span>`}
    ${def.sockets ? `<span>原作插槽 ${escapeText(def.sockets)}</span>` : ''}${rows}
  </div>`;
}

function huntTarget(s,o){
  const here=o.zoneId===s.zoneId,locked=o.zoneId>s.highestZone;
  const blocked=locked?`先击败${ZONES[o.zoneId-1].name}的${ZONES[o.zoneId-1].boss}解锁本区。`:
    s.activeMap?'先结束地图，地图首领不给印记。':s.expedition?.run?'先结束远征，远征首领不给印记。':
    !s.equipment.weapon?'先装备主手再追猎。':'';
  if(blocked)return `<p class="muted">${blocked}</p>`;
  const every=here&&s.riftTier?10:20;
  const left=every-s.zoneKills[o.zoneId]%every;
  const next=left===1?'本轮只剩首领':`再胜 ${left} 场（含首领）`;
  const action=here&&s.running?'<button type="button" class="text-btn" data-action="close-modal">返回战斗</button>':
    `<button type="button" class="btn small" data-action="hunt-zone" data-id="${o.zoneId}">${here?s.enemy?'继续追猎':'开始追猎':`前往${o.name}追猎`}</button>`;
  const note=!here&&s.enemy?'切区会中断当前遭遇。':'';
  return `<div><div class="bounty-progress"><span>${here&&s.riftTier?`裂隙 ${s.riftTier} 层 · `:''}${next}，${o.unlocked?'印记 +1':'首通免费自选装备并得 1 枚印记'}</span>${action}</div>
    <span class="muted">${note}${s.autoAdvance&&o.zoneId<ZONES.length-1?'自动推进已开，击败首领后可能切区。':''}</span></div>`;
}

export function bountyView(s,zoneId,slot,weaponType){
  const offers=bountyOptions(s),latest=[...offers].reverse();
  const offer=offers.find(o=>o.zoneId===zoneId||String(o.zoneId)===zoneId)??latest.find(unclaimed)??latest.find(o=>o.canRepeat)??offers[s.zoneId];
  const part=SLOTS.find(x=>x.id===slot)??SLOTS[0],main=part.id==='weapon';
  const rule=CLASS_RULES[s.classId],equipped=s.equipment.weapon?.weaponType;
  const type=[weaponType,equipped,rule.weapon].find(id=>rule.weapons.includes(id));
  const zones=offers.map(o=>option(o.zoneId,`${o.name} · ${unclaimed(o)?'首通待领':o.canRepeat?'可兑换':o.zoneId>s.highestZone?'未解锁':!o.unlocked?'可首通':`${count(o.marks)}/${o.markCost} 印记`}`,offer.zoneId)).join('');
  const parts=SLOTS.map(x=>option(x.id,`${x.name} · ${s.equipment[x.id]?`物等 ${s.equipment[x.id].level}`:'空位'}`,part.id)).join('');
  const weapons=main?`<label>武器类别<select id="bounty-weapon">${rule.weapons.map(id=>option(id,WEAPON_TYPES[id].name,type)).join('')}</select></label>`:'';
  const missing=[];
  if(offer.marks<offer.markCost)missing.push(`${offer.markCost-offer.marks} 枚印记`);
  const body=`<div class="bounty-view">
    <div class="bounty-progress"><span>${offer.unlocked?'已解锁':'首通解锁'}</span><button class="text-btn" data-action="legends">传奇图鉴与兑换</button></div>
    <label class="bounty-zone">悬赏区域<select id="bounty-zone">${zones}</select></label>
    <div class="bounty-progress"><span>${offer.boss} · 击败 ${count(offer.bosses)} 次</span><span>本区印记 <strong>${count(offer.marks)}</strong></span></div>
    ${huntTarget(s,offer)}
    <div class="bounty-picks"><label>装备部位<select id="bounty-slot">${parts}</select></label>${weapons}</div>
    <div class="bounty-reward" aria-live="polite"><strong>${offer.rarity==='rare'?'稀有':'魔法'}${main?WEAPON_TYPES[type].name:part.name}</strong> · 物品等级 ${offer.itemLevel} · 词缀随机</div>
    <div class="bounty-cost">每件 ${offer.markCost} 枚印记${offer.canRepeat?` · 当前可换 ${offer.repeatCount} 件`:''}
      <div class="muted">${unclaimed(offer)?'首通免费领一件，不扣印记。':''}${missing.length?`兑换还差 ${missing.join('、')}。`:''}${offer.zoneId===11?'裂隙也计入，异界地图和远征不计入。':''}</div></div>
    ${offer.full?'<p class="red" role="alert">行囊已满，请先腾出一个位置。</p>':''}
  </div>`;
  const attrs=`data-action="claim-bounty" data-zone-id="${offer.zoneId}" data-slot="${part.id}"${main?` data-weapon-type="${type}"`:''}`;
  const button=(kind,label,enabled,primary)=>`<button type="button" class="btn${primary?' primary':''}" ${attrs} data-kind="${kind}"${enabled?'':' disabled'}>${label}</button>`;
  const actions=button('first',offer.firstClaimed?'首通已领':'领取首通奖励',offer.canFirst,offer.canFirst)+button('repeat','印记兑换',offer.canRepeat,offer.canRepeat&&!offer.canFirst);
  return {title:'首领悬赏',subtitle:`首通待领 ${offers.filter(unclaimed).length} 区 · 行囊 ${s.inventory.length}/${s.inventoryLimit}`,body,actions};
}

export function huntView(s){
  const target=HUNTS.find(h=>h.id===s.hunt?.target);
  const busy=s.activeMap?'地图':s.expedition?.run?'远征':'';
  const full=s.inventory.length>=s.inventoryLimit;
  const rows=HUNTS.map(h=>{
    const selected=h===target,locked=h.zone>s.highestZone;
    const seals=s.hunt?.seals?.[h.id]??0;
    const action=locked?'区域未解锁':busy?`${busy}中`:selected?'取消追猎':'前往追猎';
    const claim=seals<40?`还差 ${40-seals} 枚`:full?'行囊已满':'兑换传奇';
    return `<section class="legend-rule" aria-label="${h.name}">
      <b>${h.name}（${SLOTS.find(p=>p.id===h.slot).name}）</b>
      <details><summary>查看词条与原作来源</summary>${legendDetails(pobUniqueDefinition(h.uniqueId))}</details>
      <span class="${selected?'gold':'muted'}">${selected?'已选目标 · ':''}${ZONES[h.zone].name} · ${h.boss}</span>
      <div class="bounty-progress" style="align-items:center">
        <button type="button" class="btn" data-action="hunt" data-id="${h.id}" aria-label="${action}：${h.boss}" aria-pressed="${selected}"${locked||busy?' disabled':''}>${action}</button>
        <strong>专属印记 ${count(seals)} / 40</strong>
        <button type="button" class="btn${seals>=40&&!full?' primary':''}" data-action="hunt-claim" data-id="${h.id}" aria-label="${claim}：${h.name}，消耗 40 枚专属印记"${seals<40||full?' disabled':''}>${claim}</button>
      </div>
    </section>`;
  }).join('');
  return `<details id="hunt-book" class="affix-guide" style="overflow-wrap:anywhere">
    <summary style="padding-block:12px">传奇追猎 · ${target?`已选 ${target.boss}`:`${HUNTS.length} 款追猎传奇`}</summary>
    <div class="legend-book">
      <p>选定目标后前往对应普通区域，暂停自动推进，不会自动开战。再次点选可取消。追猎传奇也进常规掉落池，追猎只是定向获取的另一条路。</p>
      <p>从下一轮起，每轮第 10 个敌人换成专属首领（生命 +50%，伤害 +15%）。每次击败必得 1 枚专属印记，另有独立 2% 概率掉落对应传奇。</p>
      <p class="gold">40 枚专属印记可兑换同款，无需远古石。行囊满时，掉落的传奇改为 40 枚专属印记。</p>
      ${busy?`<p class="red">请先结束${busy}再前往追猎。</p>`:''}${rows}
    </div>
  </details>`;
}

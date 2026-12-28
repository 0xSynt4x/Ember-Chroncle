import {SKILLS,SLOTS,SUPPORTS} from '../core/data.mjs';
import {supportGrantText} from '../skills/support-effects.mjs';
import {socketInfo,socketHint,socketLimit,SOCKET_CAP,gemColor} from '../items/sockets.mjs';
import {socketRules} from '../items/unique-sockets.mjs';

const slots=SLOTS.filter(({id})=>Object.hasOwn(SOCKET_CAP,id));
const shades={白:'#eee8da',红:'#ff998d',绿:'#91daaa',蓝:'#94c6ff'};
const row='display:flex;flex-wrap:wrap;gap:6px;align-items:center';
const text=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const gemLabel=gem=>gem?`${gem.name}（${gemColor(gem)}）`:'未选择';
const supportLabel=id=>gemLabel(SUPPORTS.find(g=>g.id===id));
const list=ids=>ids.map(supportLabel).join('、')||'无';

function button(id,label,disabled,pressed){
  return `<button type="button" class="btn small${pressed?' primary':''}" style="min-height:44px;min-width:44px;max-width:100%;white-space:normal" data-action="socket" data-id="${id}"${pressed===undefined?'':` aria-pressed="${pressed}"`}${disabled?' disabled':''}>${label}</button>`;
}

export function socketView(s,stats){
  const selected=slots.find(v=>v.id===s.socketSlot);
  const slot=selected??slots[0];
  const item=selected?s.equipment?.[slot.id]:null;
  const layout=socketInfo(s,stats);
  const {colors,links,active,inactive,builtin,source,mainOK,matched}=layout;
  const cap=socketLimit(item);
  const rule=item?socketRules(item):{};
  const locked=!selected?'未选部位':!item?'未装备':!cap?'无插槽':item.corrupted?'已腐化':item.mirrored?'镜像':rule.locked?'插槽锁定':rule.colors||rule.white?'颜色固定':'';
  const {jeweller=0,fusing=0,chromatic=0}=s.currency??{};
  const choose=slots.map(({id,name})=>{
    const equipped=s.equipment?.[id];
    const available=socketLimit(equipped)>0;
    const label=available?name:`${name} · ${equipped?'无插槽':'空'}`;
    return button(id,label,!available,selected?.id===id);
  }).join('');
  const holes=colors.map((color,i)=>{
    const label=`${i+1} · ${text(color)}孔`;
    const status=i>=links?'未连':i===0?'主孔':'已连';
    return button(`paint${i}`,`<span style="color:${shades[color]}">${label}</span> ${status}`,locked||chromatic<1);
  }).join('');
  const main=SKILLS.find(g=>g.id===s.skillId);
  const internal=builtin?supportLabel(builtin):source?`${supportLabel(source)} · 未生效`:'无';
  const grants=layout.grants.map((grant,index)=>
    `<span data-support-grant="${index}">${text(supportGrantText(s,grant,undefined,layout))}</span> <span class="muted">${text(grant.source)}</span>`
  ).join('<br>');
  const status=!cap?locked:!colors.length?'尚未开孔':!mainOK?'首孔不匹配':!layout.mainActive?'主技能暂停':inactive.length?`${inactive.length} 项辅助暂停`:'首孔匹配';
  return `<details class="guide" id="socket-panel" style="min-width:0;overflow-wrap:anywhere">
    <summary style="cursor:pointer;color:var(--gold)">技能插槽 · ${selected?slot.name:'未选'} ${links}连 · ${status}</summary>
    <div role="group" aria-label="选择技能插槽来源" style="${row};margin:10px 0">${choose}</div>
    <strong class="gold">${item?text(item.name):slot.name} · ${colors.length}/${cap} 孔 · ${links} 连</strong>${locked?` · ${locked}`:''}
    <p>主 ${gemLabel(main)} · ${socketHint(s,layout)||'首孔匹配'}<br>
      连接 ${list(active)}<br>
      暂停 ${list(inactive)}<br>
      内置 ${internal}</p>
    ${grants?`<p><strong class="gold">装备词缀</strong><br>${grants}</p>`:''}
    <div role="group" aria-label="孔位与改色，每次消耗一枚幻色石" style="${row}">${holes}</div>
    <p class="muted">同色孔减免 ${matched*3}% 魔力费用</p>
    <div style="${row}">
      ${button('add',colors.length?'加孔 · 工匠石':'开两孔 · 工匠石',locked||colors.length>=cap||jeweller<1)}
      ${button('link','连孔 · 链接石',locked||links>=colors.length||fusing<1)}
    </div>
    <p class="muted">工匠石 ${text(jeweller)} · 链接石 ${text(fusing)} · 幻色石 ${text(chromatic)}${locked?'':' · 点孔改色'}</p>
  </details>`;
}

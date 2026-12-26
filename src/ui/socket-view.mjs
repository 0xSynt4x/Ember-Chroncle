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
  const locked=!selected?'请选择已装备部位':!item?'该部位未装备':!cap?'该装备无插槽':item.corrupted?'已腐化，不可改孔':item.mirrored?'镜像，不可改孔':rule.locked?'该传奇插槽无法修改':rule.colors||rule.white?'该传奇插槽颜色固定':'';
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
    <summary style="cursor:pointer;color:var(--gold)">技能插槽 · ${selected?slot.name:'未选择装备'} ${links}连 · ${status}</summary>
    <div role="group" aria-label="选择技能插槽来源" style="${row};margin:10px 0">${choose}</div>
    <strong class="gold">${item?text(item.name):slot.name} · ${colors.length}/${cap} 孔 · ${links} 连</strong>${locked?` · ${locked}`:''}
    <p>主技能：${gemLabel(main)} · ${socketHint(s,layout)||'首孔匹配'}<br>
      手动连接：${list(active)}<br>
      暂停辅助：${list(inactive)}<br>
      部位内置：${internal}（不占孔，同名不叠加）</p>
    ${grants?`<p><strong class="gold">装备词缀</strong><br>${grants}<br>首孔匹配即生效，按对应等级的辅助倍率计算费用。同名取最高等级，同级优先手动宝石。</p>`:''}
    <div role="group" aria-label="孔位与改色，每次消耗一枚幻色石" style="${row}">${holes}</div>
    <p>从首孔起，只有连通的孔可用。辅助按选择顺序先找同色孔，再找白孔。首孔失配只暂停辅助，主技能照常使用。每个同色彩孔减少 3% 魔力费用，当前减免 ${matched*3}%。</p>
    <p>稀有和传奇装备按部位提供内置辅助，须达到解锁等级且兼容主技能，不额外增加魔力费用。</p>
    <div style="${row}">
      ${button('add',colors.length?'加一孔 · 工匠石 ×1':'开两孔并连接 · 工匠石 ×1',locked||colors.length>=cap||jeweller<1)}
      ${button('link','再连一孔 · 链接石 ×1',locked||links>=colors.length||fusing<1)}
    </div>
    <p>${locked?'':'点孔改色 · 幻色石 ×1<br>'}持有：工匠石 ${text(jeweller)} · 链接石 ${text(fusing)} · 幻色石 ${text(chromatic)}</p>
  </details>`;
}

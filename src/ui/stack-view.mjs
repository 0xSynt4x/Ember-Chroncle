export function stackView(s,r,access={}){
  const rows=r.stackRows??[],selected=new Set(s.stacking??[]);
  const active=rows.filter(row=>selected.has(row.id)),full=active.length>=2;
  const cards=rows.map(({id,name,desc,source,gain})=>{
    const on=selected.has(id),sourceLocked=!access[id],locked=!on&&(full||sourceLocked);
    const sourceRequirement=access.sources?.[id]||'对应的天赋或传奇装备';
    const action=on?'取消':full?'已满':sourceLocked?'未解锁':'开启';
    return `<article style="display:flex;flex-direction:column;gap:6px;min-width:0;padding:12px;border:1px solid ${on?'#96784c':'#423929'};background:#14171c;line-height:1.6;font-size:12px">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
        <strong style="font-size:15px;color:var(--gold)">${name}</strong>
        <button type="button" class="btn small ${on?'primary':''}" style="min-height:44px;min-width:44px" data-action="stack" data-id="${id}" aria-pressed="${on}" aria-label="${name}：${action}"${locked?` disabled${sourceLocked&&!full?` title="需解锁${name}对应的天赋或传奇来源"`:''}`:''}>${action}</button>
      </div>
      <div>${desc}</div>
      <div class="muted" style="margin-top:auto">当前来源：${source}</div>
      ${sourceLocked?`<div class="muted">解锁要求：${sourceRequirement}</div>`:''}
      <div>${on?'实际':'预计'}收益：<strong>${gain}</strong></div>
    </article>`;
  }).join('');
  return `<details class="guide" id="stack-panel">
    <summary style="cursor:pointer;color:var(--gold)">属性换算 · ${active.length}/2 · ${active.map(row=>row.name).join('、')||'未开启'}</summary>
    <p>最多开启两种，再点已选项可取消。${full?'想换一种，先取消一项。':''}</p>
    <p>先记录所有来源属性的快照，再分别换算。原属性保留，新增收益不参与其他换算。伤害加成相加，各项属性仍受最终上限限制。</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:10px;overflow-wrap:anywhere;font-variant-numeric:tabular-nums">${cards}</div>
  </details>`;
}

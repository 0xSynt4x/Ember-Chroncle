const conditions=new Map([
  ['hp','生命 ≤'],['mana','魔力 ≤'],['boss','面对首领'],['normal','面对非首领'],
  ['phase','首领阶段'],['fortify','护体生效'],['unbuffed','无护体'],['always','始终']
]);
const choices=new Map([['flask:','喝生命药剂']]);
const control='min-height:44px;max-width:100%;min-width:0';

export function strategyLog(s,esc){
  const log=s.strategy?.log??[];
  return log.map(({at,text})=>`<div><span class="muted">${Math.max(0,Math.floor((s.elapsed??at)-at))} 秒前</span>　${esc(String(text))}</div>`).join('')||'<span class="muted">暂无执行记录</span>';
}

export function strategyView(s,esc){
  const {enabled=false,rules=[]}=s.strategy??{};
  const rows=rules.map(({when,value,action,id},i)=>{
    const condition=conditions.get(when)??'未知条件';
    const threshold=when==='phase'?` ${value}`:when==='hp'||when==='mana'?` ${value}%`:'';
    const choice=choices.get(`${action}:${id}`)??'不可用的动作';
    const button=(key,label,blocked=false)=>`<button type="button" class="btn small" style="${control}" data-action="strategy-${key}" data-id="${i}" aria-label="${label}第 ${i+1} 条规则"${blocked?' disabled':''}>${label}</button>`;
    return `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;border-top:1px solid var(--line);padding-block:6px">
      <span style="flex:1 1 15em"><strong class="gold">${i+1}. ${esc(condition+threshold)}</strong> → ${esc(choice)}</span>
      <div style="display:flex;gap:6px;flex-wrap:wrap">${button('up','上移',i===0)}${button('down','下移',i===rules.length-1)}${button('remove','移除')}</div>
    </div>`;
  }).join('');
  return `<details id="strategy-panel" class="panel bench-panel" style="min-width:0;overflow-wrap:anywhere">
    <summary>战斗策略 · ${enabled?'已开启':'已关闭'} · ${rules.length}/8 条规则</summary>
    <p>规则按顺序检查条件；喝生命药剂有 2 秒冷却。已装备的主动技能组都会自动释放，自动喝药独立运行，不受策略开关影响。</p>
    <div class="bench-actions" style="align-items:center">
      <button type="button" class="btn small ${enabled?'primary':''}" data-action="strategy-toggle" style="${control}" aria-pressed="${!!enabled}">${enabled?'关闭策略':'开启策略'}</button>
      <span class="muted">数值填百分比（1–100）或首领阶段（1–3），其他条件不用填。</span>
    </div>
    <div class="bench-actions" style="align-items:end">
      <label style="display:grid;gap:4px;min-width:0">条件<select id="strategy-when" style="${control}">${[...conditions].map(([key,label])=>`<option value="${key}">${label}</option>`).join('')}</select></label>
      <label style="display:grid;gap:4px;min-width:0">数值<input id="strategy-value" type="number" min="1" max="100" step="1" value="40" style="${control};width:6em"></label>
      <label style="display:grid;gap:4px;min-width:0;flex:1 1 16em">动作<select id="strategy-choice" style="${control};width:100%"><option value="flask:">喝生命药剂</option></select></label>
      <button type="button" class="btn primary" data-action="strategy-add" style="${control}"${rules.length>=8?' disabled':''}>${rules.length>=8?'规则已满':'添加规则'}</button>
    </div>
    <div style="padding:0 14px 14px;font-size:13px;line-height:1.8">
      ${rows||'<p class="muted">试试添加「生命 ≤ 40% → 喝生命药剂」。</p>'}
      <strong class="gold">执行记录</strong><div id="strategy-log">${strategyLog(s,esc)}</div>
    </div>
  </details>`;
}

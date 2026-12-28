import {CHARGE_TYPES,chargeSnapshot} from '../combat/charges.mjs';
const strategies={retain:'击杀后保留',clear:'击杀后清空'};
const names={frenzy:'绿球',power:'蓝球',endurance:'红球'};
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function origins(sources,id){
  const lines=sources[id]?['构筑来源']:[];
  const minimum=sources['min'+id[0].toUpperCase()+id.slice(1)+'Charges'];
  if(minimum)lines.push('天赋最低 '+minimum+' 层');
  if(id==='endurance'&&sources.warcry)lines.push('坚决战吼');
  const kill=sources[id+'ChargeOnKill'],crit=sources[id+'ChargeOnCrit'];
  if(kill)lines.push('击杀 '+ +(kill*100).toFixed(2)+'%');
  if(crit)lines.push('暴击 '+ +(crit*100).toFixed(2)+'%');
  if(id==='endurance'&&sources.enduranceChargeOnHit)lines.push('受到击中 '+ +(sources.enduranceChargeOnHit*100).toFixed(2)+'%');
  if(id==='endurance'&&sources.enduranceChargeOnHitBleedingEnemy)lines.push('击中流血敌人 '+ +(sources.enduranceChargeOnHitBleedingEnemy*100).toFixed(2)+'%');
  if(id==='power'&&sources.powerChargeOnKillFrozenEnemy)lines.push('击杀冰冻敌人 +1');
  if(id==='power'&&sources.powerChargeOnManaSpent)lines.push('累计支付魔力');
  return lines;
}
function randomKillOrigin(sources){
  const chance=sources?.randomChargeOnKillChance||0;
  return chance?'击杀随机获得一种球 '+ +(chance*100).toFixed(2)+'%':'';
}
export function orbText(s){
  if(!s.charges)return '当前没有充能球来源';
  const {enabled,manaSpent,stacks,bossCoverage,stats}=chargeSnapshot(s.charges);
  const {sources,cap,duration}=s.charges;
  const current=enabled?CHARGE_TYPES.map(id=>{
    const origin=origins(sources,id);
    if(!origin.length&&!randomKillOrigin(sources))return names[id]+' · 暂无来源';
    const timers=s.charges.stacks[id].filter(time=>time>0);
    const next=timers.length?' · '+Math.min(...timers)+' 秒后掉层':'';
    return names[id]+' '+stacks[id]+'/'+cap[id]+' · 每层 '+duration[id]+' 秒'+next+(origin.length?' · '+origin.join('、'):'');
  }).join('\n'):'当前没有充能球来源';
  const coverage=stats.bossTicks?(bossCoverage*100).toFixed(1)+'%':'暂无记录';
  const randomSource=randomKillOrigin(sources);
  const manaProgress=sources.powerChargeOnManaSpent?'\n累计支付魔力：'+manaSpent+'/200':'';
  return current+(randomSource?'\n'+randomSource:'')+manaProgress+'\n首领战任意球覆盖率：'+coverage+' · 累计生成 '+stats.generated+' 层 · 消耗 '+stats.consumed+' 层';
}
export function orbView(s,access={}){
  const unlocked=typeof access==='boolean'?access:access.orb===true;
  const selected=s.charges?.enabled?s.charges.strategy:null;
  const sourceStats=access.orbs;
  const preview=!unlocked&&sourceStats?CHARGE_TYPES.flatMap(id=>origins(sourceStats,id).map(origin=>names[id]+' · '+origin)):
    unlocked&&sourceStats?CHARGE_TYPES.flatMap(id=>origins(sourceStats,id).map(origin=>names[id]+' · '+origin)):[];
  const randomSource=sourceStats&&randomKillOrigin(sourceStats);
  if(randomSource)preview.push(randomSource);
  const buttons=Object.entries(strategies).map(([id,label])=>{
    const active=selected===id;
    return '<button type="button" class="btn small '+(active?'primary':'')+'" data-action="orb" data-id="'+id+'" aria-pressed="'+active+'"'+(unlocked?'':' disabled')+'>'+label+'</button>';
  }).join('');
  return '<details class="guide" id="orb-panel">'+
    '<summary style="cursor:pointer;color:var(--gold)">三色球'+(unlocked?'':' · 无来源')+(selected?' · '+strategies[selected]:'')+'</summary>'+
    '<p id="orb-status" style="white-space:pre-line;font-variant-numeric:tabular-nums">'+esc(orbText(s))+'</p>'+
    (!unlocked&&preview.length?'<p>来源 · '+preview.map(esc).join('；')+'</p>':'')+
    '<div role="group" aria-label="击杀后充能球策略" style="display:flex;flex-wrap:wrap;gap:8px">'+buttons+'</div>'+
    '<p>辅助石、坚决战吼、装备和天赋分别提供对应来源。按球种指定几率检定；“随机三色球”击杀几率合并检定一次，成功后等概率选择一种，选中已满球种时不会重掷。暴击击杀可触发两次；流血命中只检查命中前已有的流血，击杀冰冻敌人的词缀只认玩家或玩家持续伤害造成的击杀。</p>'+
    '<p>计时球逐层独立计时，暂停冻结，离线照常结算。最低球数来自天赋，会常驻且不会被消耗。死亡按当前策略清空计时球；更改击杀后策略会重置统计。</p>'+
    '<p><strong style="color:#98d5a3">绿球</strong>　命中 +1 层 · 每层直击 +4% · 满层下次命中耗尽，直击 +25%</p>'+
    '<p><strong style="color:#92bff0">蓝球</strong>　暴击/命中首领 +1 层，击杀 +1 · 每层暴击率 +3 点（最高 60%）· 满层下次暴击耗尽，伤害 ×1.25</p>'+
    '<p><strong style="color:#ee9b90">红球</strong>　击杀/受击 +1 层 · 坚决战吼每 5 威力 +1 · 每层承伤 −4% · 满层下次受击耗尽，减伤 30%</p>'+
    '</details>';
}

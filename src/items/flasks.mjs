// Flask system: 5 slots, PoE-style bases and affixes, auto-use modes.
export const FLASK_BASES=[
 {id:'life',name:'生命药剂',kind:'life',color:'#e05252',chargesMax:30,chargesUse:10,duration:5},
 {id:'mana',name:'魔力药剂',kind:'mana',color:'#4a7fd4',chargesMax:30,chargesUse:10,duration:5},
 {id:'hybrid',name:'混合药剂',kind:'hybrid',color:'#f0f0f0',chargesMax:30,chargesUse:12,duration:5},
 {id:'granite',name:'花岗岩药剂',kind:'utility',color:'#c9a86a',chargesMax:60,chargesUse:30,duration:6,stats:{armor:1500}},
 {id:'jade',name:'翠玉药剂',kind:'utility',color:'#4caf6d',chargesMax:60,chargesUse:30,duration:6,stats:{evasionRating:1500}},
 {id:'stibnite',name:'黑曜石药剂',kind:'utility',color:'#8a8f98',chargesMax:60,chargesUse:30,duration:6,stats:{block:.08,spellBlock:.08}},
 {id:'quartz',name:'石英药剂',kind:'utility',color:'#d8d8e8',chargesMax:60,chargesUse:30,duration:6,stats:{suppression:.1}},
 {id:'basalt',name:'玄武岩药剂',kind:'utility',color:'#7a6a55',chargesMax:60,chargesUse:30,duration:6,stats:{physicalReduction:.12}},
 {id:'ruby',name:'红玉药剂',kind:'utility',color:'#e05252',chargesMax:60,chargesUse:30,duration:6,stats:{fireResistance:.2,maxFireResistance:.05}},
 {id:'sapphire',name:'蓝玉药剂',kind:'utility',color:'#4a7fd4',chargesMax:60,chargesUse:30,duration:6,stats:{coldResistance:.2,maxColdResistance:.05}},
 {id:'topaz',name:'黄玉药剂',kind:'utility',color:'#e8c84a',chargesMax:60,chargesUse:30,duration:6,stats:{lightningResistance:.2,maxLightningResistance:.05}},
 {id:'amethyst',name:'紫晶药剂',kind:'utility',color:'#f0f0f0',chargesMax:60,chargesUse:30,duration:6,stats:{chaosResistance:.25}},
 {id:'diamond',name:'钻石药剂',kind:'utility',color:'#bfe8f0',chargesMax:60,chargesUse:20,duration:6,stats:{critChance:.08}},
 {id:'silver',name:'银瓶药剂',kind:'utility',color:'#c0c8d0',chargesMax:60,chargesUse:30,duration:6,stats:{onslaughtActive:1,attackSpeed:.1,castSpeed:.1}},
 {id:'gold',name:'金瓶药剂',kind:'utility',color:'#f0c040',chargesMax:60,chargesUse:30,duration:6,stats:{itemQuantity:.3,itemRarity:.3}},
 {id:'bismuth',name:'铋瓶药剂',kind:'utility',color:'#d48ab0',chargesMax:60,chargesUse:30,duration:6,stats:{fireResistance:.15,coldResistance:.15,lightningResistance:.15}},
 {id:'aquamarine',name:'海蓝宝石药剂',kind:'utility',color:'#5fd4c8',chargesMax:60,chargesUse:30,duration:6,stats:{coldResistance:.15,chillAvoidance:.5,freezeAvoidance:.5}},
 {id:'sulphur',name:'硫磺药剂',kind:'utility',color:'#e8a83a',chargesMax:60,chargesUse:30,duration:6,stats:{damagePct:.25,regen:30}},
];
export const flaskBase=id=>FLASK_BASES.find(b=>b.id===id);
const PREFIXES=[
 {id:'ample',name:'充沛的',stat:'chargesMaxPct',min:.2,max:.4,label:v=>`充能上限 +${Math.round(v*100)}%`},
 {id:'perpetual',name:'永恒的',stat:'chargeGainPct',min:.2,max:.4,label:v=>`充能获取 +${Math.round(v*100)}%`},
 {id:'chemists',name:'炼金师的',stat:'durationPct',min:.15,max:.3,label:v=>`持续时间 +${Math.round(v*100)}%`},
 {id:'experimenters',name:'实验者的',stat:'recoveryPct',min:.2,max:.4,label:v=>`回复量 +${Math.round(v*100)}%`},
 {id:'alchemists',name:'药剂师的',stat:'effectPct',min:.15,max:.25,label:v=>`效果 +${Math.round(v*100)}%`},
 {id:'masons',name:'石匠的',stat:'chargesUsePct',min:-.3,max:-.15,label:v=>`充能消耗 ${Math.round(v*100)}%`},
 {id:'flagellants',name:'鞭笞者的',stat:'chargeOnHit',min:1,max:2,label:v=>`被击中时获得 ${Math.round(v)} 点充能`},
];
const SUFFIXES=[
 {id:'staunching',name:'止血',stat:'bleedImmune',min:1,max:1,label:()=>'免疫流血'},
 {id:'dousing',name:'灭火',stat:'igniteImmune',min:1,max:1,label:()=>'免疫点燃'},
 {id:'grounding',name:'接地',stat:'shockImmune',min:1,max:1,label:()=>'免疫感电'},
 {id:'heat',name:'御寒',stat:'freezeImmune',min:1,max:1,label:()=>'免疫冰冻与冰缓'},
 {id:'curing',name:'解毒',stat:'poisonImmune',min:1,max:1,label:()=>'免疫中毒'},
 {id:'warding',name:'守护',stat:'curseImmune',min:1,max:1,label:()=>'免疫诅咒'},
 {id:'adrenaline',name:'肾上腺素',stat:'movementSpeed',min:.08,max:.15,label:v=>`移动速度 +${Math.round(v*100)}%`},
 {id:'finesse',name:'灵巧',stat:'attackSpeed',min:.05,max:.1,label:v=>`攻击速度 +${Math.round(v*100)}%`},
 {id:'celerity',name:'迅捷',stat:'castSpeed',min:.05,max:.1,label:v=>`施法速度 +${Math.round(v*100)}%`},
 {id:'reflexes',name:'反射',stat:'evasionRatingPct',min:.15,max:.3,label:v=>`闪避值 +${Math.round(v*100)}%`},
 {id:'iron-skin',name:'铁肤',stat:'armorPct',min:.15,max:.3,label:v=>`护甲 +${Math.round(v*100)}%`},
 {id:'warding-fire',name:'防火',stat:'fireResistance',min:.15,max:.25,label:v=>`火焰抗性 +${Math.round(v*100)}%`},
 {id:'warding-cold',name:'防寒',stat:'coldResistance',min:.15,max:.25,label:v=>`冰霜抗性 +${Math.round(v*100)}%`},
 {id:'warding-lightning',name:'防雷',stat:'lightningResistance',min:.15,max:.25,label:v=>`闪电抗性 +${Math.round(v*100)}%`},
 {id:'warding-chaos',name:'防蚀',stat:'chaosResistance',min:.1,max:.2,label:v=>`混沌抗性 +${Math.round(v*100)}%`},
 {id:'surgeons',name:'外科医生',stat:'critChancePct',min:.1,max:.2,label:v=>`暴击率 +${Math.round(v*100)}%`},
 {id:'gluttony',name:'暴食',stat:'regen',min:20,max:50,label:v=>`每秒回复 ${Math.round(v)} 生命`},
 {id:'stanching-stun',name:'镇定',stat:'stunAvoidance',min:.2,max:.4,label:v=>`避免眩晕几率 +${Math.round(v*100)}%`},
];
export function generateFlask(random,level,id){
  const pool=FLASK_BASES.filter(b=>b.kind!=='utility'||level>=8);
  const base=pool[Math.floor(random()*pool.length)];
  const rarity=random()<.45?'magic':'normal';
  const affixes=rarity==='magic'?rollMagicAffixes(random):[];
  const name=flaskName({baseId:base.id,affixes});
  // The id must come from the caller's seeded random stream alone: a
  // module-level counter made identical online/offline simulations in the
  // same process produce different flask ids.
  return {id:id||'flask-'+Math.floor(random()*1e9),baseId:base.id,name,level,rarity,quality:0,affixes};
}
export function flaskAffixLabel(affix){
  const def=[...PREFIXES,...SUFFIXES].find(d=>d.id===affix.id);
  return def?def.label(affix.value):affix.stat;
}
export function flaskChargesMax(flask){
  const base=flaskBase(flask.baseId);
  const pct=flask.affixes.filter(a=>a.stat==='chargesMaxPct').reduce((n,a)=>n+a.value,0);
  return Math.round(base.chargesMax*(1+pct)*(1+flask.quality/100));
}
export function flaskDuration(flask,stats={}){
  const base=flaskBase(flask.baseId);
  const pct=flask.affixes.filter(a=>a.stat==='durationPct').reduce((n,a)=>n+a.value,0);
  return base.duration*(1+pct)*(1+(stats.flaskDurationPct||0));
}
export function flaskEffectScale(flask,stats={}){
  const pct=flask.affixes.filter(a=>a.stat==='effectPct').reduce((n,a)=>n+a.value,0);
  return (1+pct)*(1+(stats.flaskEffectPct||0))*(1+flask.quality/100);
}
// Any flask effect currently on the player: life flask recovery, mana
// flask recovery, or an active utility/hybrid flask slot. Tinctures are
// not flasks for this purpose.
export function anyFlaskEffectActive(s){
  return s.flaskHealing>0||s.manaFlask?.remaining>0||
    (s.flasks||[]).some(slot=>slot?.flask&&slot.flask.kind!=='tincture'&&slot.activeUntil>s.elapsed);
}
// Stat bonuses from currently active utility flasks.
export function activeFlaskStats(s,stats={}){
  const out={};
  for(const slot of s.flasks||[]){
    if(!slot?.flask||slot.flask.kind==='tincture'||slot.activeUntil<=s.elapsed)continue;
    const base=flaskBase(slot.flask.baseId);
    const scale=flaskEffectScale(slot.flask,stats);
    for(const [k,v] of Object.entries(base.stats||{}))out[k]=(out[k]||0)+v*scale;
    for(const a of slot.flask.affixes){
      if(['chargesMaxPct','chargeGainPct','durationPct','recoveryPct','effectPct','chargesUsePct','chargeOnHit'].includes(a.stat))continue;
      out[a.stat]=(out[a.stat]||0)+a.value;
    }
  }
  return out;
}
export function newFlaskSlots(){
  return Array.from({length:5},()=>({flask:null,charges:0,activeUntil:0,mode:'full',threshold:40}));
}
// 每瓶独立的自动饮用逻辑：按生命/魔力百分比、充能满、效果结束，或关闭。
export const FLASK_MODES=[
 {id:'life',name:'生命低于',icon:'heart'},
 {id:'mana',name:'魔力低于',icon:'bolt'},
 {id:'full',name:'充能满',icon:'spark'},
 {id:'end',name:'效果结束',icon:'clock'},
 {id:'off',name:'不自动喝',icon:'close'},
];
export const flaskModeName=(mode,threshold)=>mode==='life'?`生命低于 ${threshold}% 自动喝`
  :mode==='mana'?`魔力低于 ${threshold}% 自动喝`
  :mode==='full'?'充能满自动喝':mode==='end'?'效果结束自动喝':'不自动喝';
export function defaultFlaskConfig(flask){
  const kind=flaskBase(flask.baseId)?.kind;
  if(kind==='life'||kind==='hybrid')return {mode:'life',threshold:40};
  if(kind==='mana')return {mode:'mana',threshold:40};
  return {mode:'full',threshold:40};
}
// hpPct/manaPct 为 0..1；active 表示本瓶效果（或同类回复）还在持续。
export function flaskShouldDrink(slot,{hpPct,manaPct,active}){
  if(!slot?.flask||active)return false;
  const use=flaskChargesUse(slot.flask);
  if(slot.charges<use)return false;
  const threshold=Math.min(95,Math.max(5,slot.threshold??40));
  switch(slot.mode){
    case 'life':return hpPct*100<threshold;
    case 'mana':return manaPct*100<threshold;
    case 'full':return slot.charges>=flaskChargesMax(slot.flask);
    case 'end':return true;
    default:return false;
  }
}

export function flaskName(flask){
  const base=flaskBase(flask.baseId);
  const pre=flask.affixes.find(a=>PREFIXES.some(d=>d.id===a.id));
  const suf=flask.affixes.find(a=>SUFFIXES.some(d=>d.id===a.id));
  return (pre?pre.name:'')+base.name+(suf?' · '+suf.name:'');
}
export function flaskChargesUse(flask){
  const base=flaskBase(flask.baseId);
  const pct=flask.affixes.filter(a=>a.stat==='chargesUsePct').reduce((n,a)=>n+a.value,0);
  return Math.max(1,Math.round(base.chargesUse*(1+pct)));
}
function rollAffix(random,pool,excludeIds){
  const options=pool.filter(d=>!excludeIds.includes(d.id));
  const def=options[Math.floor(random()*options.length)];
  return {id:def.id,name:def.name,stat:def.stat,value:def.min+random()*(def.max-def.min)};
}
function rollMagicAffixes(random){
  const affixes=[];
  // Original: magic flask gets 1 prefix and/or 1 suffix (1-2 mods).
  const firstPrefix=random()<.5;
  affixes.push(rollAffix(random,firstPrefix?PREFIXES:SUFFIXES,[]));
  if(random()<.7)affixes.push(rollAffix(random,firstPrefix?SUFFIXES:PREFIXES,[]));
  return affixes;
}
// Currency crafting on a flask. Returns error string or null on success.
// transmute normal->magic, alteration reroll magic, augment add missing
// side, scour -> normal, bauble quality +1 (cap 20).
export function craftFlask(flask,currencyId,random){
  if(currencyId==='transmute'){
    if(flask.rarity!=='normal')return '蜕变石只能用于普通药剂。';
    flask.rarity='magic';flask.affixes=rollMagicAffixes(random);
  }else if(currencyId==='alteration'){
    if(flask.rarity!=='magic')return '改造石只能用于魔法药剂。';
    flask.affixes=rollMagicAffixes(random);
  }else if(currencyId==='augment'){
    if(flask.rarity!=='magic')return '增幅石只能用于魔法药剂。';
    if(flask.affixes.length>=2)return '这瓶药剂已有两条词缀。';
    const hasPrefix=flask.affixes.some(a=>PREFIXES.some(d=>d.id===a.id));
    flask.affixes.push(rollAffix(random,hasPrefix?SUFFIXES:PREFIXES,flask.affixes.map(a=>a.id)));
  }else if(currencyId==='scour'){
    if(flask.rarity==='normal')return '这瓶药剂已经是普通的了。';
    flask.rarity='normal';flask.affixes=[];
  }else if(currencyId==='bauble'){
    if(flask.quality>=20)return '药剂品质已满。';
    flask.quality++;
  }else return '这种通货不能用于药剂。';
  flask.name=flaskName(flask);
  return null;
}
export const FLASK_CRAFT_CURRENCIES=['transmute','alteration','augment','scour','bauble'];

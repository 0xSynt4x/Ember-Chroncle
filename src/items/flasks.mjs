// Flask system: 5 slots, PoE-style bases and affixes, auto-use modes.
export const FLASK_BASES=[
 {id:'life',name:'生命药剂',kind:'life',color:'#e05252',chargesMax:30,chargesUse:10,duration:5},
 {id:'mana',name:'魔力药剂',kind:'mana',color:'#4a7fd4',chargesMax:30,chargesUse:10,duration:5},
 {id:'hybrid',name:'混合药剂',kind:'hybrid',color:'#b06fd4',chargesMax:30,chargesUse:12,duration:5},
 {id:'granite',name:'花岗岩药剂',kind:'utility',color:'#c9a86a',chargesMax:60,chargesUse:30,duration:6,stats:{armour:1500}},
 {id:'jade',name:'翠玉药剂',kind:'utility',color:'#4caf6d',chargesMax:60,chargesUse:30,duration:6,stats:{evasionRating:1500}},
 {id:'stibnite',name:'黑曜石药剂',kind:'utility',color:'#8a8f98',chargesMax:60,chargesUse:30,duration:6,stats:{block:.08,spellBlock:.08}},
 {id:'quartz',name:'石英药剂',kind:'utility',color:'#d8d8e8',chargesMax:60,chargesUse:30,duration:6,stats:{suppression:.1}},
 {id:'basalt',name:'玄武岩药剂',kind:'utility',color:'#7a6a55',chargesMax:60,chargesUse:30,duration:6,stats:{physicalDamageReduction:.12}},
 {id:'ruby',name:'红玉药剂',kind:'utility',color:'#e05252',chargesMax:60,chargesUse:30,duration:6,stats:{fireResist:.2,maxFireResist:.05}},
 {id:'sapphire',name:'蓝玉药剂',kind:'utility',color:'#4a7fd4',chargesMax:60,chargesUse:30,duration:6,stats:{coldResist:.2,maxColdResist:.05}},
 {id:'topaz',name:'黄玉药剂',kind:'utility',color:'#e8c84a',chargesMax:60,chargesUse:30,duration:6,stats:{lightningResist:.2,maxLightningResist:.05}},
 {id:'amethyst',name:'紫晶药剂',kind:'utility',color:'#9a5fd4',chargesMax:60,chargesUse:30,duration:6,stats:{chaosResist:.25}},
 {id:'diamond',name:'钻石药剂',kind:'utility',color:'#bfe8f0',chargesMax:60,chargesUse:20,duration:6,stats:{critChance:.08}},
 {id:'silver',name:'银瓶药剂',kind:'utility',color:'#c0c8d0',chargesMax:60,chargesUse:30,duration:6,stats:{onslaughtActive:1,attackSpeed:.1,castSpeed:.1}},
 {id:'gold',name:'金瓶药剂',kind:'utility',color:'#f0c040',chargesMax:60,chargesUse:30,duration:6,stats:{itemQuantity:.3,itemRarity:.3}},
 {id:'bismuth',name:'铋瓶药剂',kind:'utility',color:'#d48ab0',chargesMax:60,chargesUse:30,duration:6,stats:{fireResist:.15,coldResist:.15,lightningResist:.15}},
 {id:'aquamarine',name:'海蓝宝石药剂',kind:'utility',color:'#5fd4c8',chargesMax:60,chargesUse:30,duration:6,stats:{coldResist:.15,chillAvoidance:.5,freezeAvoidance:.5}},
 {id:'sulphur',name:'硫磺药剂',kind:'utility',color:'#e8a83a',chargesMax:60,chargesUse:30,duration:6,stats:{damagePct:.25,regen:30}},
];
export const flaskBase=id=>FLASK_BASES.find(b=>b.id===id);
const PREFIXES=[
 {id:'ample',name:'充沛的',stat:'chargesMaxPct',min:.2,max:.4,label:v=>`充能上限 +${Math.round(v*100)}%`},
 {id:'perpetual',name:'永恒的',stat:'chargeGainPct',min:.2,max:.4,label:v=>`充能获取 +${Math.round(v*100)}%`},
 {id:'chemists',name:'炼金师的',stat:'durationPct',min:.15,max:.3,label:v=>`持续时间 +${Math.round(v*100)}%`},
 {id:'experimenters',name:'实验者的',stat:'recoveryPct',min:.2,max:.4,label:v=>`回复量 +${Math.round(v*100)}%`},
 {id:'alchemists',name:'药剂师的',stat:'effectPct',min:.15,max:.25,label:v=>`效果 +${Math.round(v*100)}%`},
];
const SUFFIXES=[
 {id:'staunching',name:'止血',stat:'bleedImmune',min:1,max:1,label:()=>'免疫流血'},
 {id:'dousing',name:'灭火',stat:'igniteImmune',min:1,max:1,label:()=>'免疫点燃'},
 {id:'grounding',name:'接地',stat:'shockImmune',min:1,max:1,label:()=>'免疫感电'},
 {id:'heat',name:'御寒',stat:'freezeImmune',min:1,max:1,label:()=>'免疫冰冻'},
 {id:'curing',name:'解毒',stat:'poisonImmune',min:1,max:1,label:()=>'免疫中毒'},
 {id:'warding',name:'守护',stat:'curseImmune',min:1,max:1,label:()=>'免疫诅咒'},
 {id:'adrenaline',name:'肾上腺素',stat:'attackSpeed',min:.05,max:.1,label:v=>`攻击速度 +${Math.round(v*100)}%`},
 {id:'reflexes',name:'反射',stat:'evasionRatingPct',min:.15,max:.3,label:v=>`闪避值 +${Math.round(v*100)}%`},
 {id:'iron-skin',name:'铁肤',stat:'armourPct',min:.15,max:.3,label:v=>`护甲 +${Math.round(v*100)}%`},
];
export function generateFlask(random,level,id){
  const pool=FLASK_BASES.filter(b=>b.kind!=='utility'||level>=8);
  const base=pool[Math.floor(random()*pool.length)];
  const rarity=random()<.45?'magic':'normal';
  const affixes=[];
  if(rarity==='magic'){
    const pre=PREFIXES[Math.floor(random()*PREFIXES.length)];
    affixes.push({id:pre.id,name:pre.name,stat:pre.stat,value:pre.min+random()*(pre.max-pre.min)});
    if(random()<.7){
      const suf=SUFFIXES[Math.floor(random()*SUFFIXES.length)];
      affixes.push({id:suf.id,name:suf.name,stat:suf.stat,value:suf.min+random()*(suf.max-suf.min)});
    }
  }
  const name=(affixes[0]?.name?affixes[0].name:'')+base.name+(affixes[1]?.name?' · '+affixes[1].name:'');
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
// Stat bonuses from currently active utility flasks.
export function activeFlaskStats(s){
  const out={};
  for(const slot of s.flasks||[]){
    if(!slot?.flask||slot.activeUntil<=s.elapsed)continue;
    const base=flaskBase(slot.flask.baseId);
    const scale=flaskEffectScale(slot.flask);
    for(const [k,v] of Object.entries(base.stats||{}))out[k]=(out[k]||0)+v*scale;
    for(const a of slot.flask.affixes){
      if(['chargesMaxPct','chargeGainPct','durationPct','recoveryPct','effectPct'].includes(a.stat))continue;
      out[a.stat]=(out[a.stat]||0)+a.value;
    }
  }
  return out;
}
export function newFlaskSlots(){
  return Array.from({length:5},()=>({flask:null,charges:0,activeUntil:0,mode:'full'}));
}

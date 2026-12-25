// Hand-added bases missing from the locked PoB snapshot used by
// tools/import-pob-bases.mjs. Values (implicit ranges, level requirements)
// copied from vendor/PathOfBuilding-v2.67.2/src/Data/Bases/{belt,amulet,ring}.lua
// on 2026-12-25. Do not regenerate item-base-data.mjs from vendor; the
// generator's locked source differs. Each entry carries its PoB mod tags so
// pob-mods/corruption can resolve affix pools without index alignment.
const imp=(id,stats,shared)=>({id,stats,...(shared?{shared:true}:{})});
const st=(id,name,scale,min,max)=>({id,name,scale,min,max});
export const ITEM_BASE_EXTRA=[
 // —— 腰带 ——
 {id:'extra/belt/Vanguard Belt',slot:'belt',name:'先锋腰带',english:'Vanguard Belt',type:'Belt',twoHanded:false,socketLimit:0,requirements:{level:75,str:0,dex:0,int:0},dropLevel:75,properties:{},tags:['belt','default'],
  implicits:[imp('ArmourAndEvasionImplicitBelt1',[st('armor','护甲',1,260,320),st('evasionRating','闪避值',1,260,320)],true)]},
 {id:'extra/belt/Crystal Belt',slot:'belt',name:'水晶腰带',english:'Crystal Belt',type:'Belt',twoHanded:false,socketLimit:0,requirements:{level:79,str:0,dex:0,int:0},dropLevel:79,properties:{},tags:['belt','default'],
  implicits:[imp('IncreasedEnergyShieldImplicitBelt2',[st('energyShield','能量护盾',1,60,80)])]},
 // —— 项链 ——
 {id:'extra/amulet/Gold Amulet',slot:'amulet',name:'金光护身符',english:'Gold Amulet',type:'Amulet',twoHanded:false,socketLimit:0,requirements:{level:8,str:0,dex:0,int:0},dropLevel:8,properties:{},tags:['amulet','default'],
  implicits:[imp('ItemFoundRarityIncreaseImplicitAmulet1',[st('itemRarity','物品稀有度提高',0.01,12,20)])]},
 {id:'extra/amulet/Pearlescent Amulet',slot:'amulet',name:'珠光护身符',english:'Pearlescent Amulet',type:'Amulet',twoHanded:false,socketLimit:0,requirements:{level:8,str:0,dex:0,int:0},dropLevel:8,properties:{},tags:['amulet','default'],
  implicits:[imp('AllResistancesImplicitAmulet1',[st('resistance','元素抗性',0.01,8,10)])]},
 {id:'extra/amulet/Blue Pearl Amulet',slot:'amulet',name:'蓝珍珠护身符',english:'Blue Pearl Amulet',type:'Amulet',twoHanded:false,socketLimit:0,requirements:{level:77,str:0,dex:0,int:0},dropLevel:77,properties:{},tags:['amulet','default'],
  implicits:[imp('ManaRegenerationImplicitAmulet2',[st('manaRegenPct','魔力回复速度提高',0.01,48,56)])]},
 {id:'extra/amulet/Marble Amulet',slot:'amulet',name:'大理石护身符',english:'Marble Amulet',type:'Amulet',twoHanded:false,socketLimit:0,requirements:{level:74,str:0,dex:0,int:0},dropLevel:74,properties:{},tags:['amulet','default'],
  implicits:[imp('LifeRegenerationPercentImplicitAmulet1',[st('lifeRegenPct','每秒回复生命百分比',0.01,1.2,1.6)])]},
 {id:'extra/amulet/Seaglass Amulet',slot:'amulet',name:'海玻璃护身符',english:'Seaglass Amulet',type:'Amulet',twoHanded:false,socketLimit:0,requirements:{level:74,str:0,dex:0,int:0},dropLevel:74,properties:{},tags:['amulet','default'],
  implicits:[imp('EnergyShieldRechargeRateImplicitAmulet1',[st('energyShieldRechargePct','能量护盾充能速度提高',0.01,10,15)])]},
 // —— 戒指 ——
 {id:'extra/ring/Gold Ring',slot:'ring',name:'金光戒指',english:'Gold Ring',type:'Ring',twoHanded:false,socketLimit:0,requirements:{level:20,str:0,dex:0,int:0},dropLevel:20,properties:{},tags:['ring','default'],
  implicits:[imp('ItemFoundRarityIncreaseImplicitRing1',[st('itemRarity','物品稀有度提高',0.01,6,15)])]},
 {id:'extra/ring/Steel Ring',slot:'ring',name:'精钢戒指',english:'Steel Ring',type:'Ring',twoHanded:false,socketLimit:0,requirements:{level:80,str:0,dex:0,int:0},dropLevel:80,properties:{},tags:['ring','default'],
  implicits:[imp('AddedPhysicalDamageImplicitRing2',[st('attackMin','攻击附加物理伤害下限',1,3,4),st('attackMax','攻击附加物理伤害上限',1,10,14)])]},
 {id:'extra/ring/Opal Ring',slot:'ring',name:'蛋白石戒指',english:'Opal Ring',type:'Ring',twoHanded:false,socketLimit:0,requirements:{level:80,str:0,dex:0,int:0},dropLevel:80,properties:{},tags:['ring','default'],
  implicits:[imp('ElementalDamageImplicitRing1',[st('elementalDamagePct','元素伤害提高',0.01,15,25)])]},
 {id:'extra/ring/Vermillion Ring',slot:'ring',name:'朱红戒指',english:'Vermillion Ring',type:'Ring',twoHanded:false,socketLimit:0,requirements:{level:80,str:0,dex:0,int:0},dropLevel:80,properties:{},tags:['ring','default'],
  implicits:[imp('IncreasedLifePercentImplicitRing1',[st('hpPct','最大生命提高',0.01,5,7)])]},
 {id:'extra/ring/Cerulean Ring',slot:'ring',name:'天蓝戒指',english:'Cerulean Ring',type:'Ring',twoHanded:false,socketLimit:0,requirements:{level:80,str:0,dex:0,int:0},dropLevel:80,properties:{},tags:['ring','default'],
  implicits:[imp('IncreasedManaPercentImplicitRing1',[st('manaPct','最大魔力提高',0.01,8,10)])]},
 {id:'extra/ring/Iolite Ring',slot:'ring',name:'堇青石戒指',english:'Iolite Ring',type:'Ring',twoHanded:false,socketLimit:0,requirements:{level:80,str:0,dex:0,int:0},dropLevel:80,properties:{},tags:['ring','default'],
  implicits:[imp('ChaosDamageImplicitRing1',[st('chaosPct','混沌伤害提高',0.01,17,23)])]},
];

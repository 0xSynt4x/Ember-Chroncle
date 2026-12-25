// Atlas passive tree (original PoE values). Path of Building does not ship
// atlas tree data (its TreeData is the character tree only), so node names
// and values follow the PoE Wiki atlas passive listings (3.27-3.29):
// small Item Quantity 1%, Item Rarity 3% (+1% quantity on the combined
// nodes), Higher Map Tier Chance 5%, Map Pack Size 1%, Map Rare/Magic
// Monsters 5%, Shaping the Mountains/Skies 15% tier-up, Shaping the World
// 10% tier-up + 5% boss extra higher map, Shaping the Valleys additional
// random modifier, Mounting Modifiers 2% modifier effect per explicit
// modifier, Invasive Adversaries 6% modifier effect, Wandering Path and
// Meticulous Appraiser keystones. Only clusters whose mechanics exist in
// this game are present; league-mechanic clusters (Bestiary, Delve,
// Legion, ...) are deferred until those mechanics exist, not faked.
// Layout is a staged subset of the original tree shape: one centre start,
// connected branches, notables behind small nodes, keystones at branch
// ends. Effects use these keys: quantity, rarity, tierChance,
// bossExtraMapChance, mapDropChance, modifierEffectPerMod, modifierEffect,
// extraModifier, packSize, rareMonsters, magicMonsters, currencyChance.
const small=(id,name,text,effects,links)=>({id,kind:'small',name,pobName:name,text,effects,links});
const notable=(id,name,pobName,text,effects,links,extra={})=>({id,kind:'notable',name,pobName,text,effects,links,...extra});
const keystone=(id,name,pobName,text,effects,links)=>({id,kind:'keystone',name,pobName,text,effects,links});
export const ATLAS_START='atlas-start';
export const ATLAS_NODES=[
 {id:ATLAS_START,kind:'start',name:'异界起点',pobName:'Atlas Start',text:'异界天赋树起点。',effects:{},links:['q1','t1','m1','c1']},
 // Centre quantity / rarity wheel.
 small('q1','物品数量','地图内物品数量 +1%',{quantity:.01},[ATLAS_START,'q2','r1']),
 small('q2','物品数量','地图内物品数量 +1%',{quantity:.01},['q1','q3']),
 small('q3','物品数量与稀有度','地图内物品稀有度 +3%，物品数量 +1%',{rarity:.03,quantity:.01},['q2','q4','meticulous']),
 small('q4','物品数量','地图内物品数量 +1%',{quantity:.01},['q3','q5']),
 small('q5','物品数量与稀有度','地图内物品稀有度 +3%，物品数量 +1%',{rarity:.03,quantity:.01},['q4','wandering']),
 small('r1','物品稀有度','地图内物品稀有度 +2%',{rarity:.02},['q1','r2']),
 small('r2','物品稀有度','地图内物品稀有度 +2%',{rarity:.02},['r1','pack1']),
 small('pack1','怪物群规模','地图怪物群规模 +1%（未结算）',{packSize:.01},['r2','pack2']),
 small('pack2','怪物群规模','地图怪物群规模 +1%（未结算）',{packSize:.01},['pack1','invasive']),
 notable('invasive','入侵之敌','Invasive Adversaries','地图显式词缀效果 +6%；地图包含更多危险而丰厚的怪物群（后者未结算）',{modifierEffect:.06},['pack2'],{partial:true}),
 keystone('meticulous','一丝不苟的鉴定者','Meticulous Appraiser','地图物品数量词缀改为以 300% 的数值作用于物品稀有度',{},['q3']),
 keystone('wandering','漫游之径','Wandering Path','小型异界天赋效果 +100%；异界大天赋不生效',{},['q5']),
 // Shaping branch: map sustain.
 small('t1','更高阶地图几率','T1–15 地图掉落时 5% 几率升 1 阶',{tierChance:.05},[ATLAS_START,'t2']),
 small('t2','更高阶地图几率','T1–15 地图掉落时 5% 几率升 1 阶',{tierChance:.05},['t1','mountains','skies']),
 notable('mountains','塑山','Shaping the Mountains','T1–15 地图掉落时 15% 几率升 1 阶；地图稀有怪物 +10%（后者未结算）',{tierChance:.15,rareMonsters:.10},['t2','t3'],{partial:true}),
 notable('skies','塑天','Shaping the Skies','T1–15 地图掉落时 15% 几率升 1 阶；地图魔法怪物 +10%（后者未结算）',{tierChance:.15,magicMonsters:.10},['t2','t3'],{partial:true}),
 small('t3','更高阶地图几率','T1–15 地图掉落时 5% 几率升 1 阶',{tierChance:.05},['mountains','skies','valleys','world']),
 notable('valleys','塑谷','Shaping the Valleys','你的地图多一条随机词缀',{extraModifier:1},['t3']),
 notable('world','塑世','Shaping the World','T1–15 地图掉落时 10% 几率升 1 阶；最终地图首领 5% 几率掉落一张额外的高一阶地图',{tierChance:.10,bossExtraMapChance:.05},['t3']),
 // Modifier effect branch.
 small('m1','稀有怪物','地图稀有怪物 +5%（未结算）',{rareMonsters:.05},[ATLAS_START,'m2']),
 small('m2','稀有怪物','地图稀有怪物 +5%（未结算）',{rareMonsters:.05},['m1','mounting']),
 notable('mounting','叠加词缀','Mounting Modifiers','每条显式词缀使地图显式词缀效果 +2%',{modifierEffectPerMod:.02},['m2','m3']),
 small('m3','魔法怪物','地图魔法怪物 +5%（未结算）',{magicMonsters:.05},['mounting','m4']),
 small('m4','魔法怪物','地图魔法怪物 +5%（未结算）',{magicMonsters:.05},['m3','multiplying']),
 notable('multiplying','倍增词缀','Multiplying Modifiers','每使用一种不同的地图碎片，地图显式词缀效果 +3%（本游戏无碎片，未结算）',{},['m4'],{partial:true}),
 // Map / currency drop branch.
 small('c1','地图掉落','地图内地图掉落 +2%',{mapDropChance:.02},[ATLAS_START,'c2']),
 small('c2','地图掉落','地图内地图掉落 +2%',{mapDropChance:.02},['c1','c3']),
 small('c3','地图通货','最终地图首领 1% 几率掉落额外地图通货',{currencyChance:.01},['c2','c4']),
 small('c4','地图通货','最终地图首领 1% 几率掉落额外地图通货',{currencyChance:.01},['c3','c5']),
 small('c5','地图掉落','地图内地图掉落 +2%',{mapDropChance:.02},['c4']),
];

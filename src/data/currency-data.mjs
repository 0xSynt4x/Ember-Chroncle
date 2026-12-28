// Rates are local per-kill approximations, not unpublished GGG drop tables.
// Only original crafting currency that the current systems can truly settle
// is listed. Deferred families (essences, fossils, catalysts, oils,
// blessings, scarabs, cards, tattoos, omens, runegrafts, flask enchants,
// weapon/armour enchants, ...) have no placeholder entries: they return
// when their mechanism lands.
const stone=(id,name,description,rate,minLevel,group,targets)=>({id,name,description,rate,minLevel,group,targets});
export const EXTRA_CURRENCIES=[
  stone('chance','机会石','普通物品随机变为魔法、稀有；装备有 0.1% 成为传奇。',.006,1,'基础',['gear','map']),
  stone('binding','绑定石','普通装备变为稀有，并获得四连插槽（不超过基底插槽上限；无插槽部位只变稀有）。',.001,12,'基础',['gear']),
  stone('bauble','玻璃弹珠','在药剂详情中对单瓶药剂使用：品质 +1%，最高 20%。',.004,1,'品质',['flask']),
  stone('gemcutter','宝石匠的棱石','指定技能品质 +1%，最高 20%；主技能伤害或辅助效果提高。',.0007,20,'品质',['gem']),
  stone('regret','后悔石','每枚返还一个仍可保持连通的天赋点；全部重置按已投入点数消耗。',.002,12,'天赋',['account']),
  stone('horizon','地平石','重随机同阶地图的区域类型，保留品质与词缀。',.0015,50,'地图',['map']),
  stone('harbinger','先驱石','地图提升一阶，最高 T16；20% 额外获得同阶副本。',.0003,68,'地图',['map']),
  stone('vaal','瓦尔宝珠','不可逆。装备各 1/4 概率仅腐化、重铸显式（传奇不重铸）、追加一条限定隐式、白孔。地图另按地图规则，可能八词缀。',.0015,20,'腐化',['gear','map']),
  stone('sacred','神圣基石','在原基底范围内重随机护甲、闪避值或能量护盾。',.000003,68,'特殊',['gear']),
  stone('ancient','远古石','重随机同部位传奇模板与数值，保留物等。',.00008,68,'特殊',['gear']),
  stone('mirror','卡兰德的魔镜','复制一件非腐化稀有装备；副本无法再加工。',.00000002,80,'特殊',['gear']),
  stone('fracture','分裂石','至少四条词缀的稀有装备，随机永久锁定一条；不能有势力。',.0000008,80,'特殊',['gear']),
  stone('veiled-chaos','隐匿混沌石','重铸稀有装备的词缀，并保证一条隐匿词缀；分裂词缀保留，前后缀锁定工艺生效。',.00001,68,'特殊',['gear']),
  stone('veiled-exalt','隐匿崇高石','随机移除稀有装备的一条词缀，并添加一条隐匿词缀。已有隐匿或已揭露词缀不可用。',.000002,68,'特殊',['gear']),
  stone('shaper','塑界者的崇高石','稀有装备获得塑界势力，追加一条专属词缀。',.000004,68,'势力',['gear']),
  stone('elder','裂界者的崇高石','稀有装备获得裂界势力，追加一条专属词缀。',.000004,68,'势力',['gear']),
  stone('crusader','圣战者的崇高石','稀有装备获得圣战势力，追加一条专属词缀。',.000004,68,'势力',['gear']),
  stone('redeemer','救赎者的崇高石','稀有装备获得救赎势力，追加一条专属词缀。',.000004,68,'势力',['gear']),
  stone('hunter','狩猎者的崇高石','稀有装备获得狩猎势力，追加一条专属词缀。',.000004,68,'势力',['gear']),
  stone('warlord','督军的崇高石','稀有装备获得督军势力，追加一条专属词缀。',.000004,68,'势力',['gear']),
  stone('awakener','觉醒者之玉','消耗不同单势力的同部位稀有祭品。双方各保留一条可共存的势力词缀及其掷值，其余词缀重铸。',.0000008,80,'势力',['gear']),
  stone('dominance','支配宝珠','随机一条势力词缀升为升华词缀，并随机移除另一条势力词缀。需要至少两条势力词缀且其一可升华。',.0000015,80,'势力',['gear']),
  stone('eldritch-chaos','异能混沌石','异能装备重铸优势势力对应的一侧词缀。',.00006,68,'异能',['gear']),
  stone('eldritch-exalt','异能崇高石','异能装备在优势势力对应的一侧添加词缀。',.00004,68,'异能',['gear']),
  stone('eldritch-annul','异能剥离石','异能装备移除优势势力对应的一侧一条词缀。',.00005,68,'异能',['gear']),
  stone('conflict','冲突宝珠','两种异能基底词缀：一种升阶、另一种降阶或移除，最高六阶。',.000002,80,'异能',['gear']),
  ...['lesser','greater','grand','exceptional'].flatMap((rank,i)=>[
    stone(`${rank}-ember`,`${['低阶','高阶','宏伟','卓越'][i]}异能余烬`,`为无势力防具按权重抽取 ${i+1} 阶焚界者隐式，替换原基底或同侧隐式。标注「未结算」的效果仅供展示。`,[.0005,.00015,.00003,.000003][i],68,'异能',['gear']),
    stone(`${rank}-ichor`,`${['低阶','高阶','宏伟','卓越'][i]}异能灵液`,`为无势力防具按权重抽取 ${i+1} 阶灭界者隐式，替换原基底或同侧隐式。标注「未结算」的效果仅供展示。`,[.0005,.00015,.00003,.000003][i],68,'异能',['gear']),
  ]),
  stone('tainted-chaos','污秽混沌石','腐化非传奇装备：50% 重铸稀有词缀，50% 移除额外词缀。',.000015,50,'污秽',['gear']),
  stone('tainted-exalt','污秽崇高石','腐化稀有装备随机添加或移除一条非锁定词缀。',.000008,68,'污秽',['gear']),
  stone('tainted-whetstone','污秽磨刀石','腐化武器品质随机变化 −5% 至 +5%，范围 0–20%。',.00008,50,'污秽',['gear']),
  stone('tainted-armourer','污秽护甲片','腐化防御装备品质随机变化 −5% 至 +5%，范围 0–20%。',.00008,50,'污秽',['gear']),
  stone('tainted-jeweller','污秽工匠石','腐化装备重随机插槽数量，不超过基底上限；被移除插槽中的宝石回到宝石仓库。',.0001,50,'污秽',['gear']),
  stone('tainted-fusing','污秽链接石','腐化装备重随机插槽连接。',.0001,50,'污秽',['gear']),
  stone('tainted-chromatic','污秽幻色石','腐化装备重随机全部插槽颜色，可能出现白孔。',.0001,50,'污秽',['gear']),
  stone('tainted-teardrop','污秽神圣泪珠','腐化稀有装备每条非锁定词缀随机升阶或降阶，仍受物等约束。',.000001,80,'污秽',['gear']),
  stone('tainted-mythic','污秽神话石','腐化普通、魔法、稀有装备：50% 变为传奇，50% 销毁。',.000002,68,'污秽',['gear']),
  stone('jeweller','工匠石','重随机装备的插槽数量，不超过基底与物等上限；被移除插槽中的宝石回到宝石仓库。出售六孔装备可得 7 枚。',.006,1,'插槽',['gear']),
  stone('fusing','链接石','重随机装备的插槽连接；出售腐化六连装备可得 20 枚。',.004,1,'插槽',['gear']),
  stone('chromatic','幻色石','重随机装备的全部插槽颜色，偏向基底需求属性；出售红绿蓝相连装备可得。',.005,1,'插槽',['gear']),
  stone('transmute-shard','蜕变石碎片','出售普通装备获得，20 枚自动合成一枚蜕变石。',0,1,'碎片',[]),
  stone('alteration-shard','改造石碎片','出售魔法/稀有装备获得，20 枚自动合成一枚改造石。',0,1,'碎片',[]),
  stone('alchemy-shard','点金石碎片','出售传奇装备获得，20 枚自动合成一枚点金石。',0,1,'碎片',[]),
  stone('vaal-shard','瓦尔宝珠碎片','出售腐化装备获得，20 枚自动合成一枚瓦尔宝珠。',0,1,'碎片',[]),
  stone('chaos-shard','混沌石碎片','击杀掉落，20 枚自动合成一枚混沌石。',.00015,12,'碎片',[]),
  stone('regal-shard','富豪石碎片','击杀掉落，20 枚自动合成一枚富豪石。',.000075,12,'碎片',[]),
  stone('annul-shard','剥离石碎片','击杀掉落，20 枚自动合成一枚剥离石。',.000015,20,'碎片',[]),
  stone('exalt-shard','崇高石碎片','击杀掉落，20 枚自动合成一枚崇高石。',.000001,35,'碎片',[]),
  stone('fracture-shard','分裂石碎片','击杀掉落，20 枚自动合成一枚分裂石。',.00000004,80,'碎片',[]),
  stone('mirror-shard','卡兰德的魔镜碎片','击杀掉落，20 枚自动合成一面卡兰德的魔镜。',.000000001,80,'碎片',[]),
];

// Shards merge automatically at 20 -> 1 whole orb whenever they are
// granted (drops and vendor recipes alike).
export const SHARD_ORBS={
  'transmute-shard':'transmute',
  'alteration-shard':'alteration',
  'alchemy-shard':'alchemy',
  'vaal-shard':'vaal',
  'chaos-shard':'chaos',
  'regal-shard':'regal',
  'annul-shard':'annul',
  'exalt-shard':'exalt',
  'fracture-shard':'fracture',
  'mirror-shard':'mirror',
};

export const CURRENCY_GROUPS=['基础','品质','插槽','碎片','天赋','地图','腐化','势力','异能','污秽','特殊'];
export const UNIQUE_NAMES={weapon:['余烬守誓','夜歌之刃'],offhand:['不眠壁垒','渡鸦之翼'],helmet:['灰王之冠','星语面纱'],body:['长夜衣钵','薪火之躯'],gloves:['命运之握','焚星手套'],boots:['逐月者','无声之途'],belt:['余生之结','群山腰带'],amulet:['晨曦之泪','虚空低语'],ring1:['不落星环','赤砂之誓'],ring2:['归乡之环','寒潮之心']};

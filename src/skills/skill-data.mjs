import {WEAPON_TYPES} from '../core/class-rules.mjs';
import {MINION_GEM_DATA} from '../data/minion-gem-data.mjs';
import {MINION_SKILL_DESCRIPTIONS_ZH} from '../data/minion-skill-descriptions.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {POB_GEM_DEFINITIONS} from '../data/pob-gem-definitions.mjs';
import {GEM_NAMES_ZH} from '../data/gem-names-zh.mjs';
import {GEM_DESC_ZH} from '../data/gem-desc-zh.mjs';
import {ACTIVE_GEM_DESC_ZH} from '../data/active-gem-desc-zh.mjs';
import {POB_SUPPORT_GEMS} from '../data/pob-support-gem-catalog.mjs';
import {POB_ACTIVE_ADAPTERS} from './pob-active-adapters.mjs';
import {POB_PERSISTENT_EFFECT_GEMS} from './pob-persistent-effect-rules.mjs';
import {pobRuntimeSkill,pobActiveSkillEffects} from './pob-runtime-skills.mjs';
import {pobSupportEligible} from './pob-support-eligibility.mjs';
import {ANCESTRAL_TOTEMS} from './ancestral-totems.mjs';
import {ONSLAUGHT_SUPPORT_DEFINITION} from './restored-319-gems.mjs';
import {effectiveGemPhaseStatus,RETALIATION_DISCARDED_IDS} from './gem-scope.mjs';
import {post319GemVersion} from '../data/version-exclusions.mjs';

// These eight PoB spells have no weaponTypes or required shield/staff flags.
// Class equipment permissions are checked separately by the equip action.
const spellWeapons=Object.keys(WEAPON_TYPES);
// power = damage multiplier on this game's scale; interval = seconds per use.
// The early hand-authored skills below carry no hand-written effects/bonuses:
// registerSourceBackedManualSkill fills effects from the PoB gem rows
// (constantStats + per-level statValues) via sourceSkillEffects, so
// conversion shares, ailment chances and repeats grow with gem level/quality.
const skill=(id,name,description,type,power,interval,unlockLevel,icon,tags,weapons,effects={},bonuses={})=>({id,name,description,type,power,interval,unlockLevel,icon,tags,weapons,effects,bonuses});

export const SKILLS = [
  // —— 攻击 · 弓 ——
  skill('split','分裂箭','集中箭雨命中当前目标，首领受到 25% 额外直击伤害。','远程',1.2,.9,1,'bow',['攻击','投射物'],['bow']),
  skill('poison','腐蚀箭','射出一支箭，60% 物理伤害转化为混沌，落点留下持续 2 秒的腐蚀地面。','远程',1.0,1.4,10,'bow',['攻击','投射物','混沌','范围','持续'],['bow']),
  skill('tornado','龙卷射击','射出穿透箭，碎箭随即回击同一敌人一次。每段独立判定命中。','远程',.66,1,30,'wind',['攻击','投射物'],['bow']),
  skill('ice-shot','冰霜射击','射出一支箭，命中时 60% 物理伤害转化为冰霜。','远程',1.2,1.25,18,'snow',['攻击','投射物','冰霜','范围'],['bow']),
  // —— 攻击 · 近战 ——
  skill('cleave','劈砍','挥舞武器劈砍前方。仅限斧与剑。','近战',1.2,1.44,1,'axe',['攻击','近战','范围'],['axe','sword']),
  skill('double','双重打击','快速连续两次打击。','近战',.63,.9,5,'swords',['攻击','近战','连击'],['sword','dagger','claw']),
  skill('cyclone','旋风斩','引导旋转，持续攻击周围敌人。','近战',.6,.6,12,'wind',['攻击','近战','引导','范围','位移'],['axe','sword','mace','staff']),
  skill('reave','破空斩','挥砍前方敌人，重复使用扩大范围。仅限匕首、爪与单手剑。','近战',.82,.8,25,'dagger',['攻击','近战','范围'],['sword','dagger','claw']),
  skill('heavy','重击','奋力一击，有 20% 几率造成双倍伤害。','近战',1.6,1.84,1,'hammer',['攻击','近战'],['axe','mace','sword','staff','sceptre']),
  skill('viper','毒蛇打击','60% 物理伤害转化为混沌，60% 几率造成中毒。仅限爪、匕首与剑。','近战',.82,.9,1,'dagger',['攻击','近战','混沌','持续'],['dagger','claw','sword']),
  skill('smite','圣击','近战打击，50% 物理伤害转化为闪电并附加闪电伤害，有几率感电。','近战',1.05,1.3,1,'bolt',['攻击','近战','闪电'],['sceptre','mace','staff']),
  // —— 法术 ——
  skill('fireball','火球术','掷出火球爆炸。','法术',1.3,1.3,1,'flame',['法术','火焰','投射物','范围'],spellWeapons),
  skill('frost','霜寒脉冲','冰霜投射物，有几率冻结敌人。','法术',1.05,1.05,3,'snow',['法术','冰霜','投射物'],spellWeapons),
  skill('lightning','电弧','闪电弧线跳跃到附近敌人。','法术',1.16,1.2,8,'bolt',['法术','闪电'],spellWeapons),
  skill('summon','灵魂侍从','召唤骷髅战士。','召唤',1.3,1.3,15,'ghost',['法术','召唤'],spellWeapons),
  skill('meteor','陨星','火焰之雨坠落，落地时爆炸。','法术',2.2,2,20,'flame',['法术','火焰','范围'],spellWeapons),
  skill('divine','圣焰','引导聚集能量后释放，50% 物理伤害转化为闪电。','法术',1.3,1.3,35,'sun',['法术','闪电','引导'],spellWeapons),
  skill('void','灼热光线','引导火焰光束，持续灼烧当前敌人。','法术',1,.22,12,'spark',['法术','火焰','引导','持续'],spellWeapons),
  skill('soul-drain','灵体撕裂','穿透敌人的混沌投射物，施加独立的高额混沌持续伤害。','法术',.85,1.2,28,'ghost',['法术','混沌','投射物','持续'],spellWeapons),
];

const SOURCE_BACKED_DIRECT_ADAPTER_IDS=new Set([
  'pob-unearth','pob-spark','pob-ice-nova-alt-x','pob-ice-nova-alt-y','pob-ice-spear','pob-vaal-ice-nova',
]);

const POB_DIRECT_SKILLS=Object.entries(POB_ACTIVE_ADAPTERS).map(([id,adapter])=>{
  const {name,description,mechanics}=adapter;
  const damageType=mechanics?.hit?.damageType;
  if(!name||!description||!damageType)throw Error(`PoB 主动技能运行适配字段不完整：${id}`);
  const tags=[...new Set(adapter.tags)];
  const effects={damageType,damageBase:'pob-gem-level-rows'};
  if(Number.isFinite(mechanics.hit.moreMultiplier)){
    effects.moreDamageMultiplier=mechanics.hit.moreMultiplier;
  }
  for(const ailment of mechanics.ailments||[]){
    if(ailment.type==='freeze')effects.freeze=(ailment.chancePct||0)/100;
    if(ailment.type==='shock')effects.shock=(ailment.chancePct||0)/100;
    if(ailment.type==='chill')effects.chill=(ailment.chancePct||0)/100;
  }
  const native=mechanics.ailment;
  if(native?.type==='native-dot'){
    const levelStat=Object.keys(GEM_LEVEL_DATA[id]?.damageOverTimeStats||{})[0];
    if(!levelStat)throw Error(`PoB 主动技能缺少持续伤害等级行：${id}`);
    effects.nativeDot={kind:'native-dot',type:native.damageType,repeatPolicy:native.repeatPolicy??'strongest',
      duration:native.durationSeconds??native.baseDurationSeconds??1,
      qualityDuration:native.qualityDurationSecondsPerPercent??0,levelStat,
      ...(native.maxStacks?{maxStacks:native.maxStacks}:{})};
    if(native.spellDamage)effects.nativeDot.spellDamage=true;
  }
  if(mechanics.hit.targetHitsPerCast>1)effects.repeat=mechanics.hit.targetHitsPerCast;
  const actionType=tags.includes('攻击')?(tags.includes('近战')?'近战':'远程'):'法术';
  const icon=damageType==='fire'?'flame':damageType==='cold'?'snow':damageType==='lightning'?'bolt':damageType==='chaos'?'ghost':'dagger';
  const unlockLevel=GEM_LEVEL_DATA[id]?.requirements?.[0]??1;
  const result=skill(id,name,description,actionType,1,adapter.actionInterval.seconds,unlockLevel,icon,
    tags,adapter.allowedWeaponTypes,effects);
  result.pob={...adapter.pob,
    ...(SOURCE_BACKED_DIRECT_ADAPTER_IDS.has(id)?{sourceBacked:true,effect:adapter.pob.effectId}:{}),
    adapterStatus:'single-target-partial',
    supportedSourceEffects:[...(adapter.supportedSourceEffects||[])],unsupportedMechanics:[...adapter.unsupportedMechanics]};
  return result;
});
SKILLS.push(...POB_DIRECT_SKILLS);

// Shared catalogue merge for runtime-shell actives joining SKILLS:
// the hand-written Chinese description wins over the runtime shell's
// own text (nullish only — an empty string would be kept), and an id
// already in SKILLS is never pushed twice (its description is still
// overwritten, matching the previous per-batch loops). Registration
// order is the caller's id order, which fixes shop/drop pool order.
function registerRuntimeActives(ids, descriptionsZh, label) {
  for (const id of ids) {
    const runtime = pobRuntimeSkill(id);
    if (!runtime) throw Error(label + '主动技能缺少运行定义：' + id);
    runtime.description = descriptionsZh[id] ?? runtime.description;
    if (!SKILLS.some(gem => gem.id === id)) SKILLS.push(runtime);
  }
}

// Trap/mine/banner actives wired 2026-12-27: source-backed runtime
// shells join SKILLS so the shop/drop/starter pools (which read
// SKILLS+SUPPORTS) carry them. Transfigured variants stay out of the
// pools via the alt rule; Smoke Mine stays discarded (movement).
const TRAP_MINE_BANNER_ACTIVE_IDS=[
  'pob-bear-trap','pob-blade-trap','pob-conversion-trap','pob-explosive-trap',
  'pob-fire-trap','pob-flamethrower-trap','pob-ice-trap','pob-lightning-spire-trap',
  'pob-lightning-trap','pob-seismic-trap','pob-siphoning-trap','pob-vaal-lightning-trap',
  'pob-icicle-mine','pob-pyroclast-mine','pob-stormblast-mine','pob-gem-detonate-mines',
  'pob-war-banner','pob-dread-banner','pob-defiance-banner',
];
const TRAP_MINE_BANNER_DESCRIPTIONS_ZH={
  'pob-bear-trap':'投掷捕熊陷阱，触发时造成物理伤害并使敌人减速，期间敌人从陷阱与地雷承受更多伤害。',
  'pob-blade-trap':'投掷飞刃陷阱，触发时旋转并对周围敌人造成武器伤害。',
  'pob-conversion-trap':'投掷转化陷阱，触发时使敌人倒戈攻击同伴一段时间。',
  'pob-explosive-trap':'投掷爆裂陷阱，触发时爆炸并产生多次次级爆炸。',
  'pob-fire-trap':'投掷火焰陷阱，触发时爆炸并留下燃烧地面。',
  'pob-flamethrower-trap':'投掷喷火陷阱，触发后持续喷射火焰。',
  'pob-ice-trap':'投掷冰霜陷阱，触发时对范围造成冰霜伤害。',
  'pob-lightning-spire-trap':'投掷电塔陷阱，触发后持续射出闪电束。',
  'pob-lightning-trap':'投掷闪电陷阱，触发时射出多道闪电投射物。',
  'pob-seismic-trap':'投掷地震陷阱，触发后连续引发多次地震波。',
  'pob-siphoning-trap':'投掷虹吸陷阱，触发后连接敌人造成冰霜持续伤害并回复生命与魔力。',
  'pob-vaal-lightning-trap':'投掷瓦尔闪电陷阱，触发时射出闪电并留下感电地面。',
  'pob-icicle-mine':'布置冰锥地雷，引爆时射出冰锥投射物；武装时降低附近敌人暴击抗性。',
  'pob-pyroclast-mine':'布置火山地雷，引爆时喷发火焰投射物；武装时使附近敌人火焰暴露。',
  'pob-stormblast-mine':'布置风暴爆破地雷，引爆时造成闪电范围伤害；武装时敌人承受更多伤害。',
  'pob-gem-detonate-mines':'立即连锁引爆全部已布置的地雷。',
  'pob-war-banner':'插下战争旗帜，消耗全部英勇，提高近战物理伤害与命中，消耗越多效果越强。',
  'pob-dread-banner':'插下恐惧旗帜，消耗全部英勇，提高格挡几率，格挡时回复生命。',
  'pob-defiance-banner':'插下抗争旗帜，消耗全部英勇，提高移动速度与法术压制。',
};
registerRuntimeActives(TRAP_MINE_BANNER_ACTIVE_IDS, TRAP_MINE_BANNER_DESCRIPTIONS_ZH, '陷阱/地雷/旗帜');

// Chaos spell actives (3.19): these in-scope gems had runtime/curse
// settlement but never joined SKILLS, so shop/drop/starter pools (which
// read SKILLS+SUPPORTS) missed 13 of the 19 chaos+spell gems. Vaal
// Blight joins for drops only; shop sellable excludes Vaal tags.
const CHAOS_SPELL_ACTIVE_IDS=[
  'mechanic-curse-abyss','pob-desecrate','pob-contagion','pob-wither',
  'pob-blight','pob-vaal-blight','pob-bane','pob-plague-bearer',
  'pob-void-sphere','pob-hexblast','pob-voltaxic-burst',
  'pob-forbidden-rite','pob-alchemists-mark',
];
const CHAOS_SPELL_DESCRIPTIONS_ZH={
  'mechanic-curse-abyss':'诅咒一片区域内的敌人，降低其混沌抗性。',
  'pob-desecrate':'在目标区域召唤尸体，并对敌人造成混沌持续伤害。',
  'pob-contagion':'使敌人感染混沌持续伤害，敌人死亡时传染给附近敌人。',
  'pob-wither':'引导释放凋零，使敌人叠加凋零层数，承受更多混沌伤害。',
  'pob-blight':'引导释放枯萎，对前方敌人造成混沌持续伤害并使其减速。',
  'pob-vaal-blight':'瓦尔技能：释放枯萎新星，对周围敌人造成混沌持续伤害并使其减速。',
  'pob-bane':'对敌人施加混沌持续伤害，并触发相连的咒术诅咒。',
  'pob-plague-bearer':'储存中毒伤害，开启后对周围敌人造成混沌持续伤害。',
  'pob-void-sphere':'召唤虚空法球，持续对周围敌人造成物理与混沌伤害。',
  'pob-hexblast':'引爆敌人身上的咒术，造成混沌范围伤害。',
  'pob-voltaxic-burst':'延迟后爆发，对周围敌人造成混沌与闪电伤害。',
  'pob-forbidden-rite':'牺牲生命释放混沌投射物，命中时造成范围伤害。',
  'pob-alchemists-mark':'标记敌人，点燃或中毒的敌人死亡时留下对应地面。',
};
registerRuntimeActives(CHAOS_SPELL_ACTIVE_IDS, CHAOS_SPELL_DESCRIPTIONS_ZH, '混沌法术');

// Ancestral Warchief / Protector restored from 3.19 (user decision
// 2026-12-28): absent from the PoB snapshot, so their shells are built
// from src/skills/ancestral-totems.mjs and join SKILLS so the
// shop/drop/starter pools carry them like every other active gem.
for(const totem of Object.values(ANCESTRAL_TOTEMS)){
  if(SKILLS.some(gem=>gem.id===totem.id))continue;
  const entry=skill(totem.id,totem.name,totem.description,'近战',1,1,
    totem.unlockLevel,'axe',[...totem.tags],[...totem.weapons],
    {ancestorTotem:{buffKind:totem.buffKind,duration:totem.duration,
      placementSpeedPct:totem.placementSpeedPct,
      attackSpeedFactor:totem.attackSpeedFactor}});
  entry.attributeColors=['red'];
  entry.phaseStatus='in-scope';
  entry.pob={effect:totem.effectId,metadataId:totem.metadataId,
    name:totem.englishName,gemTags:[...totem.gemTags],
    skillTypes:[...totem.skillTypes],phaseStatus:'in-scope',
    source:'3.19 (PoE Wiki history)',restored319:true};
  SKILLS.push(entry);
}

// These PoB minion-tagged active gems are automatic main-skill actions, but
// their ally-targeting and sacrifice effects still need runtime integration.
const automaticMinionActions = [
  {
    id:'flesh-offering', name:'血肉祭献', pobName:'Flesh Offering', effect:'FleshOffering',
    unlockLevel:12, interval:1, icon:'ghost', tags:['法术','召唤','持续','祭献'],
    pobTags:['minion','intelligence','grants_active_skill','spell','duration'],
    skillTypes:['Spell','Buff','Duration','Triggerable','Minion','Trappable','Mineable','Totemable','Offering'],
    description:'消耗尸体，为召唤生物提高攻击速度、施法速度与移动速度。',
    automaticUse:{kind:'offering',target:'all-minions',consume:'corpse'},
  },
  {
    id:'bone-offering', name:'骨制祭献', pobName:'Bone Offering', effect:'BoneOffering',
    unlockLevel:12, interval:1, icon:'skull', tags:['法术','召唤','持续','祭献'],
    pobTags:['minion','intelligence','grants_active_skill','spell','duration'],
    skillTypes:['Spell','Buff','Duration','Triggerable','Minion','Trappable','Mineable','Totemable','Offering'],
    description:'消耗尸体，为召唤生物提供攻击格挡与法术格挡。',
    automaticUse:{kind:'offering',target:'all-minions',consume:'corpse'},
  },
  {
    id:'spirit-offering', name:'灵体祭献', pobName:'Spirit Offering', effect:'SpiritOffering',
    unlockLevel:12, interval:1, icon:'spark', tags:['法术','召唤','持续','祭献'],
    pobTags:['minion','intelligence','grants_active_skill','spell','duration'],
    skillTypes:['Spell','Buff','Duration','Triggerable','Minion','Trappable','Mineable','Totemable','Offering'],
    description:'消耗尸体，提高召唤生物的暴击率与暴击伤害。',
    automaticUse:{kind:'offering',target:'all-minions',consume:'corpse'},
  },
  {
    id:'dark-pact', name:'黑暗交易', pobName:'Dark Bargain', effect:'DarkPact',
    unlockLevel:28, interval:.5, icon:'ghost', tags:['法术','召唤','范围','连锁','混沌','新星'],
    pobTags:['minion','intelligence','grants_active_skill','spell','area','chaining','chaos','nova'],
    skillTypes:['Spell','Damage','Mineable','Totemable','Area','Trappable','Triggerable','Multicastable','Chains','Chaos','Minion','CanRapidFire','AreaSpell','Nova'],
    description:'牺牲附近骷髅的生命造成混沌范围伤害；附近没有骷髅时改为牺牲自身生命。',
    automaticUse:{kind:'sacrifice-spell',target:'skeleton-chain-or-player'},
  },
  {
    id:'bodyswap-sacrifice', name:'祭献之尸术', pobName:'Bodyswap of Sacrifice', effect:'BodyswapAltX',
    unlockLevel:10, interval:.65, icon:'flame', tags:['法术','召唤','位移','范围','火焰','旅行'],
    pobTags:['intelligence','grants_active_skill','movement','spell','area','fire','travel','minion'],
    skillTypes:['Movement','Spell','Damage','Area','Totemable','Mineable','Trappable','Triggerable','Fire','AreaSpell','Travel','Minion'],
    description:'以敌人或可伤害召唤生物为目标造成火焰范围伤害；牺牲召唤生物时会追加其生命相关的爆炸。',
    automaticUse:{kind:'sacrifice-movement-spell',target:'minion-first-then-enemy',destroysMinion:true},
  },
].map(action => {
  const result = skill(action.id,action.name,action.description,'法术',0,action.interval,action.unlockLevel,action.icon,action.tags,spellWeapons,{
    automaticUse:{mode:'idle-main-skill',...action.automaticUse},
  });
  result.pob={name:action.pobName,effect:action.effect,source:'Skills/act_int.lua',gemMetadataId:`Metadata/Items/Gems/SkillGem${action.effect}`,
    gemTags:action.pobTags,skillTypes:action.skillTypes};
  return result;
});
SKILLS.push(...automaticMinionActions);

const minionIcons={
  zombie:'ghost',spectre:'ghost',skeleton:'skull','skeleton-archer':'bow','skeleton-mage':'spark',
  'sentinel-of-dominance':'sword','sentinel-of-absolution':'sun','sentinel-of-purity':'sun',
  'animated-guardian':'shield','animated-weapon':'swords','raging-spirit':'flame',
  'agony-crawler':'spider','bow-clone':'bow',golem:'stone','holy-relic':'sun',
  'skitterbot':'gear',reaper:'scythe','holy-armament':'sword',
};
const pobWeaponTypes={
  'One Handed Axe':'axe','Two Handed Axe':'axe',
  'One Handed Mace':'mace','Two Handed Mace':'mace',
  'One Handed Sword':'sword','Two Handed Sword':'sword','Thrusting One Handed Sword':'sword',
  Claw:'claw',Dagger:'dagger',Bow:'bow',Wand:'wand',Staff:'staff',Sceptre:'sceptre',
};
const pobTagNames={
  attack:'攻击',spell:'法术',minion:'召唤',duration:'持续',area:'范围',projectile:'投射物',
  melee:'近战',bow:'弓',movement:'位移',travel:'旅行',fire:'火焰',cold:'冰霜',
  lightning:'闪电',chaos:'混沌',physical:'物理',herald:'捷',aura:'光环',critical:'暴击',vaal:'瓦尔',trap:'陷阱',mine:'地雷',totem:'图腾',
  strike:'打击',slam:'猛击',guard:'守卫',link:'连接',arcane:'奥术',golem:'魔像',
  mark:'印记',brand:'烙印',banner:'旗帜',orb:'法球',nova:'新星',chaining:'连锁',
  hex:'咒术',curse:'诅咒',warcry:'战吼',stance:'姿态',channelling:'引导',trigger:'触发',
  random_element:'随机元素',
};
const actorAttackMode=tags=>{
  if(tags.includes('melee'))return 'melee';
  if(tags.includes('ranged'))return 'ranged';
  if(tags.includes('caster'))return 'spell';
  return 'none';
};
const statTotal=(source,pattern)=>Object.entries(source||{}).filter(([key])=>pattern.test(key)).reduce((sum,[,value])=>sum+value,0);
const localMinionType=({Attack:'攻击',Spell:'法术',CreatesMinion:'召唤',Melee:'近战',MeleeSingleTarget:'近战',Projectile:'投射物',ProjectileSpeed:'投射物',Area:'范围',Nova:'范围',Duration:'持续',Fire:'火焰',CausesBurning:'火焰',Cold:'冰霜',ChillingArea:'冰霜',Lightning:'闪电',Chaos:'混沌',Physical:'物理',Movement:'位移',Travel:'位移',RangedAttack:'远程',DamageOverTime:'持续',Triggered:'触发',Trapped:'陷阱',RemoteMined:'地雷',SummonsTotem:'图腾',Warcry:'战吼'});
function minionSkill(gem){
  const data=gem.pob;
  const primaryActors=data.minionIds?.length?new Set(data.minionIds):null;
  const actorOptions=Object.entries(data.actors||{})
    .filter(([id])=>!primaryActors||primaryActors.has(id))
    .map(([id,actor])=>({id,...actor}));
  const actorSets={
    'summon-skeletons':['RaisedSkeleton'],
    'summon-skeletons-archers':['RaisedSkeletonArcher'],
    'summon-skeletons-mages':['RaisedSkeletonCaster'],
    'absolution':['AbsolutionTemplarJudge'],
    'absolution-inspiring':['AbsolutionTemplarJudge'],
    'vaal-absolution':['AbsolutionTemplarJudgeVaal'],
    'summon-skitterbots':['SkitterbotCold','SkitterbotLightning'],
    'dominating-blow':['AxisEliteSoldierDominatingBlow'],
    'dominating-blow-inspiring':['AxisEliteSoldierDominatingBlow'],
    'vaal-domination':['AxisEliteSoldierDominatingBlowVaal'],
  };
  const actors=actorSets[gem.id]
    ? actorOptions.filter(value=>actorSets[gem.id].includes(value.id))
    : actorOptions;
  const actor=actors[0];
  const constantStats=data.constantStats;
  const levelOne=data.levelRows[0];
  const countStats=data.stats.filter(stat=>/number_of_.*_to_summon/.test(stat));
  let limitStats=[...new Set([...data.stats,...Object.keys(constantStats)].filter(stat=>
    /^base_number_of_.*_allowed$/.test(stat)||/^base_max_number_of_/.test(stat)||
    /^base_.*maximum_number_of_/.test(stat)||/^display_max_/.test(stat)))];
  if(gem.id==='absolution'||gem.id==='absolution-inspiring')limitStats=limitStats.filter(stat=>stat==='base_max_number_of_absolution_sentinels');
  if(gem.id==='vaal-absolution')limitStats=limitStats.filter(stat=>stat==='display_max_upgraded_sentinels_of_absolution');
  const countByActor=Object.fromEntries(countStats.map(stat=>{
    const actorId=stat.includes('archer')?actors.find(value=>/Archer/.test(value.id))?.id
      :stat.includes('mage')?actors.find(value=>/Caster|Mage/.test(value.id))?.id
      :stat.includes('melee')?gem.id==='vaal-summon-skeletons'
        ?actors.find(value=>value.id==='RaisedSkeletonMeleeVaal')?.id
        :actors.find(value=>value.id==='RaisedSkeleton')?.id
      :actors.length===1?actors[0].id:undefined;
    return [actorId||stat,stat];
  }));
  const sourceCountStat=data.stats.find(stat=>/raise_up_to_X_weapons/.test(stat));
  const cloneCountStat=Object.keys(constantStats).find(stat=>/^base_number_of_.*_clones$/.test(stat));
  const spawnCount=statTotal(levelOne?.statValues,/number_of_.*_to_summon/);
  const count=gem.id==='summon-skitterbots'?{SkitterbotCold:1,SkitterbotLightning:1}
    :sourceCountStat?levelOne?.statValues[sourceCountStat]??1
    :spawnCount||constantStats.number_of_monsters_to_summon||1;
  const maxCount=limitStats.length===1
    ?levelOne?.statValues[limitStats[0]]??constantStats[limitStats[0]]
    :limitStats.reduce((sum,stat)=>sum+(levelOne?.statValues[stat]??constantStats[stat]??0),0)||undefined;
  const durationStat=['base_secondary_skill_effect_duration','base_skill_effect_duration','spectres_have_base_duration_ms']
    .find(stat=>Number.isFinite(constantStats[stat]));
  const durationMs=durationStat?constantStats[durationStat]:undefined;
  const cooldown=levelOne?.cooldown||0;
  const cloneLimit=gem.kind==='bow-clone'&&durationMs&&cooldown?Math.ceil(durationMs/1000/cooldown):undefined;
  const actorLevelStat=data.stats.find(stat=>stat==='base_display_minion_actor_level'||stat==='raised_spectre_level');
  const minionTags=[...new Set((data.minionSkillTypes||[]).map(type=>localMinionType[type]).filter(Boolean))];
  const reservationRows=data.levelRows.map(row=>({manaPercent:row.manaReservationPercent||0,lifePercent:row.lifeReservationPercent||0}));
  const hasReservation=reservationRows.some(row=>row.manaPercent||row.lifePercent);
  const tags=[...new Set(data.gemTags.map(tag=>pobTagNames[tag]).filter(Boolean))];
  if(!tags.includes('召唤'))tags.push('召唤');
  if(data.skillTypes.includes('Attack')&&!tags.includes('攻击'))tags.push('攻击');
  if(data.skillTypes.includes('Spell')&&!tags.includes('法术'))tags.push('法术');
  if(gem.kind==='holy-armament'&&gem.variant==='base')tags.push('近战');
  const type=tags.includes('攻击')?(data.skillTypes.includes('Melee')?'近战':'远程'):'召唤';
  let weapons=data.allowedWeaponTypes?.length
    ? [...new Set(data.allowedWeaponTypes.map(name=>pobWeaponTypes[name]).filter(Boolean))]
    : Object.keys(WEAPON_TYPES);
  const proxyRequirements=gem.idleSimulation.requirements;
  if(proxyRequirements.includes('ranged-weapon-item-or-lingering-blade')){
    weapons=weapons.filter(type=>type==='bow'||type==='wand');
  }
  const minion={
    family:gem.sourceFamily,kind:gem.kind,actor:actor?.id??null,actors,variant:gem.variant,
    operation:gem.operation,trigger:gem.idleSimulation.trigger,placement:gem.idleSimulation.placement,
    sourceId:gem.id,
    levelDataId:gem.id==='summon-skeletons'?'summon':gem.id,
    limit:gem.id==='summon-skitterbots'?2:maxCount??cloneLimit??1,count,duration:durationMs==null?undefined:durationMs/1000,
    limitStat:limitStats.length===1?limitStats[0]:actor?.limit,
    limitStats,limitByStat:Object.fromEntries(limitStats.map(stat=>[stat,levelOne?.statValues[stat]??constantStats[stat]??null])),
    limitMultiplier:gem.id==='summon-skitterbots'?2:undefined,
    countStat:countStats.length===1?countStats[0]:undefined,
    countStats:countStats.length>1?countByActor:countStats.length===1?countStats:undefined,
    durationStat,durationByLevel:data.levelRows.map(()=>durationMs==null?undefined:durationMs/1000),actorLevelStat,
    interval:actor?.attackTime,castInterval:data.castTime??undefined,cooldown:cooldown||undefined,
    baseLife:actor?.life,baseDamage:actor?.damage,damageType:null,
    attackMode:gem.kind==='holy-armament'?'weapon':actor?actorAttackMode(actor.monsterTags):'none',
    retarget:gem.operation==='spawn'&&gem.idleSimulation.trigger!=='reservation',
    corpseProxy:proxyRequirements.some(value=>value.includes('corpse'))?{required:true,automatic:true}:undefined,
    weaponProxy:proxyRequirements.some(value=>value.includes('weapon'))?{required:true,automatic:true}:undefined,
    minionSkillTypes:minionTags,
    reservation:hasReservation?reservationRows[0]:undefined,
    reservationByLevel:hasReservation?reservationRows:undefined,
    reservationStats:hasReservation?['manaReservationPercent','lifeReservationPercent']:undefined,
    supportCompatibility:{
      skillTypes:data.skillTypes.map(type=>localMinionType[type]).filter(Boolean),
      minionSkillTypes:minionTags,
      cannotBeSupported:data.cannotBeSupported,
      sourceTags:data.gemTags,
    },
    actorOptions,
    actorSelection:gem.id==='raise-spectre'?'corpse':gem.id.startsWith('dominating-blow')?'enemy-rarity':undefined,
    conditions:{sourceRequirements:proxyRequirements,actors:actorOptions.map(({id})=>id),reservation:hasReservation,
      actorSelection:gem.id==='raise-spectre'?'corpse':gem.id.startsWith('dominating-blow')?'enemy-rarity':undefined,
      requiresCorpse:gem.id==='raise-spectre'},
  };
  if(gem.id==='vaal-summon-skeletons'){
    const meleeActor=actors.find(value=>/Melee/.test(value.id))?.id||'RaisedSkeletonMeleeVaal';
    minion.count={[meleeActor]:constantStats.number_of_leader_skeletons_to_summon+levelOne.statValues.number_of_melee_skeletons_to_summon,
      RaisedSkeletonArcherVaal:levelOne.statValues.number_of_archer_skeletons_to_summon,
      RaisedSkeletonCaster:levelOne.statValues.number_of_mage_skeletons_to_summon};
    minion.countConstantStats={[meleeActor]:'number_of_leader_skeletons_to_summon'};
    minion.countStats=data.countStatsByActor||{[meleeActor]:'number_of_melee_skeletons_to_summon',
      RaisedSkeletonArcherVaal:'number_of_archer_skeletons_to_summon',RaisedSkeletonCaster:'number_of_mage_skeletons_to_summon'};
    minion.baseLife=undefined;minion.baseDamage=undefined;minion.interval=undefined;
  }
  if(data.countStatsByActor&&Object.keys(data.countStatsByActor).length>1)minion.countStats=data.countStatsByActor;
  if(data.countConstantStatsByActor&&Object.keys(data.countConstantStatsByActor).length)minion.countConstantStats=data.countConstantStatsByActor;
  if(gem.kind==='bow-clone'){
    minion.limitStat=undefined;
    minion.limit=cloneLimit;
    minion.limitPolicy='duration-cooldown';
    minion.cloneActionCountStat=cloneCountStat;
  }
  if(gem.sourceFamily==='dominating-blow'&&gem.variant!=='vaal'){
    minion.limitStat='base_max_number_of_dominated_normal_monsters';
    minion.limit=constantStats[minion.limitStat];
    minion.limitsByRarity={normal:constantStats.base_max_number_of_dominated_normal_monsters,
      magic:constantStats.base_max_number_of_dominated_magic_monsters,
      rare:constantStats.base_max_number_of_dominated_rare_monsters,
      vaal:constantStats.base_max_number_of_vaal_dominated_monsters};
  }
  if(gem.id==='absolution'||gem.id==='absolution-inspiring')minion.limitStat='base_max_number_of_absolution_sentinels';
  if(gem.id==='vaal-absolution')minion.limitStat='display_max_upgraded_sentinels_of_absolution';
  if(gem.id==='summon-skitterbots'){
    minion.limitStat='display_skitterbot_limit_per_type';
    minion.limitPolicy='per-actor';minion.conditions.invulnerable=true;
    minion.baseLife=undefined;minion.baseDamage=0;minion.interval=undefined;
  }
  if(gem.id.startsWith('raise-spectre')){
    minion.actorSelection='corpse';minion.conditions.actorSelection='corpse';minion.conditions.requiresCorpse=true;
  }
  if(gem.kind==='reaper'&&gem.variant==='eviscerating')minion.attackMode='none';
  if(gem.kind==='skitterbot')minion.attackMode='none';
  if(gem.kind==='bow-clone'||gem.kind==='animated-weapon')minion.attackMode='weapon';
  const skillId=gem.id==='summon-skeletons'?'summon':gem.id;
  const name=gem.name;
  const sourceDescription=MINION_SKILL_DESCRIPTIONS_ZH[gem.id]??data.description;
  const description=gem.id==='summon-skeletons'
    ?'自动召唤骷髅战士并令其攻击敌人，持续时间结束后消失。'
    :sourceDescription;
  const interval=Math.max(.1,data.castTime??1);
  return skill(skillId,name,description,type,1,interval,levelOne?.levelRequirement??1,minionIcons[gem.kind]||'ghost',tags,weapons,{minion});
}

// holy-strike deleted 2026-12-26 (user decision).
const minionSkills=MINION_GEM_DATA.filter(gem=>gem.id!=='holy-strike').map(minionSkill);
const minionDefinitions=new Map(MINION_GEM_DATA.flatMap(gem=>[[gem.id,gem],[gem.id==='summon-skeletons'?'summon':gem.id,gem]]));
// Minion catalogue merge: a minion gem whose id already exists in
// SKILLS (hand-authored shell) keeps its slot/order and identity
// fields (id/type/power/icon/bonuses); the minion def wins for the
// fields below, effects replaced wholesale (shallow copy). New ids
// append in MINION_GEM_DATA order.
const MINION_OVERRIDE_FIELDS=['tags','weapons','interval','unlockLevel','name','description'];
for(const minion of minionSkills){
  const existing=SKILLS.find(gem=>gem.id===minion.id);
  if(existing){
    for(const field of MINION_OVERRIDE_FIELDS)existing[field]=minion[field];
    existing.effects={...minion.effects};
  }else SKILLS.push(minion);
}

const SOURCE_BACKED_MANUAL_SKILLS={
  fireball:'fireball',cleave:'cleave',double:'double',split:'split',poison:'poison',
  frost:'frost',viper:'viper','summon-skeletons':'summon',heavy:'heavy',meteor:'meteor',
  'ice-shot':'ice-shot',lightning:'lightning',reave:'reave',
  // cyclone is a custom skill: the PoB Cyclone gem is a discarded movement
  // gem, so it must not register as source-backed (its runtime profile is
  // out of scope and nativeSkillDamage would dereference a null profile).
  tornado:'tornado',void:'void',smite:'smite','soul-drain':'soul-drain',divine:'divine',
};

// Hand mechanics that have no corresponding PoB stat were removed rather
// than kept as invented numbers; what the source rows cannot express yet is
// annotated here and stays unimplemented until a model exists for it.
const MANUAL_SKILL_UNSUPPORTED={
  'ice-shot':['冰缓强度按更高伤害计算（active_skill_chill_as_though_damage_+%_final，等级行 100%→195%）尚无冰缓强度模型，未模拟；手写的固定冰缓已移除。'],
  frost:['源行没有固定冻结几率 stat，手写的 10% 冻结几率已移除。'],
  lightning:['源行没有固定感电几率 stat，手写的 8% 感电已移除。'],
  divine:['源行没有固定感电几率 stat，手写的 10% 感电已移除。'],
  smite:['源行没有命中回复生命 stat，手写的命中回血已移除。'],
  'soul-drain':['原版是法术伤害的能量护盾偷取（base_energy_shield_leech_from_spell_damage_permyriad=400），尚无偷取结算，未模拟；手写的每秒回复生命已移除。'],
  reave:['阶段范围增伤（reave_area_of_effect_+%_final_per_stage）与最大层数（display_reave_base_maximum_stacks）尚无范围/层数模型，未模拟。'],
};
// Ailment kind labels the combat layer already keys on (ground caustic,
// soulrend decay); every other nativeDot field comes from the source rows.
const MANUAL_NATIVE_DOT_KIND={poison:'caustic','soul-drain':'decay'};
const sourceEffectsCache=new Map();
/** Source-derived combat effects for an early skill at one gem level/quality. */
export function sourceSkillEffects(id,level=1,quality=0){
  const key=id+':'+level+':'+quality;
  if(sourceEffectsCache.has(key))return sourceEffectsCache.get(key);
  const derived=pobActiveSkillEffects(id,{level,quality});
  if(!derived)throw Error('早期技能缺少 PoB 伤害源行：'+id);
  const effects={...derived,sourceBacked:true,damageBase:'pob-gem-level-rows'};
  if(effects.nativeDot&&MANUAL_NATIVE_DOT_KIND[id]){
    effects.nativeDot={...effects.nativeDot,kind:MANUAL_NATIVE_DOT_KIND[id]};
  }
  sourceEffectsCache.set(key,effects);
  return effects;
}
export const isSourceBackedManualSkill=id=>Object.hasOwn(SOURCE_BACKED_MANUAL_SKILLS,id);
/**
 * Point a manual skill's shared effects at its current gem level/quality.
 * Engine consumers read skill.effects statically (conversion shares, repeat,
 * double-damage chance, ailment chances); systems.nativeSkillDamage calls
 * this before those reads in the same getStats pass, so they see the values
 * for the equipped gem instead of level-1 constants.
 */
export function refreshSourceSkillEffects(skill,level,quality){
  if(!skill||!isSourceBackedManualSkill(skill.id)||skill.effects?.minion)return skill;
  skill.effects=sourceSkillEffects(skill.id,level,quality);
  return skill;
}

function registerSourceBackedManualSkill(projectId,sourceId){
  const skill=SKILLS.find(entry=>entry.id===sourceId);
  const source=GEM_LEVEL_DATA[sourceId];
  const firstRow=source?.sourceLevelRows?.[0];
  if(!skill||!source?.sourceGem||!source?.sourceSkillDefinition||!firstRow){
    throw Error('PoB 主动技能源注册字段不完整：'+projectId);
  }

  // Original PoB definition replaces the early hand-authored fields:
  // name/description/tags/unlock/interval come from source, custom bonuses go.
  skill.name=source.sourceGem.name;
  skill.description=source.sourceSkillDefinition?.description??skill.description;
  skill.unlockLevel=source.requirements?.[0]??1;
  skill.interval=source.timing?.topLevel?.castTime??skill.interval;
  skill.power=1;
  skill.bonuses={};
  const tagZh={attack:'攻击',spell:'法术',projectile:'投射物',melee:'近战',duration:'持续',area:'范围',fire:'火焰',cold:'冰霜',lightning:'闪电',chaos:'混沌',physical:'物理',minion:'召唤',aura:'光环',curse:'诅咒',strike:'打击',slam:'猛击',bow:'弓',wand:'法杖',travel:'旅行',movement:'位移',channelling:'引导',totem:'图腾',trap:'陷阱',mine:'地雷',trigger:'触发',herald:'捷',golem:'魔像',zombie:'僵尸',skeleton:'骷髅',spectre:'幽魂',brand:'烙印',banner:'旗帜',warcry:'战吼',stance:'姿态',guard:'守卫',link:'连接',hex:'咒术',mark:'印记',blessing:'祝福',vaal:'瓦尔',arcane:'奥术',blood:'鲜血',bone:'骨',soul:'灵魂',chaining:'连锁',critical:'暴击',nova:'新星',orb:'法球',random_element:'随机元素'};
  const sourceTags=(source.tags??[]).map(t=>tagZh[t]).filter(Boolean);
  if(sourceTags.length)skill.tags=[...new Set(sourceTags)];
  // Effects come from the source rows at level 1; refreshSourceSkillEffects
  // re-points them at the equipped gem level/quality during stat passes.
  // Minion skills keep their source-derived minion block (count/limit are
  // read per level in allies from countStat/limitStats).
  if(skill.effects.minion)skill.effects={...skill.effects,sourceBacked:true};
  else skill.effects=sourceSkillEffects(sourceId,1,0);
  skill.pob={...(skill.pob??{}),sourceBacked:true,id:sourceId,effect:source.effect,
    metadataId:source.sourceGem.metadataId,source:source.source,name:source.sourceGem.name,
    gemTags:[...(source.tags??source.sourceGem.tags)],
    skillTypes:[...source.sourceSkillDefinition.skillTypes],
    requirements:structuredClone(source.sourceGem.requirements),
    sourceLevelRequirements:[...source.requirements],
    sourceFields:structuredClone(firstRow.sourceFields??{}),
    phaseStatus:source.sourceGem.phaseStatus,
    unsupportedMechanics:[...(MANUAL_SKILL_UNSUPPORTED[sourceId]??[])],
    ...(projectId===sourceId?{}:{sourceId:projectId})};
}

for(const [projectId,sourceId] of Object.entries(SOURCE_BACKED_MANUAL_SKILLS)){
  registerSourceBackedManualSkill(projectId,sourceId);
}

// Bulk acquisition wiring (2026-12-31 user decision): every remaining
// in-scope 3.19 active/persistent definition joins SKILLS, so the shop,
// drop and starter pools (which read SKILLS+SUPPORTS) can actually grant
// it. Runtime shells already exist via pobRuntimeSkill; this only adds
// the acquisition entrance, no new mechanics. Sealed variants
// (transfigured/awakened/alternate-quality), deferred/discarded classes
// (movement, retaliation, pact, Portal) and post-3.19 gems stay out.
// Mana-Infused Staff / Bladefall of Trarthus are post-3.19 leaks whose
// version-exclusions entries land in the parallel seal batch; the
// explicit guard keeps them out until then and is harmless after.
const BULK_ACQUISITION_SEALED_IDS=new Set(['pob-mana-infused-staff','pob-bladefall-alt-z',
  // Hybrid active+support gems already enter through SUPPORTS; adding
  // them here would double-list one gem in shop/drop pools.
  'predator','pob-support-shockwave','pob-support-impending-doom',
  // User-discarded custom gem; definition row still reads in-scope.
  'holy-strike']);
const persistentById=new Map(POB_PERSISTENT_EFFECT_GEMS.map(gem=>[gem.id,gem]));
{
  const existingIds=new Set(SKILLS.map(gem=>gem.id));
  const existingEffects=new Set(SKILLS.map(gem=>gem.pob?.effect).filter(Boolean));
  for(const gem of SKILLS){
    if(gem.effects?.minion?.sourceId)existingIds.add(gem.effects.minion.sourceId);
  }
  for(const definition of POB_GEM_DEFINITIONS){
    if(!definition.roles?.includes('active'))continue;
    if(effectiveGemPhaseStatus(definition)!=='in-scope')continue;
    if(BULK_ACQUISITION_SEALED_IDS.has(definition.id))continue;
    if(RETALIATION_DISCARDED_IDS.has(definition.id))continue;
    if(/-alt-[xyz]$/.test(definition.id))continue;
    if((definition.variantTypes??[]).some(type=>['transfigured','awakened','alternate-quality'].includes(type)))continue;
    if(post319GemVersion(definition.id))continue;
    if(existingIds.has(definition.id)||existingEffects.has(definition.effectId))continue;
    const runtime=pobRuntimeSkill(definition.id);
    if(!runtime)throw Error('批量接入主动技能缺少运行定义：'+definition.id);
    const persistent=persistentById.get(definition.id);
    // Identity priority: persistent-effect def > ACTIVE_GEM_DESC_ZH >
    // generated tag line. Name only ever comes from the persistent def.
    if(persistent?.name)runtime.name=persistent.name;
    runtime.description=persistent?.description
      ??ACTIVE_GEM_DESC_ZH[definition.id]
      ??('主动技能：'+(runtime.tags.length?runtime.tags.join('、'):'无标签')+'。');
    SKILLS.push(runtime);
    existingIds.add(definition.id);
    existingEffects.add(definition.effectId);
  }
}

const support=(id,name,description,unlockLevel,tags=[],color='#a8bdf5',icon='gem')=>({id,name,description,unlockLevel,tags,color,icon});
// unlockLevel is the original gem's own level-1 character requirement.
export const SUPPORTS = [
  // —— 生存与节奏 ——
  support('guard','坚守辅助','攻击命中时回复生命。',8,['攻击'],'#83b8f5','shield'),
  support('leech','汲取辅助','满血时被辅助的攻击技能伤害更多。',18,['攻击'],'#ef7e87','heart'),
  // —— 速度与暴击 ——
  support('haste','迅捷辅助','攻击速度提高。',8,['攻击'],'#7dd4df','wind'),
  support('precision','精准辅助','暴击几率提高。',8,[],'#be9df1','crosshair'),
  support('crit-damage','暴击伤害辅助','暴击伤害加成提高。',18,[],'#ce97cb','spark'),
  support('faster-casting','快速施放辅助','法术施放速度提高。',18,['法术'],'#be9df1','spark'),
  support('projectiles','快速投射辅助','投射物伤害提高。',31,['投射物'],'#7dd4df','bow'),
  support('force','强击辅助','每第三次近战攻击造成更多伤害。',1,['近战','攻击'],'#ef9180','axe'),
  // —— 物理与武器 ——
  support('melee-physical','近战物理辅助','近战物理伤害更多，近战攻击速度略低。',8,['近战'],'#ef9180','sword'),
  support('multistrike','多重打击辅助','近战攻击重复两次，后两击伤害递增。',25,['近战','攻击'],'#ef9180','swords'),
  support('fortify','护体辅助','近战伤害更多，命中赋予护体。',15,['近战','攻击'],'#83b8f5','shield'),
  support('bleed-support','流血辅助','攻击有几率造成流血，流血伤害更多。',12,['攻击'],'#ef7e87','swords'),
  // —— 元素 ——
  support('added-fire','附加火焰辅助','物理伤害的一部分额外获得火焰伤害。',10,[],'#f39a66','flame'),
  support('added-cold','附加冰霜辅助','攻击与法术附加冰霜伤害。',10,[],'#85d4ed','snow'),
  support('added-lightning','附加闪电辅助','攻击与法术附加闪电伤害。',10,[],'#e6c976','bolt'),
  support('phys-to-light','物理转闪电辅助','物理伤害的一部分转化为闪电伤害。',18,[],'#e6c976','bolt'),
  support('cold-to-fire','冰霜转火焰辅助','冰霜伤害的一部分转化为火焰伤害。',18,[],'#f39a66','flame'),
  support('brutality','残虐辅助','物理伤害更多，但无法造成元素与混沌伤害。',18,[],'#ef7e87','axe'),
  support('void-manip','虚空操纵辅助','混沌伤害更多，但无法造成元素伤害。',8,[],'#be9df1','ghost'),
  support('elemental-focus','元素集中辅助','元素伤害更多，但无法施加元素异常状态。',18,[],'#edbb70','sun'),
  // —— 异常 ——
  support('poison-support','毒化辅助','击中有几率造成中毒，并附加混沌伤害。',12,[],'#83bd8b','dagger'),
  support('added-chaos','附加混沌辅助','攻击与法术附加混沌伤害。',31,[],'#be9df1','ghost'),
  support('vile-toxins','恶毒毒素辅助','中毒伤害更多；敌人每层中毒使直击伤害更多，计入层数随宝石等级提高。',38,[],'#83bd8b','dagger'),
  support('combustion','燃烧辅助','击中有几率点燃，火焰伤害更多；此辅助施加的点燃使敌人火焰抗性降低。',8,[],'#f39a66','flame'),
  support('burning-damage','燃烧伤害辅助','点燃伤害更多。',31,[],'#f39a66','flame'),
  support('hypothermia','低体温辅助','对冰缓的敌人造成更多伤害。',31,[],'#85d4ed','snow'),
  support('deadly-ailments','致命异常辅助','异常状态伤害提高；被辅助技能的直击伤害降低 80%。',18,[],'#c897d5','skull'),
  support('unbound-ailments','束缚异常辅助','异常状态伤害更多、持续更久。',8,[],'#c897d5','skull'),
  support('swift-affliction','极速苦痛辅助','持续伤害更多，但持续时间更短。',20,['持续'],'#c897d5','clock'),
  support('more-duration','延长持续辅助','技能效果持续更久。',31,['持续'],'#7dd4df','clock'),
  support('less-duration','缩短持续辅助','技能效果持续更短，伤害更多。',31,['持续'],'#c897d5','clock'),
  // —— 法术 ——
  support('controlled','精准破坏辅助','法术伤害更多，但暴击几率大幅降低。',12,[],'#be9df1','spark'),
  support('echo','施法回响辅助','法术重复施放一次，施法速度更快。',25,['法术'],'#be9df1','spark'),
  // —— 召唤 ——
  support('minion-damage','召唤生物伤害辅助','召唤生物伤害更多，但最大生命降低。',8,['召唤'],'#be9df1','ghost'),
  support('minion-life','召唤生物生命辅助','召唤生物最大生命更多。',18,['召唤'],'#be9df1','heart'),
  support('minion-speed','召唤生物速度辅助','召唤生物移动、攻击与施法速度提高。',18,['召唤'],'#be9df1','wind'),
  support('elemental-army','元素军团辅助','召唤生物获得元素抗性与元素伤害，命中曝露敌人。',31,['召唤'],'#85d4ed','sun'),
  support('summon-phantasm','召唤幻灵辅助','击杀敌人或命中稀有与传奇敌人时有几率召唤幻灵。',4,['召唤'],'#be9df1','ghost'),
  support('divine-sentinel','神圣哨兵辅助','被辅助的召唤技能获得神圣哨兵光环效果。',72,['召唤'],'#edbb70','sun'),
  support('feeding-frenzy','饲育狂暴辅助','召唤生物命中时有几率触发狂暴，使召唤生物更具攻击性。',31,['召唤'],'#83bd8b','skull'),
  support('predator','掠食辅助','召唤生物集中攻击当前目标并造成更多伤害。',18,['召唤'],'#ef7e87','crosshair'),
  support('meat-shield','肉盾辅助','召唤生物承受伤害降低，并在近身时获得更多伤害。',31,['召唤'],'#83b8f5','shield'),
  support('infernal-legion','炼狱军团辅助','召唤生物燃烧自身，并灼烧附近敌人。',8,['召唤'],'#f39a66','flame'),
  support('fresh-meat','鲜肉辅助','新召唤的召唤生物获得短暂狂怒与暴击加成。',18,['召唤'],'#ef7e87','heart'),
  // —— 其他 ——
  support('culling','终结辅助','低血的敌人被击中即死，伤害提高。',20,[],'#c897d5','skull'),
  // Onslaught Support restored from 3.19 (replaced by Momentum in
  // 3.21, which is sealed); data/settlement in restored-319-gems.mjs.
  {...ONSLAUGHT_SUPPORT_DEFINITION},
];

const sourceSupportTags = {
  attack:'攻击', spell:'法术', projectile:'投射物', melee:'近战', duration:'持续',
  area:'范围', fire:'火焰', cold:'冰霜', lightning:'闪电', chaos:'混沌', physical:'物理',
  minion:'召唤', aura:'光环', curse:'诅咒', trap:'陷阱', mine:'地雷', trigger:'触发',
};

function sourceSupportDefinition(row) {
  const source = GEM_LEVEL_DATA[row.id];
  const fields = row.sourceFields;
  const existingId = row.projectSupportId;
  const existing = existingId ? SUPPORTS.find(candidate => candidate.id === existingId) : null;
  const id = existing?.id ?? row.id;
  const tags = [...new Set((fields.tags ?? []).map(tag => sourceSupportTags[tag] ?? tag))];
  const firstLevel = source?.sourceLevelRows?.[0];
  const definition = existing ?? support(
    id,
    fields.name ?? row.name,
    fields.skill?.description || (row.name + ' 辅助效果。'),
    firstLevel?.levelRequirement ?? 1,
    tags,
    fields.gemColor?.length === 1 ? ({red:'#ef7e87',green:'#7dd4df',blue:'#be9df1'}[fields.gemColor[0]] ?? '#a8bdf5') : '#c897d5',
    'gem',
  );
  // Merge priority for a hand-authored support matched by
  // projectSupportId: its Chinese name and id win; source wins for
  // unlockLevel (nullish) and description (any falsy source text
  // keeps the hand-written one); tags are the union, hand-authored
  // first; attributeColors/pob below are source-only overwrites.
  definition.unlockLevel = firstLevel?.levelRequirement ?? definition.unlockLevel;
  if (existing) {
    definition.description = fields.skill?.description || definition.description;
  }
  definition.tags = [...new Set([...(definition.tags ?? []), ...tags])];
  definition.attributeColors = [...(fields.gemColor ?? [])];
  definition.pob = {
    sourceBacked: true,
    id: row.id,
    effect: row.effectId,
    metadataId: row.metadataId,
    source: row.source,
    name: row.name,
    requiredSkillTypes: [...(source?.requireSkillTypes ?? [])],
    excludedSkillTypes: [...(source?.excludeSkillTypes ?? [])],
    addedSkillTypes: [...(source?.addSkillTypes ?? [])],
    skillTypes: [...(source?.sourceSkillDefinition?.skillTypes ?? [])],
  };
  return definition;
}

// The hand-authored supports keep their established project IDs. Every other
// source row receives its stable PoB catalog ID, so the normal socket, save,
// XP, and combat paths can consume the complete current support catalog.
for (const row of POB_SUPPORT_GEMS) {
  const definition = sourceSupportDefinition(row);
  if (!SUPPORTS.some(candidate => candidate.id === definition.id)) SUPPORTS.push(definition);
}

// Trap/mine/banner gems are in scope since 2026-12-27; their supports
// arrive through the POB_SUPPORT_GEMS loop above like every other
// source support. Post-3.19 members (Bloodsoaked Banner, Locus Mine,
// Invention) stay out of acquisition via version-exclusions.

const MANUAL_GEM_DESCRIPTIONS_ZH={
  'mechanic-rune-trap':'辅助法术或弓/法杖攻击技能：改为投掷陷阱，敌人靠近时由陷阱施放该技能。',
  'mechanic-rune-mine':'辅助法术或弓/法杖攻击技能：改为布置地雷，引爆时施放该技能，连锁中每颗先爆地雷提高后续伤害。',
  'pob-support-multiple-traps':'辅助陷阱技能：额外投掷两个陷阱，并提高陷阱上限。',
  'pob-support-cluster-traps':'辅助陷阱技能：额外投掷两个陷阱，并大幅提高陷阱上限。',
  'pob-support-trap-and-mine-damage':'辅助陷阱或地雷技能：提高伤害，但降低投掷速度。',
  'pob-support-minefield':'辅助地雷技能：额外布置四颗地雷并提高地雷上限，但降低投掷速度。',
  'pob-support-advanced-traps':'辅助陷阱技能：提高陷阱冷却回复与投掷速度。',
  'pob-support-charged-traps':'辅助陷阱技能：陷阱触发时有几率获得暴击球与狂怒球，并按球数提高投掷速度与暴击伤害。',
  'pob-support-charged-mines':'辅助地雷技能：地雷引爆时有几率获得暴击球与狂怒球，并按球数提高投掷速度与暴击几率。',
  'pob-support-high-impact-mine':'辅助技能改为地雷：附近每颗武装地雷提高双倍伤害几率。',
  'pob-support-swift-assembly':'辅助陷阱或地雷技能：投掷时有几率额外投掷一至三颗。',
  'pob-support-locus-mine':'辅助技能改为地雷，布置在敌人位置附近。',
  'pob-support-invention':'辅助陷阱或地雷技能，提高其效果。',
  'pob-support-bloodsoaked-banner':'辅助旗帜技能，插旗时产生额外效果。',
};
const MANUAL_GEM_NAMES_ZH={'pob-conversion-trap':'转化陷阱','mechanic-rune-trap':'陷阱辅助','mechanic-rune-mine':'连续爆破地雷','pob-icicle-mine':'冰锥地雷','pob-pyroclast-mine':'火山地雷','pob-stormblast-mine':'风暴爆破地雷','pob-gem-detonate-mines':'引爆地雷','pob-war-banner':'战争旗帜','pob-dread-banner':'恐惧旗帜','pob-defiance-banner':'抗争旗帜',split:'分裂箭',poison:'腐蚀箭',tornado:'龙卷射击','ice-shot':'冰霜射击',cleave:'劈砍',double:'双重打击',reave:'破空斩',heavy:'重击',viper:'毒蛇打击',smite:'圣击',fireball:'火球术',frost:'霜寒脉冲',lightning:'电弧',summon:'召唤骷髅',meteor:'陨星',divine:'圣焰',void:'灼热光线','soul-drain':'灵体撕裂'};
// Final Chinese-name/description override pass over the merged
// catalogue. The sequence IS the priority (later wins), kept exactly:
//   name:        MANUAL_GEM_NAMES_ZH, then GEM_NAMES_ZH overrides it
//   description: MANUAL_GEM_DESCRIPTIONS_ZH, then GEM_DESC_ZH looked
//                up by the *current* description text (so a manual
//                description can itself be re-translated, and an
//                English source description is translated in place)
// Falsy table entries never overwrite.
function applyGemChineseOverrides(gem) {
  if (MANUAL_GEM_NAMES_ZH[gem.id]) gem.name = MANUAL_GEM_NAMES_ZH[gem.id];
  if (MANUAL_GEM_DESCRIPTIONS_ZH[gem.id]) gem.description = MANUAL_GEM_DESCRIPTIONS_ZH[gem.id];
  if (GEM_NAMES_ZH[gem.id]) gem.name = GEM_NAMES_ZH[gem.id];
  if (GEM_DESC_ZH[gem.description]) gem.description = GEM_DESC_ZH[gem.description];
}
for (const gem of [...SKILLS, ...SUPPORTS]) applyGemChineseOverrides(gem);

// Duplicate-id priority for display names: later tables win, i.e.
// POB_PERSISTENT_EFFECT_GEMS > SUPPORTS > SKILLS.
const localGemNames = new Map([...SKILLS,...SUPPORTS,...POB_PERSISTENT_EFFECT_GEMS]
  .map(gem=>[gem.id,gem.name]));
const pobDefinitionById = new Map(POB_GEM_DEFINITIONS.map(definition=>[definition.id,definition]));
const supportById = new Map(POB_SUPPORT_GEMS.map(gem=>[gem.id,gem]));
const supportByEffect = new Map(POB_SUPPORT_GEMS.map(gem=>[gem.effectId,gem]));


/**
 * Resolve a catalogue label. Explicit name priority: GEM_NAMES_ZH >
 * merged local catalogue (see localGemNames) > the support row's
 * project-id name (local, then GEM_NAMES_ZH) > the tempest-shield
 * hand entry > a generated "PoB <role> · <English>" label.
 */
export function pobGemDisplayName(id, role='active') {
  const definition=pobDefinitionById.get(id);
  const support=supportById.get(id)??supportByEffect.get(definition?.effectId);
  const knownName=GEM_NAMES_ZH[id]??localGemNames.get(id)??(support?.projectSupportId
    ?localGemNames.get(support.projectSupportId)??GEM_NAMES_ZH[support.projectSupportId]:undefined);
  if(knownName)return knownName;
  if(id==='pob-tempest-shield')return '暴风之盾';

  const directoryName=role==='support'?'辅助宝石':role==='persistent'?'持续技能':'主动技能';
  return 'PoB '+directoryName+' · '+(support?.name??definition?.name??id);
}



export const skillForId = id=>SKILLS.find(k=>k.id===id)
  || (id==='summon-skeletons'&&SKILLS.find(k=>k.id==='summon'))
  || pobRuntimeSkill(id);
// Empty projection for "no active gem socketed": it carries no tags,
// effects or power and can never cast. It exists only so stat/UI readers
// do not crash; it is not a fallback skill (deleted 2026-12-30).
export const NO_SKILL = Object.freeze({id:'',name:'无技能',
  description:'尚未镶嵌主动技能石。',type:'无',power:0,interval:1,
  unlockLevel:1,icon:'gem',tags:Object.freeze([]),
  weapons:Object.freeze([]),effects:Object.freeze({}),
  bonuses:Object.freeze({})});
export const skillFor = s=>s?.skillId?skillForId(s.skillId):NO_SKILL;
export const canUseSkill = (skill,weaponType)=>!!skill?.weapons.includes(weaponType);
// Varunastra counts as all one handed melee weapon types.
const ONE_HANDED_MELEE_TYPES=['claw','dagger','sword','axe','mace','sceptre'];
export const weaponCanUseSkill=(skill,weapon)=>!!weapon&&(
  canUseSkill(skill,weapon.weaponType)
  ||(weapon.uniqueId?.endsWith('/Varunastra')
    &&skill?.weapons.some(type=>ONE_HANDED_MELEE_TYPES.includes(type))));
export function skillWeaponReason(skill, equipment = {}) {
  if (!skill?.id) return '尚未镶嵌主技能';
  const {weapon, offhand} = equipment;
  if (!weapon) return '尚未装备主手武器';
  if (!weaponCanUseSkill(skill, weapon)) return '主手武器不支持该技能';
  // CalcActiveSkill.lua checks both wielded weapons against weaponTypes.
  if (offhand?.slot === 'weapon' && !weaponCanUseSkill(skill, offhand)) {
    return '副手武器不支持该技能，卸下副手或更换兼容武器后恢复';
  }
  return '';
}
const elementalTags=['火焰','冰霜','闪电'];
const hasElementalTag=tags=>tags.some(tag=>elementalTags.includes(tag));
const hasAilmentEffect=effects=>!!(effects?.ignite||effects?.igniteChance||effects?.chill||effects?.shock||effects?.poison||effects?.poisonChance||effects?.bleed||effects?.bleedChance||effects?.decay||effects?.nativeDot);
const isAttackSkill=tags=>tags.includes('攻击');
const isSpellSkill=tags=>tags.includes('法术');
const canHit=tags=>isAttackSkill(tags)||isSpellSkill(tags);
const repeatRestrictions=['引导','触发','召唤','瞬发','保留','瓦尔','反击','位移','旅行'];
export function canSupport(gem,skill){
  if(!gem||!skill?.id)return false;
  // Maim Support also supports Flesh and Stone (it maims in blood
  // stance); the source skillTypes omit AppliesMaim for it.
  if(gem.id==='pob-support-maim'&&skill.id==='pob-flesh-and-stone')return true;
  const effects=skill.effects||{};
  const minionLevelId=effects.minion?.levelDataId;
  const minionGem=minionDefinitions.get(minionLevelId==='summon'?'summon-skeletons':minionLevelId);
  if (gem.pob?.sourceBacked) {
    const source = GEM_LEVEL_DATA[gem.pob.id];
    const activeSource = GEM_LEVEL_DATA[skill.id]?.sourceSkillDefinition ?? minionGem?.pob;
    const activeTypes = [...new Set([...(activeSource?.skillTypes ?? skill.pob?.skillTypes ?? []), ...(minionGem?.pob.skillTypes ?? [])])];
    if (activeTypes.includes('CreatesSentinelMinion') && !activeTypes.includes('CreatesMinion')) activeTypes.push('CreatesMinion');
    if (source?.sourceSkillDefinition?.support) return pobSupportEligible(source, activeTypes, activeSource);
  }
  const tags=skill.tags||[];
  const mainTypes=new Set(minionGem?.pob.skillTypes||[]);
  const minionTypes=new Set(minionGem?.pob.minionSkillTypes||[]);
  const compatibilityTags=minionGem
    ? [...new Set([...minionTypes].map(type=>localMinionType[type]).filter(Boolean).concat('召唤'))]
    : tags;
  const attack=minionGem?minionTypes.has('Attack'):isAttackSkill(tags);
  const spell=minionGem?minionTypes.has('Spell'):isSpellSkill(tags);
  const hit=minionGem?attack||minionTypes.has('Damage'):canHit(tags);
  const persistent=compatibilityTags.includes('持续')||hasAilmentEffect(effects);
  if(minionGem?.pob.cannotBeSupported)return false;
  switch(gem.id){
    // These hit supports are not elemental-tag restricted: a legal link may
    // simply have no matching damage pool to modify.
    case 'added-fire':case 'added-cold':case 'added-lightning':case 'poison-support':case 'culling':
      return hit;
    case 'pob-support-onslaught': // supports any skill that hits enemies
      return hit&&!tags.includes('召唤')&&!tags.includes('光环')
        &&!tags.includes('保留');
    case 'brutality':case 'controlled':
      return hit||persistent;
    case 'bleed-support':
      return attack; // Element tags do not make an attack ineligible to bleed.
    case 'elemental-focus':
      return hit||hasElementalTag(compatibilityTags)||hasAilmentEffect(effects);
    case 'melee-physical':
      return attack&&compatibilityTags.includes('近战');
    case 'fortify':
      return attack&&compatibilityTags.includes('近战')&&!tags.includes('触发');
    case 'multistrike':
      return attack&&compatibilityTags.includes('近战')&&!repeatRestrictions.some(tag=>compatibilityTags.includes(tag));
    case 'echo':
      return spell&&!repeatRestrictions.some(tag=>tags.includes(tag));
    case 'swift-affliction':
      // The source lists Duration OR Damage OR Attack requirements; allowing
      // direct-hit skills is intentional even when they have no duration.
      return hit||persistent;
    case 'projectiles':
      return compatibilityTags.includes('投射物');
    // ---- former stand-ins, now their original counterparts ----
    case 'force':        // Ruthless: melee strikes only, no channelling
      return attack&&tags.includes('近战')&&!repeatRestrictions.some(tag=>tags.includes(tag));
    case 'haste':        // Faster Attacks
      return attack;
    case 'guard':        // Life Gain on Hit
      return attack;
    case 'leech':        // Damage on Full Life
      return attack;
    // ---- added originals ----
    // Supports that need the skill to hit: a summon's "spell" tag does not count.
    case 'phys-to-light':case 'cold-to-fire':case 'added-chaos':case 'combustion':case 'crit-damage':case 'deadly-ailments':case 'unbound-ailments':case 'burning-damage':case 'hypothermia':case 'vile-toxins':
      return hit&&!tags.includes('召唤');
    case 'void-manip':
      return (hit||persistent)&&!tags.includes('召唤');
    case 'faster-casting':
      return spell&&!tags.includes('引导');
    case 'minion-damage':case 'minion-life':case 'minion-speed':case 'elemental-army':
    case 'feeding-frenzy':case 'predator':case 'meat-shield':case 'infernal-legion':case 'fresh-meat':
      return minionGem?(mainTypes.has('CreatesMinion')||mainTypes.has('CreatesSentinelMinion')):tags.includes('召唤');
    case 'divine-sentinel':
      return Boolean(minionGem&&(mainTypes.has('CreatesMinion')||mainTypes.has('CreatesSentinelMinion')));
    case 'summon-phantasm':
      return minionGem?!mainTypes.has('MinionsPersistWhenSkillRemoved')&&(hit||mainTypes.has('CreatesMinion')):hit||tags.includes('召唤');
    case 'more-duration':case 'less-duration':
      return persistent;    default:
      if(!gem.tags.length)return true;
      return gem.tags.some(tag=>tag==='元素'?hasElementalTag(compatibilityTags):tag==='物理攻击'?attack:compatibilityTags.includes(tag));
  }
}
// Brutality can legally be linked with added elemental/chaos supports; its
// damage-type restriction makes those added types ineffective, not invalid.
export const supportsConflict = ()=>false;
export const SUPPORT_LIMIT=5;

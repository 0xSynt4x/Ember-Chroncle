import {WEAPON_TYPES} from '../core/class-rules.mjs';
import {MINION_GEM_DATA} from '../data/minion-gem-data.mjs';
import {MINION_SKILL_DESCRIPTIONS_ZH} from '../data/minion-skill-descriptions.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {POB_GEM_DEFINITIONS} from '../data/pob-gem-definitions.mjs';
import {GEM_NAMES_ZH} from '../data/gem-names-zh.mjs';
import {GEM_DESC_ZH} from '../data/gem-desc-zh.mjs';
import {POB_SUPPORT_GEMS} from '../data/pob-support-gem-catalog.mjs';
import {POB_ACTIVE_ADAPTERS} from './pob-active-adapters.mjs';
import {POB_PERSISTENT_EFFECT_GEMS} from './pob-persistent-effect-rules.mjs';
import {pobRuntimeSkill} from './pob-runtime-skills.mjs';
import {pobSupportEligible} from './pob-support-eligibility.mjs';

// These eight PoB spells have no weaponTypes or required shield/staff flags.
// Class equipment permissions are checked separately by the equip action.
const spellWeapons=Object.keys(WEAPON_TYPES);
// PoB 55021d35 / GGG gem rows. Native DoT has a gem-level base; weapon,
// character level and flat added hit damage never become its source damage.
const soulrendBase={
  effectiveness:4.2814998626709,increment:.056699998676777,
  requirements:[28,31,34,37,40,42,44,46,48,50,52,54,56,58,60,62,64,66,68,70],
  min:[.08,.08,.08,.09,.10,.10,.11,.11,.11,.12,.12,.13,.13,.13,.14,.14,.15,.15,.16,.16],
  max:[.12,.13,.13,.14,.15,.15,.16,.16,.17,.18,.18,.19,.20,.20,.21,.21,.22,.23,.23,.24],
  dotPerMinute:41.666667597989,addedEffectiveness:1.7,
};
const causticBase={
  effectiveness:8.1670999526978,increment:.050299998372793,
  requirements:[1,2,4,7,11,16,20,24,28,32,36,40,44,48,52,56,60,64,67,70],
  dotPerMinute:16.666667039196,
};
// power = damage multiplier on this game's scale; interval = seconds per use.
// convert / ailmentChance / doubleDamage etc. are the original mechanics.
// effects = mechanics in combat; bonuses = flat character stats while equipped.
const skill=(id,name,description,type,power,interval,unlockLevel,icon,tags,weapons,effects={},bonuses={})=>({id,name,description,type,power,interval,unlockLevel,icon,tags,weapons,effects,bonuses});

export const SKILLS = [
  // —— 攻击 · 弓 ——
  skill('split','分裂箭','集中箭雨命中当前目标，首领受到 25% 额外直击伤害。','远程',1.2,.9,1,'bow',['攻击','投射物'],['bow']),
  skill('poison','腐蚀箭','射出一支箭，60% 物理伤害转化为混沌，落点留下持续 2 秒的腐蚀地面。','远程',1.0,1.4,10,'bow',['攻击','投射物','混沌','范围','持续'],['bow'],{convert:{chaos:.6},damageBase:causticBase,nativeDot:{kind:'caustic',type:'chaos',duration:2,projectileDamage:true}}),
  skill('tornado','龙卷射击','射出穿透箭，碎箭随即回击同一敌人一次。每段独立判定命中。','远程',.66,1,30,'wind',['攻击','投射物'],['bow'],{repeat:2}),
  skill('ice-shot','冰霜射击','射出一支箭，命中时 50% 物理伤害转化为冰霜，并使敌人冰缓。','远程',1.2,1.25,18,'snow',['攻击','投射物','冰霜','范围'],['bow'],{convert:{cold:.5},chill:.2}),
  // —— 攻击 · 近战 ——
  skill('cleave','横扫','挥舞武器横扫前方；装备时获得 20 护甲。仅限斧与剑。','近战',1.2,1.44,1,'axe',['攻击','近战','范围'],['axe','sword'],{},{armor:20}),
  skill('double','双重打击','快速连续两次打击。','近战',.63,.9,5,'swords',['攻击','近战','连击'],['sword','dagger','claw'],{repeat:2}),
  skill('cyclone','旋风斩','引导旋转，持续攻击周围敌人。','近战',.6,.6,12,'wind',['攻击','近战','引导','范围'],['axe','sword','mace','staff']),
  skill('reave','破空斩','每次命中使对同一目标的下次破空斩伤害提高 12%，最多叠 4 层。仅限匕首、爪与单手剑。','近战',.82,.8,25,'dagger',['攻击','近战','范围'],['sword','dagger','claw']),
  skill('heavy','重击','奋力一击，有 20% 几率造成双倍伤害。','近战',1.6,1.84,1,'hammer',['攻击','近战'],['axe','mace','sword','staff','sceptre'],{doubleDamage:.2}),
  skill('viper','毒蛇打击','60% 物理伤害转化为混沌，60% 几率造成中毒。仅限爪、匕首与剑。','近战',.82,.9,1,'dagger',['攻击','近战','混沌','持续'],['dagger','claw','sword'],{convert:{chaos:.6},poisonChance:.6}),
  skill('smite','圣击','近战打击并附加闪电伤害，10% 几率感电；命中回复 0.8% 最大生命。','近战',1.05,1.3,1,'bolt',['攻击','近战','闪电'],['sceptre','mace','staff'],{addedLightning:1,shock:.1,heal:.008}),
  // —— 法术 ——
  skill('fireball','火球术','掷出火球爆炸；暴击伤害加成 +15%。','法术',1.3,1.3,1,'flame',['法术','火焰','投射物','范围'],spellWeapons,{},{critMulti:.15}),
  skill('frost','霜寒脉冲','冰霜投射物，有几率冻结敌人。','法术',1.05,1.05,3,'snow',['法术','冰霜','投射物'],spellWeapons,{freeze:.1}),
  skill('lightning','电弧','闪电弧线跳跃到附近敌人；暴击几率 +3%。','法术',1.16,1.2,8,'bolt',['法术','闪电'],spellWeapons,{shock:.08},{critChance:.03}),
  skill('summon','灵魂侍从','召唤 2 名骷髅战士；装备时每秒回复 2 生命。','召唤',1.3,1.3,15,'ghost',['法术','召唤'],spellWeapons,{minions:2},{regen:2}),
  skill('meteor','陨星','火焰之雨坠落，落地时爆炸。','法术',2.2,2,20,'flame',['法术','火焰','范围'],spellWeapons),
  skill('divine','圣焰','引导聚集能量后释放，50% 物理伤害转化为闪电；装备时 +5% 元素抗性。','法术',1.3,1.3,35,'sun',['法术','闪电','引导'],spellWeapons,{convert:{lightning:.5},shock:.1},{resistance:.05}),
  skill('void','灼热光线','引导火焰光束，持续灼烧当前敌人。','法术',1,.22,12,'spark',['法术','火焰','引导','持续'],spellWeapons,{nativeDot:{kind:'native-dot',type:'fire',spellDamage:true,durationStat:'base_skill_effect_duration',hitless:true,stageCountStat:'display_max_fire_beam_stacks',stageDamageStat:'fire_beam_additional_stack_damage_+%_final'}}),
  skill('soul-drain','灵魂汲取','穿透敌人的混沌投射物，施加独立的高额混沌持续伤害，并在侵蚀期间每秒回复 1% 最大生命。','法术',.85,1.2,28,'ghost',['法术','混沌','投射物','持续'],spellWeapons,{damageBase:soulrendBase,nativeDot:{kind:'decay',type:'chaos',duration:.6,qualityDuration:.01,spellDamage:true},drain:.01}),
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
  const result=skill(id,name,description,actionType,1,adapter.actionInterval.seconds,1,icon,
    tags,adapter.allowedWeaponTypes,effects);
  result.pob={...adapter.pob,
    ...(SOURCE_BACKED_DIRECT_ADAPTER_IDS.has(id)?{sourceBacked:true,effect:adapter.pob.effectId}:{}),
    adapterStatus:'single-target-partial',
    supportedSourceEffects:[...(adapter.supportedSourceEffects||[])],unsupportedMechanics:[...adapter.unsupportedMechanics]};
  return result;
});
SKILLS.push(...POB_DIRECT_SKILLS);

// These PoB minion-tagged active gems are automatic main-skill actions, but
// their ally-targeting and sacrifice effects still need runtime integration.
const automaticMinionActions = [
  {
    id:'flesh-offering', name:'血肉祭献', pobName:'Flesh Offering', effect:'FleshOffering',
    unlockLevel:12, interval:1, icon:'ghost', tags:['法术','召唤','持续'],
    pobTags:['minion','intelligence','grants_active_skill','spell','duration'],
    skillTypes:['Spell','Buff','Duration','Triggerable','Minion','Trappable','Mineable','Totemable','Offering'],
    description:'消耗尸体，为召唤生物提高攻击速度、施法速度与移动速度。',
    automaticUse:{kind:'offering',target:'all-minions',consume:'corpse'},
  },
  {
    id:'bone-offering', name:'骨制祭献', pobName:'Bone Offering', effect:'BoneOffering',
    unlockLevel:12, interval:1, icon:'skull', tags:['法术','召唤','持续'],
    pobTags:['minion','intelligence','grants_active_skill','spell','duration'],
    skillTypes:['Spell','Buff','Duration','Triggerable','Minion','Trappable','Mineable','Totemable','Offering'],
    description:'消耗尸体，为召唤生物提供攻击格挡与法术格挡。',
    automaticUse:{kind:'offering',target:'all-minions',consume:'corpse'},
  },
  {
    id:'spirit-offering', name:'灵体祭献', pobName:'Spirit Offering', effect:'SpiritOffering',
    unlockLevel:12, interval:1, icon:'spark', tags:['法术','召唤','持续'],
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
  lightning:'闪电',chaos:'混沌',physical:'物理',herald:'捷',aura:'光环',critical:'暴击',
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

const minionSkills=MINION_GEM_DATA.map(minionSkill);
const minionDefinitions=new Map(MINION_GEM_DATA.flatMap(gem=>[[gem.id,gem],[gem.id==='summon-skeletons'?'summon':gem.id,gem]]));
for(const minion of minionSkills){
  const existing=SKILLS.find(gem=>gem.id===minion.id);
  if(existing){
    existing.tags=minion.tags;
    existing.weapons=minion.weapons;
    existing.interval=minion.interval;
    existing.unlockLevel=minion.unlockLevel;
    existing.name=minion.name;
    existing.description=minion.description;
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
  const tagZh={attack:'攻击',spell:'法术',projectile:'投射物',melee:'近战',duration:'持续',area:'范围',fire:'火焰',cold:'冰霜',lightning:'闪电',chaos:'混沌',physical:'物理',minion:'召唤',aura:'光环',curse:'诅咒',strike:'打击',bow:'弓',wand:'法杖',travel:'旅行',movement:'位移',channelling:'引导',totem:'图腾',trap:'陷阱',mine:'地雷',trigger:'触发',herald:'捷',golem:'魔像',zombie:'僵尸',skeleton:'骷髅',spectre:'幽魂',brand:'烙印',warcry:'战吼',stance:'姿态',guard:'守卫',link:'连接',hex:'咒术',mark:'印记',blessing:'祝福',vaal:'瓦尔',arcane:'奥术',blood:'鲜血',bone:'骨',soul:'灵魂'};
  const sourceTags=(source.tags??[]).map(t=>tagZh[t]).filter(Boolean);
  if(sourceTags.length)skill.tags=[...new Set(sourceTags)];
  skill.effects={...skill.effects,sourceBacked:true};
  if(!skill.effects.minion)skill.effects.damageBase='pob-gem-level-rows';
  skill.pob={...(skill.pob??{}),sourceBacked:true,id:sourceId,effect:source.effect,
    metadataId:source.sourceGem.metadataId,source:source.source,name:source.sourceGem.name,
    gemTags:[...(source.tags??source.sourceGem.tags)],
    skillTypes:[...source.sourceSkillDefinition.skillTypes],
    requirements:structuredClone(source.sourceGem.requirements),
    sourceLevelRequirements:[...source.requirements],
    sourceFields:structuredClone(firstRow.sourceFields??{}),
    phaseStatus:source.sourceGem.phaseStatus,
    ...(projectId===sourceId?{}:{sourceId:projectId})};
}

for(const [projectId,sourceId] of Object.entries(SOURCE_BACKED_MANUAL_SKILLS)){
  registerSourceBackedManualSkill(projectId,sourceId);
}

const support=(id,name,description,unlockLevel,tags=[],color='#a8bdf5',icon='gem',mechanic)=>({id,name,description:mechanic?description.replace(/^与主技能连入插槽后，/,'占用一个辅助插槽并连接主技能后，'):description,unlockLevel,tags,color,icon,...(mechanic?{mechanic}:{})});
// unlockLevel is the original gem's own level-1 character requirement.
export const SUPPORTS = [
  // —— 生存与节奏 ——
  support('guard','坚守辅助','攻击命中时回复生命。',8,['攻击'],'#83b8f5','shield'),
  support('leech','汲取辅助','满血时被辅助的攻击技能伤害更多。',18,['攻击'],'#ef7e87','heart'),
  support('insight','启迪辅助','被辅助的技能获得更多宝石经验，伤害略低。',25,[],'#edbb70','book'),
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
  // —— 机制连接 ——
  support('mechanic-trigger-attack','追刃触发辅助','与主技能连入插槽后，授予追刃：攻击技能结算后消耗 3 魔力，冷却 1.5 秒，追加基础直击的 35% 伤害且不暴击。',12,[],'#ef9180','axe',{type:'trigger',id:'attack'}),
  support('mechanic-trigger-crit','星裂触发辅助','与主技能连入插槽后，授予星裂：主技能暴击后消耗 5 魔力，冷却 2 秒，追加基础直击的 80% 伤害且不暴击。',16,[],'#be9df1','spark',{type:'trigger',id:'crit'}),
  support('mechanic-trigger-block','回击触发辅助','与主技能连入插槽后，授予回击：格挡后消耗 2 魔力，冷却 1 秒，追加基础直击的 55% 伤害且不暴击。',18,[],'#83b8f5','shield',{type:'trigger',id:'block'}),
  support('mechanic-trigger-dodge','掠影触发辅助','与主技能连入插槽后，授予掠影：闪避后消耗 2 魔力，冷却 1 秒，追加基础直击的 50% 伤害且不暴击。',20,[],'#7dd4df','wind',{type:'trigger',id:'dodge'}),
  support('mechanic-trigger-hurt','缝伤触发辅助','与主技能连入插槽后，授予缝伤：受伤后消耗 4 魔力，冷却 4 秒，回复 8% 可用生命上限。',22,[],'#ef7e87','heart',{type:'trigger',id:'hurt'}),
  support('mechanic-trigger-kill','余温触发辅助','与主技能连入插槽后，授予余温：非触发技能击杀后消耗 2 魔力，冷却 2 秒，回复 6% 可用生命上限。',24,[],'#c897d5','skull',{type:'trigger',id:'kill'}),
  support('mechanic-trigger-low','绝境回春触发辅助','与主技能连入插槽后，授予绝境回春：生命不高于 35% 时消耗 6 魔力，冷却 8 秒，回复 20% 可用生命上限。',26,[],'#f39a66','flame',{type:'trigger',id:'low'}),
  support('mechanic-trigger-spent','回流触发辅助','与主技能连入插槽后，授予回流：主技能支付资源后消耗 2 魔力，冷却 2 秒，回复 4% 可用生命上限。',28,[],'#e6c976','bolt',{type:'trigger',id:'spent'}),
  support('mechanic-trigger-period','钟鸣触发辅助','与主技能连入插槽后，授予钟鸣：战斗时钟每 3 秒消耗 4 魔力，冷却 3 秒，追加基础直击的 65% 伤害且不暴击。',30,[],'#7dd4df','clock',{type:'trigger',id:'period'}),
  support('curse-support-frailty','剥色诅咒辅助','与主技能连入插槽后，命中施加剥色诅咒：火焰、冰霜、闪电抗性各降低 12 个百分点；对首领效果减半。',14,[],'#c897d5','skull',{type:'curse',id:'frailty'}),
  support('curse-support-chains','迟暮诅咒辅助','与主技能连入插槽后，命中施加迟暮诅咒：敌人行动速度降低 20%，与冰缓相乘；对首领效果减半。',18,[],'#be9df1','link',{type:'curse',id:'chains'}),
  support('curse-support-rot','蚀骨诅咒辅助','与主技能连入插槽后，命中施加蚀骨诅咒：敌人受到的持续伤害提高 25%；对首领效果减半。',22,[],'#83bd8b','dagger',{type:'curse',id:'rot'}),
  support('curse-support-hunt','猎痕诅咒辅助','与主技能连入插槽后，命中施加猎痕诅咒：敌人受到的直击伤害提高 12%。',26,[],'#ef7e87','crosshair',{type:'curse',id:'hunt'}),
  support('curse-support-abyss','深渊诅咒辅助','与主技能连入插槽后，命中施加深渊诅咒：敌人混沌抗性降低 15 个百分点。',30,[],'#be9df1','ghost',{type:'curse',id:'abyss'}),
  support('mechanic-mark-puncture','穿刺印记辅助','选用穿刺印记后，物理命中穿刺几率 +55%。每层记录该次物理伤害的 10%，在 8 秒内的后续 5 次物理命中时分别附加。',12,[],'#ef9180','dagger',{type:'mark',id:'puncture'}),
  support('mechanic-mark-armorBreak','破甲印记辅助','与主技能连入插槽后，命中有几率施加破甲：每层降低敌人 8% 的现有物理减伤，与碎甲相乘。',16,[],'#ef7e87','axe',{type:'mark',id:'armorBreak'}),
  support('mechanic-mark-burn','灼烧印记辅助','与主技能连入插槽后，命中有几率施加灼烧：每秒造成触发直击基础值 10% 的火焰伤害，可与点燃共存。',20,[],'#f39a66','flame',{type:'mark',id:'burn'}),
  support('mechanic-mark-brittle','易碎印记辅助','与主技能连入插槽后，命中有几率施加易碎：每层使敌人受到的后续直击伤害提高 5%。',24,[],'#85d4ed','snow',{type:'mark',id:'brittle'}),
  support('mechanic-mark-weaken','衰弱印记辅助','与主技能连入插槽后，命中有几率施加衰弱：每层使敌人造成的伤害降低 5%。',28,[],'#c897d5','skull',{type:'mark',id:'weaken'}),
  support('mechanic-mark-wither','枯萎印记辅助','与主技能连入插槽后，命中有几率施加枯萎：每层使敌人受到的混沌伤害提高 5%。',32,[],'#83bd8b','ghost',{type:'mark',id:'wither'}),
  support('mechanic-counter-pierce','透锋战术辅助','与主技能连入插槽后，可选择透锋战术：直击穿透 15% 元素与混沌抗性，持续伤害不受益。',18,[],'#ef9180','sword',{type:'counter',id:'pierce'}),
  support('mechanic-counter-expose','揭弱战术辅助','与主技能连入插槽后，可选择揭弱战术：命中后使目标曝露 4 秒，元素与混沌抗性降低 10%。',24,[],'#edbb70','crosshair',{type:'counter',id:'expose'}),
  support('mechanic-counter-crush','碎甲战术辅助','与主技能连入插槽后，可选择碎甲战术：无视一半物理减伤，直击与流血均生效。',30,[],'#83b8f5','hammer',{type:'counter',id:'crush'}),
  support('mechanic-rune-trap','流光陷阱辅助','与主技能连入插槽后，可启用流光陷阱：每 0.5 秒消耗 1 次储备，对敌人造成基础直击的 45% 伤害。',22,[],'#f39a66','flame',{type:'rune',id:'trap'}),
  support('mechanic-rune-mine','星核地雷辅助','与主技能连入插槽后，可启用星核地雷：每布置 3 枚引爆一轮，造成基础直击的 40%、65%、90% 伤害。',28,[],'#e6c976','bolt',{type:'rune',id:'mine'}),
  support('mechanic-ally-totem','代施图腾辅助','与主技能连入插槽后，可启用代施图腾：图腾每 1.5 秒造成主技能基础直击的 65% 伤害，不触发其他效果。',32,[],'#83bd8b','ghost',{type:'ally',id:'totem'}),
  support('mechanic-orb-frenzy','狂怒球辅助','与主技能连入插槽后，可启用狂怒球：命中获 1 层，每层直击伤害提高 4%；满层命中耗尽并改为 +25%。',18,[],'#ef7e87','flame',{type:'orb',id:'frenzy'}),
  support('mechanic-orb-power','暴击球辅助','与主技能连入插槽后，可启用暴击球：暴击或命中首领获 1 层，击杀再获 1 层；每层提高 3 个百分点暴击率。',22,[],'#be9df1','spark',{type:'orb',id:'power'}),
  support('mechanic-orb-endurance','耐力球辅助','与主技能连入插槽后，可启用耐力球：击杀或受击获 1 层，每层承伤降低 4%；满层受击耗尽并改为减伤 30%。',26,[],'#83b8f5','shield',{type:'orb',id:'endurance'}),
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
    fields.skill?.description || ('源自 PoB 的 ' + row.name + ' 辅助效果。'),
    firstLevel?.levelRequirement ?? 1,
    tags,
    fields.gemColor?.length === 1 ? ({red:'#ef7e87',green:'#7dd4df',blue:'#be9df1'}[fields.gemColor[0]] ?? '#a8bdf5') : '#c897d5',
    'gem',
  );
  definition.unlockLevel = firstLevel?.levelRequirement ?? definition.unlockLevel;
  if (existing) {
    // Keep the Chinese display name; description/unlock/tags come from source.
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

const MANUAL_GEM_NAMES_ZH={split:'分裂箭',poison:'腐蚀箭',tornado:'龙卷射击','ice-shot':'冰霜射击',cleave:'横扫',double:'双重打击',reave:'破空斩',heavy:'重击',viper:'毒蛇打击',smite:'圣击',fireball:'火球术',frost:'霜寒脉冲',lightning:'电弧',summon:'召唤骷髅',meteor:'陨星',divine:'圣焰',void:'灼热光线','soul-drain':'灵魂汲取'};
for (const gem of [...SKILLS, ...SUPPORTS]) {
  if (MANUAL_GEM_NAMES_ZH[gem.id]) gem.name = MANUAL_GEM_NAMES_ZH[gem.id];
  if (GEM_NAMES_ZH[gem.id]) gem.name = GEM_NAMES_ZH[gem.id];
  if (GEM_DESC_ZH[gem.description]) gem.description = GEM_DESC_ZH[gem.description];
}

const localGemNames = new Map([...SKILLS,...SUPPORTS,...POB_PERSISTENT_EFFECT_GEMS]
  .map(gem=>[gem.id,gem.name]));
const pobDefinitionById = new Map(POB_GEM_DEFINITIONS.map(definition=>[definition.id,definition]));
const supportById = new Map(POB_SUPPORT_GEMS.map(gem=>[gem.id,gem]));
const supportByEffect = new Map(POB_SUPPORT_GEMS.map(gem=>[gem.effectId,gem]));

export const POB_CATALOG_DEFINITIONS = Object.freeze(POB_GEM_DEFINITIONS
  .filter(definition=>definition.phaseStatus==='in-scope'));

/** Resolve a catalogue label to an existing project name or an explicit Chinese PoB entry. */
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

function escapedName(value) {
  return String(value).replace(/[&<>"']/g,character=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;',
  }[character]));
}

/** Localize PoB names in the existing equipment, socket, and tile markup. */
export function localizePobGemMarkup(markup) {
  let result=String(markup);
  const definitions=[...POB_CATALOG_DEFINITIONS]
    .sort((left,right)=>right.name.length-left.name.length);
  for(const definition of definitions){
    const role=definition.roles.includes('support')&&!definition.roles.includes('active')
      ?'support':definition.roles.includes('persistent')&&!definition.roles.includes('active')
        ?'persistent':'active';
    const label=pobGemDisplayName(definition.id,role);
    if(label!==definition.name)result=result.replaceAll(escapedName(definition.name),escapedName(label));
  }
  return result;
}

/** Return source catalog data for one in-scope support definition. */
export function pobSupportDefinition(id) {
  const definition=pobDefinitionById.get(id);
  return supportById.get(id)??supportByEffect.get(definition?.effectId)??null;
}

export const skillForId = id=>SKILLS.find(k=>k.id===id)
  || (id==='summon-skeletons'&&SKILLS.find(k=>k.id==='summon'))
  || pobRuntimeSkill(id);
export const skillFor = s=>skillForId(s.skillId);
export const canUseSkill = (skill,weaponType)=>!!skill?.weapons.includes(weaponType);
export function skillWeaponReason(skill, equipment = {}) {
  const {weapon, offhand} = equipment;
  if (!weapon) return '尚未装备主手武器';
  if (!canUseSkill(skill, weapon.weaponType)) return '主手武器不支持该技能';
  // CalcActiveSkill.lua checks both wielded weapons against weaponTypes.
  if (offhand?.slot === 'weapon' && !canUseSkill(skill, offhand.weaponType)) {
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
  if(!gem||!skill)return false;
  const effects=skill.effects||{};
  const minionLevelId=effects.minion?.levelDataId;
  const minionGem=minionDefinitions.get(minionLevelId==='summon'?'summon-skeletons':minionLevelId);
  if (gem.pob?.sourceBacked) {
    const source = GEM_LEVEL_DATA[gem.pob.id];
    const activeSource = GEM_LEVEL_DATA[skill.id]?.sourceSkillDefinition ?? minionGem?.pob;
    const activeTypes = activeSource?.skillTypes ?? skill.pob?.skillTypes ?? [];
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
  if(gem.mechanic){
    const {type,id}=gem.mechanic;
    if(type==='aura'||type==='orb'||type==='ally'||type==='rune')return true;
    if(type==='mark'||type==='curse'||type==='counter')return hit&&!tags.includes('召唤');
    if(type==='trigger'){
      if(id==='attack'||id==='crit')return hit&&!tags.includes('召唤');
      return true;
    }
    return false;
  }
  switch(gem.id){
    // These hit supports are not elemental-tag restricted: a legal link may
    // simply have no matching damage pool to modify.
    case 'added-fire':case 'added-cold':case 'added-lightning':case 'poison-support':case 'culling':
      return hit;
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
      return minionGem?mainTypes.has('CreatesMinion'):tags.includes('召唤');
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

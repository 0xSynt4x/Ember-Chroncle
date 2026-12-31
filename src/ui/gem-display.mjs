// Unified gem display text: one generator for hover cards, detail
// previews, the skill catalogue, warehouse titles and shop titles, so
// every surface shows the same PoE-style lines (level, requirements,
// cost/reservation/multiplier, effectiveness, stat lines including
// constant stats such as additional projectiles, and quality effect).
// Numbers come straight from GEM_LEVEL_DATA (the imported PoB level
// tables); this module only formats them, it never feeds combat.
import {GEM_LEVEL_DATA, DAMAGE_BASE, DAMAGE_INCREMENT} from '../data/gem-level-data.mjs';
import {STAT_DESC_ZH} from '../data/stat-desc-zh.mjs';
import {GEM_NAMES_ZH} from '../data/gem-names-zh.mjs';
import {ANCESTRAL_TOTEMS, ancestorTotemLevel} from '../skills/ancestral-totems.mjs';
import {escHtml as esc} from '../core/util.mjs';

export const GEM_TAG_ZH = {
  strength:'力量', dexterity:'敏捷', intelligence:'智慧', support:'辅助',
  grants_active_skill:'主动', attack:'攻击', spell:'法术', projectile:'投射物',
  area:'范围', melee:'近战', bow:'弓', fire:'火焰', cold:'冰霜', lightning:'闪电',
  chaos:'混沌', physical:'物理', duration:'持续', channelling:'引导', critical:'暴击',
  slam:'猛击', strike:'打击', warcry:'战吼', curse:'诅咒', hex:'咒术', mark:'印记',
  aura:'光环', herald:'捷', banner:'旗帜', brand:'烙印', totem:'图腾', trap:'陷阱',
  mine:'地雷', minion:'召唤', movement:'位移', travel:'位移', blink:'闪现', orb:'法球',
  nova:'新星', chaining:'连锁', vaal:'瓦尔', trigger:'触发', guard:'守护', stance:'姿态',
  link:'链接', blessing:'祝福', arcane:'秘术', exceptional:'卓越', low_max_level:'低等级上限',
  awakened:'觉醒', golem:'魔像', retaliation:'反击', pact:'契约', random_element:'随机元素',
};
export const gemTagZh = tag => GEM_TAG_ZH[tag] || tag;


// Token fallback for stat ids without a translated template. Every token
// of every in-scope stat id must resolve here (or to a template), so no
// English leaks into a card; tests/gem-display-audit.test.mjs enforces it.
const STAT_TOKEN_BASE={actor:'',damage:'伤害',chaos:'混沌',fire:'火焰',cold:'冰霜',lightning:'闪电',physical:'物理',elemental:'元素',spell:'法术',melee:'近战',attack:'攻击',cast:'施法',speed:'速度',critical:'暴击',strike:'打击',chance:'几率',multiplier:'倍率',life:'生命',mana:'魔力',energy:'能量',shield:'护盾',maximum:'最大',minimum:'最小',added:'附加',global:'全局',base:'基础',skill:'技能',gem:'宝石',level:'等级',duration:'持续时间',effect:'效果',area:'范围',of:'',projectile:'投射物',minion:'召唤物',totem:'图腾',trap:'陷阱',mine:'地雷',ailment:'异常',bleeding:'流血',poison:'中毒',ignite:'点燃',burning:'燃烧',chilled:'冰缓',enemies:'敌人',vs:'对',against:'对',while:'时',on:'',full:'满血',hit:'击中',hits:'击中',kill:'击杀',killing:'击杀',blow:'',target:'目标',per:'每',charge:'充能',charges:'充能',resistance:'抗性',resistances:'抗性',accuracy:'命中',rating:'值',movement:'移动',throwing:'投掷',accuracy_rating:'命中值',leech:'偷取',gain:'获得',regen:'回复',recovery:'恢复',cooldown:'冷却',cost:'消耗',reservation:'保留',efficiency:'效率',aura:'光环',curse:'诅咒',hex:'诅咒',brand:'烙印',warcry:'战吼',slam:'重击',stun:'眩晕',knockback:'击退',chain:'连锁',fork:'分叉',pierce:'穿透',repeat:'重复',additional:'额外',number:'数量',allowed:'上限',radius:'半径',aggro:'仇恨',larger:'更大',defensive:'防御',stance:'姿态',taken:'承受',near:'附近',you:'你',recent:'新召唤',wakened:'觉醒',fury:'狂怒',ghost:'幻灵',ghosts:'幻灵',phantasm:'幻灵',grant:'赋予',to:'',from:'来自',support:'',final:'总增',deal:'造成',no:'不',cannot:'无法',inflict:'施加',status:'状态',ailments:'异常',is:'',can:'可',own:'拥有',show:'显示',average:'平均',instead:'代替',dps:'每秒伤害',quality:'品质',display:'显示',remote:'远程',mined:'地雷',by:'',disable:'禁用',if:'若',under:'低于',enemy:'敌人',all:'全部',non:'非',damaging:'伤害',over:'持续',time:'时间',rapid:'快速',decay:'衰减',better:'强化',unbound:'无拘',controlled:'受控',destruction:'毁灭',multicast:'多重施法',multiple:'多重',lesser:'次级',inspiration:'启迪',righteous:'正义',lose:'失去',threshold:'阈值',use:'使用',sentinels:'哨兵',have:'拥有',random:'随机',templar:'圣堂',puppet:'傀儡',master:'主人',buff:'增益',parent:'本体',ms:'毫秒',focussed:'专注',focused:'专注',focus:'专注',deathmark:'死亡印记',instability:'不稳定',per_minute:'每分钟',minute:'分钟',second:'秒',infernal:'炼狱',legion:'军团',minions:'召唤物',burning_effect:'燃烧效果',extra:'额外',stacks:'层',max:'最大',debilitate:'衰弱',chance_to:'几率',to_add_as:'额外转化为',add_as:'额外转化为',supported:'被辅助',elemental_damage:'元素伤害',global_chance:'几率',life_gain:'生命回复',per_target:'每目标',big:'重击',ruthless:'残暴',fortify:'护体',brutality:'残暴',void:'虚空',manipulation:'操纵',hypothermia:'低温',chance_to_bleed:'流血几率',chance_to_ignite:'点燃几率',better_ailments:'强化异常',unbound_ailments:'无拘异常',more_duration:'延长持续',reduced_duration:'缩短持续',controlled_destruction:'受控毁灭',minion_damage:'召唤物伤害',minion_maximum_life:'召唤物最大生命',trap_damage:'陷阱伤害',mine_damage:'地雷伤害',projectile_damage:'投射物伤害',melee_physical_damage:'近战物理伤害',attack_speed:'攻击速度',cast_speed:'施法速度',critical_strike_chance:'暴击率',critical_strike_multiplier:'暴击倍率',area_of_effect:'范围效果',skill_effect_duration:'技能效果持续时间',damage_over_time:'持续伤害',ailment_damage:'异常伤害',chaos_damage:'混沌伤害',fire_damage:'火焰伤害',cold_damage:'冰霜伤害',lightning_damage:'闪电伤害',physical_damage:'物理伤害',spell_damage:'法术伤害',elemental_resistance:'元素抗性',movement_speed:'移动速度',throwing_speed:'投掷速度',projectile_speed:'投射物速度',mana_cost:'魔力消耗',life_leech:'生命偷取',mana_leech:'魔力偷取',energy_shield:'能量护盾',maximum_life:'最大生命',maximum_mana:'最大魔力',maximum_energy_shield:'最大能量护盾',armour:'护甲',evasion:'闪避',block:'格挡',dodge:'躲避',suppress:'压制',exposure:'曝露',penetration:'穿透',conversion:'转化',converted:'转化',extra_damage:'额外伤害',increased:'提高',reduced:'降低',more:'总增',less:'总降',faster:'更快',slower:'更慢',stronger:'更强',weaker:'更弱',higher:'更高',lower:'更低',greater:'更大',smaller:'更小',longer:'更长',shorter:'更短',warcries:'战吼',offering:'奉献',herald:'使者',banner:'旗帜',link:'链接',retaliation:'反击',vaal:'瓦尔',awakened:'觉醒',exceptional:'卓越',strength:'力量',dexterity:'敏捷',intelligence:'智慧',attribute:'属性',requirements:'需求',requirement:'需求',unlock:'解锁',available:'可用',usable:'可用',equipped:'已装备',socketed:'已镶嵌',linked:'已连接',active:'主动',passive:'被动',triggered:'触发',trigger:'触发',instant:'瞬发',channelling:'引导',channelled:'引导',blessing:'祝福',mark:'印记',arcane:'奥术',orb:'法球',blink:'闪现',travel:'位移',movement_skill:'位移技能',bow:'弓',wand:'法杖',weapon:'武器',shield_skill:'盾牌技能',dual:'双持',wielding:'持',two:'双',handed:'手',one:'单',unarmed:'空手',claw:'爪',dagger:'匕首',sword:'剑',axe:'斧',mace:'锤',staff:'长杖',sceptre:'短杖',spear:'矛',flail:'连枷',quarterstaff:'长棍',crossbow:'弩',gun:'枪',rifle:'步枪',pistol:'手枪',cannon:'炮',launcher:'发射器',grenade:'手榴弹',bomb:'炸弹',explosive:'爆炸物',arrow:'箭',bolt:'弩箭',bullet:'子弹',shell:'炮弹',missile:'导弹',rocket:'火箭',laser:'激光',beam:'光束',wave:'波',nova:'新星',blast:'爆炸',burst:'爆发',strike_skill:'打击技能',slam_skill:'重击技能',warcry_skill:'战吼技能',brand_skill:'烙印技能',totem_skill:'图腾技能',trap_skill:'陷阱技能',mine_skill:'地雷技能',minion_skill:'召唤技能',aura_skill:'光环技能',curse_skill:'诅咒技能',hex_skill:'诅咒技能',mark_skill:'印记技能',link_skill:'链接技能',banner_skill:'旗帜技能',herald_skill:'使者技能',offering_skill:'奉献技能',retaliation_skill:'反击技能',vaal_skill:'瓦尔技能',awakened_skill:'觉醒技能',exceptional_skill:'卓越技能'};

const STAT_TOKEN_OVERRIDES={convert:'转化',power:'威力',projectiles:'投射物',blood:'鲜血',x:'',range:'范围',for:'',rage:'盛怒',in:'',cry:'战吼',attacks:'攻击',variation:'随机',stage:'阶段',apply:'施加',storm:'风暴',angle:'角度',stack:'层',override:'',frequency:'频率',freeze:'冰冻',frenzy:'狂怒',up:'',endurance:'耐力',with:'',explosion:'爆炸',shock:'感电',count:'数量',ground:'地面',and:'与',distance:'距离',spiral:'螺旋',at:'',rate:'率',cap:'上限',rare:'稀有',detonation:'引爆',blade:'刀锋',corpse:'尸体',or:'或',total:'总',delay:'延迟',when:'时',frost:'冰霜',stages:'阶段',nearby:'附近',self:'自身',unique:'传奇',modifiers:'加成',value:'数值',cascade:'多重范围',throw:'投掷',kinetic:'动能',ice:'冰',monster:'怪物',summon:'召唤',absorbed:'吸收',additive:'附加',targets:'目标',traps:'陷阱',as:'',sigil:'符印',slash:'斩击',charged:'充能',dead:'死亡',create:'创造',limit:'上限',rain:'雨',arrows:'箭矢',firestorm:'烈焰风暴',spread:'散射',interval:'间隔',mines:'地雷',reave:'破空斩',golems:'魔像',empowers:'增幅',next:'下一次',shockwave:'冲击波',side:'侧',sigils:'符印',snapping:'噬咬',adder:'蝰蛇',rune:'符文',intensity:'强度',windstorm:'风暴',holy:'神圣',monsters:'怪物',call:'召唤',detonate:'引爆',corpses:'尸体',es:'能量护盾',not:'不',death:'死亡',initial:'初始',multistrike:'多重打击',spells:'法术',flameblast:'烈焰爆破',surge:'激增',pulse:'脉冲',bladefall:'坠刃',volley:'齐射',vortex:'漩涡',sunder:'破裂',parallel:'平行',smite:'圣击',low:'低',cleave:'横扫',cleave1:'横扫',regeneration:'回复',bleed:'流血',sand:'黄沙',consumed:'消耗',attacker:'攻击者',dominated:'支配',hitting:'击中',molten:'熔火',absorb:'吸收',arctic:'极地',arc:'电弧',remaining:'剩余',expanding:'扩张',cone:'锥形',release:'释放',first:'首次',rotation:'旋转',local:'',experience:'经验',spectral:'灵体',pierced:'穿透',flame:'火焰',spike:'尖刺',tornado:'龙卷',grants:'赋予',blades:'刀锋',withered:'枯萎',cascades:'多重范围',impale:'穿刺',after:'后',divine:'神圣',spears:'长矛',corrosive:'腐蚀',shroud:'帷幕',rope:'绳索',ancestral:'先祖',globe:'法球',executioner:'处刑者',flask:'药剂',upgrade:'升级',hammers:'重锤',double:'双倍',recently:'近期',volatile:'不稳定',consume:'消耗',desecrate:'亵渎',chill:'冰缓',leeching:'偷取中',bonus:'加成',chains:'连锁',maim:'残废',skills:'技能',impact:'冲击',storms:'风暴',siphon:'虹吸',each:'每个',be:'',flamethrower:'喷火',crit:'暴击',secondary:'次级',offset:'偏移',spirit:'灵体',spikes:'尖刺',num:'数量',light:'光',amount:'数量',blasphemy:'诅咒光环',rallying:'激励',left:'残留',every:'每',circle:'环形',laying:'布置',momentum:'动量',crack:'裂缝',dist:'距离',mirage:'幻影',archer:'射手',virulent:'剧毒',fired:'发射',steel:'钢铁',resist:'抗性',tempest:'风暴',berserk:'狂暴',loss:'流失',tethered:'束缚',paint:'绘制',seismic:'地震',only:'仅',hexblast:'咒术爆炸',sphere:'法球',scythe:'镰刀',sacrifice:'献祭',absolution:'赦免',take:'承受',used:'使用',galvanic:'电流',field:'力场',fissure:'裂隙',manaforged:'魔力锻造',fusillade:'齐射',corrupted:'腐蚀',locus:'定点',the:'',merged:'合并',summoned:'召唤',removable:'可移除',affected:'受影响',snap:'寒霜',nonlethal:'非致命',spent:'消耗',form:'形态',based:'',location:'位置',magnitude:'幅度',viper:'毒蛇',wield:'持',fuse:'引线',passed:'经过',fireball:'火球',recover:'回复',cull:'斩杀',scale:'体积',bear:'熊',blind:'致盲',ignited:'点燃',shocked:'感电',zap:'电击',selection:'选择',bias:'偏向',burn:'燃烧',starting:'起始',twice:'两次',primary:'主要',forget:'遗忘',list:'',raging:'狂怒',spawn:'生成',overpowered:'压制',shot:'射击',thunder:'雷霆',static:'静电',crash:'重击',third:'第三次',volleys:'齐射',steps:'步',place:'放置',aoe:'范围',removed:'移除',cremation:'火葬',fires:'发射',tectonic:'地壳',points:'点',strikes:'打击',tower:'塔',phys:'物理',turn:'转向',spores:'孢子',ammo:'弹药',recall:'召回',brands:'烙印',applied:'施加',bladestorm:'剑刃风暴',slashing:'斩击',close:'近身',blunt:'钝器',bone:'白骨',stored:'储存',poisons:'中毒',released:'释放',retain:'保留',barrage:'弹幕',equals:'等于',empower:'赋能',limitation:'限制',specifier:'',stat:'词条',empowered:'增幅',winter:'寒冬',activation:'激活',disintegrate:'瓦解',bubble:'气泡',hexed:'被诅咒',hydrosphere:'水球',hydro:'水',sacrificed:'献祭',ancestor:'先祖',soulfeast:'灵魂盛宴',mod:'词缀',trauma:'创伤',seconds:'秒',tornados:'龙卷',soul:'灵魂',before:'前',transfer:'转移',napalm:'凝固汽油',window:'窗口',consuming:'消耗',off:'',hand:'手',corrupting:'腐蚀',ward:'结界',pyre:'火葬堆',wildshard:'野性碎片',disgorge:'喷吐',bloodstained:'染血',crystalfall:'水晶坠落',
repeats:'重复',flurry:'乱舞',sweep:'横扫',hammerfall:'重锤坠落',granted:'赋予',during:'期间',enduring:'不朽',doubles:'幻影',changed:'切换',mortal:'不朽',limited:'上限',cores:'核心',core:'核心',caustic:'腐蚀',explode:'爆炸',add:'附加',discharge:'解放',velocity:'速度',wall:'墙',expand:'扩张',ring:'环形',other:'其他',than:'',temporal:'时间',players:'玩家',leader:'领队',skeletons:'骷髅',normal:'普通',magic:'魔法',dominating:'支配',unqiue:'传奇',sequences:'序列',concentrated:'集中',ignites:'点燃',always:'总是',reserves:'保留',unmodifiable:'不可修改',infused:'灌注',recharge:'充能回复',evade:'闪避',visual:'',breath:'吐息',skulls:'头骨',frozen:'冰冻',new:'新',teleport:'传送',echo:'回响',curses:'诅咒',emerge:'出现',thrown:'投掷',ball:'法球',spirits:'灵体',creation:'创造',blocked:'格挡',upheaval:'剧变',glacial:'冰川',reduce:'降低',pyroclast:'火山',ash:'灰烬',overkill:'溢出伤害',agony:'痛苦',scorpions:'蝎子',virulence:'毒性',champions:'冠军',champion:'冠军',reduction:'降低',tendrils:'触须',cluster:'集束',osm:'',ally:'友军',allies:'友军',innervate:'振奋',fixed:'固定',lingering:'残留',spinning:'旋转',gore:'血腥',swift:'迅捷',affliction:'苦痛',step:'步',min:'最小',skeletal:'骷髅',health:'生命',dealt:'造成',maimed:'残废',erruption:'喷发',geyers:'间歇泉',barrier:'屏障',height:'高度',receive:'获得',aggravate:'加重',flamethrowers:'喷火',beams:'光束',earthquake:'地震',aftershocks:'余震',hinder:'阻碍',pod:'豆荚',vines:'藤蔓',relics:'圣物',lancing:'穿刺',conduit:'导体',spend:'消耗',recalled:'召回',sanctify:'圣化',dark:'黑暗',ritual:'仪式',purge:'净化',expose:'曝露',matching:'匹配',highest:'最高',element:'元素',penetrate:'穿透',consecrated:'奉献',width:'宽度',boost:'增益',quick:'快速',placement:'放置',combat:'战斗',pulverise:'粉碎',variance:'随机',cobra:'眼镜蛇',lash:'鞭笞',gains:'获得',inflicted:'施加',accumulating:'累积',elusive:'飘忽',taunt:'嘲讽',skitterbots:'跳跃机器人',mamba:'曼巴',returning:'返回',tethering:'束缚',cloak:'斗篷',manaweave:'魔力编织',unreserved:'未保留',intimidating:'威吓',tertiary:'三级',immolation:'献祭',blackhole:'黑洞',tick:'跳动',intensify:'强化',outside:'外部',firewalls:'火墙',firewall:'火墙',attached:'附着',mtx:'',water:'水',lowest:'最低',resonance:'共鸣',price:'代价',weapons:'武器',petrified:'石化',below:'低于',half:'一半',prevent:'防止',cruelty:'残忍',lifetap:'生命分流',voltaxic:'伏打',vortices:'漩涡',bounces:'弹跳',helix:'螺旋',rotations:'旋转',activiation:'激活',crush:'碾压',refresh:'刷新',stolen:'偷取',boneshatter:'碎骨',freezing:'冰冻',long:'长',eye:'眼',shards:'碎片',firing:'发射',forward:'前方',source:'来源',pure:'纯粹',spheres:'法球',alchemists:'炼金师',once:'一次',volcanic:'火山',hexes:'诅咒',venom:'毒液',gyre:'旋涡',capture:'捕获',reap:'收割',leaving:'留下',lasts:'持续',redirects:'重定向',mirages:'幻影',meteors:'陨星',drop:'掉落',rejuvenation:'回春',pluspercent:'',prismatic:'棱光',snipe:'狙击',unprimed:'未蓄力',immunity:'免疫',perfect:'完美',timing:'时机',escape:'逃脱',gained:'获得',between:'之间',subsequent:'后续',targeting:'瞄准',floating:'漂浮',hammerslam:'重锤猛击',hammerslams:'重锤猛击',hammer:'重锤',shields:'护盾',discus:'铁饼',action:'行动',a:'',exerted:'增幅',applies:'施加',links:'链接',within:'内',units:'单位',rupture:'破裂',break:'打破',keystone:'基石',seize:'夺取',flesh:'血肉',enervating:'衰弱',grasp:'抓握',great:'强大',avalanche:'雪崩',ignore:'无视',hexproof:'咒术免疫',forks:'分叉',poisoned:'中毒',malignant:'恶性',madness:'疯狂',reaching:'达到',gluttony:'暴食',frostmage:'霜法师',reserved:'保留',overloaded:'过载',losing:'失去',channel:'引导',moving:'移动',metres:'米',excommunicate:'放逐',hallowing:'神圣化',powerup:'威力',golem:'魔像',damage:'伤害',speed:'速度',effect:'效果',life:'生命',duration:'持续时间',
number_of_points:'数量',per_side:'每侧',power_up:'威力',up_to_cap:'上限',per_5_power:'每5威力',per_10_power:'每10威力',X:'',final:'总增',second_form:'二阶段',总增:'总增',guard:'守护','X%':'','100ms':'100毫秒','3s':'3秒','400%':'上限400%','100%':'100%','10%':'10%',cyclone:'旋风斩',bolts:'冰霜弹',frostbolt:'冰霜弹',warp:'传送',alternate:'异形',index:'',spectres:'幽魂',mirror:'魅影',clones:'分身',stone:'巨石',plus:'强化'};
// Explicit priority: the override table wins over the base table for
// duplicate tokens (this used to be an Object.assign mutation whose
// order was the only record of which translation was live).
const STAT_TOKEN={...STAT_TOKEN_BASE,...STAT_TOKEN_OVERRIDES};

// Internal/display-only stats PoE never prints on the gem: quality
// display mirrors, art variants, PvP scaling, terrain attachment, flags.
const HIDDEN_STAT = /quality_display_|^display_|_description_mode$|_art_variation|pvp|terrain_arrow|support_flags$|^base_is_|^skill_can_|_is_gem$|_average$|base_display_|display_minion|_x_dist$|_distance_offset$|_variation|_description|alternate_gem_index/;
export const isDisplayStat = id => id.startsWith('display_linked_curse') || !HIDDEN_STAT.test(id);

const fmt = value => {
  const rounded = Math.round(value * 1000) / 1000;
  return String(Object.is(rounded, -0) ? 0 : rounded);
};

// PoB stores some stats in display units that need converting before the
// translated template (which already says 每秒 / 秒 / %) can take them.
function displayValue(id, value) {
  if (/permyriad/.test(id)) return value / 100;
  if (/_per_minute/.test(id)) return value / 60;
  if (/_ms$|_milliseconds/.test(id)) return value / 1000;
  // Bare duration stats are milliseconds in PoB (base_skill_effect_duration
  // 3400 = 3.4s); percentage duration stats carry % in the id.
  if (/duration/.test(id) && !/%/.test(id)) return value / 1000;
  return value;
}

function statLabel(id) {
  let text = id
    .replace(/_\+permyriad$/, '')
    .replace(/_permyriad$/, '')
    .replace(/_\+%_final/g, '_总增')
    .replace(/_\+%/g, '')
    .replace(/_-%/g, '')
    .replace(/_%/g, '')
    .replace(/_\+/g, '')
    .replace(/_per_minute/g, '_per_second')
    .replace(/_ms$/, '')
    .replace(/_milliseconds/g, '');
  const parts = text.split('_');
  const out = [];
  for (let i = 0; i < parts.length; i++) {
    const three = parts.slice(i, i + 3).join('_');
    const two = parts[i] + '_' + (parts[i + 1] || '');
    if (STAT_TOKEN[three] !== undefined) { if (STAT_TOKEN[three]) out.push(STAT_TOKEN[three]); i += 2; }
    else if (STAT_TOKEN[two] !== undefined) { if (STAT_TOKEN[two]) out.push(STAT_TOKEN[two]); i++; }
    else if (STAT_TOKEN[parts[i]] !== undefined) { if (STAT_TOKEN[parts[i]]) out.push(STAT_TOKEN[parts[i]]); }
    else out.push(parts[i]);
  }
  return out.join('') || id;
}

// One stat line. `group` holds the values sharing one template (min/max
// pairs); single-placeholder templates render per stat so two distinct
// "more damage" stats never collapse into one line.
function statLine(id, value, group) {
  const tpl = STAT_DESC_ZH[id];
  if (tpl) {
    return tpl.replace(/\{(\d+)(?::\+d)?\}/g, (_, index) => {
      const entry = group?.[+index];
      const raw = entry ? displayValue(entry[0], entry[1]) : displayValue(id, value);
      return fmt(raw);
    }).replace(/\s+/g, ' ').trim();
  }
  const shown = displayValue(id, value);
  const pct = /_\+%|_%|permyriad|resistance(_\+)?$|resistances(_\+)?$/.test(id);
  const seconds = /_ms$|_milliseconds/.test(id);
  return `${statLabel(id)} ${shown > 0 ? '+' : ''}${fmt(shown)}${pct ? '%' : seconds ? ' 秒' : ''}`;
}

// Render an ordered {statId: value} map into display lines, pairing
// min/max stats that share a multi-placeholder template.
export function gemStatLines(values) {
  const entries = Object.entries(values).filter(([id, value]) =>
    isDisplayStat(id) && Number.isFinite(value) && value !== 0);
  const lines = [];
  const used = new Set();
  for (const [id, value] of entries) {
    if (used.has(id)) continue;
    const tpl = STAT_DESC_ZH[id];
    if (tpl && /\{[1-9]/.test(tpl)) {
      const group = entries.filter(([other]) => STAT_DESC_ZH[other] === tpl)
        .sort(([a], [b]) => (a.includes('minimum') ? 0 : 1) - (b.includes('minimum') ? 0 : 1));
      // A lone stat whose template expects a second value (base radius)
      // fills every placeholder with its own value.
      lines.push(statLine(id, value, group.length > 1 ? group : [[id, value], [id, value], [id, value], [id, value]]));
      for (const [other] of group) used.add(other);
    } else {
      lines.push(statLine(id, value));
      used.add(id);
    }
  }
  return lines;
}


// Gems whose effect is a secondary/triggered skill carry no stat rows;
// their mechanic line is the description (PoE prints it the same way).
const FALLBACK_DESCRIPTION = {
  'pob-spellslinger': '保留魔力，攻击时触发被辅助的法术。',
  'pob-automation': '自动施放被辅助的瞬发技能。',
  'pob-autoexertion': '自动施放被辅助的战吼。',
  'pob-support-impending-doom': '辅助诅咒技能，诅咒结束时触发厄运爆炸。',
  'pob-support-flamewood': '辅助召唤图腾的技能，图腾被击中时触发复仇烈焰。',
  'pob-support-living-lightning': '辅助造成伤害击中的技能，造成闪电伤害时触发召唤活体闪电。',
  'pob-gem-detonate-mines': '立即连锁引爆全部已布置的地雷。',
  'pob-spectral-throw': '投掷武器，飞出后返回，造成攻击伤害。',
};

const COST_ZH = {
  Mana: v => `耗魔 ${fmt(v)}`,
  Life: v => `消耗生命 ${fmt(v)}`,
  Soul: v => `消耗灵魂 ${fmt(v)}`,
  ManaPerMinute: v => `每秒消耗魔力 ${fmt(v / 60)}`,
  ManaPercent: v => `消耗 ${fmt(v)}% 魔力`,
  ManaPercentPerMinute: v => `每秒消耗 ${fmt(v / 60)}% 魔力`,
  LifePerMinute: v => `每秒消耗生命 ${fmt(v / 60)}`,
  EnergyShield: v => `消耗能量护盾 ${fmt(v)}`,
  Rage: v => `消耗盛怒 ${fmt(v)}`,
};

// One identity resolution for every gem card, explicit priority:
// caller override > catalogue default. Name/description fall through
// on any falsy value; tags only when the override list is non-empty.
// (Ancestral totems default to their totem def, other gems to
// GEM_NAMES_ZH / FALLBACK_DESCRIPTION / the level-data tags.)
function resolveGemIdentity(overrides, defaults) {
  return {
    name: overrides.name || defaults.name,
    description: overrides.description || defaults.description,
    tags: overrides.tags?.length ? overrides.tags : defaults.tags,
  };
}

function ancestralModel(id, level, quality, overrides) {
  const totem = ANCESTRAL_TOTEMS[id];
  const row = ancestorTotemLevel(id, level);
  const requirementRow = ancestorTotemLevel(id, overrides.requirementLevel ?? level);
  const statLines = [
    `图腾以你的武器造成 ${row.damagePct}% 基础攻击伤害`,
    totem.buffKind === 'meleeMore'
      ? `图腾存活时，你与附近友军的近战伤害总增 +${row.buffPct}%`
      : `图腾存活时，你与附近友军的攻击速度总增 +${row.buffPct}%`,
    `图腾持续 ${totem.duration} 秒`,
    `图腾放置速度提高 ${fmt(totem.placementSpeedPct * 100)}%`,
  ];
  if (totem.attackSpeedFactor !== 1) {
    statLines.push(`基础攻击速度为武器的 ${fmt(totem.attackSpeedFactor * 100)}%`);
  }
  if (totem.additionalTotemLimit) {
    statLines.push(`可额外召唤 ${totem.additionalTotemLimit} 个图腾`);
  }
  const metaLines = totem.vaal
    ? [`消耗灵魂 ${totem.vaal.soulCost}`,
      `可储存 ${totem.vaal.storedUseCapacity} 次使用`,
      `灵魂获取受阻 ${totem.vaal.soulPreventionDuration} 秒`]
    : [`耗魔 ${row.manaCost}`];
  return {
    id, ...resolveGemIdentity(overrides, totem),
    level, quality,
    requirements: {level: requirementRow.levelRequirement, strength: requirementRow.strength, dexterity: 0, intelligence: 0},
    metaLines,
    statLines,
    qualityLines: totem.qualityTotemDamagePct
      ? [`品质效果（每 1% 品质）：图腾伤害提高 ${fmt(totem.qualityTotemDamagePct * 100)}%`]
      : [],
  };
}

/**
 * Display model for one gem at a level/quality. Returns null only when
 * the id has no level data at all (callers then keep their old text).
 */
export function gemDisplayModel(id, {level = 1, requirementLevel, quality = 0, name, description, tags} = {}) {
  const shownLevel = Math.max(1, Math.trunc(level) || 1);
  const shownQuality = Math.max(0, Math.trunc(quality) || 0);
  if (ANCESTRAL_TOTEMS[id]) return ancestralModel(id, shownLevel, shownQuality, {name, description, tags, requirementLevel});
  const data = GEM_LEVEL_DATA[id];
  if (!data?.levelRows?.length) return null;
  const row = data.levelRows[Math.min(shownLevel, data.levelRows.length) - 1];
  // Requirements read the gem's own trained level, never the
  // bonus-raised effect level shown for its stats.
  const reqLevel = Math.max(1, Math.trunc(requirementLevel) || shownLevel);
  const reqRow = data.levelRows[Math.min(reqLevel, data.levelRows.length) - 1];
  const requirements = {
    level: reqRow.levelRequirement ?? data.requirements?.[Math.min(reqLevel, data.requirements.length) - 1] ?? 1,
    strength: reqRow.attributes?.strength ?? 0,
    dexterity: reqRow.attributes?.dexterity ?? 0,
    intelligence: reqRow.attributes?.intelligence ?? 0,
  };

  // Stat values: level row (damage stats scaled by the same PoB
  // effectiveness formula combat uses), plus constant stats, plus the
  // quality contribution at the shown quality.
  const values = {};
  const statNames = data.sourceSkillDefinition?.stats || [];
  const baseEff = data.sourceSkillDefinition?.baseEffectiveness;
  const incEff = data.sourceSkillDefinition?.incrementalEffectiveness;
  const actorLevel = Math.max(1, requirements.level || 1);
  const effectiveness = (DAMAGE_BASE + DAMAGE_INCREMENT * (actorLevel - 1))
    * (baseEff?.status === 'present' ? baseEff.value : 1)
    * (1 + (incEff?.status === 'present' ? incEff.value : 0)) ** (actorLevel - 1);
  for (const [stat, raw] of Object.entries(row.statValues || {})) {
    const interpolation = row.statInterpolation?.[statNames.indexOf(stat)] ?? 1;
    values[stat] = interpolation === 3 ? Math.floor(effectiveness * raw + 0.5) : raw;
  }
  for (const [stat, raw] of Object.entries(data.constantStats || {})) {
    values[stat] = (values[stat] ?? 0) + raw;
  }
  if (shownQuality > 0) {
    for (const [stat, perQuality] of Object.entries(data.qualityStats || {})) {
      values[stat] = (values[stat] ?? 0) + Math.trunc(perQuality * shownQuality);
    }
  }

  const metaLines = [];
  for (const [kind, amount] of Object.entries(row.cost || {})) {
    if (amount) metaLines.push((COST_ZH[kind] || (v => `消耗 ${fmt(v)}`))(amount));
  }
  if (!Object.keys(row.cost || {}).length && row.manaCost) metaLines.push(`耗魔 ${fmt(row.manaCost)}`);
  if (row.manaMultiplier) metaLines.push(`魔力倍率 ${fmt(100 + row.manaMultiplier)}%`);
  if (row.manaReservationPercent) metaLines.push(`保留 ${fmt(row.manaReservationPercent)}% 魔力`);
  if (row.lifeReservationPercent) metaLines.push(`保留 ${fmt(row.lifeReservationPercent)}% 生命`);
  if (row.manaReservationFlat) metaLines.push(`保留 ${fmt(row.manaReservationFlat)} 魔力`);
  if (row.lifeReservationFlat) metaLines.push(`保留 ${fmt(row.lifeReservationFlat)} 生命`);
  const sourceFields = data.sourceLevelRows?.[Math.min(shownLevel, data.sourceLevelRows.length) - 1]?.sourceFields || {};
  const isAttack = data.skillTypes?.includes('Attack');
  if (isAttack && sourceFields.baseMultiplier) {
    metaLines.push(`伤害效用 ${fmt(sourceFields.baseMultiplier * 100)}%`);
  }
  const addedEff = data.addedDamageEffectiveness?.[Math.min(shownLevel, data.addedDamageEffectiveness.length) - 1]
    ?? (isAttack ? sourceFields.damageEffectiveness : undefined);
  if (Number.isFinite(addedEff)) metaLines.push(`附加伤害效用 ${fmt(addedEff * 100)}%`);
  if (sourceFields.critChance) metaLines.push(`暴击率 ${fmt(sourceFields.critChance)}%`);
  const castTime = data.timing?.topLevel?.castTime;
  if (castTime) metaLines.push(isAttack ? `攻击间隔 ${fmt(castTime)} 秒` : `施放时间 ${fmt(castTime)} 秒`);
  const attackSpeed = row.sourceTiming?.attackSpeedMultiplier;
  if (attackSpeed) metaLines.push(`基础攻击速度提高 ${fmt(attackSpeed)}%`);
  if (row.cooldown) metaLines.push(`冷却 ${fmt(row.cooldown)} 秒`);
  if (row.cooldown && (data.tags||[]).some(tag=>/trap|陷阱/i.test(tag))) metaLines.push('可储存 3 次使用');
  if (row.soulPreventionDuration) metaLines.push(`灵魂获取受阻 ${fmt(row.soulPreventionDuration)} 秒`);
  if (row.vaalStoredUses > 1) metaLines.push(`可储存 ${row.vaalStoredUses} 次使用`);

  const qualityLines = Object.keys(data.qualityStats || {}).length
    ? gemStatLines(data.qualityStats).map(line => `品质效果（每 1% 品质）：${line}`)
    : [];

  return {
    id,
    ...resolveGemIdentity({name, description, tags}, {
      name: GEM_NAMES_ZH[id] || id,
      description: FALLBACK_DESCRIPTION[id] || '',
      tags: data.tags || [],
    }),
    level: shownLevel, quality: shownQuality,
    requirements, metaLines,
    statLines: gemStatLines(values),
    qualityLines,
  };
}

// Full requirement line with unmet entries in red (PoE style).
// available: {level,strength,dexterity,intelligence}; missing keys
// are treated as met so text-only surfaces stay neutral.
export function requirementLineHtml(requirements, available = {}) {
  const part = (label, key) => {
    const value = requirements[key];
    if (!value && key !== 'level') return '';
    const unmet = available[key] !== undefined && available[key] < value;
    return `<span class="${unmet ? 'req-unmet' : ''}">${label} ${value}</span>`;
  };
  const parts = [part('等级', 'level'), part('力量', 'strength'),
    part('敏捷', 'dexterity'), part('智慧', 'intelligence')].filter(Boolean);
  return `需求：${parts.join(' · ')}`;
}

// Gem card meta: requirement on its own single line (unmet red), the
// cost/multiplier lines below it — never stacked requirement entries.
export function requirementMetaHtml(model, available, esc) {
  if (!model) return '';
  const meta = model.metaLines.map(esc).join(' · ');
  return `<div class="plate-requirements">${requirementLineHtml(model.requirements, available)}</div>`
    + (meta ? `<div class="gem-card-note">${meta}</div>` : '');
}

export function requirementLine(requirements) {
  const parts = [`等级 ${requirements.level}`];
  if (requirements.strength) parts.push(`力量 ${requirements.strength}`);
  if (requirements.dexterity) parts.push(`敏捷 ${requirements.dexterity}`);
  if (requirements.intelligence) parts.push(`智慧 ${requirements.intelligence}`);
  return `需求：${parts.join(' · ')}`;
}

/** Plain-text card (native title tooltips, tests, audit). */
export function gemDisplayText(id, options = {}) {
  const model = gemDisplayModel(id, options);
  if (!model) return '';
  return [
    `${model.name} 等级${model.level}${model.quality ? ` · 品质 ${model.quality}%` : ''}`,
    model.tags.map(gemTagZh).join(' · '),
    requirementLine(model.requirements),
    ...model.metaLines,
    model.description,
    ...model.statLines,
    ...model.qualityLines,
  ].filter(Boolean).join('\n');
}

// Experience bar for one owned gem instance (hover card bottom +
// persistent-skill card share it). Cap = training cap; at cap the bar
// is full. xp may exceed the next threshold after curve recalibration,
// so the fill clamps at 100%.
export function gemXpBarHtml({level, xp}, cap = 20) {
  const need = level >= 20 ? 0 : Math.round(250 * 2 ** (level - 1));
  const full = level >= cap || !need;
  const pct = full ? 100 : Math.min(100, Math.max(0, (xp || 0) / need * 100));
  const label = full || (xp || 0) >= need ? '经验已满' : `经验 ${Math.floor(xp || 0).toLocaleString('zh-CN')} / ${need.toLocaleString('zh-CN')}`;
  return `<div class="gem-progress"><span class="gem-xp">${label}</span><div class="progress-track gem-xp-track" role="progressbar" aria-label="技能石经验" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}"><div class="progress-fill gem-xp-fill" style="inline-size:${pct.toFixed(1)}%"></div></div></div>`;
}

// The one gem hover-card skeleton: title, tag chips, requirement meta,
// description, stat lines, quality lines, then caller-specific footer
// (status / pause / price / XP bar). Shop, warehouse instance and
// skill-tile cards all render through here so title colour, chip and
// line markup can never diverge by surface.
export function gemCardHtml({iconHtml = '', name, nameStyle = '', levelText = '',
  tags = [], meta = '', model = null, footer = ''} = {}) {
  const chips = (tags.length ? tags : ['通用'])
    .map(tag => `<span class="gem-chip">${esc(gemTagZh(tag))}</span>`).join('');
  return `<div class="gem-card">
    <div class="hover-name"${nameStyle ? ` style="${esc(nameStyle)}"` : ''}>${iconHtml}${esc(name)}<span class="gem-card-level">${esc(levelText)}</span></div>
    <div class="gem-chips">${chips}</div>
    ${meta}
    ${model?.description ? `<p class="gem-effect">${esc(model.description)}</p>` : ''}
    ${model?.statLines?.length ? `<p class="gem-effect">${model.statLines.map(esc).join('<br>')}</p>` : ''}
    ${model?.qualityLines?.length ? `<div class="gem-card-note">${model.qualityLines.map(esc).join('<br>')}</div>` : ''}
    ${footer}
  </div>`;
}

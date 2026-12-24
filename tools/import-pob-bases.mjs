// Build with node tools/import-pob-bases.mjs. Only the resulting module ships with the game.
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {ITEM_BASES as previousBases} from '../src/data/item-base-data.mjs';

const source = 'PathOfBuilding-dev/src/Data/Bases';
const files = 'axe mace sword bow wand staff dagger claw shield quiver helmet body gloves boots belt amulet ring'.split(' ');
const output = new URL('../src/data/item-base-data.mjs', import.meta.url);
const sources = await Promise.allSettled(files.map(file => readFile(new URL(`../${source}/${file}.lua`, import.meta.url), 'utf8')));
const digest = createHash('sha256');
// Keep the project's reviewed Chinese labels and item IDs. Properties always come from the Lua rows.
const labels = JSON.parse(await readFile(new URL('./pob-base-labels.json', import.meta.url), 'utf8'));
const byEnglish = new Map(labels.map(base => [base.english, base]));

// These bases are referenced by the equipment unique tables. Their implicits come
// from the selected unique variant, and their IDs never enter the rare mod pool.
const uniqueBaseNames = {
  'Vaal Axe':'瓦尔巨斧', 'Coronal Maul':'日冕巨锤', Meatgrinder:'绞肉锤', 'Terror Maul':'恐怖巨锤', 'Imperial Maul':'帝国巨锤',
  'Ghostflame Blade':'幽焰之刃', "Charan's Sword":'查兰之剑', 'Kinetic Wand':'动能法杖', 'Somatic Wand':'躯体法杖',
  'Blasting Wand':'爆破法杖', 'Vaal Claw':'瓦尔爪', "Hellion's Paw":'地狱犬爪', 'Terror Claw':'恐惧爪',
  'Maple Round Shield':'枫木圆盾', 'Baroque Round Shield':'巴洛克圆盾', 'Studded Round Shield':'镶钉圆盾',
  'Teak Round Shield':'柚木圆盾', 'Elegant Round Shield':'优雅圆盾', 'Spiny Round Shield':'棘刺圆盾', 'Rotted Round Shield':'腐木圆盾',
  'Feathered Arrow Quiver':'羽箭袋', 'Penetrating Arrow Quiver':'穿刺箭袋', 'Ornate Quiver':'华丽箭袋',
  'Vile Arrow Quiver':'邪秽箭袋', 'Spike-Point Arrow Quiver':'尖锋箭袋', 'Bone Helmet':'骸骨头盔', 'Runic Helm':'符文战盔',
  'Runic Crown':'符文王冠', 'Sacrificial Garb':'献祭之装', 'Spiked Gloves':'尖刺手套', 'Fingerless Silk Gloves':'露指丝绸手套',
  'Runic Gauntlets':'符文护手', 'Runic Gages':'符文手套', 'Two-Toned Boots (Evasion/Energy Shield)':'异色短靴（闪避与护盾）',
  'Fugitive Boots':'逃亡短靴', 'Runic Sollerets':'符文铁靴', 'Crystal Belt':'水晶腰带', 'Stygian Vise':'冥河腰带', 'Vanguard Belt':'先锋腰带',
  'Gold Amulet':'金色护身符', 'Shield Crab Talisman':'盾蟹魔符', 'Marble Amulet':'大理石护身符', 'Greatwolf Talisman':'巨狼魔符',
  'Blue Pearl Amulet':'蓝珍珠护身符', 'Rhex Talisman':'恐喙鸟魔符', 'Black Maw Talisman':'黑喉魔符', 'Wolf Alpha Talisman':'头狼魔符',
  'Pearlescent Amulet':'珠光护身符', 'Ruby Amulet':'红玉护身符', 'Unset Amulet':'潜能护身符', 'Astrolabe Amulet':'星盘护身符',
  'Seaglass Amulet':'海玻璃护身符', 'Gold Ring':'金色戒指', 'Unset Ring':'潜能戒指', 'Nameless Ring':'无名戒指',
  'Steel Ring':'合金戒指', 'Opal Ring':'蛋白石戒指', Ring:'戒指', 'Vermillion Ring':'朱砂戒指', 'Formless Ring':'无形戒指',
  'Fugitive Ring':'逃亡戒指', 'Synaptic Ring':'突触戒指', 'Cryonic Ring':'极寒戒指', 'Organic Ring':'有机戒指', 'Enthalpic Ring':'炽热戒指',
};

// The Lua tables use English names. Localise compound names at build time, keeping
// complete phrases for irregular bases and for different variants of the same ring.
const names = {
  'Sundering Axe': '裂刃巨斧', 'Archdemon Crown': '大恶魔王冠',
  'Horned Sceptre': '羊角权杖', 'Stag Sceptre': '鹿角权杖', 'Sambar Sceptre': '水鹿权杖',
  'Morning Star': '晨星之锤', 'Solar Maul': '日耀巨锤',
  'Gale Crown': '狂风之冠', 'Winter Crown': '寒冬之冠', 'Blizzard Crown': '暴雪之冠',
  'Wrist Chopper': '断腕斧', 'Chest Splitter': '破胸斧', 'Rock Breaker': '碎岩锤', 'Battle Hammer': '战斗锤', 'Smallsword': '小型刺剑', 'Courtesan Sword': '侍女刺剑', 'Dragoon Sword': '龙骑兵刺剑', 'Prehistoric Claw': '史前爪', 'Eagle Claw': '鹰爪', "Tiger's Paw": '虎爪',
  'Grinning Fetish': '狞笑权杖', "Tyrant's Sekhem": '暴君圣杖', 'Great Mallet': '巨木槌', 'Colossus Mallet': '巨像木槌',
  'Long Bow': '长弓', 'Long Staff': '长棍', "Faun's Horn": '林神角杖', "Demon's Horn": '恶魔角杖',
  "Cat's Paw": '猫爪', 'Gut Ripper': '裂腹爪', 'Throat Stabber': '刺喉爪', 'Eye Gouger': '剜眼爪',
  'Great White Claw': '大白鲨爪', 'Spiked Bundle': '尖刺束盾', 'Skinning Knife': '剥皮短刀',
  'Plate Vest': '板甲背心', 'Leather Hood': '皮革兜帽', 'Scale Doublet': '鳞甲短衣', 'Silken Wrap': '丝绸裹衣',
  'Necromancer Silks': '死灵丝袍', 'Light Brigandine': '轻型布面甲', 'Full Scale Armour': '全身鳞甲',
  'Wyrmscale Doublet': '蛟鳞短衣', 'Dragonscale Doublet': '龙鳞短衣', 'Full Wyrmscale': '全身蛟鳞甲',
  'Full Dragonscale': '全身龙鳞甲', 'Full Wyvernscale': '全身飞龙鳞甲', 'Chainmail Tunic': '锁链外衣',
  'Chainmail Doublet': '锁链短衣', 'Ringmail Coat': '环甲外套', 'Chain Hauberk': '长身锁甲',
  'Rustic Sash': '素布腰带', 'Chain Belt': '锁链腰带', 'Two-Stone Ring (Cold/Lightning)': '双玉戒指（冰电）',
  'Two-Stone Ring (Fire/Cold)': '双玉戒指（火冰）',
  'Hook Sword': '钩剑', 'Grappler': '擒拿剑', 'Tiger Hook': '猛虎钩剑',
  'Fir Round Shield': '冷杉圆盾', 'Splendid Round Shield': '华丽圆盾', 'Spiked Round Shield': '尖刺圆盾',
  'Sorrow Mask': '哀恸面具', 'Atonement Mask': '赎罪面具', 'Penitent Mask': '忏悔面具',
  'Preserving Gauntlets': '保存护手', 'Guarding Gauntlets': '守卫护手', 'Thwarting Gauntlets': '阻截护手',
  'Tinker Gloves': '巧匠手套', 'Apprentice Gloves': '学徒手套', 'Trapsetter Gloves': '陷阱师手套',
  'Leyline Gloves': '灵脉手套', 'Aetherwind Gloves': '以太风手套', 'Nexus Gloves': '枢纽手套',
  'Basemetal Treads': '基底金属短靴', 'Darksteel Treads': '暗钢短靴', 'Brimstone Treads': '硫磺短靴',
  'Cloudwhisper Boots': '云语短靴', 'Windbreak Boots': '破风短靴', 'Stormrider Boots': '风暴骑士短靴',
  'Duskwalk Slippers': '暮行便鞋', 'Nightwind Slippers': '夜风便鞋', 'Dreamquest Slippers': '逐梦便鞋',
};
const words = {
  Abyssal:'深渊', Agate:'玛瑙', Alder:'桤木', Alloyed:'合金', Ambush:'伏击', Ambusher:'伏击者匕首',
  Amethyst:'紫晶', Amulet:'护身符', Ancestral:'先祖', Ancient:'远古', Angelic:'天使', Antique:'古董', Apex:'巅峰',
  Arcane:'秘法', Arcanist:'秘术师', Archon:'执政官', Arena:'竞技场', Arming:'军用', Armour:'战甲', Arrow:'箭',
  Assassin:'暗杀者', "Assassin's":'刺客', Astral:'星芒', Auric:'鎏金', Aventail:'垂链', Awl:'锥爪', Axe:'斧',
  Barbed:'倒钩', Barbute:'蛮族', Bascinet:'尖顶盔', Baselard:'巴塞尔短剑', Basket:'护篮', Bastard:'半手',
  Battered:'破损', Battle:'战斗', Behemoth:'巨兽', Blade:'之刃', Bladed:'刃锋', Blazing:'烈焰', Blinder:'致盲爪',
  Blood:'鲜血', Blunt:'钝头', Boarding:'登船', Bone:'白骨', Boot:'靴藏', Boots:'短靴', Bow:'弓', Branded:'烙印',
  Brass:'黄铜', Brigandine:'布面甲', Broad:'阔', Broadhead:'宽头', Bronze:'青铜', Bronzescale:'铜鳞', Buckler:'轻盾',
  Buckskin:'鹿皮', Burgonet:'翼盔', Burnished:'磨光', Butcher:'屠夫', Cabalist:'秘教', Cage:'之笼', Calling:'召唤',
  Callous:'冷酷', Cardinal:'深红', Carnal:'血肉', Carved:'雕纹', Carving:'雕刻', Cedar:'雪松', Ceremonial:'仪式',
  Chain:'锁链', Chainmail:'锁子甲', Champion:'冠军', Chestplate:'胸甲', Chimerascale:'奇美拉鳞', Chiming:'钟鸣',
  Chopper:'巨斧', Circlet:'之冠', Citadel:'城塞', Citrine:'黄晶', Clasped:'扣带', Claw:'爪', Cleaver:'劈砍斧',
  Close:'封闭式', Club:'木棒', Coat:'外套', Coif:'锁链帽', Coiled:'盘绕', Colossal:'巨型', Colosseum:'斗兽场',
  "Commander's":'指挥官', Composite:'复合', Compound:'复曲', Cone:'圆锥', Conjurer:'咒术师', "Conjurer's":'咒术师',
  "Conqueror's":'征服者', Conquest:'征战', Convening:'集结', Copper:'赤铜', Coral:'珊瑚', Coronal:'日冕',
  Corroded:'腐蚀', Corrugated:'波纹', Corsair:'海盗', Crescent:'新月', Crested:'冠饰', Crimson:'绯红', Crown:'王冠',
  Crusader:'十字军', Crypt:'地穴', Crystal:'水晶', Curved:'弯曲', Cutlass:'水手弯刀', "Cutthroat's":'割喉者',
  Dagger:'匕首', Death:'死亡', Decimation:'毁灭', Decorative:'装饰', Decurve:'内曲', Deerskin:'鹿皮', Deicide:'弑神',
  Demon:'恶魔', Desert:'沙漠', Despot:'暴君', Destiny:'命运', Destroyer:'毁灭者', Devout:'虔信', Diamond:'钻石',
  Dire:'恐兽', Divine:'神圣', Double:'双刃', Dragon:'巨龙', Dragonbone:'龙骨', Dragonscale:'龙鳞', Dread:'恐惧', Dream:'幻梦',
  Driftwood:'朽木', Dusk:'暮色', Ebony:'乌木', Eclipse:'日蚀', Eelskin:'鳗皮', Elder:'长老', Elegant:'优雅',
  Embroidered:'刺绣', Enameled:'珐琅', Engraved:'铭刻', Estoc:'破甲刺剑', Etched:'蚀刻', Eternal:'永恒', Exquisite:'精致',
  Ezomyte:'艾兹麦', Faithful:'忠信', Fancy:'华美', Fencer:'剑士', Festival:'庆典', Field:'野战', Fiend:'邪魔',
  Fire:'火焰', Flanged:'凸缘', Fleshripper:'裂肉巨斧', Fluted:'沟槽', Foil:'花剑', Footman:'步卒', Fossilised:'化石',
  Foul:'污秽', Fright:'惊惧', Frontier:'边境', Full:'全身', Garb:'之装', Gauntlets:'护手', Gavel:'法槌', Gemini:'双子',
  Gemstone:'宝石', "General's":'将军', Giantslayer:'屠巨者', Gilded:'镀金', Girded:'镶边', Gladiator:'角斗士',
  Gladius:'罗马短剑', Glorious:'辉煌', Gloves:'手套', Goathide:'羊皮', Golden:'黄金', Goliath:'巨人', Gouger:'凿击爪',
  Graceful:'轻灵', Grand:'宏伟', Great:'巨型', Greatsword:'巨剑', Greaves:'胫甲', Grizzly:'灰熊', Grove:'林野',
  Gutting:'剖腹', Hammer:'锤', Hammered:'锻打', Harbinger:'先驱', Harlequin:'丑角', Harmonic:'谐鸣', Harpy:'鹰身女妖',
  Harpyskin:'鹰身女妖皮', Hatchet:'手斧', Hauberk:'长锁甲', Haunted:'幽魂', "Headman's":'刽子手', Headsman:'刽子手',
  Heathen:'异端', Heavy:'重型', Helm:'战盔', Helmet:'头盔', Highborn:'贵胄', Highland:'高地', Holy:'圣光', Hood:'兜帽',
  Hubris:'傲慢', Hunter:'猎人', Hussar:'轻骑兵', Hydrascale:'九头蛇鳞', Imbued:'灌魔', Imp:'小恶魔', Imperial:'帝国',
  Infantry:'步兵', Infernal:'炼狱', Infiltrator:'潜入者', Iron:'铁制', Ironscale:'铁鳞', Ironwood:'铁木', Ivory:'象牙',
  Jacket:'短褂', Jade:'翠玉', Jagged:'锯齿', Jasper:'碧玉', Jester:'弄臣', Jewelled:'镶宝', Jingling:'叮当',
  Judgement:'审判', Karui:'卡鲁', Kite:'鸢形', Knife:'刀', Knight:'骑士', Kris:'波刃匕首', Labrys:'双头战斧',
  Lacewood:'蕾丝木', Lacquered:'漆饰', Lamellar:'札甲', Laminated:'复层', Lathi:'硬木长杖', Latticed:'格纹', Lead:'铅制',
  Leather:'皮甲', Leatherscale:'皮鳞', Legion:'军团', Leviathan:'海兽', "Lich's":'巫妖', Linden:'椴木', Lion:'雄狮',
  Lithe:'灵巧', Longsword:'长剑', Lordly:'领主', Loricated:'覆甲', Lunaris:'月影', Mace:'钉锤', Maelstrom:'漩涡',
  "Mage's":'法师', Magistrate:'裁判官', Mahogany:'桃花心木', Majestic:'威严', Mallet:'木槌', Maraketh:'马拉克斯',
  "Marshall's":'元帅', Martyr:'殉道者', Mask:'面具', Maul:'巨锤', Mesh:'网眼', Midnight:'午夜', Military:'军用',
  Mind:'心灵', Mirrored:'镜面', Mitts:'护腕', Moon:'月轮', Moonlit:'月光', Mosaic:'镶嵌', Murder:'谋杀',
  Necromancer:'死灵师', Necrotic:'腐朽', Nightmare:'梦魇', Nightweave:'夜织', Noble:'贵族', Nubuck:'磨砂皮', Oak:'橡木',
  "Occultist's":'秘术家', Ochre:'赭石', Oiled:'浸油', Omen:'预兆', Opal:'蛋白石', Ornate:'华丽', Padded:'软垫',
  Pagan:'异教', Painted:'彩绘', Paladin:'圣骑士', "Paladin's":'圣骑士', Paua:'海灵', Pecoraro:'佩科拉罗刺剑',
  Pelt:'皮盔', Pernach:'翼锤', Petrified:'石化', Phantom:'幻影', 'Pig-Faced':'猪面', Piledriver:'破城巨锤', Pine:'松木',
  Pinnacle:'巅峰', Plague:'瘟疫', Plank:'木板', Plate:'板甲', Plated:'覆甲', Platinum:'白金', Poignard:'破甲匕首',
  Poleaxe:'长柄斧', Polished:'抛光', Praetor:'裁决官', Precursor:'先祖', Primal:'原始', Primeval:'太古', Primordial:'元始',
  Prismatic:'三相', Profane:'亵渎', Prong:'叉刃', Prophecy:'预言', Prophet:'先知', Quarterstaff:'格斗长杖', Quartz:'石英',
  Quilted:'绗缝', Quiver:'袋', Raiment:'法衣', Ranger:'游侠', Rapier:'刺剑', Raven:'渡鸦', Rawhide:'生皮', Reaver:'掠夺者',
  Recurve:'反曲', Redwood:'红杉', Reflex:'反射', Regalia:'法袍', Regicide:'弑君', Reinforced:'强化', Ring:'戒指',
  Ringmail:'环甲', Ritual:'祭祀', Riveted:'铆钉', Robe:'长袍', Round:'圆', Royal:'皇家', Ruby:'红玉', Runic:'符文',
  Rusted:'锈蚀', Sabre:'军刀', Sacred:'神圣', Sadist:'施虐者', Sage:'贤者', "Sage's":'贤者', Sai:'十手匕首',
  "Saint's":'圣者', Saintly:'圣徒', Sallet:'轻盔', Samite:'锦缎', Samnite:'萨莫奈', Sanguine:'血染', Sapphire:'蓝玉',
  Satin:'绸缎', "Savant's":'博学者', Scarlet:'猩红', Sceptre:'权杖', Scholar:'学者', "Scholar's":'学者', Secutor:'追击者',
  Sekhem:'圣杖', Sentinel:'哨卫', Serpentine:'蛇形', Serpentscale:'蛇鳞', Serrated:'锯刃', Shackled:'镣铐', Shadow:'暗影',
  Shagreen:'鲛皮', Sharkskin:'鲨皮', Sharktooth:'鲨牙', Shield:'盾', Siege:'攻城', Silk:'丝绸', Silken:'丝质', Sinner:'罪人',
  Skean:'短匕', Slaughter:'屠戮', Sledgehammer:'长柄大锤', Sleek:'光滑', Slink:'迷踪', Slippers:'软鞋', Sniper:'狙击',
  Solaris:'日耀', Soldier:'士兵', "Soldier's":'士兵', Sorcerer:'术士', Sovereign:'君主', Sparkling:'闪耀', Spectral:'幽灵',
  Spidersilk:'蛛丝', Spiked:'尖刺', Spine:'脊骨', Spiny:'棘刺', Spiraled:'螺纹', Spirit:'法', Staff:'长杖', Stealth:'潜行',
  Steel:'钢制', Steelhead:'钢头巨锤', Steelscale:'钢鳞', Steelwood:'钢木', Stiletto:'细刃匕首', Stone:'石制', Strapped:'束带',
  Sun:'烈日', Sunfire:'日焰', Supreme:'至尊', Sword:'剑', "Syndicate's":'密教', Talon:'利爪', Tarnished:'黯淡',
  Tempered:'淬火', Tenderizer:'碎骨锤', Thicket:'丛林', "Thief's":'盗贼', Thorium:'钍制', Thorn:'荆棘', Thresher:'鞭击',
  Tiger:'猛虎', Timber:'伐木', Timeworn:'古旧', Titan:'泰坦', Titanium:'钛金', Tomahawk:'投掷战斧', Topaz:'黄玉', Tornado:'龙卷',
  Torture:'折磨', Torturer:'行刑者', "Torturer's":'行刑者', Totemic:'图腾', Tower:'塔', Trapper:'猎捕者', Tribal:'部族',
  Tricorne:'三角帽', Trisula:'三叉匕首', Triumphant:'凯旋', Tunic:'外衣', Turquoise:'绿松石', Twilight:'暮光', Twin:'双生',
  'Two-Handed':'双手', 'Two-Point':'双尖', Ursine:'巨熊', Vaal:'瓦尔', Variscite:'磷铝石', Varnished:'亮漆', Velour:'丝绒',
  Velvet:'天鹅绒', Vest:'背心', Vestment:'祭服', Vile:'邪秽', Visored:'覆面', Void:'虚空', Walnut:'胡桃木', Wand:'法杖',
  War:'战', Warlock:'咒法师', Waxed:'蜡封', Whalebone:'鲸骨', Widowsilk:'寡妇丝', Wild:'野性', Wolf:'狼', Woodful:'坚木',
  Woodsplitter:'劈木巨斧', Wraith:'怨灵', Wrapped:'缠绕', Wyrm:'蛟龙', Wyrmbone:'蛟骨', Wyrmscale:'蛟鳞', Wyvernscale:'飞龙鳞',
  Yew:'紫杉', Zealot:'狂热者', Zodiac:'星辰', Layered:'叠层',
};

// One expression corresponds to one PoB implicit. One range supplying two stats is rolled once.
const effects = {
  '#% reduced Enemy Stun Threshold': 'stunThresholdReduction',
  '#% increased Global Accuracy Rating': 'accuracyPct',
  '#% reduced Stun Threshold': 'stunThresholdPct',
  '#% reduced maximum Mana': 'manaPct',
  "#% chance when you pay a Skill's Cost to gain that much Mana": 'manaCostRefundChance',
  '#% reduced Movement Speed': 'movementSpeed',
  '#% reduced Cooldown Recovery Rate for throwing Traps': 'trapCooldownRecovery',
  'You are Crushed': 'physicalReduction',
  'You take #% of Damage from Blocked Hits': 'blockEffect',
  '# to (#-#) Added Attack Lightning Damage per 200 Accuracy Rating': 'attackLightningPer200AccuracyMin attackLightningPer200AccuracyMax',
  '#% less Accuracy Rating': 'accuracyLessPct',
  '+#% to Global Critical Strike Multiplier': 'critMulti',
  '+# to Accuracy Rating': 'accuracy',
  '#% increased Spell Damage': 'spellDamagePct',
  '+#% Chance to Block Attack Damage': 'block',
  '#% Chance to Block Attack Damage': 'block',
  '#% increased Elemental Damage': 'elementalDamagePct',
  '#% increased Elemental Damage with Attack Skills': 'elementalAttackPct',
  '#% increased Area Damage': 'areaPct',
  '#% increased Area of Effect': 'areaOfEffectPct',
  'Damage Penetrates #% Elemental Resistances': 'elementalPenetration',
  '#% increased Global Physical Damage': 'physicalPct',
  '#% increased Global Critical Strike Chance': 'critChancePct',
  '#% increased Critical Strike Chance': 'localCritChancePct',
  '#% increased Attack Speed': 'attackSpeed',
  'Grants # Life per Enemy Hit': 'lifeOnHit',
  'Gain # Life per Enemy Hit with Attacks': 'lifeOnHit',
  'Grants # Mana per Enemy Hit': 'bonusManaHit',
  '#% chance to cause Bleeding on Hit': 'bleedChance',
  '#% of Physical Attack Damage Leeched as Life': 'physicalLifeLeech',
  '#.#% of Physical Attack Damage Leeched as Life': 'physicalLifeLeech',
  '+# to maximum Life': 'maxHp',
  '+# to maximum Mana': 'bonusMana',
  'Regenerate # Life per second': 'regen',
  '#% increased Mana Regeneration Rate': 'manaRegenPct',
  '+# to Strength': 'strength',
  '+# to Dexterity': 'dexterity',
  '+# to Intelligence': 'intelligence',
  '+# to all Attributes': 'allAttributes',
  '+# to Strength and Dexterity': 'strength dexterity',
  '+# to Strength and Intelligence': 'strength intelligence',
  '+# to Dexterity and Intelligence': 'dexterity intelligence',
  '#% increased Stun and Block Recovery': 'stunRecovery',
  '#% increased Stun Duration on Enemies': 'stunDuration',
  'Adds # to # Physical Damage to Attacks': 'attackMin attackMax',
  'Adds # to # Fire Damage to Attacks': 'attackFireMin attackFireMax',
  'Adds # to # Fire Damage to Spells and Attacks': 'fireMin fireMax',
  'Adds # to # Cold Damage to Spells and Attacks': 'coldMin coldMax',
  'Adds # to # Cold Damage': 'coldMin coldMax',
  'Your Hits treat Cold Resistance as #% higher than actual value': 'coldPenetration',
  'Adds # to # Lightning Damage to Spells and Attacks': 'lightningMin lightningMax',
  '+# to maximum Energy Shield': 'energyShield',
  '+#% to Fire and Lightning Resistances': 'fireLightningRes',
  '+#% to Cold and Lightning Resistances': 'coldResistance lightningResistance',
  '+#% to Fire and Cold Resistances': 'fireResistance coldResistance',
  '+#% to Fire Resistance': 'fireResistance',
  '+#% to Cold Resistance': 'coldResistance',
  '+#% to Lightning Resistance': 'lightningResistance',
  '+#% to Chaos Resistance': 'chaosResistance',
  '+#% to all Elemental Resistances': 'resistance',
  '+#% to maximum Chaos Resistance': 'maxChaosResistance',
  '#% increased Cast Speed': 'castSpeed',
  '+#% Chance to Block Spell Damage': 'spellBlock',
  '+#% chance to Suppress Spell Damage': 'suppression',
  '+#% to Damage over Time Multiplier for Bleeding': 'bleedDotMultiplier',
  'Minions deal #% increased Damage': 'minionPct',
  'Minions have +#% to all Elemental Resistances': 'minionResistance',
  '+# to Level of Socketed Skill Gems': 'socketedSkillGemLevel',
  '+# to Level of Socketed Support Gems': 'socketedSupportGemLevel',
  '-# to Level of Socketed Skill Gems': 'socketedSkillGemLevel',
  '-# to Level of Socketed Support Gems': 'socketedSupportGemLevel',
  '#% increased Movement Speed': 'movementSpeed',
};

const effectNames = {
  stunThresholdReduction: '敌人晕眩门槛降低', accuracyPct: '命中值提高', critMulti: '全域暴击倍率', accuracy: '命中值',
  spellDamagePct: '法术伤害提高', block: '攻击格挡几率', blockEffect: '格挡命中承伤比例', accuracyLessPct: '命中值更少', elementalDamagePct: '元素伤害提高', elementalAttackPct: '攻击技能元素伤害提高',
  physicalPct: '全域物理伤害提高', critChancePct: '全域暴击几率提高', localCritChancePct: '武器暴击几率提高',
  areaPct: '范围伤害提高', areaOfEffectPct: '作用范围提高', elementalPenetration: '元素抗性穿透',
  coldPenetration: '命中冰霜抗性穿透',
  bleedChance: '攻击造成流血几率', physicalLifeLeech: '物理攻击伤害偷取生命',
  localAttackSpeed: '武器攻击速度提高', attackSpeed: '攻击速度提高', lifeOnHit: '攻击命中回复生命', bonusManaHit: '命中回复魔力',
  maxHp: '最大生命', bonusMana: '最大魔力', regen: '每秒回复生命', manaRegenPct: '魔力回复速度提高',
  strength: '力量', dexterity: '敏捷', intelligence: '智慧', allAttributes: '所有属性', stunRecovery: '晕眩回复提高',
  stunDuration: '敌人晕眩时间延长', energyShield: '能量护盾', fireLightningRes: '火焰与闪电抗性', coldResistance: '冰霜抗性',
  fireResistance: '火焰抗性', lightningResistance: '闪电抗性', chaosResistance: '混沌抗性', resistance: '元素抗性',
  castSpeed: '施法速度提高', spellBlock: '法术伤害格挡几率', suppression: '法术伤害压制几率', minionPct: '召唤伤害提高', movementSpeed: '移动速度',
  maxChaosResistance: '混沌抗性上限', bleedDotMultiplier: '流血持续伤害加成', minionResistance: '召唤生物元素抗性',
  stunThresholdPct: '晕眩门槛提高', manaPct: '最大魔力提高', trapCooldownRecovery: '陷阱投掷冷却恢复速度提高',
  physicalReduction: '额外物理伤害减免',
  manaCostRefundChance: '支付技能魔力费用时返还等量魔力的几率',
  socketedSkillGemLevel: '插槽内主动技能宝石等级', socketedSupportGemLevel: '插槽内辅助宝石等级',
};
for (const [key, label] of Object.entries({attack: '攻击附加物理', attackFire: '攻击附加火焰', fire: '攻击与法术附加火焰', cold: '攻击与法术附加冰霜', lightning: '攻击与法术附加闪电'})) {
  effectNames[`${key}Min`] = `${label}伤害下限`;
  effectNames[`${key}Max`] = `${label}伤害上限`;
}
effectNames.attackLightningPer200AccuracyMin = '每 200 命中值攻击附加闪电伤害下限';
effectNames.attackLightningPer200AccuracyMax = '每 200 命中值攻击附加闪电伤害上限';

const excludedEffectReasons = {
  '#% increased Block Recovery': '尚未实现独立的格挡后恢复时间结算，不能等同于晕眩恢复。',
  'Trap Skills have #% increased Skill Effect Duration': '尚未提供陷阱技能的独立效果持续时间结算。',
  '#% increased Cooldown Recovery Rate of Movement Skills': '尚未提供位移技能的独立冷却恢复结算。',
  '#% chance to Maim on Hit': '当前放置战斗没有敌人移动速度结算，也没有瘫痪状态结算。',
};

function parseImplicits(raw) {
  if (!raw.implicit) return {implicits: [], unsupported: []};
  const lines = JSON.parse(raw.implicit).split('\n');
  const ids = [...raw.implicitIds.matchAll(/"([^"]+)"/g)].map(match => match[1]);
  assert.equal(ids.length, 1, raw.english);
  const mods = [], unsupported = [];
  for (const line of lines) {
    const accuracyBasedLightning = line.match(/^(\d+) to \((\d+)-(\d+)\) Added Attack Lightning Damage per 200 Accuracy Rating$/);
    const ranges = accuracyBasedLightning
      ? [
        {min:Number(accuracyBasedLightning[1]),max:Number(accuracyBasedLightning[1])},
        {min:Number(accuracyBasedLightning[2]),max:Number(accuracyBasedLightning[3])},
      ]
      : [];
    const pattern = accuracyBasedLightning
      ? '# to (#-#) Added Attack Lightning Damage per 200 Accuracy Rating'
      : line.replace(/\((\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)\)|(\d+(?:\.\d+)?)/g, (_, min, max, fixed) => {
        ranges.push({min: Number(min ?? fixed), max: Number(max ?? fixed)});
        return '#';
      });
    // ModParser.lua maps this penalty to negative hit-only ColdPenetration.
    if (pattern.startsWith('-#') || pattern === '#% reduced Stun Threshold' || pattern === '#% reduced maximum Mana' ||
      pattern === '#% reduced Movement Speed' || pattern === '#% reduced Cooldown Recovery Rate for throwing Traps' ||
      pattern === 'Your Hits treat Cold Resistance as #% higher than actual value') {
      for (const range of ranges) {
        const min = -range.max;
        range.max = -range.min;
        range.min = min;
      }
    }
    const keys = effects[pattern]?.split(' ');
    if (pattern === 'You are Crushed') ranges.push({min: -15, max: -15});
    if (!keys) {
      assert.ok(excludedEffectReasons[pattern], `Missing unsupported implicit reason: ${raw.english}: ${line}`);
      unsupported.push({id:ids[0], line, reason: excludedEffectReasons[pattern]});
      continue;
    }
    if (keys[0] === 'attackSpeed' && raw.weapon) keys[0] = 'localAttackSpeed';
    const shared = ranges.length === 1 && keys.length > 1;
    assert.ok(shared || ranges.length === keys.length, raw.english);
    const decimalPercent = pattern.includes('%') && ranges.some(({min,max}) => !Number.isInteger(min) || !Number.isInteger(max));
    const scale = pattern === 'You are Crushed' ? .01 : decimalPercent ? .001 : pattern.includes('%') ? .01 : 1;
    if (decimalPercent) for (const range of ranges) {range.min *= 10; range.max *= 10;}
    const stats = keys.map((id, index) => {
      assert.ok(effectNames[id], 'Missing implicit stat name for ' + id);
      return {id, name:effectNames[id], scale, ...ranges[shared ? 0 : index]};
    });
    mods.push({id:ids[0], stats, ...(shared ? {shared:true} : {})});
  }
  return {implicits: mods, unsupported};
}

// Only literal numeric Lua table fields are read. Never evaluate upstream scripts.
function numbers(table) {
  return Object.fromEntries([...table.matchAll(/(\w+) = (-?[\d.]+)/g)].map(([, key, value]) => [key, Number(value)]));
}

function properties(raw) {
  if (raw.weapon) {
    const weapon = numbers(raw.weapon);
    return {
      attack_time: Math.round(1000 / weapon.AttackRateBase), attack_rate: weapon.AttackRateBase,
      critical_strike_chance: Math.round(weapon.CritChanceBase * 100),
      physical_damage_min: weapon.PhysicalMin, physical_damage_max: weapon.PhysicalMax, range: weapon.Range,
    };
  }
  if (!raw.armour) return {};
  const armour = numbers(raw.armour), out = {};
  for (const [sourceKey, key] of Object.entries({Armour: 'armour', Evasion: 'evasion', EnergyShield: 'energy_shield', Ward:'ward'})) {
    const min = armour[`${sourceKey}BaseMin`], max = armour[`${sourceKey}BaseMax`];
    if (min != null) out[key] = {min, max};
  }
  if (armour.BlockChance) out.block = armour.BlockChance;
  if (armour.MovementPenalty) out.movement_speed = -armour.MovementPenalty;
  return out;
}

const restricted = /\b(experimental_base|atlas_base_type|demigods|ward_armour|trade_market_legacy_item|talisman)\b/;
const exclusive = new Set(['Ghostflame Blade', "Charan's Sword", 'Keyblade', 'Ethereal Blade', 'Ethereal Bow', 'Sacrificial Garb', 'Grasping Mail', 'Greatwolf Talisman']);
const rows = [], excluded = [], unsupportedImplicits = [], uniqueBases = new Map();
// Affix tag rows use the ordinary catalogue's numeric index. Append newly
// supported bases so every existing base keeps its matching tag row.
const appendedImplicitBases = new Set([
  'Horned Sceptre', 'Stag Sceptre', 'Sambar Sceptre', 'Morning Star', 'Solar Maul',
  'Gale Crown', 'Winter Crown', 'Blizzard Crown',
]);
for (const [index, result] of sources.entries()) {
  if (result.status === 'rejected') throw result.reason;
  const file = files[index], text = result.value.replaceAll('\r\n', '\n');
  digest.update(text);
  const bases = [...text.matchAll(/^itemBases\["([^"]+)"\] = \{\n([\s\S]*?)^\}/gm)];
  assert.equal(bases.length, text.match(/^itemBases\[/gm).length, file);
  for (const [, english, body] of bases) {
    const raw = Object.fromEntries([...body.matchAll(/^\s*(\w+) = (.+),/gm)].map(([, key, value]) => [key, value]));
    raw.english = english;
    const uniqueOnly = Object.hasOwn(uniqueBaseNames, english);
    if (!uniqueOnly && (raw.hidden || raw.enchant || restricted.test(raw.tags) || exclusive.has(english) || english.startsWith('Random '))) continue;
    if (!uniqueOnly && ['amulet','ring','belt'].includes(file) && raw.tags.includes('not_for_sale')) continue;
    if (english.startsWith('Two-Stone Ring (')) continue;
    const {implicits, unsupported} = uniqueOnly ? {implicits: [], unsupported: []} : parseImplicits(raw);
    if (unsupported.length) {
      unsupportedImplicits.push({english, source: source + '/' + file + '.lua', implicit: JSON.parse(raw.implicit), unsupported});
    }
    const name = english === 'Two-Stone Ring' ? ringLabel(implicits[0].id) : english;
    const known = byEnglish.get(name);
    const type = JSON.parse(raw.type);
    const requirements = {level: 1, str: 0, dex: 0, int: 0, ...numbers(raw.req)};
    const slot = raw.weapon ? 'weapon' : ['quiver', 'shield'].includes(file) ? 'offhand' : file;
    const base = {
      id: known?.id ?? `pob/${file}/${name}`, slot,
      ...(raw.weapon ? {weaponType: type === 'Sceptre' ? 'sceptre' : file} : {}),
      name: uniqueBaseNames[name] ?? known?.name ?? translate(name), english: name,
      type, twoHanded: raw.tags.includes('two_hand_weapon'), socketLimit: Number(raw.socketLimit ?? 0),
      requirements, dropLevel: Math.max(requirements.level, known?.dropLevel ?? 1),
      properties: properties(raw), implicits,
    };
    // Repeated Lua keys use the last definition, e.g. Greatwolf Talisman.
    if (uniqueOnly) uniqueBases.set(name, {...base, uniqueOnly:true});
    else rows.push(base);
  }
}
const previousOrder = new Map(previousBases.map((base, index) => [base.english, index]));
rows.sort((a, b) => {
  const aIndex = previousOrder.get(a.english) ?? previousBases.length;
  const bIndex = previousOrder.get(b.english) ?? previousBases.length;
  return aIndex - bIndex || Number(appendedImplicitBases.has(a.english)) - Number(appendedImplicitBases.has(b.english));
});

function ringLabel(id) {
  return {FireAndLightningResistImplicitRing1: 'Two-Stone Ring', ColdAndLightningResistImplicitRing1: 'Two-Stone Ring (Cold/Lightning)', FireAndColdResistImplicitRing1: 'Two-Stone Ring (Fire/Cold)'}[id];
}

function translate(english) {
  if (names[english]) return names[english];
  return english.split(' ').map(word => {
    assert.ok(words[word], `Missing translation for ${word} in ${english}`);
    return words[word];
  }).join('');
}

for (const label of labels) assert.ok(rows.some(row => row.id === label.id), label.english);
assert.equal(uniqueBases.size, Object.keys(uniqueBaseNames).length, 'Missing unique-only base');
for (const key of ['id','english','name']) {
  const seen = new Set();
  for (const row of [...rows, ...uniqueBases.values()]) {
    assert.ok(!seen.has(row[key]), `Duplicate ${key}: ${row[key]}`);
    seen.add(row[key]);
  }
}
const meta = {source, sha256: digest.digest('hex'), baseCount: rows.length, uniqueBaseCount:uniqueBases.size, excludedBaseCount: excluded.length, unsupportedImplicitBaseCount: unsupportedImplicits.length, unsupportedImplicitCount: unsupportedImplicits.reduce((count, row) => count + row.unsupported.length, 0), files, copyright: 'Item data (c) Grinding Gear Games'};
const asArray = entries => `[\n${entries.map(row => JSON.stringify(row)).join(',\n')}\n]`;
const generated = `// Generated by tools/import-pob-bases.mjs from PoB. Item data (c) Grinding Gear Games.\nexport const ITEM_BASE_SOURCE=${JSON.stringify(meta)};\nexport const ITEM_BASES=${asArray(rows)};\nexport const UNIQUE_BASES=${asArray([...uniqueBases.values()])};\nexport const ITEM_BASE_EXCLUSIONS=${asArray(excluded)};\nexport const ITEM_BASE_UNSUPPORTED_IMPLICITS=${asArray(unsupportedImplicits)};\n`;
if (process.argv.includes('--preview')) {
  for (const file of files) console.log(file, rows.filter(row => row.id.startsWith(`pob/${file}/`)).map(row => row.english).join(' / '));
  console.log('Excluded unsupported implicit effects', excluded.map(row => row.english).join(' / '));
} else if (process.argv.includes('--check')) {
  assert.ok((await readFile(output, 'utf8')).replaceAll('\r\n', '\n') === generated, 'Run node tools/import-pob-bases.mjs to refresh the PoB base catalogue.');
} else {
  await writeFile(output, generated);
}
console.log(`${rows.length} ordinary and ${uniqueBases.size} unique-only bases across ${files.length} PoB tables, ${unsupportedImplicits.length} bases with ${meta.unsupportedImplicitCount} unsupported implicit effects recorded.`);

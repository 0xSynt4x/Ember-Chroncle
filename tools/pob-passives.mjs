// Import-time translation only. Match entire lines so an unknown condition can
// never silently turn a local bonus into an unconditional one.
const keystones = {
  'Iron Will': ['钢铁意志', 'ironWill', '力量的近战伤害加成也作用于法术伤害。'],
  'Iron Grip': ['钢铁之握', 'ironGrip', '力量的近战伤害加成也作用于投射物攻击伤害。'],
  'Pain Attunement': ['苦痛灵曲', 'painAttunement', '生命不高于 50% 时，法术伤害总增 30%。'],
  'Precise Technique': ['精准技艺', 'preciseTechnique', '命中值高于最大生命时，攻击伤害总增 40%。无法暴击。'],
  'Unwavering Stance': ['坚毅姿态', 'unwaveringStance', '无法闪避敌人攻击，免疫晕眩。'],
  'Magebane': ['法师克星', 'magebane', '敏捷不再提供固有闪避值加成。每 15 点敏捷使法术压制几率提高 1%。'],
  'Mind Over Matter': ['心灵升华', 'mindOverMatter', '受到的伤害中有 40% 优先由魔力承担，剩余部分由生命承担。'],
  'Hex Master': ['咒术大师', 'hexMaster', '你的咒术持续时间无限。你施加的诅咒效果总降 20%。'],
  'Wicked Ward': ['恶毒结界', 'wickedWard', '能量护盾开始充能后的 4 秒内，受到伤害不会打断充能。能量护盾充能速度总降 40%。'],
  'Elemental Equilibrium': ['元素之相', 'elementalEquilibrium', '元素伤害命中时，移除敌人对该次命中所含元素的曝露，并对其他元素施加曝露，使对应抗性降低 25%。'],
  'Chaos Inoculation': ['异灵之体', 'chaosInoculation', '最大生命变为 1，免疫混沌伤害。'],
  'Supreme Ego': ['至高自我', 'supremeEgo', '自身技能的光环仅影响自己。光环每保留 2% 最大魔力，其效果总增 1%。光环的魔力保留总增 40%。'],
  'Call to Arms': ['战争召唤', 'callToArms', '战吼无法为你提供增益或能量球，战吼持续时间总增 100%。'],
  'Ancestral Bond': ['先祖魂约', 'ancestralBond', '你无法亲自用技能造成伤害。可召唤的图腾数量上限 +1。'],
  'Necromantic Aegis': ['灵能神盾', 'necromanticAegis', '已装备盾牌的所有加成转移给召唤物，你失去这些加成。'],
  'The Impaler': ['穿刺者', 'theImpaler', '穿刺敌人时同时穿刺附近敌人，额外施加 5 次穿刺。被你穿刺的敌人在 5 秒内无法再次被穿刺，也无法被召回穿刺。'],
  'Roiling Tempest': ['翻涌风暴', 'roilingTempest', '闪电伤害上限总增 25%，下限总降 50%。只能造成闪电伤害。'],
  'Voracious Flame': ['贪婪烈焰', 'voraciousFlame', '每个敌人可额外受到 1 层点燃。点燃基础持续时间为 1 秒，点燃伤害总降 25%。只能造成火焰伤害。'],
  'Arsenal of Vengeance': ['复仇武库', 'arsenalOfVengeance', '造成伤害的反击技能改为每被敌人命中 6 次后可用。'],
  'Bloodsoaked Blade': ['浴血之刃', 'bloodsoakedBlade', '酊剂改为施加流血创伤，所有与魔力灼烧相关的效果转而作用于流血创伤。'],
};

// The original English name remains available for search as pobName.
const localizedNames = {
  'Spell Suppression and Energy Shield Recharge Rate': '法术压制与能盾充能速度',
  'Maximum Rage and Armour': '怒火上限与护甲', 'Slower Rage Decay and Armour': '减缓怒火衰减与护甲',
  'Life on Kill and Recoup': '击杀回复与生命补偿',
  'Wand Physical Damage': '魔杖物理伤害', 'Mana and Life Regeneration': '魔力与生命回复',
  'Claw Ailment Damage and Poison Chance': '爪异常伤害与中毒几率',
  'Impale Chance and Physical Attack Damage': '穿刺几率与攻击物理伤害',
  'Life Leech and Attack Speed': '生命偷取与攻速', 'Life Leech Speed and Attack Speed': '生命偷取速度与攻速',
  'Damage Over Time Multiplier and Life Regeneration': '持续伤害加成与生命回复',
  'Energy Shield and Energy Shield Recharge Rate': '能量护盾与充能速度',
  'Energy Shield and Recovery': '能量护盾与回复',
  'Minion Attack and Cast Speed': '召唤物攻击与施法速度',
  'Minion Damage and Attack and Cast Speed': '召唤物伤害与攻击施法速度',
  'Dagger Damage and Movement Speed': '匕首伤害与移动速度',
  'Shield Block and Elemental Resistances with a Shield': '持盾格挡与元素抗性',
  'Shield Block and Elemental Resistances': '持盾格挡与元素抗性',
  'Shield Spell Block and Elemental Resistances with a Shield': '持盾法术格挡与元素抗性',
  'Retaliation Skill Damage and Shield Block': '反击伤害与持盾格挡',
  'Retaliation Skill Speed and Shield Spell Block': '反击速度与持盾法术格挡',
  'Melee Critical Strike Chance': '近战暴击率', 'Axe Damage and Impale Chance': '斧伤害与穿刺几率',
  'Axe Damage and Accuracy': '斧伤害与命中', 'Claw Damage and Attack Speed': '爪伤害与攻速',
  'Mace Elemental Damage and Accuracy': '锤元素伤害与命中',
  'Block Chance and Attack Damage with Shield': '持盾格挡与攻击伤害',
  'Shield Spell Damage and Spell Block': '持盾法术伤害与法术格挡',
  'Attack Damage and Attack Speed with Shield': '持盾攻击伤害与攻速',
  'Attack Damage and Leech': '攻击伤害与偷取',
  'Dagger Critical Strike Chance and Leech': '匕首暴击率与偷取',
  'Staff Elemental Damage and Penetration': '长杖元素伤害与穿透',
  'Weapon Elemental Damage, Status Ailment Chance': '武器元素伤害与异常几率',
  'Wand Elemental Damage and Penetration': '魔杖元素伤害与穿透',
  'Attack Damage and Speed': '攻击伤害与速度',
  'Axe Damage and Attack Speed': '斧伤害与攻速', 'Axe Damage and Critical Strike Chance': '斧伤害与暴击率',
  'Bow Critical Strike Chance and Multiplier': '弓暴击率与暴击伤害倍率',
  'Bow Damage and Accuracy': '弓伤害与命中', 'Bow Damage and Attack Speed': '弓伤害与攻速',
  'Bow Damage and Critical Strike Chance': '弓伤害与暴击率', 'Bow Damage and Evasion': '弓伤害与闪避',
  'Claw Critical Strike Chance and Multiplier': '爪暴击率与暴击伤害倍率',
  'Dagger Ailment Damage and Poison Chance': '匕首异常伤害与中毒几率',
  'Dagger Critical Strike Chance and Multiplier': '匕首暴击率与暴击伤害倍率',
  'Dagger Critical Strike Multiplier and Poison Duration': '匕首暴击伤害倍率与中毒时间',
  'Dagger Damage and Attack Speed': '匕首伤害与攻速', 'Life and Mana on Hit': '命中回复生命与魔力',
  'Mace Critical Strike Chance and Multiplier': '锤暴击率与暴击伤害倍率', 'Mace Damage': '锤伤害',
  'Mace Damage and Area of Effect': '锤伤害与范围', 'Mace Damage and Attack Speed': '锤伤害与攻速',
  'Mace Damage and Critical Strike Chance': '锤伤害与暴击率',
  'Mace Damage and Reduced Enemy Stun Threshold': '锤伤害与降低晕眩门槛',
  'Mace Damage and Stun Duration': '锤伤害与晕眩时间', 'Melee Damage': '近战伤害',
  'One Handed Damage': '单手武器伤害', 'One Handed Melee Damage': '单手近战武器伤害',
  'Physical Bow Damage and Stun Threshold': '弓物理伤害与晕眩门槛',
  'Poison Chance and Damage': '中毒几率与伤害', 'Poison Damage and Chance': '中毒伤害与几率',
  'Projectile Attack Critical Strike Chance and Multiplier': '投射物攻击暴击率与暴击伤害倍率',
  'Shield Damage': '持盾伤害', 'Shield Damage and Block': '持盾伤害与格挡',
  'Shield Damage and Defences': '持盾伤害与防御',
  'Spell Block and Elemental Resistances': '法术格挡与元素抗性',
  'Spell Damage Over Time Multiplier and Duration': '法术持续伤害加成与持续时间',
  'Staff Block': '长杖格挡', 'Staff Critical Strike Chance and Multiplier': '长杖暴击率与暴击伤害倍率',
  'Staff Damage and Block': '长杖伤害与格挡', 'Staff Damage and Stun Duration': '长杖伤害与晕眩时间',
  'Staff Spell Damage and Block': '长杖法术伤害与格挡',
  'Staff Spell Damage and Spell Block': '长杖法术伤害与法术格挡',
  'Sword Critical Strike Chance and Multiplier': '剑暴击率与暴击伤害倍率',
  'Sword Damage and Attack Speed': '剑伤害与攻速', 'Sword Damage and Block': '剑伤害与格挡',
  'Two Handed Melee Critical Strike Chance and Accuracy': '双手近战武器暴击率与命中',
  'Two Handed Melee Damage': '双手近战武器伤害',
  'Two Handed Melee Damage and Area of Effect': '双手近战武器伤害与范围',
  'Two Handed Melee Damage and Attack Speed': '双手近战武器伤害与攻速',
  'Two Handed Melee Damage and Ignore Physical Damage Reduction': '双手近战武器伤害与无视物理减免',
  'Two Handed Melee Damage and Leech': '双手近战武器伤害与偷取',
  'Two Handed Melee Damage and Life Leech Speed': '双手近战武器伤害与生命偷取速度',
  'Two Handed Melee Damage and Reduced Enemy Stun Threshold': '双手近战武器伤害与降低晕眩门槛',
  'Two Handed Melee Damage and Stun Duration': '双手近战武器伤害与晕眩时间',
  'Wand Critical Strike Chance and Multiplier': '魔杖暴击率与暴击伤害倍率',
  'Wand Physical Damage and Attack Speed': '魔杖物理伤害与攻速',
  "Acrobatics": '移形换影', "Arrow Dancing": '箭矢闪跃',
  "Avatar of Fire": '火之化身', "Bitter Frost": '刺骨严霜', "Blood Magic": '血魔法',
  "Conduit": '能量连接', "Crimson Dance": '绯红舞蹈', "Divine Shield": '神圣护盾',
  "Eldritch Battery": '异能魔力', "Elemental Overload": '元素超载',
  "Eternal Youth": '青春永驻', "Ghost Dance": '鬼魅舞步', "Ghost Reaver": '灵能护体', "Glancing Blows": '侧身之击',
  "Imbalanced Guard": '失衡卫士', "Iron Reflexes": '霸体', "Lethe Shade": '遗忘之影',
  "Minion Instability": '召唤生物不稳定',
  "Perfect Agony": '完美苦痛', "Point Blank": '零点射击',
  "Resolute Technique": '坚毅之心', "Runebinder": '符文绑定', "Solipsism": '唯我论',
  "The Agnostic": '惘信者', "Vaal Pact": '瓦尔冥约',
  "Versatile Combatant": '全能斗士', "Wind Dancer": '风舞者',
  "Zealot's Oath": '狂热誓言', "Acrimony": '怨毒', "Acuity": '敏锐', "Adamant": '坚如磐石', "Adder's Touch": '蝰蛇之触',
  "Adjacent Animosity": '咫尺之恨', "Admonisher": '告诫者', "Aggressive Bastion": '进击壁垒', "Agility": '敏捷身手',
  "Alacrity": '迅敏', "Ambidexterity": '左右开弓', "Amplify": '增幅', "Ancestral Knowledge": '先祖智慧',
  "Annihilation": '湮灭', "Anointed Flesh": '受膏之躯', "Arcane Capacitor": '秘能蓄积',
  "Arcane Chemistry": '秘法炼金', "Arcane Conservation": '秘能节约', "Arcane Expanse": '秘法扩张',
  "Arcane Focus": '秘能专注', "Arcane Guarding": '秘法防护', "Arcane Potency": '秘法威能',
  "Arcane Retaliation": '秘法反击', "Arcane Sanctuary": '秘法庇护', "Arcane Will": '秘法意志',
  "Arcanist's Dominion": '秘术师的统御', "Arcing Blows": '电弧打击', "Arsonist": '纵火者',
  "Art of the Gladiator": '角斗之艺', "As The Mountain": '稳如山岳', "As The Thunder": '动如雷霆',
  "Ash, Frost and Storm": '灰烬、冰霜与风暴', "Aspect of the Eagle": '鹰之势', "Aspect of the Lynx": '猞猁之势',
  "Assassination": '暗杀', "Assured Strike": '必中一击', "Asylum": '避难所', "Atrophy": '萎缩',
  "Avatar of the Hunt": '狩猎化身', "Awe and Terror": '威慑与恐惧', "Backstabbing": '背刺', "Ballistics": '弹道学',
  "Bannerman": '掌旗者', "Barbarism": '野蛮', "Bastion Breaker": '破垒者', "Battle Rouse": '战意激发',
  "Battle Trance": '战斗专注', "Beef": '壮硕', "Berserking": '狂战', "Blacksmith's Clout": '铁匠之威',
  "Blade Barrier": '刀锋屏障', "Blade Master": '剑术大师', "Blade of Cunning": '狡诈之刃', "Bladedancer": '舞刃者',
  "Blast Radius": '爆炸范围', "Blast Waves": '冲击波', "Blood Drinker": '饮血者', "Blood Siphon": '鲜血虹吸',
  "Bloodless": '无血之体', "Bloodletting": '放血', "Blunt Trauma": '钝器重创', "Bone Breaker": '碎骨者',
  "Born to Fight": '天生好战', "Brand Equity": '烙印权能', "Bravery": '勇武', "Breath of Flames": '烈焰之息',
  "Breath of Lightning": '闪电之息', "Breath of Rime": '霜冻之息', "Brink of Death": '死亡边缘',
  "Brinkmanship": '危境周旋', "Brutal Blade": '残暴之刃', "Brutal Skewering": '残暴穿刺',
  "Burning Brutality": '烈焰暴行', "Burst of Energy": '能量迸发', "Butchery": '屠戮',
  "Cannibalistic Rite": '食人仪式', "Careful Conservationist": '精打细算', "Careful Counterattack": '谨慎反击',
  "Cauterisation": '灼疗', "Champion of the Cause": '使命捍卫者', "Charisma": '魅力', "Circle of Life": '生命循环',
  "Claws of the Falcon": '隼之爪', "Claws of the Hawk": '鹰之爪', "Claws of the Magpie": '鹊之爪',
  "Cleaving": '劈砍', "Clever Construction": '巧妙构造', "Clever Thief": '机敏窃贼', "Cloth and Chain": '布甲与锁甲',
  "Coldhearted Calculation": '冷酷算计', "Colloidal Mixture": '胶质混合物', "Combat Stamina": '战斗耐力',
  "Command of Steel": '钢铁号令', "Concussive Force": '震荡之力', "Conjured Barrier": '召唤屏障',
  "Constitution": '体质', "Contemplative Meditation": '冥想', "Coordination": '协调', "Cornered Prey": '绝境猎物',
  "Corruption": '腐化', "Counterweight": '配重', "Courage": '勇气', "Crackling Speed": '电光疾速',
  "Cruel Preparation": '严酷准备', "Cruel Retort": '无情反击', "Crushing Reply": '粉碎回击', "Crystal Skin": '水晶肌肤',
  "Dance of Blades": '刀锋之舞', "Dark Arts": '黑暗技艺', "Dazzling Strikes": '炫目打击', "Deadly Draw": '致命拉弓',
  "Death Attunement": '死亡调和', "Decay Ward": '腐朽防护', "Deep Breaths": '深呼吸', "Deep Thoughts": '深思',
  "Deep Wisdom": '深邃智慧', "Defiance": '反抗', "Defiant Stand": '不屈抵抗', "Defiled Forces": '污秽之力',
  "Deflection": '偏斜', "Depth Perception": '深度感知', "Dervish": '狂舞者', "Destroyer": '毁灭者',
  "Destructive Apparatus": '破坏装置', "Devastating Devices": '毁灭机关', "Devotion": '奉献',
  "Diamond Skin": '钻石皮肤', "Dire Torment": '极度折磨', "Dirty Techniques": '卑劣技巧',
  "Disciple of the Forbidden": '禁忌门徒', "Disciple of the Slaughter": '屠戮门徒',
  "Disciple of the Unyielding": '不屈门徒', "Discipline and Training": '戒律与训练', "Discord Artisan": '纷争工匠',
  "Disemboweling": '开膛破肚', "Disintegration": '瓦解', "Dismembering": '肢解', "Divine Fervour": '神圣热忱',
  "Divine Fury": '神圣狂怒', "Divine Judgement": '神圣审判', "Divine Wrath": '神圣震怒', "Doom Cast": '末日施法',
  "Dreamer": '逐梦者', "Druidic Rite": '德鲁伊仪式', "Dynamo": '动力源泉', "Eagle Eye": '鹰眼',
  "Efficient Explosives": '高效爆破', "Elder Power": '古老力量', "Elemental Focus": '元素集中',
  "Empowered Bond": '强化羁绊', "Endurance": '耐力', "Enduring Bond": '持久羁绊', "Enigmatic Defence": '玄奥防御',
  "Enigmatic Reach": '玄奥延伸', "Entrench": '深沟固守', "Entropy": '熵变', "Escalation": '升级',
  "Essence Extraction": '精华提取', "Essence Infusion": '精华灌注', "Essence Sap": '精华汲取',
  "Essence Surge": '精华涌动', "Ethereal Feast": '灵体盛宴', "Exceptional Performance": '卓越表现',
  "Excess Sustenance": '过量补给', "Executioner": '处刑者', "Expeditious Munitions": '迅捷军火',
  "Expert Hunter": '狩猎专家', "Expertise": '专精', "Explosive Elements": '爆裂元素', "Explosive Impact": '爆炸冲击',
  "Explosive Runes": '爆裂符文', "Faith and Steel": '信仰与钢铁', "Fangs of Frost": '冰霜之牙',
  "Fangs of the Viper": '毒蛇之牙', "Farsight": '远见', "Fatal Blade": '致命之刃', "Fatal Toxins": '致命毒素',
  "Fearsome Force": '骇人之力', "Feline Swiftness": '猫之迅捷', "Feller of Foes": '斩敌者', "Fending": '击退',
  "Fervour": '热忱', "Field Medicine": '战地医术', "Finesse": '灵巧', "Fingers of Frost": '冰霜之指',
  "Fire Walker": '踏火者', "Flash Freeze": '瞬间冻结', "Flaying": '剥皮', "Fleetfoot": '健步如飞',
  "Flow of Battle": '战斗节奏', "Force Shaper": '力量塑形', "Forceful Skewering": '强力穿刺',
  "Forces of Nature": '自然之力', "Foresight": '先见之明', "Forethought": '深谋远虑', "Freedom of Movement": '行动自如',
  "Frenetic": '狂热', "From the Shadows": '暗影突袭', "Frost Walker": '踏霜者', "Fury Bolts": '怒矢',
  "Fusillade": '齐射', "Galvanic Hammer": '雷电之锤', "Glacial Cage": '冰川牢笼',
  "Gladiator's Perseverance": '角斗士的毅力', "Glory of Command": '指挥荣耀', "Golem Commander": '魔像统帅',
  "Golem's Blood": '魔像之血', "Goliath": '巨人', "Graceful Assault": '优雅突袭', "Grave Intentions": '墓地意图',
  "Gravepact": '墓地契约', "Growth and Decay": '生长与腐朽', "Hard Knocks": '艰辛磨砺', "Harpooner": '鱼叉手',
  "Harrier": '猎鹞', "Harsh Lessons": '严酷教训', "Harvester of Foes": '敌军收割者', "Hasty Demise": '迅速消亡',
  "Hatchet Master": '手斧大师', "Heart and Soul": '身心奉献', "Heart of Darkness": '黑暗之心',
  "Heart of Flame": '烈焰之心', "Heart of Ice": '寒冰之心', "Heart of Oak": '橡木之心', "Heart of Thunder": '雷霆之心',
  "Heart of the Warrior": '战士之心', "Heartseeker": '穿心者', "Hearty": '健壮', "Heavy Draw": '强弓',
  "Hematophagy": '噬血', "Herbalism": '草药学', "High Explosives": '烈性炸药', "High Voltage": '高压',
  "Hired Killer": '受雇杀手', "Holy Dominion": '神圣统御', "Holy Fire": '圣火', "Hunter's Gambit": '猎手的谋略',
  "Indiscriminate Revenge": '无差别复仇', "Indomitable Army": '不屈军团', "Inexorable": '势不可挡',
  "Influence": '影响力', "Infused": '能量灌注', "Infused Flesh": '灌注之躯', "Insightfulness": '洞察力',
  "Inspiring Bond": '鼓舞羁绊', "Instability": '不稳定', "Instinct": '本能', "Intuition": '直觉',
  "Inveterate": '根深蒂固', "Invigorating Blaze": '振奋烈焰', "Ironwood": '铁木', "Juggernaut": '勇士',
  "Kinetic Impacts": '动能冲击', "King of the Hill": '山丘之王', "Last Rites": '临终仪式', "Lava Lash": '熔岩鞭笞',
  "Leader of the Pack": '族群领袖', "Leadership": '领导力', "Lethality": '致命性', "Life Raker": '生命掠夺者',
  "Light Eater": '噬光者', "Light of Divinity": '神性之光', "Lightning Walker": '踏雷者', "Longshot": '远射',
  "Lord of the Dead": '亡者之主', "Lust for Carnage": '嗜杀', "Magmatic Strikes": '熔岩打击',
  "Malicious Intent": '恶意', "Mana Flows": '魔力流动', "Mark the Prey": '标记猎物', "Marked for Death": '死亡标记',
  "Martial Experience": '武艺经验', "Master Fletcher": '制箭大师', "Master Sapper": '工兵大师',
  "Master of Blades": '刀锋大师', "Master of Wounds": '创伤大师', "Master of the Arena": '竞技场大师',
  "Measured Fury": '克制之怒', "Melding": '融合', "Mental Rapidity": '思维敏捷', "Merciless Skewering": '无情穿刺',
  "Might": '强力', "Mind Drinker": '噬灵者', "Multishot": '多重射击', "Mystic Bulwark": '神秘壁垒',
  "Mysticism": '神秘学', "Natural Authority": '天生威严', "Natural Remedies": '自然疗法',
  "Nature's Concoction": '自然调剂', "Nightstalker": '夜行者', "Nimbleness": '轻灵', "Nomadic Teachings": '游牧教诲',
  "One With Nature": '天人合一', "One with the River": '川流一体', "Overcharge": '过载充能', "Overcharged": '充能满溢',
  "Overprepared": '万全准备', "Pain Forger": '痛苦锻造者', "Path of the Hunter": '猎手之道',
  "Path of the Savant": '贤者之道', "Path of the Warrior": '战士之道', "Perfected Formula": '完美配方',
  "Perfectionist": '完美主义者', "Physique": '强健体魄', "Piercing Shots": '穿透射击', "Poisonous Fangs": '剧毒獠牙',
  "Potency of Will": '意志之力', "Potent Connections": '强力连接', "Powerful Bond": '强大羁绊',
  "Practical Application": '学以致用', "Practised Reapplication": '熟练再施', "Precision": '精准',
  "Prepared Response": '蓄势待发', "Presage": '预兆', "Primal Manifestation": '原始显现', "Primal Spirit": '原始精神',
  "Primeval Force": '远古之力', "Prism Weave": '棱彩编织', "Prismatic Skin": '棱彩之肤',
  "Prodigal Perfection": '天赋异禀', "Profane Chemistry": '亵渎炼金', "Proficiency": '娴熟', "Prowess": '武勇',
  "Purity of Flesh": '纯净血肉', "Quick Recovery": '快速恢复', "Quickstep": '疾步', "Rallying Icon": '集结旗帜',
  "Rampart": '壁垒', "Ravenous Horde": '饥饿兽群', "Razor's Edge": '剃刀之锋', "Redemption": '救赎',
  "Reflexes": '反射神经', "Relentless": '坚韧不拔', "Relentless Pursuit": '穷追不舍', "Renowned Deeds": '赫赫战功',
  "Replenishing Remedies": '补充药剂', "Resourcefulness": '足智多谋', "Retaliation": '反击', "Retribution": '惩戒',
  "Revelry": '狂欢', "Revenge of the Hunted": '猎物的复仇', "Ribcage Crusher": '碎肋者', "Righteous Army": '正义军团',
  "Righteous Decree": '正义法令', "Righteous Fury": '正义之怒', "Roaring Challenge": '咆哮挑战', "Robust": '强壮',
  "Runesmith": '符文工匠', "Saboteur": '破坏者', "Sacrifice": '牺牲', "Safeguard": '守护', "Sanctity": '圣洁',
  "Sanctuary": '圣域', "Sanctum of Thought": '思维圣所', "Savage Intensity": '野性激昂',
  "Savage Skewering": '野蛮穿刺', "Savage Wounds": '野蛮创伤', "Savagery": '野性', "Searing Heat": '灼热',
  "Season of Ice": '寒冰时节', "Seasoned Swordplay": '娴熟剑术', "Sentinel": '哨兵', "Serpent Stance": '灵蛇姿态',
  "Serpentine Spellslinger": '蛇行法术投掷', "Settling Ash": '余烬沉降', "Shaman's Dominion": '萨满统御',
  "Shamanistic Fury": '萨满之怒', "Shaper": '塑形者', "Shining Justice": '辉煌正义', "Silent Steps": '无声脚步',
  "Skittering Runes": '疾行符文', "Skull Cracking": '碎颅', "Slaughter": '杀戮', "Sleight of Hand": '妙手',
  "Smashing Strikes": '重击', "Snowforged": '雪中锻造', "Soul Siphon": '灵魂虹吸', "Soul Thief": '窃魂者',
  "Soul of Steel": '钢铁之魂', "Sovereignty": '主权', "Spiked Bulwark": '尖刺壁垒', "Spinecruncher": '碎脊者',
  "Spirit Void": '精神虚空', "Spirit of War": '战争之魂', "Spiritual Aid": '灵魂援助', "Spiritual Command": '灵魂号令',
  "Split Shot": '分裂射击', "Stamina": '持久力', "Static Blows": '静电打击', "Steadfast": '坚定',
  "Steelwood Stance": '铁木姿态', "Steeped in the Profane": '沉沦亵渎', "Storm Weaver": '风暴编织者',
  "Strong Arm": '强壮臂膀', "Successive Detonations": '连环引爆', "Surge of Vigour": '活力涌动',
  "Surveillance": '监视', "Survivalist": '生存专家', "Swagger": '昂首阔步', "Swift Venoms": '迅捷毒素',
  "Taste for Blood": '嗜血', "Tempest Blast": '风暴冲击', "Testudo": '龟甲阵', "Thick Skin": '厚皮',
  "Thief's Craft": '盗贼技艺', "Thrill Killer": '享乐杀手', "Thrill of Battle": '战斗快感', "Throatseeker": '锁喉者',
  "Tireless": '不知疲倦', "Titanic Impacts": '泰坦冲击', "Tolerance": '忍耐', "Totemic Zeal": '图腾热忱',
  "Toxic Strikes": '剧毒打击', "Trial of the Faith": '信仰试炼', "Tribal Fury": '部族之怒', "Trick Shot": '巧妙射击',
  "Trickery": '诡计', "True Strike": '精准打击', "Twin Terrors": '双重恐惧', "Undertaker": '送葬者',
  "Unfaltering": '坚定不移', "Unnatural Calm": '超然冷静', "Unstable Munitions": '不稳定军火',
  "Utmost Intellect": '极致智慧', "Utmost Might": '极致力量', "Utmost Swiftness": '极致敏捷', "Vampirism": '吸血',
  "Vanquisher": '征服者', "Vengeance": '复仇', "Versatility": '多才多艺', "Veteran Soldier": '老兵',
  "Veteran's Wrath": '老兵之怒', "Vigour": '活力', "Vitality Void": '生命虚空', "Void Barrier": '虚空屏障',
  "Volatile Mines": '不稳定地雷', "Wall of Steel": '钢铁之墙', "Wandslinger": '魔杖投射', "Warrior Training": '战士训练',
  "Warrior's Blood": '战士之血', "Wasting": '消耗', "Watchtowers": '瞭望塔', "Weapon Artistry": '武器技艺',
  "Weathered Hunter": '老练猎人', "Whirling Barrier": '旋转屏障', "Whispers of Doom": '末日低语',
  "Wicked Blade": '邪恶之刃', "Wild Hunger": '野性饥渴', "Will of Blades": '刀锋意志',
  "Window of Opportunity": '可乘之机', "Winter Spirit": '寒冬之灵', "Winter's Embrace": '冬之拥抱',
  "Wisdom of the Glade": '林地智慧', "Wrecking Ball": '破坏铁球', "Written in Blood": '鲜血书写',
  "Aggravate Bleeding On Critical Strike Chance": '暴击加剧流血几率', "Ailment Effect": '异常状态效果',
  "Area of Effect": '效果范围', "Area of Effect per Endurance Charge": '每颗耐力球的效果范围',
  "Attack Damage in Blood Stance": '血姿态攻击伤害', "Attack Speed in Sand Stance": '沙姿态攻击速度',
  "Aura Area of Effect": '光环范围', "Aura Effect": '光环效果', "Avoid Interruption while Casting": '避免施法中断',
  "Avoid Status Ailments": '避免异常状态', "Banner Area of Effect": '战旗范围', "Banner Aura Effect": '战旗光环效果',
  "Banner Duration": '战旗持续时间', "Banner Maximum Valour": '战旗勇气上限',
  "Banner Maximum Valour and Duration": '战旗勇气上限与持续时间', "Banner Valour Gained": '战旗勇气获取',
  "Bleed Avoidance": '避免流血', "Blind Chance": '致盲几率', "Blind Duration": '致盲持续时间',
  "Block Recovery and Energy Shield": '格挡恢复与能量护盾', "Bow Area of Effect": '弓技能范围',
  "Brand Critical Strike Chance": '烙印暴击率', "Brand Damage": '烙印伤害',
  "Brand Damage and Duration": '烙印伤害与持续时间', "Brand Duration": '烙印持续时间',
  "Brand Range and Brand Recall Cooldown Recovery": '烙印范围与召回冷却回复',
  "Brand Recall Cooldown Recovery": '烙印召回冷却回复', "Chain Distance": '连锁距离',
  "Chance for Extra Fork Projectile": '分裂额外投射物几率', "Chance to Ignite, Freeze and Shock": '点燃、冻结与感电几率',
  "Charge on Kill": '击杀随机获球', "Chill Effect": '冰缓效果', "Chill and Freeze Resistance": '冰缓与冻结抗性',
  "Cold Ailment Duration": '冰霜异常持续时间', "Consecrated Ground Effect": '奉献地面效果', "Corpse Life": '灵柩生命',
  "Critical Ailment Damage Over Time Multiplier": '暴击异常持续伤害加成',
  "Critical Strikes against Blinded Enemies": '对致盲敌人的暴击', "Curse Cast Speed": '诅咒施法速度',
  "Curse Duration": '诅咒持续时间', "Curse Effect": '诅咒效果', "Curse Mana Cost Efficiency": '诅咒魔力消耗效率',
  "Curse Mana Reservation Efficiency": '诅咒魔力保留效率', "Damage against Marked Enemy": '对标记敌人的伤害',
  "Damage if Consumed a Corpse": '消耗灵柩后的伤害', "Defences with Shield": '持盾防御',
  "Dual Wield Accuracy": '双持命中', "Dual Wield Attack Speed": '双持攻击速度',
  "Dual Wield Attack Speed and Block": '双持攻速与格挡', "Dual Wield Attack and Cast Speed": '双持攻击与施法速度',
  "Dual Wield Attack and Cast Speed and Block": '双持攻速、施法速度与格挡',
  "Dual Wield Block and Attack Speed": '双持格挡与攻速', "Dual Wield Cast Speed": '双持施法速度',
  "Dual Wield Cast Speed and Movement Skill Cooldown Recovery": '双持施法速度与位移冷却回复',
  "Dual Wield Critical Strike Chance": '双持暴击率',
  "Dual Wield Critical Strike Multiplier and Accuracy": '双持暴击伤害倍率与命中', "Dual Wield Damage": '双持伤害',
  "Dual Wield Damage and Attack Speed": '双持伤害与攻速', "Dual Wield Damage and Block": '双持伤害与格挡',
  "Dual Wield Spell Damage and Movement Speed": '双持法术伤害与移动速度',
  "Dual Wield Spell Damage and Spell Block": '双持法术伤害与法术格挡', "Elemental Resistances": '元素抗性',
  "Endurance Charge Duration": '耐力球持续时间', "Energy Shield": '能量护盾', "Energy Shield Leech": '能量护盾偷取',
  "Exerted Attack Damage": '竭尽攻击伤害', "Faster Ailments": '异常伤害加速', "Faster Bleeding": '流血伤害加速',
  "Faster Ignite": '点燃伤害加速', "Flask Charges against Marked Enemy": '标记敌人的药剂充能',
  "Flask Duration": '药剂持续时间', "Flask Effect Duration": '药剂效果持续时间',
  "Flask and Tincture Effect": '药剂与酊剂效果', "Forking Angle": '分裂角度', "Fortification Duration": '护体持续时间',
  "Fortification Gain": '护体获取', "Fortify on Melee Stun": '近战晕眩获得护体', "Freeze Chance": '冻结几率',
  "Freeze and Chill Avoidance": '避免冻结与冰缓', "Frenzy Charge Duration": '狂怒球持续时间',
  "Golem Life and Buff Effect": '魔像生命与增益效果', "Herald Buff Effect": '捷技能增益效果',
  "Hex Area of Effect": '咒术范围', "Ignite Avoidance": '避免点燃', "Ignite Resistance": '点燃抗性',
  "Impale Chance": '穿刺几率', "Impale Chance with Two Handed Weapons": '双手武器穿刺几率', "Impale Effect": '穿刺效果',
  "Impale Effect with Two Handed Weapons": '双手武器穿刺效果', "Increased Energy Shield Leeched": '能量护盾偷取恢复速度',
  "Knockback Chance": '击退几率', "Knockback Distance": '击退距离', "Life Flask Charge Gain": '生命药剂充能获取',
  "Life Leech": '生命偷取', "Life Leech Speed": '生命偷取速度', "Life Recoup": '生命补偿',
  "Life and Mana Leech": '生命与魔力偷取', "Life and Mana on Kill against Cursed Enemies": '击杀受诅咒敌人回复生命与魔力',
  "Life on Kill against Cursed Enemies": '击杀受诅咒敌人回复生命', "Lightning Ailment Effect": '闪电异常效果',
  "Lightning Critical Strike Multiplier": '闪电暴击伤害倍率', "Link Cast Speed": '连接施法速度',
  "Link Duration": '连接持续时间', "Link Effect": '连接效果', "Link Mana Cost Efficiency": '连接魔力消耗效率',
  "Mana Flask Charge Gain": '魔力药剂充能获取', "Mana Leech": '魔力偷取', "Mana Leech Speed": '魔力偷取速度',
  "Mana on Kill against Cursed Enemies": '击杀受诅咒敌人回复魔力', "Mark Cast Speed": '印记施法速度',
  "Mark Cast Speed and Mana Cost Efficiency": '印记施法速度与魔力消耗效率', "Mark Effect": '印记效果',
  "Mark Mana Cost Efficiency": '印记魔力消耗效率', "Maximum Fortification": '护体上限', "Maximum Rage": '怒火上限',
  "Melee Area of Effect": '近战范围', "Mine Area of Effect": '地雷范围', "Mine Critical Strike Chance": '地雷暴击率',
  "Mine Critical Strike Chance and Multiplier": '地雷暴击率与暴击伤害倍率',
  "Mine Critical Strike Multiplier": '地雷暴击伤害倍率', "Mine Damage": '地雷伤害',
  "Mine Damage and Reservation Efficiency": '地雷伤害与保留效率', "Mine Detonation Speed": '地雷引爆速度',
  "Mine Duration": '地雷持续时间', "Mine Throwing Speed": '地雷投掷速度', "Minion Block": '召唤物格挡',
  "Minion Critical Strike Chance": '召唤物暴击率', "Minion Critical Strike Multiplier": '召唤物暴击伤害倍率',
  "Minion Life": '召唤物生命', "Minion Life Regeneration": '召唤物生命回复',
  "Minion Life and Chaos Resistance": '召唤物生命与混沌抗性',
  "Minion Life and Elemental Resistances": '召唤物生命与元素抗性',
  "Minion Life and Physical Damage Reduction": '召唤物生命与物理伤害减免', "Minion Spell Block": '召唤物法术格挡',
  "Physical Damage as Extra Cold Damage": '物理伤害额外附加冰霜', "Pierce": '穿透', "Poison Avoidance": '避免中毒',
  "Power Charge Duration": '暴击球持续时间', "Rage on Hit": '命中获得怒火', "Reservation Efficiency": '保留效率',
  "Reservation Efficiency of Heralds": '捷技能保留效率', "Retaliation Skill Area Of Effect": '反击技能范围',
  "Retaliation Skill Cooldown Recovery": '反击技能冷却回复', "Retaliation Skill Damage": '反击技能伤害',
  "Retaliation Skill Damage and Stun Threshold": '反击技能伤害与晕眩门槛', "Retaliation Skill Speed": '反击技能速度',
  "Retaliation Skill Stun Duration": '反击技能晕眩时间', "Retaliation Skill Usable Duration": '反击技能可用时间',
  "Shield Defences": '盾牌防御', "Shock Avoidance": '避免感电', "Shock Chance": '感电几率',
  "Shock Resistance": '感电抗性', "Slower Mana Burn": '减缓魔力燃烧', "Slower Rage Decay": '减缓怒火衰减',
  "Spell Area of Effect": '法术范围', "Staff Area of Effect": '长杖技能范围',
  "Stance Reservation Efficiency": '姿态保留效率', "Stance Skill Cooldown Recovery": '姿态技能冷却回复',
  "Stun Avoidance": '避免晕眩', "Stun Recovery": '晕眩恢复', "Stun Threshold": '晕眩门槛',
  "Tincture Effect": '酊剂效果', "Tincture Mana on Kill": '使用酊剂时击杀回复魔力', "Totem Attack Speed": '图腾攻击速度',
  "Totem Attack and Cast Speed": '图腾攻击与施法速度', "Totem Critical Strike Chance": '图腾暴击率',
  "Totem Critical Strike Chance and Multiplier": '图腾暴击率与暴击伤害倍率',
  "Totem Critical Strike Multiplier": '图腾暴击伤害倍率', "Totem Damage and Placement Speed": '图腾伤害与放置速度',
  "Totem Life and Damage": '图腾生命与伤害', "Totem Life and Elemental Resistances": '图腾生命与元素抗性',
  "Totem Placement Speed and Duration": '图腾放置速度与持续时间', "Trap Cooldown Recovery": '陷阱冷却回复',
  "Trap Critical Strike Chance and Multiplier": '陷阱暴击率与暴击伤害倍率', "Trap Damage": '陷阱伤害',
  "Trap Throwing Speed": '陷阱投掷速度', "Trap Throwing Speed and Trigger Area": '陷阱投掷速度与触发范围',
  "Trap Trigger Area": '陷阱触发范围', "Trap and Mine Damage": '陷阱与地雷伤害',
  "Trap and Mine Throwing Speed": '陷阱与地雷投掷速度', "Wand Lightning Damage": '魔杖闪电伤害',
  "Warcry Area of Effect": '战吼范围', "Warcry Buff Effect": '战吼增益效果', "Warcry Cooldown Recovery": '战吼冷却回复',
  "Warcry Cooldown Recovery and Area of Effect": '战吼冷却回复与效果范围',
  "Warcry Cooldown Recovery and Exerted Attack Damage": '战吼冷却回复与竭尽攻击伤害', "Warcry Duration": '战吼持续时间',
  "Warcry Duration and Buff Effect": '战吼持续时间与增益效果', "Warcry Speed": '战吼速度',
  "Warcry Speed and Exerted Attack Damage": '战吼速度与竭尽攻击伤害',
};

const attack = {tags:['攻击']};
const spell = {tags:['法术']};
const melee = {tags:['近战']};
const projectile = {tags:['攻击','投射物']};
const shield = {shield:true};
const dualWield = {dualWield:true};
const ailments = ['poisonPct','bleedPct','ignitePct'];
const dictionary = new Map();

function rule(pattern, label, fields, condition, sign=1) {
  dictionary.set(pattern.toLowerCase(), {
    label, fields:Array.isArray(fields) ? fields : [fields], condition, sign,
  });
}

for (const [phrase,label,key] of [
  ['Strength','力量','strength'], ['Intelligence','智慧','intelligence'], ['Dexterity','敏捷','dexterity'],
  ['all Attributes','全属性','allAttributes'], ['Strength and Intelligence','力量与智慧',['strength','intelligence']],
  ['Dexterity and Intelligence','敏捷与智慧',['dexterity','intelligence']],
  ['Strength and Dexterity','力量与敏捷',['strength','dexterity']],
  ['maximum Life','最大生命','maxHp'], ['maximum Mana','最大魔力','bonusMana'],
  ['maximum Energy Shield','最大能量护盾','energyShield'], ['Evasion Rating','闪避值','evasionRating'],
  ['Armour','护甲','armor'], ['Accuracy Rating','命中值','accuracy'],
]) rule(`+# to ${phrase}`,label,key);

for (const [phrase,label,key,condition] of [
  ['maximum Life','最大生命','hpPct'], ['maximum Mana','最大魔力','manaPct'],
  ['Strength','力量','strengthPct'], ['Dexterity','敏捷','dexterityPct'], ['Intelligence','智慧','intelligencePct'],
  ['Life Regeneration rate','生命再生速度','lifeRegenRatePct'],
  ['maximum Energy Shield','最大能量护盾','energyShieldPct'], ['Armour','护甲','armorPct'],
  ['Energy Shield Recharge Rate','能量护盾充能速度','energyShieldRechargePct'],
  ['Flask Charges gained','药剂充能获取量','flaskChargeGainPct'],
  ['Flask Effect Duration','药剂效果持续时间','flaskDurationPct'],
  ['Flask Recovery rate','药剂回复速度','flaskRecoveryRatePct'],
  ['Mana Recovery from Flasks','药剂魔力回复量','flaskManaRecoveryPct'],
  ['Mana Recovery Rate during Effect of any Mana Flask','魔力药剂生效期间魔力恢复速度','manaRecoveryDuringManaFlaskPct'],
  ['Light Radius','照亮范围','lightRadiusPct'],
  ['Stun Threshold','晕眩门槛','stunThresholdPct'],
  ['Effect of Non-Damaging Ailments','非伤害型异常状态效果','nonDamagingAilmentEffect'],
  ['Effect of Chill','冰缓效果','chillEffectPct'],
  ['Effect of Cold Ailments','冰霜异常状态效果','chillEffectPct'],
  ['Effect of Lightning Ailments','闪电异常状态效果','shockEffectPct'],
  ['Duration of Cold Ailments','冰霜异常状态持续时间','coldAilmentDurationPct'],
  ['Duration of Lightning Ailments','闪电异常状态持续时间','lightningAilmentDurationPct'],
  ['Duration of Elemental Ailments on Enemies','敌人身上元素异常状态持续时间','elementalAilmentDurationPct'],
  // The idle character stays stationary throughout combat. Movement speed affects pack transitions.
  ['Armour while stationary','静止时护甲','armorPct'],
  ['Mana Regeneration Rate while stationary','静止时魔力回复速度','manaRegenPct'],
  ['Evasion Rating','闪避值','evasionRatingPct'], ['Evasion Rating and Armour','闪避值与护甲',['evasionRatingPct','armorPct']],
  ['Mana Regeneration Rate','魔力回复速度','manaRegenPct'], ['Mana Cost Efficiency','魔力消耗效率','manaCostEfficiency'],
  ['Minion Duration','召唤物持续时间','minionDurationPct'],
  ['Minion Accuracy Rating','召唤物命中值','minionAccuracyPct'],
  ['Reservation Efficiency of Skills','技能魔力保留效率','manaReservationEfficiency'],
  ['Mana Reservation Efficiency of Skills','技能魔力保留效率','manaReservationEfficiency'],
  ['effect of Non-Curse Auras from your Skills','自身技能的非诅咒光环效果','auraEffectPct'],
  ['Effect of your Curses','施加的诅咒效果','curseEffectPct'],
  ['Curse Duration','诅咒持续时间','curseDurationPct'],
  ['Effect of your Marks','印记效果','markEffectPct'],
  ['Damage with Hits and Ailments against Marked Enemy','对印记敌人的击中与异常伤害','markedHitAilmentDamagePct'],
  ['Cost Efficiency','消耗效率','manaCostEfficiency'], ['Cost Efficiency of Attacks','攻击消耗效率','manaCostEfficiency',attack],
  ['Mana Cost Efficiency of Spells','法术魔力消耗效率','manaCostEfficiency',spell],
  ['Attack Speed','攻击速度','attackSpeed'], ['Cast Speed','施法速度','castSpeed'],
  ['Attack and Cast Speed','攻击与施法速度',['attackSpeed','castSpeed']], ['Movement Speed','移动速度','movementSpeed'],
  ['Accuracy Rating','命中值','accuracyPct'], ['Critical Strike Chance','暴击率提高','critChancePct'],
  ['Blind Effect','致盲效果','blindEffectPct'], ['Blind duration','致盲持续时间','blindDurationPct'],
  ['Spell Critical Strike Chance','法术暴击率提高','critChancePct',spell],
  ['Critical Strike Chance for Attacks','攻击暴击率提高','critChancePct',attack],
  ['Melee Critical Strike Chance','近战暴击率提高','critChancePct',melee],
  ['Melee Attack Speed','近战攻击速度','attackSpeed',melee], ['Damage','伤害','damagePct'],
  ['Physical Damage','物理伤害','physicalPct'], ['Fire Damage','火焰伤害','firePct'],
  ['Cold Damage','冰霜伤害','coldPct'], ['Lightning Damage','闪电伤害','lightningPct'],
  ['Chaos Damage','混沌伤害','chaosPct'], ['Elemental Damage','元素伤害','elementalDamagePct'],
  ['Projectile Damage','投射物伤害','projectilePct'], ['Attack Damage','攻击伤害','attackPct'],
  ['Projectile Speed','投射物速度','projectileSpeedPct'],
  ['Melee Damage','近战伤害','meleePct'], ['Area Damage','范围伤害','areaPct'],
  ['Area of Effect','作用范围','areaOfEffectPct'], ['Area of Effect for Attacks','攻击作用范围','areaOfEffectPct',attack],
  ['Area of Effect of Aura Skills','光环技能范围','auraAreaPct'],
  ['Area of Effect while wielding a Bow','持弓时作用范围','areaOfEffectPct',{weapons:['bow']}],
  ['Area of Effect while wielding a Staff','持长杖时作用范围','areaOfEffectPct',{weapons:['staff']}],
  ['Impale Effect','穿刺效果','impaleEffect'], ['Impale Duration','穿刺持续时间','impaleDurationPct'],
  ['Spell Damage','法术伤害','spellDamagePct'], ['Melee Physical Damage','近战物理伤害','physicalAttackPct',melee],
  ['Attack Physical Damage','攻击物理伤害','physicalAttackPct',attack],
  ['Damage over Time','持续伤害','dotPct'], ['Damage over Time with Spell Skills','法术持续伤害','dotPct',spell],
  ['Damage with Ailments from Attack Skills','攻击造成的异常伤害',ailments,attack],
  ['Damage with Bleeding','流血伤害','bleedPct'], ['Damage with Poison','中毒伤害','poisonPct'],
  ['Damage with Ignite','点燃伤害','ignitePct'], ['Poison Duration','中毒持续时间','poisonDurationPct'],
  ['Bleeding Duration','流血持续时间','bleedDurationPct'], ['Ignite Duration on Enemies','点燃持续时间','igniteDurationPct'],
  ['Skill Effect Duration','技能效果持续时间','skillDurationPct'],
  ['Life Recovery from Flasks','药剂生命回复量','flaskPct'], ['Stun Duration on Enemies','敌人晕眩时间','stunDuration'],
  ['Stun and Block Recovery','晕眩恢复速度','stunRecovery'],
  ['total Recovery per second from Life Leech','生命偷取每秒回复速度','lifeLeechSpeedPct'],
  ['total Recovery per second from Mana Leech','魔力偷取每秒回复速度','manaLeechSpeedPct'],
  ['total Recovery per second from Energy Shield Leech','能量护盾偷取每秒回复速度','energyShieldLeechSpeedPct'],
  ['Maximum total Life Recovery per second from Leech','生命偷取每秒回复总量上限','lifeLeechCapPct'],
  ['Maximum total Mana Recovery per second from Leech','魔力偷取每秒回复总量上限','manaLeechCapPct'],
  ['Maximum total Energy Shield Recovery per second from Leech','能量护盾偷取每秒回复总量上限','energyShieldLeechCapPct'],
  ['Defences from Equipped Shield','装备的盾牌提供的防御值','shieldDefencesPct',shield],
  ['Energy Shield from Equipped Shield','装备的盾牌提供的能量护盾','shieldEnergyShieldPct',shield],
  ['Totem Life','图腾生命','totemLifePct'], ['Totem Damage','图腾伤害','totemPct'],
  ['Totem Placement speed','图腾放置速度','totemPlacementSpeed'],
  ['Critical Strike Chance with Totem Skills','图腾技能暴击率提高','totemCritChancePct'],
  ['Trap Damage','陷阱伤害','trapPct'], ['Mine Damage','地雷伤害','minePct'],
  ['Trap Throwing Speed','陷阱投掷速度','trapThrowSpeed'], ['Mine Throwing Speed','地雷投掷速度','mineThrowSpeed'],
  ['Cooldown Recovery Rate for throwing Traps','陷阱投掷冷却恢复速度','trapCooldownRecovery'],
  ['Warcry Speed','战吼速度','warcrySpeed'], ['Warcry Cooldown Recovery Rate','战吼冷却恢复速度','warcryCooldownRecovery'],
  ['Warcry Duration','战吼持续时间','warcryDuration'], ['Warcry Buff Effect','战吼增益效果','warcryBuffEffect'],
  ['total Power counted by Warcries','战吼统计的总威力','warcryPower'],
  ["Damage for each time you've Warcried Recently",'近期每次战吼增加伤害','damagePerRecentWarcry'],
  ["Melee Damage for each second you've been affected by a Warcry Buff, up to a maximum of 60%",'战吼增益期间每秒增加近战伤害（上限 60%）','meleeDamagePerWarcrySecond'],
  ['Tincture Cooldown Recovery Rate','酊剂冷却恢复速度','tinctureCooldownRecovery'],
]) rule(`#% increased ${phrase}`,label,key,condition);

for (const [phrase,label,key] of [
  ['Raised Zombies','僵尸','minionZombieLimit'],
  ['Skeletons','骷髅','minionSkeletonLimit'],
  ['Spectres','灵体','minionSpectreLimit'],
  ['Summoned Golems','魔像','minionGolemLimit'],
  ['Summoned Phantasms','幻灵','minionPhantasmLimit'],
]) rule(`+# to maximum number of ${phrase}`,`${label}数量上限`,key);

for (const [phrase,label,key,condition] of [
  ['all Elemental Resistances','元素抗性','resistance'], ['Fire Resistance','火焰抗性','fireResistance'],
  ['Cold Resistance','冰霜抗性','coldResistance'], ['Lightning Resistance','闪电抗性','lightningResistance'],
  ['Chaos Resistance','混沌抗性','chaosResistance'], ['Critical Strike Multiplier','暴击伤害倍率','critMulti'],
  ['maximum Fire Resistance','火焰抗性上限','maxFireResistance'],
  ['maximum Cold Resistance','冰霜抗性上限','maxColdResistance'],
  ['maximum Lightning Resistance','闪电抗性上限','maxLightningResistance'],
  ['maximum Chaos Resistance','混沌抗性上限','maxChaosResistance'],
  ['maximum Chance to Block Attack Damage','攻击格挡率上限','maxBlock'],
  ['maximum Chance to Block Spell Damage','法术格挡率上限','maxSpellBlock'],
  ['all maximum Elemental Resistances','元素抗性上限',['maxFireResistance','maxColdResistance','maxLightningResistance']],
  ['Critical Strike Multiplier for Spell Damage','法术暴击伤害倍率','critMulti',spell],
  ['Melee Critical Strike Multiplier','近战暴击伤害倍率','critMulti',melee],
  ['Damage over Time Multiplier','持续伤害加成','dotMultiplier'],
  ['Damage over Time Multiplier with Spell Skills','法术持续伤害加成','dotMultiplier',spell],
  ['Fire Damage over Time Multiplier with Attack Skills','攻击火焰持续伤害加成','fireDotMultiplier',attack],
  ['Damage over Time Multiplier for Bleeding','流血持续伤害加成','bleedDotMultiplier'],
  ['Damage over Time Multiplier for Poison','中毒持续伤害加成','poisonDotMultiplier'],
]) rule(`+#% to ${phrase}`,label,key,condition);

for (const [type,label,field] of [
  ['Fire','火焰','fire'], ['Cold','冰霜','cold'], ['Lightning','闪电','lightning'],
  ['Physical','物理','physical'], ['Chaos','混沌','chaos'], ['Elemental','元素','elementalDamage'],
]) {
  rule(`#% increased ${type} Damage with Attack Skills`,`攻击${label}伤害`,`${field}Pct`,attack);
  if (type !== 'Elemental' && type !== 'Lightning') {
    rule(`+#% to ${type} Damage over Time Multiplier`,`${label}持续伤害加成`,`${field}DotMultiplier`);
  }
}

rule('Regenerate #% of Life per second','每秒回复最大生命','lifeRegenPct');
rule('Regenerate #% of Life per second while on Low Life','低血时每秒回复最大生命','lifeRegenPct',{combat:'playerLowLife'});
rule('#% increased Attack Speed when on Full Life','满血时攻击速度','attackSpeed',{combat:'playerFullLife'});
rule('+#% chance to Suppress Spell Damage while on Full Life','满血时法术压制几率','suppression',{combat:'playerFullLife'});
rule('+#% chance to Suppress Spell Damage while on Full Energy Shield','满能量护盾时法术压制几率','suppression',{combat:'playerFullEnergyShield'});
rule('#% increased Damage while on Full Energy Shield','满能量护盾时伤害','damagePct',{combat:'playerFullEnergyShield'});
rule('#% increased Attack Damage while Leeching','偷取期间攻击伤害','attackPct',{...attack,combat:'leeching'});
rule('#% increased Critical Strike Chance against Shocked Enemies','对感电敌人暴击率提高','critChancePct',{combat:'enemyShocked'});
rule('#% increased Critical Strike Chance against Bleeding Enemies','对流血敌人暴击率提高','critChancePct',{combat:'enemyBleeding'});
rule('+#% to Critical Strike Multiplier against Bleeding Enemies','对流血敌人暴击伤害倍率','critMulti',{combat:'enemyBleeding'});
rule('#% increased Critical Strike Chance against Enemies that are on Full Life','对满血敌人暴击率提高','critChancePct',{combat:'enemyFullLife'});
rule('#% increased Damage with Hits against Enemies that are on Low Life','对低血敌人命中伤害提高','damageWithHitsPct',{combat:'enemyLowLife'});
rule('#% increased Stun Duration against Enemies that are on Full Life','对满血敌人晕眩时间','stunDuration',{combat:'enemyFullLife'});
rule('#% increased Armour and Evasion Rating while Fortified','护体期间护甲与闪避值',['armorPct','evasionRatingPct'],{combat:'fortified'});
rule('#% increased Accuracy Rating while you have at least 1 nearby Ally','附近有友军时命中值','accuracyPct',{combat:'hasNearbyAlly'});
rule('#% increased Area of Effect for Attacks while you have at least 1 nearby Ally','附近有友军时攻击作用范围','areaOfEffectPct',{...attack,combat:'hasNearbyAlly'});
rule('#% increased Elemental Damage during any Flask Effect','任意药剂生效期间元素伤害','elementalDamagePct',{combat:'anyFlaskEffect'});
rule('#% chance to Freeze Enemies which are Chilled','对冰缓敌人冻结几率','freezeChance',{combat:'enemyChilled'});
rule('#% increased Freeze Duration on Enemies','敌人身上冻结持续时间','freezeDurationPct');
rule('Enemies Ignited or Chilled by you have -#% to Elemental Resistances','被你点燃或冰缓的敌人元素抗性','enemyElementalResistance',{combat:'enemyIgnitedOrChilled'},-1);
rule('Enemies Shocked or Frozen by you take #% increased Elemental Damage','被你感电或冻结的敌人受到的元素伤害','enemyElementalDamageTakenPct',{combat:'enemyShockedOrFrozen'});
rule('Enemies Poisoned by you have -#% to Chaos Resistance','被你毒化的敌人混沌抗性','enemyChaosResistance',{combat:'enemyPoisoned'},-1);
rule('Regenerate # Life per second','每秒回复生命','regen');
rule('Regenerate # Mana per second','每秒回复魔力','bonusManaRegen');
rule('Gain # Life per Enemy Hit with Attacks','攻击命中回复生命','lifeOnHit',attack);
rule('Gain # Mana per Enemy Hit with Attacks','攻击命中回复魔力','bonusManaHit',attack);
rule('#% chance to Blind Enemies on Hit with Attacks','攻击命中致盲几率','blindChance',attack);
rule('#% increased Critical Strike Chance against Blinded Enemies','对致盲敌人暴击率提高','critChancePct',{combat:'enemyBlinded'});
rule('#% increased Mana Cost Efficiency of Curse Skills','诅咒技能魔力消耗效率','manaCostEfficiency',{tags:['诅咒']});
rule('Gain # Life per Enemy Killed','击杀回复生命','lifeOnKill');
rule('Gain # Mana per Enemy Killed','击杀回复魔力','manaOnKill');
rule('Gain # Energy Shield per Enemy Killed','击杀回复能量护盾','esOnKill');
rule('Recover # Life when you Block','格挡回复生命','lifeOnBlock');
rule('Recover #% of Life when you Ignite a non-Ignited Enemy','点燃未点燃的敌人时回复最大生命','lifeOnIgnitePct');
rule('#% of Damage taken Recouped as Life','承受伤害补偿为生命','lifeRecoup');
rule('#% of Damage taken Recouped as Mana','承受伤害补偿为魔力','manaRecoup');
rule('+# to Maximum Rage','怒火上限','maxRage');
rule('Gain # Rage on Melee Hit','近战命中获得怒火','rageOnMeleeHit');
rule('Gain # Rage on Hit with Axes','斧命中获得怒火','rageOnAxeHit',{weapons:['axe']});
rule('Gain # Rage on Hit with Retaliation Skills','反击命中获得怒火','rageOnRetaliationHit');
rule('Gain # Rage when Hit by an Enemy','被敌人命中获得怒火','rageWhenHit');
rule('Every Rage also grants #% increased Armour','每点怒火提高护甲','armorPerRage');
rule('Inherent loss of Rage is #% slower','怒火自然衰减减缓','slowerRageLoss');
rule('Inherent Rage Loss starts # second later','怒火衰减延后秒数','rageLossDelay');
rule('Ignites you inflict deal Damage #% faster','点燃伤害生效加快','igniteFaster');
rule('Bleeding you inflict deals Damage #% faster','流血伤害生效加快','bleedFaster');
rule('Damaging Ailments deal damage #% faster','伤害型异常状态生效加快',['igniteFaster','bleedFaster','poisonFaster']);
rule('Recover #% of Life on Kill','击杀回复最大生命','lifeOnKillPct');
rule('Recover #% of Mana on Kill','击杀回复最大魔力','manaOnKillPct');
rule('Recover #% of Energy Shield on Kill','击杀回复最大能量护盾','esOnKillPct');
rule('Recover #% of Life when you Kill a Cursed Enemy','击杀受诅咒敌人回复最大生命','lifeOnCursedKillPct');
rule('Recover #% of Mana when you Kill a Cursed Enemy','击杀受诅咒敌人回复最大魔力','manaOnCursedKillPct');
rule('#% faster start of Energy Shield Recharge','能量护盾充能启动速度','fasterESRecharge');
rule('Gain #% of Maximum Life as Extra Maximum Energy Shield','按最大生命额外获得能量护盾上限','lifeAsExtraES');
rule('Minions gain #% of Maximum Life as Extra Maximum Energy Shield','召唤物按最大生命额外获得能量护盾上限','minionLifeAsExtraES');
rule('Gain #% of Wand Physical Damage as Extra Lightning Damage','魔杖攻击物理伤害额外附加闪电','extraPhysLightning',{...attack,weapons:['wand']});
rule('Spell Skills have +#% to Damage over Time Multiplier for Poison','法术中毒持续伤害加成','poisonDotMultiplier',spell);
rule('Minions deal #% increased Damage','召唤物伤害','minionPct');
rule('Minions have #% increased maximum Life','召唤物最大生命','minionLifePct');
rule('Golems have #% increased Maximum Life','魔像最大生命','minionGolemLifePct');
rule('#% increased Effect of Buffs granted by your Golems','魔像增益效果','golemBuffEffectPct');
rule('Minions have #% increased Attack Speed','召唤物攻击速度','minionAttackSpeed');
rule('Minions have #% increased Movement Speed','召唤物移动速度','minionMovementSpeed');
rule('Minions have #% increased Cast Speed','召唤物施法速度','minionCastSpeed');
rule('Minions have #% chance to gain Onslaught for 4 seconds on Kill','召唤物击杀获得 4 秒猛攻的几率','minionOnslaughtOnKillChance');
rule('Minions have #% increased Critical Strike Chance','召唤物暴击率提高','minionCritChancePct');
rule('Minions have +#% to Critical Strike Multiplier','召唤物暴击伤害倍率','minionCritMulti');
rule('Minions have +#% to all Elemental Resistances','召唤物元素抗性','minionResistance');
rule('Minions have +#% to Chaos Resistance','召唤物混沌抗性','minionChaosResistance');
rule('Minions Regenerate #% of Life per second','召唤物每秒回复最大生命','minionRegenPct');
rule('Minions have #% additional Physical Damage Reduction','召唤物额外物理伤害减免','minionPhysicalReduction');
rule('Attacks used by Totems have #% increased Attack Speed','图腾攻击速度','totemAttackSpeed');
rule('Attack Skills have +# to maximum number of Summoned Ballista Totems','可召唤图腾数量上限','totemLimit');
rule('Each Totem applies #% increased Damage taken to Enemies near it','每个图腾使附近敌人承受伤害提高','enemyDamageTakenPctPerTotem');
rule('+#% to Critical Strike Multiplier with Totem Skills','图腾技能暴击伤害倍率','totemCritMulti');
rule('Spells Cast by Totems have #% increased Cast Speed','图腾施法速度','totemCastSpeed');
rule('Totems gain +#% to all Elemental Resistances','图腾元素抗性','totemResistance');
rule('Totems have #% additional Physical Damage Reduction','图腾额外物理伤害减免','totemPhysicalReduction');
rule('Mines have #% increased Detonation Speed','地雷引爆速度','mineDetonationSpeed');
rule('Can have up to # additional Remote Mines placed at a time','地雷数量上限','mineLimit');
rule('Can have up to # additional Traps placed at a time','陷阱数量上限','trapLimit');
rule('Exerted Attacks deal #% increased Damage','竭尽攻击伤害','exertedAttackDamage');
rule('Warcries Exert # additional Attack','战吼额外竭尽攻击次数','extraExerts');
rule('Enemies Taunted by your Warcries take #% increased Damage','战吼嘲讽的敌人承受伤害','warcryTauntDamageTaken');
rule('Retaliation Skills deal #% increased Damage','反击技能伤害','retaliationDamagePct');
rule('Retaliation Skills have #% increased Speed','反击技能速度','retaliationSpeed');
rule('Retaliation Skills have #% increased Cooldown Recovery Rate','反击技能冷却恢复速度','retaliationCooldownRecovery');
rule('Retaliation Skills have #% increased Area of Effect','反击技能范围','retaliationAreaPct');
rule('Retaliation Skills become Usable for #% longer','反击技能可用时间','retaliationDurationPct');
rule('Retaliation Skills have #% increased Stun Duration on Enemies','反击技能造成的晕眩时间','retaliationStunDuration');
rule('Retaliation Skills have #% reduced Enemy Stun Threshold','反击技能降低敌人晕眩门槛','retaliationStunThresholdReduction');
rule('Flasks applied to you have #% increased Effect','作用于你的药剂效果','flaskEffectPct');
rule('Tinctures applied to you have #% increased Effect','作用于你的酊剂效果','tinctureEffectPct');
rule('Tinctures applied to you have #% reduced Mana Burn rate','酊剂魔力灼烧速率降低','tinctureBurnReduction');
rule('#% chance for Tinctures to not inflict Mana Burn','酊剂避免施加魔力灼烧的几率','tinctureAvoidBurn');
rule('Recover #% of Mana on Kill while you have a Tincture active','酊剂生效时击杀回复最大魔力','tinctureManaOnKill');
rule('Recover #% of Mana when you activate a Tincture','激活酊剂时回复最大魔力','tinctureManaOnUse');
rule('#% reduced Flask Charges used','药剂充能消耗降低','flaskChargeUsePct');
for (const [type, label, key] of [['Life','生命','lifeFlaskChargesPer3s'], ['Mana','魔力','manaFlaskChargesPer3s']]) {
  for (const unit of ['Charge', 'Charges']) {
    rule(`${type} Flasks gain # ${unit} every 3 seconds`, `${label}药剂每 3 秒获得充能`, key);
  }
}
rule("Gain # Mana per Enemy Hit with Attacks if you've used a Mana Flask in the past 10 seconds",
  '过去 10 秒内使用过魔力药剂时攻击命中回复魔力','attackManaOnHit',{...attack,recent:'manaFlask',recentSeconds:10});
rule('#% chance to Avoid Elemental Ailments','避免元素异常状态几率','elementalAilmentAvoidance');
rule('#% chance to Avoid Bleeding','避免流血几率','bleedAvoidance');
rule('#% chance to Avoid being Poisoned','避免中毒几率','poisonAvoidance');
for (const [ailment, label, field] of [
  ['Ignited','点燃','igniteAvoidance'], ['Frozen','冰冻','freezeAvoidance'],
  ['Chilled','冰缓','chillAvoidance'], ['Shocked','感电','shockAvoidance'],
]) rule(`#% chance to Avoid being ${ailment}`,`避免${label}几率`,field);
rule('#% chance to deal Double Damage','造成双倍伤害几率','doubleDamageChance');
rule('#% chance to double Stun Duration','造成双倍晕眩持续时间的几率','doubleStunDurationChance');
rule('#% chance to Ignore Stuns while Casting','施法时忽略晕眩几率','castingStunAvoidance');
rule('Minions have #% chance to deal Double Damage','召唤物造成双倍伤害几率','minionDoubleDamageChance');
rule('Minions have +#% Chance to Block Attack Damage','召唤物攻击格挡率','minionBlock');
rule('Minions have +#% Chance to Block Spell Damage','召唤物法术格挡率','minionSpellBlock');
rule('Minions Recover #% of their Life when they Block','召唤物格挡回复最大生命','minionLifeOnBlockPct');
rule('Reflects # Physical Damage to Melee Attackers','对近战攻击者反射物理伤害','meleePhysicalReflect');
rule('#% increased Effect of Onslaught on you','自身猛攻效果','onslaughtEffectPct');
rule('#% increased Armour and Evasion Rating during Onslaught','猛攻期间护甲与闪避值',['onslaughtArmourPct','onslaughtEvasionPct']);
rule('#% chance to gain Onslaught for 4 seconds on Kill','击杀获得 4 秒猛攻的几率','onslaughtOnKillChance');
rule('#% reduced Elemental Ailment Duration on you','自身元素异常持续时间','elementalAilmentDurationTakenPct',undefined,-1);
rule('#% reduced Elemental Ailment Duration on you while holding a Shield','持盾时自身元素异常持续时间','elementalAilmentDurationTakenPct',shield,-1);
rule('#% reduced Duration of Ailments on You','自身异常持续时间','ailmentDurationTakenPct',undefined,-1);
rule('#% reduced Ignite Duration on you','自身点燃持续时间','igniteDurationTakenPct',undefined,-1);
rule('#% reduced Freeze Duration on you','自身冰冻持续时间','freezeDurationTakenPct',undefined,-1);
rule('#% reduced Effect of Chill and Shock on you','自身冰缓与感电效果',['chillEffectTakenPct','shockEffectTakenPct'],undefined,-1);
rule('#% reduced Effect of Chill on you','自身冰缓效果','chillEffectTakenPct',undefined,-1);
rule('#% reduced Effect of Shock on you','自身感电效果','shockEffectTakenPct',undefined,-1);
rule('You take #% reduced Extra Damage from Critical Strikes','受到的暴击额外伤害降低','reducedExtraCritDamageTaken');
rule('Guard Skills have #% increased Cooldown Recovery Rate','守护技能冷却恢复速度','guardCooldownRecovery');
rule('Guard Skills have #% increased Duration','守护技能持续时间','guardDurationPct');
rule('+#% chance to Suppress Spell Damage','法术压制几率','suppression');
rule('Prevent +#% of Suppressed Spell Damage','压制法术伤害时额外阻止伤害','suppressedDamagePrevented');
rule('Recover # Energy Shield when you Suppress Spell Damage','压制法术伤害时回复能量护盾','esOnSuppress');
rule('Recover # Energy Shield when you Block Spell Damage','格挡法术伤害时回复能量护盾','esOnSpellBlock');
rule('Life Flasks gain # Charges when you Suppress Spell Damage','压制法术伤害时生命药剂获得充能','lifeFlaskChargesOnSuppress');
rule('Life Flasks gain a Charge when you hit an Enemy, no more than once each second','命中敌人时生命药剂获得充能','lifeFlaskChargeOnHit');
rule('#% reduced Skill Effect Duration','技能效果持续时间','skillDurationPct',undefined,-1);
rule('#% reduced Enemy Stun Threshold','敌人晕眩门槛降低','stunThresholdReduction');
rule('Attacks have #% chance to cause Bleeding','攻击流血几率','bleedChance',attack);
rule('Attacks have #% chance to Ignite','攻击点燃几率','igniteChance',attack);
rule('#% chance to Ignite','点燃几率','igniteChance');
rule('#% chance to Freeze','冻结几率','freezeChance');
rule('#% chance to Shock','感电几率','shockChance');
rule('#% chance to Freeze, Shock and Ignite','冻结、感电与点燃几率',['freezeChance','shockChance','igniteChance']);
rule('#% chance to Avoid being Stunned','避免晕眩几率','stunAvoidance');
rule('#% chance to Aggravate Bleeding on targets you Critically Strike with Attacks','攻击暴击时加剧流血几率','aggravateBleedChance',attack);
rule('#% chance to Aggravate Bleeding on targets you Hit with Attacks','攻击命中时加剧流血几率','aggravateBleedOnHitChance',attack);
rule('#% of Attack Damage Leeched as Life','攻击伤害偷取生命','lifeLeech',attack);
rule('#% of Attack Damage Leeched as Mana','攻击伤害偷取魔力','manaLeech',attack);
rule('#% of Spell Damage Leeched as Energy Shield','法术伤害偷取能量护盾','spellEnergyShieldLeech',spell);
rule('#% of Physical Attack Damage Leeched as Life','物理攻击伤害偷取生命','physicalLifeLeech',attack);
rule('#% of Physical Attack Damage Leeched as Mana','物理攻击伤害偷取魔力','physicalManaLeech',attack);
rule('Attack Damage Penetrates #% of Enemy Elemental Resistances','攻击伤害穿透元素抗性','elementalPenetration',attack);
rule('#% chance to Poison on Hit','命中中毒几率','poisonChance');
rule('#% chance to Poison on Hit with Attacks','攻击命中中毒几率','poisonChance',attack);
rule('#% chance to Poison on Hit with Spell Damage','法术命中中毒几率','poisonChance',spell);
rule('Projectile Attack Skills have #% increased Critical Strike Chance','投射物攻击暴击率提高','critChancePct',projectile);
rule('#% reduced Projectile Speed','投射物速度','projectileSpeedPct',undefined,-1);
rule('Attacks fire an additional Projectile','投射物攻击额外发射投射物','additionalProjectiles',projectile);
rule('Bow Attacks fire an additional Arrow','弓攻击额外发射箭矢','additionalArrows',{...projectile,weapons:['bow']});
rule('+# to Level of all Curse Skill Gems','所有诅咒技能石等级','allCurseSkillGemLevel');
rule('Hits have #% chance to ignore Enemy Physical Damage Reduction','击中时无视敌人物理减伤几率','ignorePhysicalReductionChance');
rule('Marked Enemy grants #% increased Flask Charges to you','击杀印记敌人时药剂充能获取量','markedFlaskChargeGainPct');
rule('Marked Enemy takes #% increased Damage','印记敌人受到的伤害','markedDamageTakenPct');
rule('Marked Enemy has #% reduced Accuracy Rating','印记敌人命中率降低','markedAccuracyReduction');
rule('Culling Strike against Marked Enemy','对印记敌人的终结阈值','markedCullingStrike',undefined,.1);
rule('Projectile Attack Skills have +#% to Critical Strike Multiplier','投射物攻击暴击伤害倍率','critMulti',projectile);
rule('#% increased Damage Over Time with Bow Skills','弓技能持续伤害','dotPct',{...attack,weapons:['bow']});
rule('Melee Skills have #% increased Area of Effect','近战技能范围','areaOfEffectPct',melee);
rule('Spell Skills have #% increased Area of Effect','法术技能范围','areaOfEffectPct',spell);
rule('#% chance to Impale Enemies on Hit with Attacks','攻击命中穿刺几率','impaleChance',attack);
rule('#% chance to Impale Enemies on Hit with Two Handed Weapons','双手武器命中穿刺几率','impaleChance',{...attack,twoHanded:true});
rule('#% increased Effect of Impales you inflict with Two Handed Weapons','双手武器穿刺效果','impaleEffect',{...attack,twoHanded:true});
rule('#% increased Effect of Impales you inflict with Two Handed Weapons on Non-Impaled Enemies','对未穿刺目标施加的双手武器穿刺效果','impaleEffectNonImpaled',{...attack,twoHanded:true});
rule('Impales you inflict last # additional Hit','穿刺持续命中次数','impaleExtraHits');

for (const [pattern,label,field,recent] of [
  ['Regenerate #% of Life per second if you have Stunned an Enemy Recently','晕眩敌人后每秒回复最大生命','lifeRegenPct','stunEnemy'],
  ['#% increased Area of Effect if you have Stunned an Enemy Recently','晕眩敌人后作用范围','areaOfEffectPct','stunEnemy'],
  ["Tinctures applied to you have #% increased Effect if you've used a Life Flask Recently",'使用生命药剂后酊剂效果','tinctureEffectPct','lifeFlask'],
  ["Minions deal #% increased Damage if you've used a Minion Skill Recently",'使用召唤技能后召唤物伤害','minionPct','minionSkill'],
  ["#% increased Flask Charges gained if you've dealt a Critical Strike Recently",'暴击后药剂充能获取量','flaskChargeGainPct','crit'],
  ["#% increased Attack Speed if you've cast a Mark Spell Recently",'施放印记法术后攻击速度','attackSpeed','markCast'],
  ["#% increased Movement Speed if you've cast a Mark Spell Recently",'施放印记法术后移动速度','movementSpeed','markCast'],
  ["+#% Chance to Block Attack Damage if you've dealt a Critical Strike Recently",'暴击后攻击格挡率','block','crit'],
  ["+# Armour if you've Blocked Recently",'格挡后护甲','armor','block'],
  ["#% chance to Block Attack Damage if you've used a Retaliation Skill Recently",'使用反击技能后攻击格挡率','block','retaliation'],
  ["#% chance to Block Spell Damage if you've used a Retaliation Skill Recently",'使用反击技能后法术格挡率','spellBlock','retaliation'],
  ['#% increased Armour if you have been Hit Recently','被命中后护甲','armorPct','hitTaken'],
  ["+#% chance to Suppress Spell Damage if you've Hit an Enemy Recently",'命中敌人后法术压制几率','suppression','hitEnemy'],
  ['#% increased Damage if you have Shocked an Enemy Recently','使敌人感电后伤害','damagePct','shockEnemy'],
  ["#% increased Area of Effect if you've Killed Recently",'击杀后作用范围','areaOfEffectPct','kill'],
]) rule(pattern,`过去 4 秒内${label}`,field,{recent});
rule("#% increased Evasion Rating if you haven't been Hit Recently",'过去 4 秒未被命中时闪避值','evasionRatingPct',{recent:'hitTaken',negateRecent:true});
rule("Regenerate #% of Life per Second if you've used a Life Flask in the past 10 seconds",'过去 10 秒内使用过生命药剂时每秒回复最大生命','lifeRegenPct',{recent:'lifeFlask',recentSeconds:10});

const meleeWeapons = ['sword','axe','mace','sceptre','dagger','claw','staff'];
const weaponAttack = {...attack,weapons:[...meleeWeapons,'bow','wand']};
rule('Damage with Weapons Penetrates #% Elemental Resistances','武器攻击穿透元素抗性','elementalPenetration',weaponAttack);
for (const [type,label] of [['Fire','火焰'],['Cold','冰霜'],['Lightning','闪电'],['Chaos','混沌']]) {
  const penetration = `${type.toLowerCase()}Penetration`;
  rule(`Gain #% of Physical Damage as Extra ${type} Damage`,`物理伤害额外附加${label}`,`extraPhys${type}`);
  rule(`Damage Penetrates #% ${type} Resistance`,`穿透${label}抗性`,penetration);
  rule(`Damage with Weapons Penetrates #% ${type} Resistance`,`武器攻击穿透${label}抗性`,penetration,weaponAttack);
  rule(`#% increased Cast Speed with ${type} Skills`,`${label}技能施法速度`,'castSpeed',{tags:['法术',label]});
  rule(`+#% to Critical Strike Multiplier with ${type} Skills`,`${label}技能暴击伤害倍率`,'critMulti',{tags:[label]});
}
for (const [plural,singular,label,weapons,twoHanded] of [
  ['Bows','Bow','弓',['bow']], ['Axes','Axe','斧',['axe']], ['Swords','Sword','剑',['sword']],
  ['Wands','Wand','魔杖',['wand']], ['Staves','Staff','长杖',['staff']],
  ['Claws','Claw','爪',['claw']], ['Daggers','Dagger','匕首',['dagger']],
  ['Maces or Sceptres','Mace or Sceptre','锤或权杖',['mace','sceptre']],
  ['Axes or Swords','Axe or Sword','斧或剑',['axe','sword']],
  ['Maces, Sceptres or Staves','Mace, Sceptre or Staff','锤、权杖或长杖',['mace','sceptre','staff']],
  ['Claws or Daggers','Claw or Dagger','爪或匕首',['claw','dagger']],
  ['One Handed Melee Weapons',null,'单手近战武器',meleeWeapons,false],
  ['One Handed Weapons',null,'单手武器',undefined,false],
  ['Two Handed Melee Weapons',null,'双手近战武器',meleeWeapons,true],
  ['Two Handed Weapons',null,'双手武器',undefined,true],
  ['Melee Weapons',null,'近战武器',meleeWeapons],
]) {
  const using = {...attack};
  if (weapons) using.weapons = weapons;
  if (twoHanded !== undefined) using.twoHanded = twoHanded;
  for (const [phrase,name,key] of [
    ['Attack Speed','攻击速度','attackSpeed'], ['Critical Strike Chance','攻击暴击率提高','critChancePct'],
    ['Damage','攻击伤害','attackPct'], ['Physical Damage','物理伤害','physicalAttackPct'],
    ['Elemental Damage','元素伤害','elementalAttackPct'], ['Accuracy Rating','命中值','accuracyPct'],
  ]) rule(`#% increased ${phrase} with ${plural}`,label+name,key,using);
  rule(`+# to Accuracy Rating with ${plural}`,label+'命中值','accuracy',using);
  rule(`+#% to Critical Strike Multiplier with ${plural}`,label+'攻击暴击伤害倍率','critMulti',using);
  rule(`#% reduced Enemy Stun Threshold with ${plural}`,label+'降低晕眩门槛','stunThresholdReduction',using);
  rule(`#% increased Stun Duration with ${plural} on Enemies`,label+'造成晕眩时间','stunDuration',using);
  const subject = singular ? `${singular} Attacks` : `Attacks with ${plural}`;
  rule(`${subject} deal #% increased Damage with Ailments`,label+'攻击异常伤害',ailments,using);
  rule(`${subject} deal #% increased Damage with Hits and Ailments`,label+'攻击直击与异常伤害',['attackPct',...ailments],using);
}

for (const [phrase, label, condition] of [
  ['while holding a Shield','持盾时',shield], ['while wielding a Staff','持长杖时',{weapons:['staff']}],
  ['while wielding a Wand','持魔杖时',{weapons:['wand']}], ['while Dual Wielding','双持时',dualWield],
]) {
  rule(`+#% Chance to Block Attack Damage ${phrase}`,label+'攻击格挡率','block',condition);
  rule(`+#% Chance to Block Spell Damage ${phrase}`,label+'法术格挡率','spellBlock',condition);
  rule(`+#% to Critical Strike Multiplier ${phrase}`,label+'暴击伤害倍率','critMulti',condition);
  rule(`#% increased Critical Strike Chance ${phrase}`,label+'暴击率提高','critChancePct',condition);
  rule(`#% increased Attack Speed ${phrase}`,label+'攻击速度','attackSpeed',condition);
  rule(`#% increased Cast Speed ${phrase}`,label+'施法速度','castSpeed',condition);
  rule(`#% increased Spell Damage ${phrase}`,label+'法术伤害','spellDamagePct',condition);
  rule(`#% increased Damage ${phrase}`,label+'伤害','damagePct',condition);
}
rule('+#% Chance to Block Spell Damage','法术格挡率','spellBlock');
rule('#% Chance to Block Spell Damage','法术格挡率','spellBlock');
rule('+#% Chance to Block Attack Damage','攻击格挡率','block');
rule('+#% Chance to Block Attack Damage while Dual Wielding or holding a Shield','双持或持盾时攻击格挡率','block',{dualWieldOrShield:true});
rule('#% increased Accuracy Rating while Dual Wielding','双持时命中值','accuracyPct',dualWield);
rule('#% increased Movement Speed while Dual Wielding','双持时移动速度','movementSpeed',dualWield);
rule('#% increased Attack Critical Strike Chance while Dual Wielding','双持时攻击暴击率提高','critChancePct',{...dualWield,...attack});
rule('#% increased Attack Damage with Main Hand while Dual Wielding','双持时主手攻击伤害','mainHandAttackPct',{...dualWield,...attack});
rule('#% increased Attack Speed with Off Hand while Dual Wielding','双持时副手攻击速度','offHandAttackSpeed',{...dualWield,...attack});
rule('+#% to Attack Critical Strike Multiplier while Dual Wielding','双持时攻击暴击伤害倍率','critMulti',{...dualWield,...attack});
rule('Attack Skills deal #% increased Damage while Dual Wielding','双持时攻击伤害','attackPct',dualWield);
rule('Attack Skills deal #% increased Damage with Ailments while Dual Wielding','双持时攻击异常伤害',ailments,{...dualWield,...attack});
rule('+#% chance to Block Spell Damage while holding a Staff or Shield','持长杖或盾牌时法术格挡率','spellBlock',{staffOrShield:true});
rule('+#% Elemental Resistances while holding a Shield','持盾时元素抗性','resistance',shield);
rule('Attack Skills deal #% increased Damage while holding a Shield','持盾时攻击伤害','attackPct',shield);
rule('#% increased Physical Attack Damage while holding a Shield','持盾时攻击物理伤害','physicalAttackPct',{...shield,...attack});
rule('Attack Skills deal #% increased Damage with Ailments while holding a Shield','持盾时攻击异常伤害',ailments,{...shield,...attack});

rule('#% chance to gain an Endurance Charge on Kill while holding a Shield','持盾时击杀获得耐力球几率','enduranceChargeOnKill',shield);
rule('#% chance to gain a Power, Frenzy or Endurance Charge on Kill','击杀随机获得一种球的几率','randomChargeOnKillChance');
rule('#% chance to gain an Endurance Charge on Melee Critical Strike','近战暴击时获得耐力球几率','enduranceChargeOnCrit',melee);
rule('#% chance to gain a Power Charge when you Stun with Melee Damage','近战晕眩敌人时获得暴击球几率','powerChargeOnMeleeStun');
rule('#% chance to gain an Endurance Charge when you are Hit','受到击中时获得耐力球几率','enduranceChargeOnHit');
rule('#% chance to gain a Frenzy Charge when you Block','格挡时获得狂怒球几率','frenzyChargeOnBlock');
rule('#% chance to gain a Power Charge when you Block','格挡时获得暴击球几率','powerChargeOnBlock');
rule('#% chance to gain an Endurance Charge when you Block','格挡时获得耐力球几率','enduranceChargeOnBlock');
rule('#% chance to gain a Frenzy Charge when you Block Attack Damage','格挡攻击伤害时获得狂怒球几率','frenzyChargeOnBlockAttack');
rule('#% chance to gain a Power Charge when you Block Spell Damage','格挡法术伤害时获得暴击球几率','powerChargeOnBlockSpell');
for (const [type,label] of [['Power','暴击球'],['Frenzy','狂怒球'],['Endurance','耐力球']]) {
  const article = type === 'Endurance' ? 'an' : 'a';
  rule(`#% chance to gain ${article} ${type} Charge on Kill`,`击杀获得${label}几率`,`${type.toLowerCase()}ChargeOnKill`);
  rule(`+# to Maximum ${type} Charges`,`${label}数量上限`,`max${type}Charges`);
  rule(`+# to Minimum ${type} Charges`,`${label}最低数量`,`min${type}Charges`);
  rule(`#% increased ${type} Charge Duration`,`${label}持续时间`,`${type.toLowerCase()}ChargeDurationPct`);
  rule(`#% increased Damage per ${type} Charge`,`每颗${label}增加伤害`,'damagePct',{perCharge:type.toLowerCase()});
  rule(`#% increased Area of Effect per ${type} Charge`,`每颗${label}增加作用范围`,'areaOfEffectPct',{perCharge:type.toLowerCase()});
}
const power = {perCharge:'power'};
const frenzy = {perCharge:'frenzy'};
const endurance = {perCharge:'endurance'};
rule('#% increased Mana Regeneration Rate per Power Charge','每颗暴击球增加魔力回复速度','manaRegenPct',power);
rule('#% increased Critical Strike Chance per Power Charge','每颗暴击球提高暴击率','critChancePct',power);
rule('#% increased Spell Damage per Power Charge','每颗暴击球增加法术伤害','spellDamagePct',power);
rule('+#% to Critical Strike Multiplier per Power Charge','每颗暴击球增加暴击伤害倍率','critMulti',power);
rule('#% increased Wand Damage per Power Charge','每颗暴击球增加魔杖攻击伤害','attackPct',{...power,...attack,weapons:['wand']});
rule('#% increased Evasion Rating per Frenzy Charge','每颗狂怒球增加闪避值','evasionRatingPct',frenzy);
rule('#% increased Movement Speed per Frenzy Charge','每颗狂怒球增加移动速度','movementSpeed',frenzy);
rule('#% increased Attack Speed per Frenzy Charge','每颗狂怒球增加攻击速度','attackSpeed',frenzy);
rule('#% increased Armour per Endurance Charge','每颗耐力球增加护甲','armorPct',endurance);
rule('Regenerate #% of Life per second per Endurance Charge','每颗耐力球每秒回复最大生命','lifeRegenPct',endurance);
rule('#% increased Stun Duration on Enemies per Endurance Charge','每颗耐力球延长敌人晕眩时间','stunDuration',endurance);

// Cluster-jewel notable/enchant lines (also valid on the tree). Only lines
// with a real engine channel are mapped; conditional lines carry their
// condition so they never become unconditional bonuses.
rule('#% increased Attack Damage while holding a Shield','持盾时攻击伤害','attackPct',shield);
rule('#% increased Movement Speed while holding a Shield','持盾时移动速度','movementSpeed',shield);
rule('#% increased Attack Damage while Dual Wielding','双持时攻击伤害','attackPct',dualWield);
rule('#% reduced Elemental Damage','元素伤害','elementalDamagePct',undefined,-1);
rule('#% increased Burning Damage','燃烧伤害','fireDotPct');
rule('#% increased Chaos Damage over Time','混沌持续伤害','chaosDotPct');
rule('#% increased Physical Damage over Time','物理持续伤害','physicalDotPct');
rule('#% increased Cold Damage over Time','冰霜持续伤害','coldDotPct');
// Fire's ailment in this engine is ignite; its duration channel is igniteDurationPct.
rule('#% increased Duration of Fire Ailments','火焰异常状态持续时间','igniteDurationPct');
// Same field set pob-mods folds this line into (non-damaging expiry plus
// each damaging ailment's own duration channel).
rule('#% increased Duration of Ailments on Enemies','对敌异常状态持续时间',
  ['ailmentDurationPct','igniteDurationPct','poisonDurationPct','bleedDurationPct']);
rule('#% increased Damage with Ailments','异常伤害',ailments);
rule('#% chance to Blind Enemies on Hit','命中致盲几率','blindChance');
rule('Gain #% of Wand Physical Damage as Extra Chaos Damage','魔杖攻击物理伤害额外附加混沌','extraPhysChaos',{...attack,weapons:['wand']});
rule('#% of Wand Physical Damage converted to Lightning Damage','魔杖物理伤害转化为闪电伤害','physToLightning',{...attack,weapons:['wand']});
rule('#% of Elemental Damage Leeched as Life','元素伤害偷取生命',['fireLifeLeech','coldLifeLeech','lightningLifeLeech']);
rule('#% of Lightning Damage Leeched as Energy Shield','闪电伤害偷取能量护盾','lightningEnergyShieldLeech');
rule('#% of Fire Damage Leeched as Life','火焰伤害偷取生命','fireLifeLeech');
// manaRegenFraction is the engine's "% of maximum Mana regenerated per
// second" channel (manaRegen = maxMana * (.022 + manaRegenFraction) + ...).
rule('Regenerate #% of Mana per second','每秒回复最大魔力','manaRegenFraction');
rule('#% increased Life and Mana Recovery from Flasks','药剂生命与魔力回复量',['flaskPct','flaskManaRecoveryPct']);
// Player taunt in this game only comes from warcries, so the warcry-taunt
// damage-taken channel is the exact channel for taunted-by-you lines.
rule('Enemies Taunted by you take #% increased Damage','被你嘲讽的敌人承受伤害','warcryTauntDamageTaken');
// The idle character stays stationary throughout combat (see the other
// stationary rules above), so stationary regen is unconditional here.
rule('Regenerate #% of Life per second while stationary','静止时每秒回复最大生命','lifeRegenPct');
rule('#% increased Damage while Leeching','偷取期间伤害','damagePct',{combat:'leeching'});
rule('#% increased Attack Speed while Leeching','偷取期间攻击速度','attackSpeed',{combat:'leeching'});
rule('Gain # Rage on Hit with Axes or Swords','斧或剑命中获得怒火','rageOnAttackHit',{...attack,weapons:['axe','sword']});
rule('#% chance to Impale Enemies on Hit with Axes or Swords','斧或剑命中穿刺几率','impaleChance',{...attack,weapons:['axe','sword']});
rule('+#% to Physical Damage over Time Multiplier while wielding an Axe or Sword','持斧或剑时物理持续伤害加成','physicalDotMultiplier',{weapons:['axe','sword']});
rule('+#% to Damage over Time Multiplier for Poison while wielding a Claw or Dagger','持爪或匕首时中毒持续伤害加成','poisonDotMultiplier',{weapons:['claw','dagger']});
rule('#% chance to deal Double Damage while wielding a Mace, Sceptre or Staff','持锤、权杖或长杖时双倍伤害几率','doubleDamageChance',{weapons:['mace','sceptre','staff']});
rule('Attack Skills fire an additional Projectile while wielding a Claw or Dagger','持爪或匕首时攻击技能额外发射投射物','additionalProjectiles',{...projectile,weapons:['claw','dagger']});
// projectileAttackPct is folded into attackPct for projectile attacks by
// applyPobModConditions; the weapon condition gates when it is present.
rule('#% increased Projectile Attack Damage with Claws or Daggers','爪或匕首投射物攻击伤害','projectileAttackPct',{weapons:['claw','dagger']});
rule('Bow Skills have +#% to Damage over Time Multiplier','弓技能持续伤害加成','dotMultiplier',{...attack,weapons:['bow']});
rule('Bow Skills have #% increased Skill Effect Duration','弓技能效果持续时间','skillDurationPct',{...attack,weapons:['bow']});
rule('#% increased Duration of Ailments inflicted while wielding a Bow','持弓时施加的异常状态持续时间',
  ['ailmentDurationPct','igniteDurationPct','poisonDurationPct','bleedDurationPct'],{weapons:['bow']});
rule('Bow Skills have #% increased Area of Effect','弓技能作用范围','areaOfEffectPct',{...attack,weapons:['bow']});
rule('#% increased Area Damage while wielding a Two Handed Melee Weapon','持双手近战武器时范围伤害','areaPct',{...attack,weapons:meleeWeapons,twoHanded:true});
rule('#% increased Area of Effect while wielding a Two Handed Melee Weapon','持双手近战武器时作用范围','areaOfEffectPct',{...attack,weapons:meleeWeapons,twoHanded:true});
rule("#% increased Damage with Wands if you've dealt a Critical Strike Recently",'暴击后魔杖攻击伤害','attackPct',{...attack,weapons:['wand'],recent:'crit'});
rule("#% increased Area of Effect if you've Stunned an Enemy with a Two Handed Melee Weapon Recently",'双手近战武器晕眩敌人后作用范围','areaOfEffectPct',{weapons:meleeWeapons,twoHanded:true,recent:'stunEnemy'});
rule("#% chance to deal Double Damage if you've dealt a Critical Strike with a Two Handed Melee Weapon Recently",'双手近战武器暴击后双倍伤害几率','doubleDamageChance',{weapons:meleeWeapons,twoHanded:true,recent:'crit'});
rule('#% chance to gain a Frenzy Charge on Kill while Dual Wielding','双持时击杀获得狂怒球几率','frenzyChargeOnKill',dualWield);
rule('#% increased Attack Damage when on Full Life','满血时攻击伤害','attackPct',{combat:'playerFullLife'});

export function translatePassive(node) {
  const core = node.isKeystone && keystones[node.name];
  if (core) {
    const [name,effect,description] = core;
    return {name,effect,description,stats:{}};
  }
  const stats = {};
  const conditions = [];
  const labels = [];
  const descriptions = [];
  const unsupported = [];
  for (const source of node.stats) {
    const line = source.trim().toLowerCase();
    const intimidateProc = line.match(/^(\d+(?:\.\d+)?)% chance to intimidate enemies for (\d+(?:\.\d+)?) seconds on hit with attacks$/);
    if (intimidateProc) {
      const chance = Number(intimidateProc[1]) / 100;
      const duration = Number(intimidateProc[2]);
      conditions.push({tags:['攻击'],stats:{intimidateChance:chance}});
      labels.push('攻击命中威吓几率');
      descriptions.push(`攻击命中时有 ${chance * 100}% 几率威吓敌人 ${duration} 秒`);
      continue;
    }
    const lifeOnHitProc = line.match(/^(\d+(?:\.\d+)?)% chance to gain (\d+(?:\.\d+)?) life on hit with attacks$/);
    if (lifeOnHitProc) {
      const chance = Number(lifeOnHitProc[1]) / 100;
      const amount = Number(lifeOnHitProc[2]);
      conditions.push({tags:['攻击'],stats:{lifeOnHitChance:chance,lifeOnHitAmount:amount}});
      labels.push('攻击命中回复生命');
      descriptions.push(`攻击命中时有 ${chance * 100}% 几率回复 ${amount} 生命`);
      continue;
    }
    const pattern = line.replace(/\d+(?:\.\d+)?/,'#');
    const entry = dictionary.get(pattern);
    if (!entry) {
      unsupported.push(source);
      continue;
    }
    const {label,fields,condition,sign} = entry;
    const amount = pattern.includes('#') ? Number(line.match(/\d+(?:\.\d+)?/)[0]) * sign : sign;
    const percent = pattern.includes('#%');
    const value = percent ? amount / 100 : amount;
    const target = condition ? {} : stats;
    for (const field of fields) target[field] = (target[field] || 0) + value;
    if (condition) conditions.push({...condition,stats:target});
    labels.push(label);
    const fixedRatio = !pattern.includes('#') && value > 0 && value < 1;
    descriptions.push(`${label} ${amount > 0 ? '+' : ''}${fixedRatio ? value * 100 : amount}${percent || fixedRatio ? '%' : ''}`);
  }
  const reminders = (node.reminderText || []).map(text => text.replace(/^\(|\)$/g, '').trim());
  if (reminders.some(text => /^intimidated enemies take 10% increased attack damage$/i.test(text))) {
    descriptions.push('被威吓的敌人承受攻击伤害提高 10%');
  }
  const blindReminder = reminders.some(text => /^being blinded causes 20% less accuracy rating and evasion rating, for 4 seconds$/i.test(text));
  if (blindReminder) descriptions.push('致盲基础持续 4 秒，使敌人命中值与闪避值降低 20%');
  const name = localizedNames[node.name] ?? (labels.length ? labels.join('与') : node.name);
  const result = {name,stats,description:descriptions.join('，') || '仅供路径连接。'};
  if (conditions.length) result.conditions = conditions;
  if (unsupported.length) result.unsupported = unsupported;
  if (blindReminder || node.stats.some(source => /\bblinded?\b/i.test(source))) {
    result.limitations = ['致盲使敌人命中值降低 20% 的部分暂未接入：当前战斗没有独立敌人命中值，也没有依据敌人命中值结算玩家闪避的命中判定。'];
  }
  return result;
}

// 3.20+ 新增掉落物剔除名单（用户定版 2026-12-27：只玩到 PoE 3.19，
// 掉落全按 3.19 口径；AGENTS.md 硬规则）。只封获取入口（掉落/远古石/
// 机会石/王座兑换/商店/开局），已有存档里已掉的装备不强制删除，
// 数据与系统代码保留。
//
// 来源：PoE Wiki《Timeline of unique items》《Timeline of skill gems》
// 《Timeline of support gems》各版本新增名单（2026-12-27 查证；Cargo
// API 当时 403，走时间线页）。Cane of Kulemak 时间线在 3.14 与 3.26
// 各出现一次（3.26 为改版），引入版本是 3.14，不剔。Convocation
// 时间线列在 3.24（改版），原版早已存在，不剔。变体宝石（3.23
// transfigured、3.26 Trarthus 等 alt-x/alt-y）已由掉落/商店池的
// alt 规则排除，不在此重复列。
// 通货/基底/地图逐类核过：现有通货最晚为古灵通货（3.17）与污秽
// 通货（3.16）、基底无 3.20+ 新增（酊剂基底随酊剂整类封入口）、
// 地图为本作区域布局，无 3.20+ 新增项，故无剔除条目。
// 酊剂整类 3.23 才有：掉落入口在 engine 封死，系统代码保留。

// 3.20+ 新增传奇物品（装备/珠宝/药剂共用，按英文名判定）
export const POST_319_UNIQUE_ITEMS = [
  {name: "Original Sin", version: '3.20.0'},
  {name: "The Broken Censer", version: '3.20.0'},
  {name: "The First Crest", version: '3.20.0'},
  {name: "The Gilded Chalice", version: '3.20.0'},
  {name: "The Hour of Divinity", version: '3.20.0'},
  {name: "The Night Lamp", version: '3.20.0'},
  {name: "The Original Scripture", version: '3.20.0'},
  {name: "The Second Sacrament", version: '3.20.0'},
  {name: "Anathema", version: '3.20.0'},
  {name: "Annihilation's Approach", version: '3.20.0'},
  {name: "Dawnstrider", version: '3.20.0'},
  {name: "Doedre's Tongue", version: '3.20.0'},
  {name: "Echoforge", version: '3.20.0'},
  {name: "Entropic Devastation", version: '3.20.0'},
  {name: "Eternal Damnation", version: '3.20.0'},
  {name: "Firesong", version: '3.20.0'},
  {name: "Immutable Force", version: '3.20.0'},
  {name: "Nimis", version: '3.20.0'},
  {name: "Oriath's End", version: '3.20.0'},
  {name: "Progenesis", version: '3.20.0'},
  {name: "Rational Doctrine", version: '3.20.0'},
  {name: "Sandstorm Visage", version: '3.20.0'},
  {name: "Stormshroud", version: '3.20.0'},
  {name: "The Balance of Terror", version: '3.20.0'},
  {name: "The Winds of Fate", version: '3.20.0'},
  {name: "Wilma's Requital", version: '3.20.0'},
  {name: "Witchbane", version: '3.20.0'},
  {name: "Ancestral Vision", version: '3.21.0'},
  {name: "Blood Price", version: '3.21.0'},
  {name: "Bloodnotch", version: '3.21.0'},
  {name: "Bloodsoaked Medallion", version: '3.21.0'},
  {name: "Ceinture of Benevolence", version: '3.21.0'},
  {name: "Chain of Endurance", version: '3.21.0'},
  {name: "El'Abin's Visage", version: '3.21.0'},
  {name: "Orbala's Stand", version: '3.21.0'},
  {name: "Shroud of the Lightless", version: '3.21.0'},
  {name: "Soulbound", version: '3.21.0'},
  {name: "Stormseeker", version: '3.21.0'},
  {name: "Tainted Pact", version: '3.21.0'},
  {name: "Tanu Ahi", version: '3.21.0'},
  {name: "The Fourth Vow", version: '3.21.0'},
  {name: "The Geomantic Gyre", version: '3.21.0'},
  {name: "The Redblade", version: '3.21.0'},
  {name: "Widowhail", version: '3.21.0'},
  {name: "Ahuana's Bite", version: '3.22.0'},
  {name: "Akoya's Gaze", version: '3.22.0'},
  {name: "Bound Fate", version: '3.22.0'},
  {name: "Defiance of Destiny", version: '3.22.0'},
  {name: "Honoured Alliance", version: '3.22.0'},
  {name: "Ikiaho's Promise", version: '3.22.0'},
  {name: "Kahuturoa's Certainty", version: '3.22.0'},
  {name: "Kaom's Binding", version: '3.22.0'},
  {name: "Kiloava's Bluster", version: '3.22.0'},
  {name: "Maata's Teaching", version: '3.22.0'},
  {name: "Rakiata's Dance", version: '3.22.0'},
  {name: "Replica Dragonfang's Flight", version: '3.22.0'},
  {name: "Tawhanuku's Timing", version: '3.22.0'},
  {name: "The Blood of Innocence", version: '3.22.0'},
  {name: "The Chains of Castigation", version: '3.22.0'},
  {name: "The Power and the Promise", version: '3.22.0'},
  {name: "Utula's Hunger", version: '3.22.0'},
  {name: "Warrior's Tale", version: '3.22.0'},
  {name: "Gamblesprint", version: '3.23.0'},
  {name: "Ixchel's Temptation", version: '3.23.0'},
  {name: "Nametaker", version: '3.23.0'},
  {name: "Pragmatism", version: '3.23.0'},
  {name: "Replica Badge of the Brotherhood", version: '3.23.0'},
  {name: "Replica Covenant", version: '3.23.0'},
  {name: "Replica Fragility", version: '3.23.0'},
  {name: "Replica Heatshiver", version: '3.23.0'},
  {name: "Replica Hinekora's Sight", version: '3.23.0'},
  {name: "Replica Hyrri's Ire", version: '3.23.0'},
  {name: "Replica Pacifism", version: '3.23.0'},
  {name: "Replica Powerlessness", version: '3.23.0'},
  {name: "Replica Witchfire Brew", version: '3.23.0'},
  {name: "That Which Was Taken", version: '3.23.0'},
  {name: "The Adorned", version: '3.23.0'},
  {name: "The Burden of Shadows", version: '3.23.0'},
  {name: "The Flawed Refuge", version: '3.23.0'},
  {name: "The Trickster's Smile", version: '3.23.0'},
  {name: "The Untouched Soul", version: '3.23.0'},
  {name: "Circle of Ambition", version: '3.24.0'},
  {name: "Curio of Absorption", version: '3.24.0'},
  {name: "Curio of Consumption", version: '3.24.0'},
  {name: "Curio of Decay", version: '3.24.0'},
  {name: "Curio of Potential", version: '3.24.0'},
  {name: "Grace of the Goddess", version: '3.24.0'},
  {name: "Grattus Signet", version: '3.24.0'},
  {name: "Nevalius Inheritance", version: '3.24.0'},
  {name: "Ravenous Passion", version: '3.24.0'},
  {name: "Storm's Gift", version: '3.24.0'},
  {name: "The Apostate", version: '3.24.0'},
  {name: "The Celestial Brace", version: '3.24.0'},
  {name: "The Devourer of Minds", version: '3.24.0'},
  {name: "The Hand of Phrecia", version: '3.24.0'},
  {name: "The Perandus Pact", version: '3.24.0'},
  {name: "The Tempest Rising", version: '3.24.0'},
  {name: "The Tides of Time", version: '3.24.0'},
  {name: "The Utmost", version: '3.24.0'},
  {name: "Veruso's Ambition", version: '3.24.0'},
  {name: "Admiral's Arrogance", version: '3.25.0'},
  {name: "Grasping Nightshade", version: '3.25.0'},
  {name: "Kaom's Command", version: '3.25.0'},
  {name: "Mightblood Ire", version: '3.25.0'},
  {name: "Sap of the Seasons", version: '3.25.0'},
  {name: "Serle's Masterwork", version: '3.25.0'},
  {name: "Svalinn", version: '3.25.0'},
  {name: "Tawhoa's Felling", version: '3.25.0'},
  {name: "The Battle Within", version: '3.25.0'},
  {name: "The Hateful Accuser", version: '3.25.0'},
  {name: "The Light of Meaning", version: '3.25.0'},
  {name: "The Living Blade", version: '3.25.0'},
  {name: "The Queller of Minds", version: '3.25.0'},
  {name: "The Selfish Shepherd", version: '3.25.0'},
  {name: "Wildfire Phloem", version: '3.25.0'},
  {name: "Ynda's Stand", version: '3.25.0'},
  {name: "Azadi Crest", version: '3.26.0'},
  {name: "Betrayal's Sting", version: '3.26.0'},
  {name: "Binds of Bloody Vengeance", version: '3.26.0'},
  {name: "Bound By Destiny", version: '3.26.0'},
  {name: "Cadigan's Authority", version: '3.26.0'},
  {name: "Coiling Whisper", version: '3.26.0'},
  {name: "Enmity's Embrace", version: '3.26.0'},
  {name: "Hand of Heresy", version: '3.26.0'},
  {name: "Howlcrack", version: '3.26.0'},
  {name: "Legacy of the Rose", version: '3.26.0'},
  {name: "Mystic Refractor", version: '3.26.0'},
  {name: "Prospero's Protection", version: '3.26.0'},
  {name: "Scornflux", version: '3.26.0'},
  {name: "Servant of Decay", version: '3.26.0'},
  {name: "Seven Teachings", version: '3.26.0'},
  {name: "Spinehail", version: '3.26.0'},
  {name: "Squirming Terror", version: '3.26.0'},
  {name: "Starcaller", version: '3.26.0'},
  {name: "The Arkhon's Tools", version: '3.26.0'},
  {name: "The Dark Monarch", version: '3.26.0'},
  {name: "Venarius' Astrolabe", version: '3.26.0'},
  {name: "Whispers of Infinity", version: '3.26.0'},
  {name: "Wine of the Prophet", version: '3.26.0'},
  {name: "Refiner's Bargain", version: '3.27.0'},
  {name: "Bitter Instinct", version: '3.27.0'},
  {name: "Bonemeld", version: '3.27.0'},
  {name: "Cowards' Wail", version: '3.27.0'},
  {name: "Festering Resentment", version: '3.27.0'},
  {name: "Hand of the Lords", version: '3.27.0'},
  {name: "Haunting Memories", version: '3.27.0'},
  {name: "Jiquani's Potential", version: '3.27.0'},
  {name: "Lost Unity", version: '3.27.0'},
  {name: "Refuge in Isolation", version: '3.27.0'},
  {name: "Rigwald's Hunt", version: '3.27.0'},
  {name: "The Caged Mammoth", version: '3.27.0'},
  {name: "The Golden Charlatan", version: '3.27.0'},
  {name: "The Grey Wind", version: '3.27.0'},
  {name: "The Hallowed Monarch", version: '3.27.0'},
  {name: "The Monastery Bell", version: '3.27.0'},
  {name: "The Sundered Will", version: '3.27.0'},
  {name: "The Unseen Hue", version: '3.27.0'},
  {name: "The Will of Esh", version: '3.27.0'},
  {name: "The Will of Tul", version: '3.27.0'},
  {name: "The Will of Uul-Netol", version: '3.27.0'},
  {name: "The Will of Xoph", version: '3.27.0'},
  {name: "Unlight Extant", version: '3.27.0'},
  {name: "Wellwater Phylactery", version: '3.27.0'},
  {name: "Wing of the Wyvern", version: '3.27.0'},
  {name: "Woespike", version: '3.27.0'},
  {name: "Fleshrender", version: '3.28.0'},
  {name: "Heroic Tragedy", version: '3.28.0'},
  {name: "Khatal's Geyser", version: '3.28.0'},
  {name: "Khatal's Weeping", version: '3.28.0'},
  {name: "Replica Gifts from Above", version: '3.28.0'},
  {name: "Saresh's Darkness", version: '3.28.0'},
  {name: "Screams of the Desiccated", version: '3.28.0'},
  {name: "Skysunder", version: '3.28.0'},
  {name: "Solerai's Radiance", version: '3.28.0'},
  {name: "The Bandit Lord's Band", version: '3.28.0'},
  {name: "The Bane of Hope", version: '3.28.0'},
  {name: "The Broken Elegy", version: '3.28.0'},
  {name: "The Desecrated Chalice", version: '3.28.0'},
  {name: "The Flame of Hope", version: '3.28.0'},
  {name: "The Sacred Chalice", version: '3.28.0'},
  {name: "The Sands of Time", version: '3.28.0'},
  {name: "The Draugur's Lantern", version: '3.29.0'},
  {name: "Baleful Dominion", version: '3.29.0'},
  {name: "Destructive Aspiration", version: '3.29.0'},
  {name: "Dread Captain's Cutlass", version: '3.29.0'},
  {name: "Extinguishing Grasp", version: '3.29.0'},
  {name: "Festering Vengeance", version: '3.29.0'},
  {name: "Pearl of Tsoatha", version: '3.29.0'},
  {name: "Reclaimed Malevolence", version: '3.29.0'},
  {name: "Replica Maata's Teaching", version: '3.29.0'},
  {name: "Rotmother's Mutiny", version: '3.29.0'},
  {name: "Seablister", version: '3.29.0'},
  {name: "Spinesnatch", version: '3.29.0'},
  {name: "Stormblood", version: '3.29.0'},
  {name: "Subsume the Source", version: '3.29.0'},
  {name: "The Crustacean's Call", version: '3.29.0'},
  {name: "The Unblinking Eye", version: '3.29.0'},
  {name: "The Wellhook", version: '3.29.0'},
  {name: "Unholy Accomplice", version: '3.29.0'},
  {name: "Waxen Soul", version: '3.29.0'},
  {name: "Zana's Ingenuity", version: '3.29.0'},
  {name: "Bane of the Apostate", version: '3.30.0'},
  {name: "Corpse Rose", version: '3.30.0'},
  {name: "Dreadmaidens' Sacrament", version: '3.30.0'},
  {name: "Hide of the Vendigo", version: '3.30.0'},
  {name: "Mantle of Dreams", version: '3.30.0'},
  {name: "Ordered Fate", version: '3.30.0'},
  {name: "Putrid Seed", version: '3.30.0'},
  {name: "The Covetous Dark", version: '3.30.0'},
  {name: "The Sword of Ages", version: '3.30.0'},
  {name: "Unwilling Embrace", version: '3.30.0'},
  {name: "Veil of Flesh", version: '3.30.0'},
];
const post319UniqueByName = new Map(
  POST_319_UNIQUE_ITEMS.map(e => [e.name, e.version]));
// 返回引入版本（如 '3.22.0'），3.19 及以前返回 null。
export const post319UniqueVersion = name =>
  post319UniqueByName.get(name) ?? null;

// 3.20+ 新增技能石/辅助石（按本作宝石 id 判定，掉落/商店/开局池排除）
export const POST_319_GEMS = [
  {id: 'pob-volcanic-fissure', name: "Volcanic Fissure", version: '3.20.0'},
  {id: 'pob-vaal-volcanic-fissure', name: "Vaal Volcanic Fissure", version: '3.20.0'},
  {id: 'pob-vaal-blade-flurry', name: "Vaal Blade Flurry", version: '3.20.0'},
  {id: 'pob-vaal-caustic-arrow', name: "Vaal Caustic Arrow", version: '3.20.0'},
  {id: 'pob-vaal-cleave', name: "Vaal Cleave", version: '3.20.0'},
  {id: 'pob-vaal-molten-strike', name: "Vaal Molten Strike", version: '3.20.0'},
  {id: 'pob-vaal-smite', name: "Vaal Smite", version: '3.20.0'},
  {id: 'pob-vaal-venom-gyre', name: "Vaal Venom Gyre", version: '3.20.0'},
  {id: 'pob-snipe', name: "Snipe", version: '3.21.0'},
  {id: 'pob-vaal-arctic-armour', name: "Vaal Arctic Armour", version: '3.21.0'},
  {id: 'pob-vaal-firestorm', name: "Vaal Firestorm", version: '3.21.0'},
  {id: 'pob-vaal-ice-shot', name: "Vaal Ice Shot", version: '3.21.0'},
  {id: 'pob-vaal-lightning-arrow', name: "Vaal Lightning Arrow", version: '3.21.0'},
  {id: 'pob-vaal-reap', name: "Vaal Reap", version: '3.21.0'},
  {id: 'pob-vaal-rejuvenation-totem', name: "Vaal Rejuvenation Totem", version: '3.21.0'},
  {id: 'pob-divine-retribution', name: "Divine Retribution", version: '3.25.0'},
  {id: 'pob-eviscerate', name: "Eviscerate", version: '3.25.0'},
  {id: 'pob-vengeful-cry', name: "Vengeful Cry", version: '3.25.0'},
  {id: 'pob-conflagration', name: "Conflagration", version: '3.27.0'},
  {id: 'pob-kinetic-fusillade', name: "Kinetic Fusillade", version: '3.27.0'},
  {id: 'pob-kinetic-rain', name: "Kinetic Rain", version: '3.27.0'},
  {id: 'pob-somatic-shell', name: "Somatic Shell", version: '3.27.0'},
  {id: 'pob-thunderstorm', name: "Thunderstorm", version: '3.27.0'},
  {id: 'pob-divine-blast', name: "Divine Blast", version: '3.28.0'},
  {id: 'pob-holy-hammers', name: "Holy Hammers", version: '3.28.0'},
  {id: 'pob-shield-of-light', name: "Shield of Light", version: '3.28.0'},
  {id: 'pob-support-cursed-ground', name: "Cursed Ground Support", version: '3.20.0'},
  {id: 'pob-support-hex-bloom', name: "Hex Bloom Support", version: '3.20.0'},
  {id: 'pob-support-manaforged-arrows', name: "Manaforged Arrows Support", version: '3.21.0'},
  {id: 'pob-support-prismatic-burst', name: "Prismatic Burst Support", version: '3.21.0'},
  {id: 'pob-support-controlled-blaze', name: "Controlled Blaze Support", version: '3.22.0'},
  {id: 'pob-support-corrupting-cry', name: "Corrupting Cry Support", version: '3.22.0'},
  {id: 'pob-support-devour', name: "Devour Support", version: '3.22.0'},
  {id: 'pob-support-flamewood', name: "Flamewood Support", version: '3.22.0'},
  {id: 'pob-support-frigid-bond', name: "Frigid Bond Support", version: '3.22.0'},
  {id: 'pob-support-guardians-blessing', name: "Guardian's Blessing Support", version: '3.22.0'},
  {id: 'pob-support-locus-mine', name: "Locus Mine Support", version: '3.22.0'},
  {id: 'pob-support-returning-projectiles', name: "Returning Projectiles Support", version: '3.22.0'},
  {id: 'pob-support-sacrifice', name: "Sacrifice Support", version: '3.22.0'},
  {id: 'pob-support-sadism', name: "Sadism Support", version: '3.22.0'},
  {id: 'pob-support-spellblade', name: "Spellblade Support", version: '3.22.0'},
  {id: 'pob-support-trauma', name: "Trauma Support", version: '3.22.0'},
  {id: 'pob-support-volatility', name: "Volatility Support", version: '3.22.0'},
  {id: 'pob-support-sacred-wisps', name: "Sacred Wisps Support", version: '3.24.0'},
  {id: 'pob-automation', name: "Automation", version: '3.24.0'},
  {id: 'pob-autoexertion', name: "Autoexertion", version: '3.24.0'},
  {id: 'pob-support-expert-retaliation', name: "Expert Retaliation Support", version: '3.25.0'},
  {id: 'pob-support-overexertion', name: "Overexertion Support", version: '3.25.0'},
  {id: 'pob-support-rupture', name: "Rupture Support", version: '3.25.0'},
  {id: 'pob-support-focused-channelling', name: "Focused Channelling Support", version: '3.26.0'},
  {id: 'pob-support-kinetic-instability', name: "Kinetic Instability Support", version: '3.27.0'},
  {id: 'pob-support-living-lightning', name: "Living Lightning Support", version: '3.27.0'},
  {id: 'pob-support-windburst', name: "Windburst Support", version: '3.27.0'},
  {id: 'pob-support-blessed-call', name: "Blessed Call Support", version: '3.28.0'},
  {id: 'pob-support-bloodsoaked-banner', name: "Bloodsoaked Banner Support", version: '3.28.0'},
  {id: 'pob-support-bonespire', name: "Bonespire Support", version: '3.28.0'},
  {id: 'pob-support-cast-on-ward-break', name: "Cast on Ward Break Support", version: '3.28.0'},
  {id: 'pob-support-companionship', name: "Companionship Support", version: '3.28.0'},
  {id: 'pob-support-congregation', name: "Congregation Support", version: '3.28.0'},
  {id: 'pob-support-cooldown-recovery', name: "Cooldown Recovery Support", version: '3.28.0'},
  {id: 'pob-support-cull-the-weak', name: "Cull the Weak Support", version: '3.28.0'},
  {id: 'pob-support-eclipse', name: "Eclipse Support", version: '3.28.0'},
  {id: 'pob-support-eldritch-blasphemy', name: "Eldritch Blasphemy Support", version: '3.28.0'},
  {id: 'pob-support-excommunicate', name: "Excommunicate Support", version: '3.28.0'},
  {id: 'pob-support-exemplar', name: "Exemplar Support", version: '3.28.0'},
  {id: 'pob-support-fissure', name: "Fissure Support", version: '3.28.0'},
  {id: 'pob-support-foulgrasp', name: "Foulgrasp Support", version: '3.28.0'},
  {id: 'pob-support-frostmage', name: "Frostmage Support", version: '3.28.0'},
  {id: 'pob-support-gluttony', name: "Gluttony Support", version: '3.28.0'},
  {id: 'pob-support-greater-ancestral-call', name: "Greater Ancestral Call Support", version: '3.28.0'},
  {id: 'pob-support-greater-chain', name: "Greater Chain Support", version: '3.28.0'},
  {id: 'pob-support-greater-devour', name: "Greater Devour Support", version: '3.28.0'},
  {id: 'pob-support-greater-fork', name: "Greater Fork Support", version: '3.28.0'},
  {id: 'pob-support-greater-kinetic-instability', name: "Greater Kinetic Instability Support", version: '3.28.0'},
  {id: 'pob-support-greater-multistrike', name: "Greater Multistrike Support", version: '3.28.0'},
  {id: 'pob-support-greater-spell-cascade', name: "Greater Spell Cascade Support", version: '3.28.0'},
  {id: 'pob-support-greater-spell-echo', name: "Greater Spell Echo Support", version: '3.28.0'},
  {id: 'pob-support-greater-unleash', name: "Greater Unleash Support", version: '3.28.0'},
  {id: 'pob-support-hexpass', name: "Hexpass Support", version: '3.28.0'},
  {id: 'pob-support-hextoad', name: "Hextoad Support", version: '3.28.0'},
  {id: 'pob-support-hiveborn', name: "Hiveborn Support", version: '3.28.0'},
  {id: 'pob-support-invention', name: "Invention Support", version: '3.28.0'},
  {id: 'pob-support-invert-the-rules', name: "Invert the Rules Support", version: '3.28.0'},
  {id: 'pob-support-lethal-dose', name: "Lethal Dose Support", version: '3.28.0'},
  {id: 'pob-support-machinations', name: "Machinations Support", version: '3.28.0'},
  {id: 'pob-support-minion-pact', name: "Minion Pact Support", version: '3.28.0'},
  {id: 'pob-support-overheat', name: "Overheat Support", version: '3.28.0'},
  {id: 'pob-support-overloaded-intensity', name: "Overloaded Intensity Support", version: '3.28.0'},
  {id: 'pob-support-pacifism', name: "Pacifism Support", version: '3.28.0'},
  {id: 'pob-support-pyre', name: "Pyre Support", version: '3.28.0'},
  {id: 'pob-support-scornful-herald', name: "Scornful Herald Support", version: '3.28.0'},
  {id: 'pob-support-transfusion', name: "Transfusion Support", version: '3.28.0'},
  {id: 'pob-support-unholy-trinity', name: "Unholy Trinity Support", version: '3.28.0'},
  {id: 'pob-support-vaal-sacrifice', name: "Vaal Sacrifice Support", version: '3.28.0'},
  {id: 'pob-support-vaal-temptation', name: "Vaal Temptation Support", version: '3.28.0'},
  {id: 'pob-support-void-shockwave', name: "Void Shockwave Support", version: '3.28.0'},
  {id: 'pob-support-voidstorm', name: "Voidstorm Support", version: '3.28.0'},
  {id: 'pob-support-crystalfall', name: "Crystalfall Support", version: '3.29.0'},
  // 2026-12-31 全量对 3.19（PoB v2.21.1）核出的漏网 11 颗，用户
  // 拍板封获取。Fresh Meat / Divine Sentinel 在获取池里用手写别名
  // id（fresh-meat / divine-sentinel），别名与定义 id 一并封，否则
  // 商店/掉落/开局池仍能出。Bladefall of Trarthus 是 -alt-z 形态，
  // 旧 alt-[xy] 规则漏过，显式列名封。
  {id: 'pob-support-momentum', name: "Momentum Support", version: '3.21.0'},
  {id: 'vaal-animate-weapon', name: "Vaal Animate Weapon", version: '3.21.0'},
  {id: 'vaal-absolution', name: "Vaal Absolution", version: '3.21.0'},
  {id: 'vaal-domination', name: "Vaal Domination", version: '3.21.0'},
  {id: 'pob-support-fresh-meat', name: "Fresh Meat Support", version: '3.22.0'},
  {id: 'fresh-meat', name: "Fresh Meat Support (pool alias)", version: '3.22.0'},
  {id: 'pob-bladefall-alt-z', name: "Bladefall of Trarthus", version: '3.26.0'},
  {id: 'pob-support-divine-sentinel', name: "Divine Sentinel Support", version: '3.28.0'},
  {id: 'divine-sentinel', name: "Divine Sentinel Support (pool alias)", version: '3.28.0'},
  {id: 'pob-support-annhilation', name: "Annihilation Support", version: '3.28.0'},
  {id: 'pob-support-hallow', name: "Hallow Support", version: '3.28.0'},
  {id: 'pob-support-crustaceous-grasp', name: "Coursing Current Support", version: '3.29.0'},
  {id: 'pob-mana-infused-staff', name: "Mana-Infused Staff", version: '3.29.0'},
];
const post319GemById = new Map(POST_319_GEMS.map(e => [e.id, e.version]));
export const post319GemVersion = id => post319GemById.get(id) ?? null;

// 3.20+ 形态的工艺台配方（用户定版 2026-12-28：剔除）。只封打造入口，
// 已打造在存档装备上的词缀不动，数据定义保留。bench id 为 ModMaster
// 表内序号（见 pob-mods registerRow）。来源：PoE Wiki Crafting Bench /
// Veiled modifier / Gravicius Reborn 版本史（2026-12-28 查证）：
// - 3.25.0 Gravicius 招牌隐匿词缀改为旗帜光环效果，工艺版随之新增；
//   Korell 招牌改为战吼增益效果，工艺版随之新增（旧招牌物理转
//   元素工艺版整行消失，已在 bench-319-restored.mjs 补回 3.19 版）；
// - 3.22.0 专注时异常持续工艺数值下调为新形态（3.19 版已补回）；
// - 3.26.0 双手武器魔力回复工艺单独成行且数值更高；武器物理吸取
//   工艺数值上调为新形态（旧数值工艺版未查到确切档位，暂不补回，
//   新形态保持剔除）。
// 范围/投射物/近战混合工艺 3.26 由项链改手套，属部位改动，已按
// 3.19 部位回退（见 BENCH_319_TYPE_OVERRIDES），不再整行剔除。
export const POST_319_BENCH_RECIPES = [
  // bench:44/45/46 武器偷取工艺已按 PoB v2.21.1 ModMaster 回旧数值
  // （0.3-0.5/0.5-0.8 生命、0.2-0.4 魔力）并解封，不再列此。
  {id: 'bench:60', version: '3.26.0', form: '双手武器魔力回复（单独成行）'},
  {id: 'bench:61', version: '3.26.0', form: '双手武器魔力回复（单独成行）'},
  {id: 'bench:651', version: '3.25.0', form: '旗帜技能光环效果（Gravicius 招牌）'},
  {id: 'bench:652', version: '3.25.0', form: '旗帜技能光环效果（Gravicius 招牌）'},
  {id: 'bench:654', version: '3.25.0', form: '战吼增益效果（Korell 招牌）'},
  {id: 'bench:655', version: '3.25.0', form: '战吼增益效果（Korell 招牌）'},
  {id: 'bench:599', version: '3.22.0', form: '专注时异常持续（下调后数值）'},
  {id: 'bench:600', version: '3.22.0', form: '专注时异常持续（下调后数值）'},
  {id: 'bench:601', version: '3.22.0', form: '专注时异常持续（下调后数值）'},
  // 以下六条在 PoB v2.21.1 ModMaster 无对应配方（tools/align-mods-319.mjs
  // 全量匹配核对），确切引入版本未核，只标 post-3.19。
  {id: 'bench:302', version: 'post-3.19', form: '瓦尔技能伤害'},
  {id: 'bench:303', version: 'post-3.19', form: '生命+魔力回复混合'},
  {id: 'bench:724', version: 'post-3.19', form: '双手武器攻击格挡'},
  {id: 'bench:725', version: 'post-3.19', form: '双手武器攻击格挡'},
  {id: 'bench:726', version: 'post-3.19', form: '双手武器法术格挡'},
  {id: 'bench:727', version: 'post-3.19', form: '双手武器法术格挡'},
];
const post319BenchById = new Map(POST_319_BENCH_RECIPES.map(e => [e.id, e.version]));
export const post319BenchRecipeVersion = id => post319BenchById.get(id) ?? null;

// 工艺配方适用部位 3.19 回退（用户定版 2026-12-28「回退」）。数据源
// ModMaster 为新版 PoB，部位是 3.26 口径；以下按 PoE Wiki Crafting
// Bench 版本史 3.26.0 条目逐条反向（2026-12-28 查证），只改打造
// 入口的适用部位，已打造存档不动：
// - 抗性工艺（单抗/双抗/元素+混沌抗）3.26 起不能上武器 → 恢复武器；
// - 范围效果+范围伤害/投射物速度+伤害/近战伤害+打击范围 3.26 由
//   项链改手套 → 恢复项链、去掉手套；
// - 范围+插槽范围宝石/穿透+插槽投射物宝石/打击范围+插槽近战宝石
//   3.26 起不能上手套（头盔保留）→ 恢复手套；
// - 混合附加元素伤害 3.26 起可上项链（原戒指/盾牌/箭袋）→ 去项链。
// 3.20–3.25 工艺台版本史无部位改动（3.21 药剂充能腰带词缀移除、
// 3.25 物理转元素移除属整行消失，非部位口径，不在此列）。
const BENCH_WEAPON_TYPES = [
  'Dagger','One Handed Axe','One Handed Mace','One Handed Sword','Claw',
  'Sceptre','Thrusting One Handed Sword','Wand','Two Handed Axe',
  'Two Handed Mace','Two Handed Sword','Staff','Bow',
];
const BENCH_319_TYPE_OVERRIDES = {
  // 抗性恢复上武器
  FireResistance: {add: BENCH_WEAPON_TYPES},
  ColdResistance: {add: BENCH_WEAPON_TYPES},
  LightningResistance: {add: BENCH_WEAPON_TYPES},
  FireAndColdResistance: {add: BENCH_WEAPON_TYPES},
  ColdAndLightningResistance: {add: BENCH_WEAPON_TYPES},
  FireAndLightningResistance: {add: BENCH_WEAPON_TYPES},
  FireAndChaosDamageResistance: {add: BENCH_WEAPON_TYPES},
  LightningAndChaosDamageResistance: {add: BENCH_WEAPON_TYPES},
  ColdAndChaosDamageResistance: {add: BENCH_WEAPON_TYPES},
  // 混合伤害回项链
  AreaDamageAndAreaOfEffect: {set: ['Amulet']},
  ProjectileDamageAndProjectileSpeed: {set: ['Amulet']},
  MeleeDamageAndMeleeRange: {set: ['Amulet']},
  // 插槽宝石混合恢复手套
  SkillAreaOfEffectPercentAndAreaOfEffectGemLevel: {add: ['Gloves']},
  ProjectilePierceAndProjectileGemLevel: {add: ['Gloves']},
  MeleeRangeAndMeleeGemLevel: {add: ['Gloves']},
  // 混合附加元素去项链
  AddedFireAndColdDamage: {remove: ['Amulet']},
  AddedFireAndLightningDamage: {remove: ['Amulet']},
  AddedColdAndLightningDamage: {remove: ['Amulet']},
};
export function bench319Types(group, types) {
  const o = BENCH_319_TYPE_OVERRIDES[group];
  if (!o || !types) return types;
  if (o.set) return [...o.set];
  const out = types.filter(t => !o.remove?.includes(t));
  for (const t of o.add || []) if (!out.includes(t)) out.push(t);
  return out;
}

// 显式词缀池 3.20+ 形态剔除 + 3.19 形态权重回退（2026-12-28 全量
// 扫查证，PoE Wiki Leech / Crafting Bench 版本史）：
// - 3.26.0 生命/魔力偷取词缀由前缀改为后缀，武器本地偷取数值
//   大幅上调（生命 0.2–1.2%→2–4.5%、魔力 0.2–0.4%→2.6–3.2%）。
//   生成表里新后缀行带权重、旧前缀行权重清零。剔除新后缀行进
//   滚动池（定义保留，已有存档词缀校验/结算不动），旧前缀行按
//   新行同部位权重回退（部位口径未变，只变前后缀与武器数值）。
// - 3.26.0 抗性词缀不能再骰在武器上；生成表权重已无 weapon。
//   3.19 可上武器，按同档权重补回 weapon（单抗 1000、混沌抗 250）。
export const POST_319_EXPLICIT_MOD_IDS = new Set([
  'LifeLeechPermyriadSuffix1', 'LifeLeechPermyriadSuffix2',
  'LifeLeechPermyriadSuffix3', 'ManaLeechPermyriadSuffix1',
  'ManaLeechPermyriadSuffix2', 'LifeLeechPermyriadLocalSuffix1',
  'LifeLeechPermyriadLocalSuffix2', 'LifeLeechPermyriadLocalSuffix3',
  'ManaLeechPermyriadLocalSuffix1',
  // 2026-12-29 定点扫查补（PoEDB/Wiki 版本页核对，只封滚动入口）：
  // - 3.24.0 召唤武器/盾新增「授予 1 级召集」后缀；
  // - 3.26.0 长杖专属高档回魔（最高 105%），3.19 长杖走普通
  //   回魔行（权重在下方覆盖表补 staff）；
  // - 3.29.0 长杖单系法术宝石 +4 新档（3.19 最高 +3）。
  'MinionGrantsConvocation1',
  'ManaRegenerationTwoHand1', 'ManaRegenerationTwoHand2',
  'ManaRegenerationTwoHand3', 'ManaRegenerationTwoHand4',
  'ManaRegenerationTwoHand5', 'ManaRegenerationTwoHand6',
  'GlobalFireSpellGemsLevelTwoHand3', 'GlobalColdSpellGemsLevelTwoHand3',
  'GlobalLightningSpellGemsLevelTwoHand3',
  'GlobalChaosSpellGemsLevelTwoHand3',
  'GlobalPhysicalSpellGemsLevelTwoHand3',
]);
export const EXPLICIT_319_WEIGHT_OVERRIDES = {
  LifeLeechPermyriad1: [['ring', 1000], ['amulet', 1000], ['gloves', 1000], ['quiver', 1000], ['default', 0]],
  LifeLeechPermyriad2: [['ranged', 0], ['amulet', 500], ['default', 0]],
  LifeLeechPermyriad3: [['ranged', 0], ['amulet', 250], ['default', 0]],
  ManaLeechPermyriad1: [['ring', 1000], ['amulet', 1000], ['gloves', 1000], ['quiver', 1000], ['default', 0]],
  ManaLeechPermyriad2: [['amulet', 1000], ['default', 0]],
  LifeLeechPermyriadLocal1: [['weapon', 1000], ['default', 0]],
  LifeLeechPermyriadLocal2: [['ranged', 0], ['weapon', 500], ['default', 0]],
  LifeLeechPermyriadLocal3: [['ranged', 0], ['weapon', 250], ['default', 0]],
  ManaLeechPermyriadLocal1: [['weapon', 1000], ['default', 0]],
  // 3.26.0 长杖回魔改专属高档行后，普通回魔行丢了 staff 部位；
  // 3.19 长杖与权杖/法杖同走普通行（权重同为 1000）。
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map(tier => [
    `ManaRegeneration${tier}`,
    [['ring', 1000], ['amulet', 1000], ['focus', 1000], ['sceptre', 1000],
     ['wand', 1000], ['claw', 1000], ['dagger', 1000], ['staff', 1000],
     ['str_int_shield', 1000], ['dex_int_shield', 1000], ['default', 0]],
  ])),
  // 3.29.0 长杖新增攻击/法术格挡后缀；3.19 只有战杖（warstaff）
  // 能骰这两组，去掉 staff 部位保留 warstaff 原权重。
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].flatMap(tier => [
    [`StaffAttackBlockPercentage${tier}`, [['warstaff', 1000], ['default', 0]]],
    [`StaffSpellBlockPercentage${tier}`, [['warstaff', 500], ['default', 0]]],
  ])),
};
// 抗性组显式权重补 weapon（按组判定，覆盖全部阶级行）。
export const EXPLICIT_319_RESIST_WEAPON_GROUPS = {
  FireResistance: 1000, ColdResistance: 1000,
  LightningResistance: 1000, ChaosResistance: 250,
};

// 加剧流血在 3.25.0 引入；2026-12-29 用户拍板清理其残留来源。
// 原始导入快照保留，运行池与导入审计共用此表。
export const POST_319_ELDRITCH_GROUPS = new Map([
  'ChanceToAggravateBleed',
  'ChanceToAggravateBleedUniquePresence',
  'ChanceToAggravateBleedPinnaclePresence',
].map(group => [group, {
  name:'Chance to Aggravate Bleeding', version:'3.25.0',
  source:'https://www.poewiki.net/wiki/Aggravate#Version_history',
}]));

// 隐匿池 3.20+ 形态剔除（只封揭露入口，定义保留）：
// - Gravicius 旗帜 / Korell 战吼招牌隐匿版（3.25.0 新增；权重挂
//   招牌标签本就骰不到，仍显式剔除防未来权重变化）；
// - 专注时异常持续隐匿版 3.22.0 下调后数值 (36-40)%（3.19 版
//   (81-90)% 已在 bench-319-restored.mjs 补回）。
export const POST_319_VEILED_MOD_IDS = new Set([
  'JunMasterVeiledBannerEffect',
  'JunMasterVeiledWarcryBuffEffect',
  'JunMasterVeiledStatusAilmentsYouInflictDurationWhileFocused_',
  // 3.29.0 戒指/项链「魔力+降低魔耗」隐匿版改为「魔力+魔耗
  // 效率」；新行剔除，旧行权重在 bench-319-restored 补回
  // （ring/amulet 600，与新行同权重）。工艺台对应行 477–479
  // 数值已是效率版、旧值未核到，暂保留标注（见边界.md）。
  'JunMasterVeiledManaAndManaCostEfficiency',
]);

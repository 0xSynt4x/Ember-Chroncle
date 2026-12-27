// 社区传奇档位表（掉落 plan 阶段 0 数据部分，见 plan/怪群抽象与掉落同步计划.md 第 6 节）。
// 来源：PoE Wiki《Guide: Analysis of unique item tiers》
//   https://www.poewiki.net/wiki/Guide:Analysis_of_unique_item_tiers
// 抓取日期：2026-12-27（页面标注 Last updated on December 3, 2026；抓取快照不运行时联网）。
// 版本口径：逐表取最新列——多数表为 3.27~3.30 列，部分表最新只到 3.25~3.30 / 3.29~3.30 /
//   3.30 单列，均按该表最新列取值（缺失时回退最近列；本表各行最新列均有值，无回退行）。
// 社区估算说明：3.14 之后的档位来自 Prohibited Library 社区的黑盒测试与数据分析估算
//   （远古石、命运卡、祭祀价格、铭刻惊悸迷雾、Kingsmarch 分解粉尘值等），非官方数据，
//   实际档位可能不同，版本间也可能无预告调整。单元格后缀 d=粉尘值、u=惊悸迷雾、r=祭祀
//   仅表示证据来源，取值时只取数字；区间（如 Beacon of Madness 的 2-3）取较高稀有度
//   一端（较小数字）。Reefbane 粉尘值为 TF（系数 200，比 T0 更稀有），按 T0 记。
// 覆盖范围：社区表只覆盖任意掉落（drop-anywhere）传奇，首领专属/限定来源件不在表内，
//   未收录件由引擎默认 T3 处理。本文件收录装备、药剂、酊剂、鱼竿；不收录传奇珠宝
//   （Wiki 明示珠宝是另一套档位系统，粉尘值全为 T2、3.30 信标列表按 T1 等价，口径冲突）、
//   传奇地图与 Phrecia 神像（非本作掉落池物品）。
// 已知口径争议（照最新列原样收录，供后续核对）：Varunastra 最新列 T0，但粉尘值为 T2、
//   旧赛季 T2（Wiki Caveats 节点名）；Eclipse Solaris 最新列 1u（此前长期 T5）；
//   Kaom's Primacy 最新列 2u（此前 T4）；Tabula Rasa 最新列 T3（3.21 起即 T3，非 T5）。
export const UNIQUE_TIER_SOURCE = {
  url: 'https://www.poewiki.net/wiki/Guide:Analysis_of_unique_item_tiers',
  fetchedAt: '2026-12-27',
  version: '3.27~3.30 列（缺失时回退最近列）',
};

// 英文名 -> 档位数字 0-5（T0 最稀有，T5 最常见）。
export const UNIQUE_TIERS = {
  // Axes（双手斧最新列 3.27~3.30；单手斧 3.25~3.30）
  "Debeon's Dirge": 5, "Hezmana's Bloodlust": 3, "Kaom's Primacy": 2, "Kitava's Feast": 1,
  "Limbsplit": 5, "Ngamahu's Flame": 3, "Reaper's Pursuit": 5, "Sinvicta's Mettle": 5,
  "The Blood Reaper": 5, "The Harvest": 4, "Wideswing": 5, "Wings of Entropy": 5,
  "Dreadarc": 5, "Dyadus": 4, "Jack, the Axe": 3, "Moonbender's Wing": 4,
  "Relentless Fury": 5, "Rigwald's Savagery": 4, "Soul Taker": 0, "The Screaming Eagle": 5,
  // Maces（双手锤/权杖 3.25~3.30；单手锤 3.27~3.30）
  "Brain Rattler": 3, "Chober Chaber": 5, "Geofri's Baptism": 5, "Hrimnor's Hymn": 5,
  "Jorrhast's Blacksteel": 4, "Kongor's Undying Rage": 4, "Marohi Erqi": 0, "Quecholli": 5,
  "Tidebreaker": 1, "Trypanon": 3, "Voidhome": 4,
  "Augyre": 3, "Axiom Perpetuum": 5, "Balefire": 5, "Bitterdream": 3,
  "Breath of the Council": 4, "Brutus' Lead Sprinkler": 3, "Death's Hand": 5, "Doon Cuebiyari": 3,
  "Earendel's Embrace": 5, "Maata's Teaching": 2, "Mon'tregul's Grasp": 3, "Nycta's Lantern": 3,
  "Sign of the Sin Eater": 5, "Singularity": 4, "The Black Cane": 4, "The Supreme Truth": 3,
  "Brightbeak": 5, "Callinellus Malleus": 5, "Cameria's Maul": 5, "Clayshaper": 5,
  "Flesh-Eater": 5, "Frostbreath": 4, "Lavianga's Wisdom": 5, "Mjölner": 2,
  "The Monastery Bell": 4, "Gorebreaker": 5,
  // Swords（双手剑/3x2 单手剑 3.27~3.30 或 3.30 列；其余 3.25~3.30）
  "Doomsower": 3, "Edge of Madness": 4, "Hiltless": 4, "Kondo's Pride": 5,
  "Oro's Sacrifice": 5, "Queen's Decree": 5, "Rakiata's Dance": 0, "Rigwald's Charge": 5,
  "Shiversting": 5, "Terminus Est": 5, "The Dancing Dervish": 4, "The Sword of Ages": 0,
  "Ichimonji": 4, "Redbeak": 5, "The Princess": 5,
  "Ahn's Might": 4, "Beltimber Blade": 3, "Dreamfeather": 3, "Ephemeral Edge": 0,
  "Grelwood Shank": 3, "Hyaon's Fury": 4, "Innsbury Edge": 4, "Lakishu's Blade": 5,
  "Prismatic Eclipse": 5, "Razor of the Seventh Sun": 3, "Rebuke of the Vaal": 3, "Rigwald's Command": 4,
  "Scaeva": 4, "The Surging Thoughts": 3, "The Tempestuous Steel": 5, "Varunastra": 0,
  "Aurumvorax": 5, "Cospri's Malice": 2, "Daresso's Passion": 5, "Ewar's Mirage": 5,
  "Fidelitas' Spike": 5, "The Goddess Bound": 4,
  // Staves（4x2 最新列 3.30；4x1 为 3.25~3.30）
  "Agnerod East": 4, "Agnerod North": 4, "Agnerod South": 4, "Agnerod West": 4,
  "Cane of Unravelling": 4, "Dying Breath": 5, "Femurs of the Saints": 3, "Hegemony's Era": 3,
  "Jiquani's Potential": 0, "Martyr of Innocence": 1, "Pillar of the Caged God": 5, "Realmshaper": 5,
  "Sire of Shards": 4, "Soulwrest": 4, "Taryn's Shiver": 3, "The Grey Spire": 3,
  "The Searing Touch": 3, "The Stormheart": 5, "The Whispering Ice": 3, "The Yielding Mortality": 3,
  "Tremor Rod": 3, "Fencoil": 5, "The Blood Thorn": 5,
  // Daggers（3.25~3.30）
  "Arakaali's Fang": 1, "Bino's Kitchen Knife": 0, "Bloodplay": 5, "Cold Iron Point": 3,
  "Divinarius": 0, "Goblinedge": 5, "Goredrill": 5, "Heartbreaker": 5,
  "Mark of the Doubting Knight": 5, "Mightflay": 5, "Taproot": 5, "The Consuming Dark": 4,
  "Ungil's Gauche": 5, "Vulconus": 3, "White Wind": 5, "Widowmaker": 5,
  // Claws（3.25~3.30）
  "Advancing Fortress": 5, "Al Dhih": 4, "Allure": 5, "Bloodseeker": 0,
  "Cybil's Paw": 5, "Essentia Sanguis": 0, "Last Resort": 5, "Mortem Morsu": 5,
  "Ornament of the East": 5, "Rive": 5, "The Scourge": 3, "The Wasp Nest": 5,
  "Touch of Anguish": 4, "Wildslash": 5,
  // Wands（3.27~3.30）
  "Abberath's Horn": 5, "Apep's Rage": 3, "Ashcaller": 4, "Eclipse Solaris": 1,
  "Lifesprig": 5, "Midnight Bargain": 4, "Moonsorrow": 5, "Mystic Refractor": 3,
  "Obliteration": 5, "Piscator's Vigil": 4, "Reverberation Rod": 3, "Shade of Solaris": 1,
  "Storm Prison": 5, "The Poet's Pen": 2, "Twyzel": 5, "Unlight Extant": 4,
  "Void Battery": 2,
  // Bows（3.25~3.30）
  "Chin Sol": 5, "Darkscorn": 2, "Death's Harp": 3, "Doomfletch": 3,
  "Infractem": 5, "Iron Commander": 4, "Lioneye's Glare": 0, "Null's Inclination": 3,
  "Nuro's Harp": 5, "Quill Rain": 4, "Reach of the Council": 3, "Roth's Reach": 5,
  "Silverbranch": 5, "Slivertongue": 4, "Storm Cloud": 5, "Voltaxic Rift": 0,
  "Widowhail": 3, "Windripper": 2,
  // Shields（2x2 为 3.25~3.30；3x2 最新列 3.30；4x2 为 3.27~3.30）
  "Chalice of Horrors": 4, "Crest of Perandus": 5, "Great Old One's Ward": 4, "Jaws of Agony": 5,
  "Kaltenhalt": 5, "Kiloava's Bluster": 4, "Kongming's Stratagem": 4, "Leper's Alms": 5,
  "Light of Lunaris": 1, "Malachai's Loop": 4, "Maligaro's Lens": 5, "Matua Tupuna": 4,
  "Mistwall": 3, "Rathpith Globe": 2, "Sentari's Answer": 4, "The Eternal Apple": 5,
  "Thousand Teeth Temu": 5, "Zeel's Amplifier": 5,
  "Aegis Aurora": 2, "Daresso's Courage": 3, "Emperor's Vigilance": 2, "Prism Guardian": 2,
  "Rise of the Phoenix": 4, "Saffell's Frame": 3, "Springleaf": 5, "The Deep One's Hide": 5,
  "The Oppressor": 5, "The Squire": 0, "The Immortal Will": 2, "Victario's Charity": 5,
  "Wheel of the Stormsail": 5,
  "Ahn's Heritage": 4, "Chernobog's Pillar": 5, "Cowards' Wail": 3, "Lioneye's Remorse": 3,
  "Lycosidae": 3, "Titucius' Span": 5, "Trolltimber Spire": 4, "Tukohama's Fortress": 1,
  // Quivers（3.29~3.30）
  "Ahuana's Bite": 4, "Asphyxia's Wrath": 5, "Blackgleam": 5, "Craghead": 5,
  "Drillneck": 4, "Hyrri's Bite": 5, "Maloney's Mechanism": 2, "Maloney's Nightfall": 5,
  "Rearguard": 4, "Rigwald's Quills": 2, "Saemus' Gift": 5, "Scorpion's Call": 4,
  "Skirmish": 5, "Soul Strike": 4, "The Poised Prism": 4, "The Shattered Divinity": 3,
  // Helmets（3.27~3.30）
  "Abyssus": 3, "Ahn's Contempt": 4, "Akoya's Gaze": 2, "Alpha's Howl": 3,
  "Ancient Skull": 4, "Asenath's Mark": 2, "Assailum": 3, "Black Sun Crest": 5,
  "Blood Price": 3, "Chitus' Apex": 3, "Crown of Eyes": 3, "Crown of the Pale King": 4,
  "Crown of Thorns": 5, "Curtain Call": 4, "Deidbell": 3, "Devoto's Devotion": 5,
  "Doedre's Scorn": 4, "Eber's Unification": 4, "Elevore": 5, "Eye of Malice": 4,
  "Ezomyte Peak": 5, "Fairgraves' Tricorne": 3, "Flamesight": 3, "Fractal Thoughts": 3,
  "Galesight": 3, "Geofri's Crest": 4, "Goldrim": 4, "Heatshiver": 3,
  "Heretic's Veil": 2, "Honourhome": 5, "Hrimnor's Resolve": 5, "Kitava's Thirst": 4,
  "Leer Cast": 5, "Malachai's Simula": 4, "Mark of the Red Covenant": 5, "Maw of Conquest": 3,
  "Memory Vault": 3, "Mind of the Council": 3, "Mindspiral": 5, "Obscurantis": 4,
  "Rat's Nest": 5, "Rime Gaze": 3, "Scold's Bridle": 3, "Skullhead": 5,
  "Speaker's Wreath": 4, "Starkonja's Head": 4, "The Baron": 4, "The Brine Crown": 1,
  "The Bringer of Rain": 3, "The Broken Crown": 5, "The Gull": 2, "The Tempest's Liberation": 2,
  "The Three Dragons": 5, "Thrillsteel": 5, "Thundersight": 3, "Usurper's Penance": 3,
  "Veil of the Night": 4, "Voll's Vision": 3, "Willclash": 5, "Wilma's Requital": 3,
  "Wreath of Phrecia": 4, "Ylfeban's Trickery": 3,
  // Gloves（3.25~3.30）
  "Algor Mortis": 4, "Allelopathy": 3, "Asenath's Gentle Touch": 3, "Aukuna's Will": 4,
  "Aurseize": 3, "Demon Stitcher": 4, "Doedre's Tenure": 5, "Doryani's Fist": 2,
  "Empire's Grasp": 5, "Facebreaker": 4, "Flesh and Spirit": 4, "Giantsbane": 5,
  "Gravebind": 2, "Great Old One's Tentacles": 4, "Grip of the Council": 3, "Haemophilia": 3,
  "Hrimsorrow": 5, "Kalisa's Grace": 5, "Kaom's Spirit": 3, "Lochtonial Caress": 5,
  "Machina Mitts": 2, "Maligaro's Virtuosity": 3, "Meginord's Vise": 3, "Null and Void": 4,
  "Ondar's Clasp": 5, "Oskarm": 4, "Painseeker": 5, "Repentance": 3,
  "Sadima's Touch": 4, "Shackles of the Wretched": 4, "Shadows and Dust": 4, "Slitherpinch": 5,
  "Snakebite": 4, "Southbound": 5, "Stormseeker": 4, "Storm's Gift": 3,
  "Surgebinders": 5, "Tanu Ahi": 4, "The Embalmer": 5, "The Hand of Phrecia": 3,
  "Thunderfist": 2, "Triad Grip": 5, "Vaal Caress": 3, "Veruso's Battering Rams": 5,
  "Vixen's Entrapment": 3, "Voidbringer": 4, "Volkuur's Guidance": 3, "Wyrmsign": 4,
  // Boots（3.27~3.30；Beacon of Madness 最新列为区间 2-3，取 2）
  "Abberath's Hooves": 1, "Alberon's Warpath": 4, "Beacon of Madness": 2, "Bones of Ullr": 5,
  "Corpsewalker": 2, "Darkray Vectors": 4, "Deerstalker": 5, "Dusktoe": 5,
  "Gang's Momentum": 5, "Garukhan's Flight": 1, "Goldwyrm": 4, "Inya's Epiphany": 3,
  "Kahuturoa's Certainty": 4, "Kaom's Roots": 3, "Lioneye's Paws": 4, "March of the Legion": 3,
  "Nomic's Storm": 5, "Orbala's Stand": 5, "Rainbowstride": 3, "Ralakesh's Impatience": 1,
  "Seven-League Step": 2, "Shavronne's Pace": 5, "Sin Trek": 5, "Skyforth": 2,
  "Stormcharger": 5, "Sundance": 5, "The Blood Dance": 3, "Three-step Assault": 5,
  "Torchoak Step": 5, "Veruso's Ambition": 4, "Victario's Flight": 4, "Wake of Destruction": 5,
  "Wanderlust": 5, "Windscream": 3, "Wondertrap": 5,
  // Body Armours（3.27~3.30）
  "Ambu's Charge": 4, "Ashrend": 4, "Belly of the Beast": 3, "Bloodbond": 4,
  "Blunderbore": 3, "Bramblejack": 4, "Briskwrap": 5, "Bronn's Lithe": 4,
  "Carcass Jack": 3, "Chains of Command": 3, "Cherrubim's Maleficence": 4, "Cloak of Defiance": 2,
  "Cloak of Flame": 3, "Cospri's Will": 3, "Daresso's Defiance": 3, "Death's Oath": 3,
  "Dendrobate": 4, "Dialla's Malefaction": 1, "Doedre's Skin": 2, "Doryani's Prototype": 2,
  "Fleshcrafter": 2, "Foxshade": 5, "Geofri's Sanctuary": 4, "Ghostwrithe": 4,
  "Greed's Embrace": 4, "Gruthkul's Pelt": 1, "Hyrri's Ire": 2, "Icetomb": 5,
  "Incandescent Heart": 3, "Infernal Mantle": 3, "Inpulsa's Broken Heart": 2, "Kaom's Heart": 2,
  "Kingsguard": 5, "Kintsugi": 2, "Lightbane Raiment": 5, "Lightning Coil": 3,
  "Lioneye's Vision": 4, "Perfidy": 3, "Queen of the Forest": 3, "Rigwald's Hunt": 2,
  "Shavronne's Wrappings": 2, "Solaris Lorica": 4, "Soul Mantle": 4, "Tabula Rasa": 3,
  "The Beast Fur Shawl": 4, "The Brass Dome": 2, "The Coming Calamity": 4, "The Covenant": 2,
  "The Fourth Vow": 2, "The Iron Fortress": 2, "The Ivory Tower": 3, "The Rat Cage": 3,
  "The Restless Ward": 5, "Thousand Ribbons": 3, "Tinkerskin": 3, "Victario's Influence": 4,
  "Utula's Hunger": 2, "Vis Mortis": 4, "Voll's Protector": 3, "Yriel's Fostering": 3,
  "Zahndethus' Cassock": 5,
  // Belts（最新列 3.30）
  "Ascent From Flesh": 4, "Auxium": 3, "Bated Breath": 5, "Belt of the Deceiver": 4,
  "Bisco's Leash": 3, "Bound Fate": 3, "Ceinture of Benevolence": 4, "Chain of Endurance": 5,
  "Dyadian Dawn": 3, "Faminebind": 5, "Feastbind": 5, "Gluttony": 4,
  "Headhunter": 0, "Immortal Flesh": 5, "Kaom's Binding": 3, "Leash of Oblation": 3,
  "Mageblood": 0, "Maligaro's Restraint": 4, "Meginord's Girdle": 4, "Mother's Embrace": 3,
  "Nevalius Inheritance": 3, "Perandus Blazon": 5, "Perseverance": 4, "Prismweave": 5,
  "Pyroshock Clasp": 4, "Ryslatha's Coil": 1, "Siegebreaker": 5, "Soul Tether": 3,
  "Soulthirst": 3, "Sunblast": 2, "The Druggery": 5, "The Magnate": 2,
  "The Torrent's Reclamation": 2, "Umbilicus Immortalis": 3, "Wurm's Molt": 5,
  // Amulets（最新列 3.30）
  "Araku Tiki": 5, "Astramentis": 2, "Atziri's Foible": 2, "Badge of the Brotherhood": 2,
  "Bloodgrip": 5, "Bloodsoaked Medallion": 4, "Carnage Heart": 5, "Daresso's Salute": 5,
  "Defiance of Destiny": 0, "Extractor Mentis": 5, "Eye of Chayula": 3, "Eye of Innocence": 5,
  "Fury Valve": 3, "Gloomfang": 3, "Hinekora's Sight": 3, "Hyrri's Truth": 4,
  "Ikiaho's Promise": 5, "Karui Ward": 5, "Maligaro's Cruelty": 4, "Marylene's Fallacy": 3,
  "Perquil's Toe": 4, "Rashkaldor's Patience": 3, "Replica Dragonfang's Flight": 3, "Retaliation Charm": 5,
  "Shaper's Seed": 5, "Sidhebreath": 5, "Stone of Lazhwar": 5, "Tainted Pact": 3,
  "Tavukai": 3, "Tear of Purity": 5, "The Anvil": 5, "The Aylardex": 4,
  "The Ephemeral Bond": 5, "The Ignomon": 5, "The Jinxed Juju": 3, "The Primordial Chain": 4,
  "Ungil's Harmony": 3, "Victario's Acuity": 5, "Voll's Devotion": 2, "Warped Timepiece": 4,
  "Willowgift": 4, "Winterheart": 5,
  // Rings（最新列 3.30）
  "Anathema": 2, "Andvarius": 3, "Astral Projector": 2, "Berek's Grip": 4,
  "Berek's Pass": 4, "Berek's Respite": 3, "Blackheart": 5, "Call of the Brotherhood": 3,
  "Death Rush": 2, "Doedre's Damning": 4, "Dream Fragments": 3, "Emberwake": 3,
  "Essence Worm": 4, "Gifts from Above": 4, "Grattus Signet": 4, "Heartbound Loop": 4,
  "Icefang Orbit": 4, "Kalandra's Touch": 0, "Kaom's Sign": 4, "Kikazaru": 4,
  "Le Heup of All": 4, "Lori's Lantern": 4, "Malachai's Artifice": 4, "Mark of Submission": 5,
  "Ming's Heart": 3, "Mokou's Embrace": 4, "Ngamahu's Sign": 4, "Perandus Signet": 3,
  "Praxis": 5, "Profane Proxy": 3, "Prospero's Protection": 4, "Pyre": 3,
  "Rigwald's Crest": 3, "Romira's Banquet": 4, "Shavronne's Revelation": 2, "Sibyl's Lament": 5,
  "Snakepit": 3, "Soulbound": 4, "Squirming Terror": 3, "Storm Secret": 4,
  "Stormfire": 4, "Tasalio's Sign": 4, "Tawhanuku's Timing": 5, "The Highwayman": 5,
  "The Hungry Loop": 3, "The Warden's Brand": 5, "Thief's Torment": 4, "Timeclasp": 4,
  "Valako's Sign": 4, "Valyrium": 5, "Venopuncture": 4, "Ventor's Gamble": 4,
  "Voideye": 4, "Warrior's Legacy": 2, "Winterweave": 3,
  // Flasks（3.25~3.30）
  "Blood of the Karui": 4, "Coralito's Signature": 4, "Divination Distillate": 3, "Doedre's Elixir": 5,
  "Forbidden Taste": 4, "Kiara's Determination": 5, "Lavianga's Spirit": 4, "Lion's Roar": 3,
  "Rotgut": 5, "Rumi's Concoction": 3, "Sin's Rebirth": 1, "Taste of Hate": 2,
  "The Overflowing Chalice": 4, "The Sorrow of the Divine": 4, "The Wise Oak": 3, "The Writhing Jar": 4,
  "Witchfire Brew": 3, "Zerphi's Last Breath": 1,
  // Tinctures（3.25~3.30）
  "Grasping Nightshade": 3, "Mightblood Ire": 3, "Sap of the Seasons": 3, "The Battle Within": 3,
  "Wildfire Phloem": 3,
  // Fishing Rods（最新列 3.25；Reefbane 粉尘 TF 按 T0）
  "Reefbane": 0, "Song of the Sirens": 2,
};

// 手动核对件（2026-12-27 对照 Wiki 最新列逐件确认；供引擎优先取用/
// 防数据表后续编辑漂移）：法血、猎首均为 T0。
// 白袍 Tabula Rasa 用户定版 T4：社区表最新列 T3、旧列 T4，用户定顶多 T4，
// 故覆盖表取 4（UNIQUE_TIERS 保留社区表最新列原值 T3 不动）。
export const UNIQUE_TIER_OVERRIDES = {
  "Mageblood": 0,
  "Headhunter": 0,
  "Tabula Rasa": 4,
};

// PoE 3.19 monster base stats (DefaultMonsterStats, level 1-100) and
// rarity / map scaling layers. Sources: PoE Wiki monster_base_stats
// module; Rarity page 3.19-era revision (oldid=1364448) for
// 148%/390%/698% more life; monster_map_multipliers table verified
// against PoEDB monster pages (boss layer additive with normal layer).
// 91-100 map layer has no source rows (3.19 maps cap at 84); capped
// at the level-90 values, not extrapolated.
export const MONSTER_BASE_LIFE=[
22,26,31,36,42,48,55,62,70,78,87,97,107,119,131,144,158,173,190,207,
226,246,267,290,315,341,370,400,432,467,504,543,585,630,678,730,785,843,905,972,
1042,1118,1198,1284,1375,1472,1575,1685,1802,1927,2059,2200,2350,2509,2678,2858,3050,3253,3469,3698,
3942,4201,4476,4768,5078,5407,5756,6127,6520,6937,7380,7850,8348,8876,9436,10030,10660,11328,12036,12787,
13582,14425,15319,16265,17268,18331,19457,20649,21913,23250,24667,26168,27756,29438,31220,33105,35101,37214,39450,41817];
export const MONSTER_BASE_DAMAGE=[
4.99,5.56,6.16,6.81,7.50,8.23,9.00,9.82,10.70,11.62,12.60,13.64,14.74,15.91,17.14,18.45,19.83,21.29,22.84,24.47,
26.19,28.01,29.94,31.96,34.11,36.36,38.75,41.26,43.91,46.70,49.65,52.75,56.01,59.45,63.08,66.89,70.91,75.13,79.58,84.26,
89.18,94.35,99.80,105.52,111.53,117.86,124.50,131.49,138.83,146.53,154.63,163.14,172.07,181.45,191.30,201.63,212.48,223.87,235.83,248.37,
261.53,275.33,289.82,305.01,320.94,337.65,355.18,373.55,392.81,413.01,434.18,456.37,479.62,504.00,529.54,556.30,584.35,613.73,644.50,676.75,
710.52,745.89,782.94,821.73,862.36,904.90,949.44,996.07,1044.89,1096.00,1149.50,1205.50,1264.11,1325.45,1389.64,1456.82,1527.12,1600.68,1677.64,1758.17];
// index = level-66 (66..90 sourced, 91..100 capped at 90)
export const MAP_LIFE_PCT=[1,3,5,9,13,19,24,30,36,43,49,55,61,68,77,87,98,109,117,125,134,142,150,158,166];
export const MAP_DAMAGE_PCT=[0,0,0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22];
export const MAP_BOSS_LIFE_PCT=[180,180,180,203,216,232,248,463,497,532,566,599,946,1032,1201,1443,1620,1864,2046,2046,2046,2046,2046,2046,2046];
const at=(table,level)=>table[Math.min(90,Math.max(66,level))-66]||0;
export const mapLifePct=level=>level<66?0:at(MAP_LIFE_PCT,level);
export const mapDamagePct=level=>level<66?0:at(MAP_DAMAGE_PCT,level);
export const mapBossLifePct=level=>level<66?0:at(MAP_BOSS_LIFE_PCT,level);
// Rarity layers (3.19): lifeMore/damageMore plus speed compensation
// (more speed, less damage per hit).
export const RARITY_LAYERS={
 normal:{lifeMore:0,damageMore:0,speedMore:0},
 magic:{lifeMore:1.48,damageMore:.30,speedMore:.20},
 rare:{lifeMore:3.90,damageMore:.50,speedMore:.33},
 unique:{lifeMore:6.98,damageMore:.70,speedMore:.33},
};
export function magicLevelLifePct(level){
 const table=[[68,75],[65,74],[62,73],[60,72],[57,71],[54,70],[52,69],[49,68],[46,67],[43,66],[41,65],[38,64],[35,63],[33,62],[30,61],[27,60],[24,59],[22,58],[19,57],[16,56],[14,55],[11,54],[8,53],[6,52],[3,51],[1,50]];
 return table.find(([min])=>level>=min)[1];
}
export const rarityLevelLifePct=(rarity,level)=>
 rarity==='magic'?magicLevelLifePct(level):rarity==='rare'?Math.min(100,32+level):0;
export const monsterBaseLife=level=>MONSTER_BASE_LIFE[Math.min(100,Math.max(1,level))-1];
export const monsterBaseDamage=level=>MONSTER_BASE_DAMAGE[Math.min(100,Math.max(1,level))-1];
// Same DefaultMonsterStats rows: armour / evasion / accuracy / experience.
export const MONSTER_BASE_ARMOUR=[
16,23,30,39,48,59,71,84,99,115,133,152,174,198,225,254,286,321,360,402,
449,500,556,616,683,756,835,922,1016,1120,1232,1354,1488,1633,1790,1962,2148,2351,2571,2811,
3070,3352,3658,3990,4350,4740,5163,5621,6118,6656,7238,7869,8552,9290,10090,10955,11890,12902,13996,15178,
16457,17838,19330,20943,22685,24566,26597,28790,31158,33714,36473,39449,42661,46127,49865,53896,58245,62934,67990,73441,
79317,85651,92477,99834,107762,116303,125506,135420,146098,157600,169987,183326,197690,213156,229806,247731,267026,287795,310148,334204];
export const MONSTER_BASE_EVASION=[
67,86,104,124,144,166,188,211,234,259,285,311,339,368,397,428,460,493,527,563,
600,638,677,718,760,804,849,896,944,994,1046,1100,1155,1212,1271,1332,1395,1460,1528,1597,
1669,1743,1819,1898,1979,2063,2150,2239,2331,2426,2524,2626,2730,2837,2948,3063,3180,3302,3427,3556,
3689,3826,3967,4112,4262,4416,4575,4739,4907,5081,5260,5444,5633,5828,6029,6235,6448,6667,6892,7124,
7362,7608,7860,8120,8388,8663,8946,9237,9536,9844,10160,10486,10821,11165,11519,11883,12258,12643,13038,13445];
export const MONSTER_BASE_ACCURACY=[
14,15,15,16,17,18,19,20,21,23,24,25,26,28,29,31,32,34,35,37,
39,41,43,45,47,49,52,54,57,59,62,65,68,71,74,77,81,84,88,92,
96,100,105,109,114,119,124,129,135,140,146,152,159,165,172,179,187,195,203,211,
220,229,238,247,257,268,279,290,301,314,326,339,352,366,381,396,412,428,444,462,
480,499,518,538,559,580,603,626,650,675,701,728,755,784,814,845,877,910,945,980];
export const MONSTER_BASE_EXPERIENCE=[
20,20,25,38,51,67,88,113,141,173,211,250,297,347,402,461,526,596,668,748,
831,921,1013,1113,1216,1325,1437,1560,1685,1812,1950,2089,2235,2386,2543,2705,2873,3045,3227,3407,
3597,3796,3993,4203,4415,4634,4854,5086,5318,5561,5808,6064,6324,6585,6859,7134,7413,7703,7996,8265,
8525,8781,9032,9283,9532,9773,10014,10255,10487,10720,10949,11170,11388,11601,11804,12004,12192,12377,12549,12712,
12863,13006,13132,13250,13352,13440,13512,13569,13609,13633,13639,13627,13598,13549,13483,13396,13293,13170,13029,0];
const atLevel=(table,level)=>table[Math.min(100,Math.max(1,level))-1];
export const monsterBaseArmour=level=>atLevel(MONSTER_BASE_ARMOUR,level);
export const monsterBaseEvasion=level=>atLevel(MONSTER_BASE_EVASION,level);
export const monsterBaseAccuracy=level=>atLevel(MONSTER_BASE_ACCURACY,level);
export const monsterBaseExperience=level=>atLevel(MONSTER_BASE_EXPERIENCE,level);
// Original hit chance (3.16+): 1.25*accuracy/(accuracy+(evasion/5)^0.9),
// capped 5%..100%.
export const hitChanceVsEvasion=(accuracy,evasion)=>
 Math.min(1,Math.max(.05,1.25*accuracy/(accuracy+Math.pow(Math.max(0,evasion)/5,.9))));
// Original armour reduction vs a physical hit: armour/(armour+5*damage);
// monster physical damage reduction caps at 75% (player cap is 90%).
export const armourReductionVsHit=(armour,damage)=>
 damage>0?Math.min(.75,Math.max(0,armour)/(Math.max(0,armour)+5*damage)):0;
// Monster base critical: 5% chance, 130% multiplier, all rarities.
export const MONSTER_BASE_CRIT_CHANCE=.05;
export const MONSTER_BASE_CRIT_EXTRA=.3;
// Boss resistance group (ActBoss/MapBoss) by campaign part; maps=endgame.
export const bossResistance=(act,inMap)=>inMap||act>10
 ?{fire:.4,cold:.4,lightning:.4,chaos:.25}
 :act<=5?{fire:.15,cold:.15,lightning:.15,chaos:.07}
 :{fire:.3,cold:.3,lightning:.3,chaos:.2};
// Converted elemental damage multiplier for monsters: 0% more at level
// <=20, +5% per level from 21, capped 300% more (x4) at level 80+.
export const monsterConversionMore=level=>
 level<=20?0:Math.min(3,(level-20)*.05);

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

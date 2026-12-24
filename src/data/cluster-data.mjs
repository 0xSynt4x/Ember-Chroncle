// 独立于战斗随机流：读档和预览只由珠宝种子、尺寸决定。
const clusterPaths = [[-1,0,0,1,2], [-1,0,0,2], [-1,0,0]];
const clusterStars = [
  ['余火','伤害 +5%',{damagePct:.05}],
  ['泉脉','最大生命 +3%',{hpPct:.03}],
  ['岩衣','护甲 +18',{armor:18}],
  ['晨露','每秒生命回复 +0.6',{regen:.6}],
  ['棱光','元素抗性 +2%',{resistance:.02}],
  ['生息','最大生命 +12',{maxHp:12}],
  ['急流','攻击速度与施法速度各 +2%',{attackSpeed:.02,castSpeed:.02}],
  ['星芒','暴击倍率 +7%',{critMulti:.07}],
];
const clusterHearts = [
  ['焰潮','伤害 +9%，攻击速度与施法速度各 +2%',{damagePct:.09,attackSpeed:.02,castSpeed:.02}],
  ['山根','最大生命 +6%，护甲 +20',{hpPct:.06,armor:20}],
  ['极昼','基础暴击率 +1%，暴击倍率 +10%',{critChance:.01,critMulti:.1}],
  ['长明','元素抗性 +3%，每秒生命回复 +1',{resistance:.03,regen:1}],
];

export function clusterNodes(seed,size){
  if(!Number.isInteger(size)||size<0||size>2) throw new RangeError('星团尺寸应为 0、1 或 2');
  let state=(seed>>>0)^Math.imul(size+1,0x9e3779b9);
  function draw(pool){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    const roll=Math.imul(state^(state>>>16),0x85ebca6b)>>>0;
    return pool.splice(roll%pool.length,1)[0];
  }
  const stars=clusterStars.slice(), hearts=clusterHearts.slice();
  return clusterPaths[size].map((parent,i,paths)=>{
    if(i===paths.length-1 && size<2){
      const child=size===0?'中型':'小型';
      return {name:`${child}子插槽`,text:`最大生命 +6，可嵌入${child}星团珠宝`,stats:{maxHp:6},parent};
    }
    const core=i===paths.length-1 || (size===0 && i===3);
    const [name,text,stats]=draw(core?hearts:stars);
    return {name:core?`${name}核心`:name,text,stats:{...stats},parent};
  });
}

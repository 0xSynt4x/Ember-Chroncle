import {hasManaFlask,manaFlaskBase} from './combat/mana-flask.mjs';
import {wardrobe,bagCard,bagItems,bagSettingsPanel,emptyBag,itemDetail,influenceName,gridCell,organizeBag} from './items/wardrobe.mjs';
import {abyssSocketCount} from './game/abyss.mjs';
import {shopView,shopGemTip} from './ui/shop-view.mjs';
import {BAG_CELLS,GRID_GAP,GRID_PAD,columnsForWidth,stashDisplayCols,bagLayout,bagOccupiedCells,bagDataPos,stashDataPos,dropVerdict,itemSize,ensureGridLayout,bagPageCount,stashPageCount} from './ui/bag-grid.mjs';
import {sellPreview,shopEntry} from './items/shop.mjs';
import {vendorValue,gainsText} from './items/vendor.mjs';
import {CURRENCY_GROUPS} from './data/currency-data.mjs';
import {awakeningCandidates} from './items/currency-crafting.mjs';
import {makeSandbox,sandboxEntry,sandboxBanner} from './core/sandbox.mjs';
import {gearView,editGear,filterGearBases,updateGearTiers} from './core/sandbox-gear.mjs';
import {dummyView} from './ui/dummy-view.mjs';
import {mapHuntView} from './ui/map-hunt-view.mjs';
import {strategyView,strategyLog} from './ui/strategy-view.mjs';
import {comparePlans,planAction} from './game/forecast.mjs';
import {forecastView} from './ui/forecast-view.mjs';
import {exportBuild,importBuild,buildsView,library,changeLibrary} from './core/builds.mjs';
import {upgradeView} from './ui/upgrade-view.mjs';
import {survivalReport} from './core/engine.mjs';
import {survivalReportView} from './ui/survival-report-view.mjs';
import {runDummy} from './core/engine.mjs';
import {corruptionView} from './ui/corruption-view.mjs';
import {corruptionError} from './items/corruption.mjs';
import {VERSION,CLASSES,SKILLS,SLOTS,ZONES,TREE_NODES,CURRENCIES,STAT_NAMES,RATIO_STATS,SUPPORTS,MAP_MODS} from './core/data.mjs';
import {createGame,getStats,advanceGame,perform,serializeGame,deserializeGame,estimateOffline,xpForLevel,passivePoints,monsterStats,craftPreflight,bulkSalvagePlan,tacticState,ascTree,ascPoints} from './core/engine.mjs';
import {bountyView} from './ui/hunt-view.mjs';
import {mountJewels} from './ui/jewel-view.mjs';
import {legendView} from './ui/legend-view.mjs';
import {gearIcon,slotIconName} from './ui/gear-art.mjs';
import {unveilView} from './ui/unveil-view.mjs';
import {benchView} from './ui/bench-view.mjs';
import {unveilOffer} from './items/unveil.mjs';
import {bountyOptions} from './game/bounty.mjs';
import {hero,fire,sparks} from './combat/actors.mjs';
import {mountScenery as paintScenery,scenery} from './game/scenery.mjs';
import {landscape} from './game/stage.mjs';
import {expeditionView} from './ui/expedition-view.mjs';
import {field,syncField,routeTools,updateClaims} from './game/field.mjs';
import {effectiveSupports} from './items/sockets.mjs';
import {mapRiskText} from './game/map-risk.mjs';
import {enemyCritMultiplier} from './combat/player-ailments.mjs';
import {stageStatusDock} from './ui/stage-status.mjs';

import {gemProgress,gemXpForLevel,effectiveGemLevel,currentArea,mapBonuses,experienceRewards,experienceSafeRange} from './core/systems.mjs';
import {CLASS_RULES,WEAPON_TYPES,canUseWeapon,weaponNames} from './core/class-rules.mjs';
import {CLASS_START_NODES,rankedTalentSearch} from './core/talent-tree.mjs';
import {masteryClusters,masteryUnlocked,masteryEffect,clusterForGroup,masterySelectable} from './core/mastery.mjs';
import {LOOT_TUNING,diminishedBonus,quantityMultiplier,rarityMultiplier,rarityShares} from './core/loot-tuning.mjs';
import {createTalentView} from './ui/talent-view.mjs';
import {CharacterStore,validateCharacterName} from './core/character-store.mjs';
import {equipmentHover} from './ui/equipment-hover.mjs';
import {renderSkillTiles,bindSkillCodexFilters,updateGemTileEffects,gemTileTip} from './ui/skill-tiles.mjs';
import {flaskBase,flaskChargesMax,flaskChargesUse,flaskDuration,flaskAffixLabel,FLASK_CRAFT_CURRENCIES,FLASK_MODES,flaskModeName} from './items/flasks.mjs';
import {tinctureBase,isTincture,tinctureAffixLabel,tinctureImplicitLabels} from './items/tinctures.mjs';
import {uniqueFlaskDisplayLines} from './items/unique-flasks.mjs';
import {POB_PERSISTENT_EFFECT_GEMS} from './skills/pob-persistent-effect-rules.mjs';
import {SALVAGE_MODES,refundCost,isRingSlot} from './core/engine.mjs';
import {auraView} from './ui/aura-view.mjs';
import {defenseRows,mitigationText} from './ui/defense-view.mjs';
import {impaleText} from './ui/impale-view.mjs';
import {warcryView,updateWarcryView} from './ui/warcry-view.mjs';
import {affixes,usedAffixGroups} from './items/source-mods.mjs';
import {pobSpecialModsForItem,pobModText,isPobRestrictionAffix} from './items/pob-mods.mjs';
import {pobUniqueLines} from './items/pob-uniques.mjs';
import {orbView,orbText} from './ui/orb-view.mjs';
import {socketView} from './ui/socket-view.mjs';
import {craftStageView,craftPanelTabs,CONFIRM_CURRENCIES,diffRolls} from './ui/craft-stage-view.mjs';
import {socketInfo} from './items/sockets.mjs';
import {recoupRates} from './combat/recoup.mjs';
import {allyView,allyText,hasMinionSkill} from './ui/ally-view.mjs';
import {outgoing} from './combat/defense.mjs';
import {canRecharge,paymentPool} from './combat/survival.mjs';
import {damageView} from './ui/damage-view.mjs';
import {renderCharacterAttributes} from './ui/character-attributes-view.mjs';
import {gemLoadoutView,gemInstanceTip,pickGemSocket,clearGemSocketSelection,focusGem,openGemPicker,closeGemPicker,setGemPickerPage,gemPickerOpen,resolveGemDrop} from './ui/gem-loadout-view.mjs';

const $=selector=>document.querySelector(selector);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const numberFormat=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:1});
const num=n=>numberFormat.format(n);
const pct=n=>`${+(n*100).toFixed(1)}%`;
function experienceDescription(map=state.activeMap?.item){const xp=experienceRewards(state,map);return `区域 Lv.${xp.areaLevel} · 等级差经验 ${pct(xp.multiplier)} · 普通怪 ${xp.normal} / 首领 ${xp.boss} 经验${xp.multiplier<1?' · 等级差较大，经验已衰减':''}`;}
let tooltipId=0;
function hint(text,label='查看说明'){
  const id=`tip-${++tooltipId}`;
  return `<span class="tooltip-wrap"><button type="button" class="tooltip-trigger" data-action="toggle-tooltip" aria-label="${esc(label)}" aria-describedby="${id}" aria-expanded="false">${icon('info')}</button><span id="${id}" role="tooltip" class="tooltip-copy">${esc(text)}</span></span>`;
}
function dismissTooltip(wrap,suppress=false){wrap.classList.remove('is-open');if(suppress&&wrap.matches(':hover,:focus-within'))wrap.classList.add('is-dismissed');wrap.querySelector('.tooltip-trigger')?.setAttribute('aria-expanded','false');const currency=wrap.querySelector('[data-currency-tooltip]');if(currency)equipmentHints.toggleExtra(currency,false);}
function ruleChip(text,label='规则'){return `<div class="rule-chip"><span class="rule-chip-label">${icon('info')}${label}</span>${hint(text,`${label}说明`)}</div>`;}
function enemyStatuses(){const e=state.enemy;if(!e)return '<span class="muted">当前没有敌人状态</span>';const tags=(e.ailments||[]).map(a=>{const type=({physical:'物理',fire:'火焰',cold:'冰冷',lightning:'闪电',chaos:'混沌'})[a.damageType];const label=a.kind==='native-dot'?`${type||'原生'}持续伤害`:({poison:'中毒',bleed:'流血',ignite:'点燃',burn:'燃烧地面',decay:'衰败',caustic:'腐蚀'})[a.kind]||a.kind;return `${label} ${Math.ceil(a.remaining)}秒`;});if(e.chillTime>0)tags.push(`冰缓 ${Math.ceil(e.chillTime)}秒`);if(e.shockTime>0)tags.push(`感电 ${Math.ceil(e.shockTime)}秒`);if(e.stun>0)tags.push(`眩晕 ${Math.ceil(e.stun)}秒`);if(e.reaveStacks)tags.push(`破空 ×${e.reaveStacks}`);return tags.length?tags.map(t=>`<span class="status-tag">${esc(t)}</span>`).join(''):'';}
function combatRiskData(stats=getStats(state)){
  const map=state.activeMap?.item;
  const ailments=Object.fromEntries(Object.entries(state.playerAilments||{}).filter(([key,remaining])=>key!=='rate'&&typeof remaining==='number'&&remaining>0));
  if(state.playerAilments?.bleeds?.length)ailments.bleeds=state.playerAilments.bleeds;
  return {map:map?{id:map.id,tier:map.tier,mods:map.mods.map(mod=>{const def=MAP_MODS.find(entry=>entry.id===mod.id);return def?mapRiskText(map,def,mod.value):'';}).filter(Boolean)}:null,enemyCritChance:stats.enemyCritChance||0,enemyCritMultiplier:enemyCritMultiplier(stats),playerAilments:ailments};
}
function supportManaNames(stats){
  const layout=stats.gemLayout;
  const ids=effectiveSupports(state,layout);
  const manual=new Set(layout.active);
  const names=new Map();
  for(const id of ids){
    const gem=SUPPORTS.find(support=>support.id===id);
    if(!gem)continue;
    if(!names.has(gem.name))names.set(gem.name,new Set());
    const sources=names.get(gem.name);
    if(manual.has(id))sources.add('手动');
    if(layout.grants.some(grant=>grant.id===id&&!grant.reason))sources.add('装备');
    if(layout.builtin===id)sources.add('固有');
  }
  return [...names].map(([name,sources])=>`${name}（${[...sources].join('＋')}）`).join('、');
}
function combatTelemetry(){const rows=state.combatTelemetry||[];return `<div class="combat-telemetry" id="combat-telemetry"><div class="combat-hit" id="combat-hit">${state.lastHit?`最近命中 ${num(state.lastHit.amount)}${state.lastHit.crit?' · 暴击':''}`:'等待首次命中'}</div><p class="muted">近八次击杀 · 实际伤害不计溢出</p><div class="telemetry-list">${rows.slice(-8).reverse().map(k=>`<div class="telemetry-row" data-telemetry-id="${esc(k.name)}" data-kill-dps="${k.dps}" data-direct="${k.direct}" data-dot="${k.dot}" data-cull="${k.cull}" data-total="${k.total}"><span>${esc(k.name)}${k.isBoss?' · 首领':''}</span><span>${num(k.seconds)}秒 · ${num(k.dps)} DPS</span><small>直击 ${num(k.direct)} · 持续 ${num(k.dot)} · 终结 ${num(k.cull)} · 合计 ${num(k.total)}</small></div>`).join('')||'<span class="muted">完成击杀后显示近 8 场实战效率</span>'}</div></div>`;}
const time=n=>`${String(Math.floor(n/60)).padStart(2,'0')}:${String(Math.floor(n%60)).padStart(2,'0')}`;
const duration=n=>n>=3600?`${(n/3600).toFixed(1)} 小时`:n>=60?`${Math.floor(n/60)} 分钟`:`${Math.floor(n)} 秒`;
const rarityNames={normal:'普通',magic:'魔法',rare:'稀有',unique:'传奇'};
const skillColor=skill=>({flame:'#f39a66',snow:'#85d4ed',bolt:'#e6c976',ghost:'#be9df1',spark:'#c99af1',sun:'#edbb70',axe:'#ef9180',swords:'#ef7e87',dagger:'#ce97cb',wind:'#7dd4df',bow:'#83b8f5'}[skill.icon]||'#83b8f5');
const currencyColors={transmute:'#83b8f5',alteration:'#97bdec',augment:'#82c8dc',regal:'#d4a5dd',alchemy:'#edbb70',chaos:'#be9df1',exalt:'#f39a66',divine:'#f5dc9e',scour:'#7dd4df',annul:'#d790ac',blessed:'#e8c7ae',whetstone:'#b6c7de',armourer:'#a5bdd2',chisel:'#b8a9ec'};
for(const [i,c] of CURRENCIES.entries())currencyColors[c.id]??=`hsl(${(i*47+200)%360} 72% 74%)`;
const currencyIcons={transmute:'spark',alteration:'refresh',augment:'plus',regal:'crown',alchemy:'potion',chaos:'fire',exalt:'sun',divine:'sun',scour:'refresh',annul:'close',blessed:'spark',whetstone:'swords',armourer:'shield',chisel:'mountain',chance:'compass',bauble:'potion',gemcutter:'gem',regret:'refresh',horizon:'compass',harbinger:'mountain',vaal:'fire',sacred:'shield',ancient:'clock',mirror:'copy',fracture:'swords',binding:'gem','veiled-chaos':'eye','veiled-exalt':'eye',shaper:'spark',elder:'moon',crusader:'swords',redeemer:'crown',hunter:'bow',warlord:'axe',awakener:'spark',dominance:'crown','eldritch-chaos':'spark','eldritch-exalt':'sun','eldritch-annul':'close',conflict:'swords','lesser-ember':'flame','lesser-ichor':'bleed','greater-ember':'fire','greater-ichor':'eye','grand-ember':'sun','grand-ichor':'potion','exceptional-ember':'crown','exceptional-ichor':'spark','tainted-chaos':'fire','tainted-exalt':'sun','tainted-whetstone':'swords','tainted-armourer':'shield','tainted-teardrop':'bleed','tainted-mythic':'crown','tainted-jeweller':'gem','tainted-fusing':'gem','tainted-chromatic':'gem',};
const paths={
  bleed:'<path d="M12 2C10 6 5 11 5 15a7 7 0 0 0 14 0c0-4-5-9-7-13ZM9 15q0 3 3 3"/>',
  potion:'<path d="M8 3h8M10 3v6l-6 8q-2 4 3 4h10q5 0 3-4l-6-8V3M7 14q3-2 6 0t4 0"/>',
  spellGuard:'<path d="m12 2 9 4v6q0 6-9 10-9-4-9-10V6ZM12 6v11M7 11h10"/>',
  barrier:'<path d="M12 2 3 7v10l9 5 9-5V7Zm0 4-4 6 4 6 4-6Z"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5Z"/>',
  bag:'<path d="M6 7h12l2 13H4L6 7Z"/><path d="M9 8V5a3 3 0 0 1 6 0v3M8 12h8M9 16h6"/>',
  tree:'<circle cx="12" cy="12" r="2.5"/><circle cx="12" cy="3" r="1.5"/><circle cx="20" cy="8" r="1.5"/><circle cx="19" cy="19" r="1.5"/><circle cx="5" cy="19" r="1.5"/><circle cx="4" cy="8" r="1.5"/><path d="M12 4.5v5M18.5 8.8l-4.3 2M17.8 17.8l-4-4M6.2 17.8l4-4M5.5 8.8l4.3 2"/>',
  book:'<path d="M3 4h6a3 3 0 0 1 3 3v14a4 4 0 0 0-4-2H3V4ZM21 4h-6a3 3 0 0 0-3 3v14a4 4 0 0 1 4-2h5V4Z"/><path d="M6 8h3M15 8h3M6 12h3M15 12h3"/>',
  crown:'<path d="m3 7 5 5 4-8 4 8 5-5-3 12H6L3 7ZM7 22h10"/>',
  hammer:'<path d="m13 3 8 8-4 4-8-8 4-4ZM11 9 3 17a2.8 2.8 0 0 0 4 4l8-8M7 4l3-3M20 14l3-3"/>',
  scroll:'<path d="M6 3h12v14a3 3 0 0 1-3 3H6V3ZM6 3H4a2 2 0 0 0 0 4h2M15 20a3 3 0 0 1-3-3h8a3 3 0 0 1-3 3ZM9 7h6M9 11h6"/>',
  settings:'<path d="m9 3-.5 3-2 1.2-3-.8L2 10l2.5 2v2L2 16l1.5 3.6 3-.8 2 1.2.5 3h4l.5-3 2-1.2 3 .8L21 16l-2.5-2v-2L21 10l-1.5-3.6-3 .8-2-1.2-.5-3Z" transform="translate(1 -1) scale(.95)"/><circle cx="12" cy="12" r="3"/>',
  coin:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="6"/><path d="M12 7v10M15 9h-5a2 2 0 0 0 0 3h3a2 2 0 0 1 0 3H9"/>',
  gem:'<path d="m7 3-5 6 10 13L22 9l-5-6H7ZM2 9h20M7 3l5 19 5-19M7 9l5-6 5 6"/>',
  spark:'<path d="m12 2 2.7 7.3L22 12l-7.3 2.7L12 22l-2.7-7.3L2 12l7.3-2.7L12 2ZM19 2v4M17 4h4"/>',
  check:'<path d="m5 12 4 4L20 5"/>',
  chevron:'<path d="m9 5 7 7-7 7"/>',
  arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',
  outward:'<path d="M6 18 18 6M7 6h11v11"/>',
  play:'<path d="m8 4 12 8-12 8V4Z"/>',
  pause:'<path d="M7 4h3v16H7ZM15 4h3v16h-3Z"/>',
  fire:'<path d="M12 2c1 6 7 8 7 13a7 7 0 0 1-14 0c0-3 2-5 4-7 0 4 2 4 2 4 2-3 1-7 1-10Z"/><path d="M12 13c0 3 3 4 3 6a3 3 0 0 1-6 0c0-2 2-3 3-6Z"/>',
  flame:'<path d="M12 2c1 6 7 8 7 13a7 7 0 0 1-14 0c0-3 2-5 4-7 0 4 2 4 2 4 2-3 1-7 1-10Z"/>',
  sword:'<path d="m18 2 4 0 0 4L8 20l-4-4L18 2ZM3 13l8 8M2 22l4-4M8 16 19 5"/>',
  swords:'<path d="m3 2 4 1 13 16-3 3L3 6V2ZM21 2l-4 1L4 19l3 3L21 6V2ZM2 15l7 7M15 22l7-7"/>',
  axe:'<path d="M5 22 17 2M9 5l5-3c4 0 7 2 8 6l-5 5-8-8ZM3 12l6 3"/>',
  bow:'<path d="M5 3c15 0 15 18 0 18L5 3ZM5 3l8 9-8 9M2 12h20m-4-4 4 4-4 4"/>',
  shield:'<path d="M12 2 21 5v7c0 5-9 10-9 10S3 17 3 12V5l9-3ZM12 6v11M7 10h10"/>',
  heart:'<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
  bolt:'<path d="M13 2 4 14h7l-1 8 10-13h-7l1-7Z"/>',
  crosshair:'<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 1v5M12 18v5M1 12h5M18 12h5"/>',
  wind:'<path d="M3 7h12a3 3 0 1 0-3-3M2 12h17a3 3 0 1 1-3 3M4 17h5a3 3 0 1 1-3 3"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3M4.2 4.2l2 2M17.8 17.8l2 2M19.8 4.2l-2 2M6.2 17.8l-2 2"/>',
  skull:'<path d="M8 21v-5a8 8 0 1 1 8 0v5H8ZM12 17v4"/><circle cx="8" cy="10" r="1.5"/><circle cx="16" cy="10" r="1.5"/><path d="m11 14 1-2 1 2"/>',
  ghost:'<path d="M4 21V10a8 8 0 1 1 16 0v11l-4-3-4 3-4-3-4 3Z"/><path d="M8 9v3M16 9v3"/>',
  dagger:'<path d="m17 2 5 0-1 5-9 9-4-4 9-10ZM5 9l10 10M2 22l7-7M3 21l2 2"/>',
  snow:'<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M3 10l4-1-1-4M21 14l-4 1 1 4M6 19l1-4-4-1M18 5l-1 4 4 1"/>',
  helmet:'<path d="M4 17v-5a8 8 0 0 1 16 0v5l-6 4v-9h-4v9l-6-4ZM12 2v5M4 15l6 2M14 17l6-2"/>',
  body:'<path d="m8 3 4 3 4-3 6 5-4 4v9H6v-9L2 8l6-5ZM8 3l4 8 4-8M12 11v10"/>',
  gloves:'<path d="M6 21 3 12a2 2 0 0 1 3-2l2 3V4a1.5 1.5 0 0 1 3 0v7-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7l-3 6H6Z"/>',
  boots:'<path d="M7 3h10v10l5 3v5H3v-7l4-3V3ZM7 7h10M3 17h19"/>',
  belt:'<path d="M2 8h20v9H2V8ZM9 6h7v13H9V6ZM12 12h6"/>',
  amulet:'<path d="M4 3c0 10 16 10 16 0M12 10v4m0-1 5 5-5 5-5-5 5-5Z"/>',
  ring:'<circle cx="12" cy="15" r="7"/><path d="m8 3 4-2 4 2-4 6-4-6ZM8 3h8"/>',
  wand:'<path d="m3 21 11-11M17 3l1.2 3.3L21.5 7.5l-3.3 1.2L17 12l-1.2-3.3L12.5 7.5l3.3-1.2L17 3Z"/>',
  staff:'<path d="M5 22 13.5 9"/><circle cx="16.5" cy="5.5" r="3.8"/><path d="M16.5 3v5M14 5.5h5"/>',
  sceptre:'<path d="M12 22v-9M6 13 4.5 4 9 8l3-5 3 5 4.5-4L18 13H6Z"/>',
  claw:'<path d="M4 22c-1-7 0-13 4-19M11 22c-1-8 0-14 3-20M18 22c0-7 1-12 3-16M3 22h18"/>',
  quiver:'<path d="M7 10h11l-1.5 11h-8L7 10Z"/><path d="M10 10 7.5 3M14.5 10 15.5 3M5.5 6 7.5 3l1.8 2.6M13.7 5.6 15.5 3l1.6 2.8M7.6 15h9.6"/>',
  map:'<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5ZM9 3v16M15 5v16"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
  eye:'<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7v1"/>',
  close:'<path d="m5 5 14 14M19 5 5 19"/>',
  trash:'<path d="M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14M10 11v6M14 11v6"/>',
  plus:'<path d="M12 4v16M4 12h16"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4M12 14v3"/>',
  download:'<path d="M12 2v14m-5-5 5 5 5-5M4 15v6h16v-6"/>',
  upload:'<path d="M12 16V2m-5 5 5-5 5 5M4 15v6h16v-6"/>',
  refresh:'<path d="M20 8A8.5 8.5 0 0 0 5 5L2 8M2 2v6h6M4 16a8.5 8.5 0 0 0 15 3l3-3m0 6v-6h-6"/>',
  mountain:'<path d="m2 20 8-16 5 10 3-6 5 12H2ZM7 10l3 2 3-2"/>',
  trophy:'<path d="M7 3h10v7a5 5 0 0 1-10 0V3ZM7 5H3v3a4 4 0 0 0 4 4M17 5h4v3a4 4 0 0 1-4 4M12 15v6M7 22h10"/>',
};
function icon(name,cls=''){return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.spark}</svg>`;}
const slotIcon=slotIconName;
const itemIcon=gearIcon;
const characterName=()=>characterStore?.characters.find(c=>c.id===activeCharacterId)?.name||'烬行者';
const itemProtected=item=>item?.protected===true;
const itemCrafted=item=>(item?.prefixes||[]).some(a=>a.crafted)||(item?.suffixes||[]).some(a=>a.crafted)||!!item?.bench;
let stashPage=1,bagPage=1,stashCols=12;
const bagFilters=()=>({rarity:inventoryFilter,slot:slotFilter,query:bagQuery,stashPage,bagPage,stashCols});
// 仓库固定 12 列 × 20 行（竖版，格子与行囊同尺寸）。
function measureStashCols(){
  const grid=$('#main-content .stash-grid');if(!grid)return;
  const cell=parseFloat(getComputedStyle(grid).getPropertyValue('--cell'))||48;
  const cols=stashDisplayCols(columnsForWidth(grid.clientWidth,cell));
  if(cols!==stashCols){stashCols=cols;render();}
}
let stashResizeTimer;
window.addEventListener('resize',()=>{clearTimeout(stashResizeTimer);stashResizeTimer=setTimeout(()=>{if(view==='inventory')measureStashCols();},150);});
const filteredInventoryItems=()=>bagItems(state,bagFilters());
function bagTarget(item){
  if(view!=='inventory')return;
  if(isRingSlot(item.slot)&&isRingSlot(slotFilter))return slotFilter;
  if(slotFilter==='offhand'&&item.slot==='weapon')return 'offhand';
}
const brandMark='<svg class="brand-mark" viewBox="0 0 38 56" fill="none" aria-hidden="true"><path d="m19 2 11 19-8-2 8 18-11 16L7 36l6-14-6 3L19 2Z" stroke="currentColor" stroke-width="1.3"/><path d="m19 21 4 16-5 9-5-9 6-16Z" fill="currentColor"/><path d="M4 52h30M19 0v8" stroke="currentColor" stroke-width=".7"/></svg>';
function titleScene(s){
  const id=s?.classId||'ranger';
  return `<div class="frontispiece" aria-hidden="true">${scenery(0,'title')}<div class="wanderer">${hero(id,s?.equipment?.weapon?.weaponType||CLASS_RULES[id].weapon)}</div>${fire}${sparks}</div>`;
}
function mountScenery(){
  // Illustrations are optional: a lost canvas context must never interrupt saving or input.
  try{paintScenery();}catch(error){console.warn('区域插画不可用，使用夜幕底色。',error);}
}

let state=null,offline=null,saveWarning='',characterStore=null,activeCharacterId=null,startScreen='characters',pendingBulkSalvage=null,pendingCharacterName='';
let formal=null,sandSlot='helmet';
function switchSandbox(mode,build){
  if(mode==='exit'){
    if(!formal)return;
    state=formal;formal=null;
  }else{
    if(formal?!build:!save())return;
    const copy=build||makeSandbox(state,mode==='max');formal??=state;state=copy;sandSlot='helmet';
  }
  importRequest++;closeModal();closeShop();talentView.reset();resetSelections();view='tree';
  lastTick=performance.now();seenLevel=state.level;seenKills=state.kills;seenZone=state.zoneId;seenHighestZone=state.highestZone;seenFinalBoss=state.bosses[11];
  render();window.scrollTo(0,0);
  if(!formal&&save())toast('已回到正式角色，试配已丢弃。');
}
function refreshRoster(){
  if(state)return;
  try{characterStore=new CharacterStore(localStorage);saveWarning='';}
  catch(error){characterStore=null;saveWarning=`存档未能恢复：${error.message}`;}
}
let pendingClass=null;
let view='explore',qualityMode=false,inventoryFilter='all',slotFilter='all',bagQuery='',craftId=null,selectedMapId=null,craftPanelTab='currency',repeatCraft=null,pendingCraftDiff=null,lastCraftResult='',lastTick=performance.now(),lastSave=Date.now(),toastTimer;
const talentView=createTalentView({getState:()=>state,act:(...args)=>act(...args),icon,openModal:(...args)=>openModal(...args),toast:(...args)=>toast(...args)});
const navItems=[['explore','compass','荒野探索'],['inventory','bag','装备行囊'],['tree','tree','天赋星图'],['skills','book','技能典籍'],['craft','hammer','铸造工坊'],['shop','coin','商店'],['maps','mountain','世界图鉴']];
const viewTitles={character:['角色档案','查看当前角色的属性、技能与装备。'],maps:['世界图鉴','地图与区域。'],explore:['荒野探索','自动战斗、战利品与区域进度。'],inventory:['装备行囊','筛选、查看并装备战利品。'],tree:['天赋星图','从职业起点出发，构建独特流派。'],skills:['技能典籍','装配技能与辅助，持续升级。'],craft:['锻造工坊','使用通货重铸装备与地图。'],journal:['旅途纪事','近期战斗与旅程统计。'],settings:['旅途设置','挂机偏好与存档。'],balance:['战斗推演','查看角色属性与战斗规则。']};

const equipmentHints=equipmentHover({getItem:id=>state?findItem(id):null,content:equipmentAffixes,extraSelector:'[data-gem-tile],[data-shop-gem],[data-currency-tooltip],[data-flask-tip],[data-tip]',extraContent:el=>{
  if(el.dataset.tip)return `<div class="text-tip">${esc(el.dataset.tip).replace(/\n/g,'<br>')}</div>`;
  if(el.matches('[data-currency-tooltip]')){
    const currency=CURRENCIES.find(c=>c.id===el.dataset.currencyTooltip),isMap=el.dataset.map==='true';
    const item=isMap?state.maps.find(m=>m.id===el.dataset.id):findItem(el.dataset.id);
    return currency?currencyDescription(currency,item,isMap):'';
  }
  if(el.dataset.flaskTip){
    const slot=(state.flasks||[]).find(x=>x.flask?.id===el.dataset.flaskTip);
    const flask=slot?.flask||(state.flaskBag||[]).find(f=>f.id===el.dataset.flaskTip);
    return flask?flaskTip(flask,slot):'';
  }
  if(el.dataset.shopGem){
    const entry=shopEntry(el.dataset.shopGem);
    return entry?shopGemTip(state,entry,icon):'';
  }
  if(el.dataset.gemInstance)return gemInstanceTip(state,el.dataset.gemInstance,icon,el.dataset.gemNote||'');
  const id=el.dataset.gemTile,g=[...SKILLS,...SUPPORTS,...POB_PERSISTENT_EFFECT_GEMS].find(x=>x.id===id);
  return g?gemTileTip(state,g,SKILLS.includes(g)?'skill':'support',icon,getStats(state)):'';
},extraClass:el=>el.dataset.tip?'text-tooltip':el.matches('[data-currency-tooltip]')?'currency-tooltip':el.dataset.flaskTip?'flask-tooltip':'gem-tooltip',onHide:el=>{
  if(!el.matches('[data-currency-tooltip]'))return;
  el.closest('.currency-entry')?.classList.remove('is-open');
  el.setAttribute('aria-expanded','false');
}});
function renderCharacters(){
  refreshRoster();talentView.destroy();
  startScreen='characters';document.body.dataset.view='characters';hideEquipmentTooltip();
  const characters=characterStore?.characters||[];
  const deleteButton=c=>`<button class="roster-delete" type="button" data-action="delete-character" data-id="${esc(c.id)}" aria-label="删除存档：${esc(c.name)}" data-tip="删除存档">${icon('trash')}</button>`;
  let lead;try{if(characters.length)lead=characterStore.load(characters[0].id);}catch{/* unreadable records stay visible */}
  $('#app').innerHTML=`<main class="creation-page roster-page" id="main">${titleScene(lead)}
    <header class="creation-head"><div class="roster-sigil">${brandMark}营火之间</div><h1>余烬纪元</h1>
    <p class="intro">${characters.length?'选择角色，继续旅途。':'黑潮退尽，海岸上还亮着一簇火。'}</p></header>${saveWarning?`<p class="notice">${esc(saveWarning)}</p>`:''}<div class="roster-grid">${characters.map(c=>{
    try{const s=characterStore.load(c.id),cls=CLASSES.find(cls=>cls.id===s.classId),asc=cls.ascendancies.find(a=>a.id===s.ascendancy);return `<div class="roster-entry"><button class="panel roster-card" style="--class-color:${cls.color}" data-action="select-character" data-id="${esc(c.id)}">${hero(cls.id,s.equipment.weapon?.weaponType,true)}<span><span class="eyebrow">Lv.${s.level} · ${cls.name}${asc?' · '+asc.name:''}</span><strong>${esc(c.name)}</strong><span>${esc(currentArea(s).name)} · 击败 ${num(s.kills)} 个敌人</span><small>${s.running?'冒险中 · 进入后结算离线收益':'营火休息中'} · ${new Date(s.lastSaved).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})}</small></span>${icon('arrow')}</button>${deleteButton(c)}</div>`;}
    catch{return `<div class="roster-entry"><article class="panel roster-card"><span><strong>${esc(c.name)}</strong><span class="red">存档暂时无法读取，原始数据已保留。</span></span></article>${deleteButton(c)}</div>`;}
  }).join('')}<button class="panel roster-card roster-new" data-action="new-character" ${!characterStore?'disabled':''}>${icon('spark')}<span><strong>新建角色</strong><span>七种职业 · 每位角色独立保存</span></span>${icon('arrow')}</button></div><div class="roster-foot">${icon('clock')}本地存档 · 最多 8 小时离线冒险</div></main>`;
  mountScenery();
}
function resetSelections(){
  selectedMapId=craftId=pendingBulkSalvage=pendingImport=null;inventoryFilter=slotFilter='all';bagQuery='';
  seenRoute=routeKey();seenBossKills=state.bossKills;seenDeaths=state.deaths;
  seenRetained=state.lootStats?.retained||0;seenLog=state.log.at(-1)?.id;
  seenMap=state.activeMap?.item.id;seenGemLevels=Object.values(state.gems).map(g=>g.level).join(',');
}
function enterCharacter(next,id){
  state=next;activeCharacterId=id;offline=null;
  const elapsed=Math.min(28800,Math.max(0,(Date.now()-state.lastSaved)/1000));
  talentView.reset();view='explore';lastTick=performance.now();seenLevel=state.level;seenKills=state.kills;seenZone=state.zoneId;seenMap=null;seenGemLevels='';seenHighestZone=state.highestZone;seenFinalBoss=state.bosses?.[11]||0;
  resetSelections();closeModal();closeShop();shell();window.scrollTo({top:0,behavior:'instant'});
  const migrationNotice=state.treeMigration319&&!state.treeMigration319.acknowledged
    ?state.treeMigration319.message:'';
  if(migrationNotice)state.treeMigration319.acknowledged=true;
  if(elapsed>0&&state.running){offline=estimateOffline(state,elapsed);save();render();showOffline(offline);}else save();
  if(migrationNotice)toast(migrationNotice);
}
function leaveCharacter(){
  if(!save())return;
  state=null;activeCharacterId=null;offline=null;pendingClass=null;closeModal();closeShop();renderCharacters();window.scrollTo({top:0,behavior:'instant'});
}
function renderCreation(){
  talentView.destroy();
  startScreen='creation';hideEquipmentTooltip();
  document.body.dataset.view='creation';
  const selected=CLASSES.find(c=>c.id===pendingClass),rule=selected&&CLASS_RULES[selected.id];
  $('#app').innerHTML=`<main class="creation-page" id="main">${titleScene()}
    <header class="creation-head">${brandMark}<h1>选择出身</h1><button class="text-btn" data-action="character-list">← 返回角色列表</button><p>七种职业，二十一条升华之路。选定出身，再踏入荒野。</p></header>
    ${saveWarning?`<p class="notice">${esc(saveWarning)}</p>`:''}
    <div class="creation-layout"><fieldset class="creation-grid"><legend class="sr-only">选择职业</legend>
      ${CLASSES.map(c=>`<label class="class-card ${c.id===pendingClass?'selected':''}" style="--class-color:${c.color}">
        <input type="radio" name="class-id" value="${c.id}" data-action="choose-class" data-id="${c.id}" aria-labelledby="class-name-${c.id}" ${c.id===pendingClass?'checked':''}>
        ${hero(c.id,CLASS_RULES[c.id].weapon)}<span><h2 id="class-name-${c.id}">${c.name}</h2><p class="class-subtitle">${c.subtitle}</p><p class="creation-weapons">${weaponNames(CLASS_RULES[c.id].weapons)}</p></span>
      </label>`).join('')}
    </fieldset><aside class="panel creation-detail" aria-label="出身详情">
      ${selected?`<div class="class-preview">${hero(selected.id,rule.weapon)}<div><h2 style="color:${selected.color}">${selected.name}</h2><p>${selected.description}</p></div></div>
        <dl><dt>职业特性</dt><dd>${formatStats(selected.bonus)}</dd><dt>武器权限</dt><dd>${weaponNames(rule.weapons)}</dd><dt>随身武器 · 普通 Lv.1</dt><dd>${rule.base}</dd><dt>初始技能</dt><dd>${SKILLS.find(s=>s.id===rule.skill).name}</dd><dt>随身补给</dt><dd>一瓶生命药剂 · 30充能</dd><dt>天赋起点 · 1级0点</dt><dd>${TREE_NODES.find(n=>n.id===CLASS_START_NODES[selected.id]).name}</dd></dl>
        <label class="character-name-field" for="character-name">角色名 <span class="muted">可留空使用默认名称</span><input id="character-name" name="character-name" maxlength="32" autocomplete="off" placeholder="1–24 个字符，不可重复" value="${esc(pendingCharacterName)}"><small class="name-error" aria-live="polite"></small></label><button class="btn primary" data-action="create-character" data-id="${selected.id}">以${selected.name}启程 ${icon('arrow')}</button><p class="creation-warning">确认后，当前角色无法更改职业。</p>
        <section class="creation-ascendancies" aria-label="升华预览"><h3>升华预览 <small>20级解锁</small></h3><p class="muted">冒险中通过角色面板选择一条道路，退光升华点后可更换分支。</p>${ascendancyCards(selected,true)}</section>
      `:`<p class="eyebrow">选择命运</p><h2>一把武器，一瓶红药</h2><p>选择职业，查看特性、武器、初始技能与升华之路。</p><p class="muted">所有职业共享天赋星图。1级0点，最多可获 123 点天赋点（升级 99 点 + 剧情任务 23 点 + 默认击杀全部盗贼 1 点）。力量、敏捷、智慧没有可分配属性点。</p>`}
    </aside></div></main>`;
  mountScenery();
}

function shell(){
  $('#app').innerHTML=`<div class="shell"><aside class="sidebar" aria-label="游戏导航"><div class="brand">${brandMark}<div class="brand-text"><div class="brand-name">余烬纪元</div><div class="brand-sub">EMBER CHRONICLE</div></div></div><div class="sidebar-rule"></div><nav aria-label="主导航"><p class="nav-label">你的旅途</p><ul class="nav-list">${navItems.map(([id,ic,name])=>id==='shop'?`<li><button class="nav-btn" data-action="shop-open" aria-haspopup="dialog">${icon(ic)}<span>${name}</span></button></li>`:`<li><button class="nav-btn ${view===id?'active':''}" data-view="${id}" ${view===id?'aria-current="page"':''}>${icon(ic)}<span>${name}</span>${id==='tree'?`<b class="nav-count" id="nav-points">${passivePoints(state)}</b>`:''}</button></li>`).join('')}<li class="mobile-character-nav"><button class="nav-btn ${view==='character'?'active':''}" data-view="character" ${view==='character'?'aria-current="page"':''}>${icon('helmet')}<span>角色档案</span></button></li><li class="mobile-journal-nav"><button class="nav-btn ${view==='journal'?'active':''}" data-view="journal" ${view==='journal'?'aria-current="page"':''}>${icon('scroll')}<span>旅途纪事</span></button></li></ul></nav><div class="side-bottom"><p class="nav-label">营火之间</p><button class="nav-btn" data-view="character">${icon('helmet')}<span>角色档案</span></button><button class="nav-btn" data-view="journal">${icon('scroll')}<span>旅途纪事</span></button><button class="nav-btn" data-view="settings">${icon('settings')}<span>旅途设置</span></button><div class="side-quote">“纵使长夜将至，<br>总有余烬未熄。”<span>— THE FIRST EXILE</span></div><div class="version"><span>v2.0 · 蚀日</span><span><i class="online-dot"></i>本地世界</span></div></div></aside><div class="workspace"><header class="topbar"><div class="breadcrumb">${icon('compass')}<span>流亡者手札</span><span class="muted">/</span><b id="breadcrumb-current">荒野探索</b></div><div class="top-resources"><div class="resource">${icon('gem')}<span>混沌石</span><strong id="top-chaos">${state.currency.chaos}</strong></div><div class="resource">${icon('spark')}<span>天赋点</span><strong id="top-points">${passivePoints(state)}</strong></div><div class="top-separator"></div><div class="save-status">${icon('check')}<span id="save-status">自动存档已开启</span></div><button class="text-btn help-button" data-action="help" aria-label="打开玩法指南">${icon('info')}</button></div></header><main class="page" id="main" tabindex="-1"><div id="page-heading"></div><div class="content-grid"><section class="main-column animate-enter" id="main-content" aria-label="游戏内容"></section></div><footer class="page-footer"><span>余烬未熄，旅途不止。<span class="muted"> · 离线收益最多累计 8 小时</span></span><span class="footer-coords">空格 开始或暂停　F 全屏</span></footer></main></div></div>`;
  for(const btn of document.querySelectorAll('.nav-btn')){
    const label=btn.querySelector('span').textContent;btn.setAttribute('aria-label',label);btn.dataset.tip=label;
    const shortLabel=({explore:'探索',inventory:'行囊',skills:'技能',craft:'铸造',shop:'商店',maps:'世界',tree:'天赋',journal:'纪事',settings:'设置',character:'角色'})[btn.dataset.view]||label;
    btn.querySelector('span').dataset.short=shortLabel;
  }
  $('.top-resources').insertAdjacentHTML('beforeend',`<button class="text-btn mobile-settings" data-view="settings" aria-label="打开旅途设置">${icon('settings')}</button>`);
  render();
}
function render(){
  talentView.destroy();
  hideEquipmentTooltip();
  document.body.dataset.view=view;
  const [title,desc]=viewTitles[view];
  $('#page-heading').innerHTML=`<div class="page-heading"><div><div class="page-title-row"><h1>${title}</h1>${hint(desc,`${title}说明`)}</div></div></div>`;
  const name=navItems.find(n=>n[0]===view)?.[2]||({character:'角色档案',journal:'旅途纪事',settings:'旅途设置',balance:'数值法则'}[view]);$('#breadcrumb-current').textContent=name;
  document.querySelectorAll('[data-view].nav-btn').forEach(b=>{b.classList.toggle('active',b.dataset.view===view);if(b.dataset.view===view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  const views={character:renderCharacterPage,maps:renderMaps,explore:renderExplore,inventory:renderInventory,tree:renderTree,skills:renderSkills,craft:renderCraft,journal:renderJournal,settings:renderSettings,balance:renderBalance};
  const keepAuras=view==='character'&&$('#aura-panel')?.open;
  const keepDefense=view==='character'&&$('#defense-panel')?.open;
  const keepImpale=view==='character'&&$('#impale-panel')?.open;
  const keepWarcries=view==='character'&&$('#warcry-panel')?.open;
  const keepOrbs=view==='character'&&$('#orb-panel')?.open;
  const keepSockets=view==='character'&&$('#socket-panel')?.open;
  const keepAllies=view==='character'&&$('#ally-panel')?.open;
  const banner=(formal?sandboxBanner(state,getStats(formal)):['tree','balance'].includes(view)?sandboxEntry():'')+(formal||['tree','balance'].includes(view)?buildsView(esc):'');
  const gear=(formal&&view==='craft'?gearView(state,esc,sandSlot):'')+(formal||['tree','balance'].includes(view)?dummyView():'');
  const keepLife=$('#life-report')?.open;
  const keepStrategy=$('#strategy-panel')?.open;
  const keepForecast=view==='explore'&&$('#forecast-dock')&&!$('#forecast-dock').hidden;
  const life=formal||['balance','tree'].includes(view)?survivalReportView(survivalReport(state),esc):'';
  $('#main-content').innerHTML=banner+gear+life+(formal&&view==='settings'?'<p>沙盒不写入角色。请先退出沙盒再管理存档。</p>':views[view]());if(view==='character')renderCharacter();updateFortificationStatus();updateHeader();
  if(keepLife&&$('#life-report'))$('#life-report').open=true;
  if(view==='character'){
    const cStats=getStats(state),cAccess=cStats.mechanicAccess;
    $('#character-content')?.insertAdjacentHTML('beforeend',
      `<div class="character-tactics">${strategyView(state,esc)}${survivalReportView(survivalReport(state),esc)}</div>`
      +`<div class="character-mechanisms">${auraView(state,getStats)}</div>`);
    if(keepStrategy)$('#strategy-panel').open=true;
    if(keepLife&&$('#life-report'))$('#life-report').open=true;
  }
  if(view==='maps'){
    $('#main-content').insertAdjacentHTML('beforeend',forecastView(state,esc));
    $('#main-content').insertAdjacentHTML('beforeend',mapHuntView(state));
  }
  if(keepForecast){
    $('#forecast-dock').hidden=false;
    $('#forecast-panel').open=true;
    $('[data-action="toggle-forecast"]')?.setAttribute('aria-expanded','true');
  }
  if(formal&&$('#save-status'))$('#save-status').textContent='沙盒 · 不保存';
  if(keepAuras)$('#aura-panel').open=true;
  if(keepDefense)$('#defense-panel').open=true;
  if(keepImpale)$('#impale-panel').open=true;
  if(keepWarcries)$('#warcry-panel').open=true;
  if(keepOrbs)$('#orb-panel').open=true;
  if(keepSockets)$('#socket-panel').open=true;
  if(keepAllies)$('#ally-panel').open=true;
  if(view==='tree'){
    talentView.mount();
    if(state.passiveRebuild)$('.tree-actions [data-action=refund]').textContent='免费重置 · 1 次';
    mountJewels({state,act,openModal,closeModal,locate:talentView.locate,esc});
    const count=masteryClusters().filter(c=>masteryUnlocked(state,c.group)&&!state.masteries?.[c.group]).length;
    $('.pob-tree .tree-actions').insertAdjacentHTML('afterbegin',`<button class="btn small ${count?'primary':''}" data-action="schools">专精${count?` · ${count} 可选`:''}</button>`);
  }
  if(view==='skills'||view==='explore')equipmentHints.sync();
  if(view==='inventory')measureStashCols();
  if(view==='explore'){mountScenery();syncField(state,getStats(state),{icon,enemyStatuses});}
}
function characterMarkup(){
  const stats=getStats(state),cls=CLASSES.find(c=>c.id===state.classId),asc=cls.ascendancies.find(a=>a.id===state.ascendancy),skill=SKILLS.find(s=>s.id===state.skillId);
  return `<div class="panel character-panel"><div class="character-title"><button class="text-btn" data-action="character-list" data-tip="切换角色">${icon('refresh')}</button></div><div class="character-profile" style="--class-color:${cls.color}"><div class="portrait">${hero(cls.id,state.equipment.weapon?.weaponType,true)}</div><div><div class="character-name">${esc(characterStore.characters.find(c=>c.id===activeCharacterId)?.name||'烬行者')}</div><div class="character-class">${icon(cls.icon)}${cls.name}${asc?` · ${asc.name}`:''} <span class="muted">/</span> <span class="mono" id="char-level">LV.${state.level}</span></div></div></div><div class="character-bars"><div class="progress-label"><b id="char-hp-label">${Math.ceil(state.playerHp)} <span class="muted">/ ${stats.maxHp}</span></b></div><div class="progress-track"><div class="progress-fill hp" id="char-hp-bar" style="width:${pct(state.playerHp/stats.maxHp)}"></div></div><div class="progress-label"><b id="char-xp-label">${num(state.xp)} <span class="muted">/ ${num(xpForLevel(state.level))}</span></b></div><div class="progress-track"><div class="progress-fill" id="char-xp-bar" style="width:${pct(state.xp/xpForLevel(state.level))}"></div></div></div><div class="character-stats">${[['swords','DPS',num(stats.dps)],['heart','生命',num(stats.maxHp)],['shield','护甲',num(stats.armor)],['crosshair','暴击',pct(stats.critChance)],['wind','闪避',pct(stats.evasion)],['sun','抗性',pct(stats.resistance)]].map(([ic,name,value])=>`<div class="stat-cell" data-tip="${name}">${icon(ic)}<strong>${value}</strong><small>${name}</small></div>`).join('')}</div>${renderCharacterAttributes(stats,num)}${ascendancyEntry()}<div class="character-skill"><button class="active-skill" style="--skill-color:${skillColor(skill)}" data-view="skills"><span class="skill-gem">${icon(skill.icon)}</span><span><strong>${skill.name} · Lv.<span data-gem-level="${skill.id}">${effectiveGemLevel(state,skill.id,stats)}</span></strong><small>${state.equipment.weapon?`${stats.interval.toFixed(2)} 秒/次`:'未装备武器'}</small></span>${icon('chevron')}</button></div><div class="equipment-mini">${SLOTS.map(slot=>{const item=state.equipment[slot.id];if(!item)return `<span class="mini-item empty-slot" aria-label="${slot.name}未装备">${icon(slotIcon(slot.id))}</span>`;return `<button class="mini-item ${item.rarity}" data-hover-item data-id="${esc(item.id)}" aria-label="${slot.name}：${esc(item.name)}">${icon(itemIcon(item))}</button>`;}).join('')}</div><div class="character-foot"><button class="text-btn" data-view="balance" data-tip="数值详情">${icon('outward')}</button></div></div>`;
}
function characterResourceMarkup(id,label,current,maximum,total,reserved){
  const maximumValue=Math.max(0,Number(maximum)||0),totalValue=Math.max(0,Number(total)||0);
  const currentValue=Math.max(0,Math.min(maximumValue,Number(current)||0)),reservedValue=Math.max(0,Number(reserved)||0);
  const amount=id==='life'?Math.ceil(currentValue):Math.floor(currentValue),cap=Math.floor(totalValue);
  const fill=totalValue?currentValue/totalValue*100:0,reservedFill=totalValue?reservedValue/totalValue*100:0;
  return '<div class="character-resource-row '+id+'" data-character-resource="'+id+'">'+
    '<div class="character-resource-head"><span>'+label+'</span><strong>'+amount+' / '+cap+'</strong></div>'+
    '<div class="character-resource-track" data-character-resource-track="'+id+'" role="meter" aria-label="'+label+'" aria-valuemin="0" aria-valuemax="'+cap+'" aria-valuenow="'+amount+'" style="--character-resource-fill:'+Math.min(100,fill)+'%;--character-resource-reserved:'+Math.min(100,reservedFill)+'%"><div class="character-resource-fill"></div><div class="character-resource-reserved"></div></div>'+
  '</div>';
}
function renderCharacterBars(s,stats){
  const bars=$('.character-bars');if(!bars)return;
  bars.innerHTML=characterResourceMarkup('life','生命',s.playerHp,stats.maxHp,stats.fullLife,Math.max(0,stats.fullLife-stats.maxHp))+
    characterResourceMarkup('mana','魔力',s.mana,stats.manaCap,stats.maxMana,Math.max(0,stats.maxMana-stats.manaCap))+
    characterResourceMarkup('shield','护盾',s.barrier,stats.barrierMax,stats.barrierMax,0)+
    '<div class="progress-label"><b id="char-xp-label">'+num(s.xp)+' <span class="muted">/ '+num(xpForLevel(s.level))+'</span></b></div><div class="progress-track"><div class="progress-fill" id="char-xp-bar" style="width:'+pct(s.xp/xpForLevel(s.level))+'"></div></div>';
}
function syncCharacterBars(s,stats){
  const rows=[
    ['life',s.playerHp,stats.maxHp,stats.fullLife,Math.max(0,stats.fullLife-stats.maxHp)],
    ['mana',s.mana,stats.manaCap,stats.maxMana,Math.max(0,stats.maxMana-stats.manaCap)],
    ['shield',s.barrier,stats.barrierMax,stats.barrierMax,0],
  ];
  for(const [id,current,maximum,total,reserved] of rows){
    const maximumValue=Math.max(0,Number(maximum)||0),totalValue=Math.max(0,Number(total)||0);
    const currentValue=Math.max(0,Math.min(maximumValue,Number(current)||0)),reservedValue=Math.max(0,Number(reserved)||0);
    const amount=id==='life'?Math.ceil(currentValue):Math.floor(currentValue),cap=Math.floor(totalValue);
    const label=document.querySelector('[data-character-resource="'+id+'"] strong'),track=document.querySelector('[data-character-resource-track="'+id+'"]');
    if(label)label.textContent=amount+' / '+cap;
    if(track){
      track.style.setProperty('--character-resource-fill',(totalValue?currentValue/totalValue*100:0)+'%');
      track.style.setProperty('--character-resource-reserved',(totalValue?reservedValue/totalValue*100:0)+'%');
      track.setAttribute('aria-valuemax',String(cap));track.setAttribute('aria-valuenow',String(amount));
    }
  }
  const xp=$('#char-xp-label'),xpBar=$('#char-xp-bar');
  if(xp)xp.innerHTML=num(s.xp)+' <span class="muted">/ '+num(xpForLevel(s.level))+'</span>';
  if(xpBar)xpBar.style.width=pct(s.xp/xpForLevel(s.level));
}
function renderCharacterPage(){return '<div id="character-content" class="character-page"></div>';}
function renderCharacter(){const target=$('#character-content');if(!target)return;target.innerHTML=characterMarkup();renderCharacterBars(state,getStats(state));equipmentHints.sync();}function gemMeter(id){const g=gemProgress(state,id),max=gemXpForLevel(g.level);return `<div class="gem-progress"><span class="gem-xp" data-gem-xp="${id}">${g.level===20?'已达等级上限':`${num(g.xp)} / ${num(max)} 经验`}</span><progress data-gem-bar="${id}" value="${g.level===20?1:g.xp}" max="${max||1}" aria-label="${[...SKILLS,...SUPPORTS,...POB_PERSISTENT_EFFECT_GEMS].find(g=>g.id===id).name}升级经验"></progress></div>`;}
function manaReadout(stats){
  const pool=paymentPool(state,stats,SKILLS.find(x=>x.id===state.skillId)?.tags.includes('攻击'));
  const waiting=!pool;
  const shield=stats.barrierMax?`护盾 ${Math.floor(state.barrier)} / ${stats.barrierMax} · ${canRecharge(state,stats)?`充能 ${stats.chargeRate.toFixed(1)}/秒`:'充能中断'}`:'';
  const wardDelay=state.wardBrokenUntil-state.elapsed;
  const ward=stats.ward&&(wardDelay>0?`结界破碎 · ${wardDelay.toFixed(2)} 秒后恢复`:`结界 ${stats.ward}`);
  const rage=stats.rageEnabled&&`怒火 ${stats.rage} / ${stats.rageCap}`;
  const flask=state.manaFlask;
  const manaFlask=hasManaFlask(stats)&&`魔力药剂 ${flask.charges} / ${manaFlaskBase(state.level).chargesMax} · ${flask.remaining>0?`回蓝中，剩余 ${flask.remaining.toFixed(2)} 秒`:'主技能缺蓝时自动使用'}`;
  const rates=recoupRates(state,stats);
  const recovered=[['生命',rates.life],['魔力',rates.mana],['护盾',rates.es]]
    .filter(([,rate])=>rate>0).map(([label,rate])=>`${label} ${rate.toFixed(1)}/秒`);
  const recoup=recovered.length&&`承伤补偿 ${recovered.join('、')}`;
  const sinceCall=state.elapsed-state.allies.convocationAt;
  const call=stats.convocationLevel&&state.allies.mode==='pack'&&
    (sinceCall<2?'号召回复中':sinceCall<3?`号召冷却 ${(3-sinceCall).toFixed(2)} 秒`:'侍从受伤时自动号召');
  const draining=stats.siphon||state.leech.life.length||state.leech.mana.length;
  const leech=draining?`偷取 ${state.leech.life.length} 份生命 / ${state.leech.mana.length} 份魔力`:'';
  const demand=stats.manaCost/Math.max(.25,stats.interval);
  const reserved=Math.max(0,Math.round(stats.maxMana-stats.manaCap));
  const message=[reserved&&`保留 ${reserved} 魔力`,stats.lifeReservedPct&&`保留 ${Math.round(stats.lifeReservedPct*100)}% 生命`,stats.manaBeforeLife&&`魔力分担 ${Math.round(stats.manaBeforeLife*100)}%`,stats.suspendedPersistentSkills.length&&`${stats.suspendedPersistentSkills.length} 个持续技能因预算不足暂停`,stats.bloodMagic&&'血魔法生效',stats.vaalPact&&'瓦尔冥约生效',stats.ghostReaver&&'灵能护体生效',stats.elementalOverloadActive&&'元素超载生效',stats.eldritchBattery&&'异能魔力（EB）生效',stats.void&&'空壳天赋生效',shield,ward,rage,leech,recoup,call,manaFlask,(state.allies.mode!=='off'||hasMinionSkill(state,stats))&&allyText(state,stats).split('\n')[0],state.enemy?.impales?.length&&impaleText(state,stats),state.charges.enabled&&orbText(state).split('\n')[0],!stats.chaosImmune&&state.playerHp<=stats.fullLife*.35&&'低血'].filter(Boolean).join(' · ');
  return `魔力 ${Math.floor(state.mana)} / ${stats.manaCap}　${stats.manaCost} / 次 · 秒回 ${stats.manaRegen.toFixed(1)} · 命中回 ${stats.manaPerHit}　${pool==='barrier'?'护盾代付':pool==='eldritchBattery'?'护盾→魔力代付':pool==='playerHp'?'生命代付':waiting?'资源不足':demand<=stats.manaRegen?'自然回复足够':`连续施放需 ${demand.toFixed(1)} / 秒（未扣命中回复）`}${message?'　'+message:''}`;
}
function manaStrip(){return `<div class="notice" style="color:#a9d5ef;overflow-wrap:anywhere">${icon('gem')}<span id="mana-readout">${manaReadout(getStats(state))}</span></div>`;}
function resourceOrb(id,label,current,maximum,total,reserved,shielded=false){
  const available=Math.max(0,maximum),shown=Math.max(0,Math.min(available,current));
  const cap=Math.floor(available),amount=id==='life'?Math.ceil(shown):Math.floor(shown);
  const reserve=Math.max(0,reserved),reserveLabel=reserve?'保留 '+Math.ceil(reserve):'';
  const fill=total?shown/total*100:0,reservedFill=total?reserve/total*100:0;
  return '<div class="resource-orb '+id+(shielded?' shielded':'')+'" id="resource-'+id+'" role="meter" aria-label="'+label+'" aria-valuemin="0" aria-valuemax="'+Math.floor(total)+'" aria-valuenow="'+amount+'" aria-valuetext="'+label+' '+amount+' / '+cap+(reserveLabel?'，'+reserveLabel:'')+'" style="--resource-fill:'+Math.min(100,fill)+'%;--resource-reserved:'+Math.min(100,reservedFill)+'%;--resource-shield-fill:100%">'+
    '<div class="resource-liquid" aria-hidden="true"></div><div class="resource-reserved" id="resource-'+id+'-reserved"'+(reserve?'':' hidden')+' aria-hidden="true"></div><div class="resource-shield" aria-hidden="true"></div><div class="resource-glass" aria-hidden="true"></div></div>';
}
function resourceHud(){
  const stats=getStats(state);
  const shieldTarget=stats.barrierMax?(stats.eldritchBattery?'mana':'life'):'';
  return '<div class="resource-hud" role="group" aria-label="战斗资源">'+
    resourceOrb('life','生命',state.playerHp,stats.maxHp,stats.fullLife,Math.max(0,stats.fullLife-stats.maxHp),shieldTarget==='life')+
    resourceOrb('mana','魔力',state.mana,stats.manaCap,stats.maxMana,Math.max(0,stats.maxMana-stats.manaCap),shieldTarget==='mana')+'</div>';
}
function renderExplore(){return field(state,{icon,esc,hint,landscape,recentLoot,logLines,manaStrip,resourceHud,stageStatus:()=>stageStatusDock(state,getStats(state),{icon})})+`<div id="forecast-dock" hidden>${forecastView(state,esc)}</div>`;}
function showPanel({title,subtitle,body,actions}){openModal(title,subtitle,body,actions);}
function showLegends(index=-1,focus){
  const slot=$('#legend-part')?.value||$('#bounty-slot')?.value||'weapon';
  showPanel(legendView(state,slot,$('#legend-type')?.value||$('#bounty-weapon')?.value,index,
    {tier:$('#legend-tier')?.value,ownedOnly:$('#legend-owned')?.checked}));
  $(focus||'.legend-card[aria-pressed=true]')?.focus({preventScroll:true});
}
function updateBounty(focus){
  const dialog=$('#modal'),scroll=dialog.scrollTop;
  const active=document.activeElement,action=active.dataset.action,kind=active.dataset.kind;
  showPanel(bountyView(state,$('#bounty-zone')?.value,$('#bounty-slot')?.value,$('#bounty-weapon')?.value));
  if(focus)document.getElementById(focus)?.focus({preventScroll:true});
  else if(action)Array.from(dialog.querySelectorAll('button')).find(b=>b.dataset.action===action&&b.dataset.kind===kind)?.focus({preventScroll:true});
  dialog.scrollTop=scroll;
}
function routeKey(){const r=state.expedition.run;return r?[r.depth,r.route,r.camp].join(':'):'';}
let seenRoute='',seenBossKills=0,seenDeaths=0,seenRetained=0,seenLog,seenRunning;
function recentLoot(){if(!state.inventory.length)return '<span class="muted">击败首领可自选装备部位</span>';return state.inventory.slice(-6).reverse().map(i=>`<button class="mini-item ${i.rarity}" data-hover-item data-id="${esc(i.id)}" aria-label="${esc(i.name)}">${icon(itemIcon(i))}</button>`).join('');}
// Keep newly collected items visible without replacing filters, inputs or pending confirmations.
function syncInventory(){
  const grid=$('#main-content .bag-grid')||$('#main-content .item-grid');if(!grid)return;
  const crafting=view==='craft';
  if(crafting&&craftId&&!findItem(craftId)){craftId=null;render();return;}
  const allItems=filteredInventoryItems();
  const allFlasks=filteredBagFlasks();
  let items=allItems,flasks=allFlasks,pos=null;
  {
    ensureGridLayout(state);pos=bagLayout(state);
    items=allItems.filter(i=>pos.get(i.id)?.page===bagPage-1);
    flasks=allFlasks.filter(f=>pos.get(f.id)?.page===bagPage-1);
    const bagCountEl=$('#bag-count');if(bagCountEl)bagCountEl.textContent=`${bagOccupiedCells(state)} / ${BAG_CELLS} 格`;
    const bagResultsEl=$('#bag-results');if(bagResultsEl)bagResultsEl.textContent=`${allItems.length+allFlasks.length} 件`;
    const bulkBtn=$('[data-action="salvage-bulk"]');if(bulkBtn)bulkBtn.disabled=!(allItems.length+allFlasks.length);
    for(const badge of document.querySelectorAll('.bag-pages [data-page-count]')){
      const n=Number(badge.dataset.pageCount)-1;
      const count=allItems.filter(i=>pos.get(i.id)?.page===n).length+allFlasks.filter(f=>pos.get(f.id)?.page===n).length;
      badge.textContent=count||'';
    }
  }
  const entries=[...items.map(item=>({id:item.id,html:()=>gridCell(state,item,esc,bagTarget(item),pos.get(item.id))})),
    ...flasks.map(f=>({id:f.id,html:()=>flaskBagCell(f,pos.get(f.id))}))];
  const cards=new Map(Array.from(grid.querySelectorAll('.item-card,.grid-cell-wrap,.flask-cell'),el=>[el.dataset.id,el]));
  if(!entries.length){grid.innerHTML='';equipmentHints.sync();return;}
  grid.querySelector('.empty')?.remove();
  entries.forEach((entry,index)=>{
    const card=cards.get(entry.id);
    if(!card){
      if(grid.children[index])grid.children[index].insertAdjacentHTML('beforebegin',entry.html());else grid.insertAdjacentHTML('beforeend',entry.html());
    }else if(card!==grid.children[index])grid.insertBefore(card,grid.children[index]||null);
    cards.delete(entry.id);
  });
  for(const card of cards.values())card.remove();
  equipmentHints.sync();
}
function logLines(limit=80){return state.log.slice(-limit).reverse().map(log=>`<div class="log-line ${esc(log.type)}"><span class="log-time">${time(log.at)}</span><span>${esc(log.text)}</span></div>`).join('');}
function itemSlotName(item){const slot=Object.keys(state.equipment).find(slot=>state.equipment[slot]?.id===item.id);return item.weaponType?WEAPON_TYPES[item.weaponType].name:isRingSlot(item.slot)&&!slot?'戒指':SLOTS.find(s=>s.id===(slot||item.slot))?.name;}
function itemModSummary(item){
  const corrupted=item.corruptionMods?.length||0;
  const eldritch=Object.values(item.eldritch||{}).filter(Boolean).length;
  const implicit=corrupted?`腐化 ${corrupted}`:eldritch?`异能 ${eldritch}`:`基底 ${item.implicits.length}`;
  if(item.uniqueId)return `${corrupted?implicit+' · ':''}传奇词条 ${pobUniqueLines(item).length}`;
  const cap=item.rarity==='magic'?1:3;
  return `${implicit} · 前 ${item.prefixes.length}/${cap} · 后 ${item.suffixes.length}/${cap}`;
}
function itemCard(item,equipped=false){
  const crafting=view==='craft',selected=crafting&&craftId===item.id;
  return `<button class="item-card ${item.rarity}${selected?' selected':''}${itemProtected(item)?' protected-item':''}" ${crafting?`data-action="craft-select" aria-pressed="${selected}"`:'data-hover-item'} data-id="${esc(item.id)}">
    <span class="item-symbol">${icon(itemIcon(item),'item-art')}</span>
    <span class="item-summary"><strong class="item-name">${esc(item.name)}</strong><span class="item-type">${itemSlotName(item)}${item.weaponType&&!canUseWeapon(state.classId,item.weaponType)?' · 职业不符':''} · <span class="rarity-label">${rarityNames[item.rarity]}</span>${equipped?' <span class="equipped-tag">已装备</span>':''}${itemProtected(item)?' <span class="protection-tag">已锁定</span>':''}${itemCrafted(item)?' <span class="crafting-tag">打造保留</span>':''}${selected?' <span class="selected-tag">✓ 已选</span>':''}</span></span>
    <span class="item-meta"><span class="item-ilvl">iLv.${item.level}</span><span class="item-affix-count">${itemModSummary(item)}</span></span>
  </button>`;
}
function salvageControl(id){return `<label class="salvage-control" for="${id}">自动出售<select class="select" id="${id}" name="autoSalvage" data-setting="autoSalvage">${SALVAGE_MODES.map(([value,label])=>`<option value="${value}" ${state.autoSalvage===value?'selected':''}>${label}</option>`).join('')}</select></label>`;}
const TIER_SELL_MODES=[[-1,'传奇全留'],[5,'卖 T5'],[4,'卖 T4 及以下'],[3,'卖 T3 及以下']];
function mineThresholdControl(id){const stats=getStats(state);const options=stats.mineThresholdOptions||[5];return `<label class="salvage-control" for="${id}">引爆阈值<select class="select" id="${id}" name="mineThreshold" data-setting="mine-threshold" data-tip="地雷上限 ${stats.mineLimitTotal} 颗，单次投掷 ${stats.minePerThrow} 颗">${options.map(value=>`<option value="${value}" ${stats.mineDetonateThreshold===value?'selected':''}>${value} 颗</option>`).join('')}</select></label>`;}
function tierControl(id){return `<label class="salvage-control tier-control" for="${id}">传奇档位<select class="select" id="${id}" name="autoSellTier" data-setting="autoSellTier" data-tip="拾取后自动出售低档传奇，锁定装备不受影响">${TIER_SELL_MODES.map(([value,label])=>`<option value="${value}" ${state.autoSellTier===value?'selected':''}>${label}</option>`).join('')}</select></label>`;}
function lootFilterButton(){const on=state.lootFilter?.enabled;return `<button type="button" class="bag-action loot-filter-btn${on?' active':''}" data-action="loot-filter-open" data-tip="PoE 掉落过滤器：Hide=拾取后自动卖，Show=保留" aria-pressed="${!!on}">${icon('eye')}<span>过滤器${on?'开':''}</span></button>`;}
function lootControls(){return `${tierControl('inventory-tier')}${lootFilterButton()}`;}
function filterReportText(){
  const r=state.lootFilter?.report;
  if(!state.lootFilter?.text)return '尚未导入。粘贴或选择 .filter 文件，Hide 的装备拾取后自动出售，Show 的保留。';
  if(!r)return '已导入过滤器。';
  return `${r.blocks} 条规则（Show ${r.show} / Hide ${r.hide}）`+
    (r.unsupported.length?` · 不支持：${r.unsupported.map(u=>`${u.name}×${u.count}`).join('、')}（所在 ${r.unsupportedBlocks} 块不命中，不会误卖）`:' · 条件全支持');
}
function showLootFilter(){
  const f=state.lootFilter||{enabled:false,text:''};
  openModal('掉落过滤器','Hide 自动卖 · Show 保留 · 只影响新掉落',`
    <div class="loot-filter-panel">
      <div class="loot-filter-status">
        <span class="loot-filter-chip${f.enabled?' on':''}">${f.enabled?'已启用':'未启用'}</span>
        <span class="loot-filter-chip${state.filterProtect?' on':''}">T${state.filterProtectTier} 以上保护${state.filterProtect?'开':'关'}</span>
        <span class="loot-filter-report">${esc(filterReportText())}</span>
      </div>
      <textarea id="loot-filter-text" class="loot-filter-text" rows="9" spellcheck="false"
        aria-label="过滤器文本" placeholder="粘贴 PoE .filter 文本…">${esc(f.text||'')}</textarea>
      <div class="loot-filter-actions">
        <button type="button" class="btn small" data-action="loot-filter-file">${icon('upload')}选择 .filter 文件</button>
        <input type="file" id="loot-filter-file" accept=".filter,text/plain" hidden>
        <button type="button" class="btn small" data-action="loot-filter-toggle" ${f.text?'':'disabled'}>${f.enabled?'停用':'启用'}</button>
        <button type="button" class="btn small" data-action="loot-filter-protect" aria-pressed="${!!state.filterProtect}">${state.filterProtect?'关闭':'开启'} T${state.filterProtectTier} 保护</button>
      </div>
    </div>`,
    `<button class="btn" data-action="close-modal">关闭</button><button class="btn primary" data-action="loot-filter-import">导入并启用</button>`);
}
function dropReadout(){
  const stats=getStats(state),mods=mapBonuses(state);
  const qm=quantityMultiplier({playerIIQ:stats.itemQuantity||0,mapQuantity:mods.quantity});
  const rm=rarityMultiplier({playerIIR:stats.itemRarity||0,mapRarity:mods.quantity*LOOT_TUNING.mapRarityFactor});
  const equip=LOOT_TUNING.memberEquipmentRate*qm;
  const unique=rarityShares(rm).unique;
  return `每成员装备期望 ${(equip*100).toFixed(1)}% · 传奇占装备 ${(unique*100).toFixed(1)}% · 数量 ${pct(stats.itemQuantity||0)}→${pct(diminishedBonus(stats.itemQuantity||0))} · 稀有 ${pct(stats.itemRarity||0)}→${pct(diminishedBonus(stats.itemRarity||0))}`;
}

function flaskBottle(flask,fill=1,active=false,{quality=true}={}){
  const base=isTincture(flask)?tinctureBase(flask.baseId):flaskBase(flask.baseId);
  return `<span class="flask-bottle ${flask.rarity}${active?' active':''}" style="--flask-color:${base.color};--fill:${Math.max(0,Math.min(1,fill))*100}%">
    <span class="flask-neck"></span><span class="flask-body"><span class="flask-liquid"></span><span class="flask-shine"></span></span>
    ${quality&&flask.quality?`<span class="flask-quality">+${flask.quality}%</span>`:''}</span>`;
}
function flaskTip(flask,slot){
  if(isTincture(flask)){
    const base=tinctureBase(flask.baseId);
    const state=slot?.tinctureActive?`生效中 · 魔力燃烧 ${Math.floor(slot.manaBurn||0)} 层`
      :slot&&(slot.cooldownUntil||0)>state.elapsed?`冷却中 ${Math.ceil(slot.cooldownUntil-state.elapsed)} 秒`:'待激活';
    return `<div class="flask-tip ${flask.rarity}">
    <strong>${esc(flask.name)}</strong>
    <div class="flask-tip-effect">${tinctureImplicitLabels(flask).map(esc).join('<br>')}</div>
    <div class="flask-tip-meta">酊剂 · 魔力燃烧 ${base.manaBurn}/秒 · 冷却 ${base.cooldown} 秒${flask.quality?` · 品质 +${flask.quality}%`:''} · Lv.${flask.level} · ${state}</div>
    ${flask.rarity==='unique'?`<ul class="flask-tip-affixes unique-lines">${uniqueFlaskDisplayLines(flask).slice(tinctureImplicitLabels(flask).length).map(l=>`<li>${esc(l)}</li>`).join('')}</ul>`:flask.affixes.length?`<ul class="flask-tip-affixes">${flask.affixes.map(a=>`<li>${esc(tinctureAffixLabel(a))}</li>`).join('')}</ul>`:''}
  </div>`;
  }
  const base=flaskBase(flask.baseId);
  const effect=base.kind==='life'?`回复 ${base.life} 生命`:base.kind==='mana'?`回复 ${base.mana} 魔力`:base.kind==='hybrid'?`回复 ${base.life} 生命与 ${base.mana} 魔力`:
    Object.entries(base.stats||{}).map(([k,v])=>`${({armor:'护甲',evasionRating:'闪避值',block:'格挡',spellBlock:'法术格挡',suppression:'法术压制',physicalReduction:'物理减伤',fireResistance:'火焰抗性',coldResistance:'冰霜抗性',lightningResistance:'闪电抗性',chaosResistance:'混沌抗性',maxFireResistance:'火焰抗性上限',maxColdResistance:'冰霜抗性上限',maxLightningResistance:'闪电抗性上限',critChance:'暴击率',attackSpeed:'攻击速度',castSpeed:'施法速度',itemQuantity:'物品数量',itemRarity:'物品稀有度',damagePct:'伤害',regen:'每秒生命回复',chillAvoidance:'避免冰缓',freezeAvoidance:'避免冰冻',onslaughtActive:'猛攻',critChancePct:'暴击率提高',armorMorePct:'护甲总增',evasionMorePct:'闪避总增',onslaughtFlask:'猛攻',ward:'结界',stunThresholdPct:'眩晕门槛',freezeDurationTakenPct:'冻结持续时间承受'})[k]||k} ${v<1?'+'+Math.round(v*100)+'%':'+'+v}`).join(' · ');
  const charges=slot?`${Math.floor(slot.charges)} / ${flaskChargesMax(flask)}`:`上限 ${flaskChargesMax(flask)}`;
  const divination=flask.unique==='wine-of-the-prophet'&&state.divinationBuff?.until>state.elapsed?` · 神谕：${state.divinationBuff.name} ${Math.ceil(state.divinationBuff.until-state.elapsed)} 秒`:'';
  return `<div class="flask-tip ${flask.rarity}">
    <strong>${esc(flask.name)}</strong>
    <div class="flask-tip-effect">${esc(effect)}</div>
    <div class="flask-tip-meta">充能 ${charges} · 每次 ${flaskChargesUse(flask)} · ${flaskDuration(flask).toFixed(1)} 秒${flask.quality?` · 品质 +${flask.quality}%`:''} · Lv.${flask.level}${divination}</div>
    ${flask.rarity==='unique'?`<ul class="flask-tip-affixes unique-lines">${uniqueFlaskDisplayLines(flask).map(l=>`<li>${esc(l)}</li>`).join('')}</ul>`:flask.affixes.length?`<ul class="flask-tip-affixes">${flask.affixes.map(a=>`<li>${esc(flaskAffixLabel(a))}</li>`).join('')}</ul>`:''}
  </div>`;
}
// 已装备药剂行：纸娃娃下面一行，每瓶只占 1×2 格——瓶身液体高度即充能，
// 不显示充能数/阈值数值；左下小图标是喝药逻辑，右上小齿轮开设置弹窗
// （同装备锁定小按钮）。数值在悬停说明与设置弹窗里看。
function flaskRow(){
  const slots=state.flasks||[];
  const slotHtml=slots.map((slot,i)=>{
    if(!slot.flask)return `<div class="flask-slot empty" data-drop="flask" data-slot="${i}"><span class="flask-bottle empty"><span class="flask-neck"></span><span class="flask-body"></span></span></div>`;
    const tincture=isTincture(slot.flask);const max=tincture?1:flaskChargesMax(slot.flask),active=tincture?Boolean(slot.tinctureActive):slot.activeUntil>state.elapsed;
    const modeTitle=tincture?`魔力燃烧 ${(slot.tinctureThreshold??12)>=999?'耗尽':(slot.tinctureThreshold??12)+' 层'}关闭`:flaskModeName(slot.mode,slot.threshold??40);
    return `<div class="flask-slot ${slot.flask.rarity}${active?' active':''}" data-drop="flask" data-slot="${i}">
      <button type="button" class="flask-main" data-drag-flask="${esc(slot.flask.id)}" data-id="${esc(slot.flask.id)}" data-flask-tip="${esc(slot.flask.id)}" aria-label="${esc(slot.flask.name)}，${tincture?'酊剂':`充能 ${Math.floor(slot.charges)} / ${max}`}，${esc(modeTitle)}">
        ${flaskBottle(slot.flask,tincture?(active?1:.3):slot.charges/max,active,{quality:false})}
      </button>
      <span class="flask-mode-badge" data-tip="${esc(modeTitle)}">${icon(tincture?'flame':FLASK_MODES.find(m=>m.id===slot.mode)?.icon||'clock')}</span>
      <button type="button" class="flask-settings-btn" data-action="flask-settings" data-id="${i}" data-tip="药剂设置" aria-label="药剂设置">${icon('settings')}</button>
      </div>`;
  }).join('');
  return `<section class="flask-panel" aria-label="已装备药剂"><div class="flask-slots">${slotHtml}</div></section>`;
}
// 未装备药剂就放在行囊格子里，跟装备一样受筛选/搜索影响。
function filteredBagFlasks(){
  if(slotFilter!=='all')return [];
  const words=bagQuery.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return (state.flaskBag||[]).filter(f=>{
    if(inventoryFilter!=='all'&&inventoryFilter!==f.rarity)return false;
    if(!words.length)return true;
    const text=`${f.name} ${isTincture(f)?tinctureBase(f.baseId).name:flaskBase(f.baseId).name} 药剂`.toLowerCase();
    return words.every(w=>text.includes(w));
  });
}
function flaskBagCell(f,pos){
  const place=pos?`grid-column:${pos.x+1}/span 1;grid-row:${pos.y+1}/span 2`:'grid-column:span 1;grid-row:span 2';
  const locked=f.protected===true;
  return `<span class="grid-cell-wrap" data-id="${esc(f.id)}" style="${place}"><button type="button" class="grid-item flask-cell ${f.rarity}" data-drag-flask="${esc(f.id)}" data-id="${esc(f.id)}" data-flask-tip="${esc(f.id)}" aria-label="${esc(f.name)}">${flaskBottle(f,1,false,{quality:false})}</button><button type="button" class="item-lock${locked?' locked':''}" data-action="protect" data-id="${esc(f.id)}" data-tip="${locked?'解锁':'锁定'}" aria-label="${locked?'解锁':'锁定'}${esc(f.name)}" aria-pressed="${locked}">${icon('lock')}</button></span>`;
}
function showFlask(id){
  const slot=(state.flasks||[]).find(x=>x.flask?.id===id);
  const flask=slot?.flask||(state.flaskBag||[]).find(f=>f.id===id);
  if(!flask)return;
  const craft=FLASK_CRAFT_CURRENCIES.map(cid=>{
    const c=CURRENCIES.find(x=>x.id===cid),count=state.currency[cid]||0;
    const blocked=!count||(cid==='transmute'&&flask.rarity!=='normal')||(cid==='alteration'&&flask.rarity!=='magic')
      ||(cid==='augment'&&(flask.rarity!=='magic'||flask.affixes.length>=2))||(cid==='scour'&&(flask.rarity==='normal'||flask.rarity==='unique'))||(flask.rarity==='unique'&&cid!=='bauble')
      ||(cid==='bauble'&&flask.quality>=20);
    const btn=`<button type="button" class="flask-craft-btn" data-action="flask-craft" data-id="${esc(flask.id)}" data-currency="${cid}" ${blocked?`disabled aria-label="${esc(c.name)}，${esc(c.description)}"`:`data-tip="${esc(c.description)}"`}>${esc(c.name)} <small>×${count}</small></button>`;
    return blocked?`<span class="tip-wrap" data-tip="${esc(c.description)}">${btn}</span>`:btn;
  }).join('');
  openModal(esc(flask.name),'',`<div class="flask-inspect">${flaskBottle(flask,isTincture(flask)?1:slot?slot.charges/flaskChargesMax(flask):1,slot&&(isTincture(flask)?slot.tinctureActive:slot.activeUntil>state.elapsed))}${flaskTip(flask,slot)}</div>
    <div class="flask-craft-row">${craft}</div>`,
    `${slot?'':`<button class="btn" data-action="protect" data-id="${esc(flask.id)}" aria-pressed="${!!flask.protected}">${flask.protected?'解锁':'锁定'}</button><button class="btn" data-action="salvage" data-id="${esc(flask.id)}" ${flask.protected?'disabled':''}>出售 · ${esc(gainsText(vendorValue([flask]).gains)||'无收益')}</button><button class="btn" data-action="flask-equip" data-id="${esc(flask.id)}">装配</button>`}<button class="btn" data-action="close-modal">返回</button>`);
}

// 药剂设置弹窗（紧凑）：一排逻辑牌（图标+短名）+ 液面滑杆定阈值，
// 不再放大瓶身与说明文字；酊剂是燃烧层数牌。
function showFlaskSettings(i){
  const slot=state.flasks?.[i];if(!slot?.flask)return;
  const flask=slot.flask,tincture=isTincture(flask);
  const threshold=slot.threshold??40;
  const gaugeMode=slot.mode==='life'?'life':slot.mode==='mana'?'mana':'';
  const modes=tincture?[[6,'6 层'],[12,'12 层'],[20,'20 层'],[999,'耗尽']].map(([v,n])=>
      `<button type="button" class="flask-mode-tile ${(slot.tinctureThreshold??12)===v?'active':''}" data-action="flask-config" data-id="${i}" data-threshold="${v}" aria-pressed="${(slot.tinctureThreshold??12)===v}" data-tip="魔力燃烧 ${n}自动关闭">${icon('flame')}<span>${n}</span></button>`).join('')
    :FLASK_MODES.map(m=>`<button type="button" class="flask-mode-tile mode-${m.id} ${slot.mode===m.id?'active':''}" data-action="flask-config" data-id="${i}" data-mode="${m.id}" aria-pressed="${slot.mode===m.id}" data-tip="${esc(flaskModeName(m.id,threshold))}">${icon(m.icon)}<span>${m.name}</span></button>`).join('');
  const gauge=tincture?'':`<div class="flask-gauge ${gaugeMode||'idle'}">
    <div class="flask-gauge-orb"><span class="flask-gauge-liquid" style="height:${threshold}%"></span><b>${threshold}%</b></div>
    <input type="range" class="flask-gauge-slider" min="5" max="95" step="5" value="${threshold}" data-flask-threshold="${i}" aria-label="喝药阈值百分比" ${gaugeMode?'':'disabled'}>
  </div>`;
  openModal('药剂设置',esc(flask.name),`<div class="flask-settings">
    <div class="flask-mode-tiles">${modes}</div>${gauge}
  </div>`,
  `<button class="btn" data-action="flask-unequip" data-id="${i}">卸下</button><button class="btn primary" data-action="close-modal">完成</button>`);
}
// 行囊设置弹窗（紧凑）：筛选/搜索/自动出售/整理/批量出售全在这里。
// 弹窗开着时筛选类动作刷新弹窗内容；换成别的弹窗（图鉴/批量确认）即失效。
let bagSettingsOpen=false;
function showBagSettings(){
  const flasks=filteredBagFlasks();
  openModal('行囊设置','',bagSettingsPanel(state,bagFilters(),filteredInventoryItems(),{esc,icon,salvageControl,lootControl:lootControls,flaskCount:flasks.length}));
  bagSettingsOpen=true;
}

function renderInventory(){bagPage=Math.min(bagPage,bagPageCount(state));stashPage=Math.min(stashPage,stashPageCount(state));const flasks=filteredBagFlasks();return wardrobe(state,bagFilters(),filteredInventoryItems(),{esc,icon,slotIcon,flaskRow:flaskRow(),flasks,flaskCell:flaskBagCell,flaskCount:flasks.length});}
// 点击拿起/放下与指针拖拽共用一套落点逻辑：行囊/仓库任意格位、跨页、
// 跨容器、装备位/药剂位/商店柜台、地图仪。点击装备/药剂/地图=拿起跟随
// 鼠标，再点放下（空格/交换/装备位/柜台），Esc 或右键取消放回；没有点击
// 详情页，悬停对比保留，工坊/洗练等入口在右键菜单。
// 移动本身走数据层 perform('grid-move')，界面只算显示坐标到存档坐标的映射。
let dragState=null,heldState=null,suppressClickUntil=0;
function dragSource(el){
  const gemEl=el.closest?.('[data-drag-gem]');
  if(gemEl&&state&&!qualityMode){
    const id=gemEl.dataset.dragGem;
    if(!state.gemInstances?.[id])return null;
    const from=gemEl.dataset.gemFrom==='socket'?'socket':'warehouse';
    return {kind:'gem',id,instanceId:id,from,slot:gemEl.dataset.slot,index:Number(gemEl.dataset.index),el:gemEl};
  }
  const mapEl=el.closest?.('[data-drag-map]');
  if(mapEl&&state){
    const map=(state.maps||[]).find(m=>m.id===mapEl.dataset.dragMap);
    return map?{kind:'map',id:map.id,item:map,from:'map-bag',el:mapEl}:null;
  }
  const flaskEl=el.closest('[data-drag-flask]');
  const itemEl=flaskEl||el.closest('[data-drag-id]');
  if(!itemEl||!state)return null;
  const zone=itemEl.closest('[data-drop]')?.dataset.drop;
  if(flaskEl){
    const id=flaskEl.dataset.dragFlask;
    const flask=(state.flaskBag||[]).find(f=>f.id===id)||(state.flasks||[]).find(s=>s.flask?.id===id)?.flask;
    return flask?{kind:'flask',id,item:flask,from:zone==='flask'?'flask':'bag',el:itemEl}:null;
  }
  const id=itemEl.dataset.dragId,item=findItem(id);
  if(!item)return null;
  const from=zone==='equip'?'equip':zone==='stash'?'stash':'bag';
  return {kind:'item',id,item,from,el:itemEl};
}
document.addEventListener('pointerdown',e=>{
  if(e.button!==undefined&&e.button>0)return;
  if(heldState||e.target.closest?.('.item-lock,.item-menu,.flask-settings-btn'))return;
  const source=dragSource(e.target);if(!source)return;
  dragState={...source,startX:e.clientX,startY:e.clientY,active:false,cell:null,hoverTab:null,tabTimer:null};
});
function startClone(d,e){
  const rect=d.el.getBoundingClientRect();
  d.clone=d.el.cloneNode(true);
  d.clone.classList.add('drag-clone');
  d.clone.style.width=`${rect.width}px`;d.clone.style.height=`${rect.height}px`;
  d.grabX=Math.min(Math.max(e.clientX-rect.left,0),rect.width);
  d.grabY=Math.min(Math.max(e.clientY-rect.top,0),rect.height);
  document.body.appendChild(d.clone);
  (d.el.closest('.grid-cell-wrap')||d.el).classList.add('drag-source');
  document.body.classList.add('item-dragging');
  hideEquipmentTooltip();
  d.active=true;
}
function pickUp(d,e){
  heldState=d;dragState=d;
  startClone(d,e);
  document.body.classList.add('item-held');
  updateDrag(e);
}
function endHeld(){
  if(!heldState)return;
  heldState=null;
  document.body.classList.remove('item-held');
  endDrag();
}
document.addEventListener('click',e=>{
  if(Date.now()<suppressClickUntil){e.preventDefault();e.stopPropagation();}
},true);

// 右键菜单：点击只负责移动，工坊/洗练/出售等入口都在这里。
function closeItemMenu(){document.querySelector('.item-menu')?.remove();}
function openItemMenu(source,e){
  closeItemMenu();hideEquipmentTooltip();
  const {kind,id,item,from}=source;
  const btn=(action,label,extra='')=>`<button type="button" data-action="${action}" data-id="${esc(id)}" ${extra}>${label}</button>`;
  let rows='';
  if(kind==='item'){
    rows=btn('open-craft','前往工坊（洗练）')
      +(abyssSocketCount(item)?btn('abyss-inspect','深渊孔镶嵌'):'')
      +(from==='equip'?btn('unequip','卸下装备')
        :btn('equip','装备',`data-slot="${esc(bagTarget(item)||item.slot)}"`)
         +(from==='stash'?btn('stash-take','取出到行囊'):btn('stash-put','存入仓库'))
         +btn('protect',item.protected?'解锁':'锁定')
         +btn('salvage','出售',item.protected?'disabled':''));
  }else if(kind==='flask'){
    const slot=(state.flasks||[]).findIndex(x=>x.flask?.id===id);
    rows=btn('flask-inspect','洗练药剂')
      +(slot>=0?btn('flask-settings','药剂设置')+`<button type="button" data-action="flask-unequip" data-id="${slot}">卸下药剂</button>`
        :btn('flask-equip','装配')+btn('protect',item.protected?'解锁':'锁定')
         +btn('salvage','出售',item.protected?'disabled':''));
    if(slot>=0)rows=rows.replace(`data-action="flask-settings" data-id="${esc(id)}"`,`data-action="flask-settings" data-id="${slot}"`);
  }else{
    rows=btn('map-select','放入地图仪（加工/开启）');
  }
  const menu=document.createElement('div');
  menu.className='item-menu';menu.setAttribute('role','menu');
  menu.innerHTML=`<div class="item-menu-title">${esc(item.name)}</div>${rows}`;
  document.body.appendChild(menu);
  menu.style.left=`${Math.min(e.clientX,innerWidth-menu.offsetWidth-8)}px`;
  menu.style.top=`${Math.min(e.clientY,innerHeight-menu.offsetHeight-8)}px`;
  menu.querySelector('button:not([disabled])')?.focus({preventScroll:true});
}
document.addEventListener('contextmenu',e=>{
  if(heldState){e.preventDefault();endDrag();return;}
  const source=!e.target.closest?.('.item-lock')&&dragSource(e.target);
  if(!source||source.kind==='gem')return;
  e.preventDefault();openItemMenu(source,e);
});
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest?.('.item-menu'))closeItemMenu();
},true);

function clearDragHints(){
  document.querySelectorAll('.drop-ghost').forEach(el=>el.remove());
  document.querySelectorAll('[data-drop].drop-hover,[data-drop].drop-invalid').forEach(el=>el.classList.remove('drop-hover','drop-invalid'));
  document.querySelectorAll('.gem-drop-blank').forEach(el=>el.classList.remove('gem-drop-blank'));
  document.querySelectorAll('.page-tab.tab-hover').forEach(el=>el.classList.remove('tab-hover'));
}
function endDrag(){
  if(!dragState)return;
  clearTimeout(dragState.tabTimer);clearDragHints();
  dragState.clone?.remove();
  document.querySelectorAll('.drag-source').forEach(el=>el.classList.remove('drag-source'));
  document.body.classList.remove('item-dragging','item-held');
  if(heldState===dragState)heldState=null;
  dragState=null;
}
function gridCellAt(grid,e){
  const rect=grid.getBoundingClientRect();
  const cols0=Number(grid.dataset.cols)||12;
  const pitch=(rect.width-2*GRID_PAD+GRID_GAP)/cols0;
  const cell=pitch-GRID_GAP;
  return {
    x:Math.floor((e.clientX-rect.left+grid.scrollLeft-GRID_PAD)/pitch),
    y:Math.floor((e.clientY-rect.top+grid.scrollTop-GRID_PAD)/pitch),
    cols:Number(grid.dataset.cols)||12,rows:Number(grid.dataset.rows)||12,
    page:(Number(grid.dataset.page)||1)-1,cell,pitch,
  };
}
function updateDrag(e){
  const d=dragState;if(!d?.active)return;
  d.clone.style.left=`${e.clientX-d.grabX}px`;d.clone.style.top=`${e.clientY-d.grabY}px`;
  clearDragHints();d.cell=null;
  if(d.kind==='gem'){
    const target=document.elementFromPoint(e.clientX,e.clientY);
    const socketEl=target?.closest?.('[data-drop="gem-socket"]');
    const warehouseEl=!socketEl&&target?.closest?.('[data-drop="gem-warehouse"]');
    const panel=!socketEl&&!warehouseEl&&target?.closest?.('#gem-loadout-panel');
    const descriptor=socketEl?{type:'socket',slot:socketEl.dataset.slot,index:Number(socketEl.dataset.index),occupiedBy:socketEl.dataset.occupiedBy||null}
      :warehouseEl?{type:'warehouse'}:panel?{type:'blank'}:{type:'outside'};
    const verdict=resolveGemDrop(d,descriptor);
    if(verdict.kind==='socket')socketEl.classList.add('drop-hover');
    else if(verdict.kind==='unsocket'&&warehouseEl)warehouseEl.classList.add('drop-hover');
    else if(verdict.kind==='unsocket'&&panel)panel.classList.add('gem-drop-blank');
    d.cell={zone:'gem',verdict};
    return;
  }
  const target=document.elementFromPoint(e.clientX,e.clientY);
  if(!target)return;
  const tab=target.closest('[data-action="bag-page"],[data-action="stash-page"]');
  if(tab&&(d.kind==='item'||tab.dataset.action==='bag-page')){
    const tabPage=Number(tab.dataset.id)||1;
    if(tabPage===(tab.dataset.action==='bag-page'?bagPage:stashPage)){clearTimeout(d.tabTimer);d.hoverTab=null;return;}
    tab.classList.add('tab-hover');
    if(d.hoverTab!==tab){
      clearTimeout(d.tabTimer);d.hoverTab=tab;
      d.tabTimer=setTimeout(()=>{
        if(!dragState?.active)return;
        if(tab.dataset.action==='bag-page')bagPage=Number(tab.dataset.id)||1;
        else stashPage=Number(tab.dataset.id)||1;
        render(); // 拖拽克隆挂在 body 上，重渲染不中断拖拽
      },450);
    }
    return;
  }
  clearTimeout(d.tabTimer);d.hoverTab=null;
  const zone=target.closest('[data-drop]');if(!zone)return;
  const kind=zone.dataset.drop;
  if(kind==='bag'||kind==='stash'){
    const at=gridCellAt(zone,e),{w,h}=itemSize(d.item);
    const dataPos=kind==='bag'?bagDataPos(at.page,at.x,at.y):stashDataPos(at.cols,at.page,at.x,at.y);
    const inBoard=at.x>=0&&at.y>=0&&at.x+w<=at.cols&&at.y+h<=at.rows;
    const verdict=!inBoard?{kind:'invalid',reason:'超出格子范围。'}
      :d.kind==='map'?{kind:'invalid',reason:'地图放在地图仓库，放到地图仪上加工。'}
      :d.kind==='flask'&&kind==='stash'?{kind:'invalid',reason:'药剂不能存入仓库。'}
      :dropVerdict(state,kind,d.item,dataPos,kind==='stash'?at.cols:undefined);
    const ghost=document.createElement('div');
    ghost.className=`drop-ghost${verdict.kind==='swap'?' swap':verdict.kind==='invalid'?' invalid':''}`;
    ghost.style.left=`${GRID_PAD+Math.min(Math.max(at.x,0),at.cols-w)*at.pitch}px`;
    ghost.style.top=`${GRID_PAD+Math.min(Math.max(at.y,0),at.rows-h)*at.pitch}px`;
    ghost.style.width=`${w*at.cell+(w-1)*GRID_GAP}px`;
    ghost.style.height=`${h*at.cell+(h-1)*GRID_GAP}px`;
    zone.appendChild(ghost);
    d.cell={zone:kind,dataPos,verdict};
    return;
  }
  const ok=kind==='shop'?d.kind==='item'||d.kind==='flask'
    :kind==='equip'?d.kind==='item'
    :kind==='flask'?d.kind==='flask'
    :kind==='map-device'||kind==='map-bag'?d.kind==='map':kind==='craft-stage'?d.kind==='item':false;
  zone.classList.add(ok?'drop-hover':'drop-invalid');
  d.cell={zone:kind,slot:zone.dataset.slot,verdict:ok?{kind:'ok'}:{kind:'invalid',
    reason:kind==='equip'?'这里只能放装备。':kind==='flask'?'这里只能放药剂。'
      :kind.startsWith('map')?'这里只能放地图。':'这里不能放。'}};
}
window.addEventListener('pointermove',e=>{
  const d=dragState;if(!d)return;
  if(!d.active){
    if(Math.hypot(e.clientX-d.startX,e.clientY-d.startY)<7)return;
    startClone(d,{clientX:d.startX,clientY:d.startY});
  }
  e.preventDefault();updateDrag(e);
});
function dropDrag(){
  const d=dragState,cell=d.cell;
  if(!cell)return false;
  if(d.kind==='gem'){
    const verdict=cell.verdict;
    if(verdict.kind==='cancel')return false;
    const result=verdict.kind==='socket'
      ?act('gem-socket',{slot:verdict.slot,index:verdict.index,id:d.id})
      :act('gem-unsocket',{slot:verdict.slot,index:verdict.index});
    if(result.ok){clearGemSocketSelection();closeGemPicker();focusGem(null);render();}
    return result.ok;
  }
  if(cell.verdict.kind==='invalid'){toast(cell.verdict.reason||'这里放不下。',true);return false;}
  if(cell.zone==='craft-stage'){craftId=d.id;repeatCraft=null;pendingCraftDiff=null;render();return true;}
  if(cell.zone==='map-device'){
    selectedMapId=d.id;render();
    $('.selected-map')?.scrollIntoView({block:'start',behavior:'smooth'});
    return true;
  }
  if(cell.zone==='map-bag'){if(selectedMapId===d.id)selectedMapId=null;render();return true;}
  if(cell.zone==='shop'){
    const preview=sellPreview(state,d.id);
    pendingShopSell=preview.ok?preview:null;
    shopNotice=preview.ok?'':preview.message;
    if(!preview.ok)toast(preview.message,true);
    renderShop();return preview.ok;
  }
  if(cell.zone==='equip'){
    if((state.stash||[]).some(i=>i.id===d.id)&&!act('stash-take',{id:d.id}).ok)return false;
    return act('equip',{id:d.id,slot:cell.slot}).ok;
  }
  if(cell.zone==='flask'){return act('flask-equip',{id:d.id,slot:Number(cell.slot)}).ok;}
  // 落到行囊/仓库格位
  const {x,y,page}=cell.dataPos;
  if(d.from==='bag'||d.from==='stash'){
    const result=perform(state,'grid-move',{id:d.id,container:cell.zone,x,y,page});
    if(!result.ok||result.message.includes('交换'))toast(result.message,!result.ok);
    if(result.ok){save();render();}
    return result.ok;
  }
  // 从装备位/药剂位拖入：先卸下入行囊，再按落点移动（可与单件交换）。
  if(d.from==='equip'&&!perform(state,'unequip',{id:d.id}).ok){toast('行囊已满，请先腾出一个位置。',true);return false;}
  if(d.from==='flask'){
    const slot=(state.flasks||[]).findIndex(s=>s.flask?.id===d.id);
    if(slot>=0)perform(state,'flask-unequip',{slot});
  }
  const result=perform(state,'grid-move',{id:d.id,container:cell.zone,x,y,page});
  toast(result.ok?`已放入${cell.zone==='bag'?'行囊':'仓库'}。`:result.message,!result.ok);
  save();render();
  return result.ok;
}
window.addEventListener('pointerup',e=>{
  if(e.button!==undefined&&e.button>0)return;
  const d=dragState;if(!d)return;
  // 宝石没拖动（纯点击）：放行 click 走点选装入/展开/卸下，不拿起跟随。
  if(d.kind==='gem'&&!d.active){dragState=null;return;}
  suppressClickUntil=Date.now()+250;
  if(heldState===d){
    // 第二次点击放下：落在页签上先切页继续拿着；落点无效继续拿着，
    // Esc 或右键取消放回原处（数据从未移动，取消无副作用）。
    e.preventDefault();updateDrag(e);
    const tab=document.elementFromPoint(e.clientX,e.clientY)
      ?.closest('[data-action="bag-page"],[data-action="stash-page"]');
    if(tab&&(d.kind==='item'||tab.dataset.action==='bag-page')){
      if(tab.dataset.action==='bag-page')bagPage=Number(tab.dataset.id)||1;
      else stashPage=Number(tab.dataset.id)||1;
      render();updateDrag(e);return;
    }
    if(d.cell&&dropDrag())endHeld();
    else if(!d.cell)toast('放到行囊/仓库格子、装备位或商店柜台；Esc 取消。',true);
    return;
  }
  if(d.active){e.preventDefault();updateDrag(e);dropDrag();endDrag();return;}
  // 铸造页单击装备 = 选中铸造；其他页单击 = 拿起跟随鼠标。
  e.preventDefault();
  if(view==='craft'&&d.kind==='item'){dragState=null;craftId=d.id;render();return;}
  pickUp(d,e);
});
window.addEventListener('pointercancel',()=>{if(!heldState)endDrag();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&(heldState||dragState?.active))endDrag();closeItemMenu();});
document.addEventListener('change',e=>{
  if(e.target.id==='strategy-when'){
    const field=$('#strategy-value'),when=e.target.value;
    field.disabled=!['hp','mana','phase'].includes(when);
    field.max=when==='phase'?3:100;field.value=field.disabled||when==='phase'?1:40;return;
  }
});
function renderTree(){return talentView.render();}
function showSchools(){
  const rows=masteryClusters().filter(c=>masteryUnlocked(state,c.group)).map(c=>{
    const current=masteryEffect(state,c.group);
    const anchor=c.notables.find(n=>state.allocated.includes(n.id));
    return `<div class="school-row"><div><b>${c.mastery.name}</b><small>${anchor.name}${current?' · '+esc(current.text):' · 未选择'}</small></div><button class="btn small" data-action="school" data-id="${c.group}">${current?'更换':'选择专精'}</button></div>`;
  });
  openModal('天赋专精','原版规则：每个大天赋簇一个专精，分配花 1 点天赋并选一效果；更换消耗 1 颗后悔石。',rows.join('')||'<p class="muted">点亮任意大天赋后，其簇的专精会出现在这里。</p>');
}
function showSchool(group){
  const cluster=clusterForGroup(group);
  if(!cluster?.mastery||!masteryUnlocked(state,group)){showSchools();return;}
  const current=masteryEffect(state,group);
  const buttons=cluster.mastery.effects.map(e=>`<button class="school-option" ${masterySelectable(e)?'':'disabled'} data-action="school-apply" data-id="${group}" data-effect="${e.effect}"><b>${esc(e.text)}${current?.effect===e.effect?' · 当前':''}</b></button>`).join('');
  openModal(cluster.mastery.name,current?`更换消耗 1 颗后悔石，持有 ${state.currency.regret} 颗。`:'分配专精需要 1 点天赋。',buttons,`<button class="btn" data-action="schools">返回专精列表</button>`);
}
function inspectGem(kind,id){
  const main=kind==='skill',gem=(main?SKILLS:SUPPORTS).find(g=>g.id===id);if(!gem)return;
  if(main){
    openModal('主动技能详情','目录只读预览',`<div class="gem-inspect">${gemTileTip(state,gem,kind,icon,getStats(state))}</div>`,`<button class="btn" data-action="close-modal">返回</button>`);
    return;
  }
  const selected=state.supports.includes(id);
  const copy=structuredClone(state),result=perform(copy,'support',{id});
  const before=getStats(state),after=getStats(copy);
  const diff=result.ok?`<p class="gem-delta">直击参考 DPS：${num(before.dps)} → ${num(after.dps)}<br>生命上限：${before.maxHp} → ${after.maxHp}</p>`:'';
  const paused=!main&&socketInfo(selected?state:copy).inactive.includes(id);
  const action=selected?'卸下辅助':paused?'保留为暂停辅助':'连接辅助';
  const confirm=result.ok?`<button class="btn primary" data-action="confirm-gem" data-kind="support" data-id="${gem.id}">${action}</button>`:'';
  const status=selected?(paused?'已连接 · 暂停中':'已连接'):'查看效果后再决定';
  openModal('辅助详情',status,`<div class="gem-inspect">${gemTileTip(state,gem,'support',icon,after)}${diff}</div>`,`<button class="btn" data-action="close-modal">返回</button>${confirm}`);
}
function renderSkills(){
  const weapon=state.equipment.weapon;
  const stats=getStats(state);
  const supportNames=supportManaNames(stats);
  return `${gemLoadoutView(state)}<div class="gem-quality-bar"><button class="btn ${qualityMode?'primary':''}" data-action="quality-mode" aria-pressed="${qualityMode}">${icon('gem')} 品质 ${qualityMode?'· 点技能石 +1%（再点退出）':'· 棱石 ×'+state.currency.gemcutter}</button></div>${manaStrip()}${renderSkillTiles(state,{icon,ruleChip,stats})}`;
}
function formatStats(stats) {
  return Object.entries(stats).map(([key, value]) => `${STAT_NAMES[key] || key} ${value >= 0 ? "+" : ""}${RATIO_STATS.includes(key) ? pct(value) : num(value)}`).join(" · ");
}
function ascendancyCards(cls, preview = false) {
  return `<div class="ascendancy-grid ${preview ? "ascendancy-preview" : ""}">${cls.ascendancies.map((a) => {
    const selected = !preview && state.ascendancy === a.id;
    const content = `${icon(selected ? "check" : "crown")}<h3>${a.name}</h3><p>${a.description}</p>`;
    return preview ? `<article class="ascendancy-card">${content}</article>` : `<button class="ascendancy-card ${selected ? "selected" : ""}" data-action="ascend" data-id="${a.id}" ${state.level < 20 || selected || (state.ascendancy && (state.ascAllocated || []).length) ? "disabled" : ""}>${content}</button>`;
  }).join("")}</div>`;
}
function ascendancyEntry() {
  const cls = CLASSES.find((c) => c.id === state.classId), asc = cls.ascendancies.find((a) => a.id === state.ascendancy);
  return `<button class="ascendancy-entry" data-action="show-ascendancy">${icon(asc ? "check" : "crown")}<span>${asc ? asc.name + ((state.ascAllocated || []).length ? " · 退光升华点可更换" : " · 可更换分支") : state.level >= 20 ? "选择升华 · 已解锁" : "升华之路 · Lv.20解锁"}</span>${icon("chevron")}</button>`;
}
function ascNodeList() {
  if (!state.ascendancy) return "";
  const tree = ascTree(state), allocated = state.ascAllocated || [];
  const start = tree.find(n => n.start);
  const nodes = tree.filter(n => !n.start).map(n => {
    const on = allocated.includes(n.id);
    const reachable = n.connections.some(c => c === start.id || allocated.includes(c));
    const desc = n.description || "升华机制（已接）";
    const tip = [n.description, ...(n.unsupported || [])].filter(Boolean).join("；");
    const btn=`<button class="asc-node${on ? " on" : ""}${n.notable ? " notable" : ""}" data-action="asc-allocate" data-id="${n.id}" ${!on && !reachable ? `disabled aria-label="${esc(n.pobName)}，${esc(tip)}"` : `data-tip="${esc(tip)}"`}><strong>${esc(n.pobName)}</strong><small>${esc(desc)}</small></button>`;
    return !on && !reachable ? `<span class="tip-wrap" data-tip="${esc(tip)}">${btn}</span>` : btn;
  }).join("");
  return `<h3>升华天赋 ${allocated.length}/${ascPoints(state)} 点</h3><div class="asc-nodes">${nodes}</div>`;
}
function showAscendancy() {
  const cls = CLASSES.find((c) => c.id === state.classId);
  openModal(`${cls.name} · 升华之路`, state.ascendancy ? ((state.ascAllocated || []).length ? "退光全部升华点（每点 5 颗后悔石）后可更换分支。20/40/60/80 级各得 2 点升华天赋。" : "升华点已退光，可点击其他分支更换。") : state.level >= 20 ? "选择一条道路。之后退光升华点（每点 5 颗后悔石）可更换分支。" : "达到20级后解锁，当前仅供预览。", ascendancyCards(cls) + ascNodeList(), '<button class="btn" data-action="close-modal">返回冒险</button>');
}
function currencyOperation(currency,item,isMap) {
  const target=isMap?'map':'gear';
  if(currency.targets.includes(target)){
    const sample=currency.id==='awakener'&&item?awakeningCandidates(state,item)[0]:null;
    const blocked=item?craftPreflight(state,item,currency.id,isMap,sample?.id)||'':isMap?'先选择一张地图':'先选择一件装备';
    return {action:isMap?'map-craft':'craft',icon:'hammer',blocked,id:item?.id||''};
  }
  if(!isMap&&currency.targets.includes('gem'))return {view:'skills',icon:'book',note:'前往技能典籍选择要提升品质的技能。'};
  if(!isMap&&currency.targets.includes('flask'))return {icon:'potion',blocked:'在行囊点击一瓶药剂，在其详情中单瓶使用。'};
  if(!isMap&&currency.targets.includes('account')){
    const blocked=state.currency[currency.id]>0?'':'尚未持有此通货';
    return {action:'currency-use',icon:'spark',blocked,id:''};
  }
  return {icon:'lock',blocked:isMap?'此通货用于装备。':currency.targets.includes('map')?'请前往世界图鉴选择地图。':'此通货没有可用的目标。'};
}
function currencyOperationText(operation) {
  return operation.blocked||operation.note||'单击使用 · Shift 连用';
}
function currencyDescription(currency,item,isMap) {
  const operation=currencyOperation(currency,item,isMap),operationText=currencyOperationText(operation);
  return `<div class="currency-copy" style="--currency-color:${currencyColors[currency.id]}"><strong>${esc(currency.name)}</strong><p>${esc(currency.description)}</p><small>持有 ${num(state.currency[currency.id])}</small><small class="currency-operation-note">${esc(operationText)}</small></div>`;
}
// 单圆钮：悬停/聚焦看说明（equipmentHints），单击直接使用，不再两段式。
// 灰显只看数量（用户定版）：0 灰色，>0 正常颜色，不分可用不可用、不做可用高亮。
// 不可用不禁用按钮（aria-disabled），键盘/触控点它能听到/看到原因。
function currencyEntry(currency,item,isMap=false) {
  const operation=currencyOperation(currency,item,isMap),count=num(state.currency[currency.id]);
  const type=isMap?'map-craft':'craft';
  const armed=repeatCraft&&repeatCraft.type===type&&repeatCraft.id===(item?.id||'')&&repeatCraft.currency===currency.id;
  const precious=CONFIRM_CURRENCIES.includes(currency.id);
  const status=operation.blocked?`不可用：${operation.blocked}`:operation.note||'单击使用，Shift 连用';
  return `<button type="button" class="currency-token craft-orb${count>0?'':' empty'}"${precious?' precious':''}${armed?' repeat-armed':''}" style="--currency-color:${currencyColors[currency.id]}" data-action="craft-orb" data-currency-tooltip="${currency.id}" data-currency="${currency.id}" data-id="${esc(item?.id||'')}" data-map="${isMap}" aria-disabled="${!!operation.blocked}" aria-pressed="${!!armed}" aria-label="${esc(currency.name)}，持有 ${count} 枚，${esc(status)}">${icon(currencyIcons[currency.id]||'gem','currency-icon')}<span class="craft-orb-name">${esc(currency.name.replace('的','').slice(0,2))}</span><span class="currency-token-count" data-currency-count="${currency.id}">${count}</span></button>`;
}
let seenCraftResources='';
function syncCurrencyWorkbench() {
  const stage=$('.craft-stage');
  if(!stage)return;
  const resources=CURRENCIES.map(currency=>state.currency[currency.id]||0).join(',')
    +'|'+(craftId||'')+'|'+(selectedMapId||'')+'|'+(state.log.at(-1)?.id||'');
  if(resources===seenCraftResources)return;
  seenCraftResources=resources;
  stage.querySelectorAll('.craft-orb').forEach(orb=>{
    const currency=CURRENCIES.find(entry=>entry.id===orb.dataset.currency),isMap=orb.dataset.map==='true';
    const item=isMap?state.maps.find(map=>map.id===orb.dataset.id):findItem(orb.dataset.id);
    const operation=currencyOperation(currency,item,isMap);
    orb.querySelector('[data-currency-count]').textContent=num(state.currency[currency.id]);
    orb.classList.toggle('empty',!(state.currency[currency.id]>0));
    orb.setAttribute('aria-disabled',String(!!operation.blocked));
    orb.setAttribute('aria-label',`${currency.name}，持有 ${num(state.currency[currency.id])} 枚，${operation.blocked?`不可用：${operation.blocked}`:operation.note||'单击使用，Shift 连用'}`);
  });
  equipmentHints.refresh();
}
// 中央装备卡：复用装备详情 plate（图标/名称稀有度色/基底/物等/品质/词缀），
// 只取目标装备那张（详情默认带已装备对比），词缀行按前后缀/工艺/隐式分色。
function craftCenterHtml(item) {
  if(!item)return `<div class="craft-stage-empty">${icon('hammer')}<p>从左侧点击或拖入一件装备</p></div>`;
  let html=equipmentAffixes(item);
  const plates=html.split('<section class="plate ');
  if(plates.length>2)html=('<section class="plate '+plates.at(-1)).replace(/(\s*<\/div>)+\s*$/,'');
  html=html.replace(/<div class="roll"><b>([^<]*)/g,(match,label)=>{
    const side=label.startsWith('前')?'prefix':label.startsWith('后')?'suffix'
      :label.startsWith('腐化')?'corrupted':label.startsWith('传奇')?'unique':'implicit';
    const crafted=label.includes('工艺')?' crafted':'';
    return `<div class="roll roll-${side}${crafted}"><b>${label}`;
  });
  const marks=[
    ...new Set((item.influences||[]).map(influenceName)),
    Object.values(item.eldritch||{}).some(Boolean)&&'异能',
    [...(item.prefixes||[]),...(item.suffixes||[])].some(a=>a.fractured)&&'分裂',
    item.corrupted&&'已腐化',item.mirrored&&'镜像',item.protected&&'已锁定',
  ].filter(Boolean);
  const shades={'白':'#eee8da','红':'#ff998d','绿':'#91daaa','蓝':'#94c6ff'};
  const sockets=item.sockets?.colors?.length?`<div class="craft-sockets" role="img" aria-label="插槽 ${item.sockets.linkGroups.map(g=>g.map(i=>item.sockets.colors[i]).join('—')).join(' · ')}">${item.sockets.linkGroups.map(group=>
    `<span class="craft-socket-group">${group.map(i=>`<span class="craft-socket" style="--socket-color:${shades[item.sockets.colors[i]]||'#eee8da'}"></span>`).join('<span class="craft-socket-link"></span>')}</span>`).join('')}</div>`:'';
  return `${marks.length?`<div class="craft-marks">${marks.map(mark=>`<span class="craft-mark${mark==='已腐化'?' corrupted':''}">${esc(mark)}</span>`).join('')}</div>`:''}${html}${sockets}`;
}
function mapCenterHtml(map) {
  if(!map)return `<div class="craft-stage-empty">${icon('map')}<p>选择一张地图加工</p></div>`;
  const rows=map.mods.map(mod=>{
    const definition=MAP_MODS.find(entry=>entry.id===mod.id);
    return definition?`<div class="roll roll-map"><b>词缀</b><span>${esc(mapRiskText(map,definition,mod.value))}</span></div>`:'';
  }).join('');
  return `<section class="plate ${map.rarity} craft-map-card"><header><div class="relic">${icon('map')}</div><div>
    <div class="gem-chips"><span class="gem-chip">${rarityNames[map.rarity]}</span><span class="gem-chip">品质 ${map.quality}%</span><span class="gem-chip">数量 +${pct(mapBonuses(state,map).quantity)}</span></div>
    <h3>T${map.tier} · ${esc(map.name)}</h3></div></header>
    <div class="explicit">${rows||'<div class="roll roll-map"><b>词缀</b><span>未附加风险词缀</span></div>'}</div></section>`;
}
function currencyWorkbench(item,isMap=false) {
  const type=isMap?'map-craft':'craft';
  const armed=repeatCraft&&repeatCraft.type===type&&repeatCraft.id===(item?.id||'');
  const repeatName=armed?CURRENCIES.find(c=>c.id===repeatCraft.currency)?.name:'';
  return craftStageView({
    isMap,
    mapCurrencyIds:CURRENCIES.filter(c=>c.targets.includes('map')).map(c=>c.id),
    centerHtml:isMap?mapCenterHtml(item):craftCenterHtml(item),
    renderOrb:id=>currencyEntry(CURRENCIES.find(c=>c.id===id),item,isMap),
    repeatHtml:armed?`<div class="craft-repeat-chip" role="status">${icon('refresh')}<span>连用中 · ${esc(repeatName)}</span><button type="button" class="craft-repeat-exit" data-action="craft-repeat-exit" aria-label="退出连用">退出</button></div>`:'',
    resultHtml:lastCraftResult?`<p class="craft-result" aria-live="polite">${esc(lastCraftResult)}</p>`:'',
  });
}
function craftOptions(item,isMap=false){return currencyWorkbench(item,isMap);}
// 词缀变化高亮：使用前快照中央卡词缀行，结果渲染后比对标色。铸造页只显示当前词缀，移除的旧词缀不留影（用户定版）。
function captureCraftRows() {
  const center=$('.craft-stage-center');
  if(!center)return null;
  return [...center.querySelectorAll('.roll')].map(row=>({
    label:row.querySelector('b')?.textContent.trim()||'',
    text:row.querySelector('span')?.textContent.trim()||row.textContent.trim(),
  }));
}
function applyCraftDiff() {
  if(!pendingCraftDiff)return;
  const before=pendingCraftDiff;pendingCraftDiff=null;
  const center=$('.craft-stage-center');
  if(!center)return;
  const rows=[...center.querySelectorAll('.roll')];
  const after=rows.map(row=>({
    label:row.querySelector('b')?.textContent.trim()||'',
    text:row.querySelector('span')?.textContent.trim()||row.textContent.trim(),
  }));
  const {added,changed}=diffRolls(before,after);
  const mark=(list,cls)=>{
    const used=new Set();
    for(const target of list){
      const index=after.findIndex((row,i)=>!used.has(i)&&row.label===target.label&&row.text===target.text);
      if(index>=0){used.add(index);rows[index].classList.add(cls);}
    }
  };
  mark(added,'roll-added');mark(changed,'roll-changed');
}
// 真正执行一次铸造（确认/连用判定在 requestCraft 与圆钮处理里做完）。
function showCraftResult(message) {
  lastCraftResult=message||'';
  const stage=$('.craft-stage');
  if(!stage||!lastCraftResult)return;
  let chip=stage.querySelector('.craft-result');
  if(!chip){chip=document.createElement('p');chip.className='craft-result';chip.setAttribute('aria-live','polite');stage.append(chip);}
  chip.textContent=lastCraftResult;
}
function craftAct(type,id,currency,donorId,options={}) {
  const before=captureCraftRows();
  const result=act(type,{id,currency,donorId},options);
  if(result.ok){
    // 连用中若已不可再用（孔满/词缀满/数量耗尽）自动退出，免得卡住。
    if(repeatCraft&&repeatCraft.type===type&&repeatCraft.id===id){
      const item=type==='map-craft'?state.maps.find(m=>m.id===id):findItem(id);
      const def=CURRENCIES.find(c=>c.id===repeatCraft.currency);
      if(!item||!def||currencyOperation(def,item,type==='map-craft').blocked){
        repeatCraft=null;render();
      }
    }
    pendingCraftDiff=before;applyCraftDiff();
    showCraftResult(result.message);
    // 渲染会丢焦点：还给刚用的圆钮，键盘连用不用重新 Tab。
    if(!$('#modal').open)$(`.craft-orb[data-currency="${currency}"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
  }
  return result;
}
function renderCraft(){
  const all=[...state.inventory,...Object.values(state.equipment).filter(Boolean)],item=all.find(i=>i.id===craftId);
  bagPage=Math.min(bagPage,bagPageCount(state));
  const flasks=filteredBagFlasks();
  const left=wardrobe(state,bagFilters(),filteredInventoryItems(),{esc,icon,slotIcon,flaskRow:flaskRow(),flasks,flaskCell:flaskBagCell,flaskCount:flasks.length,hideStash:true});
  const panel=!item||craftPanelTab==='currency'?''
    :craftPanelTab==='bench'?benchView(state,item,esc)
    :craftPanelTab==='unveil'?unveilView(state,item,esc).replace('<details id="unveil-panel"','<details open id="unveil-panel"')
    :corruptionView(state,item,esc).replace('<details id="corruption-panel"','<details open id="corruption-panel"');
  const right=`${currencyWorkbench(item)}${craftPanelTabs(craftPanelTab,{disabled:!item})}${panel}`;
  return `<div class="craft-layout"><div class="craft-left">${left}</div><div class="craft-right">${right}</div></div>`;
}
function mapRiskList(map){
  const risks=map.mods.map(mod=>{const definition=MAP_MODS.find(entry=>entry.id===mod.id);return definition?`<li><b>${esc(definition.name)}</b> ${esc(mapRiskText(map,definition,mod.value))}</li>`:'';}).filter(Boolean);
  return `<ul class="map-mods">${risks.join('')||'<li>未附加风险词缀。</li>'}</ul>`;
}
function renderMaps(){
  const active=state.activeMap,map=state.maps.find(m=>m.id===selectedMapId),complete=state.mapCompletions.filter(Boolean).length;
  const currentZone=active||state.expedition.run||state.riftTier?null:state.zoneId;
  return `${routeTools(state,icon,true)}${riftControls(state)}${ruleChip('击败永夜之王解锁T1–T16地图；T1 随入场等级 +3，最高 68 级。地图可加工，40次遭遇，6道传送门。','地图规则')}<div class="quick-note experience-note" id="experience-range"><span>人物 Lv.${state.level} · 满额区域 Lv.${Math.max(1,state.level-experienceSafeRange(state.level))}–${Math.min(100,state.level+experienceSafeRange(state.level))} · 单怪经验</span>${hint('等级接近的地图提供完整经验；等级差过大会双向衰减。地图卡显示普通怪经验。', '地图经验说明')}</div><details class="panel campaign-panel" ${active||state.expedition.run||state.riftTier?'':'open'}><summary>剧情世界 · 12 个区域 <span class="muted">${active||state.expedition.run?'请先结束地图或远征':state.riftTier?'选区可离开裂隙':`当前：${ZONES[state.zoneId].name} · 选区前往`}</span></summary><div class="campaign-grid">${ZONES.map(z=>`<button class="campaign-zone ${currentZone===z.id?'selected':''}" ${currentZone===z.id?'aria-current="location"':''} style="--zone-color:${z.color}" data-action="zone" data-id="${z.id}" ${z.id>state.highestZone||active||state.expedition.run?'disabled':''}><span class="mono">${String(z.id+1).padStart(2,'0')} · Lv.${z.level}</span><strong>${z.name}</strong><small>${z.id>state.highestZone?`击败${ZONES[z.id-1].boss}解锁`:`${state.bosses[z.id]?'✓ ':''}首领：${z.boss}`}</small><small>等级差经验 ${pct(experienceRewards({...state,zoneId:z.id,riftTier:0},null).multiplier)}</small></button>`).join('')}</div></details><section class="panel atlas-panel" data-drop="map-device"><div class="panel-head"><h2 class="panel-title">${icon('compass')}异界地图仪</h2><span class="badge">${state.bosses[11]?'已解锁':'击败永夜之王解锁'}</span></div><div class="atlas-body">${active?`<div class="map-active"><h3 class="gold">T${active.item.tier} · ${esc(active.item.name)}</h3><p><b data-map-kills>${active.kills}</b>/40 遭遇 · <b data-map-portals>${active.portals}</b>/6 传送门 · 物品数量 +${pct(mapBonuses(state).quantity)}</p>${mapRiskList(active.item)}<div class="bench-actions"><button class="btn small primary" data-view="explore">观察战斗</button><button class="btn small" data-action="map-abandon">放弃当前地图</button></div></div>`:'<p class="muted">点击拿起地图，放到地图仪上加工、开启；右键地图也可加工。完成返还同阶地图，18% 几率额外获得高一阶。</p>'}<div class="toolbar"><label class="switch-label"><input type="checkbox" data-setting="autoMaps" ${state.autoMaps?'checked':''}>完成后自动开启同阶或更低地图</label><button class="btn small" data-action="map-buy" ${state.bosses[11]&&state.currency.chaos>=3?'':'disabled'}>购买 T1 · 3 混沌石</button></div><div class="atlas-progress"><span>稀有地图首通 ${complete}/16</span></div><div class="atlas-track">${state.mapCompletions.map((done,i)=>`<span class="${done?'done':''}">T${i+1}${done?' ✓':''}</span>`).join('')}</div></div></section><div class="toolbar craft-inventory-heading"><h2>地图仓库</h2><span class="muted">${state.maps.length}/48 · 最高 T16</span></div>${map?`<section class="panel selected-map"><div class="panel-head"><h3 class="gold">T${map.tier} · ${esc(map.name)}</h3><button class="btn primary small" data-action="map-start" data-id="${esc(map.id)}" ${active||state.expedition.run||!state.equipment.weapon?'disabled':''}>消耗并开启</button></div><div class="atlas-body"><p class="experience-note" data-selected-map-xp>区域 Lv.${experienceRewards(state,map).areaLevel} · ${experienceDescription(map)}</p>${craftOptions(map,true)}</div></section>`:''}<div class="map-inventory" data-drop="map-bag">${state.maps.map(m=>`<button class="map-card ${m.rarity} ${selectedMapId===m.id?'selected':''}" data-drag-map="${esc(m.id)}" data-id="${esc(m.id)}" aria-pressed="${selectedMapId===m.id}">${icon('map')}<span><strong>T${m.tier} · ${esc(m.name)}</strong><small>Lv.${experienceRewards(state,m).areaLevel} · ${rarityNames[m.rarity]} · 品质${m.quality}% · ${m.mods.length}词缀</small><small data-map-xp="${esc(m.id)}">经验 ${pct(experienceRewards(state,m).multiplier)} · 普通怪 ${experienceRewards(state,m).normal}</small></span><b>+${pct(mapBonuses(state,m).quantity)}</b></button>`).join('')||'<div class="empty">尚无异界地图。击败永夜之王可领取三张 T1。</div>'}</div>`;
}

function renderJournal(){return `<div class="session-stats">${[[state.kills,'击败敌人'],[state.bossKills,'击败首领'],[state.deaths,'营火复苏'],[duration(state.elapsed),'累计冒险']].map(([val,label])=>`<div class="session-stat"><strong>${typeof val==='number'?num(val):val}</strong><span>${label}</span></div>`).join('')}</div><article class="panel"><div class="panel-head"><h2 class="panel-title">${icon('scroll')}流亡者纪事</h2><span class="panel-sub">最近 80 条 · 新到旧</span></div><div class="journal-body">${logLines()}</div></article>`;}
function renderSettings(){return `<div class="notice">${icon('check')}游戏每 10 秒自动保存，切到后台或关闭时也会保存。离线收益最多 8 小时，暂停挂机时不会结算。</div><section class="panel"><div class="settings-row"><div><strong>自动前往下一区域</strong><p>击败首领且达到下一区域的满额经验等级后推进；失利时退到上一区域，升两级后重试，或手动再战。</p></div><label class="switch-label"><input type="checkbox" data-setting="autoAdvance" ${state.autoAdvance?'checked':''}><span class="sr-only">自动前往下一区域</span></label></div><div class="settings-row"><div><strong>地雷连锁引爆</strong><p>攒满所选颗数后按放置顺序连锁引爆；档位随地雷上限与单次投掷颗数变化。</p></div>${mineThresholdControl('settings-mine-threshold')}</div><div class="settings-row"><div><strong>自动出售新掉落装备</strong><p>按白装、蓝装及以下或金装及以下设置阈值；传奇按下面的档位规则处理。已有装备不受影响。</p></div>${salvageControl('settings-salvage')}</div><div class="settings-row"><div><strong>传奇档位自动出售</strong><p>T5 最常见、T0 最稀有。拾取后出售低档传奇换商人回收，锁定装备不受影响。</p></div>${tierControl('settings-tier')}</div><div class="settings-row"><div><strong>PoE 掉落过滤器</strong><p>${esc(filterReportText())} T${state.filterProtectTier} 以上传奇默认受保护，不会被过滤器卖掉。</p></div><button class="btn small" data-action="loot-filter-open">${icon('eye')}${state.lootFilter?.enabled?'已启用 · 管理':'导入过滤器'}</button></div><div class="settings-row"><div><strong>角色名称</strong><p>为当前旅途设置易辨认的名字，不影响存档进度。</p></div><button class="btn small" data-action="rename-character">修改名字</button></div><div class="settings-row"><div><strong>导出旅途存档</strong><p>下载完整 JSON 存档，建议定期保留一份备份。</p></div><button class="btn small" data-action="export">${icon('download')}导出</button></div><div class="settings-row"><div><strong>导入存档</strong><p>请选择当前版本（v${VERSION}）的角色存档，确认后会替换当前角色进度。</p></div><button class="btn small" data-action="import">${icon('upload')}导入</button><input type="file" id="import-file" accept=".json,application/json" hidden></div><div class="settings-row"><div><strong>数值法则</strong><p>查看伤害、减伤、成长与词缀规则。</p></div><button class="btn small" data-view="balance">查看 ${icon('outward')}</button></div><div class="settings-row"><div><strong>游戏指南</strong><p>了解装备、天赋、战斗与挂机的基础规则。</p></div><button class="btn small" data-action="help">${icon('book')}阅读</button></div><div class="settings-row"><div><strong>选择其他角色</strong><p>保存这段旅途，返回角色列表继续或新建角色。</p></div><button class="btn small" data-action="character-list">角色列表</button></div><div class="settings-row"><div><strong>重新开始旅途</strong><p>仅清除当前角色，其他角色保留。请先导出备份。</p></div><button class="btn small" data-action="reset-dialog">${icon('refresh')}重启</button></div></section>`;}
function renderBalance(){const stats=getStats(state),monster=monsterStats(currentArea(state),false,state.activeMap?0:state.riftTier),mods=mapBonuses(state);monster.maxHp=Math.round(monster.maxHp*mods.hp);return `<section class="panel"><div class="panel-head"><h2 class="panel-title">${icon('swords')}当前战斗推演</h2><span class="badge">Lv.${state.level}</span></div><div class="balance-content">${[['单次基础伤害',num(stats.damage)],['直击参考DPS（含暴击）',num(stats.dps)],['技能施放间隔',`${stats.interval.toFixed(2)} 秒`],['暴击倍率',`${stats.critMulti.toFixed(2)} 倍`],['护甲物理减伤',pct(stats.reduction)],['元素抗性',`${pct(stats.resistance)} / 上限 ${pct(stats.resistCap)}`],['闪避率',`${pct(stats.evasion)} / 上限 50%`],['每秒再生',num(stats.regen)],['结界',num(stats.ward)],['能量护盾上限',num(stats.barrierMax)],['普通遭遇抢先量',`${stats.packLead.toFixed(3)} 秒`],['物品数量 IIQ',`${pct(stats.itemQuantity||0)} → 有效 ${pct(diminishedBonus(stats.itemQuantity||0))}`],['物品稀有度 IIR',`${pct(stats.itemRarity||0)} → 有效 ${pct(diminishedBonus(stats.itemRarity||0))}`],['本区普通怪生命',num(monster.maxHp)],['本区普通怪直击耗时（首击抗性）',stats.dps?`${(monster.maxHp/outgoing(state,monster,stats.dps,stats.damageParts)).toFixed(1)} 秒`:'无有效直击']].map(([key,val])=>`<div class="stat-chip"><span>${key}</span><b>${val}</b></div>`).join('')}</div></section><div class="guide" style="margin-block-start:20px"><h3>伤害与防御</h3><p>所有职业、装备与天赋的同类百分比先相加，再计算乘区。伤害、攻击速度、暴击为独立乘区。技能共享属性，并受武器、辅助和机制天赋影响。参考DPS包含固有连击、辅助重复、双倍、周期增幅和暴击期望，不计持续伤害或临时、目标和生命条件增益；实际效果以战斗为准。</p><div class="formula">DPS = 单次基础伤害 × 技能倍率 × 技能等级 × 辅助伤害<br>　　÷ 实际技能间隔 × 辅助重复 × 命中几率<br>　　× [1 + 暴击率 × (暴击倍率 − 1)]<br>护甲减伤 = 护甲 ÷ (护甲 + 180 + 12 × 角色等级)</div><p>敌人伤害为 65% 物理、35% 区域元素；第 7 区起改为 65% 物理、25% 元素和 10% 混沌。第 9 区起首领穿透 5% 区域元素抗性。先判定闪避，再分别计算减伤。护甲减伤最高 65%，元素抗性上限默认 75%（净界开启时 78%），暴击率最高 60%。闪避在 35% 后收益递减，逐渐接近 50%，继续投入仍有效。</p><p>普通遭遇中，移动速度、照明范围、匹配技能的投射物速度、额外箭矢、额外投射物和范围可让首击提前。每场最多提前半个技能间隔且最多 0.5 秒，零头累计至下次。首领和木桩按单体结算。</p><h3>装备与成长</h3><p>基底属性与隐式词缀按装备基底决定；可能没有隐式词缀，也可能包含多项属性，数值不随物等放大。魔法装备最多 1 前缀与 1 后缀，稀有装备最多 3 前缀与 3 后缀，同组词缀不会重复。基底标签、物等、势力与工艺来源共同决定可选阶级和生成权重。每条词缀在对应阶级的范围内取值，复合词缀逐项掷值、只占一个位置。详情标有「未结算」的效果仅保留说明。异界地图掉落稀有装备时，塑界者和裂界者各有 5% 机会出现，基底与物等须有对应的可用词缀。</p><p>剧情每 20 次遭遇挑战首领，远征每 10 次，异界地图为第 40 次。每场遭遇是一群怪：普通/魔法整群共享血池，稀有怪先打主怪、范围伤害清随从，首领单体。每个成员独立判定装备（基础 2%）与通货，清群越快掉落越快；经验与击杀触发按场结算。玩家数量/稀有度先递减（100%→有效 67%），再与怪物固有加成（魔法 +60%、稀有主怪数量 +220%/稀有 +180%、首领 +400%/+300%）和地图加成乘算，数量倍率换算成判定次数。传奇占装备份额基础 2.8% 并随稀有倍率上升，抽中传奇后按社区档位份额抽档（T5 54.3%、T4 34%、T3 10.9%、T2 0.8%、T1 0.036%、T0 0.005%），刷图约 10 分钟一件 T5。首领每次判定 4%、数量倍率约 5 次判定，传奇约 2% 一场；每第三个首领若掉装备至少稀有。低档传奇可按档位自动出售，也可导入 PoE 过滤器（Hide 拾取后自动卖，T2 以上默认保护）。剧情首领解锁下一区域。区域与人物的等级差在 3 + floor(人物等级/16) 内获得满额经验；超出部分按 exp(−(超出等级差/8)²) 衰减，最低为基础经验的 1%。远距离越级也会衰减。整数结算可为 0，不保证每杀至少 1 点；主技能和辅助同步受影响，掉率不受影响。</p><h3>技能、通货与地图</h3><p>每个主技能与辅助独立训练至 20 级，装备加成后有效等级最高 40 级。普通主技能每级训练增加 1.8% 伤害，装备等级加成按技能成长表换算。升至下一级需 2500 × 1.75^(当前等级−1) 经验；当前主技能获得击杀经验的 100%，生效的辅助各获得 50%，启迪只加成主技能经验。</p><p>崇高石区域等级 35 起基础每杀 0.002%，神圣石等级 50 起 0.001%；两者与剥离石只能掉落。神圣石重掷当前阶级的显式词缀或传奇可变数值。祝福石重掷可变基底隐式。腐化隐式与异能隐式会替换原有基底隐式。</p><p>世界图鉴列出 12 个剧情区。永夜之王解锁 T1–T16 地图、品质与最多 6 条风险词缀。每张消耗后进行 40 次遭遇，6 次死亡关闭；完成返还同阶普通地图，18% 几率额外获得更高一阶。地图可用通货洗练词缀与品质。</p><h3>平衡的边界</h3><p>规则与离线收益使用同一战斗引擎。20 级后经验需求逐步加速增长；角色上限 100，物等上限 100，技能训练上限 20，地图最高 T16，裂隙上限 30。随游戏附带可复现的长期模拟与平衡报告；随机装备与自由天赋的所有组合无法穷举，后期仍需要实际游玩数据持续调校。</p></div>`;}

function updateHeader(){
  $('#top-chaos').textContent=state.currency.chaos;$('#top-points').textContent=passivePoints(state);$('#nav-points').textContent=passivePoints(state)||'';
}
let seenLevel=state?.level,seenKills=state?.kills,seenZone=state?.zoneId,seenMap=state?.activeMap?.item.id,seenGemLevels=state?Object.values(state.gems).map(g=>g.level).join(','):'',seenHighestZone=state?.highestZone,seenFinalBoss=state?.bosses?.[11]||0;
function updateFortificationStatus(){
  const stats=$('#character .character-stats');if(!stats)return;
  let row=$('#fortification-status');
  if(!row){row=document.createElement('div');row.id='fortification-status';row.className='stat-row';row.innerHTML='<span>护体</span><strong></strong>';stats.append(row);}
  row.hidden=state.fortifyStacks===0;
  row.querySelector('strong').textContent=`${state.fortifyStacks}层 · ${state.fortifyTimer.toFixed(1)}秒`;
}
function updateLive(){
  if(!state)return;
  updateHeader();const stats=getStats(state);updateFortificationStatus();
  if($('#strategy-panel')?.open){
    const el=$('#strategy-log'),html=strategyLog(state,esc);if(el.innerHTML!==html)el.innerHTML=html;
  }
  if($('#life-report')?.open){
    const el=$('#life-values'),next=document.createElement('div');next.innerHTML=survivalReportView(survivalReport(state,stats),esc);
    const html=next.querySelector('#life-values').innerHTML;if(el.innerHTML!==html)el.innerHTML=html;
  }
  const mana=$('#mana-readout');if(mana)mana.textContent=manaReadout(stats);
  const fortifyStatus=$('#fortification-status');
  if(fortifyStatus){fortifyStatus.hidden=state.fortifyStacks===0;fortifyStatus.querySelector('strong').textContent=`${state.fortifyStacks}层 · ${state.fortifyTimer.toFixed(1)}秒`;}
  const impale=$('#impale-status');if(impale)impale.textContent=impaleText(state,stats);
  updateWarcryView(state,stats);
  const orbs=$('#orb-status');if(orbs)orbs.textContent=orbText(state);
  const allyStatus=$('#ally-status');if(allyStatus)allyStatus.textContent=allyText(state,stats);
  const recallButton=$('#ally-panel [data-action="ally"][data-id="recall"]');
  if(recallButton){
    const recallRemaining=Math.max(0,(Number(state.allies.recallAt)||0)-state.elapsed);
    recallButton.disabled=!state.allies.units.length||recallRemaining>0;
    recallButton.textContent=recallRemaining>0?'召回 · '+recallRemaining.toFixed(2)+' 秒':'召回';
  }
  const defense=$('#defense-panel');
  if(defense?.open){
    const rows=$('#defense-rows'),markup=defenseRows(state,stats);
    if(rows.innerHTML!==markup)rows.innerHTML=markup;
    $('#defense-recent').textContent=mitigationText(state);
  }
  const gemLevels=Object.values(state.gems).map(g=>g.level).join(',');
  const route=routeKey(),routeChanged=seenRoute!==route,deathsChanged=seenDeaths!==state.deaths;
  const historyChanged=seenLog!==state.log.at(-1)?.id;seenLog=state.log.at(-1)?.id;
  const statsChanged=routeChanged||deathsChanged||seenMap!==state.activeMap?.item.id||gemLevels!==seenGemLevels;
  if(statsChanged){
    seenRoute=route;seenDeaths=state.deaths;seenMap=state.activeMap?.item.id;seenGemLevels=gemLevels;
    if(['explore','maps','skills'].includes(view))render();else renderCharacter();
    if(routeChanged){save();if($('#modal[open] .expedition-view')||$('#modal[open] [data-action="abandon-expedition"]'))showPanel(expeditionView(state));}
  }
  if($('#modal[open] [data-expedition-kills]'))$('[data-expedition-kills]').textContent=state.expedition.run?.kills??0;
  const retained=state.lootStats?.retained||0,bagChanged=retained!==seenRetained;
  seenRetained=retained;
  if(bagChanged&&(view==='inventory'||view==='craft'))syncInventory();
  
  const claimsChanged=seenBossKills!==state.bossKills||bagChanged;
  if(claimsChanged){seenBossKills=state.bossKills;updateClaims(state);}
  if((claimsChanged||seenKills!==state.kills||seenRunning!==state.running)&&$('#modal[open] .bounty-view'))updateBounty(document.activeElement.id);
  seenRunning=state.running;
  const gemLayout=socketInfo(state);
  document.querySelectorAll('[data-gem-level]').forEach(el=>el.textContent=effectiveGemLevel(state,el.dataset.gemLevel,stats,gemLayout));
  document.querySelectorAll('[data-gem-xp]').forEach(el=>{const g=gemProgress(state,el.dataset.gemXp);el.textContent=g.level===20?'已达等级上限':`${num(g.xp)} / ${num(gemXpForLevel(g.level))} 经验`;});
  document.querySelectorAll('[data-gem-bar]').forEach(el=>{const g=gemProgress(state,el.dataset.gemBar);el.max=gemXpForLevel(g.level)||1;el.value=g.level===20?1:g.xp;});updateGemTileEffects(state,stats,gemLayout);if(view==='skills'&&seenKills!==state.kills)equipmentHints.refresh();
  document.querySelectorAll('[data-map-kills]').forEach(el=>el.textContent=state.activeMap?.kills||0);
  document.querySelectorAll('[data-map-portals]').forEach(el=>el.textContent=state.activeMap?.portals||0);
  syncCharacterBars(state,stats);
  document.querySelectorAll('[data-character-attribute]').forEach(el=>{el.textContent=num(stats[el.dataset.characterAttribute]);});
  if(seenLevel!==state.level){
    const ascendancyUnlocked=seenLevel<20&&state.level>=20;seenLevel=state.level;renderCharacter();
    if(view==='inventory')for(const card of document.querySelectorAll('.loot[data-level]')){
      if(Number(card.dataset.level)<=state.level){card.querySelector('em')?.remove();card.removeAttribute('data-level');}
    }
    if(['tree','skills','maps','explore'].includes(view))render();
    if(ascendancyUnlocked&&$('#modal[open] .ascendancy-grid'))showAscendancy();
  }
  if(seenZone!==state.zoneId){seenZone=state.zoneId;if(['explore','maps'].includes(view))render();else renderCharacter();}
  if(seenHighestZone!==state.highestZone||!!seenFinalBoss!==!!state.bosses[11]){const zoneUnlocked=Number.isFinite(seenHighestZone)&&state.highestZone>seenHighestZone,atlasUnlocked=Number.isFinite(seenFinalBoss)&&seenFinalBoss===0&&(state.bosses?.[11]||0)>0;seenHighestZone=state.highestZone;seenFinalBoss=state.bosses?.[11]||0;if(zoneUnlocked)toast(`已解锁${ZONES[state.highestZone].name} · 首领悬赏可领装备`);else if(atlasUnlocked)toast('异界地图仪已解锁，可前往世界图鉴。');if(view==='maps'||view==='explore')render();}
  if(view==='explore'){
    syncField(state,stats,{icon,enemyStatuses});
    if(historyChanged)$('#combat-log').innerHTML=logLines(3);
    if(seenKills!==state.kills||deathsChanged){
      const list=$('#recent-loot'),next=recentLoot();if(list.innerHTML!==next){list.innerHTML=next;equipmentHints.sync();}
    }
  }
  syncCurrencyWorkbench();
  if(historyChanged&&view==='journal')$('#main-content').innerHTML=renderJournal();
  if(view==='inventory'&&seenKills!==state.kills&&$('#drop-readout'))$('#drop-readout').textContent=dropReadout();
  seenKills=state.kills;
}
function toast(message,error=false){clearTimeout(toastTimer);const el=$('#toast');el.textContent=message;el.className=`visible ${error?'error':''}`;toastTimer=setTimeout(()=>{el.className='';},3500);}
let saveError='';
function save(show=false,candidate=state){
  if(formal||candidate?.sandbox){if(show)toast('沙盒不写入正式角色。');return false;}
  if(!state)return true;
  lastSave=Date.now();
  try{
    characterStore.save(activeCharacterId,candidate);saveError='';
    $('#save-error')?.remove();
    if($('#save-status'))$('#save-status').textContent='旅途已保存';
    if(show)toast('旅途已保存。');return true;
  }catch(error){
    const reason=error.name==='QuotaExceededError'?'浏览器空间不足':error.message||'浏览器无法保存';
    const text=error.code==='CHARACTER_CONFLICT'?reason:`未保存：${reason}。请导出备份。`;
    if(show||text!==saveError||candidate!==state)toast(text,true);
    saveError=text;
    if($('#save-status'))$('#save-status').textContent='未保存';
    $('#save-error')?.remove();
    $('#page-heading')?.insertAdjacentHTML('beforebegin',`<div id="save-error" class="notice" role="alert">${esc(text)} <button class="btn small" data-action="export">导出进度</button></div>`);
    if($('#modal').open&&candidate!==state){
      $('#import-error')?.remove();$('.modal-actions')?.insertAdjacentHTML('beforebegin',`<p id="import-error" class="red" role="alert">导入未生效。${esc(text)}</p>`);
    }
    return false;
  }
}
function openModal(title,subtitle,body,actions=''){bagSettingsOpen=false;hideEquipmentTooltip();const m=$('#modal');$('#modal-content').innerHTML=`<div class="modal-head"><div><h2 id="modal-title">${title}</h2>${subtitle?`<p>${subtitle}</p>`:''}</div><button class="modal-close" data-action="close-modal" aria-label="关闭弹窗">${icon('close')}</button></div><div class="modal-body">${body}${actions?`<div class="modal-actions">${actions}</div>`:''}</div>`;if(!m.open)m.showModal();m.scrollTop=0;}
function closeModal(){pendingImport=null;pendingBulkSalvage=null;bagSettingsOpen=false;$('#modal').close();}
$('#modal').addEventListener('cancel',()=>{pendingImport=null;pendingBulkSalvage=null;bagSettingsOpen=false;});
function findItem(id){return state.inventory.find(i=>i.id===id)||(state.stash||[]).find(i=>i.id===id)||Object.values(state.equipment).find(i=>i?.id===id);}
function equipmentAffixes(item,trigger,advanced){return itemDetail(state,item,bagTarget(item),esc,{advanced}).html;}
function showItemDetail(id){
  const item=findItem(id);if(!item)return;
  const detail=itemDetail(state,item,bagTarget(item),esc,{detail:true});
  openModal(esc(detail.title),'',detail.html,
    `${detail.actions}<button class="btn" data-action="close-modal">返回</button>`);
}
function hideEquipmentTooltip(){equipmentHints.hide();}
let shopFilters={attr:'all',kind:'all',query:''},pendingShopSell=null,shopNotice='';
// Non-modal dialog: the page (and the bag grid) stays reachable so
// equipment can be dragged into the sell counter. Opening the shop
// never changes the current view.
function shopDialog(){
  let dialog=$('#shop-dialog');
  if(!dialog){
    dialog=document.createElement('dialog');
    dialog.id='shop-dialog';dialog.setAttribute('aria-labelledby','shop-title');
    document.body.append(dialog);
  }
  return dialog;
}
function renderShop(){
  const dialog=shopDialog();
  dialog.innerHTML=`<div class="modal-head shop-head"><div><h2 id="shop-title">商店</h2><p>技能石按需求等级与属性陈列，购买入技能石仓库；拖装备到柜台售出。</p></div><button class="modal-close" data-action="shop-close" aria-label="关闭商店">${icon('close')}</button></div><div class="modal-body shop-body">${shopView(state,shopFilters,pendingShopSell,shopNotice,icon)}</div>`;
}
function openShop(){
  if(!state)return;
  hideEquipmentTooltip();renderShop();
  const dialog=shopDialog();
  if(!dialog.open)dialog.show();
  dialog.querySelector('[data-action="shop-close"]')?.focus({preventScroll:true});
}
function closeShop(){pendingShopSell=null;shopNotice='';const dialog=$('#shop-dialog');if(dialog?.open)dialog.close();}
function showRenameCharacter(){const name=characterName();openModal('修改角色名称','名称需为 1–24 个 Unicode 字符，不可含控制字符或尖括号，且不能与其他角色重复。',`<label class="character-name-field" for="rename-character-name">新名称<input id="rename-character-name" maxlength="32" value="${esc(name)}" autocomplete="off"><small class="name-error" aria-live="polite"></small></label>`,`<button class="btn" data-action="close-modal">取消</button><button class="btn primary" data-action="rename-confirm">保存名称</button>`);$('#rename-character-name')?.focus();}
function renameCharacter(){const input=$('#rename-character-name'),err=$('.name-error');try{const name=validateCharacterName(input?.value||'');if(characterStore.characters.some(c=>c.id!==activeCharacterId&&c.name===name))throw Error('角色名称已存在。');characterStore.rename(activeCharacterId,name);closeModal();renderCharacter();save();toast('角色名称已更新。');}catch(error){if(err)err.textContent=error.message;input?.focus();}}
function riftControls(state){
    if(!state.bosses[11]||state.activeMap||state.expedition.run)return '';
    const tier=state.riftTier,selected=tier?Math.min(30,tier+1):1;
    const options=Array.from({length:30},(_,i)=>`<option value="${i+1}"${i+1===selected?' selected':''}>第 ${i+1} 层 · 奖励 +${10*(i+1)}%</option>`).join('');
    return `<section class="rift-controls"><h3 class="gold">余烬裂隙 · ${tier?`当前第 ${tier} 层`:'终局挑战'}</h3>
      <p class="muted">每层敌人生命 ×1.075、伤害 ×1.035；经验 +10%，掉落物等 +2（受穿戴等级限制）。同一遭遇连败两次会原层暂停。</p>
      <div class="rift-actions"><select class="select" id="rift-tier" aria-label="选择裂隙层数">${options}</select><button class="btn primary" data-action="rift-enter">进入所选层</button>${tier?'<button class="text-btn" data-action="rift" data-tier="0">退出裂隙</button>':''}</div></section>`;
}
function showHelp(){openModal('欢迎来到余烬纪元','一份写给初行者的手札',`<div class="guide"><h3>01 · 整备，然后出发</h3><p>开局先选择永久职业，随身只有一把职业武器和一瓶生命药剂。1级没有可分配天赋点，每升1级获得1点，从免费的职业起点向外连接。回到荒野探索，点击“踏入荒野”开始自动战斗。默认自动推进。想留在本区收集印记时，取消勾选“自动推进”。</p><h3>02 · 留意生命，选择道路</h3><p>第 20 场为区域首领，第三次攻击是重击。护幕冷却完成时，角色会在重击前自动开启护幕。护幕挡下重击会让首领露出 3 秒破绽，直击增伤 35%，并自动施放已就绪的燃烬。首通可在首领悬赏免费选一件装备，同区反复击杀可用印记兑换。击败后可探索下一区域；强度不足时可留在旧区域积累装备。倒下后 8 秒自动复苏。战斗外可免费休整恢复全部生命。默认生命低于 40% 时可自动喝药，消耗 10/30 充能回复 30% 生命，冷却 8 秒，击杀补充充能。击败永夜之王后，“世界图鉴”解锁消耗型地图，另有 30 层余烬裂隙。</p><h3>03 · 装备的无限可能</h3><p>普通、魔法、稀有分别最多拥有 0、2、6 条额外词缀，基底属性与隐式按装备基底决定；无隐式的防具不会额外赠送词缀。稀有最多 3 前缀 + 3 后缀，同组不会重复。打造只消耗通货本身，${CURRENCIES.length} 类通货可在工坊的“通货图鉴”查看。首领不保底通货；崇高石、神圣石和剥离石仅掉落。工艺台可补一条指定词缀，品质上限 20%。</p><h3>04 · 自由决定你的流派</h3><p>七种职业共享 ${TREE_NODES.length} 个天赋节点，其中有 ${TREE_NODES.filter(n=>n.effect).length} 个生效的机制核心。每位角色最多可获 123 点天赋点（升级 99 点 + 剧情任务 23 点 + 默认击杀全部盗贼 1 点）。力量、敏捷、智慧没有可分配属性点。可用中文、英文或编号搜索，再用「试点模式」预览路线。标有「仅供路径连接」的节点可通往其他天赋，未生效的原版词条会在属性变化中列出。20级通过角色面板选择三种升华之一，职业永久固定；升华退光升华点（每点5颗后悔石）后可更换分支。${SKILLS.length}种主技能和${SUPPORTS.length}种辅助随角色等级解锁；各自保留经验，最高 20 级。主技能获得击杀经验的 100%，生效的辅助各获得 50%，初始主手有两个相连白孔，可接一个辅助。换装后若有辅助暂停，在「技能典籍 → 技能插槽」切换部位，或用工匠石开孔、链接石连接、幻色石改色。天赋每返还1点消耗1颗后悔石，不能断开连接。技能受武器限制，不兼容时回退到新武器的基础技能；伤害、攻速、暴击与生存属性共同决定效率。</p><h3>05 · 加工异界地图</h3><p>世界图鉴可查看十二个剧情区域。永夜之王解锁地图仪并赠送三张 T1；地图 T1–T16，可蜕变、点金、混沌、剥离、神圣与制图钉加工。T1 按入场等级 +3 适配，最高 68 级。每张 40 次遭遇，6 道传送门；首领保证返还同阶地图，18% 概率额外获得高一阶。自动续图选择同阶或更低地图；T1 可花 3 枚混沌石补给。星烬远征每站选路：撤回带走封存奖励，继续则承担倒下失去封存奖励的风险。离线到站会停。</p><h3>06 · 暂别之后，旅途继续</h3><p>每 10 秒自动保存。开启挂机再离开，下次回来结算最多 8 小时真实模拟收益；行囊共 4 页、每页 12×8 格（384 格，按占格计），仓库每页 12×20 格、格子与行囊同大；点击装备/药剂拿起、再点放下（也可拖拽），压到单件物品上会交换位置，拿起时点页签切页，Esc 或右键取消；右键装备/药剂/地图打开菜单（工坊洗练、出售、锁定），悬停看对比。地图点击拿起放到地图仪上加工开启。行囊件数满后，同部位新战利品按物等、品质和词缀预算择优保留，其余自动出售；已装备、已锁定或打造的旧物受保护。潜力评分不代表最适合你的流派。关闭页面前请保留运行状态；暂停时会保留当前遭遇和冷却。</p><p class="gold">快捷键：空格 开始/暂停 · F 全屏 · Esc 关闭窗口<br>手机端可在“装备行囊 → 已装备”查看角色装备。</p></div>`,`<button class="btn primary" data-action="close-modal">让旅途开始 ${icon('arrow')}</button>`);}
function act(type,payload={},options={}){
  const result=perform(state,type,payload);toast(result.message,!result.ok);
  if(result.ok){save();if(options.close)closeModal();render();}
  else if($('#modal').open){let message=$('#action-error');if(!message){message=document.createElement('p');message.id='action-error';message.className='red';message.setAttribute('role','alert');$('.modal-actions')?.before(message);}message.textContent=result.message;}
  return result;
}
function requestBulkSalvage(){
  const items=[...filteredInventoryItems(),...filteredBagFlasks()],plan=bulkSalvagePlan(state,{ids:items.map(i=>i.id)});
  if(!plan.count){toast('当前筛选下没有可出售物品。',true);return;}
  pendingBulkSalvage={ids:[...plan.ids]};
  const slot=isRingSlot(slotFilter)?'戒指':SLOTS.find(s=>s.id===slotFilter)?.name;
  const filter=[rarityNames[inventoryFilter],slot,bagQuery.trim()&&`搜索“${esc(bagQuery.trim())}”`].filter(Boolean).join(' · ');
  const lines=items.filter(i=>plan.ids.includes(i.id)).map(i=>`<li>${esc(i.name)} · ${rarityNames[i.rarity]} · 物等 ${i.level}</li>`).join('');
  openModal('批量出售确认',`当前筛选：${filter||'全部行囊物品'}`,`<div class="salvage-plan"><div><span>可出售</span><strong class="salvage-plan-count">${plan.count}</strong><small>件背包物品</small></div></div><p class="gold salvage-gains">商人回收：${esc(plan.gainsText||'无收益')}${plan.recipes.length?`<br><small>${plan.recipes.map(esc).join('；')}</small>`:''}</p><p class="muted salvage-exclusions">已排除：锁定 ${plan.protected} 件 · 打造或保留 ${plan.crafted} 件 · 传奇 ${plan.unique} 件</p><details class="salvage-list" ${plan.count<=6?'open':''}><summary>查看清单 · ${plan.count} 件</summary><ul>${lines}</ul></details><p class="red">只出售清单里的物品，新掉落不会受影响。</p>`,`<button class="btn" data-action="close-modal">再检查一下</button><button class="btn primary" data-action="salvage-bulk-confirm" data-count="${plan.count}">出售 ${plan.count} 件</button>`);
}
function requestCraft(type,id,currency,donorId,options={}) {
  const armed=repeatCraft&&repeatCraft.type===type&&repeatCraft.id===id&&repeatCraft.currency===currency;
  // 连用已整组确认过：后续每下直接执行，不再弹窗。
  // 觉醒者每下都要新祭品：连用中只弹祭品选择，选完免确认直接执行。
  if(armed&&!options.repeat&&currency!=='awakener'){craftAct(type,id,currency,donorId);return;}
  if(!CONFIRM_CURRENCIES.includes(currency)){
    if(options.repeat)repeatCraft={type,id,currency};
    craftAct(type,id,currency,donorId);return;
  }
  const item=type==='map-craft'?state.maps.find(m=>m.id===id):findItem(id),c=CURRENCIES.find(c=>c.id===currency);if(!item)return;
  const candidates=currency==='awakener'?awakeningCandidates(state,item):[];
  const describe=i=>`${esc(i.name)} · ${esc(influenceName(i.influences[0]))} · 物等 ${i.level} · ${esc(i.id)}`;
  if(currency==='awakener'&&!donorId){
    const rows=candidates.map(i=>`<p><button class="btn" style="white-space:normal;overflow-wrap:anywhere;width:100%" data-action="pick-donor" data-id="${esc(id)}" data-donor="${esc(i.id)}" ${options.repeat?'data-repeat="1"':''} ${armed?'data-armed="1"':''}>${describe(i)}</button><br>${[...i.prefixes,...i.suffixes].map(a=>`${a.elevated?'升华 ':''}${esc(a.name)} T${a.tier}`).join('、')}</p>`).join('');
    openModal('选择觉醒祭品',`保留基底：${describe(item)}`,`<div class="guide"><p>只显示符合条件的行囊装备。选择后还需确认，已锁定的装备不会列出。</p>${rows||'<p>已无可用祭品。</p>'}</div>`);return;
  }
  const donor=candidates.find(i=>i.id===donorId);
  if(currency==='awakener'&&!donor){toast('祭品已不可用，请重新选择。',true);return;}
  openModal(`${options.repeat?'连用确认 · ':''}使用${c.name}？`,esc(item.name),`<div class="guide"><p>${esc(c.description)}</p><p>消耗 1 枚，持有 ${state.currency[currency]}。${options.repeat?'整组连用只确认这一次，之后点圆钮连续使用，Esc 退出。':''}</p>${currency==='awakener'?`<p class="red">永久销毁：${describe(donor)}</p><p>保留基底：${describe(item)}</p><p class="red">双方各随机保留一条可共存的原势力词缀及其掷值，可保留升华词缀。其余词缀重铸。</p>`:''}<p class="muted">确认后直接结算随机结果。</p></div>`,`<button class="btn" data-action="close-modal">保留物品</button><button class="btn primary" data-action="craft-confirm" data-type="${type}" data-id="${esc(id)}" data-currency="${currency}" ${donor?`data-donor="${esc(donor.id)}"`:''} ${options.repeat?'data-repeat="1"':''}>确认消耗</button>`);
}
// 圆钮单击：不可用报原因、技能类跳转、后悔石走账号使用、其余对中央目标使用。
// Shift+单击进入连用（贵重整组确认一次）；连用中 Shift+单击同钮退出。
function handleCraftOrb(target,event) {
  const currency=CURRENCIES.find(c=>c.id===target.dataset.currency);
  const isMap=target.dataset.map==='true',itemId=target.dataset.id;
  const item=isMap?state.maps.find(m=>m.id===itemId):findItem(itemId);
  const operation=currencyOperation(currency,item,isMap);
  const type=isMap?'map-craft':'craft';
  const armed=repeatCraft&&repeatCraft.type===type&&repeatCraft.id===itemId&&repeatCraft.currency===currency.id;
  if(event.shiftKey&&armed){repeatCraft=null;render();toast(`已退出${currency.name}连用。`);return;}
  if(operation.view){view=operation.view;render();window.scrollTo({top:0,behavior:'instant'});return;}
  if(operation.blocked){
    if(armed){repeatCraft=null;render();}
    toast(operation.blocked,true);return;
  }
  if(operation.action==='currency-use'){
    act('currency-use',{currency:currency.id,id:$('#gem-quality-target')?.value||state.skillId});return;
  }
  requestCraft(type,itemId,currency.id,undefined,{repeat:!!event.shiftKey});
}

document.addEventListener('click',event=>{
  if(event.target.closest?.('.item-menu'))closeItemMenu();
  const entry=event.target.closest('[data-action]');
  if(formal&&['new-character','character-list','rename-character','rename-confirm','import','import-confirm','export','reset-dialog','reset-confirm','ascend','ascend-confirm','show-ascendancy'].includes(entry?.dataset.action)){
    toast('沙盒内请使用顶部试选升华，管理正式角色前请先退出。');return;
  }
  if(entry?.dataset.action==='new-character'){if(state&&!save())return;state=null;activeCharacterId=null;pendingClass='ranger';pendingCharacterName='';renderCreation();window.scrollTo({top:0,behavior:'instant'});return;}
  if(entry?.dataset.action==='character-list'){if(state)leaveCharacter();else renderCharacters();return;}
  if(!state&&entry?.dataset.action==='delete-character'){
    try{refreshRoster();if(!characterStore)throw Error(saveWarning);characterStore.remove(entry.dataset.id);renderCharacters();toast('存档已删除。');}
    catch(error){toast(`存档删除失败：${error.message}`,true);}
    return;
  }
  if(!state&&entry?.dataset.action==='select-character'){
    try{refreshRoster();if(!characterStore)throw Error(saveWarning);enterCharacter(characterStore.load(entry.dataset.id),entry.dataset.id);}catch(error){toast(`角色读取失败：${error.message}`,true);}return;
  }

  const create=event.target.closest('[data-action="create-character"]');
  if(!state&&create){
    const cls=CLASSES.find(c=>c.id===create.dataset.id),raw=$('#character-name')?.value.trim()||'';let name='';
    try{if(raw){name=validateCharacterName(raw);if(characterStore.characters.some(c=>c.name===name))throw Error('角色名称已存在。');}}catch(error){const err=$('.name-error');if(err)err.textContent=error.message;$('#character-name')?.focus();return;}
    openModal(`以${cls.name}启程？`,'职业和之后确认的升华都无法更改。',`<p>${cls.description}</p><p class="muted">初始装备：${CLASS_RULES[cls.id].base}与一瓶生命药剂。</p>${name?`<p>角色名：<b class="gold">${esc(name)}</b></p>`:'<p class="muted">将使用自动生成的默认角色名。</p>'}`,`<button class="btn" data-action="close-modal" autofocus>再想一想</button><button class="btn primary" data-action="confirm-character" data-id="${cls.id}" data-name="${esc(name)}">确认职业并开始</button>`);return;
  }
  const confirm=event.target.closest('[data-action="confirm-character"]');
  if(!state&&confirm){try{const next=createGame(confirm.dataset.id);next.autoAdvance=true;const id=characterStore.create(next,confirm.dataset.name||undefined);pendingCharacterName='';enterCharacter(next,id);}catch(error){closeModal();toast(`角色创建失败：${error.message}`,true);renderCreation();}return;}
  if(!state){if(event.target.closest('[data-action="close-modal"]'))closeModal();return;}
  if(!event.target.closest('.tooltip-wrap'))document.querySelectorAll('.tooltip-wrap.is-open').forEach(wrap=>dismissTooltip(wrap,true));
  const target=event.target.closest('button[data-view],[data-action]');
  if(!target){
    // 点浮层外面（空白处）收起小仓库；点孔/仓库砖走各自的动作，不在这里关。
    if(gemPickerOpen()&&!event.target.closest('.gem-picker')){closeGemPicker();render();}
    return;
  }
  if(target.dataset.view){
    if(!Object.hasOwn(viewTitles,target.dataset.view))return;
    const locate=view==='explore'&&target.dataset.view==='maps';
    view=target.dataset.view;render();
    const destination=locate&&$(state.activeMap?'.map-active button':state.riftTier?'#rift-tier':'.campaign-zone.selected');
    if(destination){destination.focus({preventScroll:true});destination.scrollIntoView({block:'center',behavior:'instant'});}
    else window.scrollTo({top:0,behavior:'instant'});
    return;
  }
  const a=target.dataset.action,id=target.dataset.id;
  if(qualityMode&&target.hasAttribute('data-gem-tile')){
    act('currency-use',{currency:'gemcutter',id});
    if(state.currency.gemcutter<=0)qualityMode=false;
    render();return;
  }
  if(a==='quality-mode'){qualityMode=!qualityMode&&state.currency.gemcutter>0;render();return;}
  // 详情拦截只管技能墙目录砖（gem-preview/support）。镶嵌页仓库宝石/弹窗/
  // 已装宝石也带 data-gem-tile，触摸设备上不能把装入/选等级/卸下吞掉。
  if(target.hasAttribute('data-gem-tile')&&(a==='gem-preview'||a==='support'&&(event.pointerType==='touch'||matchMedia('(pointer:coarse)').matches||target.classList.contains('locked')))){
    inspectGem(a==='gem-preview'?'skill':a,id);return;
  }
  switch(a){
    case 'sand-copy':case 'sand-max':case 'sand-exit':switchSandbox(a.slice(5));break;
    case 'build-review':$('#upgrades').innerHTML=upgradeView(state,esc);break;
    case 'build-store':case 'build-load':case 'build-delete':case 'build-import':case 'build-export':{
      try{
        const index=Number($('#build-list').value),text=$('#build-text');
        if(a==='build-export'){text.value=exportBuild(state);text.focus();text.select();break;}
        if(a==='build-load'||a==='build-import'){
          const copy=importBuild(a==='build-load'?library()[index].text:text.value.trim());
          if(!formal||window.confirm('替换当前沙盒？未保存的试配会丢失。'))switchSandbox('build',copy);
          break;
        }
        if(a==='build-store')changeLibrary({name:$('#build-name').value.trim(),text:exportBuild(state)});
        else if(window.confirm('移除所选方案？不会影响正在使用的角色。'))changeLibrary(null,index);else break;
        $('#builds').outerHTML=buildsView(esc);$('#builds').open=true;$('#build-list').value=String(a==='build-store'?library().length-1:0);$('#build-list').focus();
      }catch(err){toast(`方案操作失败：${err.message}`,true);}break;
    }
    case 'dummy':{
      if(!state.equipment.weapon){toast('请先装备主手再测试。',true);break;}
      const report=runDummy(state,{seconds:Number($('#dummy-seconds').value),boss:$('#dummy-target').value==='boss',full:$('#dummy-start').value==='full'});
      $('#dummy-panel').outerHTML=dummyView(report);$('#dummy-panel').open=true;$('#dummy-panel [data-action=dummy]').focus();break;
    }
    case 'sand-gear':case 'sand-asc':{
      if(!formal||!state.sandbox)break;
      const before=getStats(state);
      if(a==='sand-asc'){
        if(id&&!CLASSES.find(c=>c.id===state.classId).ascendancies.some(x=>x.id===id))break;
        state.ascendancy=id||null;
      }else{
        const result=editGear(state,{
          op:target.dataset.op,slot:sandSlot,baseId:$('#sand-base')?.value,
          mod:target.dataset.mod||$('#sand-mod')?.value,tier:Number($('#sand-tier')?.value)
        });
        toast(result.message,!result.ok);if(!result.ok)break;
        craftId=state.equipment[sandSlot]?.id;
      }
      if(a==='sand-asc'||target.dataset.op!=='blank'){
        const after=getStats(state);
        state.playerHp=Math.min(1,state.playerHp/before.maxHp)*after.maxHp;
        state.barrier=Math.min(state.barrier,after.barrierMax);
        state.mana=Math.min(state.mana,after.manaCap);
      }
      render();if(a==='sand-gear'){$('#sand-gear').open=true;$('#sand-gear summary').focus();}break;
    }
    case 'toggle-tooltip':{
      const wrap=target.closest('.tooltip-wrap');
      const open=!wrap?.classList.contains('is-open');
      document.querySelectorAll('.tooltip-wrap.is-open').forEach(other=>{if(other!==wrap)dismissTooltip(other,true);});
      wrap?.classList.toggle('is-open',open);
      if(open)wrap?.classList.remove('is-dismissed');else if(wrap?.matches(':hover,:focus-within'))wrap.classList.add('is-dismissed');
      target.setAttribute('aria-expanded',String(open));
      if(target.matches('[data-currency-tooltip]'))equipmentHints.toggleExtra(target,open);
      break;
    }
    case 'currency-use':act('currency-use',{currency:target.dataset.currency,id:$('#gem-quality-target')?.value||state.skillId});break;
    case 'confirm-gem':if(target.dataset.kind==='support')act('support',{id},{close:true});break;
    case 'ally':{
      if(act('ally',{id}).ok)$(`#ally-panel [data-id="${id}"]`)?.focus({preventScroll:true});
      break;
    }
    case 'socket':{
      if(act('socket',{id}).ok)$(`#socket-panel [data-id="${id}"]`)?.focus({preventScroll:true});
      break;
    }
    case 'gem-pick-socket':{
      pickGemSocket(target.dataset.slot,Number(target.dataset.index));
      render();
      break;
    }
    case 'gem-group':{
      if(gemPickerOpen()===target.dataset.definitionId)closeGemPicker();
      else openGemPicker(target.dataset.definitionId);
      render();
      break;
    }
    case 'gem-picker-page':{
      setGemPickerPage(Number(target.dataset.id));
      render();
      break;
    }
    case 'gem-focus':{
      focusGem(id);
      render();
      break;
    }
    case 'gem-socket':case 'gem-unsocket':{
      const slot=target.dataset.slot,index=Number(target.dataset.index);
      const result=act(a,{slot,index,id});
      if(result.ok){clearGemSocketSelection();closeGemPicker();focusGem(null);render();}
      break;
    }
    case 'warcry':case 'warcry-quality':{
      if(act(a,{id}).ok)$(`[data-action="${a}"][data-id="${id}"]`)?.focus({preventScroll:true});
      break;
    }
    case 'orb':{
      if(act('orb',{id}).ok)$(`#orb-panel [data-id="${id}"]`)?.focus({preventScroll:true});
      break;
    }
    case 'gem-stance':{
      const instanceId = target.dataset.instanceId;
      if (act('gem-stance',{instanceId}).ok) {
        $('#aura-panel').open = true;
        document.querySelector('#aura-panel [data-action="gem-stance"][data-instance-id="'+CSS.escape(instanceId)+'"]')?.focus({preventScroll:true});
      }
      break;
    }
    case 'gem-reservation':{
      const instanceId=target.dataset.instanceId,pool=target.dataset.pool;
      if(act('gem-reservation',{instanceId,pool}).ok){
        $('#aura-panel').open=true;
        document.querySelector('#aura-panel [data-action="gem-reservation"][data-instance-id="'+CSS.escape(instanceId)+'"][data-pool="'+CSS.escape(pool)+'"]')?.focus({preventScroll:true});
      }
      break;
    }
    case 'support':act('support',{id});break;
    case 'bench':{const before=captureCraftRows();const result=act('bench',{id,mod:target.dataset.mod});if(result.ok){pendingCraftDiff=before;applyCraftDiff();showCraftResult(result.message);}break;}
    case 'map-select':if(selectedMapId!==id){repeatCraft=null;pendingCraftDiff=null;}selectedMapId=id;render();$('.selected-map')?.scrollIntoView({block:'start',behavior:'smooth'});break;
    case 'map-craft':requestCraft('map-craft',id,target.dataset.currency);break;
    case 'pick-donor':if(target.dataset.armed)craftAct('craft',id,'awakener',target.dataset.donor,{close:true});else requestCraft('craft',id,'awakener',target.dataset.donor,{repeat:!!target.dataset.repeat});$('#modal [data-action=close-modal]').focus();break;
    case 'craft-confirm':{if(target.dataset.repeat)repeatCraft={type:target.dataset.type,id,currency:target.dataset.currency};const result=craftAct(target.dataset.type,id,target.dataset.currency,target.dataset.donor,{close:true});if(!result.ok&&target.dataset.repeat)repeatCraft=null;break;}
    case 'map-start':{const r=act('map-start',{id});if(r.ok){view='explore';render();window.scrollTo({top:0,behavior:'instant'});}break;}
    case 'map-abandon':{
      const map=state.activeMap?.item;if(!map)break;
      openModal(`放弃 T${map.tier} · ${esc(map.name)}？`,'已经消耗的地图不会返还。','<p class="muted">剩余传送门与当前战斗将结束，回到永夜王座。</p>',`<button class="btn" data-action="close-modal" autofocus>继续地图</button><button class="btn primary" data-action="map-abandon-confirm" data-id="${esc(map.id)}">确认放弃</button>`);break;
    }
    case 'map-abandon-confirm':act('map-abandon',{id}, {close:true});break;
    case 'map-buy':act('map-buy');break;
    case 'forecast-run':case 'forecast-save':case 'forecast-load':case 'forecast-remove':{
      const op=a.slice(9);
      if(op==='run'){
        $('#forecast-panel').outerHTML=forecastView(state,esc,comparePlans(state));
      }else{
        if(op==='remove'&&!window.confirm('移除这套挂机方案？'))break;
        const result=planAction(state,op,op==='save'?$('#forecast-name').value:Number(id));
        toast(result.message,!result.ok);if(!result.ok)break;
        save();render();
      }
      $('#forecast-panel').open=true;$('#forecast-panel summary').focus();break;
    }
    case 'map-hunt':act('map-hunt',{id});$('#map-hunt').open=true;$('#map-hunt summary').focus();break;
    case 'strategy-add':case 'strategy-toggle':case 'strategy-up':case 'strategy-down':case 'strategy-remove':{
      const rules=state.strategy.rules.slice(),i=Number(id);
      if(a==='strategy-add'){
        const when=$('#strategy-when').value,[action,target='']=$('#strategy-choice').value.split(':');
        const value=['mana','hp','phase'].includes(when)?Number($('#strategy-value').value):1;
        rules.push({when,action,id:target,value});
      }else if(a==='strategy-remove')rules.splice(i,1);
      else if(a!=='strategy-toggle'){
        const j=i+(a==='strategy-up'?-1:1);if(!rules[i]||!rules[j])break;
        [rules[i],rules[j]]=[rules[j],rules[i]];
      }
      act('strategy',{enabled:a==='strategy-toggle'?!state.strategy.enabled:state.strategy.enabled,rules});
      $('#strategy-panel').open=true;$('#strategy-panel summary').focus();break;
    }
    case 'help':showHelp();break;
    case 'loot-filter-open':showLootFilter();break;
    case 'loot-filter-file':$('#loot-filter-file')?.click();break;
    case 'loot-filter-import':{
      const text=$('#loot-filter-text')?.value||'';
      const result=perform(state,'lootFilter',{action:'import',text});
      toast(result.message,!result.ok);
      if(result.ok){save();if(view==='settings')render();showLootFilter();}
      break;
    }
    case 'loot-filter-toggle':case 'loot-filter-protect':{
      const result=perform(state,'lootFilter',{action:a==='loot-filter-toggle'?'toggle':'protect'});
      toast(result.message,!result.ok);
      if(result.ok){save();if(view==='settings')render();showLootFilter();}
      break;
    }
    case 'rename-character':showRenameCharacter();break;
    case 'rename-confirm':renameCharacter();break;
    case 'salvage-bulk':requestBulkSalvage();break;
    case 'salvage-bulk-confirm':{const snapshot=pendingBulkSalvage;pendingBulkSalvage=null;if(!snapshot){toast('出售预览已失效，请重新确认。',true);closeModal();break;}const r=act('salvage-bulk',{ids:snapshot.ids},{close:true});if(!r.ok)pendingBulkSalvage=null;break;}
    case 'protect':act('protect',{id},{close:true});break;
    case 'close-modal':closeModal();pendingBulkSalvage=null;break;
    case 'shop-open':openShop();break;
    case 'shop-close':closeShop();break;
    case 'shop-attr':shopFilters.attr=target.dataset.value;renderShop();$(`#shop-dialog [data-action="shop-attr"][data-value="${shopFilters.attr}"]`)?.focus({preventScroll:true});break;
    case 'shop-kind':shopFilters.kind=target.dataset.value;renderShop();$(`#shop-dialog [data-action="shop-kind"][data-value="${shopFilters.kind}"]`)?.focus({preventScroll:true});break;
    case 'shop-buy':{
      const result=act('shop-buy',{id});
      shopNotice=result.ok?'':result.message;
      renderShop();
      $(`#shop-dialog [data-action="shop-buy"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
      break;
    }
    case 'shop-sell-confirm':{
      const result=act('shop-sell',{id});
      pendingShopSell=null;
      shopNotice=result.ok?'':result.message;
      renderShop();break;
    }
    case 'shop-sell-cancel':pendingShopSell=null;shopNotice='';renderShop();break;
    case 'toggle':act('toggle');lastTick=performance.now();break;
    case 'battle-detail':openModal('实战记录',experienceDescription(),combatTelemetry());break;
    case 'toggle-forecast':{
      const dock=$('#forecast-dock');if(!dock)break;
      dock.hidden=!dock.hidden;
      const panel=$('#forecast-panel');if(panel)panel.open=!dock.hidden;
      target.setAttribute('aria-expanded',String(!dock.hidden));
      if(!dock.hidden)dock.scrollIntoView({block:'nearest',behavior:'smooth'});
      break;
    }
    case 'bounties':showPanel(bountyView(state));break;
    case 'legends':showLegends();break;
    case 'hunt':if(act('hunt',{id},{close:true}).ok){showLegends();$('#hunt-book').open=true;$(`#hunt-book [data-action=hunt][data-id="${id}"]`)?.focus();}break;
    case 'hunt-claim':if(act('hunt-claim',{id},{close:true}).ok)toast('已放入行囊，悬停查看，右键前往工坊。');break;
    case 'legend-pick':showLegends(id);break;
    case 'legend-confirm':{
      const slot=$('#legend-part').value,weaponType=$('#legend-type')?.value;
      if(act('legend',{slot,uniqueId:id,weaponType},{close:true}).ok)toast('已放入行囊，悬停查看，右键前往工坊。');
      break;
    }
    case 'claim-bounty':{
      const {zoneId,kind,slot,weaponType}=target.dataset;
      if(act('bounty',{zoneId:Number(zoneId),kind,slot,weaponType},{close:true}).ok)toast('已放入行囊，悬停查看，右键前往工坊。');
      break;
    }
    case 'expedition':showPanel(expeditionView(state));break;
    case 'abandon-expedition':case 'expedition-act':{
      const {order,route}=target.dataset;
      if(order==='abandon'){
        openModal('放弃本次远征？','未带回的封存奖励将全部遗失。','<p>已经入袋的掉落和最高纪录会保留。</p>', '<button class="btn" data-action="close-modal" autofocus>继续远征</button><button class="btn primary" data-action="abandon-expedition">确认放弃</button>');break;
      }
      const result=act('expedition',{action:a==='abandon-expedition'?'abandon':order,route},{close:true});
      if(result.ok){view='explore';seenRoute=routeKey();lastTick=performance.now();render();window.scrollTo(0,0);}
      break;
    }
    case 'heal':act('heal');break;
    case 'zone':case 'rift-enter':case 'rift':{
      const result=a==='zone'?act('zone',{zoneId:Number(id)}):act('rift',{tier:Number(a==='rift-enter'?$('#rift-tier').value:target.dataset.tier)});
      if(result.ok&&view!=='explore'){view='explore';render();window.scrollTo(0,0);}
      break;
    }
    case 'abyss-inspect':showItemDetail(id);break;
    case 'abyss-socket':if(act('abyss-jewel',{id,index:Number(target.dataset.index),jewelId:target.dataset.jewel}).ok)showItemDetail(id);break;
    case 'abyss-unsocket':if(act('abyss-jewel',{id,index:Number(target.dataset.index),jewelId:null}).ok)showItemDetail(id);break;
    case 'equip':act('equip',{id,slot:target.dataset.slot},{close:true});break;
    case 'unequip':act('unequip',{id},{close:true});break;
    case 'salvage':act('salvage',{id},{close:true});break;
    case 'stash-put':act('stash-put',{id},{close:true});break;
    case 'stash-take':act('stash-take',{id},{close:true});break;
    case 'flask-equip':act('flask-equip',{id});break;
    case 'asc-allocate':act('asc-allocate',{id:+id});showAscendancy();break;
    case 'flask-unequip':act('flask-unequip',{slot:+id},{close:true});break;
    case 'flask-mode':act('flask-mode',{slot:+id});break;
    case 'flask-settings':showFlaskSettings(+id);break;
    case 'flask-config':act('flask-config',{slot:+id,mode:target.dataset.mode,threshold:target.dataset.threshold?Number(target.dataset.threshold):undefined});showFlaskSettings(+id);break;
    case 'flask-inspect':showFlask(id);break;
    case 'flask-craft':act('flask-craft',{id,currency:target.dataset.currency});showFlask(id);break;
    case 'stash-page':stashPage=Number(id)||1;render();break;
    case 'bag-page':bagPage=Number(id)||1;render();break;
    case 'bag-settings':showBagSettings();break;
    case 'filter':inventoryFilter=target.dataset.value;syncInventory();
      if(bagSettingsOpen){showBagSettings();$(`.bag-settings-panel [data-action="filter"][data-value="${inventoryFilter}"]`)?.focus({preventScroll:true});}
      break;
    case 'bag-slot':slotFilter=slotFilter===id?'all':id;render();$(`[data-action="bag-slot"][data-id="${id}"]`)?.focus({preventScroll:true});break;
    case 'bag-reset':inventoryFilter=slotFilter='all';bagQuery='';render();if(bagSettingsOpen)showBagSettings();break;
    case 'bag-organize':organizeBag(state);bagPage=1;save();render();if(bagSettingsOpen)showBagSettings();toast('行囊已整理。');break;
    case 'hunt-zone':{
      const zoneId=Number(id);
      if(state.activeMap||state.expedition.run||!ZONES[zoneId]||zoneId>state.highestZone||!state.equipment.weapon){toast('请先结束特殊旅程、解锁区域并装备主手。',true);break;}
      if(state.zoneId!==zoneId&&!act('zone',{zoneId}).ok)break;
      if(!state.running&&!act('toggle').ok)break;
      closeModal();view='explore';render();window.scrollTo(0,0);break;
    }
    case 'schools':showSchools();break;
    case 'school':showSchool(Number(id));break;
    case 'school-locate':closeModal();talentView.locate(id);$('#tree-viewport').scrollIntoView({block:'center'});break;
    case 'school-apply':if(act('mastery',{group:Number(id),effect:Number(target.dataset.effect)}).ok)showSchool(Number(id));break;
    case 'talent-refund-confirm':act('refund-node',{nodeId:id},{close:true});break;
    case 'refund':{
      const points=refundCost(state),cost=state.passiveRebuild?0:points;
      openModal('返还全部天赋？',state.passiveRebuild?`天赋效果已调整。可免费返还 ${points} 点天赋一次，之后恢复原价。`:`消耗${cost}颗后悔石，返还${points}点天赋。`,`<p>已持有${state.currency.regret}颗后悔石。区域专精将清空，珠宝自动取下，职业起点、职业和升华保留。</p>`,`<button class="btn" data-action="close-modal" autofocus>保留当前天赋</button><button class="btn primary" data-action="refund-confirm" ${state.currency.regret<cost?'disabled':''}>${cost?`确认消耗${cost}颗后悔石`:'确认免费重置'}</button>`);break;
    }
    case 'refund-confirm':act('refund',{}, {close:true});break;
    case 'gem-preview':inspectGem('skill',id);break;
    case 'show-ascendancy':showAscendancy();break;
    case 'ascend':{
      const asc=CLASSES.find(c=>c.id===state.classId).ascendancies.find(a=>a.id===id);
      openModal(state.ascendancy?`更换升华为${asc.name}？`:`升华为${asc.name}？`,state.ascendancy?'升华点已退光，更换后从新分支重新分配。':'之后退光全部升华点（每点 5 颗后悔石）可更换分支。',`<p>${asc.description}</p>`,`<button class="btn" data-action="close-modal" autofocus>再想一想</button><button class="btn primary" data-action="ascend-confirm" data-id="${esc(id)}">${state.ascendancy?'确认更换升华':'确认升华'}</button>`);break;
    }
    case 'ascend-confirm':act('ascend',{id},{close:true});break;

    case 'open-craft':craftId=id;repeatCraft=null;pendingCraftDiff=null;view='craft';closeModal();render();break;
    case 'craft-select':if(craftId!==id){repeatCraft=null;pendingCraftDiff=null;}craftId=id;render();$('#main-content').scrollIntoView({block:'start',behavior:'smooth'});break;
    case 'double-corrupt':{
      const item=findItem(id),reason=corruptionError(state,item);if(reason){toast(reason,true);break;}
      openModal('冒险双重腐化？',`${esc(item.name)} · 物等 ${item.level} · ${esc(id)}`,`<div class="guide"><p class="red">25% 永久销毁整件装备，无法恢复。</p><p>其余各 25%：两条腐化隐式替换原有隐式、全部插槽变白、重铸为同基底稀有（6 条词缀）。费用 2 颗神圣石，幸存装备无法再普通打造。</p></div>`,`<button class="btn" data-action="close-modal">保留装备</button><button class="btn primary" data-action="double-confirm" data-id="${esc(id)}">接受损毁风险并腐化</button>`);break;
    }
    case 'double-confirm':{const before=captureCraftRows();const result=act('double-corrupt',{id,confirm:true},{close:true});if(result.ok){pendingCraftDiff=before;applyCraftDiff();showCraftResult(result.message);}break;}
    case 'unveil':{
      const item=findItem(id),{choices}=unveilOffer(state,item);
      const chosen=choices.find(a=>a.id===target.dataset.mod);if(!chosen)break;
      openModal('确认揭露？',esc(item.name),`<div class="guide"><p>隐匿词缀 → ${esc(pobModText(chosen))} · T${chosen.tier}</p><p>揭露后生效；其他候选将失效。工艺配方已全开。</p></div>`,`<button class="btn" data-action="close-modal">再想想</button><button class="btn primary" data-action="unveil-confirm" data-id="${esc(id)}" data-mod="${esc(chosen.id)}">确定揭露</button>`);break;
    }
    case 'unveil-confirm':{
      {const before=captureCraftRows();const result=act('unveil',{id,mod:target.dataset.mod},{close:true});if(result.ok){pendingCraftDiff=before;applyCraftDiff();showCraftResult(result.message);$('#unveil-panel').open=true;$('#unveil-panel summary').focus();}break;}
    }
    case 'craft':requestCraft('craft',id,target.dataset.currency);break;
    case 'craft-orb':handleCraftOrb(target,event);break;
    case 'craft-panel-tab':craftPanelTab=id;render();$(`[data-action="craft-panel-tab"][data-id="${id}"]`)?.focus({preventScroll:true});break;
    case 'craft-repeat-exit':repeatCraft=null;render();break;
    case 'export':{
      const blob=new Blob([serializeGame(state)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`余烬纪元-Lv${state.level}-${new Date().toISOString().slice(0,10)}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('旅途存档已导出。');break;
    }
    case 'import':$('#import-file').click();break;
    case 'import-confirm':{
      if(!pendingImport||!save(false,pendingImport))return;
      state=pendingImport;offline=null;talentView.reset();resetSelections();view='explore';
      lastTick=performance.now();seenLevel=state.level;seenZone=state.zoneId;seenKills=state.kills;seenHighestZone=state.highestZone;seenFinalBoss=state.bosses[11];
      closeModal();render();
      const migrationNotice=state.treeMigration319&&!state.treeMigration319.acknowledged
        ?state.treeMigration319.message:'';
      if(migrationNotice){state.treeMigration319.acknowledged=true;save();}
      toast('存档已导入，旅途继续。'+(migrationNotice?migrationNotice:''));break;
    }
    case 'reset-dialog':openModal('重新点燃第一粒余烬？','仅清除当前角色，其他角色保留。请确认已经导出备份。','<p class="muted">等级、装备、通货、区域进度与天赋都将重置。这一步会建立新的旅途。</p>','<button class="btn" data-action="close-modal">继续现在的旅途</button><button class="btn primary" data-action="reset-confirm">确认重新开始</button>');break;
    case 'reset-confirm':try{characterStore.remove(activeCharacterId);state=null;activeCharacterId=null;pendingClass=null;talentView.reset();offline=null;closeModal();renderCharacters();}catch{toast('无法清除当前角色，原始进度已保留。',true);}break;
  }
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&repeatCraft){repeatCraft=null;render();toast('已退出连用。');}
  if(event.key==='Escape'){
    document.querySelectorAll('.tooltip-wrap:not(.is-dismissed)').forEach(wrap=>{if(wrap.matches(':hover,:focus-within,.is-open'))dismissTooltip(wrap,true);});
  }
});
document.addEventListener('pointerout',event=>{if(!(event.target instanceof Element))return;const wrap=event.target.closest('.tooltip-wrap');if(!wrap||wrap.contains(event.relatedTarget))return;requestAnimationFrame(()=>{if(!wrap.matches(':hover,:focus-within'))wrap.classList.remove('is-dismissed');});},true);
document.addEventListener('focusout',event=>{if(!(event.target instanceof Element))return;const wrap=event.target.closest('.tooltip-wrap');if(!wrap)return;setTimeout(()=>{if(!wrap.matches(':hover,:focus-within'))wrap.classList.remove('is-dismissed');},0);},true);
let pendingImport=null,importRequest=0;
bindSkillCodexFilters(document);
document.addEventListener('input',event=>{if(event.target.id==='legend-search'){const q=event.target.value.trim().toLowerCase();document.querySelectorAll('.legend-card').forEach(el=>el.hidden=!!q&&!el.dataset.search.includes(q));}if(event.target.id==='currency-search'){const q=event.target.value.trim();document.querySelectorAll('[data-currency-name]').forEach(el=>el.hidden=!el.dataset.currencyName.includes(q));document.querySelectorAll('.currency-group').forEach(el=>{if(q)el.open=true;});}if(event.target.id==='character-name'||event.target.id==='rename-character-name'){if(event.target.id==='character-name')pendingCharacterName=event.target.value;const value=event.target.value,err=event.target.closest('.character-name-field')?.querySelector('.name-error');if(!err)return;try{if(!value.trim()){err.textContent=event.target.id==='character-name'?'':'角色名称不能为空。';return;}const name=validateCharacterName(value);err.textContent=characterStore.characters.some(c=>c.id!==(event.target.id==='rename-character-name'?activeCharacterId:null)&&c.name===name)?'角色名称已存在。':'';}catch(error){err.textContent=error.message;}}});
document.addEventListener('input',event=>{
  if(formal&&event.target.id==='sand-base-search')filterGearBases(event.target);
  if(event.target.id==='bag-search'){bagQuery=event.target.value;syncInventory();const clear=event.target.closest('.bag-search')?.querySelector('.bag-search-clear');if(clear)clear.hidden=!(bagQuery.trim()||inventoryFilter!=='all'||slotFilter!=='all');}
  if(event.target.id==='shop-search'){
    shopFilters.query=event.target.value;renderShop();
    const input=$('#shop-search');input?.focus({preventScroll:true});
    input?.setSelectionRange(input.value.length,input.value.length);
  }
  if(event.target.dataset?.flaskThreshold!==undefined){const i=Number(event.target.dataset.flaskThreshold);perform(state,'flask-config',{slot:i,threshold:Number(event.target.value)});save();const v=event.target.value;const orb=event.target.closest('.flask-gauge');if(orb){orb.querySelector('.flask-gauge-liquid').style.height=v+'%';orb.querySelector('.flask-gauge-orb b').textContent=v+'%';}}
});
document.addEventListener('change',async event=>{
  const el=event.target;
  if(el.id==='ally-spectre'&&state){
    const result=perform(state,'ally',{id:'spectre',spectreId:el.value});
    toast(result.message,!result.ok);if(result.ok){save();render();$('#ally-spectre')?.focus({preventScroll:true});}
    return;
  }
  if(formal&&el.id==='sand-mod'){updateGearTiers(el);return;}
  if(formal&&el.id==='sand-slot'){
    sandSlot=el.value;$('#sand-gear').outerHTML=gearView(state,esc,sandSlot);$('#sand-gear').open=true;$('#sand-slot').focus();return;
  }
  if(!state&&el.matches('input[name="class-id"]')){
    pendingCharacterName=$('#character-name')?.value??pendingCharacterName;pendingClass=el.value;renderCreation();document.querySelector(`[data-action="choose-class"][data-id="${pendingClass}"]`)?.focus({preventScroll:true});
    if(matchMedia('(max-width:700px)').matches)document.querySelector('.creation-detail').scrollIntoView({block:'nearest',behavior:'instant'});
    return;
  }
  if(!state)return;
  if(['bounty-zone','bounty-slot','bounty-weapon'].includes(el.id)){updateBounty(el.id);return;}
  if(['legend-part','legend-type','legend-tier','legend-owned'].includes(el.id)){showLegends(-1,`#${el.id}`);return;}
  if(el.dataset.setting){const setting=el.dataset.setting;const payload=setting==='autoSalvage'?{mode:el.value}:setting==='autoSellTier'?{tier:Number(el.value)}:setting==='mine-threshold'?{value:Number(el.value)}:{};const result=perform(state,setting,payload);toast(result.message,!result.ok);save();}
  if(el.id==='loot-filter-file'&&el.files[0]){
    const file=el.files[0];el.value='';
    if(file.size>2000000){toast('过滤器文件过大（最多 2 MB）。',true);return;}
    try{const text=await file.text();const box=$('#loot-filter-text');if(box){box.value=text;box.focus();}toast('已载入文件，点「导入并启用」确认。');}
    catch(error){toast(`读取失败：${error.message}`,true);}
    return;
  }
  if(el.id==='import-file'&&el.files[0]){
    const owner=state,request=++importRequest;pendingImport=null;const file=el.files[0];el.value='';if(file.size>2000000){toast('存档文件过大（最多 2 MB）。',true);return;}
    try{const text=await file.text();if(state!==owner||request!==importRequest||view!=='settings'||$('#modal').open)return;pendingImport=deserializeGame(text);openModal('导入这段旅途？',`Lv.${pendingImport.level} · ${CLASSES.find(c=>c.id===pendingImport.classId).name} · ${ZONES[pendingImport.zoneId].name}`,`<p class="muted">包含 ${pendingImport.inventory.length} 件行囊装备、${num(pendingImport.kills)} 次击杀。确认后将替换当前进度。</p>`,'<button class="btn" data-action="close-modal">保留当前旅途</button><button class="btn primary" data-action="import-confirm">确认导入</button>');}catch(error){toast(`导入失败：${error.message}`,true);}el.value='';
  }
});
document.addEventListener('keydown',event=>{
  const typing=/INPUT|SELECT|TEXTAREA/.test(event.target.tagName);

  if(event.defaultPrevented||!state||typing||$('#modal').open)return;
  if(event.repeat||event.ctrlKey||event.metaKey||event.altKey)return;
  if(event.code==='Space'&&event.target===document.body){event.preventDefault();if(state.expedition.run?.camp)showPanel(expeditionView(state));else act('toggle');lastTick=performance.now();}
  if(event.key.toLowerCase()==='f'&&!event.ctrlKey&&!event.metaKey&&!event.altKey){if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});else document.documentElement.requestFullscreen?.().catch(()=>{});}
});
$('#modal').addEventListener('click',event=>{if(event.target===$('#modal')){const rect=$('#modal').getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)closeModal();}});
window.addEventListener('pagehide',()=>{if(!document.hidden)save();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)save();else if(state){const delta=(performance.now()-lastTick)/1000;lastTick=performance.now();if(delta>30&&state.running){const result=estimateOffline(state,delta);updateLive();save();showOffline(result);}else{advanceGame(state,delta);updateLive();}}});
function showOffline(result){
  if(result.seconds<=0||(result.seconds<30&&state.running))return;
  const stopped=state.running?'':state.expedition.run?.camp?`第 ${state.expedition.run.depth} 站已攻克。战利品已封存，等你决定是否继续。`:state.log.at(-1)?.text||'已在营火暂停。';
  if($('#modal').open){toast(stopped||`离线冒险 ${duration(result.seconds)}，击败 ${num(result.kills)} 名敌人。`);return;}
  const rows=[[num(result.kills),'击败敌人'],[num(result.xp),'获得经验'],[num(result.drops||0),'装备掉落'],[num(result.retained||0),'保留入包'],[num(result.salvaged||0),'出售回收'],[num(result.replacements||0),'替换旧物'],[num(result.protected||0),'锁定排除旧物'],[num(result.currency||0),'通货入账'],[num(result.items),'行囊净增长']];openModal('欢迎回到营火旁。',`已结算 ${duration(result.seconds)} 的离线冒险。`, `${stopped?`<p class="offline-stop">${esc(stopped)}</p>`:''}<div class="modal-grid offline-detail-grid">${rows.map(([value,label])=>`<div class="modal-value" data-offline="${({ '击败敌人':'kills','获得经验':'xp','装备掉落':'drops','保留入包':'retained','出售回收':'salvaged','替换旧物':'replacements','锁定排除旧物':'protected','通货入账':'currency','行囊净增长':'items'})[label]}"><strong>${value}</strong>${label}</div>`).join('')}</div><p class="muted" style="font-size:11px;margin-block-start:16px">按实际战斗规则模拟，最多 8 小时。保留、出售与替换为本次结算的事件统计；行囊净增长按结算前后数量计算。</p>`,`<button class="btn primary" data-action="close-modal">收拾行囊，继续前行 ${icon('arrow')}</button>`);}

window.render_game_to_text=()=>state?JSON.stringify({view,classId:state.classId,ascendancy:state.ascendancy,level:state.level,xp:state.xp,currency:state.currency,hp:Math.ceil(state.playerHp),mana:Math.floor(state.mana),stats:getStats(state),running:state.running,autoSalvage:state.autoSalvage,autoAdvance:state.autoAdvance,expedition:state.expedition,tactics:tacticState(state),bounties:bountyOptions(state),zone:currentArea(state).name,zoneId:state.zoneId,highestZone:state.highestZone,zoneKills:state.zoneKills[state.zoneId],enemy:state.enemy,combatRisk:combatRiskData(),inventory:state.inventory.map(i=>({id:i.id,name:i.name,rarity:i.rarity,slot:i.slot,implicit:i.implicit,prefixes:i.prefixes.length,suffixes:i.suffixes.length,quality:i.quality,corrupted:i.corrupted,mirrored:i.mirrored,influences:i.influences,eldritch:i.eldritch})),passivePoints:passivePoints(state),allocated:state.allocated,skillId:state.skillId,gemQuality:state.gemQuality,gems:state.gems,supports:state.supports,flaskCharges:state.flaskCharges,manaFlask:state.manaFlask,maps:state.maps,activeMap:state.activeMap,mapCompletions:state.mapCompletions,mapHunt:state.mapHunt,kills:state.kills,deaths:state.deaths,recovery:state.recovery,log:state.log.slice(-5),combatTelemetry:state.combatTelemetry||[],lastHit:state.lastHit||null,lastWound:state.lastWound||null,lastAllyHit:state.lastAllyHit||state.allies.lastAllyHit||null,experience:experienceRewards(state),equipment:state.equipment,barrier:state.barrier,wardDelay:Math.max(0,state.wardBrokenUntil-state.elapsed),allies:state.allies,warcries:state.warcries,rage:state.rage,recoup:state.recoup,fortifyTimer:state.fortifyTimer,fortifyStacks:state.fortifyStacks,flaskHealing:state.flaskHealing,coordinateSystem:'DOM interface; talent map uses a pannable/zoomable SVG viewBox, x right/y down'}):JSON.stringify({view:startScreen,selectedClass:pendingClass,classes:CLASSES.map(c=>c.id),characters:(characterStore?.characters||[]).map(c=>({id:c.id,name:c.name}))});
window.advanceTime=ms=>{if(state)advanceGame(state,Math.max(0,ms)/1000);lastTick=performance.now();updateLive();};
renderCharacters();
if(saveWarning)setTimeout(()=>toast(saveWarning,true),500);

setInterval(()=>{if(document.hidden||!state)return;const now=performance.now(),seconds=(now-lastTick)/1000;lastTick=now;advanceGame(state,seconds);updateLive();if(!formal&&Date.now()-lastSave>10000)save();},250);


import {hasManaFlask,manaFlaskBase} from './combat/mana-flask.mjs';
import {wardrobe, bagItems, bagSettingsPanel, itemDetail, influenceName, gridCell, organizeBag} from './items/wardrobe.mjs';
import {abyssSocketCount} from './game/abyss.mjs';
import {shopPageView, shopGemTip} from './ui/shop-view.mjs';
import {GRID_GAP,GRID_PAD,columnsForWidth,stashDisplayCols,bagLayout,bagOccupiedCells,bagCells,addGridPage,bagDataPos,stashDataPos,dropVerdict,itemSize,ensureGridLayout,findFreeSpot,bagPageCount,stashPageCount} from './ui/bag-grid.mjs';
import {shopEntry} from './items/shop.mjs';
import {stageRecipeInputs,vendorRecipeStatus} from './items/vendor-recipes.mjs';
import {vendorValue,gainsText} from './items/vendor.mjs';
import {LOOT_FILTER_PRESETS, LOOT_FILTER_PRESET_SOURCE, lootFilterPreset} from './data/loot-filter-presets.mjs';
import {awakeningCandidates} from './items/currency-crafting.mjs';
import {makeSandbox,sandboxEntry,sandboxBanner} from './core/sandbox.mjs';
import {gearView,editGear,filterGearBases,updateGearTiers} from './core/sandbox-gear.mjs';
import {dummyView} from './ui/dummy-view.mjs';
import {mapHuntView} from './ui/map-hunt-view.mjs';
import {campaignMapHtml} from './ui/campaign-view.mjs';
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
import {BANDIT_REWARDS,PANTHEON_MAJOR,PANTHEON_MINOR,LABYRINTH_TIERS,PANTHEON_UNMODELED_TEXTS} from './game/campaign-rewards.mjs';
import {VERSION,CLASSES,SKILLS,SLOTS,ZONES,FINAL_ZONE,TREE_NODES,CURRENCIES,STAT_NAMES,RATIO_STATS,SUPPORTS,MAP_MODS,ACT_FINAL_ZONES} from './core/data.mjs';
import {createGame,getStats,advanceGame,perform,serializeGame,deserializeGame,estimateOffline,OFFLINE_SETTLEMENT_THRESHOLD_SECONDS,xpForLevel,passivePoints,monsterStats,craftPreflight,bulkSalvagePlan,tacticState,ascTree,ascPoints,labyrinthReady} from './core/engine.mjs';
import {mountJewels} from './ui/jewel-view.mjs';
import {legendView} from './ui/legend-view.mjs';
import {gearIcon,slotIconName} from './ui/gear-art.mjs';
import {equipmentItemCellHtml} from './ui/paper-doll.mjs';
import {currencyIcon,flaskIcon,gemIcon} from './ui/poe-icon.mjs';
import {unveilView} from './ui/unveil-view.mjs';
import {benchView} from './ui/bench-view.mjs';
import {leagueViewHtml} from './ui/league-view.mjs';
import {unveilOffer} from './items/unveil.mjs';
import {hero,fire,sparks} from './combat/actors.mjs';
import {mountScenery as paintScenery,scenery} from './game/scenery.mjs';
import {landscape} from './game/stage.mjs';
import {expeditionView} from './ui/expedition-view.mjs';
import {field,syncField,routeTools} from './game/field.mjs';
import {mapRiskText} from './game/map-risk.mjs';
import {enemyCritMultiplier} from './combat/player-ailments.mjs';
import {stageStatusDock} from './ui/stage-status.mjs';

import {effectiveGemLevel,currentArea,mapBonuses,experienceRewards,experienceSafeRange} from './core/systems.mjs';
import {CLASS_RULES} from './core/class-rules.mjs';
import {CLASS_START_NODES} from './core/talent-tree.mjs';
import {masteryClusters,masteryUnlocked,masteryEffect,clusterForGroup,masterySelectable} from './core/mastery.mjs';
import {LOOT_TUNING,diminishedBonus,quantityMultiplier,rarityMultiplier,rarityShares} from './core/loot-tuning.mjs';
import {createTalentView} from './ui/talent-view.mjs';
import {talentIconUri,masteryIconUri} from './data/talent-icons.mjs';
import {CharacterStore,validateCharacterName,characterSummary} from './core/character-store.mjs';
import {equipmentHover} from './ui/equipment-hover.mjs';
import {gemTileTip} from './ui/skill-tiles.mjs';
import {flaskBase,flaskChargesMax,flaskChargesUse,flaskDuration,flaskAffixLabel,flaskName,FLASK_CRAFT_CURRENCIES,FLASK_MODES,flaskModeName} from './items/flasks.mjs';
import {tinctureBase,isTincture,tinctureAffixLabel,tinctureImplicitLabels} from './items/tinctures.mjs';
import {uniqueFlaskDisplayLineDetails,flaskRequiresLevel} from './items/unique-flasks.mjs';
import {requirementLineHtml} from './ui/gem-display.mjs';
import {POB_PERSISTENT_EFFECT_GEMS} from './skills/pob-persistent-effect-rules.mjs';
import {refundCost,isRingSlot} from './core/engine.mjs';
import {auraView} from './ui/aura-view.mjs';
import {defenseRows,mitigationText,defenseView} from './ui/defense-view.mjs';
import {impaleText,impaleView} from './ui/impale-view.mjs';
import {affixes} from './items/source-mods.mjs';
import {pobModText} from './items/pob-mods.mjs';
import {craftStageView, craftPanelTabs, CONFIRM_CURRENCIES, diffRolls} from './ui/craft-stage-view.mjs';
import {socketInfo} from './items/sockets.mjs';
import {hasSocketedGems} from './items/socket-layout.mjs';
import {skillFor} from './skills/skill-data.mjs';
import {recoupRates} from './combat/recoup.mjs';
import {allyView, allyText} from './ui/ally-view.mjs';
import {outgoing} from './combat/defense.mjs';
import {canRecharge,paymentPool} from './combat/survival.mjs';
import {damageView} from './ui/damage-view.mjs';
import {renderCharacterSheet} from './ui/character-attributes-view.mjs';
import {pobSidebarView} from './ui/pob-sidebar-view.mjs';
import {gemWarehouseView,gemSelectionState,gemInstanceTip,pickGemSocket,clearGemSocketSelection,focusGem,openGemPicker,closeGemPicker,setGemPickerPage,gemPickerOpen,resolveGemDrop} from './ui/gem-loadout-view.mjs';
import {beginHeld,restoreHeld,stageHeld,unstageHeld,repairDuplicateEntities} from './ui/held-slot.mjs';
import {escHtml as esc, percentText as pct, RARITY_NAMES as rarityNames, formatCompactZh} from './core/util.mjs';
import {ASC_NODE_NAMES_ZH} from './data/display-names-zh.mjs';
import {ascLineZh} from './data/asc-lines-zh.mjs';

const $=selector=>document.querySelector(selector);
const numberFormat=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:1});
const num=n=>numberFormat.format(n);
const compact=formatCompactZh;
function experienceDescription(map=state.activeMap?.item){const xp=experienceRewards(state,map);return `区域 Lv.${xp.areaLevel} · 等级差经验 ${pct(xp.multiplier)} · 普通怪 ${xp.normal} / 首领 ${xp.boss} 经验${xp.multiplier<1?' · 等级差较大，经验已衰减':''}`;}
let tooltipId=0;
function hint(text,label='查看说明'){
  const id=`tip-${++tooltipId}`;
  return `<span class="tooltip-wrap"><button type="button" class="tooltip-trigger" data-action="toggle-tooltip" aria-label="${esc(label)}" aria-describedby="${id}" aria-expanded="false">${icon('info')}</button><span id="${id}" role="tooltip" class="tooltip-copy">${esc(text)}</span></span>`;
}
function dismissTooltip(wrap,suppress=false){wrap.classList.remove('is-open');if(suppress&&wrap.matches(':hover,:focus-within'))wrap.classList.add('is-dismissed');wrap.querySelector('.tooltip-trigger')?.setAttribute('aria-expanded','false');const currency=wrap.querySelector('[data-currency-tooltip]');if(currency)equipmentHints.toggleExtra(currency,false);}
function enemyStatuses(){const e=state.enemy;if(!e)return '<span class="muted">当前没有敌人状态</span>';const tags=(e.ailments||[]).map(a=>{const type=({physical:'物理',fire:'火焰',cold:'冰冷',lightning:'闪电',chaos:'混沌'})[a.damageType];const label=a.kind==='native-dot'?`${type||'原生'}持续伤害`:({poison:'中毒',bleed:'流血',ignite:'点燃',burn:'燃烧地面',decay:'衰败',caustic:'腐蚀'})[a.kind]||a.kind;return `${label} ${Math.ceil(a.remaining)}秒`;});if(e.chillTime>0)tags.push(`冰缓 ${Math.ceil(e.chillTime)}秒`);if(e.shockTime>0)tags.push(`感电 ${Math.ceil(e.shockTime)}秒`);if(e.stun>0)tags.push(`眩晕 ${Math.ceil(e.stun)}秒`);if(e.reaveStacks)tags.push(`破空 ×${e.reaveStacks}`);return tags.length?tags.map(t=>`<span class="status-tag">${esc(t)}</span>`).join(''):'';}
function combatRiskData(stats=getStats(state)){
  const map=state.activeMap?.item;
  const ailments=Object.fromEntries(Object.entries(state.playerAilments||{}).filter(([key,remaining])=>key!=='rate'&&typeof remaining==='number'&&remaining>0));
  if(state.playerAilments?.bleeds?.length)ailments.bleeds=state.playerAilments.bleeds;
  return {map:map?{id:map.id,tier:map.tier,mods:map.mods.map(mod=>{const def=MAP_MODS.find(entry=>entry.id===mod.id);return def?mapRiskText(map,def,mod.value):'';}).filter(Boolean)}:null,enemyCritChance:stats.enemyCritChance||0,enemyCritMultiplier:enemyCritMultiplier(stats),playerAilments:ailments};
}
function combatTelemetry(){const rows=state.combatTelemetry||[];return `<div class="combat-telemetry" id="combat-telemetry"><div class="combat-hit" id="combat-hit">${state.lastHit?`最近命中 ${num(state.lastHit.amount)}${state.lastHit.crit?' · 暴击':''}`:'—'}</div><div class="telemetry-list">${rows.slice(-8).reverse().map(k=>`<div class="telemetry-row" data-telemetry-id="${esc(k.name)}" data-kill-dps="${k.dps}" data-direct="${k.direct}" data-dot="${k.dot}" data-cull="${k.cull}" data-total="${k.total}"><span>${esc(k.name)}${k.isBoss?' · 首领':''}</span><span>${num(k.seconds)}秒 · ${num(k.dps)} DPS</span><small>直击 ${num(k.direct)} · 持续 ${num(k.dot)} · 终结 ${num(k.cull)} · 合计 ${num(k.total)}</small></div>`).join('')||''}</div></div>`;}
const time=n=>`${String(Math.floor(n/60)).padStart(2,'0')}:${String(Math.floor(n%60)).padStart(2,'0')}`;
const duration=n=>n>=3600?`${(n/3600).toFixed(1)} 小时`:n>=60?`${Math.floor(n/60)} 分钟`:`${Math.floor(n)} 秒`;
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
  importRequest++;closeModal();resetShop();talentView.reset();resetSelections();view='tree';
  lastTick=performance.now();seenLevel=state.level;seenKills=state.kills;seenZone=state.zoneId;seenHighestZone=state.highestZone;seenFinalBoss=state.bosses[FINAL_ZONE];
  render();window.scrollTo(0,0);
  if(!formal&&save())toast('已回到正式角色，试配已丢弃。');
}
function refreshRoster(){
  if(state)return;
  try{characterStore=new CharacterStore(localStorage);saveWarning='';}
  catch(error){characterStore=null;saveWarning=`存档未能恢复：${error.message}`;}
}
let pendingClass=null;
let view='explore',campaignAct=null,inventoryFilter='all',slotFilter='all',bagQuery='',craftId=null,craftGemId=null,selectedMapId=null,craftPanelTab='bench',stashTab='equipment',repeatCraft=null,pendingCraftDiff=null,lastCraftResult='',lastTick=performance.now(),lastSave=Date.now(),toastTimer;
const talentView=createTalentView({getState:()=>state,act:(...args)=>act(...args),icon,openModal:(...args)=>openModal(...args),toast:(...args)=>toast(...args)});
const navItems=[['explore','compass','荒野探索'],['inventory','bag','装备行囊'],['tree','tree','天赋星图'],['craft','hammer','铸造工坊'],['shop','gem','商人商店'],['maps','mountain','世界图鉴']];
const NAV_KEYS=['explore','inventory','tree','craft','shop','maps','character','journal'];
const viewTitles={character:'角色档案',maps:'世界图鉴',explore:'荒野探索',inventory:'装备行囊',tree:'天赋星图',craft:'铸造工坊',shop:'商人商店',journal:'旅途纪事',settings:'旅途设置',balance:'战斗推演'};

const equipmentHints=equipmentHover({getItem:id=>state?findItem(id):null,content:equipmentAffixes,extraSelector:'[data-gem-tile],[data-shop-gem],[data-currency-tooltip],[data-flask-tip],[data-tip]',extraContent:el=>{
  if(el.matches('[data-currency-tooltip]')){
    const currency=CURRENCIES.find(c=>c.id===el.dataset.currencyTooltip),isMap=el.dataset.map==='true';
    const item=isMap?state.maps.find(m=>m.id===el.dataset.id):findItem(el.dataset.id);
    const desc=currency?currencyDescription(currency,item,isMap):'';
    return el.dataset.tip?`${desc}<div class="gem-card-status">${esc(el.dataset.tip)}</div>`:desc;
  }
  if(el.dataset.tip)return `<div class="text-tip">${esc(el.dataset.tip).replace(/\n/g,'<br>')}</div>`;
  if(el.dataset.flaskTip){
    const slot=(state.flasks||[]).find(x=>x.flask?.id===el.dataset.flaskTip);
    const flask=slot?.flask||(state.flaskBag||[]).find(f=>f.id===el.dataset.flaskTip);
    const tip=flask?flaskTip(flask,slot):'';
    return el.dataset.shopPrice?`${tip}<div class="gem-card-status">出售：${esc(el.dataset.shopPrice)}</div>`:tip;
  }
  if(el.dataset.shopGem){
    const entry=shopEntry(el.dataset.shopGem);
    return entry?shopGemTip(state,entry,icon,getStats(state)):'';
  }
  if(el.dataset.gemInstance)return gemInstanceTip(state,el.dataset.gemInstance,icon,getStats(state));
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
  let lead;try{if(characters.length){const summary=characterSummary(characters[0]);
    lead=summary?{classId:summary.classId,equipment:{weapon:{weaponType:summary.weaponType}}}
      :characterStore.load(characters[0].id);}}catch{/* unreadable records stay visible */}
  $('#app').innerHTML=`<main class="creation-page roster-page" id="main">${titleScene(lead)}
    <header class="creation-head"><div class="roster-sigil">${brandMark}营火之间</div><h1>余烬纪元</h1>
    ${characters.length?'':'<p class="intro">黑潮退尽，海岸上还亮着一簇火。</p>'}</header>${saveWarning?`<p class="notice">${esc(saveWarning)}</p>`:''}<div class="roster-grid">${characters.map(c=>{
    try{const summary=characterSummary(c);
      const s=summary?{classId:summary.classId,ascendancy:summary.ascendancy,level:summary.level,zoneId:summary.zoneId,kills:summary.kills,running:summary.running,lastSaved:summary.lastSaved,equipment:{weapon:{weaponType:summary.weaponType}}}:characterStore.load(c.id);
      const cls=CLASSES.find(cls=>cls.id===s.classId),asc=cls.ascendancies.find(a=>a.id===s.ascendancy);return `<div class="roster-entry"><button class="panel roster-card" style="--class-color:${cls.color}" data-action="select-character" data-id="${esc(c.id)}">${hero(cls.id,s.equipment.weapon?.weaponType,true)}<span><span class="eyebrow">Lv.${s.level} · ${cls.name}${asc?' · '+asc.name:''}</span><strong>${esc(c.name)}</strong><span>${esc(currentArea(s).name)} · 击败 ${num(s.kills)}</span><small>${s.running?'冒险中':'休息中'} · ${new Date(s.lastSaved).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})}</small></span>${icon('arrow')}</button>${deleteButton(c)}</div>`;}
    catch{return `<div class="roster-entry"><article class="panel roster-card"><span><strong>${esc(c.name)}</strong><span class="red">存档无法读取 · 原始数据已保留</span></span></article>${deleteButton(c)}</div>`;}
  }).join('')}<button class="panel roster-card roster-new" data-action="new-character" ${!characterStore?'disabled':''}>${icon('spark')}<span><strong>新建角色</strong></span>${icon('arrow')}</button></div></main>`;
  mountScenery();
}
function resetSelections(){
  selectedMapId=craftId=craftGemId=pendingBulkSalvage=pendingImport=campaignAct=null;inventoryFilter=slotFilter='all';bagQuery='';
  seenRoute=routeKey();seenBossKills=state.bossKills;seenDeaths=state.deaths;
  seenBagSignature=bagSignature();seenLog=state.log.at(-1)?.id;
  seenMap=state.activeMap?.item.id;seenGemLevels=Object.values(state.gems).map(g=>g.level).join(',');
}
function enterCharacter(next,id){
  state=next;activeCharacterId=id;offline=null;
  const elapsed=Math.min(28800,Math.max(0,(Date.now()-state.lastSaved)/1000));
  talentView.reset();view='explore';lastTick=performance.now();seenLevel=state.level;seenKills=state.kills;seenZone=state.zoneId;seenMap=null;seenGemLevels='';seenHighestZone=state.highestZone;seenFinalBoss=state.bosses?.[FINAL_ZONE]||0;
  resetSelections();closeModal();resetShop();shell();window.scrollTo({top:0,behavior:'instant'});
  const migrationNotice=state.treeMigration319&&!state.treeMigration319.acknowledged
    ?state.treeMigration319.message:'';
  if(migrationNotice)state.treeMigration319.acknowledged=true;
  if(elapsed>0&&state.running){offline=estimateOffline(state,elapsed);save();render();showOffline(offline);}else save();
  if(migrationNotice)toast(migrationNotice);
}
function leaveCharacter(){
  if(heldState)cancelHeld();
  if(!flushSave())return;
  state=null;activeCharacterId=null;offline=null;pendingClass=null;closeModal();resetShop();renderCharacters();window.scrollTo({top:0,behavior:'instant'});
}
function renderCreation(){
  talentView.destroy();
  startScreen='creation';hideEquipmentTooltip();
  document.body.dataset.view='creation';
  const selected=CLASSES.find(c=>c.id===pendingClass),rule=selected&&CLASS_RULES[selected.id];
  $('#app').innerHTML=`<main class="creation-page" id="main">${titleScene()}
    <header class="creation-head">${brandMark}<h1>选择出身</h1><button class="text-btn" data-action="character-list">← 角色列表</button></header>
    ${saveWarning?`<p class="notice">${esc(saveWarning)}</p>`:''}
    <div class="creation-layout"><fieldset class="creation-grid"><legend class="sr-only">选择职业</legend>
      ${CLASSES.map(c=>`<label class="class-card ${c.id===pendingClass?'selected':''}" style="--class-color:${c.color}">
        <input type="radio" name="class-id" value="${c.id}" data-action="choose-class" data-id="${c.id}" aria-labelledby="class-name-${c.id}" ${c.id===pendingClass?'checked':''}>
        ${hero(c.id,CLASS_RULES[c.id].weapon)}<span><h2 id="class-name-${c.id}">${c.name}</h2><p class="class-subtitle">${c.subtitle}</p></span>
      </label>`).join('')}
    </fieldset><aside class="panel creation-detail" aria-label="出身详情">
      ${selected?`<div class="class-preview">${hero(selected.id,rule.weapon)}<div><h2 style="color:${selected.color}">${selected.name}</h2><p>${selected.description}</p></div></div>
        <dl><dt>职业特性</dt><dd>${formatStats(selected.bonus)}</dd><dt>随身武器 · 普通 Lv.1</dt><dd>${rule.base}</dd><dt>初始技能</dt><dd>${SKILLS.find(s=>s.id===rule.skill).name}</dd><dt>随身补给</dt><dd>一瓶生命药剂 · 30充能</dd><dt>天赋起点 · 1级0点</dt><dd>${TREE_NODES.find(n=>n.id===CLASS_START_NODES[selected.id]).name}</dd></dl>
        <label class="character-name-field" for="character-name">角色名<input id="character-name" name="character-name" maxlength="32" autocomplete="off" placeholder="留空用默认名 · 1–24 字符" value="${esc(pendingCharacterName)}"><small class="name-error" aria-live="polite"></small></label><button class="btn primary" data-action="create-character" data-id="${selected.id}">以${selected.name}启程 ${icon('arrow')}</button><p class="creation-warning">确认后，当前角色无法更改职业。</p>
        <section class="creation-ascendancies" aria-label="升华预览"><h3>升华 <small>Lv.20 解锁</small></h3>${ascendancyCards(selected,true)}</section>
      `:`<h2>一把武器，一瓶红药</h2><p class="muted">共享天赋星图 · 1 级 0 点 · 共 123 点</p>`}
    </aside></div></main>`;
  mountScenery();
}

function shell(){
  $('#app').innerHTML=`<div class="shell"><aside class="sidebar" aria-label="游戏导航"><div class="rail-portrait" data-tip="${esc(characterName())} · Lv.${state.level}">${icon('helmet')}<span class="rail-lv num" id="rail-level">${state.level}</span></div><div class="sidebar-rule"></div><nav aria-label="主导航"><ul class="nav-list">${navItems.map(([id,ic,name])=>`<li><button class="nav-btn ${view===id?'active':''}" data-view="${id}" ${view===id?'aria-current="page"':''}>${icon(ic)}<span>${name}</span>${id==='tree'?`<b class="nav-count" id="nav-points">${passivePoints(state)}</b>`:''}</button></li>`).join('')}<li class="nav-sep" aria-hidden="true"></li><li><button class="nav-btn ${view==='character'?'active':''}" data-view="character" ${view==='character'?'aria-current="page"':''}>${icon('helmet')}<span>角色档案</span></button></li><li><button class="nav-btn ${view==='journal'?'active':''}" data-view="journal" ${view==='journal'?'aria-current="page"':''}>${icon('scroll')}<span>旅途纪事</span></button></li></ul></nav><div class="side-bottom"><button class="nav-btn ${view==='settings'?'active':''}" data-view="settings" ${view==='settings'?'aria-current="page"':''}>${icon('settings')}<span>旅途设置</span></button><div class="version" data-tip="余烬纪元 · 蚀日 v2.0"><span>v2.0</span></div></div></aside><div class="workspace"><header class="topbar"><div class="top-bars" aria-label="生命魔力护盾">${[['life','生命','heart'],['mana','魔力','bleed'],['shield','护盾','barrier']].map(([id,label,ic])=>`<div class="top-bar ${id}" data-tip="${label}">${icon(ic)}<span class="top-bar-track"><span class="top-bar-fill" id="top-${id}-fill"></span></span><strong id="top-${id}">0/0</strong></div>`).join('')}</div><div class="top-resources">${[['chaos','混沌石'],['exalt','崇高石'],['divine','神圣石']].map(([id,label])=>`<button type="button" class="resource" data-view="inventory" data-stash-tab="currency" data-tip="${label} ${num(state.currency[id]||0)} · 打开通货仓库" aria-label="${label} ${num(state.currency[id]||0)}，打开通货仓库">${currencyIcon(id)||icon('gem')}<span class="sr-only">${label}</span><strong id="top-${id}">${compact(state.currency[id]||0)}</strong></button>`).join('')}<button type="button" class="resource" data-view="tree" data-tip="天赋点 · 打开天赋星图" aria-label="天赋点，打开天赋星图">${icon('spark')}<span class="sr-only">天赋点</span><strong id="top-points">${num(passivePoints(state))}</strong></button><div class="top-separator"></div><div class="save-status" data-tip="自动存档">${icon('check')}<span class="sr-only" id="save-status">自动存档</span></div><button class="text-btn help-button" data-action="help" aria-label="打开玩法指南" data-tip="玩法指南 · 空格 开始/暂停 · 1–8 切页 · F 全屏">${icon('info')}</button></div><div class="top-xp" id="top-xp" data-tip="经验"><span id="top-xp-fill"></span></div></header><main class="page" id="main" tabindex="-1"><div id="page-heading"></div><div class="content-grid"><section class="main-column animate-enter" id="main-content" aria-label="游戏内容"></section></div></main></div></div>`;
  for(const btn of document.querySelectorAll('.nav-btn')){
    const label=btn.querySelector('span').textContent;btn.setAttribute('aria-label',label);const key=NAV_KEYS.indexOf(btn.dataset.view);btn.dataset.tip=key>=0?`${label} · ${key+1}`:label;
    const shortLabel=({explore:'探索',inventory:'行囊',craft:'铸造',shop:'商店',maps:'世界',tree:'天赋',journal:'纪事',settings:'设置',character:'角色'})[btn.dataset.view]||label;
    btn.querySelector('span').dataset.short=shortLabel;
  }
  $('.top-resources').insertAdjacentHTML('beforeend',`<button class="text-btn mobile-settings" data-view="settings" aria-label="打开旅途设置">${icon('settings')}</button>`);
  render();
}
function render(){
  // Cross-page residuals never survive a page change: the shop only
  // exists on the inventory page (Ctrl direct-sell included), and the
  // touch-revealed socket board only on the stash skill tab.
  if(view!=='shop')resetShop();
  if(!(view==='inventory'&&stashTab==='skills'))touchSocketSlot=null;
  const keepOpen=new Set([...document.querySelectorAll('details[open][id]')].map(d=>d.id));
  const keepSelect=new Map([...document.querySelectorAll('select[id]')].map(s=>[s.id,s.value]));
  const keepScroll=window.scrollY;
  talentView.destroy();
  hideEquipmentTooltip();
  document.body.dataset.view=view;
  $('#page-heading').innerHTML=`<div class="page-heading"><div><div class="page-title-row"><h1>${viewTitles[view]}</h1></div></div></div>`;
  document.querySelectorAll('[data-view].nav-btn').forEach(b=>{b.classList.toggle('active',b.dataset.view===view);if(b.dataset.view===view)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
  const panelStats=getStats(state);
  const views={character:renderCharacterPage,maps:renderMaps,explore:()=>renderExplore(panelStats),inventory:()=>renderInventory(panelStats),tree:renderTree,craft:renderCraft,shop:renderShop,journal:renderJournal,settings:()=>renderSettings(panelStats),balance:()=>renderBalance(panelStats)};
  const keepAuras=view==='character'&&$('#aura-panel')?.open;
  const keepImpale=view==='character'&&$('#impale-panel')?.open;
  const keepAllies=view==='character'&&$('#ally-panel')?.open;
  const banner=(formal?sandboxBanner(state,getStats(formal)):['tree','balance'].includes(view)?sandboxEntry():'')+(formal||['tree','balance'].includes(view)?buildsView(esc):'');
  const gear=(formal&&view==='craft'?gearView(state,esc,sandSlot):'')+(formal||['tree','balance'].includes(view)?dummyView():'');
  const keepLife=$('#life-report')?.open;
  const keepStrategy=$('#strategy-panel')?.open;
  const keepForecast=view==='explore'&&$('#forecast-dock')&&!$('#forecast-dock').hidden;
  // One panel calculation feeds the survival report and both
  // sub-views (was three getStats passes per render).
  const lifeStats=(formal&&view!=='character')||['balance','tree'].includes(view)?panelStats:null;
  const life=lifeStats?survivalReportView(survivalReport(state,lifeStats),esc,defenseView(state,lifeStats)+damageView(lifeStats)):'';
  const viewHtml=formal&&view==='settings'?'<p>沙盒不写入角色。请先退出沙盒再管理存档。</p>':views[view]();$('#main-content').innerHTML=view==='tree'?viewHtml+banner+gear+life:banner+gear+life+viewHtml;if(view==='character')renderCharacter(panelStats);updateFortificationStatus();updateHeader(panelStats);
  if(keepLife&&$('#life-report'))$('#life-report').open=true;
  if(view==='character'){
    const cStats=panelStats,cAccess=cStats.mechanicAccess;
    $('#character-content')?.insertAdjacentHTML('beforeend',
      `<div class="character-tactics">${strategyView(state,esc)}</div>`
      +`<div class="character-mechanisms">${auraView(state,cStats)}${impaleView(state,cStats)}${allyView(state,cAccess,cStats)}</div>`);
    if(keepStrategy)$('#strategy-panel').open=true;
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
  if(formal&&$('#save-status')){$('#save-status').textContent='沙盒 · 不保存';$('#save-status').parentElement.dataset.tip='沙盒 · 不保存';}
  if(keepAuras)$('#aura-panel').open=true;
  if(keepImpale)$('#impale-panel').open=true;
  if(keepAllies)$('#ally-panel').open=true;
  if(view==='tree'){
    talentView.mount();
    if(state.passiveRebuild)$('.tree-actions [data-action=refund]').textContent='免费重置 · 1 次';
    mountJewels({state,act,openModal,closeModal,locate:talentView.locate,esc});
    const count=masteryClusters().filter(c=>masteryUnlocked(state,c.group)&&!state.masteries?.[c.group]).length;
    $('.pob-tree .tree-entry-actions').insertAdjacentHTML('afterbegin',`<button class="btn small ${count?'primary':''}" data-action="schools">专精${count?` · ${count} 可选`:''}</button>`);
  }
  if(view==='inventory'||view==='explore')equipmentHints.sync();
  if(view==='inventory')measureStashCols();
  if(view==='inventory'||view==='craft')syncShopbagTabs();
  if(view==='explore'){mountScenery();syncField(state,panelStats,{icon,enemyStatuses});}
  for(const id of keepOpen){const d=document.getElementById(id);if(d)d.open=true;}
  for(const [id,v] of keepSelect){const s=document.getElementById(id);if(s&&[...s.options].some(o=>o.value===v))s.value=v;}
  window.scrollTo(0,keepScroll);
  syncDragMarks();
}
function characterMarkup(stats=getStats(state)){const cls=CLASSES.find(c=>c.id===state.classId),asc=cls.ascendancies.find(a=>a.id===state.ascendancy),skill=skillFor(state);
  return `<div class="panel character-panel"><div class="character-title"><button class="text-btn character-switch" data-action="character-list" data-tip="切换角色" aria-label="切换角色">${icon('refresh')}</button></div><div class="character-profile" style="--class-color:${cls.color}"><div class="portrait">${hero(cls.id,state.equipment.weapon?.weaponType,true)}</div><div class="character-id"><div class="character-name">${esc(characterStore.characters.find(c=>c.id===activeCharacterId)?.name||'烬行者')}</div><div class="character-class">${cls.name}${asc?` · ${asc.name}`:''} · <span class="mono" id="char-level">Lv.${state.level}</span></div></div></div><div class="character-bars"></div>${ascendancyEntry()}<div class="character-skill"><button class="active-skill entry-row" style="--skill-color:${skillColor(skill)}" data-view="inventory" data-stash-tab="skills"><span class="skill-gem">${icon(skill.icon)}</span><span class="active-skill-copy"><strong>${skill.id?`${skill.name} · Lv.<span data-gem-level="${skill.id}">${effectiveGemLevel(state,skill.id,stats)}</span>`:'无技能'}</strong><small>${skill.id?(state.equipment.weapon?`${stats.interval.toFixed(2)} 秒/次`:'未装备武器'):'镶嵌主动技能石后自动释放'}</small></span>${icon('chevron')}</button></div><button class="entry-row character-balance" data-view="balance">${icon('outward')}<b>战斗推演</b>${icon('chevron')}</button></div><div class="character-sheet-wrap">${renderCharacterSheet(stats,{charges:state.charges})}</div>`;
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
    '<div class="character-resource-row xp"><div class="character-resource-head"><span>经验</span><strong id="char-xp-label" data-tip="'+num(s.xp)+' / '+num(xpForLevel(s.level))+'">'+pct(s.xp/xpForLevel(s.level))+'</strong></div><div class="character-resource-track"><div class="progress-fill" id="char-xp-bar" style="width:'+pct(s.xp/xpForLevel(s.level))+'"></div></div></div>';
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
  if(xp){xp.textContent=pct(s.xp/xpForLevel(s.level));xp.dataset.tip=num(s.xp)+' / '+num(xpForLevel(s.level));}
  if(xpBar)xpBar.style.width=pct(s.xp/xpForLevel(s.level));
}
function renderCharacterPage(){return '<div id="character-content" class="character-page"></div>';}
function renderCharacter(stats=getStats(state)){const target=$('#character-content');if(!target)return;target.querySelectorAll('.character-panel,.character-sheet-wrap').forEach(el=>el.remove());target.insertAdjacentHTML('afterbegin',characterMarkup(stats));renderCharacterBars(state,stats);equipmentHints.sync();}function manaReadout(stats){
  const pool=paymentPool(state,stats,SKILLS.find(x=>x.id===state.skillId)?.tags.includes('攻击'));
  const waiting=!pool;
  const shield=stats.barrierMax?`护盾 ${Math.floor(state.barrier)} / ${stats.barrierMax} · ${canRecharge(state,stats)?`充能 ${stats.chargeRate.toFixed(1)}/秒`:'充能中断'}`:'';
  const wardDelay=state.wardBrokenUntil-state.elapsed;
  const ward=stats.ward&&(wardDelay>0?`结界破碎 ${wardDelay.toFixed(2)} 秒`:`结界 ${stats.ward}`);
  const rage=stats.rageEnabled&&`怒火 ${stats.rage} / ${stats.rageCap}`;
  const flask=state.manaFlask;
  const manaFlask=hasManaFlask(stats)&&`魔力药剂 ${flask.charges}/${manaFlaskBase(state.level).chargesMax}${flask.remaining>0?` · 回蓝 ${flask.remaining.toFixed(2)} 秒`:''}`;
  const rates=recoupRates(state,stats);
  const recovered=[['生命',rates.life],['魔力',rates.mana],['护盾',rates.es]]
    .filter(([,rate])=>rate>0).map(([label,rate])=>`${label} ${rate.toFixed(1)}/秒`);
  const recoup=recovered.length&&`承伤补偿 ${recovered.join('、')}`;
  const sinceCall=state.elapsed-state.allies.convocationAt;
  const call=stats.convocationLevel&&state.allies.mode==='pack'&&
    (sinceCall<2?'号召回复中':sinceCall<3?`号召冷却 ${(3-sinceCall).toFixed(2)} 秒`:'号召就绪');
  const draining=stats.siphon||state.leech.life.length||state.leech.mana.length;
  const leech=draining?`偷取 生命×${state.leech.life.length} 魔力×${state.leech.mana.length}`:'';
  const demand=stats.manaCost/Math.max(.001,stats.interval);
  const reserved=Math.max(0,Math.round(stats.maxMana-stats.manaCap));
  const message=[reserved&&`保留 ${reserved} 魔力`,stats.lifeReservedPct&&`保留 ${Math.round(stats.lifeReservedPct*100)}% 生命`,stats.manaBeforeLife&&`魔力分担 ${Math.round(stats.manaBeforeLife*100)}%`,stats.suspendedPersistentSkills.length&&`持续技能暂停 ×${stats.suspendedPersistentSkills.length}`,stats.bloodMagic&&'血魔法',stats.vaalPact&&'瓦尔冥约',stats.ghostReaver&&'灵能护体',stats.elementalOverloadActive&&'元素超载',stats.eldritchBattery&&'异能魔力',stats.void&&'空壳',shield,ward,rage,leech,recoup,call,manaFlask,state.enemy?.impales?.length&&impaleText(state,stats),!stats.chaosImmune&&state.playerHp<=stats.fullLife*.35&&'低血'].filter(Boolean).join(' · ');
  return `魔力 ${Math.floor(state.mana)} / ${stats.manaCap}　${stats.manaCost} / 次 · 秒回 ${stats.manaRegen.toFixed(1)} · 命中回 ${stats.manaPerHit}　${pool==='barrier'?'护盾代付':pool==='eldritchBattery'?'护盾→魔力代付':pool==='playerHp'?'生命代付':waiting?'资源不足':demand<=stats.manaRegen?'回复足够':`需 ${demand.toFixed(1)}/秒`}${message?'　'+message:''}`;
}
function manaStrip(stats=getStats(state)){return `<div class="notice" style="color:#a9d5ef;overflow-wrap:anywhere">${icon('gem')}<span id="mana-readout">${manaReadout(stats)}</span></div>`;}
function resourceOrb(id,label,current,maximum,total,reserved,shielded=false){
  const available=Math.max(0,maximum),shown=Math.max(0,Math.min(available,current));
  const cap=Math.floor(available),amount=id==='life'?Math.ceil(shown):Math.floor(shown);
  const reserve=Math.max(0,reserved),reserveLabel=reserve?'保留 '+Math.ceil(reserve):'';
  const fill=total?shown/total*100:0,reservedFill=total?reserve/total*100:0;
  return '<div class="resource-orb '+id+(shielded?' shielded':'')+'" id="resource-'+id+'" role="meter" aria-label="'+label+'" aria-valuemin="0" aria-valuemax="'+Math.floor(total)+'" aria-valuenow="'+amount+'" aria-valuetext="'+label+' '+amount+' / '+cap+(reserveLabel?'，'+reserveLabel:'')+'" style="--resource-fill:'+Math.min(100,fill)+'%;--resource-reserved:'+Math.min(100,reservedFill)+'%;--resource-shield-fill:100%">'+
    '<div class="resource-liquid" aria-hidden="true"></div><div class="resource-reserved" id="resource-'+id+'-reserved"'+(reserve?'':' hidden')+' aria-hidden="true"></div><div class="resource-shield" aria-hidden="true"></div><div class="resource-glass" aria-hidden="true"></div></div>';
}
function resourceHud(stats=getStats(state)){
  const shieldTarget=stats.barrierMax?(stats.eldritchBattery?'mana':'life'):'';
  return '<div class="resource-hud" role="group" aria-label="战斗资源">'+
    resourceOrb('life','生命',state.playerHp,stats.maxHp,stats.fullLife,Math.max(0,stats.fullLife-stats.maxHp),shieldTarget==='life')+
    resourceOrb('mana','魔力',state.mana,stats.manaCap,stats.maxMana,Math.max(0,stats.maxMana-stats.manaCap),shieldTarget==='mana')+'</div>';
}
function renderExplore(stats=getStats(state)){return field(state,{icon,esc,hint,landscape,recentLoot,logLines,manaStrip:()=>manaStrip(stats),resourceHud:()=>resourceHud(stats),stageStatus:()=>stageStatusDock(state,stats,{icon})})+`<div id="forecast-dock" hidden>${forecastView(state,esc)}</div>`;}
function showPanel({title,subtitle,body,actions}){openModal(title,subtitle,body,actions);}
function showLegends(index=-1,focus){
  const dialog=$('#modal'),scroll=dialog.open?dialog.scrollTop:0,query=$('#legend-search')?.value;
  const slot=$('#legend-part')?.value||'weapon';
  showPanel(legendView(state,slot,$('#legend-type')?.value,index,
    {tier:$('#legend-tier')?.value,ownedOnly:$('#legend-owned')?.checked}));
  if(query){const input=$('#legend-search');if(input){input.value=query;input.dispatchEvent(new Event('input',{bubbles:true}));}}
  dialog.scrollTop=scroll;
  $(focus||'.legend-card[aria-pressed=true]')?.focus({preventScroll:true});
}
function routeKey(){const r=state.expedition.run;return r?[r.depth,r.route,r.camp].join(':'):'';}
let seenRoute='',seenBossKills=0,seenDeaths=0,seenBagSignature='',seenLog,seenRunning;
// Bag DOM sync trigger: the actual id/position set, not a loot counter.
// Entities also leave the bag via filter sweep-sales, save-time dedupe
// and transfers, none of which bump lootStats.retained; keying only on
// retained left phantom cards whose hover lookup found no entity
// (2026-12-31 amulet report: icon present, no popup, gone on refresh).
function bagSignature(){
  if(!state)return '';
  const key=i=>`${i.id}@${i.pos?`${i.pos.page},${i.pos.x},${i.pos.y}`:''}`;
  return state.inventory.map(key).join('|')+'#'+(state.flaskBag||[]).map(key).join('|');
}
function recentLoot(){if(!state.inventory.length)return `<div class="loot-empty" aria-hidden="true">${'<i></i>'.repeat(6)}</div>`;return state.inventory.slice(-6).reverse().map(i=>`<button class="mini-item ${i.rarity}" data-hover-item data-id="${esc(i.id)}" aria-label="${esc(i.name)}">${icon(itemIcon(i))}</button>`).join('');}
// Keep newly collected items visible without replacing filters, inputs or pending confirmations.
function syncInventory(){
  const grid=$('#main-content .bag-grid')||$('#main-content .item-grid');if(!grid)return;
  const crafting=view==='craft'||(view==='inventory'&&(stashTab==='currency'||stashTab==='league'));
  if(crafting&&craftId&&!findItem(craftId)){craftId=null;render();return;}
  const allItems=filteredInventoryItems();
  const allFlasks=filteredBagFlasks();
  let items=allItems,flasks=allFlasks,pos=null;
  {
    ensureGridLayout(state);pos=bagLayout(state);
    items=allItems.filter(i=>pos.get(i.id)?.page===bagPage-1);
    flasks=allFlasks.filter(f=>pos.get(f.id)?.page===bagPage-1);
    const bagCountEl=$('#bag-count');if(bagCountEl)bagCountEl.textContent=`${bagOccupiedCells(state)} / ${bagCells(state)} 格`;
    const bagResultsEl=$('#bag-results');if(bagResultsEl)bagResultsEl.textContent=`${allItems.length+allFlasks.length} 件`;
    const bulkBtn=$('[data-action="salvage-bulk"]');if(bulkBtn)bulkBtn.disabled=![...state.inventory,...(state.flaskBag||[])].some(i=>inventoryFilter==='all'||i.rarity===inventoryFilter);
    for(const badge of document.querySelectorAll('[data-shopbag-tabs="bag-page"] [data-page-count]')){
      const n=Number(badge.dataset.pageCount)-1;
      const count=allItems.filter(i=>pos.get(i.id)?.page===n).length+allFlasks.filter(f=>pos.get(f.id)?.page===n).length;
      badge.textContent=count;
    }
  }
  const reqCache=new Map();
  const place=(p,w,h)=>p?`grid-column:${p.x+1}/span ${w};grid-row:${p.y+1}/span ${h}`
    :`grid-column:span ${w};grid-row:span ${h}`;
  const entries=[...items.map(item=>{const {w,h}=itemSize(item);
      return {id:item.id,place:place(pos.get(item.id),w,h),
        html:()=>gridCell(state,item,esc,bagTarget(item),pos.get(item.id),reqCache)};}),
    ...flasks.map(f=>({id:f.id,place:place(pos.get(f.id),1,2),
      html:()=>flaskBagCell(f,pos.get(f.id))}))];
  // Reconcile by node list per id: a Map<id,node> swallows duplicate
  // nodes (same data-id twice), which then can never be cleaned up and
  // even multiply one per sync when the data holds two same-id items.
  // Every entry claims one node; all unclaimed nodes are removed.
  const cards=new Map();
  for(const el of grid.querySelectorAll('.grid-cell-wrap')){
    const list=cards.get(el.dataset.id);
    if(list)list.push(el);else cards.set(el.dataset.id,[el]);
  }
  if(!entries.length){grid.innerHTML='';equipmentHints.sync();return;}
  grid.querySelector('.empty')?.remove();
  entries.forEach((entry,index)=>{
    const list=cards.get(entry.id);
    const card=list?.shift();
    if(list&&!list.length)cards.delete(entry.id);
    if(!card){
      if(grid.children[index])grid.children[index].insertAdjacentHTML('beforebegin',entry.html());else grid.insertAdjacentHTML('beforeend',entry.html());
    }else{
      card.style.cssText=entry.place;
      if(card!==grid.children[index])grid.insertBefore(card,grid.children[index]||null);
    }
  });
  for(const list of cards.values())for(const card of list)card.remove();
  equipmentHints.sync();
}
function logLines(limit=80){if(!state.log.length)return '<div class="empty-state">暂无纪事 · 开始探索后记录掉落与击败</div>';return state.log.slice(-limit).reverse().map(log=>`<div class="log-line ${esc(log.type)}"><span class="log-time">${time(log.at)}</span><span>${esc(log.text)}</span></div>`).join('');}
function mineThresholdControl(id,compact=false,stats=getStats(state)){const options=stats.mineThresholdOptions||[5];return `<label class="salvage-control" for="${id}">${compact?'':'引爆阈值'}<select aria-label="引爆阈值" class="select" id="${id}" name="mineThreshold" data-setting="mine-threshold" data-tip="地雷上限 ${stats.mineLimitTotal} 颗，单次投掷 ${stats.minePerThrow} 颗">${options.map(value=>`<option value="${value}" ${stats.mineDetonateThreshold===value?'selected':''}>${value} 颗</option>`).join('')}</select></label>`;}
function lootFilterButton(){const on=state.lootFilter?.enabled;return `<button type="button" class="bag-action loot-filter-btn${on?' active':''}" data-action="loot-filter-open" data-tip="PoE 掉落过滤器：Hide=拾取后自动卖，Show/未命中保留，锁定不卖" aria-pressed="${!!on}">${icon('eye')}<span>过滤器${on?'开':''}</span></button>`;}
function lootControls(){return lootFilterButton();}
let lootFilterDraftOrigin=null; // 编辑框草稿来源档位；文件载入置 null=自定义
let lootFilterDraftCustomId=null; // 草稿正在编辑的玩家条目 id
let lootFilterDraftFileName=''; // 文件导入默认保存名
let pendingLootFilterSave=null; // 命名保存弹窗的待保存草稿
let pendingLootFilterDelete=null;
function filterReportText(){
  const r=state.lootFilter?.report;
  const preset=lootFilterPreset(state.lootFilter?.preset);
  if(preset)return `${LOOT_FILTER_PRESET_SOURCE.name} v${LOOT_FILTER_PRESET_SOURCE.version}（${LOOT_FILTER_PRESET_SOURCE.gameVersion}）${preset.label}`+(r?` · ${r.blocks} 条规则（Show ${r.show} / Hide ${r.hide}）`:'');
  const copy=lootFilterPreset(state.lootFilter?.copyOf);
  if(state.lootFilter?.name)return `「${state.lootFilter.name}」`+(copy?` · 源自内置 ${copy.label}`:' · 玩家过滤器')+(r?` · ${r.blocks} 条规则（Show ${r.show} / Hide ${r.hide}）`:'');
  if(copy)return `${LOOT_FILTER_PRESET_SOURCE.name} v${LOOT_FILTER_PRESET_SOURCE.version}（${LOOT_FILTER_PRESET_SOURCE.gameVersion}）${copy.label} 副本`+(r?` · ${r.blocks} 条规则（Show ${r.show} / Hide ${r.hide}）`:'');
  if(!state.lootFilter?.text)return '尚未导入';
  if(!r)return '已导入';
  return `${r.blocks} 条规则（Show ${r.show} / Hide ${r.hide}）`+
    (r.unsupported.length?` · 不支持 ${r.unsupported.map(u=>`${u.name}×${u.count}`).join('、')}（${r.unsupportedBlocks} 块不命中）`:'');
}
function showLootFilter(draft=null){
  const f=state.lootFilter||{enabled:false,text:''};
  const library=Array.isArray(state.lootFilterLibrary)?state.lootFilterLibrary:[];
  // 选定内置档后编辑框填入该档规则可编辑；玩家条目填已存全文；
  // 命名保存取消时 draft 带回未保存文本，不丢编辑。
  const editorText=draft?draft.text:(f.preset?lootFilterPreset(f.preset)?.text||'':f.text||'');
  lootFilterDraftOrigin=draft?draft.copyOf:(f.preset||f.copyOf||null);
  lootFilterDraftCustomId=draft?draft.customId:(f.customId||null);
  lootFilterDraftFileName=draft?.fileName||'';
  openModal('掉落过滤器','Hide 自动卖 · Show 保留 · 启用时补卖行囊存量',`
    <div class="loot-filter-panel">
      <div class="loot-filter-status">
        <span class="loot-filter-chip${f.enabled?' on':''}">${f.enabled?'已启用':'未启用'}</span>
        ${f.name?`<span class="loot-filter-chip on">「${esc(f.name)}」${f.copyOf?` · 源自 ${esc(lootFilterPreset(f.copyOf)?.label||'')}`:''}</span>`:''}
        <span class="loot-filter-chip${state.filterProtect?' on':''}">T${state.filterProtectTier} 以上保护${state.filterProtect?'开':'关'}</span>
        <span class="loot-filter-report">${esc(filterReportText())}</span>
      </div>
      <div class="loot-filter-selects">
        <label class="loot-filter-select-field"><span>内置过滤器</span>
          <select id="loot-filter-preset-select" class="select" aria-label="内置过滤器">
            <option value="" ${f.preset?'':'selected'}>选择内置过滤器</option>
            ${LOOT_FILTER_PRESETS.map(preset=>`<option value="${preset.id}" ${f.preset===preset.id?'selected':''}>${esc(preset.label)}</option>`).join('')}
          </select>
          <small>${LOOT_FILTER_PRESET_SOURCE.gameVersion} · ${esc(LOOT_FILTER_PRESET_SOURCE.name)} v${LOOT_FILTER_PRESET_SOURCE.version} · 来源 GitHub NeverSinkDev/NeverSink-Filter 8.8.3 · MIT · 作者 NeverSink</small>
        </label>
        <label class="loot-filter-select-field"><span>我的过滤器</span>
          <select id="loot-filter-custom-select" class="select" aria-label="我的过滤器" ${library.length?'':'disabled'}>
            <option value="" ${f.customId?'':'selected'}>${library.length?'选择我的过滤器':'暂无保存的过滤器'}</option>
            ${library.map(entry=>`<option value="${esc(entry.id)}" ${f.customId===entry.id?'selected':''}>${esc(entry.name)}${entry.copyOf?`（源自 ${esc(lootFilterPreset(entry.copyOf)?.label||'')}）`:''}</option>`).join('')}
          </select>
          <small>导入、粘贴或修改内置后命名保存到这里</small>
        </label>
      </div>
      <textarea id="loot-filter-text" class="loot-filter-text" rows="9" spellcheck="false"
        aria-label="过滤器文本" placeholder="粘贴 PoE .filter 文本…">${esc(editorText)}</textarea>
      <div class="loot-filter-actions">
        <button type="button" class="btn small" data-action="loot-filter-file">${icon('upload')}选择文件</button>
        <input type="file" id="loot-filter-file" accept=".filter,text/plain" hidden>
        <button type="button" class="btn small" data-action="loot-filter-toggle" ${f.text||f.preset?'':'disabled'}>${f.enabled?'停用':'启用'}</button>
        <button type="button" class="btn small" data-action="loot-filter-protect" aria-pressed="${!!state.filterProtect}">${state.filterProtect?'关闭':'开启'} T${state.filterProtectTier} 保护</button>
        <button type="button" class="btn small loot-filter-delete" data-action="loot-filter-delete" ${f.customId?'':'disabled'}>删除所选</button>
      </div>
    </div>`,
    `<button class="btn" data-action="close-modal">关闭</button><button class="btn primary" data-action="loot-filter-import">应用</button>`);
}
function showLootFilterSave(draft){
  pendingLootFilterSave=draft;
  const origin=lootFilterPreset(draft.copyOf);
  const suggested=draft.name||draft.fileName
    ||(origin?`${origin.label}副本`:'导入过滤器');
  openModal('保存过滤器',origin?`源自内置 ${origin.label} · 内置原文不覆盖`:'保存到「我的过滤器」',
    `<label class="character-name-field" for="loot-filter-save-name">过滤器名字<input id="loot-filter-save-name" maxlength="40" value="${esc(suggested)}" autocomplete="off" placeholder="输入保存名字"><small class="name-error" aria-live="polite"></small></label>`,
    `<button class="btn" data-action="loot-filter-save-cancel">取消</button><button class="btn primary" data-action="loot-filter-save-confirm">保存并启用</button>`);
  const input=$('#loot-filter-save-name');input?.focus();input?.select();
}
function dropReadout(stats=getStats(state)){
  const mods=mapBonuses(state);
  const qm=quantityMultiplier({playerIIQ:stats.itemQuantity||0,mapQuantity:mods.quantity});
  const rm=rarityMultiplier({playerIIR:stats.itemRarity||0,mapRarity:mods.quantity*LOOT_TUNING.mapRarityFactor});
  const equip=LOOT_TUNING.memberEquipmentRate*qm;
  const unique=rarityShares(rm).unique;
  return `每成员装备期望 ${(equip*100).toFixed(1)}% · 传奇占装备 ${(unique*100).toFixed(1)}% · 数量 ${pct(stats.itemQuantity||0)}→${pct(diminishedBonus(stats.itemQuantity||0))} · 稀有 ${pct(stats.itemRarity||0)}→${pct(diminishedBonus(stats.itemRarity||0))}`;
}

function flaskBottle(flask,fill=1,active=false,{quality=true}={}){
  const base=isTincture(flask)?tinctureBase(flask.baseId):flaskBase(flask.baseId);
  return `<span class="flask-bottle ${flask.rarity}${active?' active':''}" style="--flask-color:${base.color};--fill:${Math.max(0,Math.min(1,fill))*100}%">
    ${flaskIcon(flask)?`<span class="flask-icon-stack" aria-hidden="true"><span class="flask-icon-dim">${flaskIcon(flask)}</span><span class="flask-icon-fill">${flaskIcon(flask)}</span></span>`:''}<span class="flask-neck"></span><span class="flask-body"><span class="flask-liquid"></span><span class="flask-shine"></span></span>
    ${quality&&flask.quality?`<span class="flask-quality">+${flask.quality}%</span>`:''}</span>`;
}
function flaskRequirementHtml(flask){
  const req=flaskRequiresLevel(flask);
  return req?`<div class="plate-requirements">${requirementLineHtml({level:req},{level:state.level})}</div>`:'';
}
function flaskTip(flask,slot){
  if(isTincture(flask)){
    const base=tinctureBase(flask.baseId);
    const state=slot?.tinctureActive?`生效中 · 魔力燃烧 ${Math.floor(slot.manaBurn||0)} 层`
      :slot&&(slot.cooldownUntil||0)>state.elapsed?`冷却中 ${Math.ceil(slot.cooldownUntil-state.elapsed)} 秒`:'待激活';
    return `<div class="flask-tip ${flask.rarity}">
    <strong>${esc(flaskName(flask))}</strong>
    <div class="flask-tip-effect implicit">${tinctureImplicitLabels(flask).map(esc).join('<br>')}</div>
    ${flaskRequirementHtml(flask)}
    <div class="flask-tip-meta">酊剂 · 魔力燃烧 ${base.manaBurn}/秒 · 冷却 ${base.cooldown} 秒${flask.quality?` · 品质 +${flask.quality}%`:''} · Lv.${flask.level} · ${state}</div>
    ${flask.rarity==='unique'?`<ul class="flask-tip-affixes unique-lines">${uniqueFlaskDisplayLineDetails(flask).slice(tinctureImplicitLabels(flask).length).map(l=>`<li class="flask-line-${l.kind}">${esc(l.text)}</li>`).join('')}</ul>`:flask.affixes.length?`<ul class="flask-tip-affixes">${flask.affixes.map(a=>`<li>${esc(tinctureAffixLabel(a))}</li>`).join('')}</ul>`:''}
  </div>`;
  }
  const base=flaskBase(flask.baseId);
  const effect=base.kind==='life'?`回复 ${base.life} 生命`:base.kind==='mana'?`回复 ${base.mana} 魔力`:base.kind==='hybrid'?`回复 ${base.life} 生命与 ${base.mana} 魔力`:
    Object.entries(base.stats||{}).map(([k,v])=>`${({armor:'护甲',evasionRating:'闪避值',block:'格挡',spellBlock:'法术格挡',suppression:'法术压制',physicalReduction:'物理减伤',fireResistance:'火焰抗性',coldResistance:'冰霜抗性',lightningResistance:'闪电抗性',chaosResistance:'混沌抗性',maxFireResistance:'火焰抗性上限',maxColdResistance:'冰霜抗性上限',maxLightningResistance:'闪电抗性上限',critChance:'暴击率',attackSpeed:'攻击速度',castSpeed:'施法速度',itemQuantity:'物品数量',itemRarity:'物品稀有度',damagePct:'伤害',regen:'每秒生命回复',chillAvoidance:'避免冰缓',freezeAvoidance:'避免冰冻',onslaughtActive:'猛攻',critChancePct:'暴击率提高',armorMorePct:'护甲总增',evasionMorePct:'闪避总增',onslaughtFlask:'猛攻',ward:'结界',stunThresholdPct:'眩晕门槛',freezeDurationTakenPct:'冻结持续时间承受'})[k]||k} ${v<1?'+'+Math.round(v*100)+'%':'+'+v}`).join(' · ');
  const charges=slot?`${Math.floor(slot.charges)} / ${flaskChargesMax(flask)}`:`上限 ${flaskChargesMax(flask)}`;
  const divination=flask.unique==='wine-of-the-prophet'&&state.divinationBuff?.until>state.elapsed?` · 神谕：${state.divinationBuff.name} ${Math.ceil(state.divinationBuff.until-state.elapsed)} 秒`:'';
  return `<div class="flask-tip ${flask.rarity}">
    <strong>${esc(flaskName(flask))}</strong>
    <div class="flask-tip-effect${['life','mana','hybrid'].includes(base.kind)?'':' implicit'}">${esc(effect)}</div>
    ${flaskRequirementHtml(flask)}
    <div class="flask-tip-meta">充能 ${charges} · 每次 ${flaskChargesUse(flask)} · ${flaskDuration(flask).toFixed(1)} 秒${flask.quality?` · 品质 +${flask.quality}%`:''} · Lv.${flask.level}${divination}</div>
    ${flask.rarity==='unique'?`<ul class="flask-tip-affixes unique-lines">${uniqueFlaskDisplayLineDetails(flask).map(l=>`<li class="flask-line-${l.kind}">${esc(l.text)}</li>`).join('')}</ul>`:flask.affixes.length?`<ul class="flask-tip-affixes">${flask.affixes.map(a=>`<li>${esc(flaskAffixLabel(a))}</li>`).join('')}</ul>`:''}
  </div>`;
}
// 已装备药剂行：纸娃娃下面一行，每瓶只占 1×2 格——瓶身液体高度即充能，
// 不显示充能数/阈值数值；左下小图标是喝药逻辑，右上小齿轮开设置弹窗
// 数值在悬停说明与设置弹窗里看。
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
  const reqLevel=flaskRequiresLevel(f),unmet=state.level<reqLevel;
  return `<span class="grid-cell-wrap" data-id="${esc(f.id)}" style="${place}"><button type="button" class="grid-item flask-cell ${f.rarity}${unmet?' unusable':''}" data-drag-flask="${esc(f.id)}" data-id="${esc(f.id)}" data-flask-tip="${esc(f.id)}" aria-label="${esc(f.name)}${unmet?`，需求未满足，需要 ${reqLevel} 级`:''}">${unmet?'<small class="req-mark" aria-hidden="true">!</small>':''}${flaskBottle(f,1,false,{quality:false})}</button></span>`;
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
    `${slot?'':`<button class="btn" data-action="protect" data-id="${esc(flask.id)}" aria-pressed="${!!flask.protected}">${flask.protected?'解锁':'锁定'}</button><button class="btn" data-action="salvage" data-id="${esc(flask.id)}" ${flask.protected?'disabled':''}>出售 · ${esc(gainsText(vendorValue([flask]).gains)||'无收益')}</button><button class="btn" data-action="flask-equip" data-id="${esc(flask.id)}" ${state.level<flaskRequiresLevel(flask)?'disabled':''}>装配${state.level<flaskRequiresLevel(flask)?` · 需 ${flaskRequiresLevel(flask)} 级`:''}</button>`}<button class="btn" data-action="close-modal">返回</button>`);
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
// 行囊设置弹窗（紧凑）：筛选/搜索/过滤器/整理/批量出售全在这里。
// 弹窗开着时筛选类动作刷新弹窗内容；换成别的弹窗（图鉴/批量确认）即失效。
let bagSettingsOpen=false;
function showBagSettings(){
  const flasks=filteredBagFlasks();
  openModal('行囊设置','',bagSettingsPanel(state,bagFilters(),filteredInventoryItems(),{esc,icon,lootControl:lootControls,flaskCount:flasks.length}));
  bagSettingsOpen=true;
}

// 仓库页签（2026-12-30 拍板）：装备/通货/赛季工艺/技能都在仓库；
  // 通货与赛季全角色通用，技能仓库随角色；铸造页只留工艺台/揭露/腐化，
  // 独立技能页已删除，技能仓库并入技能页签（技能目录已删）、孔位在左纸娃娃。
  function stashTabsHtml(){
    const tabs=[['equipment','装备'],['currency','通货'],['league','赛季工艺'],['skills','技能']];
    return `<div class="craft-panel-tabs stash-tabs" role="tablist" aria-label="仓库页签">${tabs.map(([id,label])=>
      `<button type="button" role="tab" class="craft-panel-tab${id===stashTab?' active':''}" data-action="stash-tab" data-id="${id}" aria-selected="${id===stashTab}"><span class="craft-tab-label">${label}</span></button>`).join('')}</div>`;
  }
  function renderInventory(stats=getStats(state)){
    bagPage=Math.min(bagPage,bagPageCount(state));stashPage=Math.min(stashPage,stashPageCount(state));
    const flasks=filteredBagFlasks();
    const skill=skillFor(state);
    const leftHtml=pobSidebarView({stats,survival:survivalReport(state,stats),skill,
      skillLevel:skill.id?effectiveGemLevel(state,skill.id,stats):0,esc});
    const base={esc,icon,slotIcon,flaskRow:flaskRow(),flasks,flaskCell:flaskBagCell,flaskCount:flasks.length,leftHtml,reqCache:new Map()};
    if(stashTab==='equipment')
      return wardrobe(state,bagFilters(),filteredInventoryItems(),{...base,
        rightHtml:stashTabsHtml()+wardrobeStashHtml(base.reqCache)});
    const item=[...state.inventory,...Object.values(state.equipment).filter(Boolean)]
      .find(i=>i.id===craftId);
    const panel=stashTab==='skills'
      ?`<div class="stash-skill-panel">${gemWarehouseView(state)}</div>`
      :stashTab==='currency'?currencyWorkbench(item)
      :leagueViewHtml({...state.league,...(state.leagueUi||{}),mode:'craft',
        league:state.league,craftTarget:item||null,selectedItemId:craftId,
        targetItems:item?[{id:item.id,name:item.name,item}]:[]});
    return wardrobe(state,bagFilters(),filteredInventoryItems(),{...base,
      dollMode:stashTab==='skills'?'skill':'bag',revealedSlot:touchSocketSlot,
      ...gemSelectionState(),
      rightHtml:stashTabsHtml()+panel});
  }
  // 装备仓库格阵（原 wardrobe 右侧区，抽出供页签下复用）。
  function wardrobeStashHtml(reqCache){
    return wardrobe(state,bagFilters(),[],{esc,icon,slotIcon,stashOnly:true,reqCache});
  }
// 点击拿起/放下与指针拖拽共用一套落点逻辑：行囊/仓库任意格位、跨页、
// 跨容器、装备位/药剂位/商店柜台、地图仪。点击装备/药剂/地图=拿起跟随
// 鼠标，再点放下（空格/交换/装备位/柜台），Esc 或右键取消放回；没有点击
// 详情页，悬停对比保留，锁定/洗练等入口在右键菜单。
// 移动本身走数据层 perform('grid-move')，界面只算显示坐标到存档坐标的映射。
let dragState=null,heldState=null,suppressClickUntil=0,pointerLockUntil=0,moveFrame=null,pendingMove=null;
// Touch-revealed skill socket board slot (tap equipment to show/hide);
// kept across renders so socket/unsocket taps don't collapse the board.
let touchSocketSlot=null;
const shopVisible=()=>view==='shop'&&!!document.querySelector('.shop-page');
function dragSource(el){
  // Socket first, PoE-style three-way split (2026-12-31 user拍板):
  // a FILLED socket is always the gem source — empty-hand click picks
  // the gem up, never the equipment underneath (the empty-socket
  // fall-through below must not swallow it, even on a board whose
  // filled socket carries no data-drag-gem). An EMPTY socket with an
  // empty hand falls through to the equipment cell. Orphan-clear
  // sockets keep their own click logic.
  const socketEl=el.closest?.('.gem-socket');
  if(socketEl&&state){
    const occupiedBy=socketEl.dataset.occupiedBy;
    if(occupiedBy){
      if(!state.gemInstances?.[occupiedBy]&&!state.sharedGemInstances?.[occupiedBy])return null;
      return {kind:'gem',id:occupiedBy,instanceId:occupiedBy,from:'socket',
        slot:socketEl.dataset.slot,itemId:socketEl.dataset.itemId,
        index:Number(socketEl.dataset.index),el:socketEl};
    }
    if(socketEl.dataset.action&&socketEl.dataset.action!=='gem-pick-socket')return null;
    // Empty socket, empty hand (pointerdown bails while held, so no
    // held gem reaches here): no socketing logic, pick the equipment
    // up. gem-pick-socket only renders with no gem selected/held, so
    // it is empty-hand too.
  }
  const gemEl=el.closest?.('[data-drag-gem]');
  if(gemEl&&state){
    const id=gemEl.dataset.dragGem;
    if(!state.gemInstances?.[id]&&!state.sharedGemInstances?.[id])return null;
    const from=gemEl.dataset.gemFrom==='socket'?'socket':'warehouse';
    return {kind:'gem',id,instanceId:id,from,slot:gemEl.dataset.slot,itemId:gemEl.dataset.itemId,index:Number(gemEl.dataset.index),el:gemEl};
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
    return flask?{kind:'flask',id,item:flask,from:zone==='flask'?'flask':zone==='shop'?'shop':'bag',el:itemEl}:null;
  }
  const id=itemEl.dataset.dragId,item=findItem(id);
  if(!item)return null;
  const from=zone==='equip'?'equip':zone==='stash'?'stash':zone==='shop'?'shop':zone==='craft-stage'&&Object.values(state.equipment).some(i=>i?.id===id)?'equip':'bag';
  return {kind:'item',id,item,from,center:!!itemEl.dataset.craftCenter,viaEmptySocket:!!socketEl&&!socketEl.dataset.occupiedBy,el:itemEl};
}
document.addEventListener('pointerdown',e=>{
  if(e.button!==undefined&&e.button>0)return;
  if(heldState||Date.now()<pointerLockUntil||e.target.closest?.('.item-menu,.flask-settings-btn'))return;
  const source=dragSource(e.target);if(!source)return;
  // PoE vendor shortcut: Ctrl+left-click (Cmd on Mac) a bag item/flask
  // while the shop is visible on the inventory page sells it, no
  // confirmation — but only on release over the same cell. Pressing
  // merely arms it: dragging away turns into a normal drag, Esc (or
  // releasing the modifier / off the cell) cancels. Shift is
  // stack-splitting in PoE, not selling. Locked pieces are refused by
  // the shop-sell action itself.
  const ctrlSell=shopVisible()&&shopTab==='sell'&&(e.ctrlKey||e.metaKey)
    &&(source.kind==='item'||source.kind==='flask')&&source.from==='bag';
  // Same armed-release shortcut with the equipment stash open on the
  // right: Ctrl+left-click moves bag equipment into the current stash
  // page, and stash equipment back into the current bag page.
  const ctrlTransfer=view==='inventory'&&stashTab==='equipment'
    &&(e.ctrlKey||e.metaKey)&&source.kind==='item'
    &&(source.from==='bag'||source.from==='stash');
  if(ctrlSell||ctrlTransfer)e.preventDefault();
  dragState={...source,startX:e.clientX,startY:e.clientY,active:false,cell:null,hoverTab:null,tabTimer:null,ctrlSell,ctrlTransfer};
});
// 手上物品尺寸按行囊格占格归一（照原版）：不管从纸娃娃槽、铸造
// 中央大图还是行囊格拿起，2×3 就是 2×3 格大小。参照格宽取当前
// 页行囊/仓库格阵实测，没有格阵时 48px。
function referenceCell(){
  const grid=document.querySelector('.poe-grid[data-drop="bag"],.poe-grid[data-drop="stash"]');
  if(grid){const r=grid.getBoundingClientRect();const pitch=(r.width-2*GRID_PAD+GRID_GAP)/12;if(pitch>GRID_GAP)return pitch-GRID_GAP;}
  return 48;
}
// Residual drag marks must never outlive the drag itself: with no
// active drag (hand empty), any .drag-source / dragging body class /
// stray clone left by an interrupted pickup would hide filled
// sockets under Alt, leaving only link bars and the empty socket
// (2026-12-31 user report: dropped gear, Alt only, hand empty).
// Every render and every Alt press re-syncs marks to real drag state.
function syncDragMarks(){
  if(dragState?.active){markDragSource(dragState);return;}
  document.querySelectorAll('.drag-source').forEach(el=>el.classList.remove('drag-source'));
  document.querySelectorAll('.drag-clone').forEach(el=>el.remove());
  document.body.classList.remove('item-dragging','gem-dragging','item-held');
}
function markDragSource(d){
  document.querySelectorAll('.drag-source').forEach(el=>el.classList.remove('drag-source'));
  if(!d?.active)return;
  // 同一件的全部副本（铸造中央+行囊、出售窗+行囊）都隐藏，
  // 手上只有一份；重渲染后重新标记，原位保持为空。
  const sel=d.kind==='gem'?`[data-drag-gem="${CSS.escape(d.id)}"]`
    :d.kind==='flask'?`[data-drag-flask="${CSS.escape(d.id)}"]`
    :d.kind==='map'?`[data-drag-map="${CSS.escape(d.id)}"]`
    :`[data-drag-id="${CSS.escape(d.id)}"]`;
  for(const el of document.querySelectorAll(sel)){
    if(el.classList.contains('drag-clone'))continue; // 克隆本身不能藏
    // 拿宝石只藏宝石本身（孔内宝石盘/仓库砖），孔圈保留为空孔，装备本体与格子保持显示；
    // 拿装备/药剂/地图才藏整格。
    (d.kind==='gem'?el:(el.closest('.grid-cell-wrap')||el)).classList.add('drag-source');
  }
}
function startClone(d,e){
  const rect=d.el.getBoundingClientRect();
  d.clone=d.el.cloneNode(true);
  d.clone.classList.add('drag-clone');
  if(d.kind==='map')d.clone.classList.add('drag-clone-map');
  const {w,h}=d.kind==='gem'||d.kind==='map'?{w:1,h:1}:itemSize(d.item);
  const cell=referenceCell();
  const cloneW=w*cell+(w-1)*GRID_GAP,cloneH=h*cell+(h-1)*GRID_GAP;
  d.clone.style.width=`${cloneW}px`;d.clone.style.height=`${cloneH}px`;
  d.grabX=rect.width?Math.min(Math.max(e.clientX-rect.left,0),rect.width)/rect.width*cloneW:cloneW/2;
  d.grabY=rect.height?Math.min(Math.max(e.clientY-rect.top,0),rect.height)/rect.height*cloneH:cloneH/2;
  document.body.appendChild(d.clone);
  d.active=true;
  markDragSource(d);
  document.body.classList.add('item-dragging');
  if(d.kind==='gem')document.body.classList.add('gem-dragging');
  hideEquipmentTooltip();
}
function refreshMoveSurface(){
  if(view==='inventory'){
    const section=document.querySelector('.wardrobe');
    if(section){section.outerHTML=renderInventory();equipmentHints.sync();syncShopbagTabs();}
  }else if(view==='shop')renderShopPanel();
  else if(view==='craft'){
    const layout=document.querySelector('.craft-layout');
    if(layout)layout.outerHTML=renderCraft();
    equipmentHints.sync();
  }else if(view==='maps')render();
  syncDragMarks();
}
function cancelHeld(){
  const d=heldState||dragState;
  if(d?.held){restoreHeld(state,d.held);d.held=null;scheduleSave();
    if(d.wasStaged){const list=d.kind==='flask'?stagedFlaskIds:stagedItemIds;
      if(!list.includes(d.id))list.push(d.id);}
    if(d.wasCraft)craftId=d.id;}
  endDrag();refreshMoveSurface();
}
function pickUp(d,e){
  if(!d.held){
    d.held=beginHeld(state,d);
    if(!d.held){toast('这件物品已不在原处。',true);dragState=null;return false;}
    if(d.kind==='item')d.item=d.held.item;
    if(d.kind==='flask')d.item=d.held.item;
    if(d.kind==='map')d.item=d.held.item;
    if(d.from==='shop'){const list=d.kind==='flask'?stagedFlaskIds:stagedItemIds;
      const at=list.indexOf(d.id);if(at>=0){list.splice(at,1);d.wasStaged=true;}}
    if(d.center&&craftId===d.id){craftId=null;d.wasCraft=true;}
  }
  heldState=d;dragState=d;
  startClone(d,e);
  document.body.classList.add('item-held');
  refreshMoveSurface();
  updateDrag(e);
  return true;
}
function endHeld(){
  if(!heldState)return;
  const d=heldState;heldState=null;
  document.body.classList.remove('item-held');
  endDrag();refreshMoveSurface();
}
document.addEventListener('click',e=>{
  if(Date.now()<suppressClickUntil){e.preventDefault();e.stopPropagation();}
},true);

// 右键菜单：点击只负责移动，锁定/洗练/出售等入口都在这里（装备首项锁定，无工坊）。
function closeItemMenu(){document.querySelector('.item-menu')?.remove();}
function openItemMenu(source,e){
  closeItemMenu();hideEquipmentTooltip();
  const {kind,id,item,from}=source;
  const btn=(action,label,extra='')=>`<button type="button" data-action="${action}" data-id="${esc(id)}" ${extra}>${label}</button>`;
  let rows='';
  if(kind==='item'){
    rows=btn('protect',item.protected?'解锁':'锁定')
      +(abyssSocketCount(item)?btn('abyss-inspect','深渊孔镶嵌'):'')
      +(from==='equip'?btn('unequip','卸下')
        :btn('equip','装备',`data-slot="${esc(bagTarget(item)||item.slot)}"`)
         +(from==='stash'?btn('stash-take','取出'):btn('stash-put','存入仓库'))
         +(from==='stash'?'':btn('salvage',hasSocketedGems(item)?'出售（先卸宝石）':'出售',item.protected||hasSocketedGems(item)?'disabled':'')));
  }else if(kind==='flask'){
    const slot=(state.flasks||[]).findIndex(x=>x.flask?.id===id);
    rows=btn('flask-inspect','洗练')
      +(slot>=0?btn('flask-settings','设置')+`<button type="button" data-action="flask-unequip" data-id="${slot}">卸下</button>`
        :btn('flask-equip',state.level<flaskRequiresLevel(item)?`装配 · 需 ${flaskRequiresLevel(item)} 级`:'装配',state.level<flaskRequiresLevel(item)?'disabled':'')+btn('protect',item.protected?'解锁':'锁定')
         +btn('salvage','出售',item.protected?'disabled':''));
    if(slot>=0)rows=rows.replace(`data-action="flask-settings" data-id="${esc(id)}"`,`data-action="flask-settings" data-id="${slot}"`);
  }else{
    rows=btn('map-select','地图仪');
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
  if(dragState?.ctrlSell||dragState?.ctrlTransfer)endDrag(); // right-click cancels an armed Ctrl shortcut
  if(heldState){e.preventDefault();cancelHeld();return;}
  const source=dragSource(e.target);
  if(!source||source.kind==='gem')return;
  e.preventDefault();openItemMenu(source,e);
});
document.addEventListener('pointerdown',e=>{
  if(!e.target.closest?.('.item-menu'))closeItemMenu();
},true);
// 触屏长按出物品菜单（右键菜单的触屏等价入口）
let longPressTimer=null;
document.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='touch'||heldState)return;
  const source=dragSource(e.target);
  if(!source||source.kind==='gem')return;
  const x=e.clientX,y=e.clientY;
  longPressTimer=setTimeout(()=>{longPressTimer=null;openItemMenu(source,{clientX:x,clientY:y});},520);
});
for(const type of ['pointerup','pointercancel','pointermove'])
  document.addEventListener(type,()=>{if(longPressTimer){clearTimeout(longPressTimer);longPressTimer=null;}});

function clearDragHints(){
  document.querySelectorAll('.drop-ghost').forEach(el=>el.remove());
  document.querySelectorAll('[data-drop].drop-hover,[data-drop].drop-invalid,.poe-bag.drop-hover').forEach(el=>el.classList.remove('drop-hover','drop-invalid'));
  document.querySelectorAll('.gem-drop-blank').forEach(el=>el.classList.remove('gem-drop-blank'));
  document.querySelectorAll('.page-tab.tab-hover,.craft-panel-tab.tab-hover').forEach(el=>el.classList.remove('tab-hover'));
}
function endDrag(){
  if(!dragState)return;
  if(dragState.held){restoreHeld(state,dragState.held);dragState.held=null;scheduleSave();}
  clearTimeout(dragState.tabTimer);clearDragHints();
  dragState.clone?.remove();
  document.querySelectorAll('.drag-source').forEach(el=>el.classList.remove('drag-source'));
  document.body.classList.remove('item-dragging','gem-dragging','item-held');
  if(heldState===dragState)heldState=null;
  dragState=null;
}
function gridCellAt(grid,e){
  const rect=grid.getBoundingClientRect();
  const cols0=Number(grid.dataset.cols)||12;
  const pitch=(rect.width-2*GRID_PAD+GRID_GAP)/cols0;
  const cell=pitch-GRID_GAP;
  // 占格预览按手上物品左上角对齐格阵（照原版），不是光标所在格：
  // 抓取点在物品中间时预览也正好垫在物品下面。
  const px=e.clientX-(dragState?.grabX||0),py=e.clientY-(dragState?.grabY||0);
  return {
    x:Math.round((px-rect.left+grid.scrollLeft-GRID_PAD)/pitch),
    y:Math.round((py-rect.top+grid.scrollTop-GRID_PAD)/pitch),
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
    const stashTabEl=target?.closest?.('[data-action="stash-tab"]');
    if(stashTabEl&&stashTabEl.dataset.id!==stashTab){
      stashTabEl.classList.add('tab-hover');
      if(d.hoverTab!==stashTabEl){
        clearTimeout(d.tabTimer);d.hoverTab=stashTabEl;
        d.tabTimer=setTimeout(()=>{if(!dragState?.active)return;
          stashTab=stashTabEl.dataset.id;render();},450);
      }
      d.cell={zone:'gem',verdict:{kind:'cancel'},descriptor:{type:'outside'}};
      return;
    }
    if(!stashTabEl&&d.hoverTab?.dataset?.action==='stash-tab'){clearTimeout(d.tabTimer);d.hoverTab=null;}
    let socketEl=target?.closest?.('[data-drop="gem-socket"]');
    // Source socket ring stays visible while held (only its gem disc
    // hides); dropping back on it is putting the gem back (cancel),
    // PoE-style. The rect fallback covers boards re-rendered mid-drag.
    if(!socketEl&&d.from==='socket'&&d.el?.isConnected){
      const r=d.el.getBoundingClientRect();
      if(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom)
        socketEl=d.el;
    }
    // Whole skill-tab panel counts as the warehouse drop: the
    // warehouse section only spans its content, so clicking the
    // blank panel below it must still unsocket (2026-12-31 user
    // report: socketed gem could not be taken out).
    const warehouseEl=!socketEl&&target?.closest?.('[data-drop="gem-warehouse"],.stash-skill-panel,.poe-grid[data-drop="bag"],.poe-grid[data-drop="stash"]');
    const panel=!socketEl&&!warehouseEl&&target?.closest?.('#gem-loadout-panel');
    const descriptor=socketEl?{type:'socket',slot:socketEl.dataset.slot,itemId:socketEl.dataset.itemId,index:Number(socketEl.dataset.index),occupiedBy:socketEl.dataset.occupiedBy||null}
      :warehouseEl?{type:'warehouse'}:panel?{type:'blank'}:{type:'outside'};
    const verdict=resolveGemDrop(d,descriptor);
    if(verdict.kind==='socket')socketEl.classList.add('drop-hover');
    else if(verdict.kind==='unsocket'&&warehouseEl)warehouseEl.classList.add('gem-drop-blank');
    else if(verdict.kind==='unsocket'&&panel)panel.classList.add('gem-drop-blank');
    d.cell={zone:'gem',verdict:{...verdict,occupiedBy:descriptor.occupiedBy||null},descriptor};
    return;
  }
  const target=document.elementFromPoint(e.clientX,e.clientY);
  if(!target)return;
  const arrow=target.closest('[data-action="shopbag-scroll"]');
  if(arrow){
    const strip=document.querySelector(`[data-shopbag-tabs="${arrow.dataset.target}"]`);
    if(strip)strip.scrollLeft+=Number(arrow.dataset.dir||1)*6;
    return;
  }
  const stashTabEl=target.closest('[data-action="stash-tab"]');
  if(stashTabEl&&stashTabEl.dataset.id!==stashTab){
    stashTabEl.classList.add('tab-hover');
    if(d.hoverTab!==stashTabEl){
      clearTimeout(d.tabTimer);d.hoverTab=stashTabEl;
      d.tabTimer=setTimeout(()=>{if(!dragState?.active)return;
        stashTab=stashTabEl.dataset.id;render();},450);
    }
    return;
  }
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
  let zone=target.closest('[data-drop]');
  if(!zone||zone.dataset.drop==='shop'&&d.from==='shop'){
    // 光标不在格阵上但手上物品压着格阵时，预览照样对齐显示。
    const cx=e.clientX-d.grabX+(d.clone?.offsetWidth||0)/2,cy=e.clientY-d.grabY+(d.clone?.offsetHeight||0)/2;
    for(const grid of document.querySelectorAll('.poe-grid[data-drop="bag"],.poe-grid[data-drop="stash"]')){
      const r=grid.getBoundingClientRect();
      if(cx>=r.left&&cx<=r.right&&cy>=r.top&&cy<=r.bottom){zone=grid;break;}
    }
  }
  if(!zone){
    // 中央装备拖到行囊区非格子处也算放回行囊（下台），不要求精确落格。
    const bagArea=d.center&&target.closest('.poe-bag')&&!target.closest('button,input,select,[data-action]');
    if(bagArea){bagArea.classList.add('drop-hover');d.cell={zone:'bag-return',verdict:{kind:'ok'}};}
    return;
  }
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
  const ok=kind==='shop'?(d.kind==='item'||d.kind==='flask')&&(d.from==='bag'||d.from==='shop')
    :kind==='equip'?d.kind==='item'
    :kind==='flask'?d.kind==='flask'
    :kind==='map-device'||kind==='map-bag'?d.kind==='map':kind==='craft-stage'?d.kind==='item':false;
  zone.classList.add(ok?'drop-hover':'drop-invalid');
  d.cell={zone:kind,slot:zone.dataset.slot,verdict:ok?{kind:'ok'}:{kind:'invalid',
    reason:kind==='shop'?'只能从行囊出售，仓库/已装备的先取出或卸下。'
      :kind==='equip'?'这里只能放装备。':kind==='flask'?'这里只能放药剂。'
      :kind.startsWith('map')?'这里只能放地图。':'这里不能放。'}};
}
window.addEventListener('pointermove',e=>{
  const d=dragState;if(!d)return;
  if(!d.active){
    if(Math.hypot(e.clientX-d.startX,e.clientY-d.startY)<7)return;
    d.ctrlSell=false; // dragged away: sale cancelled
    d.ctrlTransfer=false; // dragged away: transfer cancelled
    if(!pickUp(d,{clientX:d.startX,clientY:d.startY}))return;
  }
  e.preventDefault();
  pendingMove={clientX:e.clientX,clientY:e.clientY};
  if(moveFrame)return;
  moveFrame=requestAnimationFrame(()=>{moveFrame=null;
    if(dragState?.active&&pendingMove)updateDrag(pendingMove);});
});
// 互换照原版：被换下的那件回到光标上继续拿着。元素不在当前页
// （跨页交换）时用数据合成克隆源，原位副本照样隐藏。
function pickupSwapped(swap,e){
  endDrag();
  if(!swap?.id)return;
  let source=null;
  if(swap.kind==='gem'){
    const inst=state.gemInstances?.[swap.id];if(!inst)return;
    const el=document.querySelector(`[data-drag-gem="${CSS.escape(swap.id)}"]`);
    source=el?dragSource(el):null;
    if(!source){const b=document.createElement('button');b.className='gem-warehouse-tile';b.dataset.dragGem=swap.id;b.innerHTML=gemIcon(inst.definitionId)||icon('gem');
      source={kind:'gem',id:swap.id,instanceId:swap.id,from:'warehouse',el:b};}
  }else if(swap.kind==='flask'){
    const flask=(state.flaskBag||[]).find(f=>f.id===swap.id)||(state.flasks||[]).find(x=>x.flask?.id===swap.id)?.flask;
    if(!flask)return;
    const el=document.querySelector(`[data-drag-flask="${CSS.escape(swap.id)}"]`);
    source=el?dragSource(el):null;
    if(!source){const t=document.createElement('template');t.innerHTML=flaskBagCell(flask);
      source={kind:'flask',id:swap.id,item:flask,from:'bag',el:t.content.querySelector('button')};}
    source.from=(state.flasks||[]).some(x=>x.flask?.id===swap.id)?'flask':'bag';
  }else{
    const item=findItem(swap.id);if(!item)return;
    const el=document.querySelector(`[data-drag-id="${CSS.escape(swap.id)}"]`);
    source=el?dragSource(el):null;
    if(!source){const t=document.createElement('template');
      t.innerHTML=equipmentItemCellHtml(state,item,{esc,className:'grid-item',attrs:`data-drag-id="${esc(item.id)}" data-hover-item data-id="${esc(item.id)}"`});
      source={kind:'item',id:swap.id,item,from:'bag',el:t.content.firstElementChild};}
    source.from=Object.values(state.equipment).some(i=>i?.id===swap.id)?'equip'
      :(state.stash||[]).some(i=>i.id===swap.id)?'stash':'bag';
    source.center=false;
  }
  if(source)pickUp(source,e);
}
function dropDrag(deferRefresh=false){
  const d=dragState,cell=d.cell;
  if(!cell)return false;
  // Transaction commit: stage held entity only for synchronous action.
  const restoreZones=['craft-stage','map-device','map-bag','shop','bag-return'];
  if(d.held&&restoreZones.includes(cell.zone))restoreHeld(state,d.held);
  else if(d.held)stageHeld(state,d.held);
  const ok=dropDragCommit(d,cell);
  if(ok){d.held=null;pointerLockUntil=Date.now()+150;scheduleSave();if(!deferRefresh&&!d.swapPickup)refreshMoveSurface();}
  else if(d.held){unstageHeld(state,d.held);
    // Commit may have rendered the restored/staged entity (shop rejects
    // locked/socketed after renderShopPanel); unstage removes it from
    // state, so refresh or the card stays as a no-popup phantom.
    refreshMoveSurface();}
  return ok;
}
function dropDragCommit(d,cell){
  if(!cell)return false;
  if(d.kind==='gem'){
    const verdict=cell.verdict;
    if(verdict.kind==='cancel')return false;
    const result=verdict.kind==='socket'
      ?act('gem-socket',{slot:verdict.slot,itemId:verdict.itemId,index:verdict.index,id:d.id},{local:true})
      :d.held?.origin?.type==='socket'?{ok:true,message:'已卸下宝石。'}
      :act('gem-unsocket',{slot:verdict.slot,itemId:verdict.itemId,index:verdict.index},{local:true});
    if(result.ok){clearGemSocketSelection();closeGemPicker();focusGem(null);
      // Warehouse gem onto an occupied socket: displaced gem goes to
      // the cursor (PoE swap). Socket-to-socket swaps in place and
      // the cursor ends empty — never both socketed and held.
      if(verdict.kind==='socket'&&d.from!=='socket'&&verdict.occupiedBy&&verdict.occupiedBy!==d.id)
        d.swapPickup={kind:'gem',id:verdict.occupiedBy};}
    return result.ok;
  }
  if(cell.verdict.kind==='invalid'){toast(cell.verdict.reason||'这里放不下。',true);return false;}
  // 中央装备拖回行囊/仓库即下台：不清 craftId 的话装备还留在台上，
  // 看起来像没拖回来（数据其实已移动）。
  const leaveBench=()=>{if(d.center&&craftId===d.id){craftId=null;repeatCraft=null;pendingCraftDiff=null;lastCraftMarks=null;}};
  // 出售窗件放出窗外成功后退出清单，不能两边都在。
  const unstage=()=>{if(d.from!=='shop')return;
    const list=d.kind==='flask'?stagedFlaskIds:stagedItemIds;
    const at=list.indexOf(d.id);if(at>=0)list.splice(at,1);};
  if(cell.zone==='bag-return'){
    leaveBench();unstage();return true;
  }
  if(cell.zone==='craft-stage'){craftId=d.id;craftGemId=null;repeatCraft=null;pendingCraftDiff=null;unstage();return true;}
  if(cell.zone==='map-device'){
    selectedMapId=d.id;
    $('.selected-map')?.scrollIntoView({block:'start',behavior:'smooth'});
    return true;
  }
  if(cell.zone==='map-bag'){if(selectedMapId===d.id)selectedMapId=null;return true;}
  if(cell.zone==='shop'){
    if(d.item?.protected===true){
      exchangeNotice=`${d.item.name} 已锁定，解锁后才能出售。`;
      toast(exchangeNotice,true);renderShopPanel();return false;
    }
    if(hasSocketedGems(d.item)){
      exchangeNotice=`${d.item.name} 镶有宝石，先卸下宝石才能出售。`;
      toast(exchangeNotice,true);renderShopPanel();return false;
    }
    const list=d.kind==='flask'?stagedFlaskIds:stagedItemIds;
    if(!list.includes(d.id))list.push(d.id);
    exchangeNotice='';return true;
  }
  if(cell.zone==='equip'){
    if(state.equipment[cell.slot]?.id===d.id)return true; // 点回原位放下
    const old=state.equipment[cell.slot];
    const ok=act('equip',{id:d.id,slot:cell.slot},{local:true}).ok;
    if(ok){unstage();if(old)d.swapPickup={kind:'item',id:old.id};}
    return ok;
  }
  if(cell.zone==='flask'){
    const old=state.flasks?.[Number(cell.slot)]?.flask;
    if(old?.id===d.id)return true;
    const ok=act('flask-equip',{id:d.id,slot:Number(cell.slot)},{local:true}).ok;
    if(ok){unstage();if(old)d.swapPickup={kind:'flask',id:old.id};}
    return ok;
  }
  // 落到行囊/仓库格位
  const {x,y,page}=cell.dataPos;
  if(true){
    const conflict=cell.verdict.kind==='swap'?cell.verdict.conflicts?.[0]:null;
    const result=perform(state,'grid-move',{id:d.id,container:cell.zone,x,y,page});
    if(!result.ok||result.message.includes('交换'))toast(result.message,!result.ok);
    if(result.ok){leaveBench();unstage();
      if(conflict&&conflict.id!==d.id)
        d.swapPickup={kind:(state.flaskBag||[]).some(f=>f.id===conflict.id)?'flask':'item',id:conflict.id};}
    return result.ok;
  }
  // 从装备位/药剂位拖入：先卸下入行囊，再按落点移动（可与单件交换）。
  if(d.from==='equip'&&!perform(state,'unequip',{id:d.id}).ok){toast('行囊已满，请先腾出一个位置。',true);return false;}
  if(d.from==='flask'){
    const slot=(state.flasks||[]).findIndex(s=>s.flask?.id===d.id);
    if(slot>=0)perform(state,'flask-unequip',{slot});
  }
  const conflict=cell.verdict.kind==='swap'?cell.verdict.conflicts?.[0]:null;
  const result=perform(state,'grid-move',{id:d.id,container:cell.zone,x,y,page});
  toast(result.ok?`已放入${cell.zone==='bag'?'行囊':'仓库'}。`:result.message,!result.ok);
  if(result.ok){leaveBench();
    if(conflict&&conflict.id!==d.id)
      d.swapPickup={kind:(state.flaskBag||[]).some(f=>f.id===conflict.id)?'flask':'item',id:conflict.id};}
  save();render();
  return result.ok;
}

// Ctrl+左键互转与拖放共用数据层 grid-move：只落当前打开页的首个
// 空位，当前页放不下或容量满时原地不动并提示，不擅自换页。
function ctrlTransferItem(d){
  const container=d.from==='bag'?'stash':'bag';
  const page=(container==='stash'?stashPage:bagPage)-1;
  ensureGridLayout(state);
  const item=findItem(d.id);
  if(!item){toast('这件装备已不在原处。',true);return;}
  const spot=findFreeSpot(state,container,item,{page});
  if(!spot){toast(`${container==='stash'?'仓库':'行囊'}当前页没有足够空位。`,true);return;}
  const result=perform(state,'grid-move',{id:d.id,container,...spot});
  if(!result.ok){toast(result.message,true);return;}
  hideEquipmentTooltip();scheduleSave();refreshMoveSurface();
}

// 手持物品/宝石时点导航与页签照原版切页继续拿着，不当放下处理：
// 左侧主导航、仓库四页签、铸造/商店页签、行囊/仓库分页同口径。
function switchWhileHeld(target,e){
  const nav=target?.closest?.('button[data-view]');
  if(nav&&Object.hasOwn(viewTitles,nav.dataset.view)){
    if(nav.dataset.stashTab)stashTab=nav.dataset.stashTab;
    view=nav.dataset.view;render();window.scrollTo({top:0,behavior:'instant'});
    updateDrag(e);return true;
  }
  const tab=target?.closest?.('[data-action="stash-tab"],[data-action="craft-panel-tab"],[data-action="shop-tab"],[data-action="bag-page"],[data-action="stash-page"]');
  if(!tab)return false;
  const action=tab.dataset.action,id=tab.dataset.id;
  if(action==='stash-tab')stashTab=id;
  else if(action==='craft-panel-tab')craftPanelTab=id;
  else if(action==='shop-tab'){shopTab=id;exchangeNotice='';}
  else if(action==='bag-page')bagPage=Number(id)||1;
  else stashPage=Number(id)||1;
  render();updateDrag(e);return true;
}
window.addEventListener('pointerup',e=>{
  if(e.button!==undefined&&e.button>0)return;
  const d=dragState;if(!d)return;
  if(d.ctrlSell||d.ctrlTransfer){
    dragState=null;suppressClickUntil=Date.now()+250;e.preventDefault();
    const releaseTarget=document.elementFromPoint(e.clientX,e.clientY);
    const onCell=releaseTarget&&(d.el===releaseTarget||d.el.contains(releaseTarget));
    if(onCell&&(e.ctrlKey||e.metaKey)&&d.ctrlSell&&shopVisible()&&shopTab==='sell'){
      toggleStage(d.id,d.kind);
    }else if(onCell&&(e.ctrlKey||e.metaKey)&&d.ctrlTransfer
      &&view==='inventory'&&stashTab==='equipment'){
      ctrlTransferItem(d);
    }
    return;
  }
  // 宝石纯点击照原版：点已镶宝石/选择面板里的宝石 = 拿上光标跟随，
  // 再点孔装入、点仓库/行囊卸下、Esc/右键取消。仓库砖展开与已选孔
  // 直装仍走 click。
  if(d.kind==='gem'&&!d.active){
    if(d.from==='socket'||d.el.dataset.action==='gem-focus'){
      suppressClickUntil=Date.now()+250;e.preventDefault();pickUp(d,e);return;
    }
    dragState=null;return;
  }
  suppressClickUntil=Date.now()+250;
  if(heldState===d){
    // 第二次点击放下：落在页签上先切页继续拿着；落点无效继续拿着，
    // Esc 或右键取消放回原处（数据从未移动，取消无副作用）。
    e.preventDefault();updateDrag(e);
    const heldTarget=document.elementFromPoint(e.clientX,e.clientY);
    const heldArrow=heldTarget?.closest('[data-action="shopbag-scroll"]');
    if(heldArrow){
      const strip=document.querySelector(`[data-shopbag-tabs="${heldArrow.dataset.target}"]`);
      strip?.scrollBy({left:Number(heldArrow.dataset.dir||1)*180,behavior:'smooth'});
      return;
    }
    if(switchWhileHeld(heldTarget,e))return;
    if(d.kind==='gem'&&d.cell?.verdict?.kind==='cancel'&&d.cell.descriptor?.type!=='outside')endHeld();
    else if(d.cell&&dropDrag(true)){const swap=d.swapPickup;if(swap)pickupSwapped(swap,e);else endHeld();}
    else if(!d.cell)toast('放到格子/装备位/出售柜台 · Esc 取消',true);
    return;
  }
  if(d.active){e.preventDefault();updateDrag(e);
    // 拖拽松手落在无效处照原版留在光标上（转点击拿起状态）；
    // 宝石放回原孔/仓库是放下结束，不留手。
    const gemPutBack=d.kind==='gem'&&d.cell?.verdict?.kind==='cancel'&&d.cell.descriptor?.type!=='outside';
    if(d.cell&&dropDrag()){const swap=d.swapPickup;if(swap)pickupSwapped(swap,e);else endDrag();}
    else if(gemPutBack)endDrag();
    else{heldState=d;document.body.classList.add('item-held');updateDrag(e);}
    return;}
  // 拖放统一一套：所有页单击装备/药剂/地图 = 拿起跟随鼠标，铸造不抢
  // 单击——拖到中央位才选为铸造目标（dropDrag craft-stage）。
  e.preventDefault();
  if(d.center&&e.pointerType==='touch'&&equipmentHints.current()!==d.el){
    dragState=null;equipmentHints.showFor(d.el);return;
  }
  // 技能页签触屏点按纸娃娃装备是显孔/藏孔（下方监听），不拿起；拖拽换装照常。
  if(e.pointerType==='touch'&&view==='inventory'&&stashTab==='skills'&&d.el.classList?.contains('gem-doll-item')&&!d.viaEmptySocket){
    dragState=null;return;
  }
  // 触屏无悬停：第一次点按先看属性卡，第二次点同一件才拿起。
  if(e.pointerType==='touch'&&d.el.matches('[data-hover-item],[data-flask-tip]')&&equipmentHints.current()!==d.el){
    dragState=null;equipmentHints.showFor(d.el);return;
  }
  pickUp(d,e);
});
window.addEventListener('pointercancel',()=>{if(!heldState)endDrag();});
window.addEventListener('blur',()=>{if(dragState?.ctrlSell||dragState?.ctrlTransfer)endDrag();});
// Touch has no hover: tapping equipment on the stash skill tab reveals its socket
// board (tap again hides it), then socket buttons take taps directly
// for socket/unsocket. Tapping a socket itself is left to its action.
document.addEventListener('pointerup',e=>{
  if(e.pointerType!=='touch')return;
  if(e.target.closest?.('.gem-socket'))return;
  // Touch tap on any equipment cell reveals its sockets (overlay
  // pages); the skill doll keeps its toggle below.
  const cellEl=e.target.closest?.('[data-hover-item]');
  if(cellEl&&!cellEl.classList.contains('gem-doll-item')){
    for(const el of document.querySelectorAll('.sockets-revealed'))
      if(el!==cellEl)el.classList.remove('sockets-revealed');
    cellEl.classList.add('sockets-revealed');
  }
  if(view!=='inventory'||stashTab!=='skills')return;
  const itemEl=e.target.closest?.('.gem-doll-item');
  if(!itemEl)return;
  const slot=itemEl.dataset.skillSlot;
  touchSocketSlot=touchSocketSlot===slot?null:slot;
  for(const el of document.querySelectorAll('.gem-doll-item'))
    el.classList.toggle('sockets-revealed',el.dataset.skillSlot===touchSocketSlot);
  if(touchSocketSlot)equipmentHints.showFor(itemEl);else hideEquipmentTooltip();
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&(heldState||dragState?.active||dragState?.ctrlSell||dragState?.ctrlTransfer)){
    if(dragState?.ctrlSell||dragState?.ctrlTransfer)suppressClickUntil=Date.now()+250;
    cancelHeld();
  }
  closeItemMenu();
});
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
    const masteryIcon=masteryIconUri(c.pobId,!!current);
    return `<div class="school-row">${masteryIcon?`<img class="school-icon${current?' on':''}" src="${masteryIcon}" alt="" aria-hidden="true">`:''}<div><b>${c.mastery.name}</b><small>${anchor.name}${current?' · '+esc(current.text):' · 未选择'}</small></div><button class="btn small" data-action="school" data-id="${c.group}">${current?'更换':'选择'}</button></div>`;
  });
  openModal('天赋专精','每簇一个 · 分配 1 点 · 更换 1 后悔石',rows.join('')||'<p class="muted">点亮大天赋后出现。</p>');
}
function showSchool(group){
  const cluster=clusterForGroup(group);
  if(!cluster?.mastery||!masteryUnlocked(state,group)){showSchools();return;}
  const current=masteryEffect(state,group);
  const buttons=cluster.mastery.effects.map(e=>`<button class="school-option" ${masterySelectable(e)?'':'disabled'} data-action="school-apply" data-id="${group}" data-effect="${e.effect}"><b>${esc(e.text)}${current?.effect===e.effect?' · 当前':''}</b></button>`).join('');
  openModal(cluster.mastery.name,current?`更换 1 后悔石 · 持有 ${state.currency.regret}`:'分配 1 点',buttons,`<button class="btn" data-action="schools">返回</button>`);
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
  return `<button class="ascendancy-entry entry-row" data-action="show-ascendancy">${icon(asc ? "check" : "crown")}<span>${asc ? asc.name : state.level >= 20 ? "选择升华" : "升华 · Lv.20 解锁"}</span>${icon("chevron")}</button>`;
}
function ascNodeList() {
  if (!state.ascendancy) return "";
  const tree = ascTree(state), allocated = state.ascAllocated || [];
  const start = tree.find(n => n.start);
  const nodes = tree.filter(n => !n.start).map(n => {
    const on = allocated.includes(n.id);
    const reachable = n.connections.some(c => c === start.id || allocated.includes(c));
    const desc = ascLineZh(n.description || "");
    const tip = (n.unsupported || []).map(ascLineZh).join("；");
    const label = ASC_NODE_NAMES_ZH[n.name] || n.name;
    const nodeIcon=talentIconUri(n.id,on);
    const btn=`<button class="asc-node${on ? " on" : ""}${n.notable ? " notable" : ""}" data-action="asc-allocate" data-id="${n.id}" ${!on && !reachable ? `disabled aria-label="${esc(label)}${desc ? `，${esc(desc)}` : ''}"` : tip ? `data-tip="${esc(tip)}"` : `aria-label="${esc(label)}"`}>${nodeIcon?`<img class="asc-node-icon" src="${nodeIcon}" alt="" aria-hidden="true">`:``}<span class="asc-node-text"><strong>${esc(label)}</strong>${desc?`<small>${esc(desc)}</small>`:``}</span></button>`;
    return !on && !reachable && tip ? `<span class="tip-wrap" data-tip="${esc(tip)}">${btn}</span>` : btn;
  }).join("");
  return `<h3>升华天赋 ${allocated.length}/${ascPoints(state)} 点</h3><div class="asc-nodes">${nodes}</div>`;
}
function showAscendancy() {
  const cls = CLASSES.find((c) => c.id === state.classId);
  openModal(`${cls.name} · 升华`, state.ascendancy ? ((state.ascAllocated || []).length ? "退光升华点后可更换 · 每点 5 后悔石 · 20/40/60/80 级各 2 点" : "可更换分支") : state.level >= 20 ? "退光升华点后可更换 · 每点 5 后悔石" : "Lv.20 解锁 · 预览", ascendancyCards(cls) + ascNodeList(), '<button class="btn" data-action="close-modal">返回</button>');
}
function currencyOperation(currency,item,isMap) {
  const target=isMap?'map':'gear';
  if(currency.targets.includes(target)){
    const sample=currency.id==='awakener'&&item?awakeningCandidates(state,item)[0]:null;
    const blocked=item?craftPreflight(state,item,currency.id,isMap,sample?.id)||'':isMap?'先选择一张地图':'先选择一件装备';
    return {action:isMap?'map-craft':'craft',icon:'hammer',blocked,id:item?.id||''};
  }
  if(!isMap&&currency.targets.includes('gem')){
    const gem=craftGemId?state.gemInstances?.[craftGemId]:null;
    if(!gem)return {action:'craft-gem-pick',icon:'gem',note:'点选技能石放中间'};
    if(gem.quality>=20)return {icon:'gem',blocked:'中间技能石品质已满'};
    if(!(state.currency[currency.id]>0))return {icon:'gem',blocked:'通货不足'};
    return {action:'craft-gem-quality',icon:'gem',note:'对中间技能石 +1% 品质'};
  }
  if(!isMap&&currency.targets.includes('flask'))return {icon:'potion',blocked:'在药剂详情中使用'};
  if(!isMap&&currency.targets.includes('account')){
    const blocked=state.currency[currency.id]>0?'':'尚未持有此通货';
    return {action:'currency-use',icon:'spark',blocked,id:''};
  }
  return {icon:'lock',blocked:isMap?'用于装备':currency.targets.includes('map')?'在世界图鉴选地图':'无可用目标'};
}
function currencyOperationText(operation) {
  return operation.blocked||operation.note||'单击使用 · Shift 连用';
}
function currencyDescription(currency,item,isMap) {
  const operation=currencyOperation(currency,item,isMap),operationText=currencyOperationText(operation);
  return `<div class="currency-copy" style="--currency-color:${currencyColors[currency.id]}"><strong>${esc(currency.name)}</strong><p>${esc(currency.description)}</p>${operation.blocked||operation.note?`<small class="currency-operation-note">${esc(operationText)}</small>`:''}</div>`;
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
  return `<button type="button" class="currency-token craft-orb${count>0?'':' empty'}"${precious?' precious':''}${armed?' repeat-armed':''}" style="--currency-color:${currencyColors[currency.id]}" data-action="craft-orb" data-currency-tooltip="${currency.id}" data-currency="${currency.id}" data-id="${esc(item?.id||'')}" data-map="${isMap}" aria-disabled="${!!operation.blocked}" aria-pressed="${!!armed}" aria-label="${esc(currency.name)}，持有 ${count} 枚，${esc(status)}">${currencyIcon(currency.id)||icon(currencyIcons[currency.id]||'gem','currency-icon')}<span class="currency-token-count" data-currency-count="${currency.id}">${count}</span></button>`;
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
// 中央装备位：与胸甲同为 2×3 格，只显示图标（原版式），属性悬停看
// （equipmentHints，不钉住），孔位悬停覆盖在图标上。data-drag-id +
// data-craft-center 让它能点击拿起/拖回行囊，与装备页交互一致。
function craftGemInstance(){return craftGemId?state.gemInstances?.[craftGemId]||null:null;}
function gemDefinition(id){return SKILLS.find(g=>g.id===id)||SUPPORTS.find(g=>g.id===id)||null;}
function showCraftGemPicker(){
  const gems=Object.values(state.gemInstances||{})
    .sort((a,b)=>(gemDefinition(a.definitionId)?.name||'').localeCompare(gemDefinition(b.definitionId)?.name||'','zh')||b.level-a.level||b.quality-a.quality);
  const rows=gems.map(gem=>{
    const def=gemDefinition(gem.definitionId);
    return `<p><button class="btn" style="white-space:normal;overflow-wrap:anywhere;width:100%" data-action="craft-gem-place" data-id="${esc(gem.id)}">${esc(def?.name||gem.definitionId)} · Lv.${gem.level} · 品质 ${gem.quality}%${gem.quality>=20?'（已满）':''}</button></p>`;
  }).join('');
  openModal('把技能石放中间','放好后点宝石匠的棱石提品质',`<div class="guide">${rows||'<p class="muted">没有技能石</p>'}</div>`,
    '<button class="btn" data-action="close-modal">取消</button>');
}
function craftCenterHtml(item) {
  const gem=!item?craftGemInstance():null;
  if(gem){
    const def=gemDefinition(gem.definitionId);
    return `<div class="craft-center-slot craft-center-gem" role="img" aria-label="中间技能石 ${esc(def?.name||'')} 等级 ${gem.level} 品质 ${gem.quality}%" data-tip="${esc(def?.name||'')} · Lv.${gem.level} · 品质 ${gem.quality}% · 点宝石匠的棱石 +1%">
      <span class="craft-center-gem-icon" aria-hidden="true">${gemIcon(gem.definitionId)||icon('gem')}</span>
      <span class="craft-center-gem-name">${esc(def?.name||'技能石')}</span>
      <span class="craft-marks"><span class="craft-mark">Lv.${gem.level}</span><span class="craft-mark">品质 ${gem.quality}%</span></span>
      <button type="button" class="btn small" data-action="craft-gem-clear">取下</button></div>`;
  }
  if(!item)return `<button type="button" class="craft-center-slot craft-stage-empty" data-action="craft-gem-pick" aria-label="从左侧点击装备，或点此把技能石放中间" data-tip="左侧点装备放中间 · 点此把技能石放中间"></button>`;
  const marks=[
    ...new Set((item.influences||[]).map(influenceName)),
    Object.values(item.eldritch||{}).some(Boolean)&&'异能',
    [...(item.prefixes||[]),...(item.suffixes||[])].some(a=>a.fractured)&&'分裂',
    item.corrupted&&'已腐化',item.mirrored&&'镜像',item.protected&&'已锁定',
  ].filter(Boolean);
  const cell=equipmentItemCellHtml(state,item,{esc,className:'grid-item craft-center-item',attrs:`data-drag-id="${esc(item.id)}" data-craft-center="1" data-hover-item data-id="${esc(item.id)}"`,ariaLabel:`${item.name}，悬停看属性，点击拿起拖回行囊`,extra:item.quality?`<small>+${item.quality}%</small>`:''});
  return `<div class="craft-center-slot">${cell}${marks.length?`<span class="craft-marks">${marks.map(mark=>`<span class="craft-mark${mark==='已腐化'?' corrupted':''}">${esc(mark)}</span>`).join('')}</span>`:''}</div>`;
}
function mapCenterHtml(map) {
  if(!map)return `<div class="craft-stage-empty" role="img" aria-label="选择地图加工">${icon('map')}</div>`;
  const rows=map.unidentified?`<div class="roll roll-map"><span>未鉴定 · 物品数量 +30%</span></div>`:map.mods.map(mod=>{
    const definition=MAP_MODS.find(entry=>entry.id===mod.id);
    return definition?`<div class="roll roll-map"><span>${esc(mapRiskText(map,definition,mod.value))}</span></div>`:'';
  }).join('');
  return `<section class="plate ${map.rarity} craft-map-card"><header><div class="relic">${icon('map')}</div><div>
    <div class="gem-chips"><span class="gem-chip">${rarityNames[map.rarity]}</span><span class="gem-chip">品质 ${map.quality}%</span><span class="gem-chip">数量 +${pct(mapBonuses(state,map).quantity)}</span>${map.unidentified?'<span class="gem-chip">未鉴定</span>':''}</div>
    <h3>T${map.tier} · ${esc(map.name)}</h3></div></header>
    <div class="explicit">${rows||'<div class="roll roll-map"><span class="muted">无词缀</span></div>'}</div></section>`;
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
    renderGhost:id=>{
      const scroll={'portal-scroll':'传送卷轴','wisdom-scroll':'知识卷轴'}[id];
      if(scroll)return `<span class="craft-cell-ghost" data-tip="${scroll} · 本作无卷轴" aria-hidden="true">${currencyIcon(id)||icon('scroll')}</span>`;
      const currency=CURRENCIES.find(c=>c.id===id);
      return `<span class="craft-cell-ghost" data-tip="${esc(currency?.name||id)} · 不能加工地图" aria-hidden="true">${currencyIcon(id)||icon(currencyIcons[id]||'gem','currency-icon')}</span>`;
    },
    repeatHtml:armed?`<div class="craft-repeat-chip" role="status">${icon('refresh')}<span>连用中 · ${esc(repeatName)}</span><button type="button" class="craft-repeat-exit" data-action="craft-repeat-exit" aria-label="退出连用">退出</button></div>`:'',
    resultHtml:lastCraftResult?`<p class="craft-result" aria-live="polite">${esc(lastCraftResult)}</p>`:'',
  });
}
function craftOptions(item,isMap=false){return currencyWorkbench(item,isMap);}
// 词缀变化高亮：中央位只剩图标，词缀行从装备卡 HTML 取（只取目标装备
// 那张，不带已装备对比）；变化标记存 lastCraftMarks，下次悬停中央装备时
// equipmentAffixes 把新增/变化行标色。移除的旧词缀不显示（用户定版）。
let lastCraftMarks=null;
function craftRollRows(item) {
  if(!item)return [];
  let html=itemDetail(state,item,bagTarget(item),esc,{}).html;
  const plates=html.split('<section class="plate ');
  if(plates.length>2)html='<section class="plate '+plates.at(-1);
  const tpl=document.createElement('template');tpl.innerHTML=html;
  return [...tpl.content.querySelectorAll('.roll')].map(row=>({
    label:row.querySelector('b')?.textContent.trim()||'',
    text:row.querySelector('span')?.textContent.trim()||row.textContent.trim(),
  }));
}
function captureCraftRows() {
  lastCraftMarks=null;
  return craftRollRows(findItem(craftId));
}
function applyCraftDiff() {
  if(!pendingCraftDiff)return;
  const before=pendingCraftDiff;pendingCraftDiff=null;
  const after=craftRollRows(findItem(craftId));
  const {added,changed}=diffRolls(before,after);
  if(added.length||changed.length)lastCraftMarks={id:craftId,added,changed};
  equipmentHints.refresh();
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
  // 未选装备时三面板只留一句提示语（用户定版 2026-12-29：不要
  // 显示身上装备快选列表），从左侧纸娃娃 / 行囊点选装备。
  const emptyPanel=()=>{
    const meta={bench:['工艺台','hammer','选一件未腐化魔法 / 稀有装备，配方按部位列出'],
      unveil:['揭露','eye','选一件带隐匿词缀的装备，三选一揭露'],
      corruption:['腐化','flame','选一件稀有 / 传奇装备，双重腐化 2 崇高石开启']}[craftPanelTab];
    return `<section class="panel bench-panel craft-panel-empty">${icon(meta[1])}
      <strong>${meta[0]}</strong><p>${meta[2]}</p></section>`;
  };
  const panel=!item?emptyPanel()
    :craftPanelTab==='bench'?benchView(state,item,esc)
    :craftPanelTab==='unveil'?unveilView(state,item,esc)
    :corruptionView(state,item,esc);
  // 切换标签在台面上方（2026-12-30 拍板）：切换即换台面，不再
  // 通货台下堆面板；非通货台面带中央装备位（官方工艺台式）。
  const benchStage=`<section class="craft-bench-stage craft-bench-${craftPanelTab}" aria-label="工艺台面">
      <div class="craft-bench-pedestal"><div class="craft-stage-center" data-drop="craft-stage">${craftCenterHtml(item)}</div>
      <span class="craft-bench-itemname">${item?esc(item.name):'未选装备'}</span></div>
      <div class="craft-bench-body">${panel}</div></section>`;
  const right=`${craftPanelTabs(craftPanelTab)}${benchStage}`;
  return `<div class="craft-layout"><div class="craft-left">${left}</div><div class="craft-right">${right}</div></div>`;
}
function mapRiskList(map){
  const risks=map.mods.map(mod=>{const definition=MAP_MODS.find(entry=>entry.id===mod.id);return definition?`<li><b>${esc(definition.name)}</b> ${esc(mapRiskText(map,definition,mod.value))}</li>`:'';}).filter(Boolean);
  if(map.corrupted)risks.push('<li class="map-corrupted">已腐化</li>');
  return `<ul class="map-mods">${risks.join('')||'<li class="muted">无词缀</li>'}</ul>`;
}
function renderMaps(){
  const active=state.activeMap,map=state.maps.find(m=>m.id===selectedMapId),complete=state.mapCompletions.filter(Boolean).length;
  const currentZone=active||state.expedition.run||state.riftTier?null:state.zoneId;
  return `${routeTools(state,icon,true)}${riftControls(state)}<div class="quick-note experience-note" id="experience-range"><span>Lv.${state.level} · 满额 Lv.${Math.max(1,state.level-experienceSafeRange(state.level))}–${Math.min(100,state.level+experienceSafeRange(state.level))}</span>${hint('击败奇塔弗解锁 T1–T16；T1 随入场等级 +3，最高 68 级。40 次遭遇，6 道传送门。完成返还同阶，18% 额外高一阶。等级差过大会双向衰减经验。', '地图规则')}</div><details class="panel campaign-panel" ${active||state.expedition.run||state.riftTier?'':'open'}><summary>剧情路线</summary>${campaignMapHtml({zones:ZONES,currentZone,highestZone:state.highestZone,bosses:state.bosses,viewAct:campaignAct,busy:!!(active||state.expedition.run)})}${(()=>{const banditOpen=state.bosses[ACT_FINAL_ZONES[1]]>0;
const bIcon={alira:'spark',kraityn:'wind',oak:'heart',killAll:'swords'};
const godOpen=g=>{const z=ZONES.findIndex(x=>x.act===g.unlock.act&&x.en===g.unlock.areaEn);return z>=0&&state.bosses[z]>0;};
const unmodeled=t=>PANTHEON_UNMODELED_TEXTS?.includes(t)?`${t}（未生效）`:t;
const godChip=(g,tier,sel)=>{const open=godOpen(g),up=g.upgrades.filter(u=>(state.pantheonUpgrades||[]).includes(u.id)).length;
const tip=open?[...g.base.map(e=>unmodeled(e.text)),...g.upgrades.map(u=>{const got=(state.pantheonUpgrades||[]).includes(u.id);return `${got?'✓ 已捕获':'○ 捕获目标'}：${u.map} · ${u.boss} — ${u.effects.map(e=>unmodeled(e.text)).join('；')}`;})].join('\n'):`击败第${g.unlock.act}章「${g.unlock.area}」的${g.unlock.boss}解锁`;
return `<button class="choice-chip reward-chip${open?'':' locked'}${sel===g.id?' selected':''}" data-action="pantheon" data-tier="${tier}" data-id="${g.id}" aria-pressed="${sel===g.id}" ${open?'':'aria-disabled="true"'} data-tip="${esc(tip)}">${icon(open?'sun':'lock')}<strong>${g.name}</strong><small>${'●'.repeat(up)}${'○'.repeat(g.upgrades.length-up)}</small></button>`;};
const group=(title,ic,claimable,grid)=>`<div class="reward-group"><h4 class="reward-group-title">${icon(ic)}${title}${claimable?'<span class="reward-claimable">可领</span>':''}</h4>${grid}</div>`;
const banditClaim=banditOpen&&!state.bandit;
const majorClaim=PANTHEON_MAJOR.some(g=>godOpen(g))&&!state.pantheonMajor;
const minorClaim=PANTHEON_MINOR.some(g=>godOpen(g))&&!state.pantheonMinor;
const labChips=LABYRINTH_TIERS.map((x,i)=>{const done=(state.labyrinths||[]).includes(x.id),prev=i===0||(state.labyrinths||[]).includes(LABYRINTH_TIERS[i-1].id),need={normal:3,cruel:7,merciless:10,eternal:10}[x.id],open=prev&&state.bosses[ACT_FINAL_ZONES[need-1]]>0;
const ready=open&&!done?labyrinthReady(state,x):null;
const tip=done?'已完成 · +2 升华点':!prev?'先完成'+LABYRINTH_TIERS[i-1].name:!(state.bosses[ACT_FINAL_ZONES[need-1]]>0)?'打通第'+need+'章后开启':ready.ready?`打得过（预计击杀 ${ready.killSeconds} 秒）· +2 升华点`:`还打不过：预计击杀 ${ready.killSeconds} 秒、首领单次击中约 ${ready.hit}`;
return {done,open,ready:!!ready?.ready,html:`<button class="choice-chip reward-chip${done?' done':open?'':' locked'}${ready?.ready?' claimable':''}" data-action="labyrinth" data-id="${x.id}" aria-pressed="${done}" ${done?'disabled':open?'':'aria-disabled="true"'} data-tip="${esc(tip)}">${icon(done?'check':open?'trophy':'lock')}<strong>${x.name}</strong><small>Lv.${x.areaLevel}${ready?(ready.ready?' · 可打':' · 打不过'):''}</small></button>`};});
return `<section class="reward-section" aria-label="剧情奖励"><h3 class="reward-title">${icon('trophy')}剧情奖励</h3>`
+group('盗贼奖励','swords',banditClaim,`<div class="choice-grid" aria-label="盗贼">${BANDIT_REWARDS.map(b=>`<button class="choice-chip reward-chip${banditOpen?'':' locked'}${state.bandit===b.id?' selected':''}" data-action="bandit" data-id="${b.id}" aria-pressed="${state.bandit===b.id}" ${banditOpen?'':'aria-disabled="true"'} data-tip="${esc(banditOpen?b.lines.join('\n'):'打通第二章后选择')}">${icon(banditOpen?bIcon[b.id]:'lock')}<strong>${b.name}</strong></button>`).join('')}</div>`)
+group('万神殿 · 大神','sun',majorClaim,`<div class="choice-grid" aria-label="万神殿大神">${PANTHEON_MAJOR.map(g=>godChip(g,'major',state.pantheonMajor)).join('')}</div>`)
+group('万神殿 · 小神','moon',minorClaim,`<div class="choice-grid" aria-label="万神殿小神">${PANTHEON_MINOR.map(g=>godChip(g,'minor',state.pantheonMinor)).join('')}</div>`)
+group('升华试炼','trophy',labChips.some(c=>c.ready),`<div class="choice-grid" aria-label="升华试炼">${labChips.map(c=>c.html).join('')}</div>`)
+`</section>`;})()}</details><section class="panel atlas-panel" data-drop="map-device"><div class="panel-head"><h2 class="panel-title">${icon('compass')}异界地图仪</h2>${state.bosses[FINAL_ZONE]?'':'<span class="badge">击败奇塔弗解锁</span>'}</div><div class="atlas-body">${active?`<div class="map-active"><h3 class="gold">T${active.item.tier} · ${esc(active.item.name)}</h3><p><b data-map-kills>${active.kills}</b>/40 遭遇 · <b data-map-portals>${active.portals}</b>/6 传送门 · 物品数量 +${pct(mapBonuses(state).quantity)}</p>${mapRiskList(active.item)}<div class="bench-actions"><button class="btn small primary" data-view="explore">战斗</button><button class="btn small" data-action="map-abandon">放弃</button></div></div>`:'<p class="muted">拖地图到此加工 / 开启</p>'}<div class="toolbar"><label class="switch-label"><input type="checkbox" data-setting="autoMaps" ${state.autoMaps?'checked':''}>自动续图</label><button class="btn small" data-action="map-buy" ${state.bosses[FINAL_ZONE]&&state.currency.chaos>=3?'':'disabled'}>购买 T1 · 3 混沌石</button></div><div class="atlas-progress"><span>首通 ${complete}/16</span></div><div class="atlas-track">${state.mapCompletions.map((done,i)=>`<span class="${done?'done':''}">T${i+1}${done?' ✓':''}</span>`).join('')}</div></div></section>${leagueViewHtml({...state.league,...(state.leagueUi||{}),league:state.league,eldritch:state.eldritch,altar:state.leagueUi?.altar,altarRun:state.leagueUi?.altarRun,ritual:state.leagueUi?.ritual,ultimatum:state.leagueUi?.ultimatum,disabledEncounters:state.league?.disabledEncounters||[],level:ZONES[state.zoneId]?.level||state.level})}<div class="toolbar craft-inventory-heading"><h2>地图仓库</h2><span class="muted">${state.maps.length}/48</span></div>${map?`<section class="panel selected-map"><div class="panel-head"><h3 class="gold">T${map.tier} · ${esc(map.name)}</h3><button class="btn primary small" data-action="map-start" data-id="${esc(map.id)}" ${active||state.expedition.run||!state.equipment.weapon?'disabled':''}>消耗并开启</button></div><div class="atlas-body"><p class="experience-note" data-selected-map-xp>${experienceDescription(map)}</p>${craftOptions(map,true)}</div></section>`:''}<div class="map-inventory" data-drop="map-bag">${state.maps.map(m=>`<button class="map-card ${m.rarity} ${selectedMapId===m.id?'selected':''}" data-action="map-select" data-drag-map="${esc(m.id)}" data-id="${esc(m.id)}" aria-pressed="${selectedMapId===m.id}">${icon('map')}<span><strong>T${m.tier} · ${esc(m.name)}</strong><small>Lv.${experienceRewards(state,m).areaLevel} · 品质 ${m.quality}% · ${m.mods.length} 词缀</small><small data-map-xp="${esc(m.id)}">经验 ${pct(experienceRewards(state,m).multiplier)} · 普通怪 ${experienceRewards(state,m).normal}</small></span><b>+${pct(mapBonuses(state,m).quantity)}</b></button>`).join('')||'<div class="empty-state">无地图</div>'}</div>`;
}

function renderJournal(){return `<div class="session-stats">${[[state.kills,'击败敌人'],[state.bossKills,'击败首领'],[state.deaths,'营火复苏'],[duration(state.elapsed),'累计冒险']].map(([val,label])=>`<div class="session-stat"${typeof val==='number'?` data-tip="${label} ${num(val)}"`:''}><strong>${typeof val==='number'?compact(val):val}</strong><span>${label}</span></div>`).join('')}</div><article class="panel"><div class="journal-body">${logLines()}</div></article>`;}
function renderSettings(panelStats){return `<div class="settings-page"><div class="notice">${icon('check')}自动保存 · 离线 ≤8 小时 · 暂停不结算</div><section class="panel"><div class="settings-row"><span class="settings-row-icon">${icon('compass')}</span><div><strong>自动推进</strong></div><label class="switch-label"><input type="checkbox" data-setting="autoAdvance" ${state.autoAdvance?'checked':''}><span class="sr-only">自动推进</span></label></div><div class="settings-row"><span class="settings-row-icon">${icon('swords')}</span><div><strong>伤害数字</strong><p>${{independent:'每次伤害独立飘一个数字',merged:'同拍伤害合成一个数字',hidden:'不显示数字'}[state.damageFloatMode||'independent']}</p></div><div class="damage-mode-group" role="group" aria-label="伤害数字">${[['independent','独立'],['merged','合并'],['hidden','不显示']].map(([mode,label])=>`<button type="button" class="filter-btn" data-action="damage-float-mode" data-mode="${mode}" aria-pressed="${(state.damageFloatMode||'independent')===mode}">${label}</button>`).join('')}</div></div><div class="settings-row"><span class="settings-row-icon">${icon('gem')}</span><div><strong>地雷连锁引爆</strong></div>${mineThresholdControl('settings-mine-threshold',true,panelStats)}</div><div class="settings-row"><span class="settings-row-icon">${icon('eye')}</span><div><strong>掉落过滤器</strong><p>${esc(filterReportText())}</p></div><button class="btn small" data-action="loot-filter-open">${icon('eye')}${state.lootFilter?.enabled?'管理':'导入'}</button></div><div class="settings-row"><span class="settings-row-icon">${icon('scroll')}</span><div><strong>角色名称</strong></div><button class="btn small" data-action="rename-character">改名</button></div><div class="settings-row"><span class="settings-row-icon">${icon('download')}</span><div><strong>导出存档</strong></div><button class="btn small" data-action="export">${icon('download')}导出</button></div><div class="settings-row"><span class="settings-row-icon">${icon('upload')}</span><div><strong>导入存档</strong><p>v${VERSION} · 替换当前角色</p></div><button class="btn small" data-action="import">${icon('upload')}导入</button><input type="file" id="import-file" accept=".json,application/json" hidden></div><div class="settings-row"><span class="settings-row-icon">${icon('swords')}</span><div><strong>数值法则</strong></div><button class="btn small" data-view="balance">查看 ${icon('outward')}</button></div><div class="settings-row"><span class="settings-row-icon">${icon('book')}</span><div><strong>游戏指南</strong></div><button class="btn small" data-action="help">${icon('book')}阅读</button></div><div class="settings-row"><span class="settings-row-icon">${icon('helmet')}</span><div><strong>角色列表</strong></div><button class="btn small" data-action="character-list">切换</button></div><div class="settings-row"><span class="settings-row-icon">${icon('refresh')}</span><div><strong>重置角色</strong><p>仅当前角色 · 先备份</p></div><button class="btn small" data-action="reset-dialog">${icon('refresh')}重启</button></div></section>`;}
function renderBalance(stats=getStats(state)){const monster=monsterStats(currentArea(state),false,state.activeMap?0:state.riftTier),mods=mapBonuses(state);monster.maxHp=Math.round(monster.maxHp*mods.hp);return `<section class="panel"><div class="panel-head"><h2 class="panel-title">${icon('swords')}战斗推演</h2><span class="badge">Lv.${state.level}</span></div><div class="balance-content">${[['单次基础伤害',num(stats.damage)],['DPS（含暴击）',num(stats.dps)],['技能施放间隔',`${stats.interval.toFixed(2)} 秒`],['暴击倍率',`${stats.critMulti.toFixed(2)} 倍`],['护甲物理减伤',pct(stats.reduction)],['元素抗性',`${pct(stats.fireResistance)} / 上限 ${pct(stats.resistCap+(stats.maxFireResistance||0))}`],['闪避率',`${pct(stats.evasion)} / 上限 95%`],['每秒再生',num(stats.regen)],['结界',num(stats.ward)],['能量护盾上限',num(stats.barrierMax)],['普通遭遇抢先量',`${stats.packLead.toFixed(3)} 秒`],['物品数量 IIQ',`${pct(stats.itemQuantity||0)} → 有效 ${pct(diminishedBonus(stats.itemQuantity||0))}`],['物品稀有度 IIR',`${pct(stats.itemRarity||0)} → 有效 ${pct(diminishedBonus(stats.itemRarity||0))}`],['本区普通怪生命',num(monster.maxHp)],['本区普通怪耗时',stats.dps?`${(monster.maxHp/stats.dps).toFixed(1)} 秒`:'无有效直击']].map(([key,val])=>`<div class="stat-chip"><span>${key}</span><b>${val}</b></div>`).join('')}</div></section><details class="guide" style="margin-block-start:20px"><summary>规则说明</summary><h3>伤害与防御</h3><p>所有职业、装备与天赋的同类百分比先相加，再计算乘区。伤害、攻击速度、暴击为独立乘区。技能共享属性，并受武器、辅助和机制天赋影响。参考DPS对当前区域普通怪过护甲/抗性减伤，包含固有连击、辅助重复、双倍、周期增幅、暴击期望与陷阱/地雷/图腾部署数量和冷却速率，不计持续伤害；首领抗性更高、实际 DPS 更低，实际效果以战斗为准。</p><div class="formula">DPS = 单次基础伤害 × 技能倍率 × 技能等级 × 辅助伤害<br>　　÷ 实际技能间隔 × 辅助重复 × 命中几率<br>　　× [1 + 有效暴击率 × (暴击倍率 − 1)]（攻击暴击过确认掷骰，有效暴击率 = 暴击率 × 命中率）<br>护甲减伤 = 护甲 ÷ (护甲 + 5 × 物理击中伤害)，与额外物理减免相加</div><p>敌人基础伤害为物理，元素/混沌部分来自怪物词缀的转换与附加、地图词缀的附加伤害。怪物数值按 3.19 原版：生命/伤害/护甲/闪避/命中查等级表，暴击率 5%、暴击倍率 130%。</p><p>普通遭遇中，移动速度、照明范围、匹配技能的投射物速度、额外箭矢、额外投射物和范围可让首击提前。每场最多提前半个技能间隔且最多 0.5 秒，零头累计至下次。首领和木桩按单体结算。</p><h3>装备与成长</h3><p>基底属性与隐式词缀按装备基底决定；可能没有隐式词缀，也可能包含多项属性，数值不随物等放大。魔法装备最多 1 前缀与 1 后缀，稀有装备最多 3 前缀与 3 后缀，同组词缀不会重复。基底标签、物等、势力与工艺来源共同决定可选阶级和生成权重。每条词缀在对应阶级的范围内取值，复合词缀逐项掷值、只占一个位置。详情标有「未结算」的效果仅保留说明。异界地图掉落稀有装备时，塑界者和裂界者各有 5% 机会出现，基底与物等须有对应的可用词缀。</p><p>剧情每 20 次遭遇挑战首领，远征每 10 次，异界地图为第 40 次。每场遭遇是一群怪：普通/魔法整群共享血池，稀有怪先打主怪、范围伤害清随从，首领单体。每个成员独立判定装备（基础 2%）与通货，清群越快掉落越快；经验与击杀触发按场结算。玩家数量/稀有度先递减（100%→有效 67%），再与怪物固有加成（魔法 +60%、稀有主怪数量 +220%/稀有 +180%、首领 +400%/+300%）和地图加成乘算，数量倍率换算成判定次数。传奇占装备份额基础 2.8% 并随稀有倍率上升，抽中传奇后按社区档位份额抽档（T5 54.3%、T4 34%、T3 10.9%、T2 0.8%、T1 0.036%、T0 0.005%），刷图约 10 分钟一件 T5。首领每次判定 4%、数量倍率约 5 次判定，传奇约 2% 一场；每第三个首领若掉装备至少稀有。自动出售全走 PoE 过滤器（Hide 拾取后自动卖，Show 保留，T2 以上默认保护）。剧情首领解锁下一区域。区域与人物的等级差在 3 + floor(人物等级/16) 内获得满额经验；超出部分按原版公式 ((等级+5)/(等级+5+超出等级差^2.5))^1.5 衰减（70 级以上区域按有效怪物等级，95 级以上另有原版额外惩罚），最低为基础经验的 1%。远距离越级也会衰减。整数结算可为 0，不保证每杀至少 1 点；主技能和辅助同步受影响，掉率不受影响。</p><h3>技能、通货与地图</h3><p>每个主技能与辅助独立训练至 20 级，装备加成后有效等级最高 40 级。普通主技能每级训练增加 1.8% 伤害，装备等级加成按技能成长表换算。升至下一级需 250 × 2^(当前等级−1) 经验；所有镶嵌宝石同额获得人物击杀经验，每个宝石每一级所需经验完全相同，无辅助惩罚。</p><p>崇高石区域等级 35 起基础每杀 0.002%，神圣石等级 50 起 0.001%；两者与剥离石只能掉落。神圣石重掷当前阶级的显式词缀或传奇可变数值。祝福石重掷可变基底隐式。腐化隐式与异能隐式会替换原有基底隐式。</p><p>世界图鉴列出 138 个剧情区。奇塔弗解锁 T1–T16 地图、品质与最多 6 条风险词缀。每张消耗后进行 40 次遭遇，6 次死亡关闭；完成返还同阶普通地图，18% 几率额外获得更高一阶。地图可用通货洗练词缀与品质。</p><h3>平衡的边界</h3><p>规则与离线收益使用同一战斗引擎。20 级后经验需求逐步加速增长；角色上限 100，物等上限 100，技能训练上限 20，地图最高 T16，裂隙上限 30。随游戏附带可复现的长期模拟与平衡报告；随机装备与自由天赋的所有组合无法穷举，后期仍需要实际游玩数据持续调校。</p></details>`;}

function updateHeader(stats){
  if(!state||!$('#top-chaos'))return;
  for(const id of ['chaos','exalt','divine'])$('#top-'+id).textContent=compact(state.currency[id]||0);
  const points=passivePoints(state);$('#top-points').textContent=num(points);
  const xpFill=$('#top-xp-fill'),xpNeed=xpForLevel(state.level);
  if(xpFill){xpFill.style.inlineSize=(state.level>=100?100:Math.min(100,state.xp/xpNeed*100))+'%';
    $('#top-xp').dataset.tip=state.level>=100?`Lv.100 · 已满级`:`经验 ${num(Math.floor(state.xp))} / ${num(xpNeed)} · Lv.${state.level}`;}const nav=$('#nav-points');if(nav)nav.textContent=points||'';const railLv=$('#rail-level');if(railLv)railLv.textContent=state.level;
  stats??=getStats(state);
  const bars=[['life',state.playerHp,stats.maxHp],['mana',state.mana,stats.manaCap],['shield',state.barrier,stats.barrierMax]];
  for(const [id,cur,max] of bars){const el=$('#top-'+id),fill=$('#top-'+id+'-fill');if(!el)continue;
    el.textContent=num(Math.ceil(Math.max(0,cur)))+'/'+num(Math.floor(Math.max(0,max)));
    el.parentElement.classList.toggle('low',id==='life'&&max>0&&cur/max<0.35);
    if(fill)fill.style.inlineSize=(max>0?Math.min(100,Math.max(0,cur/max*100)):0)+'%';
    el.parentElement.hidden=id==='shield'&&!(max>0);}
}
let seenLevel=state?.level,seenKills=state?.kills,seenZone=state?.zoneId,seenMap=state?.activeMap?.item.id,seenGemLevels=state?Object.values(state.gems).map(g=>g.level).join(','):'',seenHighestZone=state?.highestZone,seenFinalBoss=state?.bosses?.[FINAL_ZONE]||0;
function updateFortificationStatus(){
  const stats=$('#character-content .character-panel');if(!stats||!state)return;
  let row=$('#fortification-status');
  if(!row){row=document.createElement('div');row.id='fortification-status';row.className='stat-row';row.innerHTML='<span>护体</span><strong></strong>';stats.append(row);}
  row.hidden=state.fortifyStacks===0;
  row.querySelector('strong').textContent=`${state.fortifyStacks}层 · ${state.fortifyTimer.toFixed(1)}秒`;
}
function updateLive(){
  if(!state)return;
  const stats=getStats(state);updateHeader(stats);updateFortificationStatus();
  if($('#strategy-panel')?.open){
    const el=$('#strategy-log'),html=strategyLog(state,esc);if(el.innerHTML!==html)el.innerHTML=html;
  }
  if($('#life-report')?.open){
    const el=$('#life-values'),next=document.createElement('div');next.innerHTML=survivalReportView(survivalReport(state,stats),esc,defenseView(state,stats)+damageView(stats));
    const html=next.querySelector('#life-values').innerHTML;if(el.innerHTML!==html){const defenseOpen=$('#defense-panel')?.open,damageOpen=$('#damage-paths')?.open;el.innerHTML=html;if(defenseOpen)$('#defense-panel').open=true;if(damageOpen)$('#damage-paths').open=true;}
  }
  const mana=$('#mana-readout');if(mana)mana.textContent=manaReadout(stats);
  const fortifyStatus=$('#fortification-status');
  if(fortifyStatus){fortifyStatus.hidden=state.fortifyStacks===0;fortifyStatus.querySelector('strong').textContent=`${state.fortifyStacks}层 · ${state.fortifyTimer.toFixed(1)}秒`;}
  const impale=$('#impale-status');if(impale)impale.textContent=impaleText(state,stats);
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
    if(['explore','maps'].includes(view)||(view==='inventory'&&stashTab==='skills'))render();else renderCharacter();
    if(routeChanged){save();if($('#modal[open] .expedition-view')||$('#modal[open] [data-action="abandon-expedition"]'))showPanel(expeditionView(state));}
  }
  if($('#modal[open] [data-expedition-kills]'))$('[data-expedition-kills]').textContent=state.expedition.run?.kills??0;
  const signature=bagSignature(),bagChanged=signature!==seenBagSignature;
  seenBagSignature=signature;
  if(bagChanged&&(view==='inventory'||view==='craft'))syncInventory();
  
  seenBossKills=state.bossKills;
  seenRunning=state.running;
  const gemLayout=socketInfo(state);
  document.querySelectorAll('[data-gem-level]').forEach(el=>el.textContent=effectiveGemLevel(state,el.dataset.gemLevel,stats,gemLayout));
  if(view==='inventory'&&stashTab==='skills'&&seenKills!==state.kills)equipmentHints.refresh();
  document.querySelectorAll('[data-map-kills]').forEach(el=>el.textContent=state.activeMap?.kills||0);
  document.querySelectorAll('[data-map-portals]').forEach(el=>el.textContent=state.activeMap?.portals||0);
  syncCharacterBars(state,stats);
  document.querySelectorAll('[data-character-attribute]').forEach(el=>{el.textContent=num(stats[el.dataset.characterAttribute]);});
  if(seenLevel!==state.level){
    const ascendancyUnlocked=seenLevel<20&&state.level>=20;seenLevel=state.level;renderCharacter();
    if(view==='inventory')for(const card of document.querySelectorAll('.loot[data-level]')){
      if(Number(card.dataset.level)<=state.level){card.querySelector('em')?.remove();card.removeAttribute('data-level');}
    }
    if(['tree','maps','explore'].includes(view)||(view==='inventory'&&stashTab==='skills'))render();
    if(ascendancyUnlocked&&$('#modal[open] .ascendancy-grid'))showAscendancy();
  }
  if(seenZone!==state.zoneId){seenZone=state.zoneId;if(['explore','maps'].includes(view))render();else renderCharacter();}
  if(seenHighestZone!==state.highestZone||!!seenFinalBoss!==!!state.bosses[FINAL_ZONE]){const zoneUnlocked=Number.isFinite(seenHighestZone)&&state.highestZone>seenHighestZone,atlasUnlocked=Number.isFinite(seenFinalBoss)&&seenFinalBoss===0&&(state.bosses?.[FINAL_ZONE]||0)>0;seenHighestZone=state.highestZone;seenFinalBoss=state.bosses?.[FINAL_ZONE]||0;if(zoneUnlocked)toast(`已解锁${ZONES[state.highestZone].name}`);else if(atlasUnlocked)toast('异界地图仪已解锁，可前往世界图鉴。');if(view==='maps'||view==='explore')render();}
  if(view==='explore'){
    syncField(state,stats,{icon,enemyStatuses});
    if(historyChanged)$('#combat-log').innerHTML=logLines(3);
    if(seenKills!==state.kills||deathsChanged){
      const list=$('#recent-loot'),next=recentLoot();if(list.innerHTML!==next){list.innerHTML=next;equipmentHints.sync();}
    }
  }
  syncCurrencyWorkbench();
  if(historyChanged&&view==='journal'){const jb=$('.journal-body');if(jb){jb.innerHTML=logLines();const st=document.querySelectorAll('.session-stat strong');[state.kills,state.bossKills,state.deaths].forEach((v,i)=>{if(st[i])st[i].textContent=compact(v);});}else $('#main-content').innerHTML=renderJournal();}
  if(view==='inventory'&&seenKills!==state.kills&&$('#drop-readout'))$('#drop-readout').textContent=dropReadout(stats);
  seenKills=state.kills;
}
function toast(message,error=false){clearTimeout(toastTimer);const el=$('#toast');el.textContent=message;el.className=`visible ${error?'error':''}`;el.setAttribute('aria-live',error?'assertive':'polite');try{if(el.showPopover&&!el.matches(':popover-open'))el.showPopover();}catch{}toastTimer=setTimeout(()=>{el.className='';try{el.hidePopover?.();}catch{}},error?5500:3500);}
let saveError='',saveTimer=null,saveQueued=false;
function scheduleSave(){saveQueued=true;clearTimeout(saveTimer);
  saveTimer=setTimeout(()=>{saveTimer=null;if(saveQueued&&!heldState){saveQueued=false;save();}},350);}
function flushSave(){clearTimeout(saveTimer);saveTimer=null;saveQueued=false;return save();}
function save(show=false,candidate=state){
  if(candidate===state&&heldState?.held&&!show){scheduleSave();return true;}
  if(candidate===state&&heldState?.held&&show)cancelHeld();
  const repaired=candidate===state?repairDuplicateEntities(state):0;
  if(formal||candidate?.sandbox){if(show)toast('沙盒不写入正式角色。');return false;}
  if(!state)return true;
  lastSave=Date.now();
  try{
    characterStore.save(activeCharacterId,candidate);saveError='';
    // Dedupe removed entities from state; reconcile the bag DOM now or
    // the deleted copy stays as a phantom card with no hover popup.
    if(repaired>0)syncInventory();
    $('#save-error')?.remove();
    if($('#save-status')){$('#save-status').textContent='已保存';$('#save-status').parentElement.dataset.tip='已保存';}
    if(show)toast('旅途已保存。');return true;
  }catch(error){
    const reason=error.name==='QuotaExceededError'?'浏览器空间不足':error.message||'浏览器无法保存';
    const text=error.code==='CHARACTER_CONFLICT'?reason:`未保存：${reason}。请导出备份。`;
    if(show||text!==saveError||candidate!==state)toast(text,true);
    saveError=text;
    if($('#save-status')){$('#save-status').textContent='未保存';$('#save-status').parentElement.dataset.tip='未保存';}
    $('#save-error')?.remove();
    $('#page-heading')?.insertAdjacentHTML('beforebegin',`<div id="save-error" class="notice" role="alert">${esc(text)} <button class="btn small" data-action="export">导出</button></div>`);
    if($('#modal').open&&candidate!==state){
      $('#import-error')?.remove();$('.modal-actions')?.insertAdjacentHTML('beforebegin',`<p id="import-error" class="red" role="alert">导入未生效。${esc(text)}</p>`);
    }
    return false;
  }
}
function openModal(title,subtitle,body,actions=''){bagSettingsOpen=false;document.body.classList.remove('show-sockets');hideEquipmentTooltip();const m=$('#modal');$('#modal-content').innerHTML=`<div class="modal-head"><div><h2 id="modal-title">${title}</h2>${subtitle?`<p>${subtitle}</p>`:''}</div><button class="modal-close" data-action="close-modal" aria-label="关闭弹窗">${icon('close')}</button></div><div class="modal-body">${body}${actions?`<div class="modal-actions">${actions}</div>`:''}</div>`;if(!m.open)m.showModal();m.scrollTop=0;}
function closeModal(){pendingImport=null;pendingBulkSalvage=null;bagSettingsOpen=false;$('#modal').close();}
$('#modal').addEventListener('cancel',()=>{pendingImport=null;pendingBulkSalvage=null;bagSettingsOpen=false;});
function findItem(id){return (heldState?.held?.kind==='item'&&heldState.id===id?heldState.held.item:null)||state.inventory.find(i=>i.id===id)||(state.stash||[]).find(i=>i.id===id)||Object.values(state.equipment).find(i=>i?.id===id);}
function equipmentAffixes(item,trigger,advanced){
  let html=itemDetail(state,item,bagTarget(item),esc,{advanced}).html;
  if(lastCraftMarks?.id===item.id){
    const rows=craftRollRows(item),used=new Set(),markAt=new Map();
    for(const [list,cls] of [[lastCraftMarks.added,'roll-added'],[lastCraftMarks.changed,'roll-changed']])
      for(const target of list){
        const index=rows.findIndex((row,i)=>!used.has(i)&&row.label===target.label&&row.text===target.text);
        if(index>=0){used.add(index);markAt.set(index,cls);}
      }
    let seen=-1;const segments=html.split('<section class="plate ');const offset=segments.length>2?(segments.slice(0,-1).join('').match(/<div class="roll[ "]/g)||[]).length:0;
    html=html.replace(/<div class="roll([^"]*)">/g,(match,rest)=>{
      seen++;
      const cls=markAt.get(seen-offset);
      return cls?`<div class="roll${rest} ${cls}">`:match;
    });
  }
  if(trigger?.dataset?.shopPrice)
    html+=`<div class="gem-card-status">${trigger.dataset.shopPrice.includes('不可出售')?esc(trigger.dataset.shopPrice):'出售：'+esc(trigger.dataset.shopPrice)}</div>`;
  return html;
}
function showItemDetail(id){
  const item=findItem(id);if(!item)return;
  const detail=itemDetail(state,item,bagTarget(item),esc,{detail:true});
  openModal(esc(detail.title),'',detail.html,
    `${detail.actions}<button class="btn" data-action="close-modal">返回</button>`);
}
function hideEquipmentTooltip(){equipmentHints.hide();}
let shopFilters={attr:'all',query:''},shopNotice='',shopTab='active',exchangeNotice='';
let stagedItemIds=[],stagedFlaskIds=[];
// 商店独立页（2026-12-30）：技能购买/商人兑换标签切换，样式同铸造。
function resetShop(){shopNotice='';exchangeNotice='';
  stagedItemIds=[];stagedFlaskIds=[];}
function renderShop(){
  // Staged pieces that left the bag (sold elsewhere) drop out silently.
  stagedItemIds=stagedItemIds.filter(id=>
    state.inventory.some(i=>i.id===id));
  stagedFlaskIds=stagedFlaskIds.filter(id=>
    (state.flaskBag||[]).some(f=>f.id===id));
  bagPage=Math.min(bagPage,bagPageCount(state));
  // Staged pieces live in the sell window only: hide them from the
  // left bag (their grid spot stays empty) until cancel/take-back
  // returns them or accept sells them for real.
  const stagedItems=new Set(stagedItemIds),stagedFlasks=new Set(stagedFlaskIds);
  const flasks=filteredBagFlasks().filter(f=>!stagedFlasks.has(f.id));
  const bagItems=filteredInventoryItems().filter(i=>!stagedItems.has(i.id));
  const leftHtml=wardrobe(state,bagFilters(),bagItems,
    {esc,icon,slotIcon,flaskRow:flaskRow(),flasks,flaskCell:flaskBagCell,
     flaskCount:flasks.length,hideStash:true});
  return shopPageView(state,{tab:shopTab,filters:shopFilters,
    notice:shopNotice,exchangeNotice,icon,stagedItemIds,stagedFlaskIds,leftHtml});
}
function toggleStage(id,kind){
  const list=kind==='flask'?stagedFlaskIds:stagedItemIds;
  const pool=kind==='flask'?state.flaskBag||[]:state.inventory;
  const piece=pool.find(i=>i.id===id);
  if(!piece)return;
  if(piece.protected===true){
    exchangeNotice=`${piece.name} 已锁定，解锁后才能出售。`;
    renderShopPanel();return;
  }
  if(kind!=='flask'&&hasSocketedGems(piece)&&!list.includes(id)){
    exchangeNotice=`${piece.name} 镶有宝石，先卸下宝石才能出售。`;
    renderShopPanel();return;
  }
  const at=list.indexOf(id);
  if(at>=0)list.splice(at,1);else list.push(id);
  exchangeNotice='';renderShopPanel();
}
function renderShopPanel(){
  if(view!=='shop'){render();return;}
  $('#main-content').innerHTML=renderShop();
  equipmentHints.sync();
  syncDragMarks();
}
// 页签横滚条：渲染后把当前页签滚进可视区（不带动页面滚动）。
function syncShopbagTabs(){
  for(const strip of document.querySelectorAll('[data-shopbag-tabs]')){
    const active=strip.querySelector('.page-tab.active');if(!active)continue;
    const left=active.offsetLeft,right=left+active.offsetWidth;
    if(left<strip.scrollLeft)strip.scrollLeft=left-4;
    else if(right>strip.scrollLeft+strip.clientWidth)strip.scrollLeft=right-strip.clientWidth+4;
  }
}
function showRenameCharacter(){const name=characterName();openModal('改名','1–24 字符 · 不可重名',`<label class="character-name-field" for="rename-character-name">新名称<input id="rename-character-name" maxlength="32" value="${esc(name)}" autocomplete="off"><small class="name-error" aria-live="polite"></small></label>`,`<button class="btn" data-action="close-modal">取消</button><button class="btn primary" data-action="rename-confirm">保存</button>`);$('#rename-character-name')?.focus();}
function renameCharacter(){const input=$('#rename-character-name'),err=$('.name-error');try{const name=validateCharacterName(input?.value||'');if(characterStore.characters.some(c=>c.id!==activeCharacterId&&c.name===name))throw Error('角色名称已存在。');characterStore.rename(activeCharacterId,name);closeModal();renderCharacter();save();toast('角色名称已更新。');}catch(error){if(err)err.textContent=error.message;input?.focus();}}
function riftControls(state){
    if(!state.bosses[FINAL_ZONE]||state.activeMap||state.expedition.run)return '';
    const tier=state.riftTier,selected=tier?Math.min(30,tier+1):1;
    const options=Array.from({length:30},(_,i)=>`<option value="${i+1}"${i+1===selected?' selected':''}>第 ${i+1} 层 · 奖励 +${10*(i+1)}%</option>`).join('');
    return `<section class="rift-controls"><h3 class="gold">余烬裂隙${tier?` · 第 ${tier} 层`:''}</h3>
      <p class="muted" data-tip="同一遭遇连败两次原层暂停">生命 ×1.075/层 · 伤害 ×1.035/层 · 经验 +10% · 物等 +2</p>
      <div class="rift-actions"><select class="select" id="rift-tier" aria-label="选择裂隙层数">${options}</select><button class="btn primary" data-action="rift-enter">进入</button>${tier?'<button class="text-btn" data-action="rift" data-tier="0">退出裂隙</button>':''}</div></section>`;
}
function showHelp(){openModal('玩法指南','',`<div class="guide"><h3>01 · 整备，然后出发</h3><p>开局先选择永久职业，随身只有一把武器和一瓶生命药剂。1级没有可分配天赋点，每升1级获得1点，从免费的职业起点向外连接。在剧情路线选择区域开始自动战斗。默认自动推进只走主线，支线可选、手动前往。想留在本区刷装备时，取消勾选“自动推进”。</p><h3>02 · 留意生命，选择道路</h3><p>剧情区每 20 场为区域首领，地图每 40 场。击败后可探索下一区域；强度不足时可留在旧区域积累装备。倒下后退回上一区域 8 秒自动复苏，第一章第一节倒下则暂停。战斗外可免费休整恢复全部生命。默认生命低于 40% 时可自动喝药，消耗 10/30 充能回复 30% 生命，冷却 8 秒，击杀补充充能。击败奇塔弗后，“世界图鉴”解锁消耗型地图，另有 30 层余烬裂隙。</p><h3>03 · 装备的无限可能</h3><p>普通、魔法、稀有分别最多拥有 0、2、6 条额外词缀，基底属性与隐式按装备基底决定；无隐式的防具不会额外赠送词缀。稀有最多 3 前缀 + 3 后缀，同组不会重复。打造只消耗通货本身，${CURRENCIES.length} 类通货可在工坊的“通货图鉴”查看。首领不保底通货；崇高石、神圣石和剥离石仅掉落。工艺台可补一条指定词缀，品质上限 20%。</p><h3>04 · 自由决定你的流派</h3><p>七种职业共享 ${TREE_NODES.length} 个天赋节点，其中有 ${TREE_NODES.filter(n=>n.effect).length} 个生效的机制核心。每位角色最多可获 123 点天赋点（升级 99 点 + 剧情任务 23 点 + 默认击杀全部盗贼 1 点）。力量、敏捷、智慧没有可分配属性点。可用中文、英文或编号搜索，点远处节点预览最短路线，逐点暂存后确认加点。标有「仅供路径连接」的节点可通往其他天赋，未生效的原版词条会在属性变化中列出。完成升华试炼获得升华点，职业永久固定；升华退光升华点（每点5颗后悔石）后可更换分支。${SKILLS.length}种主技能和${SUPPORTS.length}种辅助随角色等级解锁；各自保留经验，最高 20 级。主技能获得击杀经验的 100%，生效的辅助各获得 50%，初始主手有两个相连白孔，可接一个辅助。换装后若有辅助暂停，在行囊页仓库技能页签看暂停原因；开孔、连孔、改色在行囊页仓库通货页签对中央装备用工匠石、链接石、幻色石；通货与赛季工艺都在仓库、全角色通用，铸造页留工艺台/揭露/腐化。战吼镶嵌进装备后自动耗魔释放，不用手动开。天赋每返还1点消耗1颗后悔石，不能断开连接。自动释放只认已装备装备上镶嵌的主动技能石：技能石连同装备卸下、换上无技能石装备时自动释放取消，换上有技能石的装备则以新技能替换；镶有宝石的装备不能出售，先卸下宝石；伤害、攻速、暴击与生存属性共同决定效率。</p><h3>05 · 加工异界地图</h3><p>世界图鉴可查看十章 138 个剧情区域。奇塔弗解锁地图仪并赠送三张 T1；地图 T1–T16，可蜕变、点金、混沌、剥离、神圣与制图钉加工。T1 按入场等级 +3 适配，最高 68 级。每张 40 次遭遇，6 道传送门；首领保证返还同阶地图，18% 概率额外获得高一阶。自动续图选择同阶或更低地图；T1 可花 3 枚混沌石补给。星烬远征每站选路：撤回带走封存奖励，继续则承担倒下失去封存奖励的风险。离线到站会停。</p><h3>06 · 暂别之后，旅途继续</h3><p>每 10 秒自动保存。开启挂机再离开，下次回来结算最多 8 小时真实模拟收益；行囊与仓库各 8 页起（页签条箭头滚动、「+」加页），行囊每页 12×8 格、仓库每页 12×20 格、格子同大；行囊设置左侧 ￥ 把右侧仓库区换成商店，只能从行囊出售（仓库/已装备不可卖）；点击装备/药剂拿起、再点放下（也可拖拽），压到单件物品上会交换位置，拿起时点页签切页，Esc 或右键取消；右键装备/药剂/地图打开菜单（锁定、洗练、出售），悬停看对比。地图点击拿起放到地图仪上加工开启。行囊件数满后，同部位新战利品按物等、品质和词缀预算择优保留，其余自动出售；已装备、已锁定或打造的旧物受保护。潜力评分不代表最适合你的流派。关闭页面前请保留运行状态；暂停时会保留当前遭遇和冷却。</p><p class="gold">快捷键：空格 开始/暂停 · 1–8 切页 · F 全屏 · Esc 关闭窗口 · Alt 显示全部插槽<br>手机端可在“装备行囊 → 已装备”查看角色装备。</p></div>`,`<button class="btn primary" data-action="close-modal">开始 ${icon('arrow')}</button>`);}
function act(type,payload={},options={}){
  const result=perform(state,type,payload);toast(result.message,!result.ok);
  if(result.ok){if(options.local){scheduleSave();}else save();if(options.close)closeModal();if(!options.local)render();}
  else if($('#modal').open){let message=$('#action-error');if(!message){message=document.createElement('p');message.id='action-error';message.className='red';message.setAttribute('role','alert');$('.modal-actions')?.before(message);}message.textContent=result.message;}
  return result;
}
function requestBulkSalvage(){
  // 批量出售按选中稀有度卖全部（2026-12-30 用户拍板）：选中魔法卖
  // 行囊全部魔法（装备+药剂），搜索/部位筛选只影响显示不缩小范围；
  // 锁定、镶宝石排除，确认弹窗列清单兜底。
  const rarity=inventoryFilter;
  const items=[...state.inventory,...(state.flaskBag||[])]
    .filter(i=>rarity==='all'||i.rarity===rarity);
  const plan=bulkSalvagePlan(state,{rarity,ids:items.map(i=>i.id)});
  const rarityLabel=rarity==='all'?'全部':rarityNames[rarity];
  if(!plan.count){toast(`行囊里没有可出售的${rarityLabel}物品（锁定、镶宝石不卖）。`,true);return;}
  pendingBulkSalvage={ids:[...plan.ids],rarity};
  const lines=items.filter(i=>plan.ids.includes(i.id)).map(i=>`<li>${esc(i.name)} · ${rarityNames[i.rarity]} · 物等 ${i.level}</li>`).join('');
  openModal('批量出售',`${rarityLabel} · ${plan.count} 件`,`<div class="salvage-plan"><div><span>可出售</span><strong class="salvage-plan-count">${plan.count}</strong><small>件</small></div></div><p class="gold salvage-gains">回收 ${esc(plan.gainsText||'无收益')}${plan.recipes.length?`<br><small>${plan.recipes.map(esc).join('；')}</small>`:''}</p><p class="muted salvage-exclusions">已排除：锁定 ${plan.protected} 件 · 镶宝石 ${plan.socketed} 件</p><details class="salvage-list" ${plan.count<=6?'open':''}><summary>清单 · ${plan.count} 件</summary><ul>${lines}</ul></details><p class="red">仅清单内 · 新掉落不受影响</p>`,`<button class="btn" data-action="close-modal" autofocus>取消</button><button class="btn primary" data-action="salvage-bulk-confirm" data-count="${plan.count}">出售 ${plan.count} 件</button>`);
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
    openModal('选择觉醒祭品',`保留基底：${describe(item)}`,`<div class="guide">${rows||'<p class="muted">无祭品</p>'}</div>`);return;
  }
  const donor=candidates.find(i=>i.id===donorId);
  if(currency==='awakener'&&!donor){toast('祭品已不可用，请重新选择。',true);return;}
  openModal(`${options.repeat?'连用确认 · ':''}使用${c.name}？`,esc(item.name),`<div class="guide"><p>${esc(c.description)}</p><p>消耗 1 枚，持有 ${state.currency[currency]}。${options.repeat?'连用只确认一次 · Esc 退出':''}</p>${currency==='awakener'?`<p class="red">永久销毁：${describe(donor)}</p><p>保留基底：${describe(item)}</p><p class="red">双方各随机保留一条可共存的原势力词缀及其掷值，可保留升华词缀。其余词缀重铸。</p>`:''}</div>`,`<button class="btn" data-action="close-modal" autofocus>取消</button><button class="btn primary" data-action="craft-confirm" data-type="${type}" data-id="${esc(id)}" data-currency="${currency}" ${donor?`data-donor="${esc(donor.id)}"`:''} ${options.repeat?'data-repeat="1"':''}>确认</button>`);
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
  if(operation.action==='craft-gem-pick'){showCraftGemPicker();return;}
  if(operation.action==='craft-gem-quality'){
    const result=act('currency-use',{currency:currency.id,instanceId:craftGemId});
    if(result.ok)showCraftResult(result.message);
    return;
  }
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
    // 删除存档先确认（2026-12-30 用户补充）：取消默认聚焦，防误点。
    try{refreshRoster();if(!characterStore)throw Error(saveWarning);
      const character=characterStore.characters.find(c=>c.id===entry.dataset.id);
      openModal('删除存档？',esc(character?.name||'该角色'),
        '<p class="red">删除后无法恢复。共享仓库（装备/通货/赛季）不受影响。</p>',
        `<button class="btn" data-action="close-modal" autofocus>取消</button><button class="btn primary" data-action="confirm-delete-character" data-id="${esc(entry.dataset.id)}">删除</button>`);
    }catch(error){toast(`存档删除失败：${error.message}`,true);}
    return;
  }
  if(!state&&entry?.dataset.action==='confirm-delete-character'){
    try{refreshRoster();if(!characterStore)throw Error(saveWarning);characterStore.remove(entry.dataset.id);closeModal();renderCharacters();toast('存档已删除。');}
    catch(error){closeModal();toast(`存档删除失败：${error.message}`,true);}
    return;
  }
  if(!state&&entry?.dataset.action==='select-character'){
    try{refreshRoster();if(!characterStore)throw Error(saveWarning);enterCharacter(characterStore.load(entry.dataset.id),entry.dataset.id);}catch(error){toast(`角色读取失败：${error.message}`,true);}return;
  }

  const create=event.target.closest('[data-action="create-character"]');
  if(!state&&create){
    const cls=CLASSES.find(c=>c.id===create.dataset.id),raw=$('#character-name')?.value.trim()||'';let name='';
    try{if(raw){name=validateCharacterName(raw);if(characterStore.characters.some(c=>c.name===name))throw Error('角色名称已存在。');}}catch(error){const err=$('.name-error');if(err)err.textContent=error.message;$('#character-name')?.focus();return;}
    openModal(`以${cls.name}启程？`,'职业不可更改',`<p>${cls.description}</p><p class="muted">${CLASS_RULES[cls.id].base} · 一瓶生命药剂</p>${name?`<p><b class="gold">${esc(name)}</b></p>`:'<p class="muted">默认角色名</p>'}`,`<button class="btn" data-action="close-modal" autofocus>取消</button><button class="btn primary" data-action="confirm-character" data-id="${cls.id}" data-name="${esc(name)}">开始</button>`);return;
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
    if(target.dataset.stashTab)stashTab=target.dataset.stashTab;
    view=target.dataset.view;render();
    const destination=locate&&$(state.activeMap?'.map-active button':state.riftTier?'#rift-tier':'.campaign-zone.selected');
    if(destination){destination.focus({preventScroll:true});destination.scrollIntoView({block:'center',behavior:'instant'});}
    else window.scrollTo({top:0,behavior:'instant'});
    return;
  }
  const a=target.dataset.action,id=target.dataset.id;
  // Held gem + keyboard Enter on a socket/warehouse: drop it there
  // (mouse drops already ran on pointerup and suppress this click).
  if(heldState?.kind==='gem'&&event.detail===0){
    const socketEl=target.closest?.('[data-drop="gem-socket"]');
    const warehouseEl=!socketEl&&target.closest?.('[data-drop="gem-warehouse"]');
    if(socketEl||warehouseEl){
      const d=heldState;
      const descriptor=socketEl?{type:'socket',slot:socketEl.dataset.slot,itemId:socketEl.dataset.itemId,index:Number(socketEl.dataset.index),occupiedBy:socketEl.dataset.occupiedBy||null}:{type:'warehouse'};
      const verdict=resolveGemDrop(d,descriptor);
      if(verdict.kind==='cancel'){endHeld();return;}
      d.cell={zone:'gem',verdict:{...verdict,occupiedBy:descriptor.occupiedBy||null},descriptor};
      const r=target.getBoundingClientRect();
      if(dropDrag(true)){const swap=d.swapPickup;
        if(swap)pickupSwapped(swap,{clientX:r.left+r.width/2,clientY:r.top+r.height/2});
        else endHeld();}
      return;
    }
  }
  // 锁定 chip（aria-disabled）不执行：点按/触屏先预览 data-tip 说明。
  if(target.getAttribute('aria-disabled')==='true'&&target.hasAttribute('data-tip')){
    equipmentHints.showFor(target);return;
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
    case 'ally':{
      if(act('ally',{id}).ok)$(`#ally-panel [data-id="${id}"]`)?.focus({preventScroll:true});
      break;
    }
    case 'gem-pick-socket':{
      // Empty hand (keyboard/touch click reaches here without the
      // pointer pickup): no socketing logic, pick the equipment up.
      const source=dragSource(target);
      if(source){const r=target.getBoundingClientRect();
        pickUp(source,{clientX:r.left+r.width/2,clientY:r.top+r.height/2});}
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
      // Keyboard Enter (mouse already picked up on pointerup): same
      // pick-up-onto-cursor as a mouse click.
      const source=dragSource(target);
      if(source){const r=target.getBoundingClientRect();
        pickUp(source,{clientX:r.left+r.width/2,clientY:r.top+r.height/2});}
      break;
    }
    case 'gem-socket':case 'gem-unsocket':{
      if(a==='gem-unsocket'&&!heldState&&!target.dataset.orphanGem){
        const source=dragSource(target);
        if(source){const r=target.getBoundingClientRect();
          pickUp(source,{clientX:r.left+r.width/2,clientY:r.top+r.height/2});}
        break;
      }
      const slot=target.dataset.slot,index=Number(target.dataset.index);
      const result=act(a,{slot,itemId:target.dataset.itemId,index,id});
      if(result.ok){clearGemSocketSelection();closeGemPicker();focusGem(null);render();}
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
    case 'bench':{
      if(target.dataset.confirmCost){
        const item=findItem(id);
        openModal('确认贵重工艺？',esc(item?.name||''),`<div class="guide"><p>${esc(target.getAttribute('aria-label')||'')}</p><p class="red">费用：${esc(target.dataset.confirmCost)}，确认后立即扣除。</p></div>`,
          `<button class="btn" data-action="close-modal" autofocus>取消</button><button class="btn primary" data-action="bench-confirm" data-id="${esc(id)}" data-mod="${esc(target.dataset.mod)}">确认打造</button>`);
        break;
      }
      const before=captureCraftRows();const result=act('bench',{id,mod:target.dataset.mod});if(result.ok){pendingCraftDiff=before;applyCraftDiff();showCraftResult(result.message);}break;}
    case 'bench-confirm':{const before=captureCraftRows();const result=act('bench',{id,mod:target.dataset.mod},{close:true});if(result.ok){pendingCraftDiff=before;applyCraftDiff();showCraftResult(result.message);}break;}
    case 'craft-gem-pick':showCraftGemPicker();break;
    case 'craft-gem-place':craftGemId=id;craftId=null;repeatCraft=null;pendingCraftDiff=null;closeModal();view='inventory';stashTab='currency';render();toast('技能石已放中间，点宝石匠的棱石提品质。');break;
    case 'craft-gem-clear':craftGemId=null;render();break;
    case 'map-select':if(selectedMapId!==id){repeatCraft=null;pendingCraftDiff=null;}selectedMapId=id;render();$('.selected-map')?.scrollIntoView({block:'start',behavior:'smooth'});break;
    case 'map-craft':requestCraft('map-craft',id,target.dataset.currency);break;
    case 'pick-donor':if(target.dataset.armed)craftAct('craft',id,'awakener',target.dataset.donor,{close:true});else requestCraft('craft',id,'awakener',target.dataset.donor,{repeat:!!target.dataset.repeat});$('#modal [data-action=close-modal]').focus();break;
    case 'craft-confirm':{if(target.dataset.repeat)repeatCraft={type:target.dataset.type,id,currency:target.dataset.currency};const result=craftAct(target.dataset.type,id,target.dataset.currency,target.dataset.donor,{close:true});if(!result.ok&&target.dataset.repeat)repeatCraft=null;break;}
    case 'map-start':{const r=act('map-start',{id});if(r.ok){view='explore';render();window.scrollTo({top:0,behavior:'instant'});}break;}
    case 'map-abandon':{
      const map=state.activeMap?.item;if(!map)break;
      openModal(`放弃 T${map.tier} · ${esc(map.name)}？`,'地图不返还 · 传送门结束','',`<button class="btn" data-action="close-modal" autofocus>取消</button><button class="btn primary" data-action="map-abandon-confirm" data-id="${esc(map.id)}">放弃</button>`);break;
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
      const exact=LOOT_FILTER_PRESETS.some(preset=>preset.text===text);
      const unchanged=lootFilterDraftCustomId
        &&state.lootFilter?.customId===lootFilterDraftCustomId
        &&text===state.lootFilter?.text;
      if(exact||unchanged){
        const result=perform(state,'lootFilter',{action:'import',text,
          copyOf:lootFilterDraftOrigin,customId:lootFilterDraftCustomId,
          ...(unchanged?{name:state.lootFilter.name}:{})});
        toast(result.message,!result.ok);
        if(result.ok){save();if(view==='settings')render();else syncInventory();showLootFilter();}
        break;
      }
      if(!text.trim()){toast('未解析到任何 Show/Hide 规则，未启用。',true);break;}
      showLootFilterSave({text,copyOf:lootFilterDraftOrigin,
        customId:lootFilterDraftCustomId,
        name:lootFilterDraftCustomId===state.lootFilter?.customId
          ?state.lootFilter?.name:null,
        fileName:lootFilterDraftFileName});
      break;
    }
    case 'loot-filter-save-cancel':{
      const draft=pendingLootFilterSave;pendingLootFilterSave=null;
      if(draft)showLootFilter(draft);else showLootFilter();
      break;
    }
    case 'loot-filter-save-confirm':{
      const draft=pendingLootFilterSave;if(!draft)break;
      const name=$('#loot-filter-save-name')?.value||'';
      const result=perform(state,'lootFilter',{action:'import',
        text:draft.text,copyOf:draft.copyOf,customId:draft.customId,name});
      if(!result.ok){
        const err=$('.name-error');if(err)err.textContent=result.message;
        $('#loot-filter-save-name')?.focus();break;
      }
      pendingLootFilterSave=null;toast(result.message);
      save();if(view==='settings')render();else syncInventory();showLootFilter();
      break;
    }
    case 'loot-filter-delete':{
      const entry=(state.lootFilterLibrary||[])
        .find(item=>item.id===state.lootFilter?.customId);
      if(!entry)break;
      pendingLootFilterDelete=entry.id;
      openModal('删除过滤器',`「${esc(entry.name)}」`,
        '<p class="muted">删除后当前过滤器停用，掉落全保留。</p>',
        '<button class="btn" data-action="loot-filter-delete-cancel" autofocus>取消</button><button class="btn primary" data-action="loot-filter-delete-confirm">删除</button>');
      break;
    }
    case 'loot-filter-delete-cancel':
      pendingLootFilterDelete=null;showLootFilter();break;
    case 'loot-filter-delete-confirm':{
      const result=perform(state,'lootFilter',
        {action:'delete-custom',id:pendingLootFilterDelete});
      pendingLootFilterDelete=null;toast(result.message,!result.ok);
      if(result.ok){save();if(view==='settings')render();}
      showLootFilter();break;
    }
    case 'loot-filter-toggle':case 'loot-filter-protect':{
      const result=perform(state,'lootFilter',{action:a==='loot-filter-toggle'?'toggle':'protect'});
      toast(result.message,!result.ok);
      if(result.ok){save();if(view==='settings')render();else syncInventory();showLootFilter();}
      break;
    }
    case 'rename-character':showRenameCharacter();break;
    case 'rename-confirm':renameCharacter();break;
    case 'damage-float-mode':{const r=perform(state,'damageFloatMode',{mode:target.dataset.mode});toast(r.message,!r.ok);if(r.ok){save();render();}break;}
    case 'salvage-bulk':requestBulkSalvage();break;
    case 'salvage-bulk-confirm':{const snapshot=pendingBulkSalvage;pendingBulkSalvage=null;if(!snapshot){toast('出售预览已失效，请重新确认。',true);closeModal();break;}const r=act('salvage-bulk',{ids:snapshot.ids,rarity:snapshot.rarity??'all'},{close:true});if(r.ok){inventoryFilter='all';render();}break;}
    case 'protect':act('protect',{id},{close:true});break;
    case 'close-modal':closeModal();pendingBulkSalvage=null;break;
    case 'shop-tab':shopTab=id;exchangeNotice='';render();$(`[data-action="shop-tab"][data-id="${id}"]`)?.focus({preventScroll:true});break;
    case 'shop-exchange':{
      const result=act('shop-exchange',{id});
      exchangeNotice=result.ok?'':result.message;
      if(!result.ok)renderShopPanel();
      break;
    }
    case 'shop-stage-toggle':
      toggleStage(id,target.dataset.kind);break;
    case 'shop-sell-accept':{
      const result=act('shop-sell-staged',
        {itemIds:[...stagedItemIds],flaskIds:[...stagedFlaskIds]});
      if(result.ok){stagedItemIds=[];stagedFlaskIds=[];exchangeNotice='';render();}
      else{exchangeNotice=result.message;renderShopPanel();}
      break;
    }
    case 'shop-sell-return':
      stagedItemIds=[];stagedFlaskIds=[];exchangeNotice='';
      renderShopPanel();break;
    case 'shop-guide-recipe':{
      const status=vendorRecipeStatus(state).find(r=>r.id===id);
      if(status?.stageable){
        const staged=stageRecipeInputs(state,id);
        if(!staged){
          exchangeNotice='行囊里的材料不够（仓库里的先取出到行囊）。';
          renderShopPanel();break;
        }
        for(const itemId of staged.itemIds)
          if(!stagedItemIds.includes(itemId))stagedItemIds.push(itemId);
        for(const flaskId of staged.flaskIds)
          if(!stagedFlaskIds.includes(flaskId))stagedFlaskIds.push(flaskId);
        exchangeNotice='';shopTab='sell';render();
      }else{
        const result=act('shop-exchange',{id});
        exchangeNotice=result.ok?'':result.message;
        if(!result.ok)renderShopPanel();
      }
      break;
    }
    case 'shopbag-scroll':{
      const strip=document.querySelector(`[data-shopbag-tabs="${target.dataset.target}"]`);
      strip?.scrollBy({left:Number(target.dataset.dir||1)*180,behavior:'smooth'});
      break;
    }
    case 'shopbag-add-page':{
      const result=addGridPage(state,id);
      if(!result.ok){toast(result.message,true);break;}
      if(id==='bag')bagPage=result.pages;else stashPage=result.pages;
      save();render();
      $(`[data-action="${id}-page"][data-id="${result.pages}"]`)?.focus({preventScroll:true});
      break;
    }
    case 'shop-attr':shopFilters.attr=target.dataset.value;renderShopPanel();$(`.shop-page [data-action="shop-attr"][data-value="${shopFilters.attr}"]`)?.focus({preventScroll:true});break;
    case 'shop-buy':{
      shopNotice='';
      const result=act('shop-buy',{id});
      if(!result.ok){shopNotice=result.message;renderShopPanel();}
      $(`.shop-page [data-action="shop-buy"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
      break;
    }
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
    case 'legends':showLegends();break;
    case 'hunt':if(act('hunt',{id},{close:true}).ok){showLegends();$('#hunt-book').open=true;$(`#hunt-book [data-action=hunt][data-id="${id}"]`)?.focus();}break;
    case 'hunt-claim':if(act('hunt-claim',{id},{close:true}).ok)toast('已放入行囊，悬停查看，右键菜单可锁定。');break;
    case 'legend-pick':showLegends(id);break;
    case 'legend-confirm':{
      const slot=$('#legend-part').value,weaponType=$('#legend-type')?.value;
      if(act('legend',{slot,uniqueId:id,weaponType},{close:true}).ok)toast('已放入行囊，悬停查看，右键菜单可锁定。');
      break;
    }
    case 'expedition':showPanel(expeditionView(state));break;
    case 'abandon-expedition':case 'expedition-act':{
      const {order,route}=target.dataset;
      if(order==='abandon'){
        openModal('放弃远征？','封存奖励全失 · 掉落与纪录保留','', '<button class="btn" data-action="close-modal" autofocus>取消</button><button class="btn primary" data-action="abandon-expedition">放弃</button>');break;
      }
      const result=act('expedition',{action:a==='abandon-expedition'?'abandon':order,route},{close:true});
      if(result.ok){view='explore';seenRoute=routeKey();lastTick=performance.now();render();window.scrollTo(0,0);}
      break;
    }
    case 'heal':act('heal');break;
    case 'campaign-act':campaignAct=Number(id)||null;render();$(`.campaign-act-tab[data-id="${campaignAct}"]`)?.focus({preventScroll:true});break;
    case 'bandit':act('bandit',{id});break;
    default:if(a.startsWith('league-')){act('league',{uiAction:a,id,itemId:(view==='craft'||view==='inventory')?(craftId||state.leagueUi?.selectedItemId):state.leagueUi?.selectedItemId});break;}
    case 'pantheon':act('pantheon',{id,tier:target.dataset.tier});break;
    case 'labyrinth':act('labyrinth',{id});break;
    case 'zone':case 'rift-enter':case 'rift':{
      if(a==='zone'&&(state.activeMap||state.expedition.run)){toast('先结束地图或远征。',true);break;}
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
      openModal('返还全部天赋？',state.passiveRebuild?`免费返还 ${points} 点一次`:`${cost} 后悔石 · 返还 ${points} 点`,`<p class="muted">持有 ${state.currency.regret} · 专精清空 · 珠宝取下</p>`,`<button class="btn" data-action="close-modal" autofocus>取消</button><button class="btn primary" data-action="refund-confirm" ${state.currency.regret<cost?'disabled':''}>${cost?'确认':'免费重置'}</button>`);break;
    }
    case 'refund-confirm':act('refund',{}, {close:true});break;
    case 'show-ascendancy':showAscendancy();break;
    case 'ascend':{
      const asc=CLASSES.find(c=>c.id===state.classId).ascendancies.find(a=>a.id===id);
      openModal(state.ascendancy?`更换升华为${asc.name}？`:`升华为${asc.name}？`,state.ascendancy?'从新分支重新分配':'退光升华点后可更换 · 每点 5 后悔石',`<p>${asc.description}</p>`,`<button class="btn" data-action="close-modal" autofocus>取消</button><button class="btn primary" data-action="ascend-confirm" data-id="${esc(id)}">${state.ascendancy?'确认更换':'确认'}</button>`);break;
    }
    case 'ascend-confirm':act('ascend',{id},{close:true});break;

    case 'open-craft':craftId=id;craftGemId=null;repeatCraft=null;pendingCraftDiff=null;view='craft';craftPanelTab='bench';closeModal();render();break;
    case 'double-corrupt':{
      const item=findItem(id),reason=corruptionError(state,item);if(reason){toast(reason,true);break;}
      openModal('双重腐化？',`${esc(item.name)} · 物等 ${item.level}`,`<div class="guide"><p class="red">25% 销毁，无法恢复</p><p class="muted">其余各 25%：双隐式 / 全白孔 / 重铸稀有 6 词缀 · 2 崇高石开启</p></div>`,`<button class="btn" data-action="close-modal" autofocus>取消</button><button class="btn primary" data-action="double-confirm" data-id="${esc(id)}">确认腐化</button>`);break;
    }
    case 'double-confirm':{const before=captureCraftRows();const result=act('double-corrupt',{id,confirm:true},{close:true});if(result.ok){pendingCraftDiff=before;applyCraftDiff();showCraftResult(result.message);}break;}
    case 'unveil':{
      const item=findItem(id),{choices}=unveilOffer(state,item);
      const chosen=choices.find(a=>a.id===target.dataset.mod);if(!chosen)break;
      openModal('确认揭露？',esc(item.name),`<div class="guide"><p>隐匿词缀 → ${esc(pobModText(chosen))} · T${chosen.tier}</p><p class="muted">其他候选失效</p></div>`,`<button class="btn" data-action="close-modal" autofocus>取消</button><button class="btn primary" data-action="unveil-confirm" data-id="${esc(id)}" data-mod="${esc(chosen.id)}">揭露</button>`);break;
    }
    case 'unveil-confirm':{
      {const before=captureCraftRows();const result=act('unveil',{id,mod:target.dataset.mod},{close:true});if(result.ok){pendingCraftDiff=before;applyCraftDiff();showCraftResult(result.message);$('#unveil-panel')?.scrollIntoView({block:'nearest'});}break;}
    }
    case 'craft':requestCraft('craft',id,target.dataset.currency);break;
    case 'craft-orb':handleCraftOrb(target,event);break;
    case 'stash-tab':{stashTab=id;render();const tab=$(`[data-action="stash-tab"][data-id="${id}"]`);tab?.focus({preventScroll:true});break;}
    case 'craft-panel-tab':{craftPanelTab=id;render();const tab=$(`[data-action="craft-panel-tab"][data-id="${id}"]`);tab?.focus({preventScroll:true});tab?.closest('.craft-panel-tabs')?.scrollIntoView({block:'start',behavior:'smooth'});break;}
    case 'craft-repeat-exit':repeatCraft=null;render();break;
    case 'export':{
      const blob=new Blob([serializeGame(state)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`余烬纪元-Lv${state.level}-${new Date().toISOString().slice(0,10)}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('旅途存档已导出。');break;
    }
    case 'import':$('#import-file').click();break;
    case 'import-confirm':{
      if(pendingImport)pendingImport=characterStore.injectShared(pendingImport);
      if(!pendingImport||!save(false,pendingImport))return;
      state=pendingImport;offline=null;talentView.reset();resetSelections();view='explore';
      lastTick=performance.now();seenLevel=state.level;seenZone=state.zoneId;seenKills=state.kills;seenHighestZone=state.highestZone;seenFinalBoss=state.bosses[FINAL_ZONE];
      closeModal();render();
      const migrationNotice=state.treeMigration319&&!state.treeMigration319.acknowledged
        ?state.treeMigration319.message:'';
      if(migrationNotice){state.treeMigration319.acknowledged=true;save();}
      toast('存档已导入，旅途继续。'+(migrationNotice?migrationNotice:''));break;
    }
    case 'reset-dialog':openModal('重置当前角色？','仅当前角色 · 请先备份','<p class="muted">等级 / 装备 / 通货 / 进度 / 天赋重置</p>','<button class="btn" data-action="close-modal" autofocus>取消</button><button class="btn primary" data-action="reset-confirm">确认重置</button>');break;
    case 'reset-confirm':try{characterStore.remove(activeCharacterId);state=null;activeCharacterId=null;pendingClass=null;talentView.reset();offline=null;closeModal();renderCharacters();}catch{toast('无法清除当前角色，原始进度已保留。',true);}break;
  }
});
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&repeatCraft){repeatCraft=null;render();toast('已退出连用。');}
  if(event.key==='Escape'&&gemPickerOpen()){closeGemPicker();render();}
  if(event.key==='Escape'){
    document.querySelectorAll('.tooltip-wrap:not(.is-dismissed)').forEach(wrap=>{if(wrap.matches(':hover,:focus-within,.is-open'))dismissTooltip(wrap,true);});
  }
});
document.addEventListener('pointerout',event=>{if(!(event.target instanceof Element))return;const wrap=event.target.closest('.tooltip-wrap');if(!wrap||wrap.contains(event.relatedTarget))return;requestAnimationFrame(()=>{if(!wrap.matches(':hover,:focus-within'))wrap.classList.remove('is-dismissed');});},true);
document.addEventListener('focusout',event=>{if(!(event.target instanceof Element))return;const wrap=event.target.closest('.tooltip-wrap');if(!wrap)return;setTimeout(()=>{if(!wrap.matches(':hover,:focus-within'))wrap.classList.remove('is-dismissed');},0);},true);
let pendingImport=null,importRequest=0;
document.addEventListener('input',event=>{if(event.target.id==='legend-search'){const q=event.target.value.trim().toLowerCase();document.querySelectorAll('.legend-card').forEach(el=>el.hidden=!!q&&!el.dataset.search.includes(q));}if(event.target.id==='currency-search'){const q=event.target.value.trim();document.querySelectorAll('[data-currency-name]').forEach(el=>el.hidden=!el.dataset.currencyName.includes(q));document.querySelectorAll('.currency-group').forEach(el=>{if(q)el.open=true;});}if(event.target.id==='character-name'||event.target.id==='rename-character-name'){if(event.target.id==='character-name')pendingCharacterName=event.target.value;const value=event.target.value,err=event.target.closest('.character-name-field')?.querySelector('.name-error');if(!err)return;try{if(!value.trim()){err.textContent=event.target.id==='character-name'?'':'角色名称不能为空。';return;}const name=validateCharacterName(value);err.textContent=characterStore.characters.some(c=>c.id!==(event.target.id==='rename-character-name'?activeCharacterId:null)&&c.name===name)?'角色名称已存在。':'';}catch(error){err.textContent=error.message;}}});
document.addEventListener('input',event=>{
  if(formal&&event.target.id==='sand-base-search')filterGearBases(event.target);
  if(event.target.id==='bag-search'){bagQuery=event.target.value;syncInventory();const clear=event.target.closest('.bag-search')?.querySelector('.bag-search-clear');if(clear)clear.hidden=!(bagQuery.trim()||inventoryFilter!=='all'||slotFilter!=='all');}
  if(event.target.id==='shop-search'){
    shopFilters.query=event.target.value;renderShopPanel();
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
  if(['legend-part','legend-type','legend-tier','legend-owned'].includes(el.id)){showLegends(-1,`#${el.id}`);return;}
  if(el.dataset.setting){const setting=el.dataset.setting;const payload=setting==='mine-threshold'?{value:Number(el.value)}:{};const result=perform(state,setting,payload);toast(result.message,!result.ok);save();}
  if(el.id==='loot-filter-preset-select'&&el.value){
    const result=perform(state,'lootFilter',{action:'preset',preset:el.value});
    toast(result.message,!result.ok);
    if(result.ok){save();if(view==='settings')render();else syncInventory();}
    showLootFilter();return;
  }
  if(el.id==='loot-filter-custom-select'&&el.value){
    const result=perform(state,'lootFilter',{action:'select-custom',id:el.value});
    toast(result.message,!result.ok);
    if(result.ok){save();if(view==='settings')render();else syncInventory();}
    showLootFilter();return;
  }
  if(el.id==='loot-filter-file'&&el.files[0]){
    const file=el.files[0];el.value='';
    if(file.size>2000000){toast('过滤器文件过大（最多 2 MB）。',true);return;}
    try{const text=await file.text();const box=$('#loot-filter-text');if(box){box.value=text;box.focus();lootFilterDraftOrigin=null;lootFilterDraftCustomId=null;lootFilterDraftFileName=file.name.replace(/\.filter$/i,'').slice(0,40);}toast('已载入文件，点「应用」命名保存。');}
    catch(error){toast(`读取失败：${error.message}`,true);}
    return;
  }
  if(el.id==='import-file'&&el.files[0]){
    const owner=state,request=++importRequest;pendingImport=null;const file=el.files[0];el.value='';if(file.size>2000000){toast('存档文件过大（最多 2 MB）。',true);return;}
    try{const text=await file.text();if(state!==owner||request!==importRequest||view!=='settings'||$('#modal').open)return;pendingImport=deserializeGame(text);openModal('导入这段旅途？',`Lv.${pendingImport.level} · ${CLASSES.find(c=>c.id===pendingImport.classId).name} · ${ZONES[pendingImport.zoneId].name}`,`<p class="muted">行囊 ${pendingImport.inventory.length} 件 · 击杀 ${num(pendingImport.kills)} · 替换当前进度</p>`,'<button class="btn" data-action="close-modal" autofocus>取消</button><button class="btn primary" data-action="import-confirm">确认导入</button>');}catch(error){toast(`导入失败：${error.message}`,true);}el.value='';
  }
});
document.addEventListener('keydown',event=>{
  if(event.key==='Enter'&&event.target.id==='loot-filter-save-name'){
    event.preventDefault();
    document.querySelector('[data-action="loot-filter-save-confirm"]')?.click();
  }
});
// PoE highlight key: holding Alt shows sockets/gems on all equipment
// (normally hidden until hover). Release/blur hides them again.
document.addEventListener('keydown',event=>{
  if(event.key!=='Alt')return;
  // Never hijack Alt while typing or while a modal is open.
  if(event.target.closest?.('input,select,textarea,[contenteditable]')||$('#modal').open){
    document.body.classList.remove('show-sockets');return;
  }
  event.preventDefault();syncDragMarks();document.body.classList.add('show-sockets');
});
document.addEventListener('keyup',event=>{
  if(event.key==='Alt')document.body.classList.remove('show-sockets');
});
window.addEventListener('blur',()=>document.body.classList.remove('show-sockets'));
document.addEventListener('keydown',event=>{
  const typing=/INPUT|SELECT|TEXTAREA/.test(event.target.tagName);

  if(event.defaultPrevented||!state||typing||$('#modal').open)return;
  if(event.repeat||event.ctrlKey||event.metaKey||event.altKey)return;
  const navKey=NAV_KEYS[Number(event.key)-1];
  if(navKey&&state){view=navKey;render();window.scrollTo({top:0,behavior:'instant'});return;}
  if(event.code==='Space'&&event.target===document.body){event.preventDefault();if(state.expedition.run?.camp)showPanel(expeditionView(state));else act('toggle');lastTick=performance.now();}
  if(event.key.toLowerCase()==='f'&&!event.ctrlKey&&!event.metaKey&&!event.altKey){if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});else document.documentElement.requestFullscreen?.().catch(()=>{});}
});
$('#modal').addEventListener('click',event=>{if(event.target===$('#modal')){const rect=$('#modal').getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)closeModal();}});
window.addEventListener('pagehide',()=>{if(heldState)cancelHeld();flushSave();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(heldState)cancelHeld();flushSave();}else if(state){const delta=(performance.now()-lastTick)/1000;lastTick=performance.now();if(delta>OFFLINE_SETTLEMENT_THRESHOLD_SECONDS&&state.running){const result=estimateOffline(state,delta);updateLive();save();showOffline(result);}else{advanceGame(state,delta);updateLive();}}});
function showOffline(result){
  if(result.seconds<=0||(result.seconds<30&&state.running))return;
  const stopped=state.running?'':state.expedition.run?.camp?`第 ${state.expedition.run.depth} 站已攻克 · 战利品已封存`:state.log.at(-1)?.text||'营火暂停';
  if($('#modal').open){toast(stopped||`离线 ${duration(result.seconds)} · 击败 ${num(result.kills)}`);return;}
  const rows=[[result.kills,'击败','kills'],[result.xp,'经验','xp'],[result.drops||0,'掉落','drops'],[result.uniques||0,'传奇','uniques'],[result.retained||0,'保留','retained'],[result.salvaged||0,'出售','salvaged'],[result.replacements||0,'替换','replacements'],[result.protected||0,'锁定排除','protected'],[result.currency||0,'通货','currency'],[result.items,'行囊净增','items']];openModal('离线结算',duration(result.seconds), `${stopped?`<p class="offline-stop">${esc(stopped)}</p>`:''}<div class="modal-grid offline-detail-grid">${rows.map(([value,label,key])=>`<div class="modal-value" data-offline="${key}" data-tip="${label} ${num(value)}"><strong>${compact(value)}</strong>${label}</div>`).join('')}</div>`,`<button class="btn primary" data-action="close-modal">继续 ${icon('arrow')}</button>`);}

window.render_game_to_text=()=>state?JSON.stringify({view,classId:state.classId,ascendancy:state.ascendancy,level:state.level,xp:state.xp,currency:state.currency,hp:Math.ceil(state.playerHp),mana:Math.floor(state.mana),stats:getStats(state),running:state.running,autoAdvance:state.autoAdvance,expedition:state.expedition,tactics:tacticState(state),zone:currentArea(state).name,zoneId:state.zoneId,highestZone:state.highestZone,zoneKills:state.zoneKills[state.zoneId],enemy:state.enemy,combatRisk:combatRiskData(),inventory:state.inventory.map(i=>({id:i.id,name:i.name,rarity:i.rarity,slot:i.slot,implicit:i.implicit,prefixes:i.prefixes.length,suffixes:i.suffixes.length,quality:i.quality,corrupted:i.corrupted,mirrored:i.mirrored,influences:i.influences,eldritch:i.eldritch})),passivePoints:passivePoints(state),allocated:state.allocated,skillId:state.skillId,gemQuality:state.gemQuality,gems:state.gems,supports:state.supports,flaskCharges:state.flaskCharges,manaFlask:state.manaFlask,maps:state.maps,activeMap:state.activeMap,mapCompletions:state.mapCompletions,mapHunt:state.mapHunt,kills:state.kills,deaths:state.deaths,recovery:state.recovery,log:state.log.slice(-5),combatTelemetry:state.combatTelemetry||[],lastHit:state.lastHit||null,lastWound:state.lastWound||null,lastAllyHit:state.lastAllyHit||state.allies.lastAllyHit||null,experience:experienceRewards(state),equipment:state.equipment,barrier:state.barrier,wardDelay:Math.max(0,state.wardBrokenUntil-state.elapsed),allies:state.allies,rage:state.rage,recoup:state.recoup,fortifyTimer:state.fortifyTimer,fortifyStacks:state.fortifyStacks,flaskHealing:state.flaskHealing,coordinateSystem:'DOM interface; talent map uses a pannable/zoomable SVG viewBox, x right/y down'}):JSON.stringify({view:startScreen,selectedClass:pendingClass,classes:CLASSES.map(c=>c.id),characters:(characterStore?.characters||[]).map(c=>({id:c.id,name:c.name}))});
window.advanceTime=ms=>{if(state)advanceGame(state,Math.max(0,ms)/1000);lastTick=performance.now();updateLive();};
$('#app')?.removeAttribute('aria-busy');
renderCharacters();
if(saveWarning)setTimeout(()=>toast(saveWarning,true),500);

setInterval(()=>{if(document.hidden||!state)return;const now=performance.now(),seconds=(now-lastTick)/1000;lastTick=now;if(seconds>OFFLINE_SETTLEMENT_THRESHOLD_SECONDS&&state.running){const result=estimateOffline(state,seconds);updateLive();save();showOffline(result);return;}advanceGame(state,seconds);updateLive();
  // Paused with nothing queued: skip the 10s autosave instead of
  // re-serializing/validating the whole roster forever. Actions and
  // drags save or queue a save themselves; pagehide/visibility
  // flushes still run unconditionally.
  if(!formal&&Date.now()-lastSave>10000&&(state.running||saveQueued))save();},250);


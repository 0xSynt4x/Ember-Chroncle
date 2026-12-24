import {SLOTS} from './data.mjs';
import {compatibleHands,generateItem,getStats,perform} from './engine.mjs';
import {equipmentRequirements} from '../items/equipment-requirements.mjs';
import {applyBase,basesFor} from '../items/item-bases.mjs';
import {CLASS_RULES,canUseWeapon,weaponFallback} from './class-rules.mjs';
import {affixes,usedAffixGroups} from '../items/source-mods.mjs';
import {makePobMod,pobMod,pobModsForItem,pobModText} from '../items/pob-mods.mjs';
import {canUseSkill,skillFor,skillForId,skillWeaponReason} from '../skills/skill-data.mjs';
import {createGemInstance} from '../skills/gem-instances.mjs';
import {equippedGemGroups} from '../skills/gem-loadout.mjs';

const sides={prefixes:'前缀',suffixes:'后缀'};
const locked=item=>item?.rarity!=='rare'||item.corrupted||item.mirrored;
const removable=a=>!a.fractured&&!a.crafted&&pobMod(a.id)?.source==='explicit';
const fail=message=>({ok:false,message});
function available(item){
  const used=usedAffixGroups(affixes(item));
  return pobModsForItem(item,undefined,used).filter(def=>item[def.side].length<3);
}

function gearSeries(item){
  const groups=new Map();
  for(const def of available(item)){
    if(!groups.has(def.series))groups.set(def.series,[]);
    groups.get(def.series).push(def);
  }
  return [...groups.values()].map(list=>list.sort((a,b)=>a.tier-b.tier));
}

function tierLabel(def){
  const text=pobModText({id:def.id,values:def.ranges.map(range=>range.max)});
  return `T${def.tier} · ${def.level} 级起 · ${text||def.name}`;
}

export function updateGearTiers(select){
  const tier=select.closest('#sand-gear').querySelector('#sand-tier');
  const choices=JSON.parse(select.selectedOptions[0].dataset.tiers);
  tier.replaceChildren(...choices.map(([value,label])=>new Option(label,value)));
}

function trialBases(s,slot){
  const equipment={...s.equipment,[slot]:null};
  const stats=getStats({...s,equipment});
  let withoutOffhand;
  return basesFor(slot).filter(base=>{
    if(base.requirements.level>s.level||base.weaponType&&!canUseWeapon(s.classId,base.weaponType))return false;
    const item={baseId:base.id,slot,weaponType:base.weaponType,prefixes:[],suffixes:[]};
    if(slot==='offhand'&&!compatibleHands(equipment.weapon,item))return false;
    // Replacing the main hand can also remove the attributes on a shield or quiver.
    const dropOffhand=slot==='weapon'&&!compatibleHands(item,equipment.offhand);
    if(dropOffhand)withoutOffhand??=getStats({...s,equipment:{...equipment,offhand:null}});
    return equipmentRequirements(s,item,dropOffhand?withoutOffhand:stats).ok;
  });
}

function noBaseReason(s,slot){
  if(slot==='offhand'){
    if(s.equipment.weapon?.weaponType==='bow'){
      const quivers=basesFor(slot).filter(base=>base.type==='Quiver');
      const firstLevel=Math.min(...quivers.map(base=>base.requirements.level));
      if(s.level<firstLevel)return `使用弓时副手只能装备箭袋，首个箭袋需要 ${firstLevel} 级。`;
    }
    return '当前主手与可用副手不匹配，请更换主手或提高等级与属性。';
  }
  return '当前等级和属性没有可穿戴的基底。';
}

function slotMainGem(s,slot){
  return equippedGemGroups(s).filter(group=>group.equipmentSlot===slot)
    .flatMap(group=>group.active).find(member=>member.instance);
}

function replaceWeaponMainGem(s,instance){
  const main=slotMainGem(s,'weapon');
  if(!main||main.instance.id===instance.id)return false;
  const removed=perform(s,'gem-unsocket',{slot:'weapon',index:main.socketIndex});
  if(!removed.ok)return false;
  return perform(s,'gem-socket',{slot:'weapon',index:main.socketIndex,id:instance.id}).ok;
}

// Trial weapons keep the socketed gems. When the main gem cannot use the
// trial weapon, swap in the weapon fallback gem (the engine records the
// original skill in savedLink) and swap the original instance back when a
// compatible weapon returns, so supports and gem progress are preserved.
function reconcileSandboxWeaponSkill(s){
  const main=slotMainGem(s,'weapon');
  if(!main)return;
  const weaponType=s.equipment.weapon?.weaponType;
  if(s.savedLink){
    const fallback=weaponFallback(weaponType);
    if(!fallback||main.definition.id===fallback)return;
    if(main.definition.id!==s.savedLink.skillId&&main.definition.id!==s.sandboxSavedGem?.fallbackId)return;
    const savedInstanceId=main.definition.id===s.savedLink.skillId
      ?main.instance.id:s.sandboxSavedGem?.instanceId;
    const socketed=new Set(equippedGemGroups(s).flatMap(group=>group.members)
      .map(member=>member.instance?.id));
    const instance=Object.values(s.gemInstances??{})
      .find(gem=>gem.definitionId===fallback&&!socketed.has(gem.id))
      ??createGemInstance(s,fallback);
    if(replaceWeaponMainGem(s,instance)){
      s.sandboxSavedGem={instanceId:savedInstanceId,fallbackId:fallback};
    }
    return;
  }
  const saved=s.sandboxSavedGem;
  if(!saved)return;
  if(main.definition.id!==saved.fallbackId){delete s.sandboxSavedGem;return;}
  const original=s.gemInstances?.[saved.instanceId];
  if(!original||!canUseSkill(skillForId(original.definitionId),weaponType))return;
  if(replaceWeaponMainGem(s,original))delete s.sandboxSavedGem;
}

export function editGear(s,{slot,op,mod,tier,baseId=''}={}){
  if(s?.sandbox!==true)return fail('只能在沙盒中试配。');
  if(!SLOTS.some(d=>d.id===slot)||!s.equipment)return fail('请选择装备部位。');
  const item=s.equipment[slot];
  if(op==='blank'){
    if(!Number.isInteger(s.level)||s.level<1||s.level>100)return fail('角色等级无效。');
    const bases=trialBases(s,slot);
    const base=bases.find(candidate=>candidate.id===baseId);
    if(!bases.length)return fail(noBaseReason(s,slot));
    if(baseId!==''&&!base)return fail('请选择满足部位、职业、等级和属性要求的基底。');
    const currentType=canUseWeapon(s.classId,item?.weaponType)?item.weaponType:CLASS_RULES[s.classId]?.weapon;
    const preferred=base??bases.find(candidate=>candidate.weaponType===currentType)??bases[0];
    const type=preferred.weaponType;
    if(slot==='weapon'&&!type)return fail('当前职业无适用主手。');
    // 试配不推进战斗随机流；同等级同部位重新生成时，基底保持一致。
    const trial={seed:75,sequence:s.sequence};
    const blank=generateItem(trial,s.level,'normal',slot,type);
    if(base)applyBase(blank,base);
    else if(!bases.some(candidate=>candidate.id===blank.baseId))applyBase(blank,preferred);
    blank.rarity='rare';blank.name=`试制 · ${blank.baseName}`;
    // 用临时行囊执行正常穿戴。换下的装备随临时行囊一同丢弃，但试配装备
    // 继承原装备的插槽与宝石，避免换基底后主技能无宝石可用。
    const previousSockets=item?.sockets?structuredClone(item.sockets):null;
    const inventory=s.inventory;
    try{
      s.inventory=[blank];
      const result=perform(s,'equip',{id:blank.id,slot});
      if(result.ok){
        s.sequence=trial.sequence;
        // The swapped-out item sits in the temporary inventory; discard it
        // before transferring its sockets so gem instances are not
        // referenced by two items at once.
        s.inventory=[];
        if(previousSockets){
          s.equipment[slot].sockets=previousSockets;
          // Re-socketing the main gem resyncs the skill/support projection.
          const main=slotMainGem(s,slot);
          if(main){
            const removed=perform(s,'gem-unsocket',{slot,index:main.socketIndex});
            if(removed.ok)perform(s,'gem-socket',{slot,index:main.socketIndex,id:main.instance.id});
          }
        }
        if(slot==='weapon')reconcileSandboxWeaponSkill(s);
      }
      return result;
    }finally{
      s.inventory=inventory;
    }
  }
  if(locked(item))return fail('请先生成空白稀有装备。');
  if(op==='remove'){
    for(const side of Object.keys(sides)){
      const affix=item[side].find(a=>a.id===mod&&removable(a));
      if(!affix)continue;
      s.equipment={...s.equipment,[slot]:{...item,[side]:item[side].filter(a=>a!==affix)}};
      return {ok:true,message:`已移除「${affix.name}」。`};
    }
    return fail('没有可移除的对应普通词缀。');
  }
  if(op!=='add')return fail('未知试配操作。');
  const choices=available(item).filter(def=>def.series===mod||def.id===mod);
  if(!choices.length)return fail('词缀不适用、同组重复或该侧已满。');
  const rank=choices.find(def=>def.tier===tier||String(def.tier)===tier);
  if(!rank)return fail('请选择该装备等级可用的阶级。');
  const {side,id,name}=rank;
  const affix=makePobMod(item,id,()=>.999999);
  s.equipment={...s.equipment,[slot]:{...item,[side]:[...item[side],affix]}};
  return {ok:true,message:`已添加 T${rank.tier}「${name}」。`};
}

export function filterGearBases(input){
  const panel=input.closest('#sand-gear');
  const select=panel.querySelector('#sand-base');
  const query=input.value.trim().toLowerCase();
  const [automatic,...choices]=select.options;
  for(const choice of choices){
    choice.hidden=!choice.textContent.toLowerCase().includes(query);
    choice.disabled=choice.hidden;
  }
  const first=choices.find(choice=>!choice.hidden);
  const empty=!first;
  automatic.textContent=empty?'没有匹配的基底':'自动选择基底';
  automatic.hidden=Boolean(query&&first);
  select.disabled=empty;
  panel.querySelector('[data-op="blank"]').disabled=empty;
  if(!query||empty)select.value='';
  else if(!choices.some(option=>option.value===select.value&&!option.hidden))select.value=first.value;
}

export function gearView(s,esc,slot='helmet'){
  if(s?.sandbox!==true)return '';
  if(!SLOTS.some(d=>d.id===slot))slot='helmet';
  const item=s.equipment[slot],editable=!locked(item),options=editable?gearSeries(item):[];
  const weaponReason=skillWeaponReason(skillFor(s),s.equipment);
  const row='display:flex;align-items:center;gap:8px;flex-wrap:wrap';
  const field='flex:1 1 9rem;min-width:0;max-width:100%;min-height:44px';
  const button='type="button" class="btn small" data-action="sand-gear" style="min-height:44px"';
  const bases=trialBases(s,slot).sort((a,b)=>a.requirements.level-b.requirements.level);
  const disabled=bases.length?'':' disabled';
  const baseOptions=bases.map(base=>`<option value="${esc(base.id)}"${base.id===item?.baseId?' selected':''}>${esc(base.name)} · ${base.requirements.level} 级 · ${esc(base.english)}</option>`).join('');
  const lines=editable?Object.entries(sides).map(([side,label])=>item[side].map(a=>{
    return `<div style="${row}"><span style="flex:1;min-width:0">${label} T${a.tier} · ${esc(pobModText(a)||a.name)}</span>${removable(a)?`<button ${button} data-op="remove" data-mod="${esc(a.id)}" aria-label="移除${esc(a.name)}">移除</button>`:'<small>固定</small>'}</div>`;
  }).join('')).join(''):'';
  const modOptions=options.map(list=>{
    const def=list[0];
    const labels=list.map(entry=>[entry.tier,tierLabel(entry)]);
    const title=def.effects.map(effect=>effect.label||effect.text).join(' · ');
    return `<option value="${esc(def.series)}" data-tiers="${esc(JSON.stringify(labels))}">${sides[def.side]} · ${esc(title||def.name)}</option>`;
  }).join('');
  const tierOptions=options[0]?.map(def=>`<option value="${def.tier}">${esc(tierLabel(def))}</option>`).join('');
  return `<details id="sand-gear" class="panel bench-panel" style="min-width:0;overflow-wrap:anywhere"><summary>装备试配</summary>
    <div style="display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding-block:8px">
      <div style="${row}"><select class="select" id="sand-slot" aria-label="装备部位" style="${field}">${SLOTS.map(d=>`<option value="${d.id}"${slot===d.id?' selected':''}>${d.name}</option>`).join('')}</select>
        <input type="search" class="select" id="sand-base-search" aria-label="搜索装备基底" aria-controls="sand-base" placeholder="中文名或英文名" style="${field}"${disabled}></div>
      <div style="${row}"><select class="select" id="sand-base" aria-label="装备基底及需求等级" style="${field}"${disabled}><option value="">${bases.length?'自动选择基底':'暂无可用基底'}</option>${baseOptions}</select>
        <button ${button} data-op="blank"${disabled}>${item?'替换为':'生成'}空白稀有装备</button></div>
      ${bases.length?'':`<small>${esc(noBaseReason(s,slot))}</small>`}
      ${weaponReason?`<p class="notice">主技能暂停：${esc(weaponReason)}。</p>`:''}
      <strong>${item?`${esc(item.name)} · ${item.level} 级`:'此部位尚未装备'}</strong>
      ${lines}
      <small>${editable?`前缀 ${item.prefixes.length}/3 · 后缀 ${item.suffixes.length}/3 · ${options.length?'取所选阶级上限':'无可添加词缀'}`:'生成后可添加普通词缀，仅替换沙盒内的装备。'}</small>
      <select class="select" id="sand-mod" aria-label="普通词缀" style="${field};width:100%" ${options.length?'':'disabled'}>${modOptions||'<option>暂无可选词缀</option>'}</select>
      <div style="${row}"><select class="select" id="sand-tier" aria-label="词缀阶级" style="${field}" ${options.length?'':'disabled'}>${tierOptions||'<option>阶级</option>'}</select>
        <button ${button} data-op="add" ${options.length?'':'disabled'}>添加词缀</button></div>
    </div></details>`;
}

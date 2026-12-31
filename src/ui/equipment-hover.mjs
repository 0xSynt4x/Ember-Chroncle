import {escHtml as esc} from '../core/util.mjs';

// Disabled buttons cannot take hover, so the reason tip rides on a
// wrapper span. One helper for every disabled-button tip (bench,
// flask craft, ascendancy) instead of hand-written spans per page.
export const tipWrapHtml=(tip,inner)=>tip
  ?`<span class="tip-wrap" data-tip="${esc(tip)}">${inner}</span>`:inner;

// Keep the trigger clickable, even when the detail card is taller than either gap.
const margin=8,gap=4;
export function previewPlacement(box,width,height,vw,vh){
  const right=vw-margin,bottom=vh-margin;
  const clamp=(x,max)=>Math.max(margin,Math.min(x,max));
  const below=bottom-box.bottom-gap,above=box.top-gap-margin;
  const left=clamp(box.left,right-width);
  if(height<=below)return {left,top:box.bottom+gap,maxHeight:vh-2*margin};
  if(height<=above)return {left,top:box.top-gap-height,maxHeight:vh-2*margin};
  const top=clamp(box.top,bottom-height);
  if(box.right+gap+width<=right)return {left:box.right+gap,top,maxHeight:vh-2*margin};
  if(box.left-gap-width>=margin)return {left:box.left-gap-width,top,maxHeight:vh-2*margin};
  return {left,top:below>=above?box.bottom+gap:margin,maxHeight:Math.max(0,below,above)};
}

// Compare pair ordering: the candidate （新装备） sits on the mouse side,
// the worn piece （已装备） on the far side. Pointer left of the card
// centre means the near side is left, and vice versa. Edge flipping is
// previewPlacement's job (the card always stays on screen); ordering
// follows the pointer after placement, so a flipped card still puts
// the candidate nearest the mouse.
export function compareNearSide(pointerX,left,width){
  return pointerX<=left+width/2?'left':'right';
}

// One lazy preview for equipment and gems. Delegation also covers replaced cards.
export function equipmentHover({getItem,content,extraSelector,extraContent,extraClass,onHide}){
  const items='[data-hover-item]';
  const selector=extraSelector?`${items},${extraSelector}`:items;
  const tip=document.createElement('div');
  tip.id='equipment-affixes';tip.tabIndex=-1;tip.setAttribute('role','tooltip');
  tip.style.overscrollBehavior='contain';
  const popovers=typeof tip.showPopover==='function';
  if(popovers)tip.setAttribute('popover','manual');else tip.hidden=true;
  document.body.append(tip);
  let current=null,html='',hideTimer,keyboard=false,advanced=false;
  let equipmentAnchor,pointerX=null;
  // Esc suppression: closing a card with Escape must not let the same
  // cell immediately re-pop it while the pointer/focus is still on it
  // (moving within the cell refires pointerover from child elements).
  // Suppressed by trigger key (survives re-render replacing the node)
  // until the pointer or focus actually leaves that trigger; explicit
  // showFor/toggleExtra (touch tap, tooltip button) bypass it.
  let suppressed=null,suppressedKey='';
  const triggerKey=el=>el?[
    el.hasAttribute('data-hover-item')?`item:${el.dataset.id}`:'',
    el.dataset.gemInstance?`gem:${el.dataset.gemInstance}`:'',
    el.dataset.gemTile?`tile:${el.dataset.gemTile}:${el.dataset.id||''}`:'',
    el.dataset.tip?`tip:${el.dataset.tip}`:'',
    el.dataset.flaskTip?`flask:${el.dataset.flaskTip}`:'',
    el.dataset.currencyTooltip?`currency:${el.dataset.currencyTooltip}:${el.dataset.id||''}`:'',
    el.dataset.shopGem?`shop:${el.dataset.shopGem}`:'',
    el.dataset.action?`action:${el.dataset.action}:${el.dataset.id||''}`:'',
  ].filter(Boolean).join('|')||el.className:'';
  function clearSuppression(){suppressed=null;suppressedKey='';}
  const altBlocked=event=>!!event.target?.closest?.('input,select,textarea,[contenteditable]')
    ||!!document.querySelector('#modal')?.open;
  function hide(){
    clearTimeout(hideTimer);
    if(!current)return;
    const previous=current;
    if(popovers)tip.hidePopover();else tip.hidden=true;
    const ids=previous.getAttribute('aria-describedby')?.split(/\s+/).filter(id=>id!==tip.id);
    if(ids?.length)previous.setAttribute('aria-describedby',ids.join(' '));else previous.removeAttribute('aria-describedby');
    current=null;keyboard=false;equipmentAnchor=undefined;
    onHide?.(previous);
  }
  function position(){
    const box=current.getBoundingClientRect(),vw=document.documentElement.clientWidth,vh=document.documentElement.clientHeight;
    if(box.bottom<=0||box.top>=vh||box.right<=0||box.left>=vw||!box.width||!box.height)return hide();
    if(current.matches(items))equipmentAnchor=box;
    // 100vw can include a classic scrollbar. Measure the usable width instead.
    tip.style.maxWidth='';
    tip.style.maxHeight=`${vh-2*margin}px`;
    if(tip.offsetWidth>vw-2*margin)tip.style.maxWidth=`${vw-2*margin}px`;
    const {left,top,maxHeight}=previewPlacement(box,tip.offsetWidth,tip.offsetHeight,vw,vh);
    tip.style.left=`${left}px`;tip.style.top=`${top}px`;tip.style.maxHeight=`${maxHeight}px`;
    if(tip.querySelector('.plates.paired')){
      const near=pointerX??(box.left+box.width/2);
      tip.dataset.compareNear=compareNearSide(near,left,tip.offsetWidth);
    }else delete tip.dataset.compareNear;
  }
  const tipOpen=()=>popovers?tip.matches(':popover-open'):!tip.hidden;
  function refresh(){
    if(!current)return;
    if(!current.isConnected||!current.matches(selector))return hide();
    let next,equipment;
    try{
      equipment=current.matches(items);
      const item=equipment&&getItem(current.dataset.id);
      next=equipment?(item&&content(item,current,advanced)):extraContent(current);
    }catch(error){
      // 内容生成抛错不能把 current 卡死：清掉触发器，下次移入重试，
      // 否则该格此后怎么悬停都不出弹窗（2026-12-31 项链无弹窗）。
      console.error('equipment hover content failed',error);
      return hide();
    }
    if(!next)return hide();
    tip.className=`equipment-tooltip ${equipment?'equipment-preview':extraClass?.(current)||'gem-tooltip'}`;
    if(next!==html){tip.innerHTML=html=next;}
    if(popovers){if(!tip.matches(':popover-open'))tip.showPopover();}else tip.hidden=false;
    position();
  }
  function show(trigger,focus,explicit=false){
    if(focus)pointerX=null;
    if(document.body.classList.contains('item-held'))return;
    if(!explicit&&suppressedKey&&triggerKey(trigger)===suppressedKey)return;
    if(explicit)clearSuppression();
    clearTimeout(hideTimer);
    if(trigger!==current){
      hide();current=trigger;
      const description=trigger.getAttribute('aria-describedby');
      trigger.setAttribute('aria-describedby',description?`${description} ${tip.id}`:tip.id);
      refresh();tip.scrollTop=0;
    }else if(!tipOpen())refresh();
    keyboard=!!current&&focus;
  }
  function toggleExtra(trigger,open,focus=true){
    if(!trigger?.matches(extraSelector||'')||!extraContent)return;
    if(open)show(trigger,focus,true);
    else if(current===trigger)hide();
  }
  // 悬浮框不做停留（用户定版）：鼠标离开触发格立即消失，框本身不接收鼠标。
  function deferHide(){
    clearTimeout(hideTimer);
    if(!keyboard)hide();
  }
  // Nested triggers (PoE-style paper doll): a socketed gem sits inside
  // the equipment cell, so equipment -> gem and gem -> equipment must
  // swap cards without leaving the cell. closest() resolves the
  // innermost trigger; any change of trigger shows the new card, and
  // pointerout only hides when the pointer is not heading into another
  // trigger (pointerover handles that switch). Leaving to nowhere
  // hides immediately — never pinned.
  document.addEventListener('pointerover',event=>{
    if(event.pointerType==='touch')return;
    pointerX=event.clientX;
    const trigger=event.target.closest(selector);
    if(trigger&&trigger!==current)show(trigger,false);
    else if(trigger&&trigger===current){if(tipOpen())position();else refresh();}
  });
  document.addEventListener('pointermove',event=>{
    if(event.pointerType==='touch'||!current?.matches(items))return;
    pointerX=event.clientX;
    if(tip.querySelector('.plates.paired')){
      const rect=tip.getBoundingClientRect();
      tip.dataset.compareNear=compareNearSide(pointerX,rect.left,rect.width);
    }
  });
  document.addEventListener('pointerout',event=>{
    // Leaving the Esc-suppressed trigger (to anywhere, including a
    // nested/other trigger) re-arms it; returning later shows again.
    if(suppressedKey){
      const from=event.target.closest?.(selector);
      const to=event.relatedTarget?.closest?.(selector);
      if(from&&triggerKey(from)===suppressedKey&&(!to||triggerKey(to)!==suppressedKey)
        &&!suppressed?.contains(event.relatedTarget))clearSuppression();
    }
    if(!current?.contains(event.target)||current.contains(event.relatedTarget))return;
    if(event.relatedTarget?.closest?.(selector))return;
    deferHide();
  });
  document.addEventListener('focusin',event=>{
    if(!event.target.matches?.(':focus-visible'))return;
    if(event.target.matches(selector))show(event.target,true);
    // Empty socket button (skill doll): counts as equipment, so focus
    // shows the ancestor equipment card — same as hovering it. Filled
    // sockets match the selector themselves and show the gem card.
    else if(event.target.closest?.('.gem-socket.empty')){
      const equipment=event.target.closest(items);
      if(equipment)show(equipment,true);
      else if(current&&!tip.contains(event.target))hide();
    }
    else if(current&&!tip.contains(event.target))hide();
  });
  document.addEventListener('focusout',event=>{
    if(suppressedKey&&triggerKey(event.target.closest?.(selector)||event.target)===suppressedKey
      &&!suppressed?.contains(event.relatedTarget))clearSuppression();
    if(event.target===current){keyboard=false;deferHide();}
  });
  function setAdvanced(on){
    if(advanced===on)return;
    advanced=on;
    if(current?.matches(items))refresh();
  }
  document.addEventListener('keyup',event=>{if(event.key==='Alt')setAdvanced(false);});
  document.addEventListener('keydown',event=>{
    // Alt advanced view: never while typing or a modal is open.
    if(event.key==='Alt')setAdvanced(!altBlocked(event));
    if(!current)return;
    if(event.key==='Escape'){suppressed=current;suppressedKey=triggerKey(current);return hide();}
    if(event.target!==current||event.altKey||event.ctrlKey||event.metaKey||tip.scrollHeight<=tip.clientHeight)return;
    const step={ArrowDown:36,ArrowUp:-36,PageDown:tip.clientHeight,PageUp:-tip.clientHeight}[event.key];
    if(step){event.preventDefault();tip.scrollTop+=step;}
  });
  document.addEventListener('click',event=>{if(!current?.contains(event.target)&&!tip.contains(event.target))hide();},true);
  document.addEventListener('scroll',event=>{
    if(!current||tip.contains(event.target))return;
    if(keyboard)return position();
    // An earlier scroll can be delivered after the equipment preview opens.
    if(equipmentAnchor){
      const box=current.getBoundingClientRect();
      if(box.top===equipmentAnchor.top&&box.left===equipmentAnchor.left)return;
    }
    hide();
  },true);
  window.addEventListener('resize',()=>{if(current)position();});
  window.addEventListener('blur',()=>{advanced=false;hide();});
  // 触屏点按查看（无 hover）：app 在点按拿起前先调 showFor 显示卡，
  // 已显示同一件时第二次点按才拿起（拿起时 hide）。点别处由 click 捕获关闭。
  function showFor(trigger){pointerX=null;if(trigger?.matches(selector))show(trigger,false,true);}
  return {hide,sync:refresh,refresh,toggleExtra,showFor,current:()=>current};
}

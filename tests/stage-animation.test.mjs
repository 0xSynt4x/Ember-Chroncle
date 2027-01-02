import test, {afterEach} from 'node:test';
import assert from 'node:assert/strict';

// Run the real stage renderer against a tiny DOM/WAAPI surface. Animation
// records let these tests distinguish actor actions from impacts and numbers.
class Animation {
  constructor(frames,options){
    this.frames=frames;this.options=options;this.playState='running';
    this.listeners=new Map();this.pauses=0;this.plays=0;this.cancels=0;
  }
  addEventListener(type,listener){
    const listeners=this.listeners.get(type)||[];listeners.push(listener);this.listeners.set(type,listeners);
  }
  cancel(){this.playState='idle';this.cancels++;for(const listener of this.listeners.get('cancel')||[])listener();}
  pause(){this.playState='paused';this.pauses++;}
  play(){this.playState='running';this.plays++;}
}
class Node {
  constructor(className='',tagName='div'){
    this.className=className;this.tagName=tagName;this.children=[];this.parentElement=null;this.dataset={};this.animations=[];
    this.style={setProperty(name,value){this[name]=value;},removeProperty(name){delete this[name];}};
    this.classList={
      contains:name=>this.className.split(/\s+/).includes(name),
      add:(...names)=>{for(const name of names)this.classList.toggle(name,true);},
      toggle:(name,force)=>{
        const names=new Set(this.className.split(/\s+/).filter(Boolean));
        const add=force===undefined?!names.has(name):!!force;
        if(add)names.add(name);else names.delete(name);this.className=[...names].join(' ');return add;
      },
    };
  }
  append(node){node.remove();this.children.push(node);node.parentElement=this;}
  remove(){if(this.parentElement){const parent=this.parentElement;parent.children.splice(parent.children.indexOf(this),1);this.parentElement=null;}}
  replaceChildren(){for(const child of [...this.children])child.remove();}
  get firstElementChild(){return this.children[0]||null;}
  set innerHTML(value){
    this._html=value;this.replaceChildren();
    // Only enemy artwork is queried from generated markup in these scenarios.
    if(this.classList.contains('rival')&&value)this.append(new Node('foe-art'));
  }
  get innerHTML(){return this._html||'';}
  matches(selector){
    const excluded=selector.match(/:not\(\.([\w-]+)\)$/);
    if(excluded){if(this.classList.contains(excluded[1]))return false;selector=selector.slice(0,excluded.index);}
    return selector.startsWith('.')?this.classList.contains(selector.slice(1)):selector===this.tagName;
  }
  closest(selector){for(let node=this;node;node=node.parentElement)if(node.matches(selector))return node;return null;}
  querySelectorAll(selector){
    const space=selector.indexOf(' ');
    if(space>=0)return this.querySelectorAll(selector.slice(0,space)).flatMap(node=>node.querySelectorAll(selector.slice(space+1)));
    return this.children.flatMap(child=>[...(child.matches(selector)?[child]:[]),...child.querySelectorAll(selector)]);
  }
  querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  animate(frames,options){const animation=new Animation(frames,options);this.animations.push(animation);return animation;}
  getBoundingClientRect(){throw Error('An empty summon party must not measure layout.');}
  get clientWidth(){throw Error('An empty summon party must not measure layout.');}
}

globalThis.window={matchMedia:()=>({matches:false})};
let arena;
globalThis.document={hidden:false,querySelector:selector=>selector==='.stage'?arena:null,createElement:tag=>new Node('',tag)};
const {updateStage,clearStageAnimations,DAMAGE_FLOAT_MS}=await import('../src/game/stage.mjs');
afterEach(()=>clearStageAnimations(arena));

function fixture(mode='independent'){
  arena=new Node('stage');
  const floor=new Node('stage-floor');arena.append(floor);
  const nodes={};
  for(const name of ['summon-party','player','rival','skill-trace','contact','damage-float-layer']){
    nodes[name]=new Node(name);floor.append(nodes[name]);
  }
  nodes.swing=new Node('swing');nodes.player.append(nodes.swing);
  const state={running:true,elapsed:1,zoneId:0,expedition:{run:null},kills:0,
    enemy:{name:'测试怪物',isBoss:false},allies:{mode:'off',units:[],hits:0,deaths:0},
    damageFloatMode:mode,damageFloatEvents:[]};
  const tactics={ward:{remaining:0},flare:{remaining:0},heavy:false,exposed:false};
  const render=()=>updateStage(state,tactics,{});
  render();
  return {state,nodes,render,layer:nodes['damage-float-layer']};
}
function damage(state,parts,events=[]){
  state.elapsed+=.25;
  state.damageFloat={at:state.elapsed,direct:0,dot:0,dotParts:{},ally:0,critDirect:0,...parts};
  state.damageFloatEvents.push(...events.map(event=>({at:state.elapsed,...event})));
}
function action(state,who='player',seq=1){
  const event={seq,at:state.elapsed,tags:['攻击','近战'],interval:.25};
  if(who==='enemy'){event.enemy=state.enemy;state.lastEnemyAction=event;}
  else state.lastPlayerAction=event;
}

test('pure DoT keeps independent numbers without actor, contact or knockback animations',()=>{
  const {state,nodes,render,layer}=fixture();
  for(let seq=1;seq<=3;seq++){
    damage(state,{dot:7,dotParts:{poison:7}},[{seq,kind:'dot',category:'poison',amount:7}]);render();
  }
  for(const name of ['player','rival','swing','skill-trace','contact'])assert.equal(nodes[name].animations.length,0,name);
  assert.equal(nodes.rival.querySelector('.foe-art').animations.length,0);
  assert.equal(layer.children.length,3);
  assert.ok(layer.children.every(node=>node.classList.contains('dot-poison')&&node.textContent==='毒持续 7'));
  assert.ok(layer.children.every(node=>node.animations[0].options.duration===DAMAGE_FLOAT_MS));
});

test('merged numbers include DoT-only and summon-only damage without player actions',()=>{
  const {state,nodes,render,layer}=fixture('merged');
  damage(state,{dot:11,dotParts:{fire:11}});render();
  damage(state,{ally:23});render();
  assert.equal(nodes.player.animations.length,0);
  assert.equal(nodes.rival.animations.length,0);
  assert.equal(layer.children.length,2);
  assert.match(layer.children[0].innerHTML,/火焰持续 11/);
  assert.match(layer.children[1].innerHTML,/召唤 23/);
});

test('a real player action animates without damage and is consumed exactly once',()=>{
  const {state,nodes,render,layer}=fixture();
  state.elapsed+=.25;action(state);state.lastPlayerAction.interval=.1;render();
  assert.equal(nodes.player.animations.length,1);
  assert.equal(nodes.swing.animations.length,1);
  assert.equal(nodes['skill-trace'].animations.length,1);
  assert.equal(nodes.player.animations[0].options.duration,90,'fast actions finish within their own cadence');
  assert.equal(nodes.contact.animations.length,0,'a miss has no damage impact');
  assert.equal(layer.children.length,0);
  render();state.elapsed+=.1;render();
  assert.equal(nodes.player.animations.length,1,'the same action must not restart an unfinished animation');
});

test('one action with multiple damage events produces one actor movement and all numbers',()=>{
  const {state,nodes,render,layer}=fixture();
  damage(state,{direct:9,dot:4,dotParts:{poison:4}},[
    {seq:1,kind:'direct',amount:3},{seq:2,kind:'direct',amount:6},
    {seq:3,kind:'dot',category:'poison',amount:4},
  ]);
  action(state);render();render();
  assert.equal(nodes.player.animations.length,1);
  assert.equal(nodes.contact.animations.length,1);
  assert.equal(layer.children.length,3);
  damage(state,{direct:5},[{seq:4,kind:'direct',amount:5}]);render();
  assert.equal(nodes.player.animations.length,1,'a delayed hit must not create another player action');
  assert.equal(nodes.contact.animations.length,2);
  assert.equal(layer.children.length,4);
});

test('player DoT or self-damage keeps wound numbers without making the enemy attack',()=>{
  const {state,nodes,render,layer}=fixture();
  for(let i=0;i<3;i++){
    state.elapsed+=.25;state.lastWound={at:state.elapsed,amount:2,kind:i===2?'scold':'dot'};render();
  }
  assert.equal(nodes.rival.animations.length,0);
  assert.equal(nodes.player.animations.length,0);
  assert.equal(layer.children.length,3);
  assert.ok(layer.children.every(node=>node.classList.contains('wound-num')));
});

test('hidden numbers preserve both actors real actions including a blocked enemy hit',()=>{
  const {state,nodes,render,layer}=fixture('hidden');
  damage(state,{direct:8,dot:2},[{seq:1,kind:'direct',amount:8},{seq:2,kind:'dot',amount:2}]);
  action(state);action(state,'enemy');state.lastWound={at:state.elapsed,amount:0,absorbed:0};render();
  assert.equal(nodes.player.animations.length,1);
  assert.equal(nodes.rival.animations.length,1);
  assert.equal(nodes.contact.animations.length,1);
  assert.equal(layer.children.length,0);
});

test('stale actions and an action belonging to a previous enemy are not replayed',()=>{
  const {state,nodes,render}=fixture();
  state.lastPlayerAction={seq:1,at:state.elapsed-1,tags:['攻击'],interval:1};
  state.lastEnemyAction={seq:1,at:state.elapsed,enemy:{name:'前一个敌人'}};render();
  assert.equal(nodes.player.animations.length,0);
  assert.equal(nodes.rival.animations.length,0);
});

test('pause and resume preserve live animation progress without replaying consumed events',()=>{
  const {state,nodes,render,layer}=fixture();
  damage(state,{dot:2},[{seq:1,kind:'dot',amount:2}]);action(state);action(state,'enemy');render();
  const live=[nodes.player.animations[0],nodes.rival.animations[0],layer.children[0].animations[0]];
  state.running=false;render();
  assert.ok(arena.classList.contains('motion-paused'));
  assert.ok(live.every(animation=>animation.playState==='paused'&&animation.pauses===1));
  state.running=true;render();
  assert.ok(!arena.classList.contains('motion-paused'));
  assert.ok(live.every(animation=>animation.playState==='running'&&animation.plays===1));
  assert.equal(nodes.player.animations.length,1);
  assert.equal(nodes.rival.animations.length,1);
  assert.equal(layer.children.length,1);
});

test('clearStageAnimations cancels active and paused effects and forgets consumed stage state',()=>{
  const {state,nodes,render,layer}=fixture();
  damage(state,{direct:6},[{seq:1,kind:'direct',amount:6}]);action(state);action(state,'enemy');render();
  const live=[nodes.player.animations[0],nodes.rival.animations[0],nodes.swing.animations[0],
    nodes['skill-trace'].animations[0],nodes.contact.animations[0],
    nodes.rival.querySelector('.foe-art').animations[0],layer.children[0].animations[0]];
  state.running=false;render();clearStageAnimations();
  assert.ok(live.every(animation=>animation.playState==='idle'&&animation.cancels===1));
  state.running=true;render();
  assert.ok(live.every(animation=>animation.plays===0),'cleared effects cannot resume');
  assert.equal(nodes.player.animations.length,1,'remounting does not replay the last action');
});

test('summons animate their own lastAttackAt and never turn received damage into an attack',()=>{
  const {state,nodes,render}=fixture();
  // Use two existing melee units so the real summon synchronizer runs without
  // needing markup parsing or a vacancy node in this minimal DOM.
  Object.defineProperty(arena,'clientWidth',{value:800});
  nodes.player.getBoundingClientRect=()=>({width:100});
  const units=[1,2].map(id=>({id:'summon-'+id,kind:'skeleton',hp:100,maxHp:100,
    interval:1,timer:.75,lastHitAt:null,lastAttackAt:null,attackMode:'melee'}));
  state.allies={mode:'pack',units,hits:0,deaths:0};
  const arts=units.map(unit=>{
    const node=new Node('summon-unit summon-skeleton');
    Object.assign(node.dataset,{unit:unit.id,kind:'skeleton',variant:'base',family:'',actor:''});
    const art=new Node('summon-art'),health=new Node('summon-health');health.append(new Node('','b'));
    node.append(art);node.append(health);node.append(new Node('summon-time'));
    nodes['summon-party'].append(node);return art;
  });
  render();
  assert.ok(arts.every(art=>art.animations.length===0));
  state.elapsed+=.25;
  units[0].lastHitAt=state.elapsed;units[0].timer=.1;state.allies.hits++;
  render();
  assert.ok(arts.every(art=>art.animations.length===0),
    'an incoming hit and another unit changing the aggregate hit counter must not create an attack');
  state.elapsed+=.25;units[0].lastAttackAt=state.elapsed;state.allies.hits++;
  render();
  assert.equal(arts[0].animations.length,1,'the unit actual action starts its own attack');
  assert.equal(arts[1].animations.length,0,'the other unit remains idle');
  render();state.elapsed+=.5;render();
  assert.equal(arts[0].animations.length,1,'periodic summon synchronization cannot replay an action');
  state.elapsed+=.25;units[1].lastAttackAt=state.elapsed;state.allies.hits++;
  render();
  assert.equal(arts[1].animations.length,1,'the second unit animates only when it acts');
});

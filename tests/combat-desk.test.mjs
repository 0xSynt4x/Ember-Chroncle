import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGame,getStats} from '../src/core/engine.mjs';

const empty=()=>'';
async function loadField(t){
  globalThis.window={matchMedia:()=>({matches:true})};
  t.after(()=>{delete globalThis.window;delete globalThis.document;});
  return import('../src/game/field.mjs');
}
const view=(field,s)=>field(s,{icon:empty,esc:String,hint:empty,landscape:empty,recentLoot:empty,logLines:empty});

test('战斗控制栏：无自动喝药开关，功能入口齐全',async t=>{
  const {field,routeTools}=await loadField(t);
  const s=createGame('ranger',7);
  const html=view(field,s);
  assert.doesNotMatch(html,/自动喝药/);
  assert.doesNotMatch(html,/data-setting="autoFlask"/);
  for(const marker of ['id="battle-toggle"','踏入荒野','id="auto-flare"','自动燃烬','id="auto-ward"','自动护幕',
    'id="auto-flask"','id="flask-label"','id="auto-advance"','自动推进','id="rest-heal"','休整',
    'data-action="battle-detail"','战报','data-action="bounties"','首领悬赏','data-action="expedition"',
    '星烬远征','data-view="maps"','世界图鉴','id="enemy-intent"','id="intent-clock"','id="combat-feedback"'])
    assert.ok(html.includes(marker),`缺 ${marker}`);
  s.running=true;
  assert.match(view(field,s),/暂停战斗/);
  assert.doesNotMatch(routeTools(s,empty,true),/data-view="maps"/,'图鉴页不链回自己');
});

test('药剂牌按每瓶设置显示：自动瓶数、充能、手动与未装',async t=>{
  const {field,syncField}=await loadField(t);
  const s=createGame('ranger',8);
  const els=new Map();
  const make=()=>({textContent:'',innerHTML:'',title:'',disabled:false,dataset:{},style:{setProperty(){}},
    classList:{_set:new Set(),toggle(name,on){on?this._set.add(name):this._set.delete(name);},contains(name){return this._set.has(name);}},
    parentElement:{classList:{toggle(){}}},setAttribute(){}});
  globalThis.document={getElementById:id=>{if(!els.has(id))els.set(id,make());return els.get(id);},
    querySelector:()=>null,querySelectorAll:()=>[]};
  const sync=()=>syncField(s,getStats(s),{icon:empty,enemyStatuses:empty});
  sync();
  assert.match(els.get('flask-label').textContent,/药剂自动 · 2 瓶/);
  assert.match(els.get('flask-timer').textContent,/充能 \d+ \/ \d+/);
  assert.match(els.get('auto-flask').dataset.tip,/生命低于 40% 自动喝/);
  assert.equal(els.get('auto-flask').classList.contains('waiting'),false);
  for(const slot of s.flasks)if(slot.flask)slot.mode='off';
  sync();
  assert.equal(els.get('flask-label').textContent,'药剂手动');
  assert.equal(els.get('auto-flask').classList.contains('waiting'),true);
  for(const slot of s.flasks)slot.flask=null;
  sync();
  assert.equal(els.get('flask-label').textContent,'未装药剂');
  assert.equal(els.get('rest-heal').disabled,true,'满血休整禁用');
});

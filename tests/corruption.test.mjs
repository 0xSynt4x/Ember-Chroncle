import test from 'node:test';
import assert from 'node:assert/strict';
import {SLOTS} from '../src/core/data.mjs';
import {CORRUPT_MODS,corruptionLines,corruptionPool,validateCorruption} from '../src/items/corruption.mjs';
import {gearStats} from '../src/items/equipment-stats.mjs';
import {createGame,generateItem,perform,serializeGame,deserializeGame,getStats} from '../src/core/engine.mjs';

const reload=s=>deserializeGame(serializeGame(s));
const corrupt=(s,id)=>perform(s,'double-corrupt',{id,confirm:true});
function fixture(){
  const s=createGame('scion',78291);s.level=100;s.currency.vaal=0;s.currency.exalt=100000;
  const item=generateItem(s,100,'rare','ring1');s.inventory=[item];
  return {s,item};
}
function reject(s,p,label){
  const before=structuredClone(s);
  assert.equal(perform(s,'double-corrupt',p).ok,false,label);
  assert.deepEqual(s,before,label);
}

test('double corruption needs literal confirmation, a live inventory ID and 2 exalted; refusal leaves even RNG untouched',()=>{
  const {s,item}=fixture(),id=item.id;
  reject(s,{id},'missing confirmation');
  for(const confirm of [false,1,'true',null])reject(s,{id,confirm},String(confirm));
  reject(s,{confirm:true},'no ID');reject(s,{id:'missing',confirm:true},'stale ID');
  assert.ok(perform(s,'equip',{id}).ok);
  reject(s,{id,confirm:true},'worn');
  // Insufficient exalted refuses without charge or RNG use.
  const poor=fixture();poor.s.currency.exalt=1;
  reject(poor.s,{id:poor.item.id,confirm:true},'only 1 exalted');
});

test('unsafe items and lower rarities cannot be sacrificed',()=>{
  for(const patch of [{rarity:'normal'},{rarity:'magic'},{protected:true},{mirrored:true},{corrupted:true}]){
    const {s,item}=fixture();Object.assign(item,patch);
    reject(s,{id:item.id,confirm:true},JSON.stringify(patch));
  }
  for(const side of ['prefixes','suffixes']){
    const {s,item}=fixture();item[side][0].fractured=true;
    reject(s,{id:item.id,confirm:true},side);
  }
});

test('altar outcomes: destroy / double implicit / all white sockets / brick rare, each 25%, 2 exalted each',t=>{
  const {s,item:spare}=fixture();
  const ids=new Set(CORRUPT_MODS.map(m=>m.id));assert.equal(ids.size,CORRUPT_MODS.length);
  const n=4000,counts=[0,0,0,0],checked=new Set();
  for(let i=0;i<n;i++){
    const rarity=i%2?'unique':'rare',slot=SLOTS[Math.floor(i/2)%SLOTS.length].id;
    const item=generateItem(s,100,rarity,slot);
    if(item.corrupted||item.mirrored){i--;continue;}
    const before=structuredClone(item);
    s.inventory=[item,spare];
    const currency={...s.currency};
    const result=corrupt(s,item.id);assert.ok(result.ok,result.message);
    assert.deepEqual(s.currency,{...currency,exalt:currency.exalt-2},'altar charges 2 exalted');
    const after=s.inventory.find(a=>a.id===item.id);
    const branch=!after?0:after.corruptionMods?1:result.message.includes('重铸')?3:2;
    counts[branch]++;
    if(after){
      assert.equal(after.corrupted,true);
      assert.equal(after.baseId,before.baseId);
      assert.equal(after.level,before.level);
      if(branch===1){
        const mods=after.corruptionMods;
        assert.equal(mods.length,2);
        for(const {id} of mods)assert.ok(ids.has(id));
        const eligible=corruptionPool(after).filter(def=>mods.some(mod=>mod.id===def.id));
        assert.equal(new Set(eligible.map(def=>def.group)).size,2);
        validateCorruption(after);
        assert.equal(after.rarity,before.rarity);
      }
      if(branch===2){
        assert.equal(after.rarity,before.rarity);
        assert.deepEqual(after.prefixes,before.prefixes);
        assert.deepEqual(after.suffixes,before.suffixes);
        if(after.sockets?.colors?.length&&!before.sockets?.colors?.length)assert.fail('sockets appeared');
        // Fixed-colour unique sockets are the only ones that stay.
        const fixed=before.rarity==='unique'&&after.sockets?.colors?.some(c=>c!=='白');
        if(after.sockets?.colors?.length&&!fixed)
          assert.ok(after.sockets.colors.every(c=>c==='白'),after.name);
      }
      if(branch===3){
        assert.equal(after.rarity,'rare');
        assert.equal(after.uniqueId,undefined);
        assert.equal(after.prefixes.length,3,after.name);
        assert.equal(after.suffixes.length,3,after.name);
        assert.deepEqual(after.influences,[]);
        assert.deepEqual(after.eldritch,{});
      }
    }
    const key=`${rarity}:${branch}`;
    if(!checked.has(key)){
      const saved=reload(s);
      assert.deepEqual(saved.inventory.map(({pos,...rest})=>rest),
        s.inventory.map(({pos,...rest})=>rest),key);
      reject(saved,{id:item.id,confirm:true},key);checked.add(key);
    }
  }
  t.diagnostic(`destroy / double / white / brick: ${counts.join(' / ')}`);
  assert.equal(checked.size,8);
  for(const count of counts)assert.ok(Math.abs(count/n-.25)<.03,counts.join('/'));
});

test('equipped ring implicits replace the base once, including multi-stat rolls, across reload',()=>{
  const {s,item}=fixture();item.corrupted=true;
  assert.ok(perform(s,'equip',{id:item.id}).ok);
  const pool=corruptionPool(item);
  assert.ok(item.implicits.length);
  for(const mod of pool){
    const pair=[mod,pool.find(def=>def.group!==mod.group)];
    item.corruptionMods=pair.map(def=>({id:def.id,values:def.ranges.map(range=>range.max)}));
    const ref=structuredClone(s),ring=ref.equipment.ring1;delete ring.corruptionMods;
    ring.implicits=corruptionLines(item).filter(line=>line.stat);
    const saved=reload(s);assert.deepEqual(saved.equipment.ring1,item);
    assert.deepEqual(gearStats(saved.equipment.ring1),gearStats(ring),mod.id);
    assert.deepEqual(getStats(saved),getStats(ref),mod.id);
  }
});

test('load rejects forged, duplicate, oversized or uncorrupted pairs, but accepts ordinary corruption',()=>{
  const {s,item}=fixture();item.corrupted=true;
  assert.deepEqual(reload(s).inventory,[item]);
  const a={id:'V2AddedColdDamageCorrupted1',values:[4,7]};
  const b={id:'V2AddedFireDamageCorrupted1',values:[5,8]};
  const sameGroup={id:'V2AddedColdDamageCorrupted2',values:[8,14]};
  // A regular vaal orb can grant one implicit, unlike double corruption.
  item.corruptionMods=[a];assert.deepEqual(reload(s).inventory,[item]);
  for(const value of [null,a,[],[a,a],[a,b,a],[a,'unknown'],[a,{id:b,value:999999}],[a,sameGroup],
    [{...a,values:[4]}],[{...a,values:[3.5,7]}],[{...a,values:[4,11]}],[{...a,stat:'maxHp'}],
    [{id:'MovementVelocityCorrupted',values:[3]}],[{id:'V2LocalIncreasedAttackSpeedWandCorrupted_',values:[3]}]]){
    item.corruptionMods=value;assert.throws(()=>reload(s),JSON.stringify(value));
  }
  item.corruptionMods=[a,b];assert.deepEqual(reload(s).inventory,[item]);
  delete item.corrupted;assert.throws(()=>reload(s));
});

test('newly settled implicits reach combat stats: additional curse, minimum charges, granted aura, curse on hit', async () => {
  const {uniqueSystemsOnHit} = await import('../src/combat/unique-systems.mjs');
  const wear = (s, id, values) => {
    for (const slot of SLOTS.map(d => d.id)) {
      for (let attempt = 0; attempt < 40; attempt++) {
        const item = generateItem(s, attempt < 20 ? 100 : 45, 'rare', slot);
        if (!corruptionPool(item).some(def => def.id === id)) break;
        item.corrupted = true;
        item.corruptionMods = [{id, values}];
        s.inventory = [item];
        if (perform(s, 'equip', {id:item.id}).ok) return item;
      }
    }
    assert.fail(`no slot can roll ${id}`);
  };
  {
    const s = createGame('witch', 5150); s.level = 100;
    wear(s, 'V2AdditionalCurseCorrupted', []);
    assert.equal(getStats(s).additionalCurse, 1);
  }
  {
    const s = createGame('witch', 5151); s.level = 100;
    wear(s, 'V2MinFrenzyChargesCorrupted', [1]);
    assert.equal(getStats(s).minFrenzyCharges, 1);
  }
  {
    const s = createGame('witch', 5152); s.level = 100;
    wear(s, 'V2IncreasedAuraEffectWrathCorrupted', [30]);
    assert.equal(getStats(s).wrathAuraEffectPct, .3);
  }
  {
    const s = createGame('witch', 5154); s.level = 100;
    wear(s, 'V2ReducedFireDamageTakenCorrupted', [6]);
    assert.equal(getStats(s).fireDamageTakenLessPct, .06);
  }
  {
    const s = createGame('witch', 5153); s.level = 100; s.elapsed = 10;
    wear(s, 'V2CurseOnHitVulnerabilityCorrupted', []);
    s.enemy = {hp:1000, maxHp:1000, curseGems:{}};
    uniqueSystemsOnHit(s, getStats(s), {}, {rng:() => .5});
    assert.ok(Object.values(s.enemy.curseGems).some(c => c.until > s.elapsed),
      'curse on hit applies a hex');
  }
});

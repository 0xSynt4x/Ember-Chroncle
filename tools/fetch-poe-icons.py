#!/usr/bin/env python3
"""Fetch PoE inventory icons from PoE Wiki CDN, compress to WebP and emit
src/data/poe-icons.mjs with base64 data URIs (single-file build inlines it).
Re-run: python3 tools/fetch-poe-icons.py   (needs Pillow, network)
Icons (c) Grinding Gear Games, via poewiki.net."""
import base64, io, json, os, subprocess, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = 'https://www.poewiki.net/api.php'
UA = {'User-Agent': 'EmberChroncleIconFetch/1.0 (local fan game)'}

CURRENCY_EN = {
 'transmute':'Orb of Transmutation','alteration':'Orb of Alteration','augment':'Orb of Augmentation',
 'regal':'Regal Orb','alchemy':'Orb of Alchemy','chaos':'Chaos Orb','exalt':'Exalted Orb',
 'divine':'Divine Orb','scour':'Orb of Scouring','annul':'Orb of Annulment','blessed':'Blessed Orb',
 'whetstone':"Blacksmith's Whetstone",'armourer':"Armourer's Scrap",'chisel':"Cartographer's Chisel",
 'chance':'Orb of Chance','binding':'Orb of Binding','bauble':"Glassblower's Bauble",
 'gemcutter':"Gemcutter's Prism",'regret':'Orb of Regret','horizon':'Orb of Horizons',
 'harbinger':"Harbinger's Orb",'vaal':'Vaal Orb','sacred':'Sacred Orb','ancient':'Ancient Orb',
 'mirror':'Mirror of Kalandra','fracture':'Fracturing Orb','veiled-chaos':'Veiled Chaos Orb',
 'veiled-exalt':'Veiled Exalted Orb','shaper':"Shaper's Exalted Orb",'elder':"Elder's Exalted Orb",
 'crusader':"Crusader's Exalted Orb",'redeemer':"Redeemer's Exalted Orb",'hunter':"Hunter's Exalted Orb",
 'warlord':"Warlord's Exalted Orb",'awakener':"Awakener's Orb",'dominance':'Orb of Dominance',
 'eldritch-chaos':'Eldritch Chaos Orb','eldritch-exalt':'Eldritch Exalted Orb',
 'eldritch-annul':'Eldritch Orb of Annulment','conflict':'Orb of Conflict',
 'lesser-ember':'Lesser Eldritch Ember','lesser-ichor':'Lesser Eldritch Ichor',
 'greater-ember':'Greater Eldritch Ember','greater-ichor':'Greater Eldritch Ichor',
 'grand-ember':'Grand Eldritch Ember','grand-ichor':'Grand Eldritch Ichor',
 'exceptional-ember':'Exceptional Eldritch Ember','exceptional-ichor':'Exceptional Eldritch Ichor',
 'tainted-chaos':'Tainted Chaos Orb','tainted-exalt':'Tainted Exalted Orb',
 'tainted-whetstone':"Tainted Blacksmith's Whetstone",'tainted-armourer':"Tainted Armourer's Scrap",
 'tainted-jeweller':"Tainted Jeweller's Orb",'tainted-fusing':'Tainted Orb of Fusing',
 'tainted-chromatic':'Tainted Chromatic Orb','tainted-teardrop':'Tainted Divine Teardrop',
 'tainted-mythic':'Tainted Mythic Orb','jeweller':"Jeweller's Orb",'fusing':'Orb of Fusing',
 'chromatic':'Chromatic Orb','transmute-shard':'Transmutation Shard','alteration-shard':'Alteration Shard',
 'alchemy-shard':'Alchemy Shard','vaal-shard':'Vaal Shard','chaos-shard':'Chaos Shard',
 'regal-shard':'Regal Shard','annul-shard':'Annulment Shard','exalt-shard':'Exalted Shard',
 'fracture-shard':'Fracturing Shard','mirror-shard':'Mirror Shard',
 'portal-scroll':'Portal Scroll','wisdom-scroll':'Scroll of Wisdom'}

def dump_lists():
    js = """
import {CURRENCIES} from './src/core/data.mjs';
import {FLASK_BASES} from './src/items/flasks.mjs';
import {ITEM_BASES} from './src/data/item-base-data.mjs';
import {POB_UNIQUES} from './src/data/pob-unique-data.mjs';
import {UNIQUE_FLASK_DEFS,UNIQUE_TINCTURE_DEFS} from './src/data/unique-flask-data.mjs';
import {UNIQUE_JEWEL_DEFS} from './src/data/unique-jewel-data.mjs';
import {SKILLS,SUPPORTS} from './src/core/data.mjs';
import {POB_PERSISTENT_EFFECT_GEMS} from './src/skills/pob-persistent-effect-rules.mjs';
import {GEM_LEVEL_DATA} from './src/data/gem-level-data.mjs';
import {POB_SUPPORT_GEMS} from './src/data/pob-support-gem-catalog.mjs';
import {GEM_DEFINITIONS} from './src/skills/gem-instances.mjs';
// Every gem definition the UI can show (catalog, warehouse, shop,
// socketed/owned copies), not only the in-scope denominator: awakened,
// transfigured and sealed-but-owned gems must not fall back to drawn art.
const supportIds=new Set(SUPPORTS.map(g=>g.id));
const gemDefs=[...new Map([...Object.entries(GEM_DEFINITIONS)
    .map(([id,g])=>({...g,id})),
  ...SKILLS,...SUPPORTS,...POB_PERSISTENT_EFFECT_GEMS]
  .map(g=>[g.id,g])).values()];
const gems=gemDefs.map(g=>{
  let en=g.id==='cyclone'?'Cyclone':g.pob?.name
    ||GEM_LEVEL_DATA[g.id]?.sourceGem?.name
    ||POB_SUPPORT_GEMS.find(x=>x.id===g.id)?.name
    ||(/[^\\x00-\\x7F]/.test(g.name)?null:g.name);
  if(!en)throw Error('gem without English name for icon fetch: '+g.id);
  const isSupport=supportIds.has(g.id)||String(g.category||'').startsWith('support');
  if(isSupport&&!en.endsWith(' Support'))en+=' Support';
  return [g.id,en];
});
console.log(JSON.stringify({
 gems,
 currencies:CURRENCIES.map(c=>c.id),
 flaskBases:FLASK_BASES.map(f=>f.id),
 bases:ITEM_BASES.map(b=>[b.id,b.english]),
 uniques:POB_UNIQUES.map(u=>[u.id,u.english]),
 uniqueFlasks:[...UNIQUE_FLASK_DEFS,...UNIQUE_TINCTURE_DEFS].map(f=>[f.id,f.name]),
 uniqueJewels:UNIQUE_JEWEL_DEFS.map(j=>[j.id,j.name||j.english]),
}));"""
    out = subprocess.run(['node','--input-type=module','-e',js],cwd=ROOT,capture_output=True,text=True)
    if out.returncode: sys.exit(out.stderr[-2000:])
    return json.loads(out.stdout)

def flask_en(fid):
    kind, _, rest = fid.partition('-')
    if kind in ('life','mana','hybrid'):
        return f"{rest.title()} {kind.title()} Flask"
    return f"{fid.title()} Flask"

def api(params):
    url = API + '?' + urllib.parse.urlencode({**params,'format':'json'})
    req = urllib.request.Request(url, headers=UA)
    return json.load(urllib.request.urlopen(req, timeout=60))

def resolve(titles):
    """titles: dict key->english name. Returns key->image url."""
    found = {}
    items = list(titles.items())
    for i in range(0, len(items), 50):
        batch = items[i:i+50]
        data = api({'action':'query','prop':'imageinfo','iiprop':'url',
                    'titles':'|'.join(f'File:{en} inventory icon.png' for _,en in batch)})
        by_title = {}
        for page in data['query']['pages'].values():
            if 'imageinfo' in page:
                by_title[page['title']] = page['imageinfo'][0]['url']
        for key,en in batch:
            url = by_title.get(f'File:{en} inventory icon.png')
            if url: found[key] = url
    return found

def search_fallback(en):
    try:
        data = api({'action':'query','generator':'search','gsrnamespace':6,'gsrlimit':5,
                    'gsrsearch':f'"{en} inventory icon"','prop':'imageinfo','iiprop':'url'})
        for page in (data.get('query',{}).get('pages',{}) or {}).values():
            if 'imageinfo' in page and 'inventory icon' in page['title']:
                return page['imageinfo'][0]['url']
    except Exception:
        pass
    return None

def fetch_webp(url, max_dim):
    req = urllib.request.Request(url, headers=UA)
    raw = urllib.request.urlopen(req, timeout=60).read()
    im = Image.open(io.BytesIO(raw)).convert('RGBA')
    im.thumbnail((max_dim, max_dim), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf,'WEBP',quality=72,method=6)
    return 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()

def load_existing():
    js = """
import * as icons from './src/data/poe-icons.mjs';
console.log(JSON.stringify({
  gem:icons.POE_ICONS_GEM,currency:icons.POE_ICONS_CURRENCY,
  flask:icons.POE_ICONS_FLASK,uniqueFlask:icons.POE_ICONS_UNIQUEFLASK,
  base:icons.POE_ICONS_BASE,unique:icons.POE_ICONS_UNIQUE,
  uniqueJewel:icons.POE_ICONS_UNIQUEJEWEL,coverage:icons.POE_ICON_COVERAGE}));"""
    out = subprocess.run(['node','--input-type=module','-e',js],cwd=ROOT,capture_output=True,text=True)
    if out.returncode: sys.exit(out.stderr[-2000:])
    return json.loads(out.stdout)

def main():
    gems_only = '--gems-only' in sys.argv
    lists = dump_lists()
    cats = {
      'gem':   (dict(lists['gems']), 48),
      'currency': ({**{cid:CURRENCY_EN[cid] for cid in lists['currencies'] if cid in CURRENCY_EN},
                    'portal-scroll':CURRENCY_EN['portal-scroll'],'wisdom-scroll':CURRENCY_EN['wisdom-scroll']}, 48),
      'flask': ({fid:flask_en(fid) for fid in lists['flaskBases']}, 80),
      'uniqueFlask': (dict(lists['uniqueFlasks']), 80),
      'base':  (dict(lists['bases']), 96),
      'unique':(dict(lists['uniques']), 96),
      'uniqueJewel': (dict(lists['uniqueJewels']), 64),
    }
    result, report = {}, {}
    if gems_only:
        existing = load_existing()
        result = {c:existing[c] for c in cats if c != 'gem'}
        report = {c:{'total':existing['coverage'][c]['total'],
                     'ok':existing['coverage'][c]['ok'],'missing':[]}
                  for c in cats if c != 'gem'}
        cats = {'gem':cats['gem']}
    for cat,(titles,max_dim) in cats.items():
        urls = resolve(titles)
        missing = [k for k in titles if k not in urls]
        for k in list(missing):
            url = search_fallback(titles[k])
            if url: urls[k] = url; missing.remove(k)
        icons = {}
        def job(kv):
            k,url = kv
            try: return k, fetch_webp(url, max_dim)
            except Exception as e: return k, None
        with ThreadPoolExecutor(16) as ex:
            for k,v in ex.map(job, urls.items()):
                if v: icons[k] = v
                elif k not in missing: missing.append(k)
        result[cat] = icons
        report[cat] = {'total':len(titles),'ok':len(icons),
                       'missing':[f"{k} ({titles[k]})" for k in missing]}
        print(cat, len(icons),'/',len(titles),'missing',len(missing), flush=True)
    order = ['gem','currency','flask','uniqueFlask','base','unique','uniqueJewel']
    result = {c:result[c] for c in order if c in result}
    report = {c:report[c] for c in order if c in report}
    total_bytes = sum(len(v) for c in result.values() for v in c.values())
    lines = ['// Generated by tools/fetch-poe-icons.py from PoE Wiki CDN (poewiki.net).',
             '// Icons (c) Grinding Gear Games. WebP data URIs, compressed to display size.',
             f'// Coverage: ' + ', '.join(f"{c} {r["ok"]}/{r["total"]}" for c,r in report.items())]
    for cat,icons in result.items():
        lines.append(f'export const POE_ICONS_{cat.upper()} = {{')
        for k in sorted(icons):
            lines.append(f'{json.dumps(k)}:{json.dumps(icons[k])},')
        lines.append('};')
    lines.append('export const POE_ICON_COVERAGE = ' + json.dumps(
        {c:{'ok':r['ok'],'total':r['total']} for c,r in report.items()}) + ';')
    with open(os.path.join(ROOT,'src/data/poe-icons.mjs'),'w') as f:
        f.write('\n'.join(lines)+'\n')
    with open(os.path.join(ROOT,'work/poe-icons-report.json'),'w') as f:
        json.dump(report,f,ensure_ascii=False,indent=1)
    print('data-uri bytes', total_bytes)

if __name__ == '__main__':
    main()

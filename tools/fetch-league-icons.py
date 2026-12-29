#!/usr/bin/env python3
"""Fetch league crafting icons (essences/oils/catalysts/lifeforce/materials)
from PoE Wiki CDN -> src/data/league-icons.mjs (WebP data URIs).
Icons (c) Grinding Gear Games, via poewiki.net."""
import base64, io, json, os, subprocess, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = 'https://www.poewiki.net/api.php'
UA = {'User-Agent': 'EmberChroncleIconFetch/1.0 (local fan game)'}

def titles():
    js = """
import {ESSENCES,OILS,CATALYSTS,LIFEFORCE_TYPES,EXPEDITION_ARTIFACTS,EXPEDITION_MERCHANTS,METAMORPH_PARTS,BEAST_CRAFTS} from './src/game/league-panels.mjs';
console.log(JSON.stringify({
 essences:ESSENCES.map(e=>[e.key,e.name]),
 oils:OILS.map(o=>[o.id,o.id[0].toUpperCase()+o.id.slice(1)+' Oil']),
 catalysts:CATALYSTS.map(c=>[c.id,c.id[0].toUpperCase()+c.id.slice(1)+' Catalyst']),
 lifeforce:LIFEFORCE_TYPES.map(t=>[t.id,t.id[0].toUpperCase()+t.id.slice(1)+' Crystallised Lifeforce']),
 artifacts:EXPEDITION_ARTIFACTS.map(a=>[a.id,a.tier[0].toUpperCase()+a.tier.slice(1)+' '+a.id.split('-').slice(1).map(w=>w[0].toUpperCase()+w.slice(1)).join(' ')+' Artifact']),
 coins:EXPEDITION_MERCHANTS.map(m=>[m.coin,m.coin.split('-').map(w=>w[0].toUpperCase()+w.slice(1)).join(' ')]),
 parts:METAMORPH_PARTS.map(p=>[p.id,'Metamorph '+p.id[0].toUpperCase()+p.id.slice(1)]),
 beasts:BEAST_CRAFTS.map(b=>[b.beastKind,b.beastKind.split('-').map(w=>w[0].toUpperCase()+w.slice(1)).join(' ')]),
}));"""
    out = subprocess.run(['node','--input-type=module','-e',js],cwd=ROOT,capture_output=True,text=True)
    if out.returncode: sys.exit(out.stderr[-2000:])
    d = json.loads(out.stdout)
    t = {}
    for cat, rows in d.items():
        for k, en in rows: t[f'{cat}:{k}'] = en
    t.update({
      'material:delirium-orb':'Delirium Orb',
      'material:timeless-map':'Timeless Maraketh Emblem',
      'material:expedition-logbook':'Expedition Logbook',
      'material:legion-emblem':'Timeless Eternal Emblem',
      'material:incubator':'Mysterious Incubator',
      'material:simulacrum-splinter':'Simulacrum Splinter',
      'material:simulacrum':'Simulacrum',
      'material:harvest-seed':'Vivid Thornweaver Seed',
      'material:bestiary-orb':'Bestiary Orb',
    })
    return t

def api(params):
    url = API + '?' + urllib.parse.urlencode({**params,'format':'json'})
    req = urllib.request.Request(url, headers=UA)
    return json.load(urllib.request.urlopen(req, timeout=60))

def resolve(titles):
    found, items = {}, list(titles.items())
    for i in range(0, len(items), 50):
        batch = items[i:i+50]
        data = api({'action':'query','prop':'imageinfo','iiprop':'url',
                    'titles':'|'.join(f'File:{en} inventory icon.png' for _,en in batch)})
        by = {p['title']:p['imageinfo'][0]['url']
              for p in data['query']['pages'].values() if 'imageinfo' in p}
        for k,en in batch:
            if f'File:{en} inventory icon.png' in by:
                found[k] = by[f'File:{en} inventory icon.png']
    return found

def fallback(en):
    try:
        data = api({'action':'query','generator':'search','gsrnamespace':6,'gsrlimit':5,
                    'gsrsearch':f'"{en} inventory icon"','prop':'imageinfo','iiprop':'url'})
        for p in (data.get('query',{}).get('pages',{}) or {}).values():
            if 'imageinfo' in p and 'inventory icon' in p['title']:
                return p['imageinfo'][0]['url']
    except Exception: pass
    return None

def fetch(url):
    raw = urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=60).read()
    im = Image.open(io.BytesIO(raw)).convert('RGBA')
    im.thumbnail((56,56), Image.LANCZOS)
    buf = io.BytesIO(); im.save(buf,'WEBP',quality=72,method=6)
    return 'data:image/webp;base64,'+base64.b64encode(buf.getvalue()).decode()

# Beast body icons: Bestiary ItemIcons art (poedb CDN; wiki has no
# inventory icon for beasts). Keys match BEAST_CRAFTS beastKind.
DIRECT = {
  'beasts:craicic-chimeral':'https://cdn.poedb.tw/image/Art/2DArt/UIImages/InGame/Bestiary/ItemIcons/GemFrog.webp',
  'beasts:fenumal-plagued-arachnid':'https://cdn.poedb.tw/image/Art/2DArt/UIImages/InGame/Bestiary/ItemIcons/PlagueSpider.webp',
  'beasts:farric-wolf-alpha':'https://cdn.poedb.tw/image/Art/2DArt/UIImages/InGame/Bestiary/ItemIcons/Wolf.webp',
  'beasts:farric-lynx-alpha':'https://cdn.poedb.tw/image/Art/2DArt/UIImages/InGame/Bestiary/ItemIcons/Lynx.webp',
  'beasts:craicic-vassal':'https://cdn.poedb.tw/image/Art/2DArt/UIImages/InGame/Bestiary/ItemIcons/ParasiticSquid.webp',
}

def main():
    t = titles(); urls = resolve(t); urls.update(DIRECT)
    missing = [k for k in t if k not in urls]
    for k in list(missing):
        u = fallback(t[k])
        if u: urls[k]=u; missing.remove(k)
    icons = {}
    with ThreadPoolExecutor(16) as ex:
        for k,v in ex.map(lambda kv:(kv[0],fetch(kv[1]) if True else None), urls.items()):
            icons[k]=v
    lines = ['// Generated by tools/fetch-league-icons.py from PoE Wiki CDN.',
             '// Icons (c) Grinding Gear Games. Keys: "<cat>:<id>".',
             f'// Coverage: {len(icons)}/{len(t)}; missing: {", ".join(missing) or "none"}',
             'export const LEAGUE_ICONS = {']
    for k in sorted(icons): lines.append(f'{json.dumps(k)}:{json.dumps(icons[k])},')
    lines.append('};')
    with open(os.path.join(ROOT,'src/data/league-icons.mjs'),'w') as f:
        f.write('\n'.join(lines)+'\n')
    print('ok',len(icons),'/',len(t),'missing',missing)

if __name__=='__main__': main()

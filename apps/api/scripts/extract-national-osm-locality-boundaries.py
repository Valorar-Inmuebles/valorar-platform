"""Materialize OSM boundaries whose names match UTA locality names, not all PBF geometry.

Only two types of relation are considered (admin_level 8/9). A match is merely a
candidate boundary: the national builder independently verifies UTA point,
department and unique geometry before assigning any neighborhood.
"""
import argparse
import hashlib
import json
import pathlib
import runpy
import unicodedata
import osmium

OSM_SHA = 'b94b4cc37b56d9babc7a692b102ce0f290648036ea808f1cfb6a6d942e424a2e'
PILOT_IDS = {2546216,2546263,2545607,2545686,2546155,2149206,1431446,
             1943943,2409629,2409645,2410061,2408835,1870715,1870716,
             2408830,2409681,2410912}

def norm(name):
    return ' '.join(''.join(c for c in unicodedata.normalize('NFKD', str(name).casefold())
                    if not unicodedata.combining(c)).split())

class Relations(osmium.SimpleHandler):
    def __init__(self, names):
        super().__init__(); self.names = names; self.items = {}
    def relation(self, r):
        if r.id not in PILOT_IDS and not (r.tags.get('boundary') == 'administrative'
              and r.tags.get('admin_level') in ('8','9') and norm(r.tags.get('name','')) in self.names): return
        outer = [m.ref for m in r.members if m.type == 'w' and m.role == 'outer']
        inner = [m.ref for m in r.members if m.type == 'w' and m.role == 'inner']
        if outer and len(outer) + len(inner) <= 500:
            self.items[r.id] = {'id': f'r{r.id}', 'name': r.tags.get('name'),
                'adminLevel': r.tags.get('admin_level'), 'outerWays': outer, 'innerWays': inner}

class Ways(osmium.SimpleHandler):
    def __init__(self, ids): super().__init__(); self.ids = ids; self.items = {}
    def way(self, w):
        if w.id in self.ids: self.items[w.id] = [n.ref for n in w.nodes]

class Nodes(osmium.SimpleHandler):
    def __init__(self, ids): super().__init__(); self.ids = ids; self.items = {}
    def node(self, n):
        if n.id in self.ids: self.items[n.id] = [n.location.lon, n.location.lat]

def main():
    p = argparse.ArgumentParser()
    for field in ('pbf','uta','output'):p.add_argument('--'+field, required=True)
    args = p.parse_args(); pbf = pathlib.Path(args.pbf); output = pathlib.Path(args.output)
    if output.exists(): raise SystemExit('Refusing to overwrite national boundaries')
    digest = hashlib.sha256()
    with pbf.open('rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''):digest.update(chunk)
    if digest.hexdigest() != OSM_SHA: raise SystemExit('PBF checksum mismatch')
    uta = json.loads(pathlib.Path(args.uta).read_text(encoding='utf8'))['rows']
    names = {norm(r['name']) for r in uta}
    rel = Relations(names); rel.apply_file(str(pbf))
    way_ids = {w for item in rel.items.values() for w in item['outerWays']+item['innerWays']}
    ways = Ways(way_ids); ways.apply_file(str(pbf))
    node_ids = {n for ns in ways.items.values() for n in ns}
    nodes = Nodes(node_ids); nodes.apply_file(str(pbf))
    assemble = runpy.run_path(str(pathlib.Path(__file__).with_name('extract-pilot-osm-boundaries.py')))['assemble']
    items=[]; incomplete=0
    for item in rel.items.values():
        outer, a = assemble(item.pop('outerWays'), ways.items, nodes.items)
        inner, b = assemble(item.pop('innerWays'), ways.items, nodes.items)
        missing = a+b
        if missing or not outer:incomplete+=1
        items.append({**item, 'outer':outer,'inner':inner,'incomplete':missing})
    output.parent.mkdir(parents=True,exist_ok=True)
    output.write_text(json.dumps({'pbfSha256':OSM_SHA,'relations':items},ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
    print(json.dumps({'selectedRelations':len(items),'ways':len(ways.items),'nodes':len(nodes.items),'incompleteRelations':incomplete}))

if __name__=='__main__':main()

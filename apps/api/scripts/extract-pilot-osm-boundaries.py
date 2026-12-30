"""Extract only selected Lanús/Tigre locality boundaries from the existing national PBF.

Run with the existing osmium venv; three streaming passes materialize only
members of the explicitly enumerated pilot relations, never national geometry.
"""
import argparse
import hashlib
import json
import pathlib
import osmium

OSM_SHA = 'b94b4cc37b56d9babc7a692b102ce0f290648036ea808f1cfb6a6d942e424a2e'
BOUNDARIES = {
    2546216: ('LANUS', 'LANUS ESTE'), 2546263: ('LANUS', 'LANUS OESTE'),
    2545607: ('LANUS', 'MONTE CHINGOLO'), 2545686: ('LANUS', 'VALENTIN ALSINA'),
    2546155: ('LANUS', 'REMEDIOS DE ESCALADA DE SAN MARTIN'),
    2149206: ('LANUS', 'GERLI'), 1431446: ('LANUS', 'GERLI'),
    1943943: ('TIGRE', 'GENERAL PACHECO'), 2409629: ('TIGRE', 'RINCON DE MILBERG'),
    2409645: ('TIGRE', 'TIGRE'), 2410061: ('TIGRE', 'BENAVIDEZ'),
    2408835: ('TIGRE', 'NORDELTA'), 1870715: ('TIGRE', 'DON TORCUATO'),
    1870716: ('TIGRE', 'EL TALAR'), 2408830: ('TIGRE', 'LOS TRONCOS DEL TALAR'),
    2409681: ('TIGRE', 'RICARDO ROJAS'), 2410912: ('TIGRE', 'DIQUE LUJAN'),
}

class Relations(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.items = {}
    def relation(self, r):
        if r.id in BOUNDARIES:
            self.items[r.id] = {'name': r.tags.get('name'), 'outer': [m.ref for m in r.members if m.type == 'w' and m.role == 'outer'],
                                'inner': [m.ref for m in r.members if m.type == 'w' and m.role == 'inner']}

class Ways(osmium.SimpleHandler):
    def __init__(self, ids):
        super().__init__(); self.ids = ids; self.items = {}
    def way(self, w):
        if w.id in self.ids: self.items[w.id] = [n.ref for n in w.nodes]

class Nodes(osmium.SimpleHandler):
    def __init__(self, ids):
        super().__init__(); self.ids = ids; self.items = {}
    def node(self, n):
        if n.id in self.ids: self.items[n.id] = [n.location.lon, n.location.lat]

def assemble(ids, ways, nodes):
    remaining = [(wid, ways[wid]) for wid in ids if wid in ways]
    rings = []; incomplete = len(ids) - len(remaining)
    while remaining:
        _, chain = remaining.pop(0)
        chain = list(chain)
        while chain[0] != chain[-1]:
            match = next(((i, segment, reverse) for i, (_, segment) in enumerate(remaining)
                         for reverse in (False, True) if segment and (segment[-1] if reverse else segment[0]) == chain[-1]), None)
            if match is None: incomplete += 1; break
            i, segment, reverse = match
            chain.extend((list(reversed(segment)) if reverse else segment)[1:])
            remaining.pop(i)
        if chain[0] == chain[-1] and len(chain) >= 4 and all(ref in nodes for ref in chain):
            rings.append([nodes[ref] for ref in chain])
        elif chain[0] == chain[-1]: incomplete += 1
    return rings, incomplete

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--pbf', required=True)
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    pbf, output = pathlib.Path(args.pbf), pathlib.Path(args.output)
    if output.exists(): raise SystemExit('Output exists; never overwrite a pilot capture')
    if hashlib.sha256(pbf.read_bytes()).hexdigest() != OSM_SHA: raise SystemExit('Unexpected PBF snapshot')
    relations = Relations(); relations.apply_file(str(pbf))
    if len(relations.items) != len(BOUNDARIES): raise SystemExit('Missing selected boundary relations')
    way_ids = {wid for item in relations.items.values() for role in ('outer', 'inner') for wid in item[role]}
    ways = Ways(way_ids); ways.apply_file(str(pbf))
    node_ids = {nid for segment in ways.items.values() for nid in segment}
    nodes = Nodes(node_ids); nodes.apply_file(str(pbf))
    result = []
    for rid, (zone, locality) in sorted(BOUNDARIES.items()):
        item = relations.items[rid]
        outer, missing_outer = assemble(item['outer'], ways.items, nodes.items)
        inner, missing_inner = assemble(item['inner'], ways.items, nodes.items)
        result.append({'id': f'r{rid}', 'zone': zone, 'locality': locality, 'name': item['name'],
                       'outer': outer, 'inner': inner, 'incomplete': missing_outer + missing_inner,
                       'ways': len(item['outer']) + len(item['inner'])})
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps({'source': '© OpenStreetMap contributors', 'license': 'ODbL-1.0',
                                  'pbfSha256': OSM_SHA, 'relations': result}, ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf8')
    print(json.dumps([{'id': r['id'], 'zone': r['zone'], 'locality': r['locality'], 'rings':len(r['outer']), 'incomplete':r['incomplete']} for r in result]))

if __name__ == '__main__': main()

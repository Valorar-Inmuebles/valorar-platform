"""Build the reviewed pilot from a fixed OSM snapshot and pilot-only boundaries.

No network/database access. Municipality references are explicit corroboration,
not a wholesale conversion of OSM nodes to neighborhoods.
"""
import argparse
import hashlib
import json
import pathlib

OSM_SHA = 'b94b4cc37b56d9babc7a692b102ce0f290648036ea808f1cfb6a6d942e424a2e'
LANUS = 'https://www.lanus.gob.ar/municipiodelanus'
TIGRE = 'https://www.tigre.gob.ar/novedades/detalle/3075'
# Reviewed name + municipality identity + OSM node + target UTA parent + boundary relation.
PILOT = [
    ('Villa Caraza', 'n198442095', '064340434010003', 'LANUS OESTE', 'r2546263', LANUS),
    ('Villa Diamante', 'n198434054', '064340434010003', 'LANUS OESTE', 'r2546263', LANUS),
    ('Villa Independencia', 'n2825519202', '064340434010004', 'MONTE CHINGOLO', 'r2545607', LANUS),
    ('Las Tunas', 'n8893834912', '068050805010006', 'GENERAL PACHECO', 'r1943943', TIGRE),
]

def ring_contains(ring, point):
    x, y = point
    inside = False
    for i in range(len(ring) - 1):
        a, b = ring[i], ring[i + 1]
        if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]:
            inside = not inside
    return inside

def contains(boundary, point):
    return (boundary['incomplete'] == 0 and any(ring_contains(r, point) for r in boundary['outer'])
            and not any(ring_contains(r, point) for r in boundary['inner']))

def main():
    p = argparse.ArgumentParser()
    p.add_argument('--osm', required=True)
    p.add_argument('--boundaries', required=True)
    p.add_argument('--uta', required=True)
    p.add_argument('--output', required=True)
    args = p.parse_args()
    output = pathlib.Path(args.output)
    if output.exists(): raise SystemExit('Pilot file exists; refusing overwrite')
    boundaries_bytes = pathlib.Path(args.boundaries).read_bytes()
    snapshot = json.loads(boundaries_bytes)
    if snapshot['pbfSha256'] != OSM_SHA: raise SystemExit('Unexpected PBF')
    boundaries = {r['id']: r for r in snapshot['relations']}
    wanted = {item[1] for item in PILOT}
    osm = {}
    with open(args.osm, encoding='utf8') as stream:
        for line in stream:
            item = json.loads(line)
            if item['id'] in wanted: osm[item['id']] = item
    uta = {r['code2020']:r for r in json.loads(pathlib.Path(args.uta).read_text(encoding='utf8'))['rows']}
    rows = []
    for name, osm_id, code, locality, relation, municipality in PILOT:
        node = osm.get(osm_id)
        parent = uta.get(code)
        boundary = boundaries[relation]
        if not node or not parent or parent['name'] != locality or not node['coordinates'] or not contains(boundary, [node['coordinates']['lon'], node['coordinates']['lat']]):
            raise SystemExit(f'Parent or geometry not accredited for {name} ({osm_id}, {relation})')
        rows.append({'name': name, 'province': 'Buenos Aires', 'department': 'Lanús' if code.startswith('06434') else 'Tigre',
                     'locality': locality, 'parentUtaCode': code, 'source': 'OSM', 'objectType': 'NODE',
                     'externalId': osm_id[1:], 'datasetVersion': f'sha256:{OSM_SHA}',
                     'sourceReference': f'https://www.openstreetmap.org/node/{osm_id[1:]}',
                     'license': 'ODbL-1.0', 'evidence': {'municipalityReference': municipality,
                     'osmPoint': node['coordinates'], 'osmPlace': node['tags'].get('place'),
                     'parentBoundaryRelation': relation, 'boundaryCaptureSha256': hashlib.sha256(boundaries_bytes).hexdigest(),
                     'parentUtaCode': code, 'pointWithinParentBoundary': True,
                     'municipalName': name, 'review': 'PILOT_MANUAL_SOURCE_AND_GEOMETRY'}})
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps({'capturedAt':'2026-12-18T00:00:00.000Z', 'rows':rows}, ensure_ascii=False, indent=2)+'\n', encoding='utf8')
    print(json.dumps([{'name':r['name'], 'parent':r['locality'], 'boundary':r['evidence']['parentBoundaryRelation']} for r in rows], ensure_ascii=False))

if __name__ == '__main__': main()

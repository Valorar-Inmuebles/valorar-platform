"""National, conservative, reproducible OSM→UTA neighborhood candidate builder.

No database/network access. Bounding boxes are indexing only; every accepted
parent and department is verified by point-in-polygon against closed OSM rings.
"""
import argparse
import collections
import hashlib
import html
import json
import math
import pathlib
import re
import runpy
import unicodedata
import xml.etree.ElementTree as ET
import zipfile

OSM_SHA='b94b4cc37b56d9babc7a692b102ce0f290648036ea808f1cfb6a6d942e424a2e'
PILOT={'198442095','198434054','2825519202','8893834912'}
PRIVATE=re.compile(r'\b(barrio privado|country club|club de campo|urbanizacion privada|barrio cerrado)\b',re.I)

def norm(value):
    return ' '.join(''.join(c for c in unicodedata.normalize('NFKD',str(value or '').casefold())
                    if not unicodedata.combining(c) and (c.isalnum() or c.isspace() or c=='\ufffd')).split())

def label_matches(a,b):
    # The already-extracted Georef and OSM JSON contain U+FFFD for a few
    # accented characters. Only permit a single replacement per code point.
    a,b=norm(a),norm(b)
    return bool(a and b and (a==b or ('\ufffd' in a and re.fullmatch(re.escape(a).replace('�','.'),b))
                        or ('\ufffd' in b and re.fullmatch(re.escape(b).replace('�','.'),a))))

def clean_admin(value):
    return re.sub(r'^(provincia|departamento|partido|comuna|ciudad autonoma) (de |del )?', '', norm(value))

def bounds(rings):
    xs=[pt[0] for ring in rings for pt in ring];ys=[pt[1] for ring in rings for pt in ring]
    return (min(xs),min(ys),max(xs),max(ys)) if xs else None

class Grid:
    def __init__(self,polys,step=.25):
        self.polys=polys;self.step=step;self.cells=collections.defaultdict(list)
        for i,p in enumerate(polys):
            bbox=bounds(p['outer']);p['_bbox']=bbox
            if not bbox or p['incomplete']:continue
            x1,y1,x2,y2=(math.floor(v/step) for v in bbox)
            for x in range(x1,x2+1):
                for y in range(y1,y2+1):self.cells[(x,y)].append(i)
    def at(self,point):
        x,y=point
        for i in self.cells.get((math.floor(x/self.step),math.floor(y/self.step)),[]):
            p=self.polys[i];a,b,c,d=p['_bbox']
            if a<=x<=c and b<=y<=d and contains(p,point):yield p

ring_contains=runpy.run_path(str(pathlib.Path(__file__).with_name('build-pilot-neighborhoods.py')))['ring_contains']
def contains(p,point):
    return any(ring_contains(r,point) for r in p['outer']) and not any(ring_contains(r,point) for r in p['inner'])

def point(row):
    try:
        lon,lat=float(row['longitude']),float(row['latitude'])
        return (lon,lat) if -74<lon<-53 and -56<lat<-21 else None
    except (ValueError,TypeError,KeyError):return None

def load_cordoba(path):
    ns={'k':'http://www.opengis.net/kml/2.2'}
    with zipfile.ZipFile(path) as archive:
        kml=ET.fromstring(archive.read('doc.kml'))
    polygons=[];stats=collections.Counter()
    for feature in kml.findall('.//k:Placemark',ns):
        description=html.unescape(feature.findtext('k:description','',ns))
        values={key:re.search(r'<td>\s*'+key+r'\s*</td>\s*<td>\s*([^<]*?)\s*</td>',description,re.I|re.S)
                for key in ('Nombre','TipoBarrio')}
        if any(v is None for v in values.values()):continue
        name=values['Nombre'].group(1).strip();kind=values['TipoBarrio'].group(1).strip();stats[kind]+=1
        if kind!='BarrioOficial' or not name:continue
        for i,poly in enumerate(feature.findall('.//k:Polygon',ns)):
            outer=poly.findtext('k:outerBoundaryIs/k:LinearRing/k:coordinates','',ns)
            inner=[r.text for r in poly.findall('k:innerBoundaryIs/k:LinearRing/k:coordinates',ns)]
            parse=lambda s:[[float(v) for v in coord.split(',')[:2]] for coord in s.split()]
            if outer:polygons.append({'id':feature.attrib['id']+':'+str(i),'name':name,'outer':[parse(outer)],
                                      'inner':[parse(x) for x in inner if x], 'incomplete':0})
    return Grid(polygons),stats

def georef_polygons(features):
    rows=[]
    for feature in features:
        geom=feature['geometry'];groups=[geom['coordinates']] if geom['type']=='Polygon' else geom['coordinates']
        for i,rings in enumerate(groups):
            rows.append({'id':feature['properties']['id']+':'+str(i),'georefId':feature['properties']['id'],
                         'name':feature['properties']['nombre'],'outer':[rings[0]],'inner':rings[1:],'incomplete':0})
    return rows

def main():
    p=argparse.ArgumentParser()
    for k in ('osm','uta','uta-quarantine','georef','locality-boundaries','admin-boundaries','neighborhood-boundaries','caba','cordoba','pilot','output-directory'):p.add_argument('--'+k,required=True)
    a=p.parse_args();out=pathlib.Path(a.output_directory)
    targets={k:out/f'geo-07c2-national-{k}.json' for k in ('neighborhoods','pending','subneighborhoods','breakdown')}
    if any(x.exists() for x in targets.values()):raise SystemExit('Refusing to overwrite national outputs')
    uta=json.loads(pathlib.Path(a.uta).read_text(encoding='utf8'))['rows']
    quarantine_bytes=pathlib.Path(a.uta_quarantine).read_bytes()
    if hashlib.sha256(quarantine_bytes).hexdigest()!='6ea599f8bbfdeb98f4299d5e0a8ab69c1ae4bb98d0102f2453d1f676dd40ba0e':
        raise SystemExit('Approved UTA quarantine changed')
    uta_quarantine={r['code'] for r in json.loads(quarantine_bytes)['quarantine']}
    geo=pathlib.Path(a.georef)
    depts=json.loads((geo/'departamentos.json').read_text(encoding='utf8'))['departamentos']
    provinces=json.loads((geo/'provincias.json').read_text(encoding='utf8'))['provincias']
    by_dept={d['id']:d for d in depts};by_prov={pr['id']:pr for pr in provinces}
    georef_province_bytes=(geo/'provincias.geojson').read_bytes()
    georef_dept_bytes=(geo/'departamentos.geojson').read_bytes()
    georef_province_sha=hashlib.sha256(georef_province_bytes).hexdigest()
    georef_dept_sha=hashlib.sha256(georef_dept_bytes).hexdigest()
    georef_province=json.loads(georef_province_bytes)['features']
    georef_dept=json.loads(georef_dept_bytes)['features']
    if len(georef_province)!=24 or len(georef_dept)!=529 or {x['properties']['id'] for x in georef_province}!=set(by_prov) or {x['properties']['id'] for x in georef_dept}!=set(by_dept):
        raise SystemExit('Official Georef polygons do not match approved parent IDs')
    loc_bytes=pathlib.Path(a.locality_boundaries).read_bytes();admin_bytes=pathlib.Path(a.admin_boundaries).read_bytes()
    barrio_bytes=pathlib.Path(a.neighborhood_boundaries).read_bytes()
    loc_sha=hashlib.sha256(loc_bytes).hexdigest();admin_sha=hashlib.sha256(admin_bytes).hexdigest()
    barrio_sha=hashlib.sha256(barrio_bytes).hexdigest()
    loc_data=json.loads(loc_bytes);admin_data=json.loads(admin_bytes);barrio_data=json.loads(barrio_bytes)
    if loc_data['pbfSha256']!=OSM_SHA or admin_data['pbfSha256']!=OSM_SHA or barrio_data['pbfSha256']!=OSM_SHA:raise SystemExit('Boundary/PBF mismatch')
    loc_polys=loc_data['relations'];admin_polys=admin_data['relations']
    loc_index=Grid(loc_polys);barrio_index=Grid(barrio_data['relations'])
    province_index=Grid([r for r in admin_polys if r['adminLevel']=='4'])
    dept_index=Grid([r for r in admin_polys if r['adminLevel'] in ('5','6')])

    # Establish OSM admin boundary↔Georef identity using official centroids,
    # exact jurisdiction names and uniqueness; never infer via polygon centroid.
    for pr in provinces:
        centre=pr.get('centroide') or {}
        pt=(centre.get('lon'),centre.get('lat'))
        if None in pt:continue
        hits=[r for r in province_index.at(pt) if label_matches(clean_admin(r['name']),clean_admin(pr['nombre']))]
        if len(hits)==1:hits[0].setdefault('georefProvinces',[]).append(pr['id'])
    mapped_prov={r['id']:r['georefProvinces'][0] for r in province_index.polys if len(r.get('georefProvinces',[]))==1}
    for d in depts:
        centre=d.get('centroide') or {};pt=(centre.get('lon'),centre.get('lat'))
        if None in pt:continue
        hits=[r for r in dept_index.at(pt) if label_matches(clean_admin(r['name']),clean_admin(d['nombre']))
              and any(mapped_prov.get(pr['id'])==d['provincia']['id'] for pr in province_index.at(pt))]
        if len(hits)==1:hits[0].setdefault('georefDepartments',[]).append(d['id'])
    mapped_dept={r['id']:r['georefDepartments'][0] for r in dept_index.polys if len(r.get('georefDepartments',[]))==1}
    osm_province_index,osm_dept_index=province_index,dept_index
    osm_mapped_prov,osm_mapped_dept=mapped_prov,mapped_dept
    # Official GeoJSON polygons carry the same Georef IDs as the imported
    # departments and close the OSM gaps (notably Salta/Tierra del Fuego).
    province_index=Grid(georef_polygons(georef_province))
    dept_index=Grid(georef_polygons(georef_dept))
    mapped_prov={r['id']:r['georefId'] for r in province_index.polys}
    mapped_dept={r['id']:r['georefId'] for r in dept_index.polys}

    # UTA prefixes and Georef hierarchy must agree; CABA official polygons are
    # checked separately. Existing import rejects additional exceptional rows.
    uta_by_code={};uta_by_name=collections.defaultdict(list)
    for row in uta:
        code=row['code2020'];pt=point(row)
        if code in uta_quarantine or not re.fullmatch(r'\d{15}',code) or not pt or code[:2]=='02':continue
        d=by_dept.get(code[:5]);pr=by_prov.get(code[:2])
        if not d or not pr or d['provincia']['id']!=code[:2] or not label_matches(d['nombre'],row['department']) or not label_matches(pr['nombre'],row['province']):continue
        uta_by_code[code]=row;uta_by_name[norm(row['name'])].append(row)
    uta_by_department=collections.defaultdict(list)
    for row in uta_by_code.values():uta_by_department[row['code2020'][:5]].append(row)
    # Only unique OSM locality boundary matches for a specific UTA in one
    # Georef department are eligible; shared names and dual polygons quarantine.
    parent_rel=collections.defaultdict(set)
    for row in uta_by_code.values():
        pt=point(row)
        for rel in loc_index.at(pt):
            if label_matches(rel['name'],row['name']) and any(mapped_dept.get(d['id'])==row['code2020'][:5] for d in dept_index.at(pt)):
                parent_rel[rel['id']].add(row['code2020'])
    unique_parents={rid:next(iter(codes)) for rid,codes in parent_rel.items() if len(codes)==1}
    parent_counts=collections.Counter(unique_parents.values())
    unique_parents={rid:code for rid,code in unique_parents.items() if parent_counts[code]==1}

    caba=json.loads(pathlib.Path(a.caba).read_text(encoding='utf8'))['features']
    caba_polys=[]
    for f in caba:
        g=f['geometry'];groups=[g['coordinates']] if g['type']=='Polygon' else g['coordinates']
        for i,rings in enumerate(groups):caba_polys.append({'id':f"GCBA:{f['properties']['id']}:{i}", 'name':f['properties']['nombre'],
            'outer':[rings[0]],'inner':rings[1:],'incomplete':0})
    caba_index=Grid(caba_polys)
    cordoba_index,cordoba_stats=load_cordoba(a.cordoba)
    cordoba_sha=hashlib.sha256(pathlib.Path(a.cordoba).read_bytes()).hexdigest()
    pilot=json.loads(pathlib.Path(a.pilot).read_text(encoding='utf8'))
    if {r['externalId'] for r in pilot['rows']}!=PILOT:raise SystemExit('Unexpected pilot batch')

    inputs=[]
    with open(a.osm,encoding='utf8') as stream:
        for line in stream:
            item=json.loads(line)
            if item['tags'].get('place') in ('suburb','quarter','neighbourhood'):
                inputs.append(item)
    eligible=[];pending=[];sub=[];counts=collections.Counter();by_location=collections.Counter()
    for obj in inputs:
        tags=obj['tags'];name=obj.get('name');coords=obj.get('coordinates')
        record={'osmId':obj['id'],'name':name,'place':tags['place'],'coordinates':coords,
                'source':'© OpenStreetMap contributors','license':'ODbL-1.0','pbfSha256':OSM_SHA}
        if PRIVATE.search(name or '') or tags.get('access')=='private' or tags.get('residential') in ('gated','private'):
            record['category']='POSSIBLE_PRIVATE_URBANIZATION'
        if obj['id'].startswith('n') and obj['id'][1:] in PILOT:
            counts['PILOT_RETAINED']+=1;continue
        if not coords:
            pending.append({**record,'reason':'NO_POINT_GEOMETRY'});counts['NO_POINT_GEOMETRY']+=1;continue
        pt=(coords['lon'],coords['lat'])
        ca=list(caba_index.at(pt))
        if ca:
            f=ca[0]['name'];record.update(province='Ciudad Autónoma de Buenos Aires',department=f)
            if label_matches(f,name) or (norm(f),norm(name)) in {('la boca','boca'),('villa gral mitre','villa general mitre')}:
                pending.append({**record,'reason':'EXISTING_CABA_LOCALITY'});counts['EXISTING_CABA_LOCALITY']+=1
            elif record.get('category')=='POSSIBLE_PRIVATE_URBANIZATION':
                pending.append({**record,'reason':'CABA_PRIVATE_REVIEW'});counts['CABA_PRIVATE_REVIEW']+=1
            elif tags['place'] in ('quarter','neighbourhood'):
                sub.append({**record,'possibleParentLocality':f,'reason':'CABA_SUBAREA_REVIEW'});counts['CABA_SUBAREA_REVIEW']+=1
            else:pending.append({**record,'reason':'CABA_OTHER_CLASS'});counts['CABA_OTHER_CLASS']+=1
            continue
        prov=[mapped_prov.get(r['id']) for r in province_index.at(pt) if r['id'] in mapped_prov]
        dep=[mapped_dept.get(r['id']) for r in dept_index.at(pt) if r['id'] in mapped_dept]
        prov=list(set(prov));dep=list(set(dep))
        if len(prov)==1:record['province']=by_prov[prov[0]]['nombre']
        if len(dep)==1:record['department']=by_dept[dep[0]]['nombre'];record['georefDepartmentId']=dep[0]
        if len(prov)!=1 or len(dep)!=1 or by_dept[dep[0]]['provincia']['id']!=prov[0]:
            pending.append({**record,'reason':'UNRESOLVED_ADMIN_GEOMETRY'});counts['UNRESOLVED_ADMIN_GEOMETRY']+=1;continue
        osm_prov={osm_mapped_prov[r['id']] for r in osm_province_index.at(pt) if r['id'] in osm_mapped_prov}
        osm_dep={osm_mapped_dept[r['id']] for r in osm_dept_index.at(pt) if r['id'] in osm_mapped_dept}
        if (osm_prov and osm_prov!={prov[0]}) or (osm_dep and osm_dep!={dep[0]}):
            pending.append({**record,'reason':'OSM_GEOREF_ADMIN_DISAGREEMENT'});counts['OSM_GEOREF_ADMIN_DISAGREEMENT']+=1;continue
        matches=[(r,unique_parents[r['id']]) for r in loc_index.at(pt) if r['id'] in unique_parents
                 and unique_parents[r['id']][:5]==dep[0]]
        codes=set(code for _,code in matches)
        explicit=tags.get('is_in:city')
        if not codes and explicit:
            codes={r['code2020'] for r in uta_by_department[dep[0]]
                   if label_matches(explicit,r['name']) and any(mapped_dept.get(d['id'])==dep[0] for d in dept_index.at(point(r)))}
            if len(codes)==1:record['parentMethod']='EXPLICIT_OSM_IS_IN_CITY_AND_GEOREF_DEPARTMENT'
        if len(codes)!=1:
            reason='AMBIGUOUS_LOCALITY_POLYGONS' if codes else 'NO_ACCREDITED_LOCALITY'
            pending.append({**record,'reason':reason,'parentCandidates':sorted(codes)});counts[reason]+=1;continue
        code=next(iter(codes));parent=uta_by_code[code]
        record.update(parentUtaCode=code,parentLocality=parent['name'],parentBoundaryRelations=sorted(r['id'] for r,c in matches if c==code))
        if obj['id'][0]!='n' or not name or name.strip()!=name:
            reason='NON_NODE_OR_UNNAMED';pending.append({**record,'reason':reason});counts[reason]+=1;continue
        if '�' in name:
            pending.append({**record,'reason':'ENCODING_DAMAGED'});counts['ENCODING_DAMAGED']+=1;continue
        if record.get('category')=='POSSIBLE_PRIVATE_URBANIZATION':
            pending.append({**record,'reason':'POSSIBLE_PRIVATE_URBANIZATION'});counts['POSSIBLE_PRIVATE_URBANIZATION']+=1;continue
        if tags['place']=='suburb':
            pending.append({**record,'reason':'SUBURB_POSSIBLE_LOCALITY'});counts['SUBURB_POSSIBLE_LOCALITY']+=1;continue
        if norm(name)==norm(parent['name']) or any(norm(name)==norm(u['name']) for u in uta_by_department[dep[0]]):
            pending.append({**record,'reason':'LOCALITY_NAME_COLLISION'});counts['LOCALITY_NAME_COLLISION']+=1;continue
        if norm(name).startswith(norm(parent['name'])+' ') and norm(name).split()[-1] in ('centro','norte','sur','este','oeste'):
            sub.append({**record,'possibleParentLocality':parent['name'],'reason':'POSSIBLE_SUBAREA'});counts['POSSIBLE_SUBAREA']+=1;continue
        barrio_boundaries=[r for r in barrio_index.at(pt) if label_matches(r['name'],name)]
        official=[r for r in cordoba_index.at(pt) if prov[0]=='14' and label_matches(r['name'],name)]
        if len(barrio_boundaries)>1 or len(official)>1:
            pending.append({**record,'reason':'AMBIGUOUS_BARRIO_POLYGONS'});counts['AMBIGUOUS_BARRIO_POLYGONS']+=1;continue
        if not barrio_boundaries and not official:
            reason='AMBIGUOUS_BARRIO_POLYGONS' if barrio_boundaries else 'OSM_POINT_ONLY_NO_BARRIO_BOUNDARY'
            pending.append({**record,'reason':reason});counts[reason]+=1;continue
        # No unreviewed boundary may overlap a different accredited UTA parent
        # in this department. Vertex checks are deliberately conservative.
        boundary=barrio_boundaries[0] if barrio_boundaries else official[0]
        competing={unique_parents[r['id']] for ring in boundary['outer'] for vertex in ring
                   for r in loc_index.at(vertex) if r['id'] in unique_parents and unique_parents[r['id']][:5]==dep[0]
                   and unique_parents[r['id']]!=code}
        if competing:
            pending.append({**record,'reason':'BARRIO_BOUNDARY_SPANS_LOCALITIES','competingParents':sorted(competing)})
            counts['BARRIO_BOUNDARY_SPANS_LOCALITIES']+=1;continue
        if not matches and record.get('parentMethod')!='EXPLICIT_OSM_IS_IN_CITY_AND_GEOREF_DEPARTMENT':
            pending.append({**record,'reason':'NO_LOCALITY_EVIDENCE'});counts['NO_LOCALITY_EVIDENCE']+=1;continue
        eligible.append({'name':name,'province':parent['province'].title(),'department':parent['department'].title(),
          'locality':parent['name'],'parentUtaCode':code,'source':'OSM','objectType':'NODE','externalId':obj['id'][1:],
          'datasetVersion':f'sha256:{OSM_SHA}','sourceReference':f"https://www.openstreetmap.org/node/{obj['id'][1:]}",
          'license':'ODbL-1.0','evidence':{'osmPlace':tags['place'],'osmPoint':coords,'parentUtaCode':code,
          'georefDepartmentId':dep[0],'boundaryRelationIds':record['parentBoundaryRelations'],
          'georefProvinceGeometrySha256':georef_province_sha,
          'georefDepartmentGeometrySha256':georef_dept_sha,
          'neighborhoodBoundaryRelationId':barrio_boundaries[0]['id'] if barrio_boundaries else None,
          'neighborhoodBoundarySha256':barrio_sha if barrio_boundaries else None,
          'cordobaOfficialFeatureId':official[0]['id'] if official else None,
          'cordobaOfficialSourceReference':'https://gobiernoabierto.cordoba.gob.ar/data/datos-abiertos/categoria/geografia-y-mapas/barrios-de-la-ciudad/118' if official else None,
          'cordobaOfficialSha256':cordoba_sha if official else None,
          'administrativeBoundarySha256':admin_sha,
          'localityBoundarySha256':loc_sha,
          'method':record.get('parentMethod','UTA_CENTROID_AND_OSM_LOCALITY_POLYGON_WITHIN_GEOREF_DEPARTMENT')}})
        counts['AUTO_CANDIDATE']+=1
        if official:counts['CORDOBA_OFFICIAL_CORROBORATED']+=1
    # Merge approved pilot and resolve intra-batch homonyms/duplicate OSM IDs.
    eligible.extend(pilot['rows'])
    # Nordelta is tagged place=town and has an administrative boundary: it is
    # deliberately outside the neighborhood selection and retained for review.
    pending.append({'osmId':'n1914513178','name':'Nordelta','place':'town','coordinates':{'lon':-58.6494578,'lat':-34.4143804},
                    'source':'© OpenStreetMap contributors','license':'ODbL-1.0','pbfSha256':OSM_SHA,
                    'category':'POSSIBLE_PRIVATE_URBANIZATION','reason':'LOCALITY_OR_URBANIZATION_NORDELTA_REVIEW'})
    counts['LOCALITY_OR_URBANIZATION_NORDELTA_REVIEW']+=1
    name_keys=collections.Counter((r['parentUtaCode'],norm(r['name'])) for r in eligible)
    source_keys=collections.Counter((r['objectType'],r['externalId']) for r in eligible)
    accepted=[]
    for row in eligible:
        if name_keys[(row['parentUtaCode'],norm(row['name']))]>1 or source_keys[(row['objectType'],row['externalId'])]>1:
            pending.append({'osmId':'n'+row['externalId'],'name':row['name'],'parentUtaCode':row['parentUtaCode'],
                            'reason':'BATCH_DUPLICATE_NAME_OR_OSM_ID'});counts['BATCH_DUPLICATE_NAME_OR_OSM_ID']+=1
        else:accepted.append(row)
    accepted.sort(key=lambda r:(r['province'],r['department'],r['locality'],r['name'],r['externalId']))
    pending.sort(key=lambda r:r['osmId']);sub.sort(key=lambda r:r['osmId'])
    for row in accepted:by_location[(row['province'],row['department'],'accepted')]+=1
    for category,rows in (('pending',pending),('sub',sub)):
        for row in rows:by_location[(row.get('province','UNRESOLVED'),row.get('department','UNRESOLVED'),category)]+=1
    metadata={'capturedAt':pilot['capturedAt'],'rows':accepted}
    breakdown={'inputCandidates':len(inputs),'accepted':len(accepted),'pending':len(pending),'possibleSubneighborhoods':len(sub),
        'privateCandidates':sum(r.get('category')=='POSSIBLE_PRIVATE_URBANIZATION' for r in pending),
        'reasonCounts':dict(sorted(counts.items())),'matchedAdministrativeProvinces':len(set(mapped_prov.values())),
        'matchedAdministrativeDepartments':len(set(mapped_dept.values())),'matchedLocalityPolygons':len(unique_parents),
        'corroboratedOsmProvinces':len(set(osm_mapped_prov.values())),'corroboratedOsmDepartments':len(set(osm_mapped_dept.values())),
        'cordobaOfficialFeatures':cordoba_stats['BarrioOficial'],'cordobaNonOfficialFeatures':cordoba_stats['BarrioNoOficial'],
        'byProvinceDepartment':[{'province':p,'department':d,'category':cat,'count':value} for (p,d,cat),value in sorted(by_location.items())]}
    out.mkdir(parents=True,exist_ok=True)
    for k,data in [('neighborhoods',metadata),('pending',{'rows':pending}),('subneighborhoods',{'rows':sub}),('breakdown',breakdown)]:
        targets[k].write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf8')
    print(json.dumps({k:v for k,v in breakdown.items() if k!='byProvinceDepartment'},ensure_ascii=False))

if __name__=='__main__':main()

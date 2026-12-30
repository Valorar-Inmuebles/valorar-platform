"""Extract neighborhood-level OSM relation polygons for independently checked point labels."""
import argparse
import hashlib
import json
import pathlib
import runpy
import osmium

SHA='b94b4cc37b56d9babc7a692b102ce0f290648036ea808f1cfb6a6d942e424a2e'

class Relations(osmium.SimpleHandler):
    def __init__(self,names,normalize):super().__init__();self.names=names;self.normalize=normalize;self.items={}
    def relation(self,r):
        if r.tags.get('boundary')!='administrative' or r.tags.get('admin_level') not in ('9','10') or self.normalize(r.tags.get('name','')) not in self.names:return
        outer=[m.ref for m in r.members if m.type=='w' and m.role=='outer']
        inner=[m.ref for m in r.members if m.type=='w' and m.role=='inner']
        if outer and len(outer)+len(inner)<=350:self.items[r.id]={'id':f'r{r.id}','name':r.tags.get('name'),
            'adminLevel':r.tags.get('admin_level'),'outerWays':outer,'innerWays':inner}

def main():
    p=argparse.ArgumentParser()
    for arg in ('pbf','osm','output'):p.add_argument('--'+arg,required=True)
    a=p.parse_args();o=pathlib.Path(a.output)
    if o.exists():raise SystemExit('Refusing overwrite')
    h=hashlib.sha256()
    with open(a.pbf,'rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
    if h.hexdigest()!=SHA:raise SystemExit('Wrong PBF')
    helper=runpy.run_path(str(pathlib.Path(__file__).with_name('build-national-neighborhoods.py')))
    norm=helper['norm'];names=set()
    for line in open(a.osm,encoding='utf8'):
        row=json.loads(line)
        if row['osm_type']=='node' and row['tags'].get('place') in ('quarter','neighbourhood') and row.get('name'):
            names.add(norm(row['name']))
    module=runpy.run_path(str(pathlib.Path(__file__).with_name('extract-national-osm-locality-boundaries.py')))
    rel=Relations(names,norm);rel.apply_file(a.pbf)
    ways=module['Ways']({w for r in rel.items.values() for w in r['outerWays']+r['innerWays']});ways.apply_file(a.pbf)
    nodes=module['Nodes']({n for ns in ways.items.values() for n in ns});nodes.apply_file(a.pbf)
    assemble=runpy.run_path(str(pathlib.Path(__file__).with_name('extract-pilot-osm-boundaries.py')))['assemble']
    rows=[];bad=0
    for r in rel.items.values():
        outer,x=assemble(r.pop('outerWays'),ways.items,nodes.items)
        inner,y=assemble(r.pop('innerWays'),ways.items,nodes.items)
        if x+y or not outer:bad+=1
        rows.append({**r,'outer':outer,'inner':inner,'incomplete':x+y})
    o.parent.mkdir(parents=True,exist_ok=True)
    o.write_text(json.dumps({'pbfSha256':SHA,'relations':rows},ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
    print(json.dumps({'relations':len(rows),'ways':len(ways.items),'nodes':len(nodes.items),'incomplete':bad}))

if __name__=='__main__':main()

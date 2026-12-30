"""Extract only OSM province/department candidate boundaries for national geo matching."""
import argparse
import hashlib
import json
import pathlib
import runpy
import osmium

SHA = 'b94b4cc37b56d9babc7a692b102ce0f290648036ea808f1cfb6a6d942e424a2e'

class Relations(osmium.SimpleHandler):
    def __init__(self):super().__init__();self.items={}
    def relation(self,r):
        if r.tags.get('boundary')!='administrative' or r.tags.get('admin_level') not in ('4','5','6'):return
        outer=[m.ref for m in r.members if m.type=='w' and m.role=='outer']
        inner=[m.ref for m in r.members if m.type=='w' and m.role=='inner']
        if outer and len(outer)+len(inner)<=1500:
            self.items[r.id]={'id':f'r{r.id}','name':r.tags.get('name'), 'adminLevel':r.tags.get('admin_level'),
                              'outerWays':outer,'innerWays':inner}

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--pbf',required=True);p.add_argument('--output',required=True)
    a=p.parse_args();output=pathlib.Path(a.output)
    if output.exists():raise SystemExit('Refusing to overwrite capture')
    digest=hashlib.sha256()
    with open(a.pbf,'rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''):digest.update(chunk)
    if digest.hexdigest()!=SHA:raise SystemExit('Wrong PBF')
    module=runpy.run_path(str(pathlib.Path(__file__).with_name('extract-national-osm-locality-boundaries.py')))
    rel=Relations();rel.apply_file(a.pbf)
    ways=module['Ways']({w for r in rel.items.values() for w in r['outerWays']+r['innerWays']});ways.apply_file(a.pbf)
    nodes=module['Nodes']({n for ns in ways.items.values() for n in ns});nodes.apply_file(a.pbf)
    assemble=runpy.run_path(str(pathlib.Path(__file__).with_name('extract-pilot-osm-boundaries.py')))['assemble']
    rows=[];bad=0
    for row in rel.items.values():
        outer,x=assemble(row.pop('outerWays'),ways.items,nodes.items)
        inner,y=assemble(row.pop('innerWays'),ways.items,nodes.items)
        if x+y or not outer:bad+=1
        rows.append({**row,'outer':outer,'inner':inner,'incomplete':x+y})
    output.parent.mkdir(parents=True,exist_ok=True)
    output.write_text(json.dumps({'pbfSha256':SHA,'relations':rows},ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf8')
    print(json.dumps({'relations':len(rows),'ways':len(ways.items),'nodes':len(nodes.items),'incomplete':bad}))

if __name__=='__main__':main()

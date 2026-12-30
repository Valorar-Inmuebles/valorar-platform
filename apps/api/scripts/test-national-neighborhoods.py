"""Focused tests for spatial containment and damaged-source label handling."""
import pathlib
import runpy
import unittest
import io
import zipfile

module=runpy.run_path(str(pathlib.Path(__file__).with_name('build-national-neighborhoods.py')))
Grid=module['Grid'];label_matches=module['label_matches']
load_cordoba=module['load_cordoba']
georef_polygons=module['georef_polygons']

class SpatialEvidence(unittest.TestCase):
    def test_polygon_with_hole_never_assigns_inner_point(self):
        polygon={'id':'r1','outer':[[[0,0],[4,0],[4,4],[0,4],[0,0]]],
                 'inner':[[[1,1],[3,1],[3,3],[1,3],[1,1]]], 'incomplete':0}
        grid=Grid([polygon],step=1)
        self.assertEqual([p['id'] for p in grid.at((.5,.5))],['r1'])
        self.assertEqual(list(grid.at((2,2))),[])
        self.assertEqual(list(grid.at((5,5))),[])

    def test_incomplete_polygon_and_wrong_name_are_not_evidence(self):
        polygon={'id':'r2','outer':[[[0,0],[4,0],[4,4],[0,4],[0,0]]], 'inner':[], 'incomplete':1}
        self.assertEqual(list(Grid([polygon]).at((2,2))),[])
        self.assertTrue(label_matches('Lan�s Oeste','LANUS OESTE'))
        self.assertFalse(label_matches('Lan�s Oeste','Lanús Este'))

    def test_cordoba_only_official_polygon_corroborates(self):
        xml='''<kml xmlns="http://www.opengis.net/kml/2.2"><Document>{}</Document></kml>'''
        feature='''<Placemark id="{}"><description>&lt;td&gt;Nombre&lt;/td&gt;&lt;td&gt;{}&lt;/td&gt;
            &lt;td&gt;TipoBarrio&lt;/td&gt;&lt;td&gt;{}&lt;/td&gt;</description><Polygon><outerBoundaryIs><LinearRing>
            <coordinates>0,0,0 4,0,0 4,4,0 0,4,0 0,0,0</coordinates>
            </LinearRing></outerBoundaryIs></Polygon></Placemark>'''
        data=io.BytesIO()
        with zipfile.ZipFile(data,'w') as archive:
            archive.writestr('doc.kml',xml.format(feature.format('approved','Centro América','BarrioOficial')+
                         feature.format('unofficial','Loteo Sur','BarrioNoOficial')))
        index,stats=load_cordoba(io.BytesIO(data.getvalue()))
        self.assertEqual(stats['BarrioOficial'],1)
        self.assertEqual(stats['BarrioNoOficial'],1)
        self.assertEqual([r['id'] for r in index.at((2,2))],['approved:0'])

    def test_official_multipolygon_keeps_single_georef_parent_id(self):
        square=[[0,0],[1,0],[1,1],[0,1],[0,0]]
        second=[[3,3],[4,3],[4,4],[3,4],[3,3]]
        features=[{'properties':{'id':'14014','nombre':'Capital'},
                   'geometry':{'type':'MultiPolygon','coordinates':[[square],[second]]}}]
        index=Grid(georef_polygons(features))
        self.assertEqual({r['georefId'] for r in index.at((.5,.5))},{'14014'})
        self.assertEqual({r['georefId'] for r in index.at((3.5,3.5))},{'14014'})

if __name__=='__main__':unittest.main()

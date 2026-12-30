"""Exercise exact relation membership, operator precedence and fallback."""
import json,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
import logos

a,b=logos.operators
def route(i,operator,station):
    return dict(id=i,tags=dict(type='route',route='train',operator=operator),
                members=[dict(type='node',ref=station)])
sites=[dict(type='node',id=i,lon=155,lat=9,tags=dict(railway='station',operator=a)) for i in range(1,6)]
relations=[route(1,b,1),route(2,a,2),route(3,b,2),route(4,a,2),
           route(5,a,3),route(6,'Other',3),route(7,'',4),
           dict(id=8,tags=dict(type='route_master',operator=b),members=[dict(type='relation',ref=7)])]
marks=json.loads(next(iter(logos.build_logos(sites,relations).values())))[0]
assert marks=={'n1':'gaoquan','n2':['gaoquan','jinsha'],'n3':['jinsha','@train'],'n4':'gaoquan','n5':'jinsha'},marks
print('Operator precedence and fallback passed')

# Recettes des équipements et de leurs ingrédients fabricables (DofusDB) -> src/recettes.js
import json,sys,os,time,urllib.request,urllib.parse
from concurrent.futures import ThreadPoolExecutor
def get(p,q=()):
    for k in range(3):
        try: return json.load(urllib.request.urlopen('https://api.dofusdb.fr/%s?'%p+urllib.parse.urlencode(list(q),safe='$[]'),timeout=20))
        except Exception as e: err=e; time.sleep(1)
    sys.exit('DofusDB injoignable, on garde les recettes précédentes : %s'%err)
def tout(p,q):
    n=get(p,q+[('$limit',1)])['total']
    with ThreadPoolExecutor(4) as ex: pages=list(ex.map(lambda o:get(p,q+[('$limit',50),('$skip',o),('$sort[id]',1)])['data'],range(0,n,50)))
    return [x for g in pages for x in g]
s=open('src/items.js').read(); EQ={i[0] for i in json.loads(s[s.index('const ITEMS = ')+14:s.index(';\nif')])}
R={r['resultId']:r for r in tout('recipes',[('$select[]',x) for x in('id','resultId','resultLevel','resultName','ingredientIds','quantities','jobId')])}
JOBS={j['id']:j['name']['fr'] for j in tout('jobs',[])}
# On part des équipements, puis on descend dans les ingrédients fabricables.
garde,pile={},[i for i,r in R.items() if r['resultName']['fr'] in EQ]
while pile:
    i=pile.pop()
    if i in garde: continue
    garde[i]=R[i]; pile+=[x for x in R[i]['ingredientIds'] if x in R and x not in garde]
ids=sorted({x for r in garde.values() for x in r['ingredientIds']})
with ThreadPoolExecutor(4) as ex: lots=list(ex.map(lambda k:get('items',[('$limit',50),('$select[]','id'),('$select[]','name')]+[('id[$in][]',v) for v in ids[k:k+50]])['data'],range(0,len(ids),50)))
N={x['id']:x['name']['fr'] for g in lots for x in g}
noms=sorted(set(N.values())); ix={n:i for i,n in enumerate(noms)}; jobs=sorted(set(JOBS.values())); out={}
for i,r in sorted(garde.items()):
    if any(x not in N for x in r['ingredientIds']): continue
    out.setdefault(r['resultName']['fr'],[jobs.index(JOBS[r['jobId']]) if r['jobId'] in JOBS else -1,r['resultLevel'],[v for x,q in zip(r['ingredientIds'],r['quantities']) for v in (ix[N[x]],q)]])
if len(out)<2000: sys.exit('Trop peu de recettes reçues (%d), on garde les précédentes.'%len(out))
open('src/recettes.js','w').write('// Source : DofusDB (tools/recettes.py). r : { objet : [métier, niveau, [ingrédient, quantité, …]] }\nconst RECETTES = '+json.dumps({'ing':noms,'jobs':jobs,'r':out},ensure_ascii=False,separators=(',',':'))+';\nif (typeof module !== "undefined") module.exports = { RECETTES };\n')
print('%d recettes, %d ingrédients'%(len(out),len(noms)))

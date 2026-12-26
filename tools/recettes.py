# Noms des ingrédients et des équipements fabricables (DofusDB) -> src/recettes.js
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
R={r['resultId']:r for r in tout('recipes',[('$select[]',x) for x in('id','resultId','resultName','ingredientIds')])}
# On part des équipements, puis on descend dans les ingrédients fabricables.
garde,pile={},[i for i,r in R.items() if r['resultName']['fr'] in EQ]
while pile:
    i=pile.pop()
    if i in garde: continue
    garde[i]=R[i]; pile+=[x for x in R[i]['ingredientIds'] if x in R and x not in garde]
ids=sorted({x for r in garde.values() for x in r['ingredientIds']})
with ThreadPoolExecutor(4) as ex: lots=list(ex.map(lambda k:get('items',[('$limit',50),('$select[]','id'),('$select[]','name')]+[('id[$in][]',v) for v in ids[k:k+50]])['data'],range(0,len(ids),50)))
N={x['id']:x['name']['fr'] for g in lots for x in g}
noms=sorted(set(N.values())); f=sorted({r['resultName']['fr'] for r in garde.values()}&EQ)
if len(f)<2000: sys.exit('Trop peu de recettes reçues (%d), on garde les précédentes.'%len(f))
open('src/recettes.js','w').write('// Source : DofusDB (tools/recettes.py). ing : noms des ingrédients ; f : équipements fabricables.\nconst RECETTES = '+json.dumps({'ing':noms,'f':f},ensure_ascii=False,separators=(',',':'))+';\nif (typeof module !== "undefined") module.exports = { RECETTES };\n')
print('%d équipements fabricables, %d ingrédients'%(len(f),len(noms)))

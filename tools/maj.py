# Met à jour les runes (src/data.js) et les équipements (src/items.js) depuis DofusDB.
# S'arrête sans rien écrire si les données reçues ont l'air incomplètes.
import json,sys,datetime,urllib.request,urllib.parse,re
from concurrent.futures import ThreadPoolExecutor
def get(p,q):
    for k in range(3):
        try: return json.load(urllib.request.urlopen('https://api.dofusdb.fr/'+p+'?'+urllib.parse.urlencode(q,safe='$[]'),timeout=20))
        except Exception as e: err=e
    raise err
SUP=[1,2,3,4,5,7,10,11]
types=[]
for s in SUP:
    r=get('item-types',{'superTypeId':s,'$limit':50}); types+=[(t['id'],t['name']['fr']) for t in r['data']]
T=dict(types)
src=open('src/data.js').read(); i0,i1=src.index('{'),src.index(';\nif'); STATS=json.loads(src[i0:i1])
norm=lambda n:n.replace('{{~ps}}','s').replace('{{~zs}}','').strip()
def nom(d): return norm(re.sub(r'^-?#1\{\{~1~2 à (?:-)?\}\}#2','',d))
# Runes : type 78 ; la rune de chasse et la signature sont à part.
runes=[r for s in range(0,250,50) for r in get('items',[('typeId',78),('$limit',50),('$skip',s)])['data']]
runes=[r for r in runes if r['effects'] and r['effects'][0]['effectId']!=795]
rid=sorted({r['effects'][0]['effectId'] for r in runes}); ef={}
for k in range(0,len(rid),50):
    for e in get('effects',[('$limit',50)]+[('id[$in][]',x) for x in rid[k:k+50]])['data']: ef[e['id']]=e
new={}
for r in runes:
    e=r['effects'][0]; new.setdefault(nom(ef[e['effectId']]['description']['fr']),{'w':round(ef[e['effectId']]['effectPowerRate'],3),'runes':[]})['runes'].append([r['name']['fr'].replace('Rune ',''),e['from']])
for v in new.values(): v['runes'].sort(key=lambda x:x[1])
new['Arme de chasse']=STATS['Arme de chasse']
perdu=[k for k in STATS if k not in new]
if perdu: sys.exit('Stats disparues, rien n\'est modifié : '+', '.join(perdu))
STATS=new; data=src[:i0]+json.dumps(new,ensure_ascii=False,indent=0)+src[i1:]
q=[('$limit',50)]+[('typeId[$in][]',t) for t in T]+[('$select[]',x) for x in('id','name','level','effects','typeId','exchangeable','isSaleable','dropMonsterIds','itemSetId')]
n=get('items',q)['total']
with ThreadPoolExecutor(5) as p: pages=list(p.map(lambda s:get('items',q+[('$skip',s),('$sort[id]',1)])['data'],range(0,n,50)))
items={i['id']:i for g in pages for i in g}.values()
ns=get('item-sets',[('$limit',1)])['total']; SETS={x['id']:x['name']['fr'] for s in range(0,ns,50) for x in get('item-sets',[('$limit',50),('$skip',s),('$select[]','id'),('$select[]','name'),('$sort[id]',1)])['data']}
ids=sorted({e['effectId'] for i in items for e in i.get('effects') or []})
E={}
for k in range(0,len(ids),50):
    for e in get('effects',[('$limit',50)]+[('id[$in][]',x) for x in ids[k:k+50]])['data']: E[e['id']]=e
def key(e):
    d=(E.get(e['effectId'],{}).get('description') or {}).get('fr') or ''
    return nom(d),d.startswith('-')
keys=list(STATS); out=[]; miss={}
for i in items:
    L=[]
    for e in i.get('effects') or []:
        k,neg=key(e)
        if k not in STATS: miss[k]=miss.get(k,0)+1; continue
        a,b=e['from'],e['to'] or e['from']
        if neg: a,b=-b,-a
        if k=='Arme de chasse': a=b=1 # effet sans valeur
        L.append([keys.index(k),min(a,b),max(a,b)])
    lie=any(((E.get(e['effectId'],{}).get('description') or {}).get('fr') or '').startswith('Lié') for e in i.get('effects') or [])
    if L: out.append([i['name']['fr'],i['level'],L,T[i['typeId']],0 if lie or not i.get('exchangeable',True) or not i.get('isSaleable',True) else 1,1 if i.get('dropMonsterIds') else 0,SETS.get(i.get('itemSetId'),'')])
out.sort(key=lambda o:(o[0],o[1]))
old=open('src/items.js').read(); OLD=json.loads(old[old.index('const ITEMS = ')+14:old.index(';\nif')])
if len(out)<0.95*len(OLD): sys.exit('Trop peu d\'items reçus (%d contre %d), rien n\'est modifié.'%(len(out),len(OLD)))
A={(o[0],o[1]):o[2] for o in OLD}; B={(o[0],o[1]):o[2] for o in out}
nv=[k[0] for k in B if k not in A]; mod=[k[0] for k in B if k in A and sorted(A[k])!=sorted(B[k])]; dis=[k[0] for k in A if k not in B]
today=datetime.date.today().strftime('%d/%m/%Y')
open('src/data.js','w').write(data)
open('src/items.js','w').write('// Source : DofusDB (tools/maj.py). [nom, niveau, [[index de stat, min, max]…], type, vendable, dropable, panoplie]\nconst ITEMS_DATE = "'+today+'";\nconst ITEMS = '+json.dumps(out,ensure_ascii=False,separators=(',',':'))+';\nif (typeof module !== "undefined") module.exports = { ITEMS, ITEMS_DATE };\n')
print('Données du %s : %d items, %d nouveaux, %d modifiés, %d retirés'%(today,len(out),len(nv),len(mod),len(dis)))
for t,l in(('Nouveaux',nv),('Modifiés',mod),('Retirés',dis)):
    if l: print(t+' : '+', '.join(l[:40]))

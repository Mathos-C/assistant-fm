# Compare les équipements et recettes de la bêta à ceux du jeu actuel (DofusDB), pour voir les changements avant leur sortie.
# Ne télécharge rien si aucune des deux versions n'a bougé depuis la dernière fois.
import json,re,sys,time,datetime,os,urllib.request,urllib.parse
from concurrent.futures import ThreadPoolExecutor
def get(b,p,q=()):
    for k in range(3):
        try: return json.load(urllib.request.urlopen('https://api.%sdofusdb.fr/%s?'%(b,p)+urllib.parse.urlencode(list(q),safe='$[]'),timeout=20))
        except Exception as e: err=e; time.sleep(1)
    sys.exit('DofusDB injoignable, on garde les données précédentes : %s'%err)
F='src/patch.js'; old={}
if os.path.exists(F): s=open(F).read(); old=json.loads(s[s.index('const PATCH = ')+14:s.index(';\nif')])
live,beta=get('','version'),get('beta.','version')
if (old.get('live'),old.get('beta'))==(live,beta) and '--force' not in sys.argv: print('Versions inchangées : jeu %s, bêta %s'%(live,beta)); sys.exit()
s=open('src/data.js').read(); STATS=list(json.loads(s[s.index('{'):s.index(';\nif')]).items()); K={k:i for i,(k,_) in enumerate(STATS)}
TYPES={t['id']:t['name']['fr'] for sup in (1,2,3,4,5,7,10,11) for t in get('','item-types',[('superTypeId',sup),('$limit',50)])['data']}
def tout(b,p,q):
    n=get(b,p,q+[('$limit',1)])['total']
    with ThreadPoolExecutor(4) as ex: pages=list(ex.map(lambda o:get(b,p,q+[('$limit',50),('$skip',o),('$sort[id]',1)])['data'],range(0,n,50)))
    return {x['id']:x for g in pages for x in g}
qi=[('typeId[$in][]',t) for t in TYPES]+[('$select[]',x) for x in('id','name','level','effects','typeId')]
L,B=tout('','items',qi),tout('beta.','items',qi)
qr=[('resultTypeId[$in][]',t) for t in TYPES]+[('$select[]',x) for x in('id','resultId','ingredientIds','quantities')]
rec=lambda b:{r['resultId']:sorted(zip(r['ingredientIds'],r['quantities'])) for r in tout(b,'recipes',qr).values()}
RL,RB=rec(''),rec('beta.')
if min(len(L),len(B))<2500: sys.exit('Données incomplètes, on garde les précédentes.')
sig=lambda i:sorted((e['effectId'],e['from'],e['to']) for e in i.get('effects') or [])
new=[i for i in B if i not in L]; mod=[i for i in B if i in L and (sig(L[i])!=sig(B[i]) or L[i]['level']!=B[i]['level'])]; rmod=[i for i in RB if i in B and i in L and RB[i]!=RL.get(i)]
ids=sorted({e['effectId'] for i in new+mod for x in (L.get(i),B[i]) if x for e in x.get('effects') or []}); E={}
for k in range(0,len(ids),50):
    for e in get('beta.','effects',[('$limit',50)]+[('id[$in][]',x) for x in ids[k:k+50]])['data']: E[e['id']]=(e.get('description') or {}).get('fr') or ''
def lignes(i):
    out,autre=[],[]
    for e in (i or {}).get('effects') or []:
        d=E.get(e['effectId'],''); k=re.sub(r'^-?#1\{\{~1~2 à (?:-)?\}\}#2','',d).replace('{{~ps}}','s').replace('{{~zs}}','').strip(); a,b=e['from'],e['to'] or e['from']
        if k in K: out.append([K[k],*sorted((-a,-b) if d.startswith('-') else (a,b))])
        else: autre.append([e['effectId'],a,b])
    return sorted(out),sorted(autre)
ing=sorted({x for i in set(new+mod+rmod) for x,_ in RB.get(i,[])+RL.get(i,[])}); N={}
for k in range(0,len(ing),50):
    for x in get('beta.','items',[('$limit',50),('$select[]','id'),('$select[]','name')]+[('id[$in][]',v) for v in ing[k:k+50]])['data']: N[x['id']]=x['name']['fr']
nom=lambda r:[[N.get(x,'?'),q] for x,q in r]
poids=lambda l:sum(max(0,b)*STATS[k][1]['w'] for k,a,b in l)
out=[]
for i in sorted(set(new+mod+rmod),key=lambda i:(B[i]['level'],B[i]['name']['fr'])):
    (a,xa),(b,xb)=lignes(L.get(i)),lignes(B[i]); o={'nom':B[i]['name']['fr'],'niv':B[i]['level'],'type':TYPES[B[i]['typeId']],'avant':a,'apres':b,'poids':round(poids(b)-poids(a),1),'craft':nom(RB.get(i,[]))}
    if i in new: o['neuf']=1
    if xa!=xb and i not in new: o['autre']=1
    if i in rmod: o['craftAvant']=nom(RL.get(i,[]))
    out.append(o)
p={'live':live,'beta':beta,'date':datetime.date.today().strftime('%d/%m/%Y'),'items':out}
# Quand une mise à jour sort, on garde ce qu'elle a changé.
if old.get('live') and old['live']!=live: p['prec']={'version':live,'date':p['date'],'items':old['items']}
elif old.get('prec'): p['prec']=old['prec']
open(F,'w').write('// Source : DofusDB, comparaison bêta / jeu (tools/patch.py).\nconst PATCH = '+json.dumps(p,ensure_ascii=False,separators=(',',':'))+';\nif (typeof module !== "undefined") module.exports = { PATCH };\n')
print('Jeu %s, bêta %s : %d nouveaux, %d modifiés, %d recettes changées'%(live,beta,len(new),len(mod),len(rmod)))

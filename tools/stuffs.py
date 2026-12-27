# Repère les équipements qui reviennent dans les derniers stuffs publics de DofusDB (une collecte par jour).
# On ne garde que des totaux par item et les exos PA/PM/PO choisis : ni auteur, ni nom de stuff.
import gzip,json,sys,time,datetime,urllib.request,urllib.parse
from collections import Counter,defaultdict
PAGES=int(sys.argv[1]) if len(sys.argv)>1 else 4
s=open('src/items.js').read(); NOMS={i[0] for i in json.loads(s[s.index('const ITEMS = ')+14:s.index(';\nif')])}
SLOTS=['rings','amulet','boots','helmet','cape','belt','weapon','shield']; EXO={1:'PA',23:'PM',19:'Portée'}
q=[('shared','public'),('$limit',50),('$sort[createdAt]',-1)]+[('$select[]',x) for x in ['forgemagie','level']+['items.'+a for a in SLOTS]]
def page(o):
    for k in range(3):
        try:
            r=urllib.request.urlopen(urllib.request.Request('https://api.dofusdb.fr/stuffs?'+urllib.parse.urlencode(q+[('$skip',o)],safe='$[]'),headers={'User-Agent':'assistant-fm (projet de fan, une collecte par jour)','Accept-Encoding':'gzip'}),timeout=40); b=r.read(); return json.loads(gzip.decompress(b) if r.headers.get('Content-Encoding')=='gzip' else b)['data']
        except Exception as e: err=e; time.sleep(2)
    sys.exit('Stuffs DofusDB injoignables, on garde les données précédentes : %s'%err)
vus=set(); c=Counter(); exos=defaultdict(Counter)
for p in range(PAGES):
    D=page(p*50); time.sleep(1.5)
    for x in D:
        its={i['id']:i['name']['fr'] for v in (x.get('items') or {}).values() for i in (v if isinstance(v,list) else [v]) if i and isinstance(i.get('name'),dict) and i['name'].get('fr') in NOMS}
        k=frozenset(its)
        if len(k)<5 or k in vus: continue # stuff vide, ou copie identique
        vus.add(k); c.update(set(its.values()))
        for i,f in (x.get('forgemagie') or {}).items():
            for e in (f or {}).get('exos') or []:
                if e.get('charac') in EXO and (e.get('value') or 0)>0 and i.isdigit() and int(i) in its: exos[its[int(i)]][EXO[e['charac']]]+=1
    if len(D)<50: break
if len(vus)<60: sys.exit('Trop peu de stuffs reçus (%d), on garde les données précédentes.'%len(vus))
out={'date':datetime.date.today().strftime('%d/%m/%Y'),'n':len(vus),'items':{n:v for n,v in sorted(c.items()) if v>=3},'exos':{n:e.most_common(1)[0][0] for n,e in sorted(exos.items()) if n in c and sum(e.values())>=3}}
open('src/stuffs.js','w').write('// Source : stuffs publics de DofusDB (tools/stuffs.py). Simple repérage : ni un taux, ni un critère de classement.\nconst STUFFS = '+json.dumps(out,ensure_ascii=False,separators=(',',':'))+';\nif (typeof module !== "undefined") module.exports = { STUFFS };\n')
print('%d stuffs, %d items repérés, %s'%(len(vus),len(out['items']),', '.join('%s %d'%x for x in c.most_common(8)))); print('exos :',list(out['exos'].items())[:12])

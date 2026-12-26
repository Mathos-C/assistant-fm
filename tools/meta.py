# Compte les équipements les plus portés dans les builds publics récents de DofusRoom, par niveau.
# Peu de requêtes, espacées ; on ne garde que des totaux par item, ni auteur ni nom de build.
import json,re,html,time,sys,datetime,urllib.request,unicodedata
from collections import Counter
TRANCHES=[(1,40),(41,70),(71,100),(101,120),(121,140),(141,160),(161,180),(181,199),(200,200)]
PAGES=int(sys.argv[1]) if len(sys.argv)>1 else 6
flat=lambda n:re.sub(r'[^a-z0-9]','',unicodedata.normalize('NFD',n.lower()))
s=open('src/items.js').read(); ITEMS={flat(i[0]):i for i in json.loads(s[s.index('const ITEMS = ')+14:s.index(';\nif')])}
def page(a,b,o):
    body={'category':'tous','filters':{'name':'','level':{'min':str(a),'max':str(b)},'author':'','tags':[]},'offset':o,'limit':24,'userId':None}
    r=urllib.request.Request('https://www.dofusroom.com/buildroom/build/getByCategoriesAjax',json.dumps(body).encode(),{'Content-Type':'application/json','User-Agent':'assistant-fm (projet de fan, une collecte par jour)'})
    d=json.load(urllib.request.urlopen(r,timeout=30)); return d['data']['builds'] if d.get('status')=='success' else ''
out=[]
try:
    for a,b in TRANCHES:
        vus=set(); c=Counter()
        for p in range(PAGES):
            h=page(a,b,p*24); time.sleep(1.5); blocs=h.split('class="preview-container"')[1:]
            for x in blocs:
                noms={flat(html.unescape(t)) for t in re.findall(r'class="item-box item-box-[a-z]+"\s*data-toggle="tooltip" title="([^"]*)"',x)}
                it=frozenset(n for n in noms if n in ITEMS and ITEMS[n][1]<=b) # builds « niveau 1 » portant des items 200
                if len(it)<5 or it in vus: continue # build vide ou copie identique
                vus.add(it); c.update(it)
            if len(blocs)<24: break
        out.append({'min':a,'max':b,'n':len(vus),'items':[[ITEMS[k][0],v] for k,v in sorted(c.items(),key=lambda x:(-x[1],x[0])) if v>=2][:150]})
        print('%d-%d : %d builds, %s'%(a,b,len(vus),', '.join('%s %d'%(i,v) for i,v in out[-1]['items'][:5])))
except Exception as e: sys.exit('DofusRoom injoignable, on garde les données précédentes : %s'%e)
if sum(t['n'] for t in out)<100: sys.exit('Trop peu de builds reçus, on garde les données précédentes.')
open('src/meta.js','w').write('// Source : builds publics de DofusRoom (tools/meta.py). Comptages seulement.\nconst META = '+json.dumps({'date':datetime.date.today().strftime('%d/%m/%Y'),'tranches':out},ensure_ascii=False,separators=(',',':'))+';\nif (typeof module !== "undefined") module.exports = { META };\n')

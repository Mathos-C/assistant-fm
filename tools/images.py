# Télécharge les images manquantes des équipements et des runes (DofusDB), réduites à 64 px en WebP dans assets/items.
# Rien n'est retéléchargé : seules les nouvelles images sont demandées, quelques-unes à la fois.
import io,json,os,sys,time,urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
D='assets/items'; os.makedirs(D,exist_ok=True)
s=open('src/items.js').read(); I=json.loads(s[s.index('const ITEMS = ')+14:s.index(';\nif')]); s=open('src/data.js').read(); S=json.loads(s[s.index('{'):s.index(';\nif')])
want={i[7] for i in I if len(i)>7 and i[7]}|{v['img'] for v in S.values() if v.get('img')}; todo=sorted(n for n in want if not os.path.exists('%s/%d.webp'%(D,n)))
def one(n):
    for k in range(3):
        try:
            b=urllib.request.urlopen(urllib.request.Request('https://api.dofusdb.fr/img/items/%d.png'%n,headers={'User-Agent':'assistant-fm (projet de fan)'}),timeout=25).read(); time.sleep(.05)
            a=Image.open(io.BytesIO(b)).convert('RGBA'); a.thumbnail((64,64),Image.LANCZOS); a.save('%s/%d.webp'%(D,n),'WEBP',quality=78,method=6); return 1
        except Exception: time.sleep(1)
    return 0
with ThreadPoolExecutor(4) as p: ok=sum(p.map(one,todo))
print('%d images voulues, %d ajoutées, %d introuvables'%(len(want),ok,len(todo)-ok))

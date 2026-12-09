"""Reproduire les trois modèles de texture avec Python et NumPy."""
import json
from pathlib import Path
import numpy as np
from PIL import Image
root=Path(__file__).parent
rng=np.random.default_rng(27)
y,x=np.mgrid[:100,:100]
models={}
for name in ['Velours','Lin','Bouclé']:
 n=rng.normal(size=x.shape)
 if name=='Velours': field=(n+np.roll(n,1,1)+np.roll(n,2,1))*2.5
 elif name=='Lin': field=7*np.cos(2*np.pi*x/4)+5*np.cos(2*np.pi*y/5)+n*1.5
 else: field=9*np.sin(x*.8+np.sin(y*.8))+6*np.cos(y*.9)+n*3
 tile=np.clip(128+field,0,255).astype('uint8')
 Image.fromarray(tile).save(root/(name+'.png'))
 t=tile.astype(float)-tile.mean()
 offsets=[(0,1),(0,2),(1,0),(2,0),(1,1),(0,4),(5,0)]
 X=np.stack([t[5-dy:100-dy,5-dx:100-dx].ravel() for dy,dx in offsets],axis=1)
 target=t[5:,5:].ravel()
 coef=np.linalg.solve(X.T@X+len(X)*1.5*np.eye(len(offsets)),X.T@target)
 models[name]=dict(weights=coef.tolist(),noise=float(np.std(target-X@coef)),offsets=offsets)
(root/'textures.json').write_text(json.dumps(models,ensure_ascii=False))

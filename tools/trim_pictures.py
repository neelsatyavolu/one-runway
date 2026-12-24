"""Smooths over what the ground's pictures show where they are never seen: under pavement the game draws itself, under the
bay, and in the wide picture under the close one. The files get smaller; nothing on screen changes. Run
straight after build_scene.py's pictures, saved at quality 100 so nothing is packed twice (QUALITY=100):
trim_pictures.py sfo (numpy, pillow, scipy, cwebp)."""
import os, subprocess, sys, tempfile
import numpy as np
from PIL import Image
from scipy import ndimage as nd
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '')
P={'sfo':dict(near=[-700,-1480,5120,3840],mid=[-6392,-5744,16384,12288],field=[-340,-1040,4060,2960]),'san':dict(near=[-1130,-1280,5120,2560],mid=[-6760,-6144,16384,12288],field=[-260,-640,3360,1320])}
for a in sys.argv[1:]:
    W=R+'public/world'+('-sfo' if a=='sfo' else '')+'/'; p=P[a]
    for n in ('near','mid'):
        im=np.asarray(Image.open(W+n+'.webp').convert('RGB')).astype(np.float32); h,w=im.shape[:2]; x0,z0,ww,hh=p[n]
        X,Z=np.meshgrid(x0+(np.arange(w)+.5)*ww/w, z0+(np.arange(h)+.5)*hh/h)
        def look(f,r,band=0,order=1,cval=0):
            q=np.asarray(Image.open(W+f+'.webp').convert('RGB'))[...,band].astype(np.float32); V,H=q.shape; return nd.map_coordinates(q,[(Z-r[1])/r[3]*V-.5,(X-r[0])/r[2]*H-.5],order=order,mode='constant',cval=cval)
        edge=(look('field',p['field'])-128)/8; sea=(look('mask',p['mid'])/255-.502)*127
        far=dict(near=11,mid=14)[n]; free=(edge>far)|(sea>40)
        if a=='san': free&=~((Z>100)&(Z<205)&(X>670))
        if n=='mid':
            u=(X-p['near'][0])/p['near'][2]; v=(Z-p['near'][1])/p['near'][3]; free|=np.minimum(np.minimum(u,1-u),np.minimum(v,1-v))>.03
        keep=~free
        # fill from what is kept, coarser the further away
        out=im.copy(); left=free.copy()
        for s in (8,32,128,400):
            k=nd.uniform_filter(keep.astype(np.float32),s); f=np.stack([nd.uniform_filter(im[...,c]*keep,s) for c in range(3)],-1); ok=left&(k>.02); out[ok]=(f[ok]/k[ok][:,None]); left&=~ok
        out[left]=im[keep].mean(0); soft=np.stack([nd.uniform_filter(out[...,c],24) for c in range(3)],-1); deepin=nd.binary_erosion(free,iterations=6); out[deepin]=soft[deepin]
        done = Image.fromarray(out.clip(0, 255).astype(np.uint8))
        for name, pic in ((n, done), (n + '.small', done.resize((done.width // 2, done.height // 2), Image.LANCZOS))):
            with tempfile.NamedTemporaryFile(suffix='.png') as t:
                was = os.path.getsize(W + name + '.webp') if os.path.exists(W + name + '.webp') else 0; pic.save(t.name); subprocess.run(['cwebp', '-quiet', '-q', '74', '-m', '6', t.name, '-o', W + name + '.webp'], check=True)
            print(a, name, f'{free.mean():.0%} unseen,', was // 1000, '->', os.path.getsize(W + name + '.webp') // 1000, 'KB')

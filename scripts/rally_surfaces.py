"""Bake original seamless rally surface textures with NumPy and Pillow."""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw

out = Path(__file__).resolve().parents[1] / 'public' / 'rally'
out.mkdir(exist_ok=True, parents=True)
rng = np.random.default_rng(9328)
N = 1536
def noise(nx, ny, size=N):
    # Interpolate a wrapped lattice, retaining a guard cell on every side.
    field = rng.standard_normal((ny,nx)).astype('f')
    im = Image.fromarray(np.pad(field, 2, mode='wrap'))
    return np.array(im.resize((size,size), Image.Resampling.BICUBIC,
                               box=(2,2,nx+2,ny+2)))

def save(name, rgb):
    im = Image.fromarray(np.clip(rgb,0,255).astype('uint8'))
    im.save(out / (name+'.webp'), quality=90, method=5)
    return im

def stone(im, count):
    draw = ImageDraw.Draw(im, 'RGBA')
    for x,y,r in rng.random((count,3)):
        x,y = x*N, y*N
        radius = .6 + 3.4*r**4
        alpha=int(55+95*r)
        draw.ellipse((x-radius,y-radius*.48,x+radius,y+radius), (56,32,17,alpha))
        draw.ellipse((x-radius,y-radius*.7,x+radius*.8,y+radius*.38),(228,190,142,alpha))
    im.save(out/'laterite.webp',quality=90,method=5)

x = np.linspace(-6.3,6.3,N)[None,:].astype('f')
y = np.arange(N)[:,None]*(2*np.pi/N)
fine = noise(620,570)
grain = noise(N,N)
macro = noise(6,5)
mid = noise(37,41)
warp = x+.09*np.sin(y*2)+.04*noise(12,4)+.012*mid
wear = sum(np.exp(-((warp-c)/.31)**2) for c in [-3.88,-2.39,-.77,.77,2.39,3.88])
patch = np.clip(.52+.25*noise(9,5),0,1)
furrows = noise(391,9)*wear*patch
shade = (10*macro+5*mid+6*noise(120,110)+7*fine+9*grain+5*furrows
         -wear*(12+21*patch)+5*noise(70,5))
soil = np.stack([173+shade,100+shade*.91,60+shade*.77],axis=2)
edge = np.clip((np.abs(x)-5.27+.19*macro+.12*mid+.07*fine+.095*grain)*1.33,0,1)
herbs = 15*noise(13,9)+12*mid+15*fine+18*grain
grass = np.stack([107+herbs,114+herbs,53+herbs*.61],axis=2)
stone(save('laterite',soil*(1-edge[:,:,None])+grass*edge[:,:,None]),14500)
save('verge',grass)
bark = 16*noise(11,3,512)+11*noise(57,7,512)+14*noise(134,32,512)+11*noise(512,512,512)
save('bark',np.stack([179+bark,158+bark,136+bark],axis=2))

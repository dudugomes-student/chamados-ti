import numpy as np
from scipy.spatial import cKDTree
from PIL import Image
S=2; OX,OY=-100,-40; W,H=1480*S,920*S; R=48*S
def bez(p0,p1,p2,p3,n=4000):
    t=np.linspace(0,1,n)[:,None]
    return (1-t)**3*p0+3*(1-t)**2*t*p1+3*(1-t)*t**2*p2+t**3*p3
P=lambda x,y:np.array([x-OX,y-OY],float)*S
c=np.vstack([bez(P(-80,560),P(140,300),P(360,760),P(620,520)),bez(P(620,520),P(880,280),P(1000,160),P(1360,360))])
tree=cKDTree(c)
ys,xs=np.mgrid[0:H,0:W]; pts=np.stack([xs.ravel()+.5,ys.ravel()+.5],1)
d,i=tree.query(pts,distance_upper_bound=R+3)
ok=np.isfinite(d); out=np.zeros((H*W,4),np.float32)
p=pts[ok]; q=c[i[ok]]; dd=d[ok]
v=(p-q); u=np.clip(dd/R,0,1); n2=v/np.maximum(dd,1e-6)[:,None]
nz=np.sqrt(np.clip(1-u**2,0,1)); N=np.column_stack([n2*u[:,None],nz])
L=np.array([-.35,-.75,.56]); L/=np.linalg.norm(L)
Hh=L+np.array([0,0,1]); Hh/=np.linalg.norm(Hh)
dif=np.clip(N@L,0,1); spec=np.clip(N@Hh,0,1)**60; spec2=np.clip(N@Hh,0,1)**8
fres=(1-nz)**3
# cor base pelo x
stops=np.array([[0,0x00,0xCB,0x79],[.5,0x00,0xA8,0x93],[1,0x00,0x86,0xB8]],float)
tx=np.clip(p[:,0]/W,0,1)
base=np.column_stack([np.interp(tx,stops[:,0],stops[:,k]) for k in (1,2,3)])/255
dark=np.array([0,10,86])/255
Lb=np.array([.25,.85,.35]); Lb/=np.linalg.norm(Lb); bounce=np.clip(N@Lb,0,1)
col=base*(.66+.48*dif[:,None])
col=col*(1-.18*(1-dif)[:,None])+dark*(.06*(1-dif))[:,None]
col+= bounce[:,None]*np.array([.30,.85,.80])*.22
col+= spec2[:,None]*np.array([.75,1,.95])*.18 + spec[:,None]*.85
col+= fres[:,None]*np.array([.6,1,.95])*.28
col=np.clip(col,0,1)
a=np.clip((R-dd)/(1.4*S),0,1)
out[ok,:3]=col; out[ok,3]=a
img=(out.reshape(H,W,4)*255).astype(np.uint8)
from PIL import ImageFilter
fita=Image.fromarray(img,'RGBA')
alpha=fita.split()[3]
sh=Image.new('L',fita.size,0); sh.paste(alpha,(8*S,46*S)); sh=sh.filter(ImageFilter.GaussianBlur(22*S)).point(lambda v:int(v*.24))
som=Image.new('RGBA',fita.size,(0x0A,0x4A,0x63,0)); som.putalpha(sh)
som.alpha_composite(fita); img=np.array(som)
Image.fromarray(img,'RGBA').save('/home/claude/chamados-ti/public/assets/fita.webp',quality=88,method=6)

# disco (lente vista de cima, com espessura)
a_,b_,e=78*4,30*4,9*4; w,h=2*a_+8,2*b_+e+8
yy,xx=np.mgrid[0:h,0:w].astype(float); cx=w/2; cy=b_+4
img=np.zeros((h,w,4),np.float32)
# lateral
for k in range(e,0,-1):
    r=((xx-cx)/a_)**2+((yy-cy-k)/b_)**2
    m=r<=1
    sh=.55+.3*(1-k/e)
    img[m,:3]=np.array([0x2F,0xC0,0xA8])/255*sh+np.array([0x00,0x86,0x80])/255*(1-sh)
    img[m,3]=1
r=((xx-cx)/a_)**2+((yy-cy)/b_)**2; m=r<=1
nx=(xx-cx)/a_; ny=(yy-cy)/b_; nz=np.sqrt(np.clip(1-r,0,1))*0.6+0.4
N=np.stack([nx*.7,ny*.7,nz],-1); N/=np.linalg.norm(N,axis=-1,keepdims=True)
dif=np.clip(N@L,0,1); sp=np.clip(N@Hh,0,1)**40
top=np.array([.93,1,.98])*(.8+.25*dif[...,None])+sp[...,None]*.7
top=top*(1-.25*np.sqrt(r)[...,None])+np.array([.55,.92,.84])*.25*np.sqrt(r)[...,None]
img[m,:3]=np.clip(top[m],0,1); img[m,3]=1
# borda suave
edge=np.clip((1-np.sqrt(((xx-cx)/a_)**2+((yy-cy-e*.5)/(b_+e*.5))**2))*a_/2,0,1)
img[...,3]*=np.maximum(edge, img[...,3]*(r<=.98))
Image.fromarray((np.clip(img,0,1)*255).astype(np.uint8),'RGBA').save('/home/claude/chamados-ti/public/assets/disco.webp',quality=90,method=6)
print('ok')

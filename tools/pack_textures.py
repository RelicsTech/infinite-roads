"""Packs CC0 photo-scans (Poly Haven / ambientCG, via npm aframe-enviropacks) and MIT foliage (ez-tree) into the
two-file layout the renderer uses:  <name>_c.webp = albedo, <name>_n.webp = normal.xy + roughness."""
import sys,os
from PIL import Image
import numpy as np
P,OUT=sys.argv[1],sys.argv[2]
E=P+'/aframe-enviropacks/package/asset/';T=P+'/_dgreenheck_ez-tree/package/src/'
def ld(f,s,m='RGB'): return Image.open(f).convert(m).resize((s,s),Image.LANCZOS)
def pack(name,c,n,r,s=1024,rough=None,gl=True,gain=None,sat=1.0):
    a=np.asarray(ld(c,s)).astype(float)
    if gain is not None: a=a/a.mean()*gain if np.isscalar(gain) else a/a.mean((0,1))*np.array(gain)
    if sat!=1: g=a.mean(2,keepdims=True); a=g+(a-g)*sat
    Image.fromarray(a.clip(0,255).astype('uint8')).save(f'{OUT}/{name}_c.webp',quality=86,method=6)
    N=np.asarray(ld(n,s)).copy()
    R=np.asarray(ld(r,s,'L')) if r else np.full((s,s),rough,'uint8')
    if not gl: N[...,1]=255-N[...,1]
    Image.fromarray(np.dstack([N[...,0],N[...,1],R])).save(f'{OUT}/{name}_n.webp',quality=90,method=6)
def e(d,p): return [E+d+'/'+x for x in p]
def ph(d,b): return e(d,[f'{b}_diff_2k.jpg',f'{b}_nor_2k.jpg',f'{b}_rough_2k.jpg'])
def acg(b): return e(b+'_2K-JPG',[f'{b}_2K_Color.jpg',f'{b}_2K_Normal.jpg',f'{b}_2K_Roughness.jpg'])
pack('planks',*ph('brown_planks_04_2k_jpg','brown_planks_04'),gain=150,sat=.45)
pack('wood',*acg('Wood027'))
pack('woodfloor',*acg('WoodFloor041'))
pack('forest',*ph('forrest_ground_03_2k_jpg','forrest_ground_03'))
pack('mossrock',*ph('mossy_rock_2k_jpg','mossy_rock'),sat=.7)
pack('rock',*ph('rock_05_2k_jpg','rock_05'),sat=.45,gain=118)
pack('grassrock',*ph('aerial_grass_rock_2k_jpg','aerial_grass_rock'),sat=.75)
pack('snow',*acg('Snow003'),gain=232,sat=.35)
pack('fabric',*acg('Fabric026'),s=512,gain=150,sat=.1)
pack('grass',T+'app/public/grass.jpg',T+'app/public/dirt_normal.jpg',None,rough=225)
pack('dirt',T+'app/public/dirt_color.jpg',T+'app/public/dirt_normal.jpg',None,rough=235)
for b in ['oak','pine','birch']:
    B=T+'lib/assets/bark/'+b; pack('bark_'+b,B+'_color_1k.jpg',B+'_normal_1k.jpg',B+'_roughness_1k.jpg',s=512)
# foliage: bleed colour into transparent texels so mips do not go dark
for b in ['ash','aspen','oak','pine']:
    im=Image.open(T+f'lib/assets/leaves/{b}_color.png').convert('RGBA').resize((512,512),Image.LANCZOS)
    a=np.asarray(im).astype(float);al=a[...,3:]/255;rgb=a[...,:3]*al;w=al.copy()
    acc,ww=rgb.copy(),w.copy()
    for k in range(9):
        s=1<<k
        for ax in(0,1):
            for d in(-s,s): acc+=np.roll(rgb,d,ax)*.5**k*.2;ww+=np.roll(w,d,ax)*.5**k*.2
    fill=acc/np.maximum(ww,1e-4);mean=rgb.sum((0,1))/w.sum()
    fill=np.where(ww<1e-3,mean,fill);out=np.where(al>.6,a[...,:3],fill)
    Image.fromarray(np.dstack([out,a[...,3]]).clip(0,255).astype('uint8')).save(f'{OUT}/leaf_{b}.webp',quality=88,method=6,exact=True)

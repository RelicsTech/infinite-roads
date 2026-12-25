import sys; from PIL import Image
o,c,w,*f=sys.argv[1:]; c=int(c); w=int(w); m=[Image.open(x).convert('RGB') for x in f]; m=[i.resize((w,int(i.height*w/i.width)),Image.LANCZOS) for i in m]; h=max(i.height for i in m)
g=Image.new('RGB',(w*c,h*((len(m)+c-1)//c)))
for k,i in enumerate(m): g.paste(i,((k%c)*w,(k//c)*h))
g.save(o,quality=88)

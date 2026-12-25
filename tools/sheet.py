import sys
from PIL import Image
out,cols,*f=sys.argv[1:];cols=int(cols);im=[Image.open(x).convert('RGB') for x in f];w,h=im[0].size;r=-(-len(im)//cols);s=Image.new('RGB',(w*cols,h*r))
for i,x in enumerate(im): s.paste(x.resize((w,h)),((i%cols)*w,(i//cols)*h))
s.save(out,quality=88)

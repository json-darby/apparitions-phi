import sys
from PIL import Image
o='../work/people/out/'; n=sys.argv[1:]; W=Image.new('RGB',(940*len(n),780))
for i,k in enumerate(n): W.paste(Image.open(f'{o}{k}-full.png').convert('RGB'),(i*940,0)); W.paste(Image.open(f'{o}{k}-head.png').convert('RGB'),(i*940+380,0))
W.save(o+'z.png')

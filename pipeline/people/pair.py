import sys
from PIL import Image
n=sys.argv[1:]; W=Image.new('RGB',(1024*min(2,len(n)),512*((len(n)+1)//2)))
for k,m in enumerate(n): x,y=k%2*1024,k//2*512; W.paste(Image.open(f'../work/people/out/fit-{m}.png').convert('RGB'),(x,y)); W.paste(Image.open(f'../../generated/portraits/{m}/neutral.png').convert('RGB').resize((640,640)).crop((64,20,576,532)),(x+512,y))
W.save('../work/people/out/z.png')

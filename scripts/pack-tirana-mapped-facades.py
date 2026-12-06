from PIL import Image, ImageOps
import sys
from pathlib import Path
folder=Path(sys.argv[1]) if len(sys.argv)>1 else Path('.')
N=240; PAD=8
albedo=Image.new('RGB',(512,256))
response=Image.new('RGB',(512,256))
def padded(img):
    out=Image.new('RGB',(256,256))
    out.paste(img,(PAD,PAD))
    for x in range(PAD):
        out.paste(img.crop((0,0,1,N)),(x,PAD))
        out.paste(img.crop((N-1,0,N,N)),(N+PAD+x,PAD))
    for y in range(PAD):
        out.paste(out.crop((0,PAD,256,PAD+1)),(0,y))
        out.paste(out.crop((0,N+PAD-1,256,N+PAD)),(0,N+PAD+y))
    return out
for i,name in enumerate(('polyhaven-brick001','polyhaven-concrete008')):
    def src(ext): return Image.open(folder/f'{name}-{ext}.jpg').convert('RGB').resize((N,N),Image.Resampling.LANCZOS)
    grey=ImageOps.grayscale(src('diff'))
    # Center the authored variation so source-tagged building colour stays dominant.
    mean=sum(grey.getdata())/(N*N)
    tint=grey.point(lambda n: max(96,min(222,156+(n-mean)*.75))).convert('RGB')
    normal=src('nor_gl').split()
    r=src('rough').convert('L')
    albedo.paste(padded(tint),(256*i,0))
    response.paste(padded(Image.merge('RGB',(normal[0],normal[1],r))),(256*i,0))
albedo.save(folder/'osm-facade-polyhaven-albedo-v1.webp',quality=89,method=6)
response.save(folder/'osm-facade-polyhaven-response-v1.webp',lossless=True,method=6)

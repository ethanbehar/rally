import sys; sys.path.insert(0,__import__('os').path.dirname(__file__))
import base
for m in ['s1','s2','s3','s4']:
    try: __import__(m)
    except ModuleNotFoundError as e:
        if e.name!=m: raise
names=sys.argv[1:] or list(base.S3)
for n in names: base.render(n).save(f'/tmp/ban3/out/{n}.jpg',quality=86)
base.sheet(names,'/tmp/ban3/sheet.jpg',cols=min(3,len(names)) if len(names)>1 else 1, tw=780 if len(names)<=2 else 520)
print(names)

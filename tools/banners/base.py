# Shared drawing kit for the "type of person" banners: shapes, props, the duck, and a lighting pass.
import sys; sys.path.insert(0,__import__('os').path.dirname(__file__))
from make import *   # palette, shapes (circle, rect, rrect, poly, line, star, sparkle, heart, cloud, sky, ground, plant, string_lights), Duck, accessories
import make as _m
import numpy as np, cv2
from PIL import Image

DW=(0.985,0.965,0.925)   # the duck's white, for wings
DUSK=hx('2B2433'); WALL=hx('4A3B36'); MOSS=hx('5E7A5A'); TEA=hx('C98B5B'); GOLD=hx('F2C46D'); MINT=hx('BFE3D0')
def S2():   # fresh transparent cairo surface + context
    return _m.surf_draw()

def wing(c,x,y,s=1.0,ang=0.0,fill=DW):
    """A little wing: a rounded teardrop whose tip points along ang (radians, 0 = right)."""
    c.save(); c.translate(x,y); c.rotate(ang); c.scale(s,s)
    c.new_path(); c.move_to(-70,-34); c.curve_to(-10,-52,50,-30,78,0); c.curve_to(50,26,-10,44,-70,30); c.curve_to(-96,20,-96,-24,-70,-34); c.close_path()
    c.restore(); fs(c,fill,6)
    c.save(); c.translate(x,y); c.rotate(ang); c.scale(s,s)
    for dy in (-10,8): c.new_path(); c.move_to(10,dy); c.curve_to(30,dy+2,48,dy+4,60,dy+6)
    c.restore(); c.set_source_rgba(*INK,0.5); c.set_line_width(4); c.stroke()

def mug(c,x,y,s=1.0,col=ROSE,steam=True,drink=None):
    w,h=90*s,96*s
    if steam:
        for i in range(3):
            c.new_path(); c.move_to(x+w*0.25+i*w*0.25,y-10*s); c.curve_to(x+w*0.15+i*w*0.25,y-40*s,x+w*0.4+i*w*0.25,y-60*s,x+w*0.25+i*w*0.25,y-92*s)
            c.set_source_rgba(1,1,1,0.55); c.set_line_width(5*s); c.stroke()
    c.new_path(); c.arc(x+w,y+h*0.45,26*s,-math.pi/2,math.pi/2); c.set_source_rgb(*INK); c.set_line_width(14*s); c.stroke()
    c.new_path(); c.arc(x+w,y+h*0.45,26*s,-math.pi/2,math.pi/2); c.set_source_rgb(*col); c.set_line_width(6*s); c.stroke()
    rrect(c,x,y,w,h,16*s,col,6)
    if drink: c.new_path(); c.save(); c.translate(x+w/2,y+6*s); c.scale(1,0.22); c.arc(0,0,w/2-6*s,0,2*math.pi); c.restore(); fs(c,drink,0)

def book_open(c,x,y,w,h,cover=hx('9C5B5F'),tilt=0.0):
    """An open book seen from the front-ish, centred at x,y."""
    c.save(); c.translate(x,y); c.rotate(tilt)
    for sx in (-1,1):
        c.new_path(); c.move_to(0,-h*0.42); c.curve_to(sx*w*0.18,-h*0.52,sx*w*0.38,-h*0.5,sx*w*0.52,-h*0.44); c.line_to(sx*w*0.52,h*0.5); c.curve_to(sx*w*0.35,h*0.44,sx*w*0.15,h*0.46,0,h*0.56); c.close_path(); fs(c,cover,6)
        c.new_path(); c.move_to(0,-h*0.5); c.curve_to(sx*w*0.18,-h*0.6,sx*w*0.36,-h*0.58,sx*w*0.48,-h*0.52); c.line_to(sx*w*0.48,h*0.42); c.curve_to(sx*w*0.33,h*0.36,sx*w*0.15,h*0.38,0,h*0.48); c.close_path(); fs(c,CREAM,5)
        for k in range(5):
            yy=-h*0.36+k*h*0.15; c.new_path(); c.move_to(sx*w*0.08,yy+h*0.02); c.line_to(sx*w*0.4,yy-h*0.01); c.set_source_rgba(*INK,0.35); c.set_line_width(4); c.stroke()
    c.restore()

def book_closed(c,x,y,w,h,col,spine=None):
    rrect(c,x,y,w,h,5,col,5); line(c,[(x+6,y+h*0.2),(x+w-6,y+h*0.2)],spine or CREAM,4)

def window(c,x,y,w,h,inner,frame=CREAM,panes=True,sill=True):
    """inner(c) draws the view; clipped to the glass."""
    rrect(c,x-14,y-14,w+28,h+28,10,frame,7)
    c.save(); c.new_path(); c.rectangle(x,y,w,h); c.clip(); inner(c); c.restore()
    rect(c,x,y,w,h,None,7)
    if panes: line(c,[(x+w/2,y),(x+w/2,y+h)],frame,14); line(c,[(x,y+h/2),(x+w,y+h/2)],frame,14); rect(c,x,y,w,h,None,7)
    if sill: rrect(c,x-40,y+h+8,w+80,30,8,frame,7)

def floor_lamp(c,x,y_floor,top,shade=BUT):
    line(c,[(x,y_floor),(x,top+90)],INK,12); line(c,[(x,y_floor),(x,top+90)],hx('B89A7A'),6)
    c.new_path(); c.save(); c.translate(x,y_floor); c.scale(1,0.25); c.arc(0,0,70,0,2*math.pi); c.restore(); fs(c,hx('B89A7A'),6)
    poly(c,[(x-70,top),(x+70,top),(x+110,top+110),(x-110,top+110)],shade)

def beam(c,pts,col,a0=0.35,a1=0.0,x0=None,y0=None,x1=None,y1=None):
    """A soft light cone (no outline): a polygon filled with a fading gradient."""
    xs=[p[0] for p in pts]; ys=[p[1] for p in pts]
    g=cairo.LinearGradient(x0 if x0 is not None else xs[0], y0 if y0 is not None else min(ys), x1 if x1 is not None else xs[0], y1 if y1 is not None else max(ys))
    g.add_color_stop_rgba(0,*col,a0); g.add_color_stop_rgba(1,*col,a1)
    c.new_path(); c.move_to(*pts[0]); [c.line_to(*p) for p in pts[1:]]; c.close_path(); c.set_source(g); c.fill()

def glowdot(c,x,y,r,col,a=0.5):
    g=cairo.RadialGradient(x,y,0,x,y,r); g.add_color_stop_rgba(0,*col,a); g.add_color_stop_rgba(1,*col,0)
    c.new_path(); c.arc(x,y,r,0,2*math.pi); c.set_source(g); c.fill()

def bulbs(c,pts,cols=(GOLD,),r=11,glow=True):
    """Fairy lights hanging along a curve of points."""
    c.new_path(); c.move_to(*pts[0])
    for p in pts[1:]: c.line_to(*p)
    c.set_source_rgb(*INK); c.set_line_width(4); c.stroke()
    for i,(x,y) in enumerate(pts[::2]):
        col=cols[i%len(cols)]
        if glow: glowdot(c,x,y+r,r*4,col,0.45)
        circle(c,x,y+r,r,col,4)

def sag(x0,x1,y,depth,n=40):
    return [(x0+(x1-x0)*t/n, y+depth*4*(t/n)*(1-t/n)) for t in range(n+1)]

def blanket(c,x0,x1,y,col=ROSE,col2=None,wave=26,plaid=True):
    c.new_path(); c.move_to(x0,H+20); c.line_to(x0,y+wave)
    n=6
    for i in range(n): xa=x0+(x1-x0)*i/n; xb=x0+(x1-x0)*(i+1)/n; c.curve_to(xa+(xb-xa)*0.3,y-wave*(1 if i%2 else 0.4),xa+(xb-xa)*0.7,y-wave*(0.4 if i%2 else 1),xb,y+wave*0.3)
    c.line_to(x1,H+20); c.close_path(); path=c.copy_path()
    fs(c,col,7)
    if plaid:
        c.save(); c.new_path(); c.append_path(path); c.clip()
        for xx in range(int(x0),int(x1),90): rect(c,xx,y-60,26,H,col2 or CREAM,0)
        c.set_source_rgba(1,1,1,0)
        for yy in range(int(y)+30,H,90):
            c.new_path(); c.rectangle(x0,yy,x1-x0,22); c.set_source_rgba(*(col2 or CREAM),0.7); c.fill()
        c.restore(); c.new_path(); c.append_path(path); fs(c,None,7)

def star_field(c,n,seed,y1=H,col=(1,1,0.92)):
    rr=random.Random(seed)
    for i in range(n): circle(c,rr.uniform(0,W),rr.uniform(0,y1),rr.uniform(1.5,3.4),col,0)

def skyline(c,y,cols=(hx('2E3445'),),lit=GOLD,seed=1,h0=120,h1=320):
    rr=random.Random(seed); x=-20
    while x<W:
        w=rr.uniform(80,170); h=rr.uniform(h0,h1); col=rr.choice(cols)
        rect(c,x,y-h,w,h+400,col,5)
        for wy in range(int(y-h+24),int(y),44):
            for wx in range(int(x+16),int(x+w-24),34):
                if rr.random()<0.45: rect(c,wx,wy,16,22,lit,0)
        x+=w+rr.uniform(-10,10)

def light_pass(img,ambient,lights,bloom=0.35):
    """img: PIL RGB. ambient: (r,g,b) multiplier. lights: [(x,y,radius,(r,g,b),strength)].
    Multiplies the scene by ambient + light pools, then adds a soft bloom where lights are strongest."""
    q=4; h,w=H//q,W//q
    yy,xx=np.mgrid[0:h,0:w].astype(np.float32)*q
    lm=np.ones((h,w,3),np.float32)*np.array(ambient,np.float32)
    bl=np.zeros((h,w,3),np.float32)
    for (x,y,r,col,st) in lights:
        d=np.sqrt((xx-x)**2+(yy-y)**2)/r; f=np.clip(1-d,0,1)**2
        lm+=f[...,None]*np.array(col,np.float32)*st
        bl+=(f**3)[...,None]*np.array(col,np.float32)*st*bloom
    lm=cv2.resize(lm,(W,H),interpolation=cv2.INTER_LINEAR); bl=cv2.resize(bl,(W,H),interpolation=cv2.INTER_LINEAR)
    a=np.asarray(img).astype(np.float32)/255
    out=a*np.minimum(lm,1.25)+bl
    return Image.fromarray((np.clip(out,0,1)*255).astype(np.uint8))

S3={}; META={}
# scenes in daylight, where the light pass is kept faint; the dark, lamp-lit ones keep it full
DAY={'matcha','film','gingham','plants','butterflies','bows','mountains','waves','hoops','fall'}
def scene(name,label,flip=False):
    def deco(f): S3[name]=f; META[name]=(label,flip); return f
    return deco

def render(name):
    r=S3[name](); s,d,front=r[:3]; light=r[3] if len(r)>3 else None
    bg=Image.frombuffer('RGBA',(W,H),bytes(s.get_data()),'raw','BGRA',0,1).copy()
    duck=Image.open(f'{APP}/duck/{d.pose}.png').convert('RGBA').resize((int(d.size),int(d.size)),Image.LANCZOS)
    bg.alpha_composite(duck,(int(d.x),int(d.y)))
    fsurf,fc=S2(); front(fc)
    fg=Image.frombuffer('RGBA',(W,H),bytes(fsurf.get_data()),'raw','BGRA',0,1).copy()
    a=np.array(fg).astype(np.float32); al=a[:,:,3:4]/255.0; a[:,:,:3]=np.where(al>0,a[:,:,:3]/np.maximum(al,1e-6),0); fg=Image.fromarray(np.clip(a,0,255).astype(np.uint8))
    bg.alpha_composite(fg); img=bg.convert('RGB')
    if light and name in DAY:
        # daytime and outdoor scenes: keep only a hint of the light, so the colours stay clean (Ethan, Dec 11)
        amb,ls=light[0],light[1]
        light=(tuple(1-(1-v)*0.25 for v in amb),[(x,y,r,col,st*0.25) for (x,y,r,col,st) in ls],0.15)
    if light: img=light_pass(img,*light)
    if META[name][1]: img=img.transpose(Image.FLIP_LEFT_RIGHT)
    arr=np.array(img).astype(np.int16)+np.random.default_rng(1).normal(0,4.0,(H,W,1)).astype(np.int16)
    return Image.fromarray(np.clip(arr,0,255).astype(np.uint8))

def sheet(names,path,cols=3,crop=(0,300,1600,900),tw=520):
    th=int(tw*(crop[3]-crop[1])/(crop[2]-crop[0]))
    ims=[Image.open(f'/tmp/ban3/out/{n}.jpg').crop(crop).resize((tw,th)) for n in names]
    o=Image.new('RGB',(cols*(tw+10),((len(ims)+cols-1)//cols)*(th+10)),'white')
    for i,im in enumerate(ims): o.paste(im,((i%cols)*(tw+10),(i//cols)*(th+10)))
    o.save(path)

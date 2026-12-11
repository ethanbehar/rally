import cairocffi as cairo, math, random, sys
import numpy as np
from PIL import Image
W,H=1560,600
INK=(0.33,0.27,0.24); CREAM=(0.98,0.955,0.91)
def hx(h): h=h.lstrip('#'); return tuple(int(h[i:i+2],16)/255 for i in (0,2,4))
ROSE=hx('E8A3A8'); ROSED=hx('C2737B'); BLUE=hx('A9CBD3'); BLUED=hx('6699A4'); BUT=hx('F5DC9A'); SAGE=hx('B9CDAE'); SAGED=hx('7F9C78')
TAN=hx('E9D9C4'); NIGHT=hx('3F4658'); NIGHT2=hx('2E3445'); PEACH=hx('F2BFA0'); LIL=hx('C9B8DA'); BRN=hx('8A6450'); RED=hx('D9707A'); GRN=hx('8FB58A'); WHITE=(1,1,1)
def new(bg):
    s=cairo.ImageSurface(cairo.FORMAT_RGB24,W,H); c=cairo.Context(s); c.set_source_rgb(*bg); c.paint()
    c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_line_join(cairo.LINE_JOIN_ROUND); return s,c
def fs(c,fill,lw=7,stroke=INK):
    if fill: c.set_source_rgb(*fill); c.fill_preserve()
    if lw: c.set_source_rgb(*stroke); c.set_line_width(lw); c.stroke()
    else: c.new_path()
def circle(c,x,y,r,fill,lw=7,stroke=INK): c.new_path(); c.arc(x,y,r,0,2*math.pi); fs(c,fill,lw,stroke)
def rrect(c,x,y,w,h,r):
    c.new_path(); c.arc(x+w-r,y+r,r,-math.pi/2,0); c.arc(x+w-r,y+h-r,r,0,math.pi/2); c.arc(x+r,y+h-r,r,math.pi/2,math.pi); c.arc(x+r,y+r,r,math.pi,1.5*math.pi); c.close_path()
def star(c,x,y,r,fill,lw=6,pts=5,inner=0.45,rot=-math.pi/2):
    c.new_path()
    for i in range(pts*2):
        a=rot+i*math.pi/pts; rr=r if i%2==0 else r*inner
        (c.move_to if i==0 else c.line_to)(x+rr*math.cos(a),y+rr*math.sin(a))
    c.close_path(); fs(c,fill,lw)
def sparkle(c,x,y,r,fill,lw=5):
    c.new_path(); c.move_to(x,y-r)
    for (dx,dy) in [(1,-1),(1,1),(-1,1),(-1,-1)]:
        pass
    c.move_to(x,y-r); c.curve_to(x+r*0.12,y-r*0.12,x+r*0.12,y-r*0.12,x+r,y); c.curve_to(x+r*0.12,y+r*0.12,x+r*0.12,y+r*0.12,x,y+r)
    c.curve_to(x-r*0.12,y+r*0.12,x-r*0.12,y+r*0.12,x-r,y); c.curve_to(x-r*0.12,y-r*0.12,x-r*0.12,y-r*0.12,x,y-r); c.close_path(); fs(c,fill,lw)
def heart(c,x,y,s,fill,lw=6):
    c.new_path(); c.move_to(x,y+s*0.9); c.curve_to(x-s*1.4,y,x-s*0.7,y-s*1.0,x,y-s*0.35); c.curve_to(x+s*0.7,y-s*1.0,x+s*1.4,y,x,y+s*0.9); c.close_path(); fs(c,fill,lw)
def cloud(c,x,y,s,fill=WHITE,lw=6):
    c.new_path(); c.move_to(x-1.6*s,y+0.5*s)
    c.arc(x-1.0*s,y+0.1*s,0.62*s,math.pi*0.9,math.pi*1.75); c.arc(x+0.05*s,y-0.25*s,0.85*s,math.pi*1.15,math.pi*1.95); c.arc(x+1.05*s,y+0.15*s,0.6*s,math.pi*1.3,math.pi*0.25+2*math.pi)
    c.line_to(x-1.6*s,y+0.75*s); c.close_path(); fs(c,fill,lw)
R=random.Random(7)
def scatter(n, margin=60, mind=150, seed=1):
    r=random.Random(seed); pts=[]
    tries=0
    while len(pts)<n and tries<5000:
        tries+=1; p=(r.uniform(margin,W-margin),r.uniform(margin,H-margin))
        if all((p[0]-q[0])**2+(p[1]-q[1])**2>mind*mind for q in pts): pts.append(p)
    return pts

B={}
def b(f): B[f.__name__]=f; return f

@b
def checker():
    s,c=new(CREAM); n=10; sz=W/ n*0.5
    sq=78
    for i in range(0,W//sq+2):
        for j in range(0,H//sq+2):
            if (i+j)%2==0:
                c.rectangle(i*sq,j*sq,sq,sq); c.set_source_rgb(*ROSE); c.fill()
    # a soft wave through it, like a warped checkerboard flag
    for (x,y,r) in [(1220,170,70),(300,430,55)]: sparkle(c,x,y,r,WHITE)
    return s
@b
def cherries():
    s,c=new(BUT)
    for k,(x,y) in enumerate(scatter(14,mind=190,seed=3)):
        a=R.uniform(-0.5,0.5); c.save(); c.translate(x,y); c.rotate(a)
        c.new_path(); c.move_to(-28,10); c.curve_to(-20,-40,0,-70,10,-80); c.move_to(28,14); c.curve_to(25,-30,15,-60,10,-80); c.set_source_rgb(*SAGED); c.set_line_width(7); c.stroke()
        c.new_path(); c.move_to(10,-80); c.curve_to(30,-100,60,-95,64,-78); c.curve_to(44,-70,24,-70,10,-80); fs(c,GRN,5)
        circle(c,-30,26,30,RED); circle(c,30,30,30,RED)
        circle(c,-40,16,7,WHITE,0); circle(c,20,20,7,WHITE,0)
        c.restore()
    return s
@b
def smiley():
    s,c=new(BLUE)
    for k,(x,y) in enumerate(scatter(11,mind=210,seed=5)):
        r=R.uniform(55,80); col=[BUT,ROSE,WHITE,SAGE][k%4]
        circle(c,x,y,r,col)
        circle(c,x-r*0.32,y-r*0.2,r*0.09,INK,0); circle(c,x+r*0.32,y-r*0.2,r*0.09,INK,0)
        c.new_path(); c.arc(x,y+r*0.05,r*0.5,0.2*math.pi,0.8*math.pi); c.set_source_rgb(*INK); c.set_line_width(7); c.stroke()
    return s
@b
def daisies():
    s,c=new(SAGE)
    for k,(x,y) in enumerate(scatter(12,mind=200,seed=8)):
        r=R.uniform(50,80); col=[WHITE,BUT,ROSE][k%3]
        for i in range(8):
            a=i*math.pi/4+k
            c.save(); c.translate(x+math.cos(a)*r*0.55,y+math.sin(a)*r*0.55); c.rotate(a); c.scale(1,0.55); c.new_path(); c.arc(0,0,r*0.5,0,2*math.pi); c.restore(); fs(c,col,6)
        circle(c,x,y,r*0.3,BUT if col!=BUT else PEACH)
    return s
@b
def sunset():
    s,c=new(CREAM)
    cols=[ROSED,ROSE,PEACH,BUT]
    for i,col in enumerate(cols):
        c.rectangle(0,330+i*55,W,55); c.set_source_rgb(*col); c.fill()
    c.new_path(); c.arc(W/2,430,230,math.pi,2*math.pi); c.close_path(); c.set_source_rgb(*BUT); c.fill_preserve(); c.set_source_rgb(*INK); c.set_line_width(7); c.stroke()
    for i in range(4):
        y=455+i*38; c.rectangle(W/2-240,y,480,14+i*3); c.set_source_rgb(*CREAM); c.fill()
    c.rectangle(0,550,W,50); c.set_source_rgb(*TAN); c.fill()
    cloud(c,300,150,60); cloud(c,1260,120,48)
    return s
@b
def matcha():
    s,c=new(hx('DCE6CF'))
    for k,(x,y) in enumerate(scatter(8,mind=270,seed=11)):
        c.save(); c.translate(x,y); c.rotate(R.uniform(-0.2,0.2))
        c.new_path(); c.move_to(-50,-70); c.line_to(50,-70); c.line_to(38,80); c.line_to(-38,80); c.close_path(); fs(c,WHITE if k%2 else hx('F4EFE4'))
        c.new_path(); c.move_to(-46,-20); c.line_to(46,-20); c.line_to(38,80); c.line_to(-38,80); c.close_path(); c.set_source_rgb(*(SAGE if k%2 else BUT)); c.fill()
        c.new_path(); c.move_to(-50,-70); c.line_to(50,-70); c.line_to(38,80); c.line_to(-38,80); c.close_path(); fs(c,None)
        rrect(c,-58,-86,116,18,8); fs(c,WHITE)
        c.new_path(); c.move_to(12,-86); c.line_to(30,-140); c.set_source_rgb(*INK); c.set_line_width(12); c.stroke()
        c.new_path(); c.move_to(12,-86); c.line_to(30,-140); c.set_source_rgb(*ROSE); c.set_line_width(6); c.stroke()
        if k%2==0:
            for (bx,by) in [(-18,60),(6,66),(24,56),(-4,48)]: circle(c,bx,by,9,BRN,0)
        c.restore()
    return s
@b
def vinyl():
    s,c=new(ROSE)
    for k,(x,y) in enumerate(scatter(6,mind=330,seed=13)):
        r=R.uniform(95,120)
        circle(c,x,y,r,INK); 
        for rr in (0.8,0.65): c.new_path(); c.arc(x,y,r*rr,0.3,2.0); c.set_source_rgba(1,1,1,0.25); c.set_line_width(4); c.stroke()
        circle(c,x,y,r*0.33,[BUT,BLUE,CREAM][k%3],5,INK); circle(c,x,y,6,INK,0)
    for (x,y) in scatter(8,mind=120,seed=21):
        c.new_path(); c.arc(x,y,13,0,2*math.pi); c.set_source_rgb(*INK); c.fill(); c.move_to(x+12,y); c.line_to(x+12,y-55); c.line_to(x+34,y-45); c.set_line_width(6); c.stroke()
    return s
@b
def film():
    s,c=new(BUT)
    for row,y0 in enumerate([60,330]):
        c.save(); c.translate(0,y0); c.rotate(-0.03 if row==0 else 0.025)
        c.rectangle(-20,0,W+40,210); c.set_source_rgb(*INK); c.fill()
        for i in range(-1,int(W/40)+2):
            rrect(c,i*40+8,12,22,16,4); c.set_source_rgb(*CREAM); c.fill(); rrect(c,i*40+8,182,22,16,4); c.fill()
        for i in range(7):
            x=i*235+(30 if row else 120); rrect(c,x,40,205,130,10); c.set_source_rgb(*[ROSE,BLUE,SAGE,PEACH,LIL,BUT][(i+row*2)%6]); c.fill()
            if (i+row)%3==0: circle(c,x+150,y0*0+80,22,BUT,0)
        c.restore()
    return s
@b
def sparkles():
    s,c=new(NIGHT)
    rr=random.Random(4)
    for i in range(160): circle(c,rr.uniform(0,W),rr.uniform(0,H),rr.uniform(1.5,3.5),(1,1,0.9),0)
    for k,(x,y) in enumerate(scatter(13,mind=170,seed=17)):
        sparkle(c,x,y,R.uniform(30,62),[BUT,ROSE,BLUE,WHITE][k%4],5)
    return s
@b
def moon():
    s,c=new(NIGHT2)
    rr=random.Random(9)
    for i in range(120): circle(c,rr.uniform(0,W),rr.uniform(0,H),rr.uniform(1.5,3),(1,1,0.9),0)
    c.new_path(); c.arc(1150,250,150,0,2*math.pi); c.set_source_rgb(*BUT); c.fill()
    c.new_path(); c.arc(1215,205,135,0,2*math.pi); c.set_source_rgb(*NIGHT2); c.fill()
    c.new_path(); c.arc(1150,250,150,0.15*math.pi,1.47*math.pi); c.set_source_rgb(*INK); c.set_line_width(0); 
    for (x,y,r) in [(300,180,40),(520,380,30),(840,140,26),(1400,470,30)]: star(c,x,y,r,BUT,5)
    cloud(c,420,480,70,hx('59617A'),0); cloud(c,960,520,60,hx('59617A'),0)
    return s
@b
def butterflies():
    s,c=new(CREAM)
    for k,(x,y) in enumerate(scatter(9,mind=230,seed=19)):
        c.save(); c.translate(x,y); c.rotate(R.uniform(-0.5,0.5)); col=[ROSE,BLUE,LIL,BUT,PEACH][k%5]
        for sx in (-1,1):
            c.new_path(); c.move_to(0,-5); c.curve_to(sx*90,-90,sx*110,10,sx*8,10); fs(c,col,6)
            c.new_path(); c.move_to(0,10); c.curve_to(sx*80,20,sx*60,90,sx*6,30); fs(c,col,6)
            circle(c,sx*48,-30,10,WHITE,0)
        rrect(c,-7,-40,14,80,7); fs(c,INK,0)
        c.new_path(); c.move_to(-3,-38); c.curve_to(-10,-60,-22,-70,-30,-68); c.move_to(3,-38); c.curve_to(10,-60,22,-70,30,-68); c.set_source_rgb(*INK); c.set_line_width(5); c.stroke()
        c.restore()
    return s
@b
def mushrooms():
    s,c=new(SAGE)
    c.new_path(); c.move_to(0,470); c.curve_to(400,420,900,500,W,450); c.line_to(W,H); c.line_to(0,H); c.close_path(); fs(c,SAGED,7)
    for k,(x,h,r) in enumerate([(180,130,100),(360,90,70),(700,150,120),(1000,100,80),(1300,140,105),(1460,80,60)]):
        y=470
        rrect(c,x-r*0.28,y-h,r*0.56,h+20,r*0.2); fs(c,CREAM)
        c.new_path(); c.arc(x,y-h,r,math.pi,2*math.pi); c.close_path(); fs(c,[RED,ROSED,PEACH][k%3])
        for (dx,dy,rr) in [(-0.45,-0.35,0.16),(0.1,-0.6,0.13),(0.5,-0.3,0.14)]: circle(c,x+dx*r,y-h+dy*r,rr*r,CREAM,0)
    for (x,y) in [(560,140),(1170,110),(250,200)]: sparkle(c,x,y,24,BUT,4)
    return s
@b
def waves():
    s,c=new(hx('DCEBEE'))
    cols=[hx('C9DFE4'),BLUE,hx('8FB9C3'),BLUED]
    for i,col in enumerate(cols):
        y=180+i*110; c.new_path(); c.move_to(0,y)
        for x in range(0,W+120,120): c.curve_to(x+30,y-40,x+90,y-40,x+120,y)
        c.line_to(W,H); c.line_to(0,H); c.close_path(); fs(c,col,6)
        for x in range(60,W,240): c.new_path(); c.arc(x+(i%2)*120,y-6,14,math.pi,1.9*math.pi); c.set_source_rgb(*WHITE); c.set_line_width(5); c.stroke()
    circle(c,1300,95,55,BUT)
    return s
@b
def mountains():
    s,c=new(hx('F6E3D3'))
    circle(c,1180,190,90,PEACH)
    for col,pts in [(LIL,[(0,420),(250,180),(470,400),(720,150),(980,390),(1250,200),(1560,380)]),(SAGED,[(0,500),(300,300),(560,480),(860,280),(1160,480),(1400,320),(1560,460)])]:
        c.new_path(); c.move_to(*pts[0])
        for p in pts[1:]: c.line_to(*p)
        c.line_to(W,H); c.line_to(0,H); c.close_path(); fs(c,col,7)
    for (x,y) in [(250,180),(720,150),(1250,200)]:
        c.new_path(); c.move_to(x,y); c.line_to(x-45,y+55); c.line_to(x-15,y+40); c.line_to(x+10,y+60); c.line_to(x+45,y+52); c.close_path(); fs(c,WHITE,5)
    cloud(c,420,110,48); cloud(c,900,80,40)
    return s
@b
def lava():
    s,c=new(hx('FBE3D6'))
    g=cairo.LinearGradient(0,0,0,H); g.add_color_stop_rgb(0,*hx('F7C6C2')); g.add_color_stop_rgb(1,*hx('FBE7B5')); c.rectangle(0,0,W,H); c.set_source(g); c.fill()
    rr=random.Random(5)
    for k in range(9):
        x=rr.uniform(80,W-80); y=rr.uniform(60,H-60); r=rr.uniform(50,120); col=[ROSED,PEACH,BUT,ROSE][k%4]
        c.save(); c.translate(x,y); c.scale(1,rr.uniform(1.1,1.5)); c.new_path(); c.arc(0,0,r,0,2*math.pi); c.restore(); fs(c,col,6)
        circle(c,x-r*0.35,y-r*0.45,r*0.16,(1,0.97,0.92),0)
    return s
@b
def disco():
    s,c=new(NIGHT)
    for i in range(14):
        a=-math.pi/2+(i-6.5)*0.17
        c.new_path(); c.move_to(W/2,230); c.line_to(W/2+math.cos(a-0.035)*1600,230+math.sin(a-0.035)*-1600*-1); 
    for i in range(16):
        a=(i/16)*2*math.pi
        c.new_path(); c.move_to(W/2,250); c.line_to(W/2+math.cos(a)*1700,250+math.sin(a)*1700); c.line_to(W/2+math.cos(a+0.08)*1700,250+math.sin(a+0.08)*1700); c.close_path()
        c.set_source_rgba(*[ROSE,BLUE,BUT,LIL][i%4],0.22); c.fill()
    r=140; circle(c,W/2,250,r,hx('D8DCE4'))
    c.save(); c.new_path(); c.arc(W/2,250,r-4,0,2*math.pi); c.clip()
    for i in range(-8,9):
        for j in range(-8,9):
            x=W/2+i*28; y=250+j*28
            rrect(c,x-12,y-12,24,24,3); c.set_source_rgb(*[WHITE,hx('C3C9D4'),hx('E9ECF2'),BLUE,ROSE][(i*3+j*5)%5]); c.fill()
    c.restore(); circle(c,W/2,250,r,None)
    c.new_path(); c.move_to(W/2,110); c.line_to(W/2,0); c.set_source_rgb(*INK); c.set_line_width(6); c.stroke()
    for (x,y) in scatter(10,mind=140,seed=31):
        if abs(x-W/2)>220: sparkle(c,x,y,22,WHITE,0)
    return s
@b
def cow():
    s,c=new(CREAM)
    rr=random.Random(12)
    for k,(x,y) in enumerate(scatter(11,margin=0,mind=230,seed=33)):
        c.new_path(); n=9; r=rr.uniform(60,110)
        pts=[(x+math.cos(i*2*math.pi/n)*r*rr.uniform(0.7,1.25), y+math.sin(i*2*math.pi/n)*r*rr.uniform(0.7,1.25)) for i in range(n)]
        # a smooth blob through the points (catmull-rom), so the spots are soft like real cow print
        m=[((pts[i][0]+pts[(i+1)%n][0])/2,(pts[i][1]+pts[(i+1)%n][1])/2) for i in range(n)]
        c.move_to(*m[-1])
        for i in range(n):
            p=pts[i]; q=m[i]; c.curve_to(m[i-1][0]*0.33+p[0]*0.67, m[i-1][1]*0.33+p[1]*0.67, q[0]*0.33+p[0]*0.67, q[1]*0.33+p[1]*0.67, q[0], q[1])
        c.close_path(); fs(c,INK,0)
    for (x,y) in [(300,150),(1250,430)]: heart(c,x,y,36,ROSE,5)
    return s
@b
def bows():
    s,c=new(hx('F8DDE0'))
    for k,(x,y) in enumerate(scatter(12,mind=200,seed=37)):
        c.save(); c.translate(x,y); c.rotate(R.uniform(-0.3,0.3)); col=[ROSE,WHITE,ROSED][k%3]
        for sx in (-1,1):
            c.new_path(); c.move_to(0,0); c.curve_to(sx*40,-55,sx*90,-40,sx*80,0); c.curve_to(sx*90,40,sx*40,45,0,0); fs(c,col,6)
            c.new_path(); c.move_to(sx*6,8); c.line_to(sx*40,85); c.line_to(sx*22,80); c.line_to(sx*14,95); c.line_to(-sx*2,14); fs(c,col,6)
        rrect(c,-16,-18,32,36,10); fs(c,col,6)
        c.restore()
    return s
@b
def gingham():
    s,c=new(CREAM)
    sq=70
    for i in range(W//sq+1):
        c.rectangle(i*sq,0,sq/2,H); c.set_source_rgba(*ROSE,0.45); c.fill()
    for j in range(H//sq+1):
        c.rectangle(0,j*sq,W,sq/2); c.set_source_rgba(*ROSE,0.45); c.fill()
    for k,(x,y) in enumerate(scatter(9,mind=240,seed=41)):
        c.save(); c.translate(x,y); c.rotate(R.uniform(-0.4,0.4))
        c.new_path(); c.move_to(0,70); c.curve_to(-75,20,-60,-50,0,-45); c.curve_to(60,-50,75,20,0,70); fs(c,RED)
        for (dx,dy) in [(-25,-10),(10,-20),(25,15),(-8,25),(-30,25),(5,45)]: c.new_path(); c.save(); c.translate(dx,dy); c.scale(1,1.6); c.arc(0,0,3.5,0,2*math.pi); c.restore(); c.set_source_rgb(*BUT); c.fill()
        c.new_path(); c.move_to(-35,-45); c.curve_to(-20,-75,20,-75,35,-45); c.curve_to(15,-55,-15,-55,-35,-45); fs(c,GRN,5)
        c.restore()
    return s
@b
def books():
    s,c=new(hx('5A4A42'))
    c.rectangle(0,470,W,40); c.set_source_rgb(*hx('8A6450')); c.fill_preserve(); c.set_source_rgb(*INK); c.set_line_width(6); c.stroke()
    x=40; rr=random.Random(3); cols=[hx('9C5B5F'),hx('6E7F5E'),hx('C9A46A'),hx('4E5D6E'),hx('B07D62'),hx('7A6A8C'),hx('D8C7A8')]
    while x<W-60:
        w=rr.uniform(38,70); h=rr.uniform(230,330); col=rr.choice(cols)
        if rr.random()<0.12:
            c.save(); c.translate(x+10,470); c.rotate(-0.25); rrect(c,0,-h,w,h,6); fs(c,col,6); c.restore(); x+=w+40; continue
        rrect(c,x,470-h,w,h,6); fs(c,col,6)
        c.new_path(); c.move_to(x+8,470-h+30); c.line_to(x+w-8,470-h+30); c.move_to(x+8,470-h+44); c.line_to(x+w-8,470-h+44); c.set_source_rgba(1,0.95,0.8,0.6); c.set_line_width(4); c.stroke()
        x+=w+6
    # a candle
    rrect(c,1380,390,46,80,8); fs(c,CREAM,6)
    c.new_path(); c.move_to(1403,390); c.curve_to(1380,360,1395,330,1403,318); c.curve_to(1411,330,1426,360,1403,390); fs(c,BUT,5)
    return s
@b
def plants():
    s,c=new(hx('F3EBDD'))
    c.rectangle(0,500,W,100); c.set_source_rgb(*TAN); c.fill_preserve(); c.set_source_rgb(*INK); c.set_line_width(6); c.stroke()
    for k,x in enumerate(range(130,W,260)):
        pot=[ROSE,BLUE,BUT,PEACH,SAGE,LIL][k%6]
        if k%3==0:
            for a in [-0.9,-0.45,0,0.45,0.9]:
                c.save(); c.translate(x,420); c.rotate(a); c.new_path(); c.move_to(0,0); c.curve_to(-35,-80,-20,-170,0,-200); c.curve_to(20,-170,35,-80,0,0); c.restore(); fs(c,GRN,5)
        elif k%3==1:
            for i in range(5):
                rrect(c,x-18+(i%2)*6-3,420-60-i*40,36,50,18); fs(c,SAGED,5)
            c.new_path(); c.move_to(x-60,330); c.curve_to(x-90,300,x-70,260,x-40,280); fs(c,SAGED,5)
        else:
            for (dx,dy) in [(-60,-90),(60,-110),(-20,-170),(30,-60),(-80,-30)]:
                c.save(); c.translate(x+dx*0.8,420+dy*0.8); c.new_path(); c.arc(0,0,38,0,2*math.pi); c.restore(); fs(c,GRN,5)
        c.new_path(); c.move_to(x-70,410); c.line_to(x+70,410); c.line_to(x+55,505); c.line_to(x-55,505); c.close_path(); fs(c,pot,7)
    return s
@b
def planets():
    s,c=new(NIGHT)
    rr=random.Random(14)
    for i in range(140): circle(c,rr.uniform(0,W),rr.uniform(0,H),rr.uniform(1.5,3.2),(1,1,0.9),0)
    circle(c,330,300,120,PEACH)
    for (y0,col) in [(-40,ROSED),(10,BUT),(55,ROSED)]:
        c.save(); c.new_path(); c.arc(330,300,116,0,2*math.pi); c.clip(); c.rectangle(200,300+y0,260,24); c.set_source_rgb(*col); c.fill(); c.restore()
    circle(c,330,300,120,None)
    circle(c,1100,260,95,BLUE)
    c.save(); c.translate(1100,260); c.rotate(-0.3); c.scale(1,0.28); c.new_path(); c.arc(0,0,190,0.05*math.pi,0.95*math.pi); c.restore(); c.set_source_rgb(*INK); c.set_line_width(7); c.stroke()
    c.save(); c.translate(1100,260); c.rotate(-0.3); c.scale(1,0.28); c.new_path(); c.arc(0,0,190,0.05*math.pi,0.95*math.pi); c.restore(); c.set_source_rgb(*BUT); c.set_line_width(4); c.stroke()
    circle(c,760,450,45,LIL); circle(c,1420,470,30,SAGE)
    for (x,y) in [(600,140),(880,200),(1350,120)]: sparkle(c,x,y,24,BUT,0)
    return s

def grain(s,path):
    a=np.frombuffer(s.get_data(),dtype=np.uint8).reshape(H,s.get_stride()//4,4)[:, :W, :3][:,:,::-1].astype(np.int16)
    n=np.random.default_rng(1).normal(0,5,(H,W,1)).astype(np.int16)
    Image.fromarray(np.clip(a+n,0,255).astype(np.uint8)).save(path,quality=86)
import os
os.makedirs('/tmp/ban/out',exist_ok=True)
for k,f in B.items():
    grain(f(),f'/tmp/ban/out/{k}.jpg')
print(len(B))

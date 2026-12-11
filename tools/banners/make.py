# Profile banner scenes: the duck out doing something students do, in the same doodle style as the original duck
# scenes (assets/goose). Background (cairo) -> the duck (a pose PNG) -> foreground props and accessories (cairo).
import cairocffi as cairo, math, random, os, sys
import numpy as np
from PIL import Image
W,H=1600,1200
INK=(0.33,0.27,0.24)
def hx(h): h=h.lstrip('#'); return tuple(int(h[i:i+2],16)/255 for i in (0,2,4))
ROSE=hx('E8A3A8'); ROSED=hx('C2737B'); BLUE=hx('A9CBD3'); BLUED=hx('6699A4'); BUT=hx('F5DC9A'); SAGE=hx('B9CDAE'); SAGED=hx('7F9C78')
TAN=hx('E9D9C4'); TAND=hx('D7C2A6'); NIGHT=hx('3F4658'); NIGHT2=hx('2E3445'); PEACH=hx('F2BFA0'); LIL=hx('C9B8DA'); BRN=hx('8A6450'); RED=hx('D9707A'); GRN=hx('8FB58A')
WHITE=(1,1,1); CREAM=hx('FAF4E8'); SKY=hx('CFE3E8'); WOOD=hx('C9A27E'); WOODD=hx('A97F5C'); ORANGE=hx('E9A066')
APP='/home/claude/rally/app/assets'
def surf(alpha=False): 
    s=cairo.ImageSurface(cairo.FORMAT_ARGB32,W,H); c=cairo.Context(s); c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_line_join(cairo.LINE_JOIN_ROUND); return s,c
def fs(c,fill,lw=7,stroke=INK,a=1):
    if fill: c.set_source_rgba(*fill,a); c.fill_preserve()
    if lw: c.set_source_rgb(*stroke); c.set_line_width(lw); c.stroke()
    else: c.new_path()
def circle(c,x,y,r,fill,lw=7,a=1): c.new_path(); c.arc(x,y,r,0,2*math.pi); fs(c,fill,lw,a=a)
def rect(c,x,y,w,h,fill,lw=7): c.new_path(); c.rectangle(x,y,w,h); fs(c,fill,lw)
def rrect(c,x,y,w,h,r,fill=None,lw=7):
    c.new_path(); c.arc(x+w-r,y+r,r,-math.pi/2,0); c.arc(x+w-r,y+h-r,r,0,math.pi/2); c.arc(x+r,y+h-r,r,math.pi/2,math.pi); c.arc(x+r,y+r,r,math.pi,1.5*math.pi); c.close_path(); fs(c,fill,lw)
def poly(c,pts,fill,lw=7):
    c.new_path(); c.move_to(*pts[0]); [c.line_to(*p) for p in pts[1:]]; c.close_path(); fs(c,fill,lw)
def line(c,pts,col=INK,lw=7):
    c.new_path(); c.move_to(*pts[0]); [c.line_to(*p) for p in pts[1:]]; c.set_source_rgb(*col); c.set_line_width(lw); c.stroke()
def star(c,x,y,r,fill,lw=5,pts=5,inner=0.45):
    c.new_path()
    for i in range(pts*2):
        a=-math.pi/2+i*math.pi/pts; rr=r if i%2==0 else r*inner; (c.move_to if i==0 else c.line_to)(x+rr*math.cos(a),y+rr*math.sin(a))
    c.close_path(); fs(c,fill,lw)
def sparkle(c,x,y,r,fill,lw=4):
    c.new_path(); c.move_to(x,y-r)
    for (ax,ay,bx,by) in [(x+r*.12,y-r*.12,x+r,y),(x+r*.12,y+r*.12,x,y+r),(x-r*.12,y+r*.12,x-r,y),(x-r*.12,y-r*.12,x,y-r)]:
        c.curve_to(ax,ay,ax,ay,bx,by)
    c.close_path(); fs(c,fill,lw)
def heart(c,x,y,s,fill,lw=6):
    c.new_path(); c.move_to(x,y+s*0.9); c.curve_to(x-s*1.4,y,x-s*0.7,y-s*1.0,x,y-s*0.35); c.curve_to(x+s*0.7,y-s*1.0,x+s*1.4,y,x,y+s*0.9); c.close_path(); fs(c,fill,lw)
def cloud(c,x,y,s,fill=WHITE,lw=6):
    c.new_path(); c.move_to(x-1.6*s,y+0.5*s)
    c.arc(x-1.0*s,y+0.1*s,0.62*s,math.pi*0.9,math.pi*1.75); c.arc(x+0.05*s,y-0.25*s,0.85*s,math.pi*1.15,math.pi*1.95); c.arc(x+1.05*s,y+0.15*s,0.6*s,math.pi*1.3,math.pi*0.25+2*math.pi)
    c.line_to(x-1.6*s,y+0.75*s); c.close_path(); fs(c,fill,lw)
def sky(c,col): c.set_source_rgb(*col); c.paint()
def ground(c,y,col,wave=0):
    c.new_path(); c.move_to(0,y)
    if wave: c.curve_to(W*0.3,y-wave,W*0.6,y+wave,W,y-wave*0.3)
    else: c.line_to(W,y)
    c.line_to(W,H); c.line_to(0,H); c.close_path(); fs(c,col)
def plant(c,x,y,pot=ROSE,s=1):
    for a in [-0.8,-0.4,0,0.4,0.8]:
        c.save(); c.translate(x,y-40*s); c.rotate(a); c.new_path(); c.move_to(0,0); c.curve_to(-26*s,-60*s,-15*s,-120*s,0,-140*s); c.curve_to(15*s,-120*s,26*s,-60*s,0,0); c.restore(); fs(c,GRN,5)
    poly(c,[(x-50*s,y-50*s),(x+50*s,y-50*s),(x+40*s,y+20*s),(x-40*s,y+20*s)],pot)
def string_lights(c,y0,cols=(BUT,ROSE,BLUE,SAGE)):
    c.new_path(); c.move_to(-20,y0)
    for i in range(5): c.curve_to(i*340+100,y0+70,i*340+240,y0+70,(i+1)*340,y0)
    c.set_source_rgb(*INK); c.set_line_width(4); c.stroke()
    for i in range(24):
        t=i/24; x=t*1700-20; seg=(x+20)%340/340; y=y0+70*4*seg*(1-seg)*0.75+8
        circle(c,x,y+14,13,cols[i%len(cols)],4)

SHIFT={'awake':(-11,17),'waddle-1':(-24,-21),'waddle-2':(6,15),'shrug':(-31,-28),'hoodie':(-13,17),'party':(-15,61)}
# scenes drawn with the duck on the left facing right, then mirrored so it faces left
FLIP={'film','plants','beachsurf','rainy','fall'}
class Duck:
    """Where the duck stands: s is its size, (x, y) the top left of the 400px pose. Points are given in the pose's own
    400px space and mapped onto the scene."""
    def __init__(s,pose='plain',x=520,y=330,size=820): s.pose,s.x,s.y,s.size=pose,x,y,size
    def p(s,x,y):
        dx,dy=SHIFT.get(s.pose,(0,0)); return (s.x+(x+dx)*s.size/400, s.y+(y+dy)*s.size/400)
    def k(s,v): return v*s.size/400
    # landmarks of the plain pose (400px): eye, beak tip, top of the head, back of the head, front of the neck
    @property
    def eye(s): return s.p(237,106)
    @property
    def beak(s): return s.p(368,168)
    @property
    def top(s): return s.p(222,30)

def glasses(c,d):
    ex,ey=d.eye; r=d.k(30); circle(c,ex,ey,r,WHITE,7,a=0.25); line(c,[(ex-r,ey-d.k(4)),d.p(160,100)],INK,7)
def headphones(c,d,col=ROSE):
    c.new_path(); cx,cy=d.p(215,128); c.arc(cx,cy,d.k(92),math.pi*1.02,math.pi*1.62); c.set_source_rgb(*INK); c.set_line_width(d.k(14)); c.stroke()
    c.new_path(); c.arc(cx,cy,d.k(92),math.pi*1.02,math.pi*1.62); c.set_source_rgb(*col); c.set_line_width(d.k(8)); c.stroke()
    x,y=d.p(128,138); rrect(c,x-d.k(24),y-d.k(36),d.k(48),d.k(72),d.k(20),col)
def bow(c,d,col=ROSE):
    x,y=d.p(178,56)
    for sx in (-1,1):
        c.new_path(); c.move_to(x,y); c.curve_to(x+sx*d.k(25),y-d.k(40),x+sx*d.k(60),y-d.k(30),x+sx*d.k(55),y); c.curve_to(x+sx*d.k(60),y+d.k(28),x+sx*d.k(25),y+d.k(32),x,y); fs(c,col,6)
    circle(c,x,y,d.k(13),col,6)
def beanie(c,d,col=ORANGE):
    x,y=d.top; y+=d.k(14); c.new_path(); c.arc(x,y+d.k(30),d.k(92),math.pi*1.02,math.pi*1.98); c.close_path(); fs(c,col)
    rrect(c,x-d.k(98),y+d.k(18),d.k(196),d.k(34),d.k(14),CREAM if col!=CREAM else ROSE); circle(c,x,y-d.k(66),d.k(22),CREAM)
def cap_mushroom(c,d):
    x,y=d.top; c.new_path(); c.arc(x,y+d.k(25),d.k(115),math.pi,2*math.pi); c.close_path(); fs(c,RED)
    for dx,dy,r in [(-60,-20,16),(-5,-62,14),(52,-25,15)]: circle(c,x+d.k(dx),y+d.k(25)+d.k(dy),d.k(r),CREAM,0)
def helmet(c,d):
    cx,cy=d.p(250,135); circle(c,cx,cy,d.k(170),WHITE,8,a=0.18)
    c.new_path(); c.arc(cx,cy,d.k(140),math.pi*1.15,math.pi*1.4); c.set_source_rgba(1,1,1,0.8); c.set_line_width(d.k(10)); c.stroke()
    rrect(c,cx-d.k(170),cy+d.k(150),d.k(340),d.k(60),d.k(26),hx('E7E9EE'))
def straps(c,d,col=SAGED):
    line(c,[d.p(170,250),d.p(150,420)],INK,d.k(22)); line(c,[d.p(170,250),d.p(150,420)],col,d.k(13))
def scarf(c,d,col=RED):
    a=d.p(150,250); b=d.p(330,262)
    c.new_path(); c.move_to(*a); c.curve_to(a[0]+d.k(60),a[1]+d.k(40),b[0]-d.k(60),b[1]+d.k(40),*b); c.line_to(b[0],b[1]+d.k(45)); c.curve_to(b[0]-d.k(60),b[1]+d.k(85),a[0]+d.k(60),a[1]+d.k(85),a[0],a[1]+d.k(45)); c.close_path(); fs(c,col)

S={}
def scene(f): S[f.__name__]=f; return f

# each scene: draws the back, returns (duck, front drawing)
@scene
def cafe():
    s,c=surf(); sky(c,hx('F6EBDD'))
    rect(c,120,140,560,420,SKY); line(c,[(400,140),(400,560)]); line(c,[(120,350),(680,350)])
    cloud(c,260,250,40); 
    rect(c,860,160,620,300,hx('5A4A42')); 
    c.select_font_face('sans-serif',0,1); 
    for i,(t,y) in enumerate([('MATCHA',250),('LATTE',320),('CHAI',390)]):
        line(c,[(910,y),(1080,y)],CREAM,10); line(c,[(1330,y),(1420,y)],CREAM,10)
    for x in (900,1040,1180,1320,1440): plant(c,x,140,[ROSE,BUT,BLUE,SAGE,PEACH][x//300%5],0.45)
    d=Duck(x=300,y=300,size=620)
    def front(c):
        rect(c,-20,880,W+40,340,WOOD); line(c,[(0,880),(W,880)]); rect(c,-20,880,W+40,40,WOODD)
        bx,by=d.beak; x0=bx-70
        poly(c,[(x0,700),(x0+130,700),(x0+115,880),(x0+15,880)],WHITE)
        poly(c,[(x0+5,760),(x0+125,760),(x0+115,880),(x0+15,880)],SAGE,0); poly(c,[(x0,700),(x0+130,700),(x0+115,880),(x0+15,880)],None)
        rrect(c,x0-12,680,154,26,10,WHITE)
        line(c,[(x0+70,690),(bx-6,by+6)],INK,16); line(c,[(x0+70,690),(bx-6,by+6)],ROSE,9)
        for xx in (x0+35,x0+90): circle(c,xx,840,9,WHITE,0)
        # a croissant on a plate
        c.new_path(); c.save(); c.translate(1380,880); c.scale(1,0.25); c.arc(0,0,130,0,2*math.pi); c.restore(); fs(c,WHITE)
        c.new_path(); c.move_to(1290,860); c.curve_to(1310,790,1450,790,1470,860); c.curve_to(1420,840,1340,840,1290,860); fs(c,ORANGE)
    return s,d,front
@scene
def records():
    s,c=surf(); sky(c,hx('F3D9D6'))
    for i,(x,col) in enumerate([(140,BLUE),(330,BUT),(1180,SAGE),(1370,LIL)]):
        rect(c,x,180,170,170,col); circle(c,x+85,265,50,INK,6); circle(c,x+85,265,16,CREAM,4)
    string_lights(c,90)
    d=Duck(pose='awake',x=520,y=300,size=980)
    def front(c):
        headphones(c,d,ROSED)
        for x0 in (60,):
            rect(c,x0,820,460,400,WOOD)
            for i in range(9): rrect(c,x0+20+i*48,700+(i%3)*14,40,140,6,[BLUE,ROSE,BUT,SAGE,LIL,PEACH][i%6],6)
            rect(c,x0,820,460,400,WOOD); line(c,[(x0,860),(x0+460,860)],WOODD,6)
        for (x,y) in [(300,470),(430,400),(180,560)]:
            circle(c,x,y,13,INK,0); line(c,[(x+12,y),(x+12,y-55),(x+34,y-45)],INK,6)
    return s,d,front
@scene
def film():
    s,c=surf(); sky(c,hx('F8EEDB'))
    c.new_path(); c.move_to(-20,140); c.curve_to(500,260,1100,260,1620,140); c.set_source_rgb(*INK); c.set_line_width(5); c.stroke()
    for i,x in enumerate([140,400,1150,1420]):
        y=140+120*4*((x+20)/1640)*(1-(x+20)/1640)*0.9
        c.save(); c.translate(x,y); c.rotate([-0.12,0.08,-0.06,0.1][i]); rrect(c,-80,10,160,190,6,WHITE); rect(c,-62,28,124,124,[BLUE,PEACH,SAGE,ROSE][i],5); rect(c,-14,0,28,26,BUT,4); c.restore()
    d=Duck(x=150,y=330,size=700)
    def front(c):
        # the camera, held up on its strap
        bx,by=d.beak; cx,cy=bx+150,by+40
        line(c,[d.p(200,250),(cx-90,cy-40)],INK,10); line(c,[d.p(330,262),(cx+90,cy-40)],INK,10)
        rrect(c,cx-120,cy-70,240,150,22,hx('E7E2D8')); rect(c,cx-120,cy-35,240,26,INK,0); circle(c,cx,cy+5,52,INK); circle(c,cx,cy+5,30,BLUED,5); circle(c,cx-10,cy-5,8,WHITE,0)
        rrect(c,cx+60,cy-95,40,26,6,ROSE,5)
        ground(c,1000,TAN)
    return s,d,front
@scene
def picnic():
    s,c=surf(); sky(c,SKY); cloud(c,300,200,70); cloud(c,1300,160,55)
    ground(c,640,GRN,40)
    for x in (120,1450): 
        circle(c,x,420,150,SAGED); rect(c,x-20,520,40,170,BRN)
    d=Duck(pose='waddle-2',x=560,y=380,size=560)
    def front(c):
        c.save(); c.new_path(); c.move_to(80,900); c.line_to(1520,880); c.line_to(1600,1200); c.line_to(0,1200); c.close_path(); c.clip()
        c.set_source_rgb(*CREAM); c.paint()
        for i in range(0,1700,90): c.rectangle(i,0,45,H); 
        c.set_source_rgba(*ROSE,0.5); c.fill()
        for j in range(880,1200,90): c.rectangle(0,j,W,45)
        c.set_source_rgba(*ROSE,0.5); c.fill(); c.restore()
        line(c,[(80,900),(1520,880)],INK,7)
        rrect(c,1300,760,260,170,20,WOOD); c.new_path(); c.arc(1430,760,110,math.pi,2*math.pi); c.set_source_rgb(*INK); c.set_line_width(9); c.stroke()
        for (x,y) in [(300,960),(380,990),(460,955)]:
            c.new_path(); c.move_to(x,y+40); c.curve_to(x-42,y+10,x-34,y-30,x,y-26); c.curve_to(x+34,y-30,x+42,y+10,x,y+40); fs(c,RED,6)
            c.new_path(); c.move_to(x-20,y-26); c.curve_to(x-10,y-44,x+10,y-44,x+20,y-26); fs(c,GRN,5)
    return s,d,front
@scene
def library():
    s,c=surf(); sky(c,hx('5A4A42'))
    for row in range(3):
        y=180+row*250; rect(c,-10,y+190,W+20,26,WOODD,6)
        x=10; rr=random.Random(row)
        while x<W:
            w=rr.uniform(34,62); h=rr.uniform(130,185); rrect(c,x,y+190-h,w,h,5,rr.choice([hx('9C5B5F'),hx('6E7F5E'),hx('C9A46A'),hx('4E5D6E'),hx('B07D62'),hx('7A6A8C')]),5); x+=w+5
    d=Duck(pose='shrug',x=200,y=300,size=900)
    def front(c):
        glasses(c,d)
        rect(c,-20,900,W+40,320,WOOD); line(c,[(0,900),(W,900)])
        for i,(w,col) in enumerate([(300,hx('9C5B5F')),(270,hx('6E7F5E')),(290,hx('C9A46A'))]): rrect(c,240-w/2,830-i*60,w,60,8,col)
        rrect(c,1430,760,60,140,10,CREAM); c.new_path(); c.move_to(1460,760); c.curve_to(1435,720,1450,680,1460,664); c.curve_to(1470,680,1485,720,1460,760); fs(c,BUT,5)
        c.new_path(); c.arc(1460,700,70,0,2*math.pi); c.set_source_rgba(1,0.9,0.5,0.18); c.fill()
    return s,d,front
@scene
def plants():
    s,c=surf(); sky(c,hx('EEF2E6'))
    rect(c,180,140,520,500,SKY); line(c,[(440,140),(440,640)]); cloud(c,330,300,42)
    for i,x in enumerate([1150,1310,1470]): plant(c,x,560,[ROSE,BUT,BLUE][i],0.9); rect(c,x-80,580,160,20,WOODD,5)
    d=Duck(x=420,y=320,size=680)
    def front(c):
        ground(c,960,TAN)
        bx,by=d.beak
        # a watering can with a little stream
        cx,cy=bx+30,by+250
        rrect(c,cx,cy,170,140,26,BLUE); poly(c,[(cx+5,cy+40),(cx-110,cy-30),(cx-120,cy-15),(cx,cy+75)],BLUE); c.new_path(); c.arc(cx+175,cy+70,48,-math.pi/2,math.pi/2); c.set_source_rgb(*INK); c.set_line_width(10); c.stroke()
        for i in range(5): line(c,[(cx-122+i*6,cy-10+i*20),(cx-150+i*4,cy+40+i*30)],BLUED,5)
        plant(c,250,1000,PEACH,1.1); plant(c,1420,1000,SAGE,1.0)
    return s,d,front
@scene
def forest():
    s,c=surf(); sky(c,hx('E4EDDC'))
    for i,x in enumerate(range(60,1700,230)):
        poly(c,[(x,640),(x+90,260+(i%3)*40),(x+180,640)],[SAGED,GRN,SAGE][i%3]); 
    ground(c,640,SAGED,30)
    d=Duck(pose='waddle-1',x=300,y=400,size=600)
    def front(c):
        cap_mushroom(c,d)
        ground(c,980,GRN,20)
        for (x,h,r) in [(220,150,110),(1000,90,70),(1250,140,105),(1430,80,62)]:
            y=1010; rrect(c,x-r*0.28,y-h,r*0.56,h+20,r*0.2,CREAM)
            c.new_path(); c.arc(x,y-h,r,math.pi,2*math.pi); c.close_path(); fs(c,RED)
            for (dx,dy,rr_) in [(-0.45,-0.35,0.16),(0.1,-0.6,0.13),(0.5,-0.3,0.14)]: circle(c,x+dx*r,y-h+dy*r,rr_*r,CREAM,0)
        for (x,y) in [(160,520),(1460,460),(1100,300)]: sparkle(c,x,y,26,BUT)
    return s,d,front
@scene
def disco():
    s,c=surf(); sky(c,NIGHT)
    for i in range(18):
        a=(i/18)*2*math.pi
        c.new_path(); c.move_to(800,170); c.line_to(800+math.cos(a)*2000,170+math.sin(a)*2000); c.line_to(800+math.cos(a+0.09)*2000,170+math.sin(a+0.09)*2000); c.close_path(); c.set_source_rgba(*[ROSE,BLUE,BUT,LIL][i%4],0.2); c.fill()
    line(c,[(800,0),(800,60)],INK,6); r=110; circle(c,800,170,r,hx('D8DCE4'))
    c.save(); c.new_path(); c.arc(800,170,r-4,0,2*math.pi); c.clip()
    for i in range(-6,7):
        for j in range(-6,7): rrect(c,800+i*26-11,170+j*26-11,22,22,3,[WHITE,hx('C3C9D4'),hx('E9ECF2'),BLUE,ROSE][(i*3+j*5)%5],0)
    c.restore(); circle(c,800,170,r,None)
    d=Duck(pose='party',x=350,y=330,size=900)
    def front(c):
        for i in range(0,W,160):
            for j,y in enumerate((1000,1100)): rect(c,i+(j*80),y,160,100,[hx('6A5A8C'),hx('8C6A8C'),hx('5A6A8C')][(i//160+j)%3],0)
        line(c,[(0,1000),(W,1000)],INK,7)
        for (x,y,col) in [(200,500,ROSE),(1350,420,BUT),(1460,700,BLUE),(300,760,LIL)]: sparkle(c,x,y,30,col)
    return s,d,front
@scene
def night():
    s,c=surf(); sky(c,NIGHT2)
    rr=random.Random(3)
    for i in range(140): circle(c,rr.uniform(0,W),rr.uniform(0,700),rr.uniform(1.6,3.4),(1,1,0.9),0)
    c.new_path(); c.arc(1250,280,120,0,2*math.pi); c.set_source_rgb(*BUT); c.fill(); c.new_path(); c.arc(1300,245,108,0,2*math.pi); c.set_source_rgb(*NIGHT2); c.fill()
    for (x,y) in [(260,220),(560,140),(980,260)]: star(c,x,y,24,BUT)
    d=Duck(pose='plain',x=150,y=400,size=600)
    def front(c):
        # the duck on a rooftop, in a sleep cap, mug of cocoa
        x,y=d.top; c.new_path(); c.move_to(x-d.k(95),y+d.k(30)); c.curve_to(x-d.k(60),y-d.k(80),x+d.k(70),y-d.k(80),x+d.k(140),y+d.k(70)); c.line_to(x+d.k(60),y+d.k(40)); c.close_path(); fs(c,BLUE)
        circle(c,x+d.k(150),y+d.k(80),d.k(22),CREAM)
        poly(c,[(-20,980),(W+20,940),(W+20,1220),(-20,1220)],hx('59617A'))
        for i in range(-1,18): line(c,[(i*100,975-i*2.5),(i*100+60,1220)],hx('4A5168'),5)
        bx,by=d.beak; rrect(c,bx-20,by+170,110,110,16,ROSE); c.new_path(); c.arc(bx+95,by+225,30,-math.pi/2,math.pi/2); c.set_source_rgb(*INK); c.set_line_width(9); c.stroke()
        for i in range(3): c.new_path(); c.move_to(bx+10+i*30,by+150); c.curve_to(bx+i*30,by+120,bx+30+i*30,by+100,bx+15+i*30,by+70); c.set_source_rgba(1,1,1,0.6); c.set_line_width(5); c.stroke()
    return s,d,front
@scene
def space():
    s,c=surf(); sky(c,NIGHT)
    rr=random.Random(14)
    for i in range(160): circle(c,rr.uniform(0,W),rr.uniform(0,H),rr.uniform(1.5,3.2),(1,1,0.9),0)
    circle(c,250,330,130,PEACH)
    for (y0,col) in [(-45,ROSED),(5,BUT),(55,ROSED)]:
        c.save(); c.new_path(); c.arc(250,330,126,0,2*math.pi); c.clip(); rect(c,100,330+y0,300,26,col,0); c.restore()
    circle(c,250,330,130,None)
    circle(c,1350,300,90,BLUE)
    for clr,w in [(INK,8),(BUT,4)]:
        c.save(); c.translate(1350,300); c.rotate(-0.3); c.scale(1,0.28); c.new_path(); c.arc(0,0,180,0.05*math.pi,0.95*math.pi); c.restore(); c.set_source_rgb(*clr); c.set_line_width(w); c.stroke()
    circle(c,1480,820,40,LIL); circle(c,140,860,28,SAGE)
    d=Duck(x=200,y=300,size=1000)
    def front(c):
        helmet(c,d)
        for (x,y) in [(560,170),(1100,140),(1200,640)]: sparkle(c,x,y,26,BUT,0)
    return s,d,front
@scene
def hiking():
    s,c=surf(); sky(c,hx('F6E3D3')); circle(c,1250,300,100,PEACH)
    for col,pts in [(LIL,[(0,700),(260,330),(520,640),(800,280),(1080,620),(1360,360),(1600,600)]),(SAGED,[(0,820),(320,560),(600,780),(900,540),(1220,800),(1460,600),(1600,760)])]:
        poly(c,pts+[(W,H),(0,H)],col)
    for (x,y) in [(260,330),(800,280),(1360,360)]: poly(c,[(x,y),(x-50,y+60),(x-16,y+44),(x+12,y+66),(x+50,y+58)],WHITE,5)
    cloud(c,500,160,50); cloud(c,980,120,40)
    d=Duck(x=180,y=380,size=640)
    def front(c):
        straps(c,d)
        x,y=d.p(140,300); rrect(c,x-d.k(90),y,d.k(110),d.k(160),d.k(30),ROSED)
        beanie(c,d,BUT)
        ground(c,1000,GRN,20)
        bx,by=d.beak; line(c,[(bx+60,1010),(bx+130,by+60)],BRN,12)
    return s,d,front
@scene
def beachsurf():
    s,c=surf(); sky(c,hx('F9E3CC')); circle(c,1300,260,110,BUT)
    cols=[hx('C9DFE4'),BLUE,hx('8FB9C3'),BLUED]
    for i,col in enumerate(cols):
        y=560+i*120; c.new_path(); c.move_to(0,y)
        for x in range(0,W+120,120): c.curve_to(x+30,y-40,x+90,y-40,x+120,y)
        c.line_to(W,H); c.line_to(0,H); c.close_path(); fs(c,col,6)
    d=Duck(x=100,y=320,size=900)
    def front(c):
        # the surfboard standing next to the duck, and a wave curling in front
        c.save(); c.translate(1400,740); c.rotate(0.15); c.new_path(); c.save(); c.scale(0.32,1); c.arc(0,0,330,0,2*math.pi); c.restore(); fs(c,ROSE); line(c,[(0,-320),(0,320)],CREAM,10); c.restore()
        y=960; c.new_path(); c.move_to(0,y)
        for x in range(0,W+160,160): c.curve_to(x+40,y-60,x+120,y-60,x+160,y)
        c.line_to(W,H); c.line_to(0,H); c.close_path(); fs(c,hx('8FB9C3'))
        for x in range(80,W,320): c.new_path(); c.arc(x,y-14,18,math.pi,1.9*math.pi); c.set_source_rgb(*WHITE); c.set_line_width(6); c.stroke()
        heart(c,300,300,0,None,0)
    return s,d,front
@scene
def concert():
    s,c=surf(); sky(c,hx('2F2840'))
    for i,(x,col) in enumerate([(250,ROSE),(650,BLUE),(1050,BUT),(1400,LIL)]):
        c.new_path(); c.move_to(x,0); c.line_to(x-260,1000); c.line_to(x+260,1000); c.close_path(); c.set_source_rgba(*col,0.22); c.fill()
        circle(c,x,30,34,col,6)
    rect(c,-20,700,W+40,60,hx('4A3F5C'),6)
    d=Duck(x=520,y=530,size=560)
    def front(c):
        # the crowd, and the duck's phone up filming
        for i in range(12):
            x=i*150-20+(i%2)*40; circle(c,x,1040-(i%3)*20,80,hx('1F1A2C'),0)
        rect(c,-20,1080,W+40,200,hx('1F1A2C'),0)
        bx,by=d.beak; px,py=bx+60,by-150
        rrect(c,px,py,90,160,16,INK); rrect(c,px+10,py+14,70,120,8,hx('C9B8DA'),0)
        star(c,px+45,py+74,20,BUT,0)
        for (x,y,col) in [(200,300,ROSE),(1400,420,BUT),(1300,200,BLUE)]: sparkle(c,x,y,28,col,0)
    return s,d,front
@scene
def study():
    s,c=surf(); sky(c,hx('3F4658'))
    rect(c,160,140,480,420,NIGHT2); line(c,[(400,140),(400,560)]); line(c,[(160,350),(640,350)])
    c.new_path(); c.arc(300,260,40,0,2*math.pi); c.set_source_rgb(*BUT); c.fill()
    rr=random.Random(5)
    for i in range(14): circle(c,rr.uniform(180,620),rr.uniform(160,540),2.5,(1,1,0.9),0)
    string_lights(c,70,(BUT,PEACH))
    d=Duck(pose='plain',x=150,y=320,size=620)
    def front(c):
        glasses(c,d)
        rect(c,-20,900,W+40,320,WOOD); line(c,[(0,900),(W,900)])
        # the laptop glowing at the duck
        L=d.beak[0]+60; c.new_path(); c.move_to(L,880); c.line_to(L+500,880); c.line_to(L+460,560); c.line_to(L+40,560); c.close_path(); fs(c,hx('D8DCE4'))
        c.new_path(); c.move_to(1250,720); c.line_to(1000,700); c.line_to(1000,900); c.close_path()
        g=cairo.LinearGradient(1250,720,700,720); g.add_color_stop_rgba(0,1,0.95,0.7,0.0); g.add_color_stop_rgba(1,1,0.95,0.7,0.0)
        rrect(c,L-40,880,580,24,8,hx('BFC5D1'))
        circle(c,L+250,720,26,ROSE,5)
        rrect(c,1380,780,110,120,18,CREAM); c.new_path(); c.arc(1495,840,30,-math.pi/2,math.pi/2); c.set_source_rgb(*INK); c.set_line_width(9); c.stroke()
        for i in range(2): c.new_path(); c.move_to(1410+i*40,760); c.curve_to(1400+i*40,730,1430+i*40,710,1415+i*40,680); c.set_source_rgba(1,1,1,0.6); c.set_line_width(5); c.stroke()
    return s,d,front
@scene
def garden():
    s,c=surf(); sky(c,SKY); cloud(c,320,200,60); cloud(c,1280,150,50)
    ground(c,620,SAGE,30)
    d=Duck(pose='waddle-1',x=0,y=300,size=950)
    def front(c):
        ground(c,940,GRN,25)
        rr=random.Random(8)
        for i in range(26):
            x=rr.uniform(0,W); y=rr.uniform(960,1180)
            if x<950 and y<1080: continue
            col=rr.choice([WHITE,BUT,ROSE,LIL]); r=rr.uniform(26,38)
            for j in range(6):
                a=j*math.pi/3; c.save(); c.translate(x+math.cos(a)*r*0.6,y+math.sin(a)*r*0.6); c.rotate(a); c.scale(1,0.6); c.new_path(); c.arc(0,0,r*0.55,0,2*math.pi); c.restore(); fs(c,col,5)
            circle(c,x,y,r*0.32,BUT if col!=BUT else PEACH,5)
        for i,(x,y) in enumerate([(1100,420),(1350,600),(1250,300),(1480,450)]):
            col=[ROSE,BLUE,LIL,BUT][i]
            for sx in (-1,1):
                c.new_path(); c.move_to(x,y); c.curve_to(x+sx*60,y-60,x+sx*75,y+5,x+sx*6,y+8); fs(c,col,5)
                c.new_path(); c.move_to(x,y+8); c.curve_to(x+sx*55,y+14,x+sx*42,y+60,x+sx*4,y+20); fs(c,col,5)
            rrect(c,x-5,y-26,10,54,5,INK,0)
        bow(c,d,ROSE) if False else None
    return s,d,front
@scene
def coquette():
    s,c=surf(); sky(c,hx('F8DDE0'))
    rr=random.Random(2)
    for i in range(14):
        x=rr.uniform(60,W-60); y=rr.uniform(60,700)
        if 100<x<850 and y>300: continue
        heart(c,x,y,rr.uniform(20,34),[ROSE,WHITE,ROSED][i%3],5)
    d=Duck(x=150,y=340,size=620)
    def front(c):
        bow(c,d,ROSE)
        rect(c,-20,920,W+40,300,WHITE); 
        for i in range(0,W,80): c.new_path(); c.arc(i+40,920,40,0,math.pi); c.set_source_rgb(*ROSE); c.fill()
        line(c,[(0,920),(W,920)])
        # a slice of strawberry cake
        x,y=1250,900
        poly(c,[(x-150,y),(x+150,y),(x+150,y-140),(x-150,y-60)],CREAM); line(c,[(x-150,y-35),(x+150,y-100)],ROSE,12)
        c.new_path(); c.move_to(x+40,y-150); c.curve_to(x+10,y-185,x+30,y-215,x+60,y-205); c.curve_to(x+90,y-215,x+110,y-185,x+80,y-150); c.close_path(); fs(c,RED,5)
        for (cx_,cy_) in [(900,860),(980,880)]:
            line(c,[(cx_,cy_-10),(cx_+40,cy_-90)],SAGED,6); circle(c,cx_,cy_,28,RED)
    return s,d,front
@scene
def dorm():
    s,c=surf(); sky(c,hx('E9E0F0'))
    string_lights(c,80,(BUT,ROSE,PEACH))
    for i,(x,y,col) in enumerate([(160,220,BLUE),(360,260,PEACH),(1180,230,SAGE),(1380,200,ROSE)]):
        c.save(); c.translate(x,y); c.rotate([-0.08,0.06,-0.04,0.07][i]); rect(c,-80,-100,160,210,col,6); circle(c,0,-10,34,CREAM,5); c.restore()
    d=Duck(pose='hoodie',x=520,y=250,size=700)
    def front(c):
        rect(c,-20,930,W+40,300,hx('C9B8DA')); line(c,[(0,930),(W,930)])
        # lava lamp
        x=1430; poly(c,[(x-60,930),(x+60,930),(x+40,860),(x-40,860)],INK,6)
        c.new_path(); c.move_to(x-38,860); c.curve_to(x-70,760,x-40,640,x-28,600); c.line_to(x+28,600); c.curve_to(x+40,640,x+70,760,x+38,860); c.close_path(); fs(c,BUT,7)
        for (dx,dy,r) in [(-10,800,26),(12,700,20),(-6,650,14)]: circle(c,x+dx,dy,r,ROSED,0)
        poly(c,[(x-28,600),(x+28,600),(x+16,560),(x-16,560)],INK,6)
        rrect(c,160,820,240,110,20,BLUE); circle(c,215,870,18,CREAM,4); circle(c,345,870,18,CREAM,4)
    return s,d,front
@scene
def rainy():
    s,c=surf(); sky(c,hx('C9D3DA'))
    for x in (200,700,1300): cloud(c,x,170,80,hx('E3E8EC'))
    rr=random.Random(6)
    for i in range(120):
        x=rr.uniform(0,W); y=rr.uniform(260,H); line(c,[(x,y),(x-10,y+34)],BLUED,4)
    d=Duck(x=250,y=460,size=620)
    def front(c):
        x,y=d.top; 
        line(c,[(x-d.k(110),y-d.k(60)),(x-d.k(110),y+d.k(330)),(x-d.k(140),y+d.k(360))],INK,10)
        c.new_path(); c.arc(x-d.k(110),y-d.k(30),d.k(290),math.pi,2*math.pi); c.close_path(); fs(c,BUT)
        for i in range(1,4): line(c,[(x-d.k(110),y-d.k(320)),(x-d.k(110)+d.k(-290+i*145),y-d.k(30))],INK,6)
        ground(c,1060,hx('9DA7B0'))
        for x0 in (300,1300): c.new_path(); c.save(); c.translate(x0,1100); c.scale(1,0.22); c.arc(0,0,140,0,2*math.pi); c.restore(); fs(c,hx('B7C4CE'),5)
    return s,d,front
@scene
def gaming():
    s,c=surf(); sky(c,hx('2E3445'))
    rrect(c,150,170,620,380,20,INK); rect(c,180,200,560,320,hx('6699A4'),0)
    for (x,y,col) in [(300,300,ROSE),(400,330,BUT),(560,280,SAGE),(640,420,LIL)]: rect(c,x,y,40,40,col,0)
    rect(c,180,470,560,50,SAGE,0)
    c.new_path(); c.move_to(770,360); c.line_to(1700,700); c.line_to(1700,0); c.close_path(); c.set_source_rgba(0.6,0.8,0.85,0.08); c.fill()
    d=Duck(x=760,y=320,size=700)
    def front(c):
        headphones(c,d,BLUE)
        rect(c,-20,940,W+40,300,hx('4A3F5C')); line(c,[(0,940),(W,940)])
        bx,by=d.beak; x,y=bx-40,by+210
        c.new_path(); c.move_to(x-120,y); c.curve_to(x-170,y+10,x-180,y+130,x-120,y+130); c.line_to(x+120,y+130); c.curve_to(x+180,y+130,x+170,y+10,x+120,y); c.close_path(); fs(c,hx('E7E2D8'))
        circle(c,x-90,y+55,16,INK,5); line(c,[(x-110,y+55),(x-70,y+55)],INK,5); line(c,[(x-90,y+35),(x-90,y+75)],INK,5)
        for (dx,dy,col) in [(80,40,ROSE),(110,65,BLUE),(50,65,BUT),(80,90,SAGE)]: circle(c,x+dx,y+dy,13,col,4)
    return s,d,front
@scene
def pizza():
    s,c=surf(); sky(c,hx('F6E6CF'))
    rect(c,140,160,480,360,SKY); line(c,[(380,160),(380,520)]); 
    c.new_path(); c.arc(1200,300,170,0,2*math.pi); fs(c,hx('E9D9C4'))
    c.new_path(); c.arc(1200,300,170,0,2*math.pi); c.set_source_rgb(*INK); c.set_line_width(7); c.stroke()
    d=Duck(x=0,y=300,size=920)
    def front(c):
        rect(c,-20,920,W+40,300,ROSE); 
        for i in range(0,W,70): rect(c,i,920,35,300,hx('F2C4C7'),0)
        line(c,[(0,920),(W,920)])
        # a pizza box open on the table, a slice in the duck's beak
        poly(c,[(980,900),(1520,900),(1460,780),(1040,780)],hx('E3C49A')); poly(c,[(1040,780),(1460,780),(1440,560),(1060,560)],hx('E3C49A'))
        c.new_path(); c.save(); c.translate(1250,850); c.scale(1,0.3); c.arc(0,0,190,0,2*math.pi); c.restore(); fs(c,ORANGE)
        c.new_path(); c.save(); c.translate(1250,850); c.scale(1,0.3); c.arc(0,0,160,0,2*math.pi); c.restore(); fs(c,BUT,0)
        for (dx,dy) in [(-70,-10),(20,10),(90,-15),(-20,-25)]: c.new_path(); c.save(); c.translate(1250+dx,850+dy); c.scale(1,0.4); c.arc(0,0,20,0,2*math.pi); c.restore(); fs(c,RED,4)
        bx,by=d.beak
        poly(c,[(bx-50,by-10),(bx+140,by+40),(bx+40,by+180)],BUT,7); line(c,[(bx-50,by-10),(bx+140,by+40)],ORANGE,18)
        circle(c,bx+50,by+60,14,RED,4); circle(c,bx+60,by+120,12,RED,4)
    return s,d,front
@scene
def hoops():
    s,c=surf(); sky(c,SKY); cloud(c,300,180,60)
    rect(c,1150,160,30,640,hx('9DA7B0')); rrect(c,1020,120,290,190,10,WHITE); rect(c,1110,180,110,80,None,6)
    c.new_path(); c.move_to(1110,300); c.line_to(1230,300); c.set_source_rgb(*ORANGE); c.set_line_width(10); c.stroke()
    for i in range(5): line(c,[(1115+i*28,305),(1130+i*20,390)],WHITE,4)
    ground(c,800,hx('E3B98F'))
    d=Duck(pose='waddle-2',x=350,y=420,size=620)
    def front(c):
        ground(c,1000,hx('E3B98F'))
        line(c,[(0,1000),(W,980)],WHITE,10); c.new_path(); c.arc(800,1200,300,math.pi,2*math.pi); c.set_source_rgb(1,1,1); c.set_line_width(10); c.stroke()
        bx,by=d.beak; x,y=bx+140,by-60
        circle(c,x,y,80,ORANGE); line(c,[(x-80,y),(x+80,y)]); line(c,[(x,y-80),(x,y+80)])
        c.new_path(); c.arc(x-110,y,70,-0.6,0.6); c.set_source_rgb(*INK); c.set_line_width(7); c.stroke()
        for i in range(3): line(c,[(x-150-i*30,y+40+i*20),(x-110-i*30,y+30+i*20)],INK,5)
    return s,d,front
@scene
def fall():
    s,c=surf(); sky(c,hx('F6E3CC')); circle(c,1300,240,90,PEACH)
    for i,x in enumerate((120,380,1180,1450)):
        circle(c,x,360,140,[ORANGE,RED,BUT,ORANGE][i]); rect(c,x-18,470,36,240,BRN)
    ground(c,680,hx('E3C49A'),30)
    d=Duck(x=420,y=300,size=960)
    def front(c):
        scarf(c,d,RED); beanie(c,d,ORANGE)
        ground(c,980,hx('D8B07E'),20)
        for (x,y,r) in [(250,1000,100),(420,1040,70),(1300,1010,110)]:
            c.new_path(); c.save(); c.translate(x,y); c.scale(1.25,1); c.arc(0,0,r,0,2*math.pi); c.restore(); fs(c,ORANGE)
            for k in (-0.45,0.45): c.new_path(); c.save(); c.translate(x,y); c.scale(1.25,1); c.arc(0,0,r,math.pi/2-k*1.0,math.pi/2-k*1.0); c.restore()
            line(c,[(x,y-r),(x,y+r*0.95)],hx('C98450'),5)
            rrect(c,x-10,y-r-30,20,40,6,SAGED,5)
        rr=random.Random(4)
        for i in range(14):
            x=rr.uniform(0,W); y=rr.uniform(150,950)
            if 450<x<1400 and y>380: continue
            c.save(); c.translate(x,y); c.rotate(rr.uniform(0,6)); c.new_path(); c.move_to(0,-22); c.curve_to(18,-8,14,14,0,22); c.curve_to(-14,14,-18,-8,0,-22); c.restore(); fs(c,rr.choice([ORANGE,RED,BUT]),4)
    return s,d,front

def surf_(): pass
def render(name):
    s,d,front=S[name]()
    bg=Image.frombuffer('RGBA',(W,H),bytes(s.get_data()),'raw','BGRA',0,1).copy()
    duck=Image.open(f'{APP}/duck/{d.pose}.png').convert('RGBA').resize((int(d.size),int(d.size)),Image.LANCZOS)
    bg.alpha_composite(duck,(int(d.x),int(d.y)))
    fsurf,fc=globals()['surf_draw']()
    front(fc)
    fg=Image.frombuffer('RGBA',(W,H),bytes(fsurf.get_data()),'raw','BGRA',0,1).copy()
    # cairo gives premultiplied alpha; undo it so soft edges stay clean
    a=np.array(fg).astype(np.float32); al=a[:,:,3:4]/255.0; a[:,:,:3]=np.where(al>0,a[:,:,:3]/np.maximum(al,1e-6),0); fg=Image.fromarray(np.clip(a,0,255).astype(np.uint8))
    bg.alpha_composite(fg)
    if name in FLIP: bg=bg.transpose(Image.FLIP_LEFT_RIGHT)
    img=np.array(bg.convert('RGB')).astype(np.int16)+np.random.default_rng(1).normal(0,4.5,(H,W,1)).astype(np.int16)
    return Image.fromarray(np.clip(img,0,255).astype(np.uint8))
def surf_draw():
    s=cairo.ImageSurface(cairo.FORMAT_ARGB32,W,H); c=cairo.Context(s); c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_line_join(cairo.LINE_JOIN_ROUND); return s,c
if __name__=='__main__':
    names=sys.argv[1:] or list(S)
    for n in names: render(n).save(f'/tmp/ban2/out/{n}.jpg',quality=86)
    print(len(names))

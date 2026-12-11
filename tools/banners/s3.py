from base import *

@scene('waves','beach person',flip=True)
def beachsurf():
    s,c=surf()
    g=cairo.LinearGradient(0,0,0,640); g.add_color_stop_rgb(0,*hx('F49A8A')); g.add_color_stop_rgb(0.6,*hx('F8C49A')); g.add_color_stop_rgb(1,*hx('FCE2B4')); c.set_source(g); c.paint()
    c.new_path(); c.arc(1150,620,150,math.pi,2*math.pi); c.close_path(); fs(c,hx('FDE3A0'),0); glowdot(c,1150,600,500,hx('FDE3A0'),0.45)
    rect(c,-20,620,W+40,300,hx('7FB3C2'),6)
    for i in range(10): line(c,[(1150-200+i*40,650+i*22),(1150-120+i*24,650+i*22)],hx('FDE9B8'),6)
    for y,col in ((700,hx('95C2CE')),(780,hx('A9CFD8'))):
        c.new_path(); c.move_to(0,y)
        for x in range(0,W+160,160): c.curve_to(x+40,y-24,x+120,y-24,x+160,y)
        c.line_to(W,H); c.line_to(0,H); c.close_path(); fs(c,col,5)
    poly(c,[(0,860),(W,820),(W,H),(0,H)],hx('F2D6A8'))
    # a palm tree
    c.new_path(); c.move_to(1480,1000); c.curve_to(1460,700,1400,500,1380,300); c.set_source_rgb(*INK); c.set_line_width(40); c.stroke()
    c.new_path(); c.move_to(1480,1000); c.curve_to(1460,700,1400,500,1380,300); c.set_source_rgb(*hx('A0785A')); c.set_line_width(28); c.stroke()
    for a in (-2.8,-2.2,-1.5,-0.9,-0.3):
        c.save(); c.translate(1380,300); c.rotate(a); c.new_path(); c.move_to(0,0); c.curve_to(80,-60,200,-40,260,40); c.curve_to(180,0,90,10,0,0); c.restore(); fs(c,hx('6F9E6B'),6)
    d=Duck(x=180,y=330,size=680)
    def front(c):
        # surfboard tucked under the wing
        bx,by=d.beak
        c.save(); c.translate(bx+120,by+300); c.rotate(-0.35); c.new_path(); c.save(); c.scale(1,0.24); c.arc(0,0,360,0,2*math.pi); c.restore(); fs(c,ROSE); line(c,[(-340,0),(340,0)],CREAM,10); c.restore()
        wing(c,bx+10,by+290,0.8,0.3)
        # sunglasses pushed up on the head, a shell, a towel
        x,y=d.top; rrect(c,x-60,y+20,60,36,14,INK,0); rrect(c,x+20,y+20,60,36,14,INK,0); line(c,[(x,y+36),(x+20,y+36)],INK,8)
        rect(c,900,1000,360,120,BUT,6);
        for k in range(4): rect(c,900+k*90,1000,45,120,hx('F7A9A8'),0)
        rect(c,900,1000,360,120,None,6)
        c.new_path(); c.move_to(1320,1060); c.curve_to(1300,1000,1380,990,1390,1060); c.close_path(); fs(c,PEACH,5)
    return s,d,front,((1.0,0.88,0.82),[(1150,600,1100,(1.0,0.7,0.5),0.5)])

@scene('concert','concert girlie')
def concert():
    s,c=surf(); sky(c,hx('221C33'))
    # stage, screens, beams
    rect(c,300,180,1000,420,hx('2E2645'),6)
    rrect(c,560,220,480,280,10,hx('5B4A8A'));
    for i in range(5): circle(c,800+(i-2)*70,360,24,[ROSE,BUT,BLUE,MINT,LIL][i],0)
    for i,(x,col) in enumerate([(150,ROSE),(500,BLUE),(1100,BUT),(1450,LIL)]):
        c.new_path(); c.move_to(x,0); c.line_to(x-300+i*120,1000); c.line_to(x+200+i*80,1000); c.close_path(); c.set_source_rgba(*col,0.2); c.fill()
        circle(c,x,30,30,col,5)
    rect(c,-20,600,W+40,40,hx('3B3256'),6)
    d=Duck(x=560,y=520,size=520)
    def front(c):
        # crowd in front, phones and lights up
        rr=random.Random(4)
        for row,(y,col) in enumerate([(980,hx('2A2240')),(1080,hx('1C172C'))]):
            for i in range(14):
                x=i*125-30+(row*60)+rr.uniform(-20,20); yy=y+rr.uniform(-25,25)
                if row==0 and 560<x<900: continue
                circle(c,x,yy-80,48,col,0); rrect(c,x-62,yy-40,124,400,50,col,0)
                if rr.random()<0.5:
                    ax=x+rr.choice([-40,40]); line(c,[(ax,yy-30),(ax+rr.uniform(-20,20),yy-190)],col,26)
                    px,py=ax+rr.uniform(-20,20),yy-210; glowdot(c,px,py,60,(1,0.97,0.85),0.45); rrect(c,px-14,py-22,28,44,6,(1,0.97,0.85),0)
        bx,by=d.beak
        # the duck's phone up, flashlight on
        px,py=bx+60,by-170
        glowdot(c,px+45,py+20,220,(1,0.97,0.85),0.45)
        rrect(c,px,py,90,160,16,INK); rrect(c,px+10,py+14,70,120,8,hx('C9B8DA'),0); star(c,px+45,py+74,20,BUT,0)
        wing(c,px+20,py+200,0.7,-1.3)
        rr2=random.Random(9)
        for i in range(30):
            x=rr2.uniform(0,W); y=rr2.uniform(0,800); c.save(); c.translate(x,y); c.rotate(rr2.uniform(0,3)); rect(c,-8,-5,16,10,rr2.choice([ROSE,BUT,BLUE,MINT,LIL]),0); c.restore()
    return s,d,front,((0.6,0.55,0.75),[(800,350,700,(0.9,0.6,1.0),0.5),(200,500,600,(1.0,0.5,0.7),0.35),(1400,500,600,(0.5,0.7,1.0),0.35)])

@scene('butterflies','cottagecore')
def garden():
    s,c=surf()
    g=cairo.LinearGradient(0,0,0,700); g.add_color_stop_rgb(0,*hx('CFE5EA')); g.add_color_stop_rgb(1,*hx('F7E9C8')); c.set_source(g); c.paint()
    cloud(c,280,180,55); cloud(c,1300,140,45)
    # a little cottage on the hill
    ground(c,600,hx('B5CFA0'),40)
    rect(c,1150,400,260,200,CREAM); poly(c,[(1120,410),(1280,280),(1440,410)],hx('C2737B')); rect(c,1250,480,60,120,hx('A97F5C'),6); rect(c,1180,440,50,50,SKY,5); rect(c,1340,440,50,50,SKY,5)
    rect(c,1340,300,40,80,hx('A97F5C'),6)
    for k in range(3): c.new_path(); c.move_to(1360,290-k*30); c.curve_to(1340,270-k*30,1380,250-k*30,1360,230-k*30); c.set_source_rgba(1,1,1,0.6); c.set_line_width(6); c.stroke()
    d=Duck(pose='waddle-2',x=330,y=360,size=640)
    def front(c):
        # flower crown
        x,y=d.top
        for i in range(7):
            a=math.pi*(1.05+i*0.15); fx,fy=x+d.k(100)*math.cos(a),y+d.k(48)+d.k(40)*math.sin(a)
            for j in range(5):
                b=j*2*math.pi/5; circle(c,fx+math.cos(b)*14,fy+math.sin(b)*14,11,[WHITE,ROSE,BUT,LIL][i%4],4)
            circle(c,fx,fy,8,BUT if i%4 else PEACH,3)
        # a wildflower meadow
        ground(c,930,hx('9CC08B'),25)
        rr=random.Random(8)
        for i in range(70):
            fx=rr.uniform(0,W); fy=rr.uniform(940,1200)
            line(c,[(fx,fy),(fx,fy+40)],GRN,4)
            col=rr.choice([WHITE,BUT,ROSE,LIL,PEACH]); r=rr.uniform(14,24)
            for j in range(5): b=j*2*math.pi/5; circle(c,fx+math.cos(b)*r*0.6,fy+math.sin(b)*r*0.6,r*0.42,col,3)
            circle(c,fx,fy,r*0.28,BUT if col!=BUT else PEACH,3)
        bx,by=d.beak
        # a woven basket of picked flowers
        kx,ky=bx+40,by+200
        for k,col in enumerate([ROSE,BUT,WHITE,LIL,PEACH]):
            line(c,[(kx+60+k*30,ky+10),(kx+40+k*40,ky-70-k%2*20)],GRN,5); circle(c,kx+40+k*40,ky-76-k%2*20,18,col,4)
        rrect(c,kx,ky,240,130,30,hx('D4A574')); c.new_path(); c.arc(kx+120,ky,110,math.pi,2*math.pi); c.set_source_rgb(*INK); c.set_line_width(9); c.stroke()
        for k in range(1,3): line(c,[(kx+10,ky+k*42),(kx+230,ky+k*42)],hx('B5865A'),5)
        wing(c,kx-20,ky+60,0.7,-0.3)
        for i,(x,y) in enumerate([(1050,420),(1420,700),(220,380),(900,250)]):
            col=[ROSE,BLUE,LIL,BUT][i]
            for sx in (-1,1):
                c.new_path(); c.move_to(x,y); c.curve_to(x+sx*60,y-60,x+sx*75,y+5,x+sx*6,y+8); fs(c,col,5)
                c.new_path(); c.move_to(x,y+8); c.curve_to(x+sx*55,y+14,x+sx*42,y+60,x+sx*4,y+20); fs(c,col,5)
            rrect(c,x-5,y-26,10,54,5,INK,0)
    return s,d,front,((1.0,0.96,0.88),[(1400,100,1200,(1.0,0.85,0.6),0.35)])

@scene('bows','coquette')
def coquette():
    s,c=surf(); sky(c,hx('F6D9DC'))
    # striped wallpaper, a vanity mirror ringed with bulbs
    for x in range(0,W,80): rect(c,x,0,40,H,hx('F9E4E6'),0)
    mx,my,mw,mh=880,250,500,520
    rrect(c,mx,my,mw,mh,120,hx('F2C4C7'),8); rrect(c,mx+40,my+40,mw-80,mh-80,90,hx('E9F1F2'),6)
    c.new_path(); c.move_to(mx+90,my+120); c.line_to(mx+170,my+60); c.set_source_rgba(1,1,1,0.9); c.set_line_width(14); c.stroke()
    for i in range(10):
        a=math.pi*(1.0+i/9)
        bx_,by_=mx+mw/2+(mw/2+4)*math.cos(a)*0.98,my+mh/2+(mh/2+4)*math.sin(a)*0.98
        glowdot(c,bx_,by_,60,(1,0.95,0.8),0.5); circle(c,bx_,by_,16,(1,0.97,0.86),4)
    for k in range(5): heart(c,[120,300,500,180,640][k],[200,140,260,420,380][k],22,[ROSE,WHITE,ROSED][k%3],5)
    d=Duck(x=260,y=360,size=620)
    def front(c):
        bow(c,d,ROSE)
        # vanity table: perfume, lipstick, cake with a candle, pearls
        rect(c,-20,900,W+40,320,WHITE)
        for i in range(0,W,80): c.new_path(); c.arc(i+40,900,40,0,math.pi); c.set_source_rgb(*ROSE); c.fill()
        line(c,[(0,900),(W,900)])
        x,y=1180,890
        poly(c,[(x-140,y),(x+140,y),(x+140,y-120),(x-140,y-50)],CREAM); line(c,[(x-140,y-30),(x+140,y-90)],ROSE,12)
        rect(c,x+40,y-200,14,70,(0.95,0.95,0.9),4); glowdot(c,x+47,y-215,70,GOLD,0.6)
        c.new_path(); c.move_to(x+47,y-200); c.curve_to(x+30,y-220,x+44,y-240,x+47,y-252); c.curve_to(x+52,y-240,x+64,y-220,x+47,y-200); fs(c,GOLD,4)
        rrect(c,1380,780,90,110,18,hx('F7D0DA')); rrect(c,1400,740,50,44,8,hx('E8B860'))
        heart(c,1425,830,18,ROSE,4)
        rrect(c,940,820,30,70,8,INK); rrect(c,943,780,24,44,8,RED)
        for k in range(9): circle(c,700+k*26,880-abs(k-4)*6,13,WHITE,4)
        bx,by=d.beak
        # holding a little hand mirror
        hx_,hy_=bx+40,by+130
        line(c,[(hx_,hy_+60),(hx_+10,hy_+170)],hx('F2C4C7'),18); circle(c,hx_,hy_,60,hx('F2C4C7'),7); circle(c,hx_,hy_,42,hx('E9F1F2'),5)
        wing(c,hx_-40,hy_+170,0.7,-0.6)
    return s,d,front,((1.0,0.93,0.94),[(1140,390,800,(1.0,0.9,0.8),0.35),(1227,690,250,GOLD,0.5)])

@scene('lava','dorm vibes')
def dorm():
    s,c=surf(); sky(c,hx('3A2E52'))
    # LED strip along the ceiling, posters, a tapestry, fairy lights
    rect(c,-20,30,W+40,16,hx('D98CF0'),0)
    rrect(c,80,120,330,420,10,hx('4E3F6B'))
    for i in range(5): c.new_path(); c.arc(245,330,40+i*30,0,2*math.pi); c.set_source_rgba(*[ROSE,BUT,MINT,BLUE,LIL][i],0.8); c.set_line_width(14); c.stroke()
    for i,(x,y,col) in enumerate([(1180,140,ROSE),(1380,180,BLUE)]):
        c.save(); c.translate(x+80,y+100); c.rotate([-0.06,0.07][i]); rect(c,-80,-100,160,210,col,6); star(c,0,-10,40,CREAM,5); c.restore()
    bulbs(c,sag(450,1150,150,80),(GOLD,PEACH,ROSE))
    d=Duck(pose='hoodie',x=520,y=300,size=640)
    def front(c):
        # lofted bed edge with a duvet, a phone in the wing, lava lamp and a plushie
        rect(c,-20,900,W+40,320,hx('6B5A8C'));
        blanket(c,-20,1620,880,col=hx('8C7AB8'),col2=hx('A595CC'),plaid=False)
        rrect(c,120,780,280,160,60,hx('E9D9F2'))
        bx,by=d.beak
        px,py=bx+30,by+120
        glowdot(c,px+40,py-10,200,(0.7,0.85,1.0),0.4)
        rrect(c,px,py,80,140,14,INK); rrect(c,px+8,py+12,64,110,8,hx('BFE3F2'),0)
        wing(c,px-30,py+150,0.7,-1.0)
        x=1400; poly(c,[(x-60,900),(x+60,900),(x+40,840),(x-40,840)],INK,6)
        c.new_path(); c.move_to(x-38,840); c.curve_to(x-70,740,x-40,620,x-28,580); c.line_to(x+28,580); c.curve_to(x+40,620,x+70,740,x+38,840); c.close_path(); fs(c,hx('F7B267'),7)
        for (dx,dy,r) in [(-10,780,26),(12,680,20),(-6,630,14)]: circle(c,x+dx,dy,r,hx('E8556F'),0)
        poly(c,[(x-28,580),(x+28,580),(x+16,540),(x-16,540)],INK,6)
        circle(c,260,760,56,PEACH); circle(c,220,710,18,PEACH); circle(c,300,710,18,PEACH); circle(c,245,752,5,INK,0); circle(c,275,752,5,INK,0)
    return s,d,front,((0.55,0.45,0.72),[(800,40,700,(0.85,0.5,1.0),0.6),(1400,700,500,(1.0,0.6,0.4),0.7),(800,170,500,(1.0,0.8,0.5),0.3)])

@scene('rainy','rainy day')
def rainy():
    s,c=surf(); sky(c,hx('8E7F78'))
    # big rainy window
    def view(c):
        sky(c,hx('9FB0BC'))
        for x in range(0,1100,170): rect(c,x,260-(x//170%3)*50,150,500,hx('8597A5'),5)
        rr=random.Random(6)
        for i in range(160): x=rr.uniform(0,1100); y=rr.uniform(0,700); line(c,[(x,y),(x-8,y+30)],(0.85,0.9,0.95),3)
        for i in range(30):
            x=rr.uniform(0,1100); y=rr.uniform(0,700); c.new_path(); c.save(); c.translate(x,y); c.scale(0.7,1); c.arc(0,0,9,0,2*math.pi); c.restore(); c.set_source_rgba(1,1,1,0.5); c.fill()
    window(c,250,90,1100,640,view,frame=hx('EADBC8'))
    d=Duck(x=420,y=380,size=580)
    def front(c):
        # window seat cushions, a blanket, tea, a candle, a cat? (a sleeping cat loaf)
        rect(c,-20,880,W+40,340,hx('B8957A')); rrect(c,180,840,1240,90,30,hx('E9C9B0'))
        blanket(c,380,1000,860,col=hx('A9C3D9'),col2=hx('C9DAE8'))
        bx,by=d.beak
        mug(c,bx-30,by+140,1.0,hx('F2C4C7'),True,drink=TEA); wing(c,bx-80,by+230,0.75,-0.3)
        rect(c,1180,760,50,90,(0.97,0.95,0.88),5); glowdot(c,1205,735,110,GOLD,0.6)
        c.new_path(); c.move_to(1205,760); c.curve_to(1190,740,1200,720,1205,705); c.curve_to(1212,720,1220,740,1205,760); fs(c,GOLD,4)
        c.new_path(); c.save(); c.translate(1340,820); c.scale(1.5,1); c.arc(0,0,60,math.pi,2*math.pi); c.restore(); c.close_path(); fs(c,hx('E9A066'))
        poly(c,[(1280,780),(1296,740),(1312,780)],hx('E9A066'),5); poly(c,[(1330,770),(1346,730),(1362,770)],hx('E9A066'),5)
        line(c,[(1290,800),(1305,805)],INK,4); line(c,[(1325,800),(1340,805)],INK,4)
        for k in range(3): book_closed(c,1000,830-k*34,200-k*20,32,[hx('6E7F5E'),hx('9C5B5F'),hx('4E5D6E')][k])
    return s,d,front,((0.7,0.72,0.8),[(1205,730,600,(1.0,0.75,0.45),0.7),(800,400,900,(0.75,0.85,1.0),0.25)])

@scene('gaming','gamer')
def gaming():
    s,c=surf(); sky(c,hx('1E2130'))
    # RGB shelves, posters, a big monitor glowing
    for y,col in ((200,hx('E26A9A')),(420,hx('5B8BD9'))): rect(c,1150,y,420,16,col,0)
    for i,x in enumerate((1180,1260,1340,1440)): rrect(c,x,130,50,70,10,[MINT,ROSE,BUT,LIL][i])
    for i,x in enumerate((1190,1300,1420)): rect(c,x,330,80,90,[BLUE,PEACH,SAGE][i],5)
    rrect(c,120,150,640,400,20,INK); rect(c,148,176,584,348,hx('6B8FD9'),0)
    for i,(x,y,col) in enumerate([(220,300,ROSE),(330,380,BUT),(520,260,MINT),(620,420,LIL),(400,240,WHITE)]): rect(c,x,y,44,44,col,0)
    rect(c,148,460,584,64,hx('7AC9A8'),0); rect(c,400,550,80,80,INK,0)
    d=Duck(x=700,y=330,size=640)
    def front(c):
        headphones(c,d,hx('9AB8E8'))
        # glowing desk edge, controller, energy drink, snacks
        rect(c,-20,900,W+40,320,hx('2C2F40')); rect(c,-20,900,W+40,14,hx('E26A9A'),0); rect(c,-20,914,W+40,10,hx('5B8BD9'),0)
        bx,by=d.beak; x,y=bx-80,by+190
        c.new_path(); c.move_to(x-120,y); c.curve_to(x-170,y+10,x-180,y+130,x-120,y+130); c.line_to(x+120,y+130); c.curve_to(x+180,y+130,x+170,y+10,x+120,y); c.close_path(); fs(c,hx('E7E2D8'))
        circle(c,x-90,y+55,16,INK,5); line(c,[(x-110,y+55),(x-70,y+55)],INK,5); line(c,[(x-90,y+35),(x-90,y+75)],INK,5)
        for (dx,dy,col) in [(80,40,ROSE),(110,65,BLUE),(50,65,BUT),(80,90,MINT)]: circle(c,x+dx,y+dy,13,col,4)
        wing(c,x-150,y+110,0.7,-0.2); wing(c,x+150,y+115,0.7,math.pi+0.2)
        rrect(c,1450,760,70,140,14,hx('7AC9A8')); rect(c,1450,800,70,50,hx('E26A9A'),5)
        c.new_path(); c.move_to(1250,900); c.line_to(1270,780); c.line_to(1390,780); c.line_to(1410,900); c.close_path(); fs(c,hx('E9A066'))
    return s,d,front,((0.42,0.45,0.6),[(440,350,900,(0.55,0.7,1.0),0.75),(800,910,700,(1.0,0.45,0.75),0.4),(1360,300,500,(0.7,0.5,1.0),0.35)])

@scene('pizza','movie night')
def pizza():
    s,c=surf(); sky(c,hx('3B3448'))
    # a TV glowing with a movie, fairy lights, a couch back
    rrect(c,980,160,560,340,16,INK); rect(c,1004,184,512,292,hx('8FB9E0'),0)
    c.new_path(); c.arc(1260,400,110,math.pi,2*math.pi); fs(c,hx('F2B57A'),0); rect(c,1004,400,512,76,hx('5E7EA8'),0)
    for k in range(3): cloud(c,1100+k*160,250+k*20,22,WHITE,0)
    rect(c,1180,500,160,20,INK,0)
    bulbs(c,sag(-20,900,90,90),(GOLD,PEACH))
    rrect(c,-40,560,1100,500,120,hx('C9897F'),8)
    for x in (180,520,860): rrect(c,x-140,600,280,240,60,hx('D89E93'),6)
    d=Duck(x=260,y=330,size=640)
    def front(c):
        # couch seat with a throw, coffee table with the open pizza box, soda
        rrect(c,-60,880,1160,360,60,hx('B9786F'))
        blanket(c,-20,520,860,col=hx('E9C48C'),col2=hx('F2D9B0'))
        rect(c,900,960,700,30,hx('8A6A55'),6)
        poly(c,[(980,960),(1440,960),(1400,880),(1020,880)],hx('E3C49A')); poly(c,[(1020,880),(1400,880),(1380,700),(1040,700)],hx('E3C49A'))
        c.new_path(); c.save(); c.translate(1210,925); c.scale(1,0.22); c.arc(0,0,170,0,2*math.pi); c.restore(); fs(c,ORANGE)
        c.new_path(); c.save(); c.translate(1210,925); c.scale(1,0.22); c.arc(0,0,140,0,2*math.pi); c.restore(); fs(c,BUT,0)
        for (dx,dy) in [(-70,-8),(20,8),(90,-12),(-20,-18)]: c.new_path(); c.save(); c.translate(1210+dx,925+dy); c.scale(1,0.4); c.arc(0,0,18,0,2*math.pi); c.restore(); fs(c,RED,4)
        rrect(c,1480,860,70,100,12,hx('D9707A')); line(c,[(1515,860),(1530,800)],WHITE,6)
        bx,by=d.beak
        poly(c,[(bx-40,by-10),(bx+150,by+40),(bx+50,by+190)],BUT,7); line(c,[(bx-40,by-10),(bx+150,by+40)],ORANGE,18)
        circle(c,bx+60,by+60,14,RED,4); circle(c,bx+70,by+125,12,RED,4)
        c.new_path(); c.move_to(bx+90,by+150); c.curve_to(bx+95,by+180,bx+85,by+200,bx+92,by+220); c.set_source_rgb(*BUT); c.set_line_width(8); c.stroke()
        wing(c,bx+30,by+210,0.75,-1.1)
    return s,d,front,((0.55,0.52,0.65),[(1260,330,900,(0.6,0.8,1.0),0.55),(450,120,600,(1.0,0.8,0.5),0.4)])

@scene('hoops','hooper')
def hoops():
    s,c=surf()
    g=cairo.LinearGradient(0,0,0,700); g.add_color_stop_rgb(0,*hx('F2A07A')); g.add_color_stop_rgb(1,*hx('F8D6A6')); c.set_source(g); c.paint()
    circle(c,400,560,110,hx('FDE3A0'),0); glowdot(c,400,560,450,hx('FDE3A0'),0.4)
    skyline(c,640,(hx('C98A8A'),hx('B97A84'),hx('D29A92')),hx('FBE3B0'),5,90,260)
    # chain-link fence
    rect(c,-20,560,W+40,8,INK,0)
    for x in range(-40,W+40,40): line(c,[(x,560),(x+80,760)],(0.3,0.25,0.25),2); line(c,[(x+80,560),(x,760)],(0.3,0.25,0.25),2)
    rect(c,-20,640,W+40,800,hx('C9805E'))
    # the hoop
    rect(c,1230,180,28,560,hx('6B6F7A')); rrect(c,1100,120,300,190,10,WHITE); rect(c,1190,190,120,80,None,6)
    c.new_path(); c.move_to(1190,310); c.line_to(1310,310); c.set_source_rgb(*ORANGE); c.set_line_width(10); c.stroke()
    for i in range(6): line(c,[(1192+i*24,312),(1205+i*18,400)],(0.6,0.6,0.65),4)
    d=Duck(pose='waddle-2',x=380,y=380,size=620)
    def front(c):
        rect(c,-20,980,W+40,240,hx('C9805E')); line(c,[(0,990),(W,980)],WHITE,10)
        c.new_path(); c.arc(1240,1300,420,math.pi,2*math.pi); c.set_source_rgb(1,1,1); c.set_line_width(10); c.stroke()
        bx,by=d.beak; x,y=bx+150,by+40
        circle(c,x,y,78,ORANGE); line(c,[(x-78,y),(x+78,y)]); line(c,[(x,y-78),(x,y+78)])
        c.new_path(); c.arc(x-110,y,70,-0.6,0.6); c.set_source_rgb(*INK); c.set_line_width(7); c.stroke()
        wing(c,x-80,y+90,0.75,-0.7)
        rrect(c,160,920,70,90,10,hx('7AB8D8'));
        for k in range(3): line(c,[(x+100+k*16,y-90),(x+130+k*16,y-130)],INK,5)
    return s,d,front,((1.0,0.88,0.8),[(400,560,1100,(1.0,0.7,0.45),0.5)])

@scene('fall','pumpkin spice',flip=True)
def fall():
    s,c=surf()
    g=cairo.LinearGradient(0,0,0,700); g.add_color_stop_rgb(0,*hx('F4C49A')); g.add_color_stop_rgb(1,*hx('F8E2C0')); c.set_source(g); c.paint()
    circle(c,1350,300,90,hx('FDE3A0'),0)
    for i,x in enumerate((60,320,1180,1460)):
        circle(c,x,380,160,[ORANGE,RED,BUT,ORANGE][i]); circle(c,x+70,290,110,[RED,BUT,ORANGE,RED][i]); rect(c,x-18,480,36,260,BRN)
    ground(c,700,hx('E3C49A'),30)
    # hay bales and a scarecrow-y fence
    for x in (1000,1250): rrect(c,x,700,220,120,20,hx('E8C870')); line(c,[(x+20,735),(x+200,735)],hx('C9A850'),5); line(c,[(x+20,785),(x+200,785)],hx('C9A850'),5)
    d=Duck(x=260,y=320,size=680)
    def front(c):
        scarf(c,d,RED); beanie(c,d,ORANGE)
        ground(c,1000,hx('D8B07E'),20)
        # a big leaf pile and pumpkins
        rr=random.Random(4)
        for i in range(160):
            x=rr.uniform(700,1600); y=rr.uniform(960,1200)
            c.save(); c.translate(x,y); c.rotate(rr.uniform(0,6)); c.new_path(); c.move_to(0,-22); c.curve_to(18,-8,14,14,0,22); c.curve_to(-14,14,-18,-8,0,-22); c.restore(); fs(c,rr.choice([ORANGE,RED,BUT,hx('C98450')]),4)
        for (x,y,r) in [(120,1030,90),(1350,1000,110)]:
            c.new_path(); c.save(); c.translate(x,y); c.scale(1.25,1); c.arc(0,0,r,0,2*math.pi); c.restore(); fs(c,ORANGE)
            line(c,[(x,y-r),(x,y+r*0.95)],hx('C98450'),5); rrect(c,x-10,y-r-30,20,40,6,SAGED,5)
        bx,by=d.beak
        # pumpkin spice latte cup
        x0=bx-20; poly(c,[(x0,by+130),(x0+120,by+130),(x0+105,by+300),(x0+15,by+300)],WHITE)
        rrect(c,x0-8,by+112,136,26,10,hx('8A6450')); rect(c,x0+10,by+190,100,50,hx('E9A066'),5)
        line(c,[(x0+60,by+80),(x0+60,by+112)],INK,6)
        for k in range(3): c.new_path(); c.move_to(x0+30+k*30,by+100); c.curve_to(x0+20+k*30,by+70,x0+50+k*30,by+50,x0+35+k*30,by+20); c.set_source_rgba(1,1,1,0.6); c.set_line_width(5); c.stroke()
        wing(c,x0-40,by+250,0.75,-0.3)
        for i in range(16):
            x=rr.uniform(0,W); y=rr.uniform(120,900)
            if 200<x<1100 and y>300: continue
            c.save(); c.translate(x,y); c.rotate(rr.uniform(0,6)); c.new_path(); c.move_to(0,-22); c.curve_to(18,-8,14,14,0,22); c.curve_to(-14,14,-18,-8,0,-22); c.restore(); fs(c,rr.choice([ORANGE,RED,BUT]),4)
    return s,d,front,((1.0,0.9,0.82),[(1350,300,1100,(1.0,0.72,0.45),0.45)])

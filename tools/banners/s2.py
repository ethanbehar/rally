from base import *

@scene('matcha','matcha café')
def cafe():
    s,c=surf(); sky(c,hx('EADBC8'))
    # a big café window with the street outside in morning sun
    def view(c):
        sky(c,hx('CFE6EC')); cloud(c,300,140,50);
        for i,x in enumerate(range(40,900,170)): rect(c,x,240-(i%3)*40,150,400,[hx('E9C9B0'),hx('D8B8A6'),hx('EAD9B8')][i%3],5)
        for x in (150,520,800): circle(c,x,330,90,SAGE); rect(c,x-10,380,20,120,BRN,5)
        rect(c,0,470,900,100,hx('C9C3B8'),5)
    window(c,80,120,860,500,view,frame=hx('6E5444'),panes=False,sill=False)
    line(c,[(510,120),(510,620)],hx('6E5444'),16); rect(c,80,120,860,500,None,7)
    # hanging plants and pendant lamps
    for x in (300,760):
        line(c,[(x,0),(x,150)],INK,4); rrect(c,x-40,150,80,60,12,ROSE)
        for k in range(5): c.new_path(); c.move_to(x-30+k*15,200); c.curve_to(x-40+k*15,260,x-20+k*15,300,x-30+k*15,340+k*10); c.set_source_rgb(*GRN); c.set_line_width(9); c.stroke()
    for x in (1150,1420):
        line(c,[(x,0),(x,170)],INK,4); c.new_path(); c.arc(x,230,62,math.pi,2*math.pi); c.close_path(); fs(c,hx('2F3A33')); circle(c,x,236,14,GOLD,4)
    # menu board
    rrect(c,1060,330,440,280,14,hx('3D3A35'))
    for i,y in enumerate((390,450,510,560)): line(c,[(1100,y),(1100+[200,160,240,140][i],y)],CREAM,8); line(c,[(1400,y),(1460,y)],CREAM,8)
    d=Duck(x=470,y=330,size=640)
    def front(c):
        # window-seat counter
        rect(c,-20,880,W+40,340,hx('B58660')); rect(c,-20,880,W+40,32,hx('C99A72'),6)
        bx,by=d.beak
        x0=bx-60
        # iced matcha: glass, ice, milk swirl, straw to the beak
        poly(c,[(x0,640),(x0+130,640),(x0+115,880),(x0+15,880)],(0.93,0.97,0.95))
        c.save(); c.new_path(); c.move_to(x0+3,700); c.line_to(x0+127,700); c.line_to(x0+115,880); c.line_to(x0+15,880); c.close_path(); c.clip()
        rect(c,x0,700,130,180,hx('A8CF8E'),0); rect(c,x0,700,130,50,hx('F2F0E2'),0)
        for (dx,dy) in [(30,770),(80,800),(55,830)]: rrect(c,x0+dx-18,dy-18,36,36,8,(0.95,0.99,1.0),4)
        c.restore(); poly(c,[(x0,640),(x0+130,640),(x0+115,880),(x0+15,880)],None)
        line(c,[(x0+75,650),(bx-10,by+2)],INK,16); line(c,[(x0+75,650),(bx-10,by+2)],MINT,9)
        wing(c,x0-40,780,0.75,0.15)
        # open journal + croissant + a little vase
        c.save(); c.translate(1150,840); c.rotate(-0.08); rect(c,-150,-40,150,90,CREAM,6); rect(c,0,-40,150,90,CREAM,6)
        for k in range(4): line(c,[(-130,-20+k*18),(-20,-20+k*18)],INK,3); line(c,[(20,-20+k*18),(120,-20+k*18)],INK,3)
        c.restore()
        c.new_path(); c.save(); c.translate(1420,880); c.scale(1,0.25); c.arc(0,0,120,0,2*math.pi); c.restore(); fs(c,WHITE)
        c.new_path(); c.move_to(1330,862); c.curve_to(1350,800,1490,800,1510,862); c.curve_to(1460,842,1380,842,1330,862); fs(c,hx('E2A458'))
        for k in (-40,0,40): line(c,[(1420+k,815),(1420+k*1.2,855)],hx('B97835'),5)
        rrect(c,300,780,60,100,20,hx('A9CBD3'));
        for k,col in enumerate([ROSE,BUT,WHITE]): line(c,[(330,780),(300+k*30,700)],GRN,5); circle(c,300+k*30,694,16,col,4)
        # sunlight falling through the window
        beam(c,[(80,120),(940,120),(1300,1200),(300,1200)],(1.0,0.95,0.8),0.18,0.0)
    return s,d,front,((0.92,0.88,0.84),[(500,350,1300,(1.0,0.9,0.7),0.35),(1150,240,260,GOLD,0.5),(1420,240,260,GOLD,0.5)])

@scene('vinyl','record collector')
def records():
    s,c=surf(); sky(c,hx('5A3F45'))
    # wall of record sleeves
    rr=random.Random(7)
    for row in range(3):
        for col in range(9):
            x=20+col*180; y=60+row*190
            if 380<x<1180 and row>0: continue
            if row==1 and x<380: continue
            cl=rr.choice([ROSE,BLUE,BUT,SAGE,LIL,PEACH,hx('D9707A'),hx('6699A4')]); rect(c,x,y,160,160,cl,6)
            k=rr.randint(0,3)
            if k==0: circle(c,x+80,y+80,50,INK,5); circle(c,x+80,y+80,15,CREAM,4)
            elif k==1: [line(c,[(x+20,y+40+i*30),(x+140,y+40+i*30)],CREAM,8) for i in range(3)]
            elif k==2: star(c,x+80,y+80,40,CREAM,5)
            else: c.new_path(); c.arc(x+80,y+160,70,math.pi,2*math.pi); fs(c,CREAM,5)
    bulbs(c,sag(-20,1620,40,120),(GOLD,PEACH,ROSE))
    # neon sign
    c.select_font_face('sans-serif',0,1); c.set_font_size(78)
    for wdt,col,a in [(26,ROSE,0.25),(14,ROSE,0.5),(5,(1,0.85,0.88),1)]:
        c.new_path(); c.move_to(60,400); c.text_path('spin it'); c.set_source_rgba(*col,a); c.set_line_width(wdt); c.stroke()
    d=Duck(pose='awake',x=520,y=360,size=640)
    def front(c):
        headphones(c,d,ROSED)
        # crates of records in front
        for x0 in (380,820):
            for i in range(10): c.save(); c.translate(x0+30+i*36,1000); c.rotate(-0.12+i*0.02); rect(c,-8,-210,40,210,[BLUE,ROSE,BUT,SAGE,LIL,PEACH,hx('6699A4')][(i+x0)%7],5); c.restore()
            rect(c,x0,880,400,340,hx('C08F62')); line(c,[(x0,940),(x0+400,940)],hx('9C7048'),6); rrect(c,x0+150,905,100,22,10,hx('9C7048'),5)
        # holding a record up, half out of its sleeve
        bx,by=d.beak; rx,ry=bx+120,by+120
        circle(c,rx+60,ry-40,105,INK,6);
        for r in (80,60): c.new_path(); c.arc(rx+60,ry-40,r,0,2*math.pi); c.set_source_rgba(1,1,1,0.18); c.set_line_width(3); c.stroke()
        circle(c,rx+60,ry-40,32,ROSE,4); circle(c,rx+60,ry-40,6,CREAM,0)
        rect(c,rx-60,ry-140,180,190,BUT,6); star(c,rx+30,ry-45,45,ROSE,5)
        wing(c,rx-80,ry+30,0.75,-0.5)
        # little music notes
        for (x,y) in [(250,480),(330,420),(1420,600),(1500,520)]:
            circle(c,x,y,13,CREAM,0); line(c,[(x+12,y),(x+12,y-52),(x+34,y-42)],CREAM,6)
    return s,d,front,((0.62,0.52,0.58),[(800,60,900,(1.0,0.8,0.55),0.45),(700,300,380,(1.0,0.45,0.6),0.45)])

@scene('film','film photographer',flip=True)
def film():
    s,c=surf()
    g=cairo.LinearGradient(0,0,0,700); g.add_color_stop_rgb(0,*hx('F4B98A')); g.add_color_stop_rgb(0.6,*hx('F7D3A0')); g.add_color_stop_rgb(1,*hx('F9E5C0')); c.set_source(g); c.paint()
    circle(c,1200,560,120,hx('FBE7A8'),0)
    poly(c,[(0,620),(300,500),(600,600),(900,470),(1300,610),(1600,520),(1600,700),(0,700)],hx('C9A8B8'))
    ground(c,660,hx('C9B36E'),25)
    # tall grass
    rr=random.Random(3)
    for i in range(70):
        x=rr.uniform(0,W); y=rr.uniform(700,1200); line(c,[(x,y),(x+rr.uniform(-20,20),y-rr.uniform(60,120))],hx('A99350'),5)
    # polaroids drying on a string
    pts=sag(-20,820,90,90)
    c.new_path(); c.move_to(*pts[0]); [c.line_to(*p) for p in pts[1:]]; c.set_source_rgb(*INK); c.set_line_width(4); c.stroke()
    for i,t in enumerate((6,16,26,36)):
        x,y=pts[t]; c.save(); c.translate(x,y); c.rotate([-0.12,0.08,-0.05,0.1][i]); rect(c,-62,8,124,146,WHITE,5); rect(c,-50,20,100,96,[hx('F4B98A'),hx('A9CBD3'),hx('C9B36E'),ROSE][i],4); rect(c,-8,-2,16,22,hx('C9A27E'),4); c.restore()
    d=Duck(x=200,y=360,size=640)
    def front(c):
        ground(c,1030,hx('BCA55E'),15)
        bx,by=d.beak
        # camera held up to the eye
        cx,cy=bx-10,by-30
        rrect(c,cx-40,cy-80,260,160,24,hx('E8E2D6')); rect(c,cx-40,cy-40,260,30,INK,0); rrect(c,cx-40,cy-80,260,160,24,None)
        circle(c,cx+110,cy+10,62,INK); circle(c,cx+110,cy+10,40,hx('6699A4'),5); circle(c,cx+98,cy-2,10,WHITE,0)
        rrect(c,cx+160,cy-108,46,30,6,ROSE,5); rrect(c,cx-20,cy-100,60,24,6,INK,0)
        line(c,d_p(d,190,250),INK,8)
        wing(c,cx-30,cy+90,0.8,-0.9); wing(c,cx+230,cy+60,0.7,math.pi+0.7)
        for (x,y) in [(1300,330),(1380,420),(1480,300)]: sparkle(c,x,y,22,WHITE,0)
    return s,d,front,((1.0,0.9,0.82),[(1200,560,1000,(1.0,0.75,0.45),0.45)])
def d_p(d,x,y): a=d.p(x,y); return [a,(a[0]+90,a[1]+160)]

@scene('gingham','picnic day')
def picnic():
    s,c=surf()
    g=cairo.LinearGradient(0,0,0,700); g.add_color_stop_rgb(0,*hx('BFDDE6')); g.add_color_stop_rgb(1,*hx('F4E3C8')); c.set_source(g); c.paint()
    cloud(c,280,170,60); cloud(c,1350,130,50)
    ground(c,600,hx('A9C891'),30)
    for x,r in ((120,170),(1480,190)): circle(c,x,330,r,hx('8DB27E')); circle(c,x+60,240,r*0.7,hx('9CC08B')); rect(c,x-22,420,44,260,BRN)
    # far-off people on blankets, a dog
    for x,col in ((420,BLUE),(1130,BUT)): poly(c,[(x-90,700),(x+90,700),(x+110,740),(x-110,740)],col,5)
    d=Duck(pose='waddle-2',x=560,y=420,size=560)
    def front(c):
        # the gingham blanket, in perspective
        c.save(); pts=[(150,880),(1450,860),(1650,1220),(-50,1220)]
        c.new_path(); c.move_to(*pts[0]); [c.line_to(*p) for p in pts[1:]]; c.close_path(); c.clip()
        c.set_source_rgb(*CREAM); c.paint()
        for i in range(-10,30): c.new_path(); c.move_to(150+i*90,860); c.line_to(i*120-200,1220); c.line_to(i*120-140,1220); c.line_to(150+i*90+45,860); c.close_path(); c.set_source_rgba(*ROSE,0.55); c.fill()
        for j,y in enumerate((900,980,1080,1190)): c.new_path(); c.rectangle(0,y,W,30+j*10); c.set_source_rgba(*ROSE,0.55); c.fill()
        c.restore(); line(c,[pts[0],pts[1]],INK,7)
        bx,by=d.beak
        # strawberry in the wing, lemonade, basket, open book, flowers
        sx,sy=bx+60,by+90
        c.new_path(); c.move_to(sx,sy+40); c.curve_to(sx-38,sy+12,sx-30,sy-28,sx,sy-24); c.curve_to(sx+30,sy-28,sx+38,sy+12,sx,sy+40); fs(c,RED,6)
        c.new_path(); c.move_to(sx-18,sy-22); c.curve_to(sx-8,sy-40,sx+8,sy-40,sx+18,sy-22); fs(c,GRN,5)
        wing(c,sx-60,sy+60,0.7,-0.6)
        rrect(c,1150,760,280,180,24,hx('D4A574')); c.new_path(); c.arc(1290,760,120,math.pi,2*math.pi); c.set_source_rgb(*INK); c.set_line_width(10); c.stroke()
        for k in range(1,4): line(c,[(1150,760+k*45),(1430,760+k*45)],hx('B5865A'),5)
        poly(c,[(1180,760),(1400,760),(1380,720),(1200,720)],hx('F2C4C7'),5)
        book_open(c,380,990,220,120,cover=hx('6699A4'),tilt=0.1)
        for (x,y) in [(250,930),(300,960)]: poly(c,[(x,y-90),(x+50,y-90),(x+44,y),(x+6,y)],(0.95,0.95,0.85),5); rect(c,x+4,y-60,42,58,BUT,0)
        for (x,y,col) in [(860,960,RED),(920,990,RED),(980,955,RED)]:
            c.new_path(); c.move_to(x,y+30); c.curve_to(x-30,y+8,x-24,y-22,x,y-20); c.curve_to(x+24,y-22,x+30,y+8,x,y+30); fs(c,col,5)
    return s,d,front,((1.0,0.95,0.86),[(1300,150,1100,(1.0,0.85,0.6),0.3)])

@scene('plants','plant parent',flip=True)
def plants():
    s,c=surf(); sky(c,hx('EFEAD9'))
    def view(c): sky(c,hx('D5EAF0')); cloud(c,200,150,40); circle(c,420,90,50,BUT,0)
    window(c,940,100,560,520,view,frame=WHITE)
    # shelves crowded with plants, hanging pothos
    for y,xs in ((300,(120,280,440)),(560,(140,330))):
        rect(c,60,y,500,22,hx('C9A27E'),5)
        for i,x in enumerate(xs): plant(c,x,y-10,[ROSE,BUT,BLUE,PEACH,SAGE][(i+y)%5],0.75)
    for x in (680,1220):
        line(c,[(x,0),(x,120)],INK,4); rrect(c,x-45,120,90,70,14,hx('E9C9B0'))
        for k in range(6):
            c.new_path(); c.move_to(x-36+k*15,180)
            yy=180
            for j in range(5): c.curve_to(x-46+k*15,yy+30,x-26+k*15,yy+50,x-36+k*15+(j%2)*8,yy+70); yy+=70
            c.set_source_rgb(*GRN); c.set_line_width(5); c.stroke()
            for j in range(5): c.save(); c.translate(x-36+k*15+(j%2)*8,250+j*70); c.rotate(0.6*(1 if j%2 else -1)); c.new_path(); c.save(); c.scale(1,0.6); c.arc(0,0,16,0,2*math.pi); c.restore(); c.restore(); fs(c,hx('8FB58A'),4)
    d=Duck(x=400,y=360,size=620)
    def front(c):
        rect(c,-20,1000,W+40,220,hx('D9C4A6'))
        # a monstera in a big pot, foreground right
        for a,l in [(-0.9,260),(-0.4,300),(0.1,320),(0.6,280),(1.0,230)]:
            c.save(); c.translate(1300,960); c.rotate(a-math.pi/2+0.4)
            line(c,[(0,0),(l*0.6,0)],SAGED,7)
            c.new_path(); c.move_to(l*0.55,0); c.curve_to(l*0.6,-90,l*1.05,-80,l*1.1,0); c.curve_to(l*1.05,80,l*0.6,90,l*0.55,0); fs(c,hx('6F9E6B'),6)
            for k in (0.75,0.9): line(c,[(l*k,-40),(l*k,-14)],hx('EFEAD9'),6); line(c,[(l*k,14),(l*k,40)],hx('EFEAD9'),6)
            c.restore()
        poly(c,[(1190,940),(1410,940),(1380,1100),(1220,1100)],hx('D9707A'))
        bx,by=d.beak
        # a plant mister in the wing, spraying a fern
        mx,my=bx+40,by+130
        rrect(c,mx,my,90,140,24,MINT); rect(c,mx+20,my-40,50,44,WHITE,5); poly(c,[(mx+70,my-36),(mx+120,my-30),(mx+120,my-14),(mx+70,my-8)],WHITE,5)
        for k in range(10): circle(c,mx+140+k*14,my-40+((k*37)%40)-20,4,hx('9CCFE0'),0)
        wing(c,mx-30,my+90,0.75,-0.4)
        plant(c,mx+330,my+300,PEACH,1.0)
        beam(c,[(940,100),(1500,100),(700,1200),(100,1200)],(1.0,0.97,0.85),0.22,0.0)
    return s,d,front,((0.98,0.95,0.9),[(1220,300,1200,(1.0,0.92,0.75),0.35)])

@scene('mushrooms','fairycore')
def forest():
    s,c=surf()
    g=cairo.LinearGradient(0,0,0,900); g.add_color_stop_rgb(0,*hx('4B5A72')); g.add_color_stop_rgb(1,*hx('7C8E7A')); c.set_source(g); c.paint()
    star_field(c,30,11,300)
    for i,x in enumerate(range(-40,1700,150)):
        h=[520,620,560][i%3]; rect(c,x,900-h,60,h+300,hx('4E5146'),5)
        circle(c,x+30,900-h,120,[hx('3E5A48'),hx('486650'),hx('3A5444')][i%3],5)
    ground(c,840,MOSS,25)
    d=Duck(pose='waddle-1',x=520,y=420,size=560)
    def front(c):
        cap_mushroom(c,d)
        ground(c,1000,hx('6C8A62'),18)
        # glowing mushrooms and ferns
        for (x,h,r,col) in [(200,120,85,hx('9DE0D0')),(330,70,50,hx('C9B8F0')),(1130,110,80,hx('F7C7D9')),(1300,150,105,hx('9DE0D0')),(1460,70,55,hx('F2E0A0'))]:
            glowdot(c,x,1000-h,r*2.6,col,0.55)
            rrect(c,x-r*0.25,1000-h,r*0.5,h+30,r*0.2,CREAM)
            c.new_path(); c.arc(x,1000-h,r,math.pi,2*math.pi); c.close_path(); fs(c,col)
            for (dx,dy) in [(-0.4,-0.4),(0.15,-0.65),(0.5,-0.3)]: circle(c,x+dx*r,1000-h+dy*r,r*0.12,WHITE,0)
        bx,by=d.beak
        # a lantern held out in the wing
        lx,ly=bx+70,by+120
        line(c,[(lx,ly-100),(lx,ly-50)],INK,6); c.new_path(); c.arc(lx,ly-110,18,math.pi,2*math.pi); c.set_source_rgb(*INK); c.set_line_width(6); c.stroke()
        glowdot(c,lx,ly+20,170,GOLD,0.6)
        rrect(c,lx-45,ly-50,90,130,16,(1.0,0.92,0.6)); rect(c,lx-55,ly-62,110,20,INK,0); rect(c,lx-50,ly+78,100,16,INK,0)
        circle(c,lx,ly+20,18,GOLD,0)
        wing(c,lx-60,ly+80,0.7,-0.8)
        rr=random.Random(12)
        for i in range(26):
            x=rr.uniform(0,W); y=rr.uniform(250,950)
            if 500<x<1100 and y>400: continue
            glowdot(c,x,y,26,GOLD,0.8); circle(c,x,y,4,(1,0.97,0.7),0)
    lights=[(1300,880,300,(0.6,1.0,0.9),0.5),(200,880,250,(0.6,1.0,0.9),0.45),(1130,890,220,(1.0,0.7,0.85),0.4)]
    return s,d,front,((0.55,0.6,0.7),lights+[(lantern_x:=1000,700,520,(1.0,0.82,0.5),0.7)])

@scene('disco','life of the party')
def disco():
    s,c=surf(); sky(c,hx('2A2440'))
    for i in range(22):
        a=(i/22)*2*math.pi
        c.new_path(); c.move_to(800,150); c.line_to(800+math.cos(a)*2200,150+math.sin(a)*2200); c.line_to(800+math.cos(a+0.08)*2200,150+math.sin(a+0.08)*2200); c.close_path(); c.set_source_rgba(*[ROSE,BLUE,BUT,LIL,MINT][i%5],0.16); c.fill()
    line(c,[(800,0),(800,40)],INK,6); r=100; circle(c,800,150,r,hx('D8DCE4'))
    c.save(); c.new_path(); c.arc(800,150,r-4,0,2*math.pi); c.clip()
    for i in range(-6,7):
        for j in range(-6,7): rrect(c,800+i*24-10,150+j*24-10,20,20,3,[WHITE,hx('C3C9D4'),hx('E9ECF2'),BLUE,ROSE][(i*3+j*5)%5],0)
    c.restore(); circle(c,800,150,r,None)
    # crowd silhouettes dancing behind
    for i,x in enumerate(range(-40,1700,130)):
        y=760+(i%3)*30; circle(c,x,y-90,50,hx('3A3155'),0); rrect(c,x-60,y-40,120,400,50,hx('3A3155'),0)
        a=(-1)**i*0.5; c.save(); c.translate(x+(40 if i%2 else -40),y-20); c.rotate(a); rrect(c,-12,-120,24,120,12,hx('3A3155'),0); c.restore()
    d=Duck(pose='party',x=520,y=300,size=680)
    def front(c):
        # light-up dance floor
        for j,y in enumerate((960,1060,1160)):
            for i in range(-1,14):
                x=i*130+(j%2)*65-40; col=[hx('E26A9A'),hx('5B8BD9'),hx('E8C35A'),hx('7AC9A8'),hx('A07AD9')][(i+j*2)%5]
                poly(c,[(x,y),(x+130,y),(x+140,y+100),(x-10,y+100)],col,5)
        bx,by=d.beak
        # both wings up, dancing
        wing(c,bx-60,by+130,0.9,-1.35); wing(c,bx-260,by+190,0.85,-1.9)
        rr=random.Random(5)
        for i in range(40):
            x=rr.uniform(0,W); y=rr.uniform(0,940); c.save(); c.translate(x,y); c.rotate(rr.uniform(0,3)); rect(c,-8,-5,16,10,rr.choice([ROSE,BUT,BLUE,MINT,LIL]),0); c.restore()
        for (x,y,col) in [(250,400,ROSE),(1350,330,BUT),(1460,620,BLUE)]: sparkle(c,x,y,30,col,0)
    return s,d,front,((0.62,0.58,0.75),[(800,150,700,(1.0,1.0,1.0),0.3),(300,600,700,(1.0,0.45,0.7),0.5),(1300,600,700,(0.45,0.6,1.0),0.5),(800,1050,600,(1.0,0.8,0.5),0.35)])

@scene('moon','stargazer')
def night():
    s,c=surf()
    g=cairo.LinearGradient(0,0,0,800); g.add_color_stop_rgb(0,*hx('1C2033')); g.add_color_stop_rgb(1,*hx('3F3E5E')); c.set_source(g); c.paint()
    star_field(c,170,3,700)
    circle(c,1300,230,95,(1,0.95,0.8),0); circle(c,1270,210,16,(0.92,0.86,0.7),0); circle(c,1330,260,10,(0.92,0.86,0.7),0)
    for (x,y) in [(240,180),(560,120),(980,220)]: star(c,x,y,22,BUT)
    c.new_path(); c.move_to(1500,90); c.line_to(1380,150); c.set_source_rgba(1,1,1,0.7); c.set_line_width(4); c.stroke()
    skyline(c,860,(hx('2A2E44'),hx('323650'),hx('262A3E')),GOLD,8,120,380)
    d=Duck(x=380,y=430,size=560)
    def front(c):
        # roof ledge, a blanket wrapped round the duck, fairy lights on the railing, cocoa
        rect(c,-20,950,W+40,280,hx('59617A')); line(c,[(0,950),(W,950)])
        line(c,[(0,820),(W,820)],INK,10)
        for x in range(40,W,160): line(c,[(x,820),(x,950)],INK,8)
        bulbs(c,sag(-20,1620,820,50),(GOLD,PEACH))
        a=d.p(110,280); b=d.p(330,290)
        c.new_path(); c.move_to(a[0]-40,1000); c.curve_to(a[0]-50,a[1]+80,a[0]+40,a[1]-30,(a[0]+b[0])/2,a[1]+10); c.curve_to(b[0]-20,b[1]+10,b[0]+40,b[1]+60,b[0]+50,1000); c.close_path(); fs(c,hx('7A8FC0'))
        for k in range(4): line(c,[(a[0]+k*60,a[1]+40),(a[0]+k*60+10,990)],hx('9AAED8'),10)
        bx,by=d.beak
        mug(c,bx-10,by+150,0.9,ROSE,True,drink=hx('6B4A35')); wing(c,bx-60,by+250,0.65,-0.3)
        # telescope on a tripod pointing at the moon
        line(c,[(1150,950),(1210,700)],INK,8); line(c,[(1270,950),(1210,700)],INK,8); line(c,[(1210,950),(1210,700)],INK,8)
        c.save(); c.translate(1210,690); c.rotate(-0.6); rrect(c,-110,-26,240,52,20,hx('C9B8DA')); rrect(c,120,-34,40,68,10,hx('A99BC0')); c.restore()
    return s,d,front,((0.62,0.62,0.78),[(1300,230,700,(0.9,0.9,1.0),0.35),(800,840,600,(1.0,0.8,0.5),0.35)])

@scene('planets','space cadet')
def space():
    s,c=surf()
    g=cairo.RadialGradient(1100,400,50,1100,400,1300); g.add_color_stop_rgb(0,*hx('5B4A7A')); g.add_color_stop_rgb(0.5,*hx('2E2A4A')); g.add_color_stop_rgb(1,*hx('171828')); c.set_source(g); c.paint()
    for (x,y,r,col) in [(300,300,420,ROSE),(1300,800,500,BLUE)]: glowdot(c,x,y,r,col,0.18)
    star_field(c,220,14,H)
    circle(c,240,330,120,PEACH)
    for (y0,col) in [(-45,ROSED),(5,BUT),(55,ROSED)]:
        c.save(); c.new_path(); c.arc(240,330,116,0,2*math.pi); c.clip(); rect(c,100,330+y0,300,24,col,0); c.restore()
    circle(c,240,330,120,None)
    circle(c,1360,300,90,BLUE)
    for clr,w in [(INK,8),(BUT,4)]:
        c.save(); c.translate(1360,300); c.rotate(-0.3); c.scale(1,0.28); c.new_path(); c.arc(0,0,180,0.05*math.pi,0.95*math.pi); c.restore(); c.set_source_rgb(*clr); c.set_line_width(w); c.stroke()
    # little rocket and a comet
    c.save(); c.translate(1420,780); c.rotate(0.7); rrect(c,-28,-80,56,140,28,WHITE); circle(c,0,-20,16,BLUE,4); poly(c,[(-28,40),(-50,70),(-28,60)],ROSE,4); poly(c,[(28,40),(50,70),(28,60)],ROSE,4); poly(c,[(-16,60),(16,60),(0,110)],GOLD,4); c.restore()
    d=Duck(pose='waddle-1',x=420,y=300,size=760)
    def front(c):
        helmet(c,d)
        bx,by=d.beak
        # holding a star like a balloon
        line(c,[(bx-30,by+200),(bx+90,by-160)],CREAM,4); star(c,bx+100,by-190,50,GOLD,6); glowdot(c,bx+100,by-190,140,GOLD,0.4)
        wing(c,bx-80,by+230,0.75,-0.9)
        for (x,y) in [(560,140),(1100,120),(1200,640)]: sparkle(c,x,y,26,BUT,0)
    return s,d,front,((0.85,0.82,0.95),[(1100,400,900,(0.8,0.6,1.0),0.25)])

@scene('mountains','outdoorsy')
def hiking():
    s,c=surf()
    g=cairo.LinearGradient(0,0,0,800); g.add_color_stop_rgb(0,*hx('F2A98C')); g.add_color_stop_rgb(0.55,*hx('F7CFA0')); g.add_color_stop_rgb(1,*hx('FBE6C4')); c.set_source(g); c.paint()
    circle(c,1150,520,110,hx('FDE9B0'),0); glowdot(c,1150,520,420,hx('FDE9B0'),0.5)
    # a sea of clouds with peaks poking out
    for col,pts in [(hx('C9A9C8'),[(0,640),(240,380),(460,560),(760,300),(1040,560),(1320,340),(1600,560)]),(hx('A58FB4'),[(0,720),(320,520),(600,700),(900,480),(1220,700),(1460,540),(1600,680)])]:
        poly(c,pts+[(W,H),(0,H)],col)
    for (x,y) in [(240,380),(760,300),(1320,340)]: poly(c,[(x,y),(x-50,y+60),(x-16,y+44),(x+12,y+66),(x+50,y+58)],WHITE,5)
    for x in range(-100,1700,260): cloud(c,x,740,90,(1,0.97,0.94))
    d=Duck(x=260,y=380,size=620)
    def front(c):
        # the summit rock the duck stands on, a little flag
        poly(c,[(0,1220),(0,960),(220,880),(620,860),(980,900),(1200,1000),(1260,1220)],hx('8C7A82'))
        poly(c,[(620,860),(700,900),(560,920)],hx('A8969E'),5)
        line(c,[(1080,950),(1080,700)],INK,8); poly(c,[(1080,700),(1220,735),(1080,770)],ROSE,6)
        straps(c,d)
        x,y=d.p(120,300); rrect(c,x-d.k(90),y,d.k(110),d.k(160),d.k(30),hx('D9707A'))
        rrect(c,x-d.k(70),y+d.k(110),d.k(70),d.k(40),d.k(12),hx('B85A64'))
        beanie(c,d,BUT)
        bx,by=d.beak
        # trekking pole and a map
        line(c,[(bx+40,1000),(bx+110,by+80)],hx('6E5444'),10)
        wing(c,bx+70,by+170,0.7,-1.4)
    return s,d,front,((1.0,0.9,0.85),[(1150,520,1100,(1.0,0.75,0.5),0.45)])

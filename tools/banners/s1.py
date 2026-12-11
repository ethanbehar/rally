from base import *

@scene('books','bookworm')
def library():
    s,c=surf(); sky(c,hx('5B4740'))
    # dim bookshelves filling the wall
    rr=random.Random(2)
    for x0 in (-20,1180):
        rect(c,x0,60,440,1000,hx('6B4E3F'))
        for row in range(4):
            y=120+row*210; rect(c,x0,y+170,440,22,hx('7E5D49'),5); x=x0+16
            while x<x0+420:
                w=rr.uniform(28,52); h=rr.uniform(120,165)
                if rr.random()<0.12: c.save(); c.translate(x+10,y+170); c.rotate(-0.25); rrect(c,0,-h,w,h,4,rr.choice([hx('9C5B5F'),hx('6E7F5E'),hx('C9A46A'),hx('4E5D6E')]),5); c.restore(); x+=w+30; continue
                rrect(c,x,y+170-h,w,h,4,rr.choice([hx('9C5B5F'),hx('6E7F5E'),hx('C9A46A'),hx('4E5D6E'),hx('B07D62'),hx('7A6A8C')]),5); x+=w+3
    # night window between the shelves
    def view(c):
        sky(c,hx('34405A')); star_field(c,40,4,600); c.new_path(); c.arc(820,190,48,0,2*math.pi); c.set_source_rgb(*BUT); c.fill()
    window(c,560,100,480,300,view,frame=hx('8A6A55'))
    # the armchair's back, behind the duck
    rrect(c,430,470,740,560,150,hx('8E5A60'),8)
    for x in (560,800,1040): circle(c,x,560,9,hx('6E4248'),4)
    d=Duck(x=560,y=380,size=600)
    def front(c):
        # arms of the chair
        for x0 in (380,1100):
            rrect(c,x0,760,140,330,60,hx('A06A70'),8)
            c.new_path(); c.arc(x0+70,790,62,math.pi,2*math.pi); fs(c,hx('B57D83'),7)
        blanket(c,470,1150,900,col=hx('D9A35F'),col2=hx('E9C48C'))
        # the book, held open with both wings
        bx,by=d.beak
        book_open(c,bx-150,by+205,330,190,tilt=-0.08)
        wing(c,bx-330,by+225,0.8,-0.3); wing(c,bx+10,by+240,0.8,math.pi+0.25)
        # side table with tea, floor lamp
        rect(c,1240,860,220,26,hx('8A6A55'),6); line(c,[(1270,886),(1270,1100)],INK,10); line(c,[(1430,886),(1430,1100)],INK,10)
        mug(c,1290,768,1.0,hx('E7D8C2'),True,drink=TEA)
        book_closed(c,1370,830,90,30,hx('6E7F5E'))
        floor_lamp(c,1430,1100,380,GOLD) if False else None
        # a pile of books on the floor, left
        for i,(w,col) in enumerate([(220,hx('4E5D6E')),(190,hx('9C5B5F')),(205,hx('C9A46A')),(170,hx('6E7F5E'))]): book_closed(c,120+(i%2)*14,1020-i*44,w,40,col)
        mug_x=0
        rect(c,-20,1080,W+40,200,hx('5A4038'),6)
    # the lamp stands behind the chair arm on the right, so draw it in the back layer too
    floor_lamp(c,1330,1100,330,GOLD)
    beam(c,[(1230,440),(1430,440),(1650,1100),(1000,1100)],GOLD,0.22,0.0)
    return s,d,front,((0.42,0.36,0.40),[(1330,420,1100,(1.0,0.78,0.48),0.95),(800,240,300,(0.55,0.6,0.85),0.25)])

@scene('study','late-night grind')
def study():
    s,c=surf(); sky(c,hx('2C3244'))
    def view(c):
        sky(c,hx('1E2333')); star_field(c,30,9,500); skyline(c,330,(hx('2A2F40'),hx('323849')),GOLD,3,60,200)
    window(c,120,90,520,360,view,frame=hx('59617A'))
    # corkboard of sticky notes
    rrect(c,1080,120,400,300,10,hx('B08A62'),7)
    for i,(x,y,col) in enumerate([(1110,150,BUT),(1210,170,ROSE),(1320,145,MINT),(1130,270,LIL),(1260,290,BUT),(1380,260,PEACH)]):
        c.save(); c.translate(x+40,y+40); c.rotate([-0.1,0.08,-0.05,0.12,-0.08,0.06][i]); rect(c,-40,-40,82,82,col,5)
        for k in range(3): line(c,[(-26,-18+k*16),(22,-18+k*16)],INK,3)
        c.restore()
    # a clock saying 2:07
    circle(c,880,200,70,CREAM); line(c,[(880,200),(880,152)],INK,7); line(c,[(880,200),(915,215)],INK,7)
    d=Duck(pose='shrug',x=380,y=380,size=560)
    def front(c):
        glasses(c,d)
        rect(c,-20,870,W+40,350,hx('7A5A48')); line(c,[(0,870),(W,870)])
        bx,by=d.beak
        # laptop open towards the duck
        L=bx+70
        c.new_path(); c.move_to(L,860); c.line_to(L+420,860); c.line_to(L+380,580); c.line_to(L+40,580); c.close_path(); fs(c,hx('C9CED8'))
        circle(c,L+210,720,22,CREAM,5)
        rrect(c,L-30,855,480,22,8,hx('AEB4C0'))
        # desk lamp leaning over, papers, energy drink, mug
        line(c,[(170,860),(110,620),(250,500)],INK,14); line(c,[(170,860),(110,620),(250,500)],ROSE,7)
        c.save(); c.translate(250,500); c.rotate(0.6); poly(c,[(-60,-30),(60,-30),(90,40),(-90,40)],ROSE); c.restore()
        rrect(c,120,850,110,24,8,ROSE)
        for i in range(3): c.save(); c.translate(-40+i*16,862-i*10); c.rotate(-0.06+i*0.05); rect(c,0,-14,240,14,WHITE,5); c.restore()
        rrect(c,1490,730,70,130,14,MINT); rect(c,1490,770,70,40,hx('8FC7AC'),5)
        mug(c,1380,770,0.9,hx('E7D8C2'),True,drink=hx('6B4A35'))
        beam(c,[(200,540),(320,540),(470,870),(20,870)],GOLD,0.28,0.05)
    return s,d,front,((0.36,0.38,0.52),[(270,560,650,(1.0,0.8,0.5),1.0),(bxL(d)+120,700,700,(0.55,0.75,1.0),0.6)])
def bxL(d): return d.beak[0]+70

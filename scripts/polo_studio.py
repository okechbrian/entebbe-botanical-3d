"""Build the standalone 9N3 inspection model. Blender -b -t 3 -P scripts/polo_studio.py
Design coordinates in metres: Y up, -Z forward. No dependency on the live race GLB.
"""
import sys
import numpy as np
from math import sin, cos, pi, sqrt, exp
from pathlib import Path
import bpy
import bmesh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import rally_mesh as mesh
from rally_mesh import tube, grid, seq, oval

bpy.ops.wm.read_factory_settings(use_empty=True)
mesh.batches.clear()
mesh.prefix = 'Coachwork'
colors = dict(Black='17191e', Seal='0c0d10', Satin='292a2e', Shadow='060708',
              Glass='5b7580', Mirror='b9c8d8', Alloy='cdd0d1', Chrome='edeff3',
              Disc='8f9192', Rubber='26262a', Tread='17171a', Cloth='444349',
              Hide='292a2d', Lens='deeef9', Beam='ffeecd', Red='980417',
              Tail='e31019', Amber='ff8d10', Plate='f3b624', Ivory='edece0',
              Grain='37383b', Weave='555960', Thread='909397', Liner='939396',
              Switch='24252a', Display='11131a', Instrument='15161a', Aluminium='95999f',
              Carpet='141416', Mat='222326', Dial='b6cada', Needle='fc2111', LCD='ff7538')
TAU = pi * 2
def line(mat, points, r=.0025, n=6):
    tube(mat, list(points), r, n)

def pad(mat, p, dims, power=.32, n=20):
    oval(mat, p, dims, n=n, m=10, power=power)

def ring(mat, center, r, section, axis=2, count=48):
    x,y,z = center
    line(mat, ((x+r*cos(a*TAU), y+r*sin(a*TAU), z) if axis==2 else
               (x, y+r*cos(a*TAU), z+r*sin(a*TAU)) for a in seq(count)),section,8)

def mix(a,b,t):
    return a+(b-a)*t

def smooth(t):
    t=max(0,min(1,t))
    return t*t*(3-2*t)

# A common shoulder curve joins the stamped panels, hood, hatch and window frames.
AX = 1.227
def waist(z):
    return .883+.027*z-.119*max(0,-z-.98)**1.35-.032*max(0,z-1.45)

def width(z,y):
    w=.806-.061*(abs(z)/1.82)**6
    w-=.056*exp(-((y-.11)/.15)**2)+.049*exp(-((y-waist(z)-.025)/.108)**2)
    w+=.005*exp(-((y-.743-.029*z)/.033)**2)-.009*exp(-((y-.34)/.07)**2)
    radial=sqrt((abs(z)-AX)**2+max(0,y-.30)**2)
    return w+.019*exp(-((radial-.347)/.085)**2)

def base(z):
    d=abs(abs(z)-AX)
    return .30+sqrt(.334**2-d*d) if d<=.334 else .155+.145*smooth((.35-d)/.016)

def side(s,z,y,offset=0):
    return s*(width(z,y)+offset),y,z

stations=sorted(set([round(-1.76+3.52*t,6) for t in seq(144)]+[
    round(s*AX+.334*cos(t*pi),6) for s in (-1,1) for t in seq(48)]))
for s in (-1,1):
    # Continue the highlight over the wheel arch with level longitudinal loops.
    grid('Black',stations,seq(52),lambda z,t:side(s,z,
        mix(base(z),.657,t*2) if t<.5 else mix(.657,waist(z),2*t-1)),s>0)
    for ax in [-AX,AX]:
        def arch(t,r):
            return ax+r*cos(pi*t),.30+r*sin(pi*t)
        grid('Black',seq(56),[.334,.338,.344],lambda t,r:side(s,*arch(t,r),.002),s<0)
        grid('Shadow',seq(56),[0,1],lambda t,v:(
            s*mix(width(*arch(t,.334)),.55,v),arch(t,.334)[1],arch(t,.334)[0]))
        pad('Shadow',(s*.56,.396,ax),(.035,.25,.344),.45)
        for end_sign in [-1,1]:
            pad('Shadow',(s*.689,.236,ax+end_sign*.344),(.109,.077,.015))
    for i,z in enumerate([-.857,.12,1.133]):
        def seam(t):
            zz=z+(.032*sin(pi*t) if i!=2 else -.315*(1-t**3.8))
            return side(s,zz,mix(.19,waist(zz),t),.001)
        line('Seal',(seam(t) for t in seq(44)),.0036)
    for a,b in [(-.845,.11),(.13,.822)]:
        grid('Satin', [mix(a,b,t) for t in seq(28)],seq(10),
             lambda z,t:side(s,z,.456+.021*z-.024*cos(t*pi),.003+.013*sin(t*pi)**.45),s>0)
    for z in [-.014,.816]:
        y=.737+.029*z
        x=width(z,y)
        pad('Seal',(s*(x+.002),y,z),(.008,.028,.077),.7)
        pad('Black',(s*(x+.016),y+.009,z),(.016,.016,.088),.52)
        line('Chrome',[(s*(x+.031),y+.013,z-.059),(s*(x+.031),y+.013,z+.054)],.0013)
    line('Satin',(side(s,mix(-.86,.86,t),.183,.004) for t in seq(30)),.011)
line('Seal',(side(1,1.253+.065*cos(t*TAU),.793+.065*sin(t*TAU),.002) for t in seq(48)),.002)
pad('Shadow',(0,.176,0),(.712,.046,1.76))

# Rounded bumper ends. The front corner turns away into the headlamp.
def end(s,u,v):
    z=1.76*s
    y=mix(base(z),waist(z),v)
    shape=(1-abs(u)**3.45)**.49
    depth=(.202-.035*(1-v)**5-.025*v**4+.018*exp(-((v-.43)/.095)**2)) if s<0 else (
        .149+.049*(1-smooth((v-.39)/.13))-.043*(1-v)**5)
    if s<0:
        depth-=.055*smooth((abs(u)-.425)/.075)*smooth((v-.55)/.09)*smooth((1-v)/.07)
    return width(z,y)*u,y+.028*(1-u*u)*v**2,s*(1.76+shape*depth)

us=[sin(pi*(u-.5)) for u in seq(80)]
for s in [-1,1]:
    grid('Black',us,seq(40),lambda u,v:end(s,u,v),s<0)
    for a,b in ([(-.97,-.49),(.49,.97)] if s<0 else [(-.974,.974)]):
        def rub(u,t):
            x,y,z=end(s,u,(.475 if s<0 else .418)+.044*t)
            return x,y,z+s*(.004+.013*sin(pi*t)**.45)
        grid('Satin',[mix(a,b,t) for t in seq(50)],seq(8),rub,s<0)
    line('Seal',((x,y,z+s*.002) for x,y,z in [end(s,u,.554 if s<0 else .50) for u in us]),.003)

def hood(u,t):
    x,y,z=end(-1,u,1)
    edge=mix(-1.76,-.985,t)
    crown=(1-u*u)*(.038*sin(t*pi)+.032*t)
    ridge=.012*exp(-((abs(u)-.46-.35*t)/.046)**2)*sin(t*pi)
    return (mix(x,u*width(edge,waist(edge)),t),waist(edge)+(y-waist(-1))*(1-t)+crown+ridge,
            mix(z,-.985-.042*(1-u*u),t))
grid('Black',us,seq(36),hood,True)
for s in [-1,1]:
    line('Seal',(hood(s*(.49+.38*t),t) for t in seq(40)),.003)
line('Seal',(hood(u,.016) for u in us),.003)

# Continuous glasshouse, roof bow and deep C-posts.
def rail(z):
    return 1.416-.043*((z-.46)/1.01)**2-.045*exp(-((z+.38)/.255)**2)

def window(s,z,t):
    return (s*(mix(width(z,waist(z)),.617-.018*(z-.36)**2,t)+.041*sin(t*pi)),
            mix(waist(z),rail(z),t),z)

def pillars(t):
    f=-.985+.705*t-.038*sin(pi*t)+.089*t**9
    b=1.76-.288*t+.033*sin(t*pi)-.034*t**9
    edge=1.201-.105*t-.08*t**10
    return [f,f+.068,f+.089,.077-.036*t,.162-.036*t,.858-.075*t,.886-.075*t,
            edge,edge+.023,b]

def pane(s,u,t):
    z=pillars(t)[0 if s<0 else -1]
    x,y,_=window(1,z,t)
    a,b,c=hood(u,1) if s<0 else end(1,u,1)
    return (x*u,y+(b-waist(pillars(0)[0 if s<0 else -1]))*(1-t)+.047*t*(1-u*u),
            z+(c-pillars(0)[0 if s<0 else -1])*(1-t)+s*(1-u*u)*(.032*t+.047*sin(t*pi)))
def roof(u,t):
    z=mix(pillars(1)[0],pillars(1)[-1],t)
    x,y,_=window(1,z,1)
    return x*u,y+(.047+.009*sin(pi*t))*(1-u*u),z+.032*(2*t-1)*(1-u*u)
grid('Black',us,seq(36),roof,True)
for s in [-1,1]:
    for i,mat in enumerate(['Black','Seal','Glass','Satin','Glass','Seal','Glass','Seal','Black']):
        for a,b,m in [(0,.025,'Black'),(.025,.049,'Seal'),(.049,.867,mat),(.867,.89,'Seal'),(.89,1,'Black')]:
            def wp(u,t):
                parts=pillars(t)
                return window(s,mix(parts[i],parts[i+1],u),t)
            grid(m,seq(14 if mat=='Glass' else 3),[mix(a,b,t) for t in seq(18 if b-a>.3 else 2)],wp,s>0)
    for i in (0,-1):
        line('Black',(window(s,pillars(t)[i],t) for t in seq(40)),.011)
    line('Seal',(roof(.94*s,t) for t in seq(32)),.006)
    line('Satin',(window(s,mix(pillars(.038)[2],pillars(.038)[7],t),.038)
                  for t in seq(48)),.007)
    for k in (3,4,7):
        line('Seal',(window(s,pillars(t)[k],t) for t in seq(32)),.0042)
    for a,b,mat in [(0,.075,'Black'),(.075,.13,'Seal'),(.13,.9,'Glass'),(.9,.945,'Seal'),(.945,1,'Black')]:
        for l,r,m in [(-1,-.928,'Black'),(-.928,-.89,'Seal'),(-.89,.89,mat),(.89,.928,'Seal'),(.928,1,'Black')]:
            grid(m,[mix(l,r,u) for u in seq(48 if r-l>1 else 4)],
                 [mix(a,b,v) for v in seq(22 if b-a>.4 else 3)],lambda u,v:pane(s,u,v),s<0)
    for x in ([-.42,.32] if s<0 else [0]):
        line('Satin',((a,b+.004,c+s*.009) for a,b,c in
            [pane(s,x-.39+.78*t,.135+.038*t) for t in seq(32)]),.008)
    pad('Satin',(s*.724,.926,-.755),(.034,.061,.086),.66)
    line('Satin',[(s*.726,.926,-.768),(s*.86,.964,-.705)],.026,12)
    pad('Black',(s*.884,.994,-.71),(.11,.055,.069),.64,32)
    pad('Seal',(s*.884,.99,-.662),(.10,.052,.028),.6)
    pad('Mirror',(s*.884,.99,-.64),(.093,.045,.009),.58)
    mesh.prefix='Left' if s<0 else 'Right'
    line('Amber',[(s*.825,.976,-.773),(s*.92,.976,-.777),(s*.981,.976,-.746)],.006)
    mesh.prefix='Coachwork'
for mat,rise,depth in [('Black',0,.036),('Tail',-.01,.11)]:
    mesh.prefix='HighStop' if mat=='Tail' else 'Coachwork'
    line(mat,((x,y+rise,z+depth) for x,y,z in [roof((2*t-1)*(.96 if mat=='Black' else .3),1)
         for t in seq(56)]),.011 if mat=='Tail' else .034,12)
mesh.prefix='Coachwork'
grid('Black',us,seq(10),lambda u,t:(roof(u,1)[0],roof(u,1)[1]-.018*t,roof(u,1)[2]+.112*t),True)
line('Seal',[(0,1.438,.91),(0,1.63,1.078)],.005)

# Slatted radiator, lower air intakes and layered headlamp optics.
def face(s,u,t,d):
    x,y,z=end(s,u,t)
    return x,y,z+s*d
def grille(lo,hi,b,h,flare):
    def pt(u,t,depth=.007):
        return face(-1,mix(lo,hi,u)*(1+flare*(t-.5)),b+h*t,depth)
    grid('Shadow',seq(34),seq(10),pt,True)
    for row in [.15,.39,.63,.87]:
        line('Satin',(pt(t,row,.016) for t in seq(38)),.008)
    line('Satin',(pt(t,0,.011) for t in seq(38)),.009)
grille(-.439,.439,.676,.31,.24)
grille(-.429,.429,.124,.221,-.12)
for s in [-1,1]:
    grille(s*.472,s*.844,.138,.173,0)
    def housing(u,v,d=.008):
        q=.463+.471*u+.018*(1-2*u)*(2*v-1)**6
        top=.938+.022*u-.024*(2*u-1)**8
        bottom=.706-.069*sin(u*pi)-.072*exp(-((u-.7)/.22)**2)+.034*(2*u-1)**8
        t=mix(bottom,top,v)
        return face(-1,s*(q+.029*(v-.5)),t,d)
    grid('Satin',seq(36),seq(14),housing,s>0)
    grid('Lens',seq(36),seq(14),lambda u,v:housing(u,v,.053),s>0)
    for edge in [0,1]:
        grid('Seal',seq(32),[.006,.053],lambda t,d:housing(t,edge,d))
        grid('Seal',seq(22),[.006,.053],lambda t,d:housing(edge,t,d))
        line('Seal',(housing(t,edge,.054) for t in seq(36)),.004)
        line('Seal',(housing(edge,t,.054) for t in seq(22)),.004)
    for u,v,rad in [(.28,.51,.065),(.717,.47,.087)]:
        x,y,z=housing(u,v,.019)
        # Concave reflector flutes and a floating bulb below the protective glass.
        def optics(t,r):
            a=t*TAU
            dx=r*cos(a)
            return (x+dx,y+r*sin(a),z+s*dx*(.34 if u>.5 else .11)-.008-.019*(r/rad)**2+.0018*cos(28*a))
        grid('Chrome',seq(112),[rad*t for t in seq(9)],optics)
        line('Alloy',(optics(t,rad) for t in seq(70)),.005)
        line('Seal',(optics(t,rad*.51) for t in seq(64)),.003)
        pad('Mirror',(x,y,z-.017),(.031,.031,.012),1)
        mesh.prefix='Left' if s<0 else 'Right'
        pad('Beam',(x,y,z-.026),(.017,.017,.009),1)
        mesh.prefix='Coachwork'
        pad('Lens',(x,y,z-.029),(.93*rad,.93*rad,.008),.9)
    x,y,z=housing(.91,.62,.029)
    mesh.prefix='Left' if s<0 else 'Right'
    pad('Amber',(x,y,z),(.012,.037,.012),.55)
    mesh.prefix='Coachwork'
    x,y,z=face(-1,s*.695,.232,.034)
    ring('Chrome',(x,y,z),.038,.004)
    pad('Chrome',(x,y,z),(.036,.036,.014),1)
    pad('Lens',(x,y,z-.009),(.036,.036,.014),1)
    def tail(u,v,d=.011):
        return face(1,s*(.635+.32*u+.013*sin(v*pi)),.566+.414*v,d)
    grid('Red',seq(32),seq(16),tail,s<0)
    grid('Alloy',seq(32),[.073,.24],lambda u,t:tail(u,t,.016),s<0)
    mesh.prefix='Left' if s<0 else 'Right'
    grid('Amber',seq(12),[.084,.227],lambda u,t:tail(.55+.43*u,t,.021),s<0)
    mesh.prefix='Coachwork'
    for i in range(28):
        line('Lens',[tail(i/28,.077,.019),tail(i/28,.234,.019)],.002)
    x,y,z=tail(.425,.594,.025)
    for radius,finish,r in [(.096,'Seal',.006),(.089,'Chrome',.006),(.07,'Tail',.014),(.048,'Red',.007)]:
        line(finish,((x+radius*cos(t*TAU),y+radius*sin(t*TAU),z-s*.26*radius*cos(t*TAU)) for t in seq(64)),r,10)
    pad('Tail',(x,y,z+.009),(.043,.043,.018),1)
    line('Seal',(face(1,s*(.604+.015*t),.53+.47*t,.003) for t in seq(20)),.003)
    pad('Seal',(0,.428 if s<0 else .345,-1.993 if s<0 else 1.967),(.266,.068,.012))
    pad('Ivory' if s<0 else 'Plate',(0,.428 if s<0 else .345,-2.006 if s<0 else 1.980),(.258,.056,.004))
    y,z=(.696,-2.006) if s<0 else (.812,1.932)
    pad('Seal',(0,y,z),(.078,.078,.011),1)
    ring('Chrome',(0,y,z+s*.011),.07,.006)
    for path in [[(-.028,.055),(0,.005),(.028,.055)],[(-.058,.024),(-.028,-.05),(0,-.005),(.028,-.05),(.058,.024)]]:
        line('Chrome',((a,y+b,z+s*.014) for a,b in path),.005)
pad('Satin',(0,.684,1.929),(.12,.021,.014))
ring('Alloy',(-.54,.157,1.904),.031,.004)
pad('Shadow',(-.54,.157,1.904),(.03,.03,.002),1)

# Right-hand-drive cabin. Keep the central sightline clear for the inspection camera.
mesh.prefix='Cabin'
pad('Shadow',(0,.255,.125),(.697,.067,1.42))
pad('Hide',(0,.822,1.429),(.659,.061,.274))
grid('Liner',us,seq(24),lambda u,t:(roof(u,t)[0]*.991,roof(u,t)[1]-.032,roof(u,t)[2]))
for s in [-1,1]:
    for k in (0,-1):
        line('Liner',((x-s*.033,y-.009,z) for x,y,z in
            [window(s,pillars(t)[k]+(.028 if k==0 else -.047),t) for t in seq(26)]),.021,12)
    pad('Liner',(s*.322,1.335,-.164),(.233,.018,.078))
    line('Seal',((s*.675,1.245,.096),(s*.697,.57,.135)),.022)
    for door in [-.4,.604]:
        pad('Grain',(s*.714,.61,door),(.052,.247,.476))
        pad('Weave',(s*.667,.653,door),(.013,.104,.339),.54)
        pad('Hide',(s*.634,.577,door),(.052,.039,.298))
        pad('Seal',(s*.658,.762,door-.176),(.022,.038,.091))
        line('Aluminium',[(s*.633,.754,door-.223),(s*.624,.765,door-.127)],.009)
        ring('Satin',(s*.658,.443,door-.273),.084,.006,0)
        pad('Shadow',(s*.66,.443,door-.273),(.008,.079,.079),1)
    for z in [.255,1.115]:
        x=s*.338
        pad('Hide',(x,.448,z-.201),(.245,.066,.254))
        pad('Weave',(x,.499,z-.213),(.159,.033,.216))
        pad('Hide',(x,.772,z),(.237,.289,.075),.51)
        pad('Weave',(x,.782,z-.072),(.158,.242,.024),.49)
        for sign in [-1,1]:
            pad('Grain',(x+sign*.193,.768,z-.072),(.051,.256,.066),.58)
            pad('Grain',(x+sign*.193,.491,z-.217),(.051,.059,.202),.52)
            line('Thread',[(x+sign*.158,.59,z-.109),(x+sign*.158,.96,z-.109)],.0015)
            line('Chrome',[(x+sign*.063,1.02,z),(x+sign*.063,1.138,z)],.006)
        for y in [.67,.86]:
            line('Hide',[(x-.14,y,z-.096),(x+.14,y,z-.096)],.002)
        pad('Weave',(x,1.164,z+.007),(.135,.09,.074),.54)
        pad('Shadow',(s*.084,.503,z-.062),(.022,.045,.027))
        pad('Red',(s*.084,.548,z-.062),(.017,.005,.018))
pad('Hide',(0,.719,1.105),(.165,.28,.074))
pad('Hide',(0,.453,.91),(.165,.065,.244))
pad('Carpet',(0,.345,-.747),(.674,.144,.105))
for side_sign in [-1,1]:
    x=side_sign*.377
    pad('Carpet',(x,.322,-.361),(.26,.016,.312))
    pad('Mat',(x,.34,-.364),(.215,.009,.235))
    for j in range(-9,10):
        line('Carpet',[(x+.02*j,.35,-.53),(x+.02*j,.35,-.207)],.0028,5)
for x,w,y in [(.321,.054,.408),(.474,.026,.395)]:
    line('Satin',[(x,.521,-.6),(x,y,-.471)],.009)
    pad('Seal',(x,y,-.462),(w,.034,.011))
    for j in range(-2,3):
        line('Mat',[(x-w*.9,y+j*.011,-.45),(x+w*.9,y+j*.011,-.45)],.002)

# Wraparound dash, instrument binnacle and four individually louvred vents.
mesh.prefix='Dashboard'
pad('Grain',(0,.749,-.715),(.699,.121,.243),.44,48)
pad('Hide',(0,.565,-.692),(.658,.142,.192))
pad('Satin',(-.341,.598,-.482),(.206,.102,.019))
pad('Seal',(-.34,.649,-.46),(.063,.013,.006))
line('Aluminium',[(-.535,.719,-.463),(-.15,.719,-.463)],.003)
pad('Seal',(.339,.874,-.662),(.204,.113,.165),.66,36)
pad('Instrument',(.339,.873,-.501),(.171,.079,.011))
for x in [.255,.422]:
    ring('Aluminium',(x,.881,-.481),.063,.0035)
    pad('Shadow',(x,.881,-.484),(.061,.061,.006),1)
    for i in range(41):
        a=-.76*pi+1.52*pi*i/40
        line('Dial',[(x+r*sin(a),.881+r*cos(a),-.476) for r in [.053,.042 if not i%5 else .048]],.00083,4)
    mesh.prefix='Tach' if x<.3 else 'Speed'
    line('Needle',[(x,.881,-.473),(x-.037,.849,-.473)],.0016)
    mesh.prefix='Dashboard'
    pad('Satin',(x,.881,-.471),(.008,.008,.003))
pad('Display',(.339,.874,-.478),(.018,.02,.002))
for j in [-1,1]:
    pad('Seal',(j*.12,.625,-.434),(.004,.083,.002))
line('Aluminium',[(-.109,.556,-.449),(.109,.556,-.449)],.0016)
pad('Carpet',(0,.415,-.448),(.11,.036,.011))
for x in [-.594,-.064,.064,.594]:
    pad('Satin',(x,.784,-.488),(.059,.045,.023))
    pad('Shadow',(x,.784,-.465),(.052,.037,.008))
    for i in range(-3,4):
        pad('Switch',(x,.784+i*.009,-.455),(.05,.0026,.005),.25,10)
    pad('Aluminium',(x,.783,-.449),(.011,.004,.002))
pad('Red',(0,.781,-.451),(.008,.014,.006))
pad('Grain',(0,.558,-.521),(.145,.178,.06))
pad('Switch',(0,.628,-.452),(.123,.074,.018))
pad('Display',(0,.636,-.429),(.079,.029,.006))
pad('Shadow',(0,.68,-.431),(.084,.002,.005))
for i in range(6):
    pad('Seal',(-.073+i*.029,.588,-.427),(.013,.009,.003),.24,10)
for x in [-.099,.099]:
    ring('Aluminium',(x,.632,-.425),.017,.002)
    pad('Satin',(x,.632,-.425),(.016,.016,.009),.79)
for x in [-.077,0,.077]:
    ring('Aluminium',(x,.503,-.451),.031,.0025)
    pad('Seal',(x,.503,-.445),(.029,.029,.022),.74)
    line('Ivory',[(x,.52,-.425),(x,.528,-.425)],.0016)
    for i in range(-5,6):
        a=i*.46
        pad('Ivory',(x+.035*sin(a),.503+.035*cos(a),-.455),(.001,.001,.001),1,6)

# Automatic selector, console and parking brake.
pad('Grain',(0,.36,-.032),(.112,.075,.485))
pad('Aluminium',(0,.439,-.245),(.084,.013,.124))
pad('Satin',(0,.45,-.245),(.076,.009,.116))
pad('Seal',(0,.46,-.245),(.019,.004,.088))
mesh.prefix='Selector'
line('Chrome',[(0,.462,-.29),(0,.566,-.273)],.012)
pad('Hide',(0,.585,-.274),(.036,.037,.05),.67)
pad('Aluminium',(0,.616,-.277),(.021,.008,.031))
mesh.prefix='Dashboard'
line('Hide',[(.027,.437,.133),(.027,.494,-.078)],.018)
for x in [-.046,.046]:
    line('Seal',(
        (x+.038*cos(t*TAU),.44,.172+.038*sin(t*TAU)) for t in seq(28)),.004)

# Wheel rim, leather grips, hub and stalks.
mesh.prefix='Column'
line('Seal',[(.338,.781,-.53),(.338,.825,-.299)],.049,20)
mesh.prefix='Helm'
line('Hide',((.338+.177*cos(a*TAU),.83+.17*sin(a*TAU),-.302-.052*sin(a*TAU))
              for a in seq(92)),.018,14)
for s in [-1,1]:
    mesh.prefix='Column'
    line('Satin',[(.338+s*.044,.829,-.408),(.338+s*.22,.88,-.412)],.009)
    pad('Seal',(.338+s*.211,.88,-.412),(.031,.012,.013))
    mesh.prefix='Helm'
    pad('Hide',(.338+s*.115,.837,-.30),(.052,.024,.015))
    pad('Hide',(.338+s*.169,.87,-.317),(.023,.043,.02),.72)
    line('Hide',[(.338+s*.045,.80,-.295),(.338+s*.052,.669,-.252)],.017,12)
pad('Grain',(.338,.824,-.287),(.089,.074,.034),.57,36)
pad('Seal',(.338,.832,-.253),(.029,.029,.004),1)
ring('Chrome',(.338,.832,-.248),.027,.002)
for path in [[(-.011,.022),(0,.002),(.011,.022)],[(-.022,.01),(-.011,-.02),(0,-.002),(.011,-.02),(.022,.01)]]:
    line('Chrome',((.338+x,.832+y,-.247) for x,y in path),.0019)
mesh.prefix='Cabin'
line('Satin',[(0,1.342,-.295),(0,1.257,-.365)],.012)
pad('Seal',(0,1.246,-.365),(.11,.034,.018))
pad('Mirror',(0,1.246,-.347),(.102,.027,.003))

# Author a single wheel. Blender and glTF instances share geometry.
mesh.prefix='Wheel'
def lathe(mat,profile,n=88):
    grid(mat,seq(n),range(len(profile)),lambda t,i:(profile[i][0],
         profile[i][1]*cos(t*TAU),profile[i][1]*sin(t*TAU)))
lathe('Rubber',[(-.081,.184),(-.099,.22),(-.10,.269),(-.086,.291),(-.071,.296),
                (.071,.296),(.086,.291),(.10,.269),(.102,.24),(.098,.206),(.092,.188)])
for a in range(68):
    for s in [-1,1]:
        def block(t,v):
            u=(a+.78*v+.44*t)*TAU/68
            r=.299-.006*t**5
            return s*(.004+.079*t),r*cos(u),r*sin(u)
        grid('Tread',seq(5),[0,1],block,s<0)
for r in [.216,.22,.267,.269]:
    ring('Tread',(.101,0,0),r,.0012,0,72)
lathe('Alloy',[(-.084,.18),(.073,.18),(.089,.197),(.103,.198),(.106,.194),(.099,.183),(.072,.17),(-.084,.17)])
lathe('Disc',[(.033,.032),(.033,.145),(.053,.145),(.053,.032)])
for r in [.111,.128,.14]:
    ring('Satin',(.053,0,0),r,.0007,0,60)
pad('Satin',(.059,.085,-.098),(.021,.055,.035))
for i in range(5):
    a=TAU*i/5
    for s in [-1,1]:
        def spoke(t,u):
            r=.041+u*.147
            angle=a+s*(.179+.053*u)
            w=(.012+.007*u**4+.006*(1-u)**4)*cos(t*TAU)
            return (.083+.011*sin(pi*u)+.011*sin(t*TAU),
                    r*cos(angle)-w*sin(angle),r*sin(angle)+w*cos(angle))
        grid('Alloy',seq(16),seq(10),spoke)
    pad('Seal',(.102,.041*cos(a),.041*sin(a)),(.006,.011,.011),1,12)
    pad('Chrome',(.108,.041*cos(a),.041*sin(a)),(.004,.006,.006),.6,8)
pad('Alloy',(.087,0,0),(.017,.059,.059),.78)
pad('Seal',(.105,0,0),(.004,.028,.028),1)
ring('Chrome',(.109,0,0),.025,.002,0)
for path in [[(-.009,.019),(0,.002),(.009,.019)],[(-.02,.01),(-.01,-.018),(0,-.002),(.01,-.018),(.02,.01)]]:
    line('Alloy',((.11,b,a) for a,b in path),.0018)

# Tile sizes in metres. Planar UVs follow the dominant face normal so that
# the seat weave keeps the same scale on the cushion and the backrest.
tiles={'Black':.56,'Grain':.29,'Weave':.22,'Hide':.24,'Rubber':.32,'Satin':.35}
mesh.build(colors)
for obj in list(bpy.context.scene.objects):
    bm=bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm,verts=list(bm.verts),dist=.00008)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    for e in bm.edges:
        if e.is_manifold and e.calc_face_angle()>.75:
            e.smooth=False
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    material=obj.data.materials[0].name
    if material in tiles:
        uv=obj.data.uv_layers.new(name='Surface').data
        for face in obj.data.polygons:
            axis=max(range(3),key=lambda i:abs(face.normal[i]))
            a,b=[(1,2),(0,2),(0,1)][axis]
            for j in face.loop_indices:
                v=obj.data.vertices[obj.data.loops[j].vertex_index].co
                uv[j].uv=(v[a]/tiles[material],v[b]/tiles[material])
    if obj.name.startswith('Wheel_'):
        for i,(s,z) in enumerate([(1,-AX),(-1,-AX),(1,AX),(-1,AX)]):
            wheel=obj.copy() if i else obj
            if i: bpy.context.collection.objects.link(wheel)
            wheel.location=(s*.719,-z,.299)
            wheel.scale.x=s

def text(label,loc,height,side,mat):
    bpy.ops.object.text_add(location=(loc[0],-loc[2],loc[1]),rotation=(pi/2,0,pi if side<0 else 0))
    ob=bpy.context.object
    ob.data.body=label
    ob.data.align_x='CENTER'
    ob.data.align_y='CENTER'
    ob.data.size=height
    ob.data.extrude=.0009 if height>.03 else .00023
    ob.data.bevel_depth=.00033 if height>.03 else 0
    ob.data.resolution_u=4 if height>.03 else 2
    if mat not in bpy.data.materials:
        material=bpy.data.materials.new(mat)
        material.diffuse_color=(*(v/255 for v in bytes.fromhex(colors[mat])),1)
    ob.data.materials.append(bpy.data.materials[mat])
    bpy.ops.object.convert(target='MESH')
text('EBB 106',(0,.428,-2.011),.104,-1,'Seal')
bpy.context.object.name='PlateFront'
text('EBB 106',(0,.345,1.985),.104,1,'Seal')
bpy.context.object.name='PlateRear'
text('P O L O',(.365,.641,1.912),.039,1,'Chrome')
text('1.6',(-.409,.641,1.91),.041,1,'Chrome')
text('FM   98.6',(0,.636,-.421),.023,1,'LCD')
text('07:30',(.339,.88,-.474),.011,1,'LCD')
text('P',(.339,.865,-.474),.012,1,'LCD')
for x,label in [(-.077,'TEMP'),(0,'FAN'),(.077,'AIR')]:
    text(label,(x,.544,-.448),.008,1,'Dial')
for i,c in enumerate('PRNDS'):
    text(c,(.046,.466,-.316+i*.034),.018,1,'Ivory' if i else 'Red')
    bpy.context.object.rotation_euler.x=0
for x,unit,mult in [(.255,'x1000',1),(.422,'km/h',30)]:
    for j in range(9):
        a=(j-4)*.19*pi
        text(str(j*mult),(x+.035*sin(a),.881+.035*cos(a),-.474),.009,1,'Dial')
    text(unit,(x,.868,-.474),.007,1,'Dial')
# One draw per label finish instead of one mesh per gauge number.
for finish in ['Dial','LCD','Ivory','Red']:
    group=[o for o in bpy.context.scene.objects if o.name.startswith('Text') and o.data.materials[0].name==finish]
    if len(group)>1:
        bpy.ops.object.select_all(action='DESELECT')
        for ob in group: ob.select_set(True)
        bpy.context.view_layer.objects.active=group[0]
        bpy.ops.object.join()
        group[0].name='Markings_'+finish

# Raised characters around the shoulder, merged into one instanced mesh.
letters=[]
for label,start in [('195 / 55 R15',0),('RADIAL   TUBELESS',pi)]:
    for i,ch in enumerate(label):
        if ch==' ': continue
        a=start+(i-(len(label)-1)/2)*.077
        text(ch,(.102,.245*cos(a),-.245*sin(a)),.021,1,'Satin')
        ob=bpy.context.object
        ob.rotation_euler=(pi/2,a,pi/2)
        letters.append(ob)
bpy.ops.object.select_all(action='DESELECT')
for ob in letters: ob.select_set(True)
bpy.ops.object.join()
ob=bpy.context.object
ob.name='Sidewall'
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
for i,(s,z) in enumerate([(1,-AX),(-1,-AX),(1,AX),(-1,AX)]):
    item=ob.copy() if i else ob
    if i: bpy.context.collection.objects.link(item)
    item.location=(s*.719,-z,.299)
    item.rotation_euler.z=pi if s<0 else 0
def texture_nodes(mat,shader):
    # Deterministic, seamless microrelief baked into the asset itself.
    rng=np.random.default_rng(1969+list(tiles).index(mat.name))
    n=512 if mat.name=='Weave' else 256
    y,x=np.mgrid[:n,:n]*TAU/n
    noise=rng.standard_normal((n,n))
    height=(noise+sum(np.roll(noise,i,a) for a in (0,1) for i in (-1,1)))*.045
    if mat.name=='Weave':
        height+=.32*np.cos(74*x)*np.cos(74*y)+.16*np.sin(37*x+74*y)
    elif mat.name=='Black':
        height=.008*noise+.009*np.sin(38*x)*np.sin(42*y)
    elif mat.name=='Grain':
        height+=.104*np.sin(34*x+np.sin(y*17))*np.sin(27*y+np.cos(x*12))
    elif mat.name=='Satin':
        height*=.38
    dx,dy=[np.roll(height,1,a)-np.roll(height,-1,a) for a in (1,0)]
    length=np.sqrt(dx*dx+dy*dy+1)
    rgba=np.stack([.5+.5*dx/length,.5+.5*dy/length,.5+.5/length,np.ones_like(x)],axis=-1)
    image=bpy.data.images.new(mat.name+'_relief',n,n,alpha=False)
    image.colorspace_settings.name='Non-Color'
    image.pixels.foreach_set(rgba.astype('float32').ravel())
    image.pack()
    nodes=mat.node_tree.nodes
    link=mat.node_tree.links.new
    tex=nodes.new('ShaderNodeTexImage')
    tex.image=image
    tex.location=(-740,0)
    normal=nodes.new('ShaderNodeNormalMap')
    normal.location=(-400,0)
    link(tex.outputs['Color'],normal.inputs['Color'])
    link(normal.outputs['Normal'],shader.inputs['Normal'])

for mat in bpy.data.materials:
    mat.use_backface_culling=False
    mat.metallic={'Black':.46,'Chrome':.94,'Alloy':.79,'Disc':.78,'Mirror':1}.get(mat.name,.02)
    mat.roughness={'Black':.19,'Chrome':.115,'Alloy':.26,'Disc':.39,'Glass':.06,'Lens':.07,
                   'Mirror':.04,'Red':.18,'Tail':.16,'Rubber':.71,'Tread':.91}.get(mat.name,.54)
    if mat.name in ['Glass','Lens']:
        mat.diffuse_color[3]=.37 if mat.name=='Glass' else .16
    # Blender's glTF exporter reads the shader graph, not the viewport swatch.
    if bpy.app.version<(5,0,0): mat.use_nodes=True
    shader=mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=mat.diffuse_color
    shader.inputs['Metallic'].default_value=mat.metallic
    shader.inputs['Roughness'].default_value=mat.roughness
    if mat.name in tiles:
        texture_nodes(mat,shader)
    if mat.name in ['Glass','Lens']:
        shader.inputs['Alpha'].default_value=mat.diffuse_color[3]
        mat.surface_render_method='BLENDED'
    if mat.name=='Black':
        shader.inputs['Coat Weight'].default_value=1
        shader.inputs['Coat Roughness'].default_value=.085
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'scripts/PoloStudio.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/rally/polo-studio.glb'),export_format='GLB',
                          export_yup=True,export_materials='EXPORT',export_cameras=False,export_lights=False)

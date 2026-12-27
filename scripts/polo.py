"""Build the original five-door Polo for Red Earth Rally with Blender 5.3.
Run in a fresh Python process with bpy, or blender -b -P scripts/polo.py.
Dimensions in metres. Work in game axes and convert to Blender when writing.
"""
from math import sin, cos, pi, sqrt, exp
from pathlib import Path
import bpy
import sys
sys.path.insert(0,str(Path(__file__).resolve().parent))
import rally_mesh as mesh
from rally_mesh import grid, tube, oval, seq
mesh.batches.clear()
mesh.prefix='Body'

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
palette = {
    'Onyx': '151922', 'Glass': '31435a', 'Rubber': '101319', 'Chrome': 'd7dce0',
    'Trim': '292d32', 'Rear': '900317', 'Stop': 'ce0a13', 'BrakeBar': 'ea2022',
    'Lens': 'b6ced9', 'BeamL': 'fff9de', 'BeamR': 'fff9de',
    'SignalL': 'bc641e', 'SignalR': 'bc641e', 'Cloth': '454852', 'Leather': '232731',
    'Tyre': '202022', 'Alloy': 'c3c8d0', 'Rotor': '77797c', 'Tread': '151518',
}
# Continuous shoulder line and wheel openings with rolled lips.
def belt(z):
    return .931+.036*z-.132*max(0,-z-.91)-.052*max(0,z-1.42)
def width(z):
    return .825-.038*(z/1.8)**6+.012*exp(-((abs(z)-1.23)/.35)**2)
def bottom(z):
    dz = abs(abs(z)-1.227)
    return .294+sqrt(max(0,.343**2-dz**2)) if dz<=.343001 else .17
def flank(s,z,t):
    h=bottom(z)
    y=h+(belt(z)-h)*t
    bulge=.021*exp(-((sqrt((abs(z)-1.227)**2+(y-.294)**2)-.35)/.04)**2)
    # A soft crease at handle height and a concave rocker panel.
    shoulder=.009*exp(-((y-.78-.033*z)/.055)**2)
    rocker=.015*exp(-((y-.354)/.094)**2)*exp(-(z/.854)**6)
    x=width(z)-.051*(1-t)**7-.062*t**8+.009*sin(t*pi)+bulge+(shoulder-rocker)*sin(pi*t)
    return (s*x,y,z)

levels=[0,.025,.06,.12,.22,.36,.49,.6,.73,.8,.86,.9,.94,.97,.99,1]
zs=set([-1.8+3.6*i/60 for i in range(61)])
for a in [-1.227,1.227]:
    zs.update(a+.343*cos(t*pi) for t in seq(38))
    zs.update([a-.345,a+.345])
for s in [-1,1]:
    grid('Onyx',sorted(zs),levels,lambda z,t:flank(s,z,t),s>0)
    for a in [-1.227,1.227]:
        arch=[flank(s,a+.343*cos(t*pi),0) for t in seq(38)]
        tube('Onyx',arch,.013)
        grid('Rubber',range(len(arch)),[0,1],lambda i,k:(arch[i][0]*(1-.38*k),*arch[i][1:]),s<0)
    for z in [-.838,.195,1.128]:
        tube('Rubber',[(x+s*.002,y,Z) for x,y,Z in [
            flank(s,z-(.275*(1-t)**2 if z>1 else .035*sin(t*pi)),t) for t in levels]],.004)
    for z in [.035,.94]:
        oval('Trim',(s*.832,.805+.035*z,z),(.011,.043,.084))
        oval('Onyx',(s*.851,.817+.035*z,z),(.019,.019,.083),power=.6)
        tube('Chrome',[(s*.868,.823+.035*z,z-.063),(s*.868,.823+.035*z,z+.054)],.0026)
    oval('Trim',(s*.836,.456,0),(.012,.022,.846),power=.32)
    oval('Onyx',(s*.794,.185,0),(.036,.031,.871),power=.36)
    oval('SignalL' if s<0 else 'SignalR',(s*.838,.716,-.914),(.011,.017,.045))

# Radiused bumper corners and hood, sharing the same shoulder edge.
us=[sin(pi*(u-.5)) for u in seq(44)]
def end(s,u,t):
    x,y,z=flank(1,s*1.8,t)
    depth=.158-.042*(1-t)**6-.024*t**9+.022*exp(-((t-.36)/.088)**2)
    return (u*x,y+.039*t**4*(1-u*u),z+s*depth*max(0,1-u**4)**.42)
for s in [-1,1]:
    grid('Onyx',us,levels,lambda u,t:end(s,u,t),s<0)
    def deck(u,v):
        x,y,z=end(s,u,1)
        Z=s*1.8*(1-v)+(-.99 if s<0 else 1.77)*v
        X,Y,_=flank(1,Z,1)
        crown=(1-u*u)*(.039+.026*sin(v*pi))
        if s<0:
            crown+=.017*exp(-((abs(u)-.57-.13*v)/.1)**2)*sin(v*pi)
        return (u*X,Y+crown,Z+(z-s*1.8)*(1-v)+s*.034*(1-u*u)*v)
    grid('Onyx',us,seq(18),deck,s<0)
    for side in [-1,1]:
        if s<0:
            tube('Rubber',[deck(side*(.48+.22*t),t) for t in seq(20)],.004)
    tube('Trim',[end(s,u,.42) for u in us],.023,12)
    tube('Rubber',[end(s,u,.035) for u in us],.033,10)

# Tapered greenhouse. Glass and gaskets lie on the same curved surface.
def rail(z):
    return 1.404-.052*(z-.51)**2
def side(s,z,t):
    y=belt(z)*(1-t)+rail(z)*t
    x=(width(z)-.062)*(1-t)+(.635-.018*(z-.51)**2)*t+.023*sin(pi*t)
    return s*x,y,z
def ends(t):
    return -.99+.684*t-.028*sin(pi*t),1.77-.347*t+.028*sin(pi*t)
def pane(s,u,t):
    z=ends(t)[s>0]
    x,y,_=side(1,z,t)
    return x*u,y+(.039+.013*t)*(1-u*u)+.014*sin(t*pi)*(1-u*u),z+s*(1-u*u)*(.034+.062*sin(t*pi))
for s in [-1,1]:
    for a,b,mat in [(0,.048,'Onyx'),(.048,.074,'Rubber'),(.074,.91,'Glass'),(.91,.933,'Rubber'),(.933,1,'Onyx')]:
        ts=[a+(b-a)*i for i in seq(14 if mat=='Glass' else 3)]
        for lo,hi,finish in [(-1,-.954,'Onyx'),(-.954,-.928,'Rubber'),(-.928,.928,mat),(.928,.954,'Rubber'),(.954,1,'Onyx')]:
            grid(finish,[lo+(hi-lo)*q for q in seq(24 if hi-lo>1 else 2)],ts,lambda u,t:pane(s,u,t),s<0)
    def splits(t):
        f,r=ends(t)
        return [f,f+.079,f+.098,.146,.249,1.169-.065*t,1.198-.065*t,1.43-.155*t,1.454-.155*t,r]
    for i,mat in enumerate(['Onyx','Rubber','Glass','Rubber','Glass','Rubber','Glass','Rubber','Onyx']):
        for a,b,m in [(0,.049,'Onyx'),(.049,.077,'Rubber'),(.077,.9,mat),(.9,.926,'Rubber'),(.926,1,'Onyx')]:
            def point(u,t):
                aa,bb=splits(t)[i:i+2]
                return side(s,aa+(bb-aa)*u,t)
            grid(m,seq(10 if mat=='Glass' else 3),[a+(b-a)*q for q in seq(10 if b-a>.5 else 2)],point,s>0)
    tube('Onyx',[side(s,ends(t)[0],t) for t in seq(16)],.019)
    tube('Onyx',[side(s,ends(t)[1],t) for t in seq(16)],.021)
    tube('Rubber',[(s*.742,.944,-.739),(s*.865,.981,-.69)],.031)
    oval('Onyx',(s*.89,.998,-.704),(.11,.064,.082),power=.76)
    oval('Lens',(s*.896,.997,-.65),(.091,.048,.026),power=.7)
def roof(u,v):
    f,r=ends(1)
    x,y,z=side(1,f+(r-f)*v,1)
    return (u*x,y+.052*(1-u*u),z+.034*(2*v-1)*(1-u*u))
grid('Onyx',us,seq(26),roof,True)
tube('Rubber',[(0,1.436,1.138),(0,1.612,1.493)],.006)
oval('Rubber',(0,1.441,1.133),(.03,.022,.052))
oval('Onyx',(0,1.372,1.483),(.63,.031,.082),power=.55)
oval('BrakeBar',(0,1.364,1.563),(.204,.014,.008),power=.45)
tube('Rubber',[pane(1,-.65*u,.142+.059*u) for u in seq(14)],.012)

# Seat silhouettes, headrests, dash and parcel shelf behind tinted glass.
oval('Rubber',(0,.225,0),(.625,.076,1.73),power=.26)
oval('Leather',(0,.842,-.74),(.744,.111,.257),power=.42)
oval('Leather',(0,.929,1.49),(.69,.072,.284),power=.42)
oval('Leather',(0,.649,.431),(.719,.203,1.027),power=.34)
for s in [-1,1]:
    for z in [.239,1.149]:
        oval('Leather',(s*.354,.832,z),(.26,.248,.094),power=.56)
        oval('Cloth',(s*.354,1.159,z+.026),(.144,.101,.077),power=.58)
        for x in [.295,.413]:
            tube('Chrome',[(s*x,1.01,z),(s*x,1.133,z+.02)],.008)
tube('Leather',[(.355+.177*cos(t*pi*2),.994+.161*sin(t*pi*2),-.443-.071*sin(t*pi*2)) for t in seq(36)],.018)

# Sculpted twin-reflector headlamps. Reflector elements follow the swept housing.
for s in [-1,1]:
    signal='SignalL' if s<0 else 'SignalR'
    oval('Rubber',(s*.54,.654,-1.922),(.216,.106,.044),slope=.324*s,power=.57)
    oval('Chrome',(s*.54,.654,-1.933),(.208,.097,.042),slope=.324*s,power=.62)
    for x,r in [(.446,.068),(.612,.084)]:
        y=.652+(x-.48)*.14
        z=-1.976+(x-.54)*.324
        for scale,depth,mat in [(1,0,'Trim'),(.91,.006,'Chrome'),(.756,.011,'Lens'),(.57,.016,'BeamL' if s<0 else 'BeamR'),(.32,.021,'Chrome')]:
            oval(mat,(s*x,y,z-depth),(r*scale,r*scale,.013),slope=.324*s)
    oval(signal,(s*.721,.697,-1.909),(.019,.055,.011),slope=.324*s)
    oval('Lens',(s*.54,.655,-1.959),(.217,.104,.059),slope=.324*s,power=.69)
    oval('Rubber',(s*.553,.311,-1.938),(.159,.069,.031),slope=.194*s,power=.54)
    oval('Chrome',(s*.564,.308,-1.969),(.048,.048,.01),slope=.194*s)
    oval('Lens',(s*.564,.308,-1.978),(.04,.04,.012),slope=.194*s)
    # Wraparound red lens, chrome reflector rings and a clear indicator strip.
    oval('Rear',(s*.636,.796,1.912),(.14,.19,.064),slope=-s*.336,power=.52)
    for y in [.712,.886]:
        for r,depth,mat in [(.087,0,'Rear'),(.077,.005,'Stop'),(.06,.011,'Rear'),(.052,.013,'Stop')]:
            oval(mat,(s*.633,y,1.967+depth),(r,r,.012),slope=-s*.336)
    oval(signal,(s*.635,.798,1.987),(.111,.02,.009),slope=-s*.336,power=.47)
    # Fine prism highlights in the rear lens and a raised perimeter seal.
    for j in range(7):
        y=.852+j*.011
        tube('Rear',[(s*x,y,1.995-.336*(x-.636)) for x in [.59,.676]],.0016,5)
    oval('Rear',(s*.623,.303,1.936),(.096,.018,.018),slope=-s*.24,power=.5)
    tube('Rubber',[(s*.508,.977,1.937),(s*.493,.58,1.955),(s*.46,.554,1.955),(0,.554,1.96)],.005)
# Rolled edge below the hatch and a narrow highlight along the rear bumper.
tube('Trim',[(u*.74,.517,1.973-.053*u**4) for u in us],.012)
tube('Onyx',[(u*.73,.372,1.97-.054*u**4) for u in us],.018)
for s in [-1,1]:
    tube('Trim',[(s*.59,.231,1.934),(s*.4,.21,1.949),(0,.206,1.952)],.018)
    for i in range(5):
        tube('Rear',[(s*x,.679+i*.016,1.995-.336*(x-.636)) for x in [.592,.677]],.002)
oval('Trim',(0,.647,1.956),(.299,.083,.012),power=.39)
oval('Trim',(0,.741,1.965),(.12,.018,.012),power=.5)
oval('Chrome',(-.487,.175,1.932),(.049,.038,.078))
oval('Rubber',(-.487,.175,2.002),(.043,.033,.014))
for y,w,h,d in [(.628,.351,.127,-1.955),(.308,.392,.074,-1.968)]:
    oval('Rubber',(0,y,d),(w,h,.024),power=.33)
    for i in [-2,-1,0,1,2]:
        tube('Trim',[(w*u*.95,y+h*i*.34,d-.027+.009*u*u) for u in us],.007)
oval('Trim',(0,.47,-1.992),(.279,.065,.014),power=.4)

# One right-hand wheel, reflected at runtime. Axis is local X.
mesh.prefix='Wheel'
def lathe(mat,profile,n=48):
    def pt(t,i):
        x,r=profile[i]
        return x,r*cos(t*2*pi),r*sin(t*2*pi)
    grid(mat,seq(n),range(len(profile)),pt)
lathe('Tyre',[(-.083,.185),(-.097,.211),(-.101,.247),(-.096,.279),(-.085,.292),
              (-.068,.297),(.068,.297),(.085,.292),(.096,.279),(.101,.247),(.097,.211),(.083,.185)])
for i in range(42):
    a=i*2*pi/42
    for h in [-1,1]:
        grid('Tread',[0,.5,1],[0,1],lambda u,v:(h*(.008+.076*u),(.298-.005*u**4)*cos(a+.065*v+.062*u),(.298-.005*u**4)*sin(a+.065*v+.062*u)))
lathe('Alloy',[(-.083,.189),(.078,.189),(.097,.199),(.101,.193),(.096,.183),(.069,.178)])
lathe('Rotor',[(.032,.001),(.032,.145),(.051,.145),(.051,.001)])
lathe('Alloy',[(.058,.001),(.067,.061),(.096,.063),(.107,.046),(.108,.001)])
for i in range(5):
    a=i*.4*pi
    oval('Rubber',(.108,.042*cos(a),.042*sin(a)),(.005,.008,.008),10,6)
    for h in [-1,1]:
        def spoke(t,u):
            ang=a+h*(.109+u*.104)
            r=.048+.141*u
            b=.018-.005*u+.004*u**4
            lateral=b*copysign(abs(cos(t*2*pi))**.55,cos(t*2*pi))
            return (.082+.009*sin(u*pi)+.012*sin(t*pi*2),r*cos(ang)-lateral*sin(ang),r*sin(ang)+lateral*cos(ang))
        grid('Alloy',seq(12),seq(7),spoke)
for r in [.224,.268]:
    tube('Tread',[(.101,r*cos(t*2*pi),r*sin(t*2*pi)) for t in seq(48)],.002)
oval('Trim',(.109,0,0),(.005,.026,.026))

mesh.build(palette)
out=root/'public'/'rally'
out.mkdir(exist_ok=True,parents=True)

bpy.ops.export_scene.gltf(filepath=str(out/'polo-9n3.glb'),export_format='GLB',export_yup=True,export_cameras=False,export_lights=False)


# The runtime instances a single wheel template. Fit all four linked wheels
# for artists opening the editable Blender file.
for obj in list(bpy.context.scene.objects):
    if obj.name.startswith('Wheel_'):
        for i,(side,z) in enumerate([(1,-1.227),(-1,-1.227),(1,1.227),(-1,1.227)]):
            wheel=obj.copy() if i else obj
            if i:
                bpy.context.collection.objects.link(wheel)
            wheel.location=(side*.72,-z,.298)
            wheel.scale.x=side
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'scripts'/'Polo9N3.blend'),compress=True)

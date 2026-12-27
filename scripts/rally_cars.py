"""Generate three original competition cars. Run with Blender bpy or blender -b -P."""
import sys
from math import sin, cos, sqrt, exp, pi
from pathlib import Path
import bpy

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root/'scripts'))
import rally_mesh as mesh
from rally_mesh import grid, tube, oval, seq

# Front axle -1.36, rear axle +1.32. Positive Z points towards the boot.
specs = [
    # paint, stripe, rim, roof, windscreen base/top, rear screen base/top, spokes
    ('cobalt','1048ce','ffcc24','eaa53b',1.496,-1.07,-.35,1.62,.92,12),
    ('ember','d42316','fff4da','c4cad3',1.321,-1.18,-.32,1.74,.56,5),
    ('ivory','fff8dc','058469','c5c7c9',1.432,-.92,-.16,1.98,1.09,8),
]
palette = dict(Glass='283c52',Trim='282a2e',Rubber='101217',Lens='cbd6e0',Chrome='cdd5dd',
               Stop='d41019',Rear='780511',BrakeBar='ff3322',BeamL='fffade',BeamR='fffade',
               Leather='242933',Rotor='787572',Tyre='242326',Tread='161718')

def make(idx, name, base, accent, rim, height, front, a, back, c, spokes):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mesh.batches.clear()
    mesh.prefix='Body'
    palette.update(Paint=base,Stripe=accent,Alloy=rim)
    def pod(mat,x,y,z,w,h,l,p=.48,sl=0):
        oval(mat,(x,y,z),(w,h,l),16,8,sl,p)
    def axle(z):
        return z-1.32 if z>0 else z+1.36
    def belt(z):
        return .956+.035*z-.056*max(0,-z-1.06)-.042*max(0,z-1.46)-(.046 if idx==1 else 0)
    def width(z):
        return .965+.065*exp(-(axle(z)/.55)**4)-.064*(z/2.06)**8
    def side(s,z,t):
        d=abs(axle(z))
        floor=.38+sqrt(max(0,.444**2-d*d)) if d<.44401 else .196
        y=floor+(belt(z)-floor)*t
        x=width(z)-.041*(1-t)**6-.119*t**7+.013*sin(2*pi*t)
        return s*x,y,z
    zs=set(-2+4*u for u in seq(56))
    for center in [-1.36,1.32]:
        zs.update(center+.444*cos(pi*u) for u in seq(28))
        zs.update([center-.446,center+.446])
    heights=[0,.035,.095,.2,.34,.5,.64,.76,.83,.9,.95,.98,1]
    us=[sin((u-.5)*pi) for u in seq(32)]
    for s in [-1,1]:
        grid('Paint',sorted(zs),heights,lambda z,t:side(s,z,t),s>0)
        for wheel in [-1.36,1.32]:
            path=[side(s,wheel+.444*cos(pi*u),0) for u in seq(28)]
            tube('Paint',path,.024)
            grid('Rubber',range(len(path)),[0,1],lambda i,t:(path[i][0]*(1-.39*t),*path[i][1:]),s<0)
            pod('Rubber',s*.926,.268,wheel+.465,.12,.159,.016)
        pod('Trim',s*.951,.211,-.015,.057,.044,.9)
        # Two rising stripes follow the sides, including the wide quarter panels.
        for lo,hi in [(.17,.265),(.29,.307)]:
            def stripe(z,u):
                x,y,_=side(s,z,u+.105*(z+.2)**2)
                return x+s*.005,y,z
            grid('Stripe',[-.9+1.76*v for v in seq(24)],[lo,hi],stripe,s>0)
        for z in ([-.836,.119,.845] if idx==0 else [-.83,.552]):
            tube('Rubber',[(x+s*.003,y,Z) for x,y,Z in [side(s,z+.04*(1-t),t) for t in heights]],.004)
        for z in ([.012,.746] if idx==0 else [.439]):
            x,y,_=side(s,z,.77)
            pod('Trim',x+s*.014,y,z,.02,.024,.085)
        tube('Trim',[(s*.797,.961,-.75),(s*.978,1.011,-.692)],.032)
        pod('Paint',s*1.035,1.026,-.7,.126,.068,.084,.72)
        pod('Lens',s*1.04,1.027,-.64,.106,.056,.033)
        # Rounded end panels and bonnet/deck surfaces.
        def end(u,t):
            x,y,z=side(1,s*2,t)
            return u*x,y+.046*t**6*(1-u*u),z+s*(.183-.062*t**8-.028*(1-t)**5)*max(0,1-u**4)**.48
        grid('Paint',us,heights,end,s<0)
        def deck(u,v):
            x,y,z=end(u,1)
            Z=s*2*(1-v)+(front if s<0 else back)*v
            return (u*(width(Z)-.119),belt(Z)+(1-u*u)*.046+.027*sin(pi*v)*(1-u**4),
                    Z+(z-2*s)*(1-v)+s*.047*(1-u*u)*v)
        grid('Paint',us,seq(18),deck,s<0)
        if s<0:
            for sign in [-1,1]:
                tube('Trim',[deck(sign*(.61+.16*t),t) for t in seq(18)],.004)
                for n in range(4):
                    u=.48*sign
                    x,y,z=deck(u,.37+n*.082)
                    pod('Rubber',x,y+.006,z,.123,.01,.018)
                if idx!=0:
                    grid('Stripe',[sign*.075,sign*.19],seq(18),lambda u,v:(deck(u,v)[0],deck(u,v)[1]+.004,deck(u,v)[2]),sign>0)
        tube('Rubber',[end(u,.023) for u in us],.033)
        tube('Stripe',[end(u,.12) for u in us],.013)
    pod('Rubber',0,.245,0,.769,.077,1.96)
    # Roof and glazing with independently swept A and C pillars.
    def rail(z):
        return height-.059-.077*(z-.34)**2
    def bounds(t):
        return front+(a-front)*t-.032*sin(t*pi),back+(c-back)*t+.045*sin(t*pi)
    def edge(z,t):
        return ((width(z)-.119)*(1-t)+(.705-.039*(z-.35)**2)*t+.027*sin(pi*t),
                belt(z)*(1-t)+rail(z)*t,z)
    def screen(s,u,t):
        x,y,z=edge(bounds(t)[s>0],t)
        return u*x,y+(.046+.013*t)*(1-u*u),z+s*(.047+.056*sin(pi*t))*(1-u*u)
    for s in [-1,1]:
        for low,high,material in [(0,.085,'Trim'),(.085,.91,'Glass'),(.91,.946,'Rubber'),(.946,1,'Paint')]:
            ts=[low+(high-low)*t for t in seq(10 if material=='Glass' else 2)]
            grid(material,us,ts,lambda u,t:screen(s,u,t),s<0)
            def pane(u,t):
                f,r=bounds(t)
                pillar=.16 if idx==0 else .45-.12*t
                posts=[f,f+.102,pillar,pillar+.071,r-.23,r]
                x,y,z=edge(posts[j]*(1-u)+posts[j+1]*u,t)
                return s*x,y,z
            for j,material2 in enumerate(['Paint',material,'Trim',material,'Paint']):
                grid(material2,seq(9),ts,pane,s>0)
        for k in [-1,1]:
            tube('Paint',[screen(s,k,t) for t in seq(14)],.028)
        # Tubular roll cage and racing buckets under the glass.
        tube('Chrome',[(s*.715,.83,1.22),(-s*.644,height-.129,.683)],.022)
        tube('Trim',[(s*.77,.85,.42),(s*.617,height-.1,.42)],.032)
        pod('Leather',s*.39,.881,.253,.253,.244,.101)
        pod('Leather',s*.39,height-.274,.287,.15,.118,.075)
    def roof(u,v):
        x,y,z=edge(a+(c-a)*v,1)
        return u*x,y+.059*(1-u*u),z+.047*(2*v-1)*(1-u*u)
    grid('Paint',us,seq(20),roof,True)
    tube('Trim',[(0,height,.41),(0,height+.221,.65)],.007)
    if idx==0:
        pod('Paint',0,.924,-1.47,.265,.057,.211)
        pod('Rubber',0,.924,-1.642,.222,.033,.039)
        pod('Paint',0,height+.021,.038,.245,.044,.159)
        pod('Trim',0,height+.015,-.089,.21,.028,.044)
    pod('Rubber',0,.865,-.816,.788,.088,.214)
    # Cooling ducts, optical assemblies, rear wing and exhaust.
    pod('Rubber',0,.355,-2.175,.497,.127,.032)
    for k in range(5):
        pod('Trim',0,.268+k*.042,-2.212,.466,.006,.007)
    if idx==0:
        pod('Trim',0,.674,-2.173,.384,.094,.041)
        for k in range(3):
            pod('Rubber',0,.617+k*.051,-2.21,.366,.014,.009)
        pod('Stripe',0,.673,-2.223,.069,.031,.008,.9)
    elif idx==1:
        pod('Rubber',0,.601,-2.18,.414,.039,.025)
        pod('Chrome',0,.599,-2.207,.359,.008,.007)
        pod('Paint',0,.706,-2.168,.407,.069,.027)
    else:
        pod('Trim',0,.674,-2.173,.391,.094,.041)
    pod('Trim',0,.479,-2.205,.292,.06,.009)
    for j in range(5):
        pod('Trim',j*.177-.354,.284,2.197,.012,.086,.047)
    for s in [-1,1]:
        tube('Trim',[(s*.388,.891,2.149),(s*.366,.686,2.183),(s*.341,.493,2.186),(0,.493,2.186)],.005)
    pod('Trim',0,.335,2.163,.764,.094,.039)
    pod('Rubber',0,.585,2.179,.321,.089,.021)
    pod('BrakeBar',0,.88,2.163,.206,.014,.012)
    for s in [-1,1]:
        beam='BeamL' if s<0 else 'BeamR'
        pod('Rubber',s*.692,.361,-2.15,.151,.096,.042,.52,s*.22)
        if idx==1:
            pod('Paint',s*.692,.361,-2.18,.129,.069,.024,.53,s*.22)
            for k in range(3):
                pod('Trim',s*.692,.325+.037*k,-2.205,.103,.009,.01,.48,s*.22)
            pod('Rubber',s*.651,.666,-2.144,.251,.078,.042,.42,s*.26)
            pod(beam,s*.663,.671,-2.188,.201,.037,.012,.43,s*.26)
            pod('Lens',s*.66,.671,-2.199,.233,.066,.024,.48,s*.26)
            pod('Stripe',s*.651,.607,-2.19,.218,.007,.009,.52,s*.26)
        else:
            if idx==0:
                pod('Chrome',s*.69,.361,-2.193,.078,.078,.016,1,s*.22)
                pod('Stripe',s*.69,.361,-2.209,.059,.059,.011,1,s*.22)
            pod('Trim',s*.657,.683,-2.139,.253,.109,.049,.51,s*.27)
            for x in [.548,.755]:
                z=-2.193+(x-.65)*.27
                for rad,d,mat in [(.092,0,'Chrome'),(.075,.007,'Rubber'),(.061,.013,beam),(.032,.024,'Lens')]:
                    pod(mat,s*x,.683,z-d,rad,rad,.014,1,s*.27)
            pod('Lens',s*.657,.683,-2.176,.248,.103,.058,.57,s*.27)
        pod('Rear',s*.649,.742,2.127,.267,.115,.067,.52,-s*.23)
        if idx==1:
            for x in [.545,.759]:
                pod('Stop',s*x,.748,2.206-(x-.65)*.23,.082,.082,.022,1,-s*.23)
        else:
            for k in range(3):
                pod('Stop',s*.65,.69+k*.055,2.205,.229,.017,.009,.42,-s*.23)
        pod('Chrome',s*.604,.259,2.183,.078,.065,.072,1)
        pod('Rubber',s*.604,.259,2.246,.061,.049,.011,1)
        if idx==2:
            for x in [.165,.472]:
                pod('Trim',s*x,.718,-2.236,.15,.15,.082,1)
                pod('Chrome',s*x,.718,-2.301,.125,.125,.025,1)
                pod(beam,s*x,.718,-2.319,.088,.088,.012,1)
                pod('Lens',s*x,.718,-2.324,.111,.111,.011,1)
                for n in [-1,0,1]:
                    pod('Trim',s*x+n*.062,.718,-2.337,.005,.109,.005)
        wing=[1.276,1.069,1.134][idx]
        tube('Trim',[(s*.641,.914,1.891),(s*.675,wing,2.019)],.043)
        if idx==0:
            pod('Paint',s*.948,wing,2.027,.021,.109,.167)
    pod('Paint',0,wing,2.018,.956,.036,.158,.52)
    pod('Stripe',0,wing,2.173,.926,.015,.009)
    mesh.prefix='Wheel'
    def lathe(mat,points):
        grid(mat,seq(44),range(len(points)),lambda t,i:(points[i][0],points[i][1]*cos(2*pi*t),points[i][1]*sin(2*pi*t)))
    lathe('Tyre',[(-.105,.225),(-.125,.274),(-.117,.365),(-.094,.383),(.094,.383),(.117,.365),(.125,.274),(.105,.225)])
    lathe('Alloy',[(-.102,.224),(.101,.224),(.122,.241),(.129,.225),(.105,.211)])
    lathe('Rotor',[(.048,.001),(.048,.176),(.068,.176),(.068,.001)])
    lathe('Alloy',[(.06,.001),(.093,.072),(.123,.066),(.128,.001)])
    for k in range(spokes):
        angle=k*2*pi/spokes
        def spoke(u,t):
            r=.044+.185*t
            a=angle+.12*t
            w=(.014 if spokes>6 else .031)*(1+.25*cos(2*pi*t))*sin(2*pi*u)
            return .108+.016*cos(2*pi*u),r*cos(a)-w*sin(a),r*sin(a)+w*cos(a)
        grid('Alloy',seq(8),seq(6),spoke)
    for k in range(5):
        a=2*pi*k/5
        pod('Trim',.128,.045*cos(a),.045*sin(a),.009,.01,.01)
    for r in [.271,.35]:
        tube('Tread',[(.122,r*cos(t*2*pi),r*sin(t*2*pi)) for t in seq(44)],.004,5)
    for k in range(40):
        a=k*pi/20
        for h in [-1,1]:
            grid('Tread',[0,1],[0,1],lambda u,v:(h*(.008+.09*u),.386*cos(a+.068*v+.06*u),.386*sin(a+.068*v+.06*u)))
    mesh.build(palette)
    out=root/'public'/'rally'
    out.mkdir(parents=True,exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(out/(name+'.glb')),export_format='GLB',export_yup=True)
    for obj in list(bpy.context.scene.objects):
        if obj.name.startswith('Wheel_'):
            for i,(side,z) in enumerate([(1,-1.36),(-1,-1.36),(1,1.32),(-1,1.32)]):
                wheel=obj.copy() if i else obj
                if i:
                    bpy.context.collection.objects.link(wheel)
                wheel.location=(side*.91,-z,.386)
                wheel.scale.x=side
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(root/'scripts'/(name+'.blend')),compress=True)

for i,spec in enumerate(specs):
    make(i,*spec)

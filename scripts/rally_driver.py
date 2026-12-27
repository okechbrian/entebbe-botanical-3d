"""Blender 5.3 / bpy. Build the shared right glove and forearm in millimetres.
The cockpit mirrors these in Three.js. Magenta piping takes the car's team colour.
"""
import bpy
from pathlib import Path
from math import pi, sin, cos, sqrt, exp
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
leather, suede, seam, ivory, team = '414953','151a22','929396','e4e0d1','ff00ff'
names = ['Index','Middle','Ring','Little','Thumb','Selector']
tau = 2*pi

class Surface:
    def __init__(self):
        self.xyz, self.faces, self.colors, self.uv = [], [], [], []

    def grid(self, rows, n, point, reverse=False):
        start = len(self.xyz)
        for j in range(rows):
            for i in range(n+1):
                (x,y,z),color,shade = point(j,i/n)
                self.xyz.append((x*.001,-z*.001,y*.001))
                self.colors.append(tuple((v/255)**2.2*shade for v in bytes.fromhex(color))+(1,))
                self.uv.append((i/n,j/(rows-1)))
                if i*j:
                    k = start+j*(n+1)+i
                    f = (k-n-2,k-1,k,k-n-1)
                    self.faces.append(f[::-1] if reverse else f)

    def hose(self, path, radii, color, steps=10, guide=(0,1,0)):
        pts = list(map(Vector,path))
        axis = Vector(guide)
        frames = []
        for j,p in enumerate(pts):
            tangent = (pts[min(j+1,len(pts)-1)]-pts[max(j-1,0)]).normalized()
            normal = tangent.cross(axis).normalized()
            axis = normal.cross(tangent)
            frames.append((axis,normal))
        def sample(j,u):
            a,b = frames[j]
            r = radii[j] if isinstance(radii,list) else radii
            return pts[j]+r*(a*cos(tau*u)+b*sin(tau*u)),color,.83+.17*sin(tau*u)
        self.grid(len(pts),steps,sample,True)

    def object(self,name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.xyz,[],self.faces)
        mesh.update()
        attr = mesh.color_attributes.new(name='Color',type='FLOAT_COLOR',domain='POINT')
        for i,c in enumerate(self.colors):
            attr.data[i].color=c
        uv=mesh.uv_layers.new(name='Fabric')
        for loop in mesh.loops:
            uv.data[loop.index].uv=self.uv[loop.vertex_index]
        for face in mesh.polygons:
            face.use_smooth=True
        ob=bpy.data.objects.new(name,mesh)
        bpy.context.collection.objects.link(ob)
        mat=bpy.data.materials.new(name+' textile')
        mat.use_nodes=True
        nodes=mat.node_tree.nodes
        color=nodes.new('ShaderNodeVertexColor')
        color.layer_name='Color'
        mat.node_tree.links.new(color.outputs[0],nodes.get('Principled BSDF').inputs['Base Color'])
        mesh.materials.append(mat)
        return ob

def glove(pose=None):
    g=Surface()
    ball=pose=='Selector'
    # Continuous dorsal shell tapering from the wrist to the base of the index.
    profile=[(-59,12,43,22,14),(-54,11,42,27,18),(-48,10,41,28,19),
             (-43,9,40,27,18),(-39,8,39,26,17),(-34,7,37,27,17),
             (-28,3,34,25,14),(-22,0,32,25,12),(-15,-2,31,25,11),
             (-8,-3,30,24,11),(0,-3,30,24,10),(9,-4,30,23,10),
             (17,-3,29,23,10),(25,-2,28,21,9),(31,1,27,21,10),
             (35,3,27,14,7),(37,6,27,5,3),(38,6,27,.1,.1)]
    def shell(j,u):
        y,x,z,w,d=profile[j]
        a=u*tau
        lift=ball*max(0,1-abs(y)/45)*9
        shade=.72+.25*sin(a)+.06*cos(6*a+j*.5)
        col=suede if sin(a)<0 or j<5 else leather
        if j in [2,3]: col=team
        if j==4: col=ivory
        return (x+w*cos(a),y,z+lift+d*sin(a)),col,shade
    g.grid(len(profile),32,shell)
    # Top-stitched panels with fine contrasting welts and diagonal reinforcement.
    for u in [.125,.365]:
        line=[shell(j,u)[0] for j in range(5,15)]
        g.hose(line,.85,suede,6,(1,0,0))
        g.hose([(x,y,z+.72) for x,y,z in line],.34,seam,5,(1,0,0))
    for i in range(3):
        def chevron(j,u):
            k=6+i+j
            x,y,z=shell(k,.165+.16*u)[0]
            return (x,y+1.8*u,z+1),team if i==0 else '69737c',.92
        g.grid(2,8,chevron)
    for i in range(4):
        spread=pose==names[i]
        y=27-i*18
        length=[1,1.035,.99,.935][i]
        r=[9.6,9.7,9,8.2][i]
        # Integrate segment angles instead of stretching the fingertips.
        x,z=0,33+ball*max(0,10-abs(y)*.3)
        path=[(x,y,z)]
        radii=[r]
        for j,(angle,dist) in enumerate(zip(
                [-.10,-.28,-.62,-.91,-1.22,-1.54,-1.84,-2.18,-2.51,-2.85,-3.15],
                [10,9,8,8,9,9,9,9,8,7,5])):
            if spread: angle=angle*.32-.08
            if ball: angle=angle*.95
            d=dist*length*(1+.1*ball)
            x+=cos(angle)*d
            z+=sin(angle)*d
            path.append((x,y+(1.5-i)*j*(.46 if spread else -.08),z))
            radii.append(r*[1.05,1,.93,.98,.91,.83,.87,.81,.74,.52,.05][j])
        g.hose(path,radii,'303944',14)
        # Segmented leather knuckle pads, seams and flex creases.
        for first,last in [(0,3),(4,6),(7,9)]:
            line=[]
            for j in range(first,last+1):
                x,yj,z=path[j]
                t=(Vector(path[j+1])-Vector(path[max(0,j-1)])).normalized()
                line.append((x-t.z*radii[j]*.87,yj,z+t.x*radii[j]*.87))
            g.hose(line,[r*.41]+[r*.64]*(len(line)-2)+[r*.34],'49525e',12)
            if first==0:
                g.hose([(x,yj+1,z+5.2) for x,yj,z in line],.83,team if i==0 else seam,6)
    release=pose=='Thumb'
    x=-26-21*release-8*ball
    g.hose([(-6,-27,36),(-14,-18,34),(-21,-7,30+6*ball),
            (x,5,22+11*release+5*ball),(x,15,13+15*release),
            (x+2,24,5+18*release),(x+6,30,22*release),(x+8,32,-2+22*release)],
           [12,13,13,12,11,10,7,.4],'303842',16,(1,0,0))
    g.hose([(-15,-16,47),(-24,-5,42+5*ball),(x,5,34+11*release+5*ball),
            (x,14,24+15*release)],1.05,ivory,7,(1,0,0))
    g.hose([(-15,-21,46),(-21,-12,44),(-24,-4,42+5*ball),(x,5,34+11*release+5*ball)],2.4,'565f68',8,(1,0,0))
    # Double rows of short contrasting saddle stitches.
    for u in [.16,.337]:
        for k in range(6,14):
            p=Vector(shell(k,u)[0])
            q=Vector(shell(k+1,u)[0])
            g.hose([p,p.lerp(q,.55)],.58,'cecabc',5,(1,0,0))
    return g

def sleeve():
    g=Surface()
    def sample(j,u):
        v=j/80
        a=tau*u
        # Oblique compression folds bunch towards the stitched cuff.
        fold=sin(v*85+3*cos(a)+sin(5*a))+ .48*cos(v*157-4*a)
        r=52-22*v+fold*(.8+2.6*exp(-((v-.72)/.18)**2))
        col='252f3e'
        if j>=68:
            r=34+1.35*cos(j*pi*.75)
            col=suede if j<72 else '343e49'
            if j in [72,73]: col=team
            if j==76: col=ivory
        elif .12<u<.18: col='48535d'
        elif .18<=u<.21: col=team
        shade=.85+.13*sin(a)+.1*fold
        return (r*cos(a),360*(v-.5),r*.92*sin(a)),col,shade
    g.grid(81,40,sample)
    for u in [.125,.225,.4]:
        g.hose([sample(j,u)[0] for j in range(68)],.86,'69737a',5,(1,0,0))
    return g

hand=glove().object('Gauntlet')
hand.shape_key_add(name='Rim')
for name in names:
    key=hand.shape_key_add(name=name)
    for k,co in enumerate(glove(name).xyz):
        key.data[k].co=co
arm=sleeve().object('Forearm')
bpy.ops.export_scene.gltf(filepath=str(root/'public/rally/driver.glb'),export_format='GLB',
                          export_yup=True,export_morph=True,export_morph_normal=True,
                          export_vertex_color='ACTIVE',export_animations=False)
arm.location=(.01,-.04,-.23)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(root/'scripts/RallyDriver.blend'),compress=True)

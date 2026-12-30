"""Fit MakeHuman HM08 CC0 assets to the field uniform. Run via blender_field.py."""
from pathlib import Path
from math import sin, cos, pi, tau, exp, atan2, hypot
from mathutils import Vector, Matrix
import sys
import bpy

MOBILE = '--mobile' in sys.argv
import bmesh
import numpy as np

CACHE = Path(__file__).resolve().parents[1]/'.data/mh-ranger'


def obj(name):
    verts, uv, faces, groups = [], [], [], {}
    group = ''
    for line in (CACHE/name).read_text(encoding='utf-8-sig').splitlines():
        row = line.split()
        if not row: continue
        if row[0]=='v': verts.append(Vector(map_float(row[1:4])))
        if row[0]=='vt': uv.append(Vector(map_float(row[1:3])))
        if row[0]=='g': group = row[1]
        if row[0]=='f':
            corners = [tuple(int(i)-1 for i in part.split('/')[:2]) for part in row[1:]]
            groups.setdefault(group,set()).update(i for i,_ in corners)
            if name!='base.obj' or group=='body':
                faces.append(([i for i,_ in corners],[uv[t] for _,t in corners]))
    return verts,faces,groups


def map_float(v):
    return tuple(map(float,v))


def target(name):
    rows = (CACHE/(name+'.target')).read_text().splitlines()
    assert any('CC0' in row for row in rows)
    return {int(r[0]):Vector(map_float(r[1:4])) for r in map(str.split,rows) if r and r[0].isdigit()}


def material(name, image, roughness, alpha=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    shader = next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = 0
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = image
    mat.node_tree.links.new(tex.outputs['Color'],shader.inputs['Base Color'])
    if alpha:
        mat.node_tree.links.new(tex.outputs['Alpha'],shader.inputs['Alpha'])
        mat.use_backface_culling = False
    return mat


def skin_texture(faces):
    # Only retain texels used by the exposed head, neck, arms and fingers.
    image = bpy.data.images.load(str(CACHE/'skins/young_african_female/young_darkskinned_female_diffuse.png'))
    w,h = image.size
    data = np.empty(w*h*4,dtype=np.float32)
    image.pixels.foreach_get(data)
    pixels = data.reshape(h,w,4)
    keep = np.zeros((h,w),dtype=bool)
    for _,uv in faces:
        for k in range(1,len(uv)-1):
            (a,b),(c,d),(e,f) = [(u*w,v*h) for u,v in (uv[0],uv[k],uv[k+1])]
            det = (c-a)*(f-b)-(d-b)*(e-a)
            if abs(det)<1e-8: continue
            rect = np.s_[max(0,int(min(b,d,f))):min(h,int(max(b,d,f))+1),
                         max(0,int(min(a,c,e))):min(w,int(max(a,c,e))+1)]
            y,x = np.ogrid[rect]
            u = ((x+.5-a)*(f-b)-(y+.5-b)*(e-a))/det
            v = ((y+.5-b)*(c-a)-(x+.5-a)*(d-b))/det
            keep[rect] |= (u>=0)&(v>=0)&(u+v<=1)
    for _ in range(5):
        for axis in (0,1):
            keep |= np.roll(keep,1,axis)|np.roll(keep,-1,axis)
    pixels[~keep,:3] = [.33,.19,.13]
    atlas = bpy.data.images.new('RangerExposedSkin',width=w,height=h,alpha=False)
    atlas.pixels.foreach_set(data)
    atlas.update()
    if MOBILE:
        atlas.scale(w//2,h//2)
    atlas.pack()
    return material('RangerDermis',atlas,.56)


def section(name,points,faces,mat,poses,smooth=False):
    # Subdivide the neutral surface and every pose with the same stencil.
    used = sorted({i for ids,_ in faces for i in ids})
    lookup = {v:k for k,v in enumerate(used)}
    polys = [([lookup[i] for i in ids],uv) for ids,uv in faces]
    shapes = {key:[coords[i] for i in used] for key,coords in dict(Basis=points,**poses).items()}
    if smooth:
        edges, adjacent, neighbors = {}, {}, [set() for i in used]
        new = []
        for fi,(ids,uv) in enumerate(polys):
            for k,i in enumerate(ids):
                j = ids[(k+1)%len(ids)]
                key = tuple(sorted((i,j)))
                edges.setdefault(key,len(used)+len(polys)+len(edges))
                adjacent.setdefault(key,[]).append(fi)
                neighbors[i].add(j)
                neighbors[j].add(i)
        for fi,(ids,uv) in enumerate(polys):
            center = sum(uv,Vector((0,0)))/len(ids)
            for k,i in enumerate(ids):
                j = (k+1)%len(ids)
                new.append(([i,edges[tuple(sorted((i,ids[j])))],len(used)+fi,edges[tuple(sorted((i,ids[k-1])))]],
                            [uv[k],(uv[k]+uv[j])*.5,center,(uv[k]+uv[k-1])*.5]))
        for label,coords in shapes.items():
            mid = [sum((coords[i] for i in ids),Vector())/len(ids) for ids,_ in polys]
            border = []
            for (i,j),flist in adjacent.items():
                border.append((coords[i]+coords[j]+sum((mid[f] for f in flist),Vector()))/(2+len(flist)))
            def smooth_corner(i):
                ns = neighbors[i]
                fs = {f for n in ns for f in adjacent[tuple(sorted((i,n)))]}
                if len(fs)!=len(ns): return coords[i]
                count = len(ns)
                return (coords[i]*(count-2)+(sum((coords[n] for n in ns),Vector())+sum((mid[j] for j in fs),Vector()))/count)/count
            shapes[label] = [smooth_corner(i) for i in range(len(coords))]+mid+border
        polys = new
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(shapes['Basis'],[],[ids for ids,_ in polys])
    uvs = mesh.uv_layers.new()
    for poly,(_,uv) in zip(mesh.polygons,polys):
        poly.use_smooth = True
        for li,value in zip(poly.loop_indices,uv):
            uvs.data[li].uv = value
    mesh.materials.append(mat)
    model = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(model)
    for label,coords in shapes.items():
        if label!='Basis' and not any((p-q).length>.000001 for p,q in zip(coords,shapes['Basis'])):
            continue
        key = model.shape_key_add(name=label,from_mix=False)
        key.value = 0
        key.data.foreach_set('co',np.asarray(coords,dtype=np.float32).ravel())
    model['source'] = 'MakeHuman HM08 / CC0-1.0'
    return model


def head(p):
    x,y,z = p
    t = max(0,min(1,(6.48-y)/.46))
    t = t*t*(3-2*t)
    return Vector((x*(.07266-.007*t),-.065-(z-1.077)*.072+.019*t,.365+(y-7.444)*.072))


def accessory(folder,name,base,poses,tex,kind):
    path = folder+'/'+name+'/'+name
    reference,faces,_ = obj(path+'.obj')
    rules = []
    factors = Vector((1,1,1))
    for row in map(str.split,(CACHE/(path+'.mhclo')).read_text().splitlines()):
        if not row: continue
        if row[0] in ('x_scale','y_scale','z_scale'):
            axis = 'xyz'.index(row[0][0])
            factors[axis] = abs(base[int(row[1])][axis]-base[int(row[2])][axis])/float(row[3])
        elif row[0].isdigit():
            if len(row)==1: rules.append(([(int(row[0]),1)],Vector()))
            elif len(row)==9:
                rules.append((list(zip(map(int,row[:3]),map(float,row[3:6]))),Vector(map_float(row[6:]))*factors))
    assert len(reference)==len(rules), (name,len(reference),len(rules))
    def fit(coords):
        result=[]
        for weights,offset in rules:
            p = head(sum((coords[i]*w for i,w in weights),offset.copy()))
            if kind=='Strands':
                # Redirect the long sweep around the left temple.
                theta = atan2(p.x,-p.y)
                radius = hypot(p.x,p.y)
                tuck = max(0,min(1,(.398-p.z)/.026))
                tuck *= tuck*(3-2*tuck)
                if -.99<theta<.54 and radius>.054:
                    target = -.97+.28*(theta+.99)
                    theta += (target-theta)*tuck
                    radius -= .012*tuck
                    p.x,p.y = radius*sin(theta),-radius*cos(theta)
                p.z = min(p.z,.443)
                if p.z>.396:
                    f = 1-.16*min(1,(p.z-.396)/.024)
                    p.x *= f
                    p.y *= f
            result.append(p)
        return result
    points = fit(base)
    moves = {k:fit(coords) for k,coords in poses.items()}
    if kind=='Strands':
        for key,delta in [('HairLeft',(.015,0,0)),('HairRight',(-.015,0,0)),('HairLift',(0,.009,.007))]:
            moves[key] = [p+Vector(delta)*max(0,min(1,(.374-p.z)/.092))**2 for p in points]
    image = bpy.data.images.load(str(CACHE/folder/name/tex))
    if image.size[0]>1024:
        image.scale(1024,1024)
        image.pack()
    section(kind,points,faces,material(kind+'Fiber',image,.7,True),moves)

def woven(obj):
    # Cylindrical UVs with per-face unwrapping at the back seam.
    mesh = obj.data
    uv = mesh.uv_layers.new()
    for poly in mesh.polygons:
        coords = []
        for i in poly.vertices:
            x,y,z = mesh.vertices[i].co
            coords.append((atan2(x,-y-.011)/tau+.5, z*14-hypot(x,y+.011)*10))
        seam = max(u for u,v in coords)-min(u for u,v in coords)>.5
        for i,(u,v) in zip(poly.loop_indices,coords):
            uv.data[i].uv = ((u+int(seam and u<.5))*6,v)
    y,x = np.indices((256,256),dtype=np.float32)
    grain = np.random.default_rng(80).standard_normal((256,256))
    yarn = np.sin(x*pi*.5)*np.cos(y*pi*.5)+.52*np.sin((x+y)*pi*.25)
    value = np.clip(.91+.036*yarn+.019*grain+.013*np.cos(x*pi*.0625),.72,1)
    rgb = np.stack((value,value,value*.98,np.ones_like(value)),axis=2)
    image = bpy.data.images.new('RangerCanvas',width=256,height=256,alpha=False)
    image.pixels.foreach_set(rgb.astype(np.float32).ravel())
    image.update()
    image.pack()
    mesh.materials[0] = material('FieldCanvas',image,.83)


def hat(helpers,mat):
    # Rolled canvas brim with a stitched leather edge and woven green band.
    points,faces,colors = [],[],[]
    def revolve(profile,colour,brim=False):
        start=len(points)
        for k,(rx,ry,z) in enumerate(profile):
            for j in range(96):
                a=j*tau/96
                wave = .009*cos(2*a)*max(0,(rx-.078)/.043)
                crown = -.007*max(0,(z-.461)/.013)*cos(a)**2
                points.append((rx*cos(a),ry*sin(a)-.011,z+wave+crown))
                colors.append(tuple(c*(.95+.045*sin(43*a)+.025*cos(16*a)) for c in colour))
                if k:
                    m=start+k*96+j
                    n=start+k*96+(j+1)%96
                    faces.append((m-96,n-96,n,m))
    revolve([(.065,.081,.406),(.11,.128,.401),(.12,.133,.399),(.12,.133,.402),
             (.103,.118,.403),(.08,.096,.409),(.077,.093,.415),(.073,.086,.454),
             (.071,.084,.467),(.065,.078,.474),(.054,.063,.474),(.045,.058,.467),
             (.016,.018,.464),(0,0,.464)],(.42,.306,.175))
    revolve([(.080,.096,.41),(.078,.094,.412),(.076,.092,.427),(.074,.09,.429)],(.031,.077,.036))
    revolve([(.118,.132,.398),(.121,.134,.399),(.121,.134,.402),(.118,.132,.403)],(.158,.077,.029))
    for z in (.414,.425):
        rx = .0783-(z-.412)*.12
        revolve([(rx,rx+.016,z),(rx,rx+.016,z+.0007)],(.24,.18,.079))
    # Twin rows of thread around the headband.
    for j in range(64):
        a = tau*j/64
        for z in (.415,.424):
            r = .0787-(z-.412)*.119
            m=len(points)
            for angle,h in [(a,z),(a+.055,z),(a+.055,z+.0005),(a,z+.0005)]:
                points.append((r*cos(angle),(r+.016)*sin(angle)-.011,h))
                colors.append((.31,.23,.12))
            faces.append((m,m+1,m+2,m+3))
    woven(helpers['colored_mesh']('SafariHat',points,faces,colors,mat))


def collar(helpers,trim):
    # Tailored rolled collar and shoulder yoke covering the shirt cut seam.
    vertices,faces,colors = [],[],[]
    rings = [(.024,.022,.275,.004),(.039,.038,.276,.003),(.045,.042,.275,.003),
             (.053,.046,.268,.009),(.073,.051,.266,.017),(.095,.054,.264,.021),
             (.106,.053,.259,.022),(.117,.048,.247,.024),(.121,.031,.231,.022)]
    for k,(rx,ry,z,cy) in enumerate(rings):
        for j in range(80):
            a = tau*j/80
            front = max(0,-sin(a))
            drop = .008*front**8 if k<4 else 0
            vertices.append((rx*cos(a),cy+ry*sin(a),z-drop+.0012*sin(6*a+.5*k)))
            value = (.46,.385,.26) if k<4 else (.385,.319,.208)
            if k>=4 and abs(cos(a))<.59:
                value = (.57,.495,.37)
            colors.append(tuple(c*(.9+.07*sin(13*a)+.03*cos(29*a)) for c in value))
            if k:
                i=(k-1)*80+j
                n=(k-1)*80+(j+1)%80
                faces.append((i,i+80,n+80,n))
    # Fold the sleeve over the cut and tuck the return underneath the skin.
    for sign in (-1,1):
        start = len(vertices)
        for k,(along,radius) in enumerate([(.035,.035),(.046,.043),(.062,.043),
                                          (.069,.044),(.072,.042),(.071,.031),(.069,.018)]):
            for j in range(52):
                a = tau*j/52
                r = radius*(1+.026*sin(6*a+k*.24))
                c = .206+r*cos(a)
                d = .029+r*sin(a)*.94
                vertices.append((sign*(along*.68+c*.733),d,c*.68-along*.733))
                linen = (.58,.495,.364) if k<5 else (.285,.211,.12)
                colors.append(tuple(x*(.94+.06*sin(8*a)) for x in linen))
                if k:
                    i = start+(k-1)*52+j
                    n = start+(k-1)*52+(j+1)%52
                    face=(i,n,n+52,i+52)
                    faces.append(face if sign<0 else face[::-1])
    woven(helpers['colored_mesh']('Collar',vertices,faces,colors,trim))


def arms(base,groups,faces,mat):
    elbow = Vector((3.257,3.262,.252))
    direction = (Vector((4.405,2.01,1.671))-elbow).normalized()
    across = Vector((-direction.y,direction.x,0)).normalized()
    forward = direction.cross(across)
    def fit(p):
        side = 1 if p.x>0 else -1
        v = Vector((abs(p.x),p.y,p.z))-elbow
        along = .092+v.dot(direction)*.049
        cross = .208+v.dot(across)*.056
        depth = -.025+v.dot(forward)*.055+.028*min(1,max(0,(along-.092)/.101))
        taper = max(0,min(1,(.106-along)/.048))
        cross += (.206-cross)*taper*.48
        depth += (-.029-depth)*taper*.79
        return Vector((side*(along*.68+cross*.733),-depth,cross*.68-along*.733))
    points = list(map(fit,base))
    poses = {name:points.copy() for name in ('LeftHalf','LeftGrip','RightHalf','RightGrip','Spread')}
    for side,label in [(1,'Left'),(-1,'Right')]:
        joints = []
        for finger in range(1,6):
            chain=[]
            for j in range(1,5):
                ids = groups['joint-'+label[0].lower()+'-finger-'+str(finger)+'-'+str(j)]
                chain.append(sum((points[i] for i in ids),Vector())/len(ids))
            joints.append(chain)
        for i in {i for ids,_ in faces for i in ids}:
            if base[i].x*side<3.7: continue
            p = points[i]
            # Pick the nearest phalanx, then propagate the rotations from
            # fingertip to palm so the bends retain their segment lengths.
            def nearest(chain):
                best = (1,0)
                for k in range(3):
                    d = chain[k+1]-chain[k]
                    t = max(0,min(1,(p-chain[k]).dot(d)/d.length_squared))
                    best = min(best,((p-chain[k]-t*d).length,k+t))
                return best
            (dist,u),finger = min((nearest(chain),k) for k,chain in enumerate(joints))
            if dist>.016: continue
            chain = joints[finger]
            axis = Vector((0,side,0)) if finger else Vector((side*.68,0,-.733))
            fade = min(1,max(0,(.016-dist)/.007))
            for channel,strength in [('Half',.5),('Grip',1)]:
                q = p.copy()
                for k in (2,1,0):
                    bend = min(1,max(0,(u-k+.3)/.62))*strength
                    angle = (.62,1.04,.7)[k] if finger else side*.48
                    q = chain[k]+Matrix.Rotation(angle*bend,3,axis)@(q-chain[k])
                poses[label+channel][i] = p.lerp(q,fade)
            poses['Spread'][i]=p+Vector((0,(finger-2.5)*.0032,0))*fade*min(1,u*.45)
    section('Digits',points,faces,mat,poses,not MOBILE)


def build(body,detail,helpers,head_module,trim):
    base,faces,groups = obj('base.obj')
    for i,shift in target('adult').items():
        base[i]+=shift
    def morph(parts):
        values = [v.copy() for v in base]
        for part,strength in parts:
            for i,v in target(part).items(): values[i]+=v*strength
        return values
    def pair(name,amount):
        return [(name.replace('*',s),amount) for s in ('left','right')]
    sources = {
        'Blink':pair('eye-*-closure',1.085),
        'Focus':pair('eye-*-slit',.45),
        'BrowLift':pair('eyebrows-*-up',.69),
        'BrowKnit':pair('eyebrows-*-down',.57),
        'Smile':[('mouth-corner-puller',.75)],
        'CheekLift':[('mouth-upward-retraction',.38)],
        'Breath':[('mouth-open',.085)],
        'NoseFlare':pair('nose-*-dilatation',.49)
    }
    poses = {k:morph(v) for k,v in sources.items()}
    # Remove the old anatomy under the fitted shirt cuffs and collar.
    bm = bmesh.new()
    bm.from_mesh(body.data)
    def remove(p):
        x,y,z = abs(p.x),p.y,p.z
        return z>.262 or (x>.162 and z>-.15 and .68*x-.733*z>.056)
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if remove(v.co)],context='VERTS')
    bm.to_mesh(body.data)
    bm.free()
    body.data.update()
    helpers['sculpt'](body,trim=True)
    helpers['sculpt'](detail,trim=True)
    head_faces = [(ids,uv) for ids,uv in faces if all(base[i].y>5.72 and abs(base[i].x)<1.12 for i in ids)]
    arm_faces = [(ids,uv) for ids,uv in faces if all(abs(base[i].x)>2.47 for i in ids)]
    skin = skin_texture(head_faces+arm_faces)
    section('Expression',list(map(head,base)),head_faces,skin,{k:list(map(head,v)) for k,v in poses.items()},not MOBILE)
    arms(base,groups,arm_faces,skin)
    head_module['rebuild'](body,helpers,trim,eyes_only=True)
    accessory('hair','bob01',base,{},'bob01_diffuse.png','Strands')
    accessory('eyebrows','eyebrow007',base,poses,'eyebrow007.png','Brows')
    accessory('eyelashes','eyelashes01',base,poses,'eyelashes01.png','Lashes')
    hat(helpers,trim)
    collar(helpers,trim)

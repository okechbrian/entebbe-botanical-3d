"""Deformation targets for the field ranger. Called from blender_field.py."""
from math import sin, cos, exp, tau, pi
from random import Random

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def targets(obj, names):
    obj.shape_key_add(name='Basis', from_mix=False)
    keys = {name: obj.shape_key_add(name=name, from_mix=False) for name in names}
    for key in keys.values():
        key.value = 0.0
    return keys


def colored_mesh(name, coords, faces, colors, material):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(coords, [], faces)
    paint = mesh.color_attributes.new(name='COLOR_0', type='FLOAT_COLOR', domain='POINT')
    for item, color in zip(paint.data, colors):
        item.color = (*color, 1)
    mesh.materials.append(material)
    for face in mesh.polygons:
        face.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def taper(obj):
    # Collapse the old fused fingertips into the palm. The A-pose forearm
    # points diagonally out and down. Preserve the original wrist seam.
    for vert in obj.data.vertices:
        x,y,z = vert.co
        if abs(x) < .23:
            continue
        s = 1 if x>0 else -1
        along = abs(x)*.68-z*.733
        across = abs(x)*.733+z*.68
        if along <= .187:
            continue
        weight = min(1,(along-.187)/.044)
        along = min(along,.215) + max(0,along-.215)*.32
        across += (.208-across)*weight*.38
        y = (1-weight)*y+weight*max(-.024,min(.024,y*.74))
        vert.co = (s*(along*.68+across*.733),y,across*.68-along*.733)
    obj.data.update()


def hands(material):
    # Model phalanges around three flexion axes in the palm plane. Bake a
    # half-grip and a fist so joints follow arcs rather than a straight chord.
    poses = {key:[] for key in ['Basis','LeftHalf','LeftGrip','RightHalf','RightGrip','Spread']}
    faces,colors = [],[]
    for s,hand in [(1,'Left'),(-1,'Right')]:
        direction = Vector((s*.68,0,-.733)).normalized()
        inward = Vector((-s*.733,0,-.68)).normalized()
        lateral = Vector((0,-1,0))
        palm = -inward*.208
        for digit,length in enumerate([.046,.050,.047,.038,.035]):
            thumb = digit==4
            radius = [.0056,.0058,.0054,.0048,.0063][digit]
            root = palm + direction*(.215 if thumb else .233)
            root += lateral*([.017,.0055,-.006,-.0165,.019][digit])
            if thumb:
                root += inward*.004
            start = len(colors)
            for key, coords in poses.items():
                grip = .53 if key==hand+'Half' else 1 if key==hand+'Grip' else 0
                spread = int(key=='Spread')
                fan = (.93-.71*grip+.21*spread if thumb else
                       (1.45-digit)*(.058+.13*spread))
                axis = direction*cos(fan)+lateral*sin(fan)
                side = lateral*cos(fan)-direction*sin(fan)
                center = root.copy()
                bend = 0
                for ring,(distance, thick) in enumerate([(0,.96),(.21,1),(.42,.94),(.48,1),
                        (.63,.85),(.72,.89),(.87,.80),(.96,.65),(1,.22)]):
                    joint = 0 if ring<=2 else 1 if ring<=5 else 2
                    last = bend
                    bend = (.11,.18,.29)[joint] + grip*(.87,1.94,2.54)[joint]*(.64 if thumb else .92+digit*.05)
                    if thumb:
                        bend += .36
                    if ring:
                        step = (distance-prev)*length
                        center += (axis*cos(bend)+inward*sin(bend))*step
                    prev = distance
                    mid = (last+bend)*.5
                    normal = inward*cos(mid)-axis*sin(mid)
                    for i in range(8):
                        a = tau*i/8
                        point = center + (side*cos(a)+normal*sin(a))*(radius*thick)
                        coords.append(point)
                        if key!='Basis':
                            continue
                        nail = 6<=ring<=7 and i in (5,6,7)
                        tone = .84+.14*cos(a)+.055*joint
                        colors.append((.42,.22,.147) if nail else (.265*tone,.108*tone,.058*tone))
                        if ring:
                            j = start + 8*ring
                            k = (i+1)%8
                            quad = (j-8+i,j-8+k,j+k,j+i)
                            faces.append(quad if s>0 else quad[::-1])
            faces.append(tuple(start+64+i for i in range(8)))
    obj = colored_mesh('Digits',poses.pop('Basis'),faces,colors,material)
    for name,key in targets(obj,poses).items():
        for point,co in zip(key.data,poses[name]):
            point.co = co


def hair(body, material):
    # Trace the underlying coiffure so each strand starts in the scalp.
    bvh = BVHTree.FromObject(body,bpy.context.evaluated_depsgraph_get())
    rng = Random(118)
    verts,faces,colors,weights = [],[],[],[]
    # Cluster fine, tapered fibres around a wider core. Share a sampled
    # centreline so density does not multiply the number of scalp queries.
    for i in range(152):
        a = ((i+rng.random())/152-.5)*4.25
        root = rng.uniform(.382,.394)
        length = rng.uniform(.093,.135) * (1-.27*max(0,abs(a)-1.9))
        freq = rng.uniform(10,17)
        radius = .082
        guide = []
        for k in range(12):
            t = k/11
            z = root-length*t
            phi = a+.037*sin(freq*t+i)+.048*t
            out = Vector((sin(phi),cos(phi),0))
            side = Vector((cos(phi),-sin(phi),0))
            hit = bvh.ray_cast(out*.21+Vector((0,0,z)),-out)[0]
            # Follow hair around the temples. Release tips above the collar.
            if hit and .056<hit.dot(out)<.111 and z>.284:
                new = hit.dot(out)
                radius = new if not k else radius+max(-.005,min(.005,new-radius))
            elif k:
                radius -= .0012
            envelope = .069+.016*sin(pi*t)**.65-.008*t**4
            # Root inside the coiffure, never on the safari brim.
            seat = min(1,t*2.5)
            seat = seat*seat*(3-2*seat)
            r = .062+seat*(max(envelope,min(.086,radius))-.062)
            guide.append((out,side,r,z))
        for fibre in range(3):
            start = len(verts)
            width = rng.uniform(.0019,.00265) if not fibre else rng.uniform(.00043,.00088)
            spread = (0,-1,1)[fibre]
            tone = rng.uniform(.68,1.15)*(1 if not fibre else 1.38)
            phase = rng.uniform(0,tau)
            trim = rng.uniform(-.008,.01)
            for k,(out,side,r,z) in enumerate(guide):
                t = k/11
                wave = sin(t*freq+phase)
                fan = spread*(.0019+.0013*wave)*(.22+.78*t)
                point = out*(r-.002+.006*sin(pi*t)+.002*wave*t+.003*t+abs(spread)*.0018)
                point += side*fan
                point.z = z+trim*t
                tangent = side+.38*wave*out
                light = tone*(.38+.62*sin(pi*t)+.12*wave)
                for sign in (-1,1):
                    verts.append(point+sign*tangent*width*(1-.95*t**1.6))
                    colors.append((.031*light,.014*light,.008*light))
                    weights.append(t*t*(.8+.2*abs(spread)))
                if k:
                    j = start+k*2
                    faces.append((j-2,j-1,j+1,j))
    # Closed lobes below the flyaways. Stagger length and curl, and turn
    # the temple locks back toward the nape so the cheeks remain visible.
    for lock in range(42):
        angle = (lock-20.5)*.095
        end = max(0,abs(angle)-1.62)
        phase = rng.uniform(0,tau)
        root = .39+rng.uniform(-.004,.004)
        length = rng.uniform(.113,.137)-end*.026
        width = rng.uniform(.0074,.0106)
        start = len(verts)
        for k in range(15):
            t = k/14
            swell = sin(pi*t)**.55
            phi = angle*(1.025-.105*t)+.041*sin(t*8+phase)*swell
            out = Vector((sin(phi),cos(phi),0))
            side = Vector((cos(phi),-sin(phi),0))
            # Compress at the hat and lightly curl the ends inwards.
            seat = min(1,t*2.45)
            seat = seat*seat*(3-2*seat)
            radius = .063+seat*(.003+.013*swell+.002*sin(phase+10*t)*swell-.006*t**4)
            axis = out*radius
            axis.z = root-length*t
            for j in range(8):
                a = j*pi/4+.24*sin(t*7+phase)
                thick = width*(.19+.93*swell)*(1-.83*t**8)
                point = axis+thick*(side*cos(a)+out*sin(a)*.83)
                point.z += .0026*t*sin(a+phase)
                verts.append(point)
                light = (.73+.24*sin(a)+.12*cos(3*a+phase))*(.68+.32*swell)
                colors.append((.022*light,.0095*light,.0056*light))
                weights.append(.66*t*t)
                if k:
                    m = start+k*8+j
                    n = start+k*8+(j+1)%8
                    faces.append((m,n,n-8,m-8))
        faces.append(tuple(start+j for j in range(8)))
        faces.append(tuple(start+112+j for j in reversed(range(8))))
    hair_mat = material.copy()
    hair_mat.name = 'RangerHair'
    shader = next(n for n in hair_mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    shader.inputs['Roughness'].default_value = .76
    shader.inputs['Specular IOR Level'].default_value = .22
    obj = colored_mesh('Strands',verts,faces,colors,hair_mat)
    keys = targets(obj,['HairLeft','HairRight','HairLift'])
    for i,w in enumerate(weights):
        keys['HairLeft'].data[i].co.x += w*.014
        keys['HairRight'].data[i].co.x -= w*.014
        keys['HairLift'].data[i].co += Vector((0,.012,.006))*w


def sculpt(obj, trim=False):
    names = ['Smile','Breath','HemLeft','HemRight','Billow','PanelL0','PanelL1','PanelL2','PanelR0','PanelR1','PanelR2']
    if trim:
        names.remove('Smile')
    else:
        names.extend(['CheekLift','BrowKnit','NoseFlare'])
    keys = targets(obj,names)
    for v in obj.data.vertices:
        i = v.index
        x,y,z = v.co
        if not trim and .281<z<.4 and y<-.025:
            # Oral commissures, cheeks and jaw, on both skin and lip geometry.
            mouth = exp(-((z-.324)/.016)**2-(x/.025)**4)
            corner = min(1,abs(x)/.016)
            keys['Smile'].data[i].co.z += .0045*mouth*corner+.0017*exp(-((z-.344)/.016)**2-((abs(x)-.031)/.013)**2)
            keys['Smile'].data[i].co.x += x*.16*mouth
            keys['Breath'].data[i].co.z -= .004*exp(-((z-.312)/.013)**2-(x/.026)**4)
            # Coupled contractions in the malar fat pad, corrugators and
            # alae. Distances in metres, tapering away from the facial plane.
            u = abs(x)
            cheek = exp(-((u-.027)/.014)**2-((z-.35)/.011)**2)
            crease = exp(-((u-.014-.31*(.336-z))/.003)**2-((z-.332)/.012)**2)
            keys['CheekLift'].data[i].co += Vector((x*.027*cheek,.0008*crease-.00155*cheek,.0027*cheek))
            knit = exp(-((u-.012)/.009)**2-((z-.378)/.006)**2)
            keys['BrowKnit'].data[i].co += Vector((-x*.105*knit,-.00086*knit,-.00125*knit))
            flare = exp(-((u-.008)/.005)**2-((z-.341)/.0045)**2)
            keys['NoseFlare'].data[i].co += Vector((x*.115*flare,-.00045*flare,.00055*flare))
        # Hem movement falls to zero at the belt, leaving the pack anchored.
        if -.039<z<.096 and abs(x)<.141:
            w = min(1,max(0,(.092-z)/.115))**2 * min(1,(z+.039)/.022)
            w *= min(1,max(0,(abs(x)-.021)/.034))*min(1,(.141-abs(x))/.03)
            keys['HemLeft'].data[i].co.x += .009*w
            keys['HemRight'].data[i].co.x -= .009*w
            # Localized overlapping responses for the six simulated hem nodes.
            if y < -.014:
                side = 'L' if x>0 else 'R'
                column = min(2,max(0,(abs(x)-.043)/.037))
                for j in range(3):
                    blend = w*max(0,1-abs(column-j))
                    if blend:
                        point = keys['Panel'+side+str(j)].data[i].co
                        point.y -= .018*blend
                        point.z += .008*blend
            keys['Billow'].data[i].co.y += (.009 if y>0 else -.009)*w
            keys['Billow'].data[i].co.z += .004*w*(1+sin(x*75))
        if .06<z<.204 and abs(x)<.133:
            keys['Breath'].data[i].co.y += (-.003 if y<0 else .001)*sin(pi*(z-.06)/.144)


def build(body, detail, material):
    taper(body)
    hair(body,material)
    hands(material)
    sculpt(body)
    sculpt(detail,trim=True)

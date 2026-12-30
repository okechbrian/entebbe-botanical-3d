"""Reconstruct the anterior head in anatomical coordinates (millimetres in the source mesh)."""
from math import cos, sin, pi, exp, sqrt, hypot
from random import Random
from mathutils import Vector
from mathutils.bvhtree import BVHTree
import bpy


def bell(x, w):
    return exp(-(x/w)**2)


def ramp(x):
    t = min(1,max(0,x))
    return t*t*(3-2*t)


def profile(x,z):
    u = abs(x)
    # Cranial vault, tapered mandible and mental eminence.
    d = 77.5 - .0046*u*u + 3*bell(z-390,23) - 7*bell(z-289,13)
    d += 2.9*bell(z-300,8)*bell(x,17) - 1.6*bell(z-308,3)*bell(x,14)
    # Zygoma, orbit, supraorbital arch and tear trough.
    d += 3.8*bell(u-30,14)*bell(z-350,11)
    d += 3.3*bell(u-21,17)*bell(z-378+.075*u,5)
    d -= 8.6*bell(u-21,13)*bell(z-365,8)
    d -= 1.3*bell(u-17,8)*bell(z-357,3)
    # Glabella, nasal dorsum, paired alae and columella.
    d += (5.6+5*bell(z-348,13))*bell(x,6.4)*bell(z-354,20)
    d += 9*bell(x,6.8)*bell(z-344,5.1)+8*bell(u-8,4.1)*bell(z-341,4.2)
    d += 3.4*bell(x,2.6)*bell(z-339,3.3)
    d -= 2.1*bell(u-5.8,2.2)*bell(z-339,1.5)
    # Philtral columns and the curve of the muzzle around the teeth.
    d += 4.9*bell(x,16)*bell(z-325,12)+1.3*bell(u-2.3,1.4)*bell(z-333,4)
    d -= .95*bell(u-13-(335-z)*.38,2.2)*bell(z-330,8)
    # The lateral planes roll away from the mouth below the zygomatic
    # arch. Keep transitions smooth around the tear duct and lower rim.
    d -= 2.65*bell(u-37,10)*bell(z-330,16)
    d += 1.55*bell(u-33,12)*bell(z-354,8)
    d += 1.45*bell(u-19,9)*bell(z-357,5)
    d -= .87*bell(u-12,3.7)*bell(z-364,4.5)
    d += 1.32*bell(x,9)*bell(z-373,7)
    d += 1.25*bell(x,14)*bell(z-301,6)
    d -= 1.08*bell(u-17,4)*bell(z-322,4)
    d += .56*bell(x-4,4)*bell(z-346,5)
    # Round the muzzle and define the alar folds, chin and soft tissue at the mouth corners.
    d += 1.13*bell(u-13,9)*bell(z-329,9) - 1.22*bell(u-11.2,1.85)*bell(z-341,3.2)
    d += 1.34*bell(x,16)*bell(z-303,6)-.61*bell(x,11)*bell(z-313,2.5)
    d -= .84*bell(u-19-.24*(325-z),3.4)*bell(z-321,4.4)
    return d


def resurface(body):
    """Remove the baked eye whites and brow shadows from the irregular UV islands."""
    import numpy as np
    mesh = body.data
    nodes = mesh.materials[0].node_tree.nodes
    source = next(n for n in nodes if n.type == 'TEX_IMAGE')
    w,h = source.image.size
    pixels = np.empty(w*h*4,dtype=np.float32)
    source.image.pixels.foreach_get(pixels)
    rgba = pixels.reshape(h,w,4)
    uv = mesh.uv_layers.active.data
    # Sample the atlas directly, preserving its native colour encoding.
    cheeks = []
    forehead = []
    for loop in mesh.loops:
        p = mesh.vertices[loop.vertex_index].co
        if .0055<abs(p.x)<.012 and .363<p.z<.404 and p.y<-.05:
            u,v = uv[loop.index].uv
            forehead.append((1000*p.z,rgba[int(v*h)%h,int(u*w)%w,:3].copy()))
        if .019<abs(p.x)<.038 and .336<p.z<.349 and p.y<-.05:
            u,v = uv[loop.index].uv
            cheeks.append(rgba[int(v*h)%h,int(u*w)%w,:3])
    if not cheeks:
        raise ValueError('No cheek samples in the input mesh. Check the reference pose and scale.')
    tone = np.median(cheeks,axis=0)
    print("Ranger cheek sample",tone)
    # Match the local baked shadow, which falls off quickly below the hat.
    row_tone = np.array([np.median([rgb for z,rgb in forehead if abs(z-row)<2.6],axis=0)
                         if any(abs(z-row)<2.6 for z,_ in forehead) else tone
                         for row in range(363,405)])
    mask = np.zeros((h,w),np.float32)
    seam = np.zeros_like(mask)
    row_id = np.zeros((h,w),np.uint8)
    face,flush,sheen = (np.zeros_like(mask) for _ in range(3))
    mesh.calc_loop_triangles()
    for tri in mesh.loop_triangles:
        p = mesh.vertices[tri.vertices[0]].co
        if abs(p.x)>.061 or p.y>-.035 or p.z<.284 or p.z>.402:
            continue
        weights = []
        for i in tri.vertices:
            x,y,z = mesh.vertices[i].co*1000
            socket = ramp((1.36-hypot((abs(x)-26)/20,(z-370)/15))/.64)
            # Feather the mirrored atlas seam above the bridge into the
            # cheek sample before the fine texture is applied.
            centre = bell(x,2.6)*ramp((z-359)/11)*ramp((393-z)/10)
            weights.append(max(socket,centre))
        positions = [mesh.vertices[i].co.copy() for i in tri.vertices]
        # Extend the mask across UV borders to avoid a white line in the mipmaps.
        coords = [(uv[i].uv.x*w, uv[i].uv.y*h) for i in tri.loops]
        (a,b),(c,d),(e,f) = coords
        det = (c-a)*(f-b)-(d-b)*(e-a)
        if abs(det)<1e-7:
            continue
        for j in range(max(0,int(min(b,d,f))-1),min(h,int(max(b,d,f))+2)):
            for i in range(max(0,int(min(a,c,e))-1),min(w,int(max(a,c,e))+2)):
                u = ((i+.5-a)*(f-b)-(j+.5-b)*(e-a))/det
                v = ((j+.5-b)*(c-a)-(i+.5-a)*(d-b))/det
                if min(u,v,1-u-v)>=-.08:
                    mask[j,i] = max(mask[j,i],min(1,(1-u-v)*weights[0]+u*weights[1]+v*weights[2]))
                    a0,a1,a2 = positions
                    x = (1-u-v)*a0.x+u*a1.x+v*a2.x
                    z = (1-u-v)*a0.z+u*a1.z+v*a2.z
                    local = bell(x,.006)*ramp((z-.362)/.008)
                    if local > seam[j,i]:
                        seam[j,i] = local
                        row_id[j,i] = min(41,max(0,round(z*1000)-363))
                    amount = ramp((.055-abs(x))/.015)*ramp((z-.291)/.017)*ramp((.398-z)/.016)
                    if amount > face[j,i]:
                        face[j,i] = amount
                        flush[j,i] = bell(abs(x)-.029,.015)*bell(z-.349,.013)
                        sheen[j,i] = max(bell(x,.011)*bell(z-.349,.021),.72*bell(z-.387,.013))
    for _ in range(2):
        for axis in (0,1):
            # Carry the source shadow sample with the mask into the gutter.
            # Colour-only dilation samples bright cheek pigment at the split.
            for direction in (1,-1):
                neighbor = np.roll(mask,direction,axis)*.94
                copy = (neighbor>mask) & (face==0)
                seam[copy] = np.roll(seam,direction,axis)[copy]
                row_id[copy] = np.roll(row_id,direction,axis)[copy]
                mask = np.maximum(mask,neighbor)
    where = mask>0
    amount = mask[where,None]
    # Retain subtle variation from the original complexion, excluding sclera.
    amount *= np.where(rgba[where,0:1] > 1.2*max(.01,tone[0]),1.,.84)
    rng = np.random.default_rng(21)
    pigment = tone+(row_tone[row_id[where]]-tone)*seam[where,None]
    pigment *= 1+rng.normal(0,.038,amount.shape)
    rgba[where,:3] += amount*(pigment-rgba[where,:3])
    # Pad islands with actual skin, including under the hat where the
    # shadow rolloff is too steep to extrapolate from the cheek.
    coverage = face>0
    for _ in range(3):
        for axis in (0,1):
            for direction in (1,-1):
                pad = ~coverage & np.roll(coverage,direction,axis)
                r,c = np.nonzero(pad)
                rgba[r,c,:3] = rgba[(r-direction*(axis==0))%h,(c-direction*(axis==1))%w,:3]
                coverage |= pad
    # Spatially varying complexion in the original atlas. Correlated grain
    # and pore pits share a seed with the height and roughness maps.
    region = face>0
    noise = rng.standard_normal((h,w),dtype=np.float32)
    def blur(field):
        return (4*field+np.roll(field,1,0)+np.roll(field,-1,0)
                +np.roll(field,1,1)+np.roll(field,-1,1))*.125
    fine = blur(noise)
    mottling = blur(blur(fine))
    pits = np.clip((-noise-1.17)*.86,0,1)
    variation = .019*mottling+.012*fine-.032*pits
    colour = rgba[region,:3]
    colour *= 1+(variation[region]*face[region])[:,None]
    colour += (flush[region]*face[region])[:,None]*np.array([.017,-.002,-.001])
    rgba[region,:3] = np.clip(colour,0,1)
    atlas = bpy.data.images.new('RangerComplexion',width=w,height=h,alpha=False)
    atlas.pixels.foreach_set(pixels)
    atlas.update()
    atlas.pack()
    source.image = atlas
    return face,sheen,pits


def rebuild(body, helpers, material, eyes_only=False):
    for v in body.data.vertices:
        x,d,z = v.co.x*1000,-v.co.y*1000,v.co.z*1000
        if not (d>32 and 285<z<416 and abs(x)<56):
            continue
        blend = ramp((d-32)/25)*ramp((56-abs(x))/15)*ramp((z-285)/14)*ramp((416-z)/17)
        # Taper the lower face without shifting the orbital centres.
        jaw = bell(z-311,15)*ramp((abs(x)-16)/18)*ramp((d-32)/18)
        x *= 1-.069*jaw
        v.co.x = x/1000
        v.co.y = -(d+(profile(x,z)-d)*blend)/1000
    body.data.update()
    bpy.context.view_layer.update()
    tree = BVHTree.FromObject(body,bpy.context.evaluated_depsgraph_get())

    def surface(x,z):
        hit = tree.ray_cast(Vector((x*.001,-.22,z*.001)),Vector((0,1,0)))[0]
        return -1000*hit.y if hit else profile(x,z)

    rng = Random(444)
    verts, faces, paint, deltas = [],[],[],[]
    def point(x,d,z,color,**moves):
        verts.append((x/1000,-d/1000,z/1000))
        paint.append(color)
        deltas.append(moves)

    def patch(n,m,sample,flip=False):
        start = len(verts)
        for i in range(n+1):
            for j in range(m+1):
                sample(i/n,j/m)
                if i*j:
                    k = start+i*(m+1)+j
                    face = (k-m-2,k-1,k,k-m-1)
                    faces.append(face[::-1] if flip else face)

    def loops(segments, rows, sample, flip=False):
        # Each row is a single closed edge loop. Share the corners so the
        # upper and lower halves have continuous normals and morph deltas.
        start = len(verts)
        for row in range(rows+1):
            for i in range(segments):
                theta = 2*pi*i/segments
                sample(.5-.5*cos(theta), row/rows, 1 if i<segments//2 else -1)
                if row:
                    a = start+row*segments+i
                    b = start+row*segments+(i+1)%segments
                    quad = (a-segments,b-segments,b,a)
                    faces.append(quad[::-1] if flip else quad)
        assert len(verts)-start == segments*(rows+1)

    def finish(name, mat):
        obj = helpers['colored_mesh'](name,verts,faces,paint,mat)
        keys = helpers['targets'](obj,sorted({k for moves in deltas for k in moves}))
        for i,moves in enumerate(deltas):
            for key,(x,d,z) in moves.items():
                keys[key].data[i].co += Vector((x,-d,z))*.001
        verts.clear()
        faces.clear()
        paint.clear()
        deltas.clear()

    # Spherical sclera, limbal ring, radial iris and pupil. Gaze rotates the
    # coloured surface around the eye centre, independent of eyelid closure.
    eye_mat = material.copy()
    eye_mat.name = 'Cornea'
    shader = next(n for n in eye_mat.node_tree.nodes if n.type=='BSDF_PRINCIPLED')
    shader.inputs['Roughness'].default_value = .21
    for side in (-1,1):
        def globe(t,v):
            angle = t*2*pi
            a = v*1.1 if v<=.5 else .55+(v-.5)*(pi-.55)*2
            r = 10.4*sin(a)
            x,z,d = r*cos(angle),r*sin(angle),10.4*cos(a)
            c = (.405,.354,.309)
            if a<.45:
                k = .73+.24*sin(53*angle+sin(7*angle)*2)+.14*cos(a*49)
                c = (.122*k,.047*k,.012*k)
                if a>.378: c = (.026,.012,.007)
                if a<.19: c = (.004,.002,.002)
            def turn(b):
                return (x*(cos(b)-1)+d*sin(b), d*(cos(b)-1)-x*sin(b),0)
            point(side*21+x,65+d,365+z,c,GlanceLeft=turn(.242),GlanceRight=turn(-.242))
        patch(56,42,globe,True)
    finish('Eyes',eye_mat)
    if eyes_only:
        return

    for side in (-1,1):
        def lid(t,v,upper,lash=None):
            u = 2*t-1
            arch = max(0,1-u*u)**.67
            dx = u*(9.55+v*5.25)
            x = side*(21+dx)
            line = .66*u-.51*arch+.18*side*arch
            edge = line+arch*(3.27 if upper>0 else -1.99)
            end = .84*u+upper*(10.8 if upper>0 else 9.1)*max(0,1-u*u)**.5
            def wrap(h):
                height = h*(1-v)+end*v
                globe = 65+sqrt(max(0,10.76**2-dx*dx-height*height))
                skin = surface(x,365+height)
                depth = .5*(skin+globe+.16+sqrt((skin-globe)**2+.24))
                return depth+.18*arch*sin(pi*v)-.52*ramp((v-.44)/.56)-(.27 if upper>0 else .11)*arch*bell(v-.41,.094),height
            d,h = wrap(edge)
            def close(amount):
                depth,z = wrap(edge+(line-edge)*amount)
                return (0,depth-d,z-h)
            value = .89+.23*v-.13*bell(v-.39,.10)+.05*bell(v-.22,.12)
            c = (.273*value,.105*value,.065*value)
            if v<.055: c = (.057,.022,.014) if upper>0 else (.163,.062,.042)
            if lash is not None:
                # Share the root sample and all the lid poses. As the lid
                # closes, upper lashes sweep forward over the lower row.
                s,across,length,fan = lash
                width = (.24 if upper>0 else .145)*(1-.95*s)
                def stroke(amount):
                    dx,dd,dz = close(amount)
                    return (dx,dd+upper*.25*s*length*amount,
                            dz-s*length*amount*(.68 if upper>0 else .14))
                sweep = upper*length*s*(.26+.46*s)
                point(x+across*width+side*fan*length*s,
                      d+length*s*(.92-.28*s)+.04,365+h+sweep,
                      (.016,.006,.004),Blink=stroke(1),Focus=stroke(.27),
                      BrowLift=stroke(-.21),CheekLift=stroke(.13 if upper<0 else .025))
            else:
                point(x,d,365+h,c,Blink=close(1),Focus=close(.27),BrowLift=close(-.21),
                      CheekLift=close(.13 if upper<0 else .025))
        loops(104,17,lid,side<0)
        for upper in (1,-1):
            count = 54 if upper>0 else 28
            for j in range(count):
                root = .085+.893*(j+rng.random())/count
                length = (3.55 if upper>0 else 1.75)*(.48+.56*sin(root*2.8))*rng.uniform(.79,1.15)
                fan = .5*(root-.3)+rng.uniform(-.12,.12)
                def lash_strip(s,v):
                    lid(root,0,upper,(s,v-.5,length,fan))
                patch(4,1,lash_strip,upper>0)
        # Soft taper at the outer brow, with distinct overlapping fibres.
        for strand in range(72):
            a = .94*(strand+rng.random())/72
            offset = rng.uniform(-.84,.84)
            def brow(t,v):
                u = a+.13*t
                x = side*(8+29*u)
                z = 377+4.1*sin(pi*u)-1.7*u+offset*(1.9-u)+t*(2-3*u)+(.74-.54*t)*(v-.5)
                point(x,surface(x,z)+.52+strand*.004,z,(.048,.022,.014),
                      BrowLift=(0,.9,3.1-u),Focus=(0,.15,.84*u-.45),
                      BrowKnit=(-side*1.4*(1-u),.64*(1-u),-1.25*(1-u)))
            patch(4,1,brow,side<0)
        def nostril(t,v):
            u = 2*t-1
            x = side*(6.3+2.45*u)
            z = 339+.56*u+(v-.5)*1.6*sqrt(max(0,1-u*u))
            point(x,surface(x,z)+.28,z,(.049,.012,.007),
                  NoseFlare=(x*.105,.36,.48))
        patch(16,2,nostril,side<0)
    # Orbicularis oris. Radial loops roll from the moist inner margin
    # across the vermilion border and bury the last loop under the skin.
    def lip(t,v,upper):
        u = 2*t-1
        curve = max(0,1-u*u)**.72
        x = u*(16.7+3.3*v)
        cupid = 1.3*bell(abs(u)-.27,.195)-.42*bell(u,.13)
        height = (4.9+cupid if upper>0 else -6.15)*curve
        z = 322.2+.67*u*u+.26*u-.42*bell(u,.24)+height*v
        roll = (1.48 if upper>0 else 1.88)*sin(pi*v)**.83
        d = surface(x,z)+curve*(1.08*(1-v)+roll)-.54*ramp((v-.73)/.27)+.14
        edge = ramp((v-.49)/.44)
        tint = (.173,.048,.038) if upper>0 else (.263,.077,.058)
        value = 1-.59*bell(v,.062)+.065*sin(71*u+.73*sin(22*u))*curve*sin(v*pi)
        c = tuple((a*(1-edge)+b*edge)*value for a,b in zip(tint,(.314,.133,.073)))
        point(x,d,z,c,Smile=(x*.153,-.86*u*u,3.78*u*u+.31+.19*u),
              Breath=(0,-.09*curve,-curve*(.72 if upper>0 else 2.42)))
    loops(120,18,lip)

    # Recess the mouth line behind both margins during heavy breathing.
    def inner(t,v):
        u = 2*t-1
        curve = max(0,1-u*u)**.72
        x = u*16.7
        z = 322.2+.67*u*u+.26*u-.42*bell(u,.24)+(.35-v*.7)*curve
        point(x,surface(x,z)+.46*curve,z,(.043,.009,.007),
              Smile=(x*.153,-.86*u*u,3.78*u*u+.31+.19*u),
              Breath=(0,-.09*curve,-curve*(.72+1.7*v)))
    patch(56,3,inner,True)
    finish('Expression',material)

    # Short roots run back from the forehead into the existing hair mass.
    for i in range(510):
        root = rng.uniform(-49,49)
        side = 1 if root>0 else -1
        u = abs(root)/49
        base = 400-2.1*bell(root,6)-4*u*u-19*u**6+rng.uniform(-2.8,2.6)
        length = rng.uniform(6,14)
        tint = rng.choice([(.018,.008,.005),(.036,.014,.009),(.011,.006,.004)])
        def root_hair(t,v):
            x = root+side*(t*(2+3*u)+.56*sin(4*t))+(v-.5)*(.12+.81*sin(pi*t))
            z = min(408,base+length*t)
            point(x,surface(x,z)+.41+.9*sin(pi*t),z,tint)
        patch(6,1,root_hair,True)
    # The roots are rigid on the skull, only longer hair carries inertia.
    helpers['colored_mesh']('Hairline',verts,faces,paint,material)

"""Anatomy pass and portable tangent-space surface maps for the field ranger."""
from math import exp, sin
import bpy
import numpy as np


def bell(value, center, width):
    return exp(-((value-center)/width)**2)


def shape(mesh):
    # Work in the source A-pose. Identical continuous deformation on the trim
    # and the body keeps the eyelids, buttons and collar against the surface.
    for vertex in mesh.vertices:
        x, y, z = vertex.co
        u = abs(x)
        h = (z + .5) * 1.78
        head = min(1, max(0, (h-1.29)/.105))
        head *= head * (3-2*head)
        if head:
            # Deeper orbital sockets, malar prominence, bridge and jaw taper.
            front = min(1, max(0, -y * 20))
            eye = bell(u,.0325,.019)*bell(z,.376,.012)
            cheek = bell(u,.039,.018)*bell(z,.355,.015)
            bridge = bell(u,0,.008)*bell(z,.358,.021)
            chin = bell(u,0,.023)*bell(z,.311,.011)
            y += front * (.0035*eye - .0034*cheek - .003*bridge - .0024*chin)
            # Paired supraorbital ridges, inner canthus, alae and philtrum.
            # The coordinates here precede the head's vertical compression.
            ridge = bell(u,.030,.022)*bell(z,.392-.095*u,.0075)
            trough = bell(u,.026,.013)*bell(z,.366,.0048)
            wing = bell(u,.009,.005)*bell(z,.345,.005)
            tip = bell(x,0,.008)*bell(z,.348,.007)
            groove = bell(x,0,.0027)*bell(z,.335,.005)
            lip = bell(x,0,.016)*bell(z,.325,.004)
            jaw = bell(u,.033,.017)*bell(z,.318,.015)
            y += front*(.0013*trough+.0011*groove-.0031*ridge-.0026*wing
                        -.0021*tip-.0019*lip-.0016*jaw)
            x *= 1 - head*(.092 + .042*bell(z,.317,.016))
            y *= 1 - .075*head
            z -= .056*head*(z-.245)
        elif h > .78:
            torso = bell(u,0,.12)
            shoulder = bell(h,1.21,.09)*bell(u,.11,.062)
            waist = bell(h,.906,.083)*torso
            x *= 1 + .074*shoulder - .067*waist
            y *= 1 + .055*shoulder - .055*waist
            # Forearm mass tapers from elbow to wrist in the A-pose.
            y *= 1 + .105*bell(u,.245,.029) - .09*bell(u,.293,.019)
            # Shape the sleeve over the deltoid, then ease into the arm.
            deltoid = bell(u,.147,.031)*bell(z,.198,.044)
            y *= 1+.063*deltoid
            z += .0042*deltoid
            elbow = bell(u,.25,.023)*bell(z,.039,.044)
            y += .0032*elbow
            if u < .115:
                # Tension folds at the waist and under the vest pockets.
                y *= 1 + .027*sin(h*137+u*42)*bell(h,.929,.061)
        else:
            # Taper trouser knees, shape calf and ankle above the boots.
            side = 1 if x>0 else -1
            bulge = (.055*bell(h,.605,.105) - .072*bell(h,.42,.053)
                     + .071*bell(h,.30,.068) - .078*bell(h,.179,.045))
            x += (x-side*.075)*bulge*min(1,u/.038)
            y += (y-.016)*bulge + .005*bell(h,.304,.067)
            y -= .004*bell(h,.432,.037)*bell(u,.077,.034)*bell(y,-.036,.036)
            y *= 1 + .035*bell(h,.416,.065)*sin(h*129+u*59)
        vertex.co = (x,y,z)
    mesh.update()


def texture(nodes, name, rgb):
    height,width = rgb.shape[:2]
    image = bpy.data.images.new(name, width=width, height=height, alpha=False)
    image.colorspace_settings.name = 'Non-Color'
    pixels = np.ones((height,width,4), dtype=np.float32)
    pixels[:,:,:3] = rgb
    image.pixels.foreach_set(pixels.ravel())
    image.update()
    image.pack()
    node = nodes.new('ShaderNodeTexImage')
    node.image = image
    return node.outputs['Color']


def surfaces(material,skin_maps):
    nodes = material.node_tree.nodes
    link = material.node_tree.links.new
    shader = next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    atlas = next(n.image for n in nodes if n.type=='TEX_IMAGE')
    w,h = atlas.size
    pixels = np.empty(w*h*4, dtype=np.float32)
    atlas.pixels.foreach_get(pixels)
    base = pixels.reshape(h,w,4)
    r,g,b = [base[:,:,i] for i in range(3)]
    # Soft masks in linear color space. Keep leather, hair and lenses out
    # of the cotton weave and give the warm skin its own roughness response.
    skin = np.clip((r-1.5*g)*18,0,1)*np.clip((g-b)*40,0,1)
    face,sheen,pits = skin_maps
    skin = np.maximum(skin,face)
    fabric = (1-skin)*np.clip((g-.018)*17,0,1)
    rng = np.random.default_rng(2407)
    v,u = np.indices((h,w),dtype=np.float32)
    grain = rng.standard_normal((h,w),dtype=np.float32)
    pores = np.clip(grain,-2.5,1)
    yarn = np.sin(u*2.42+.19*np.sin(v*.46))*np.cos(v*2.18+.17*np.sin(u*.32))
    twill = yarn + .47*np.sin((u-v)*1.6) + .22*grain
    relief = .124*fabric*twill + .065*skin*pores + .012*grain
    # The face occupies a small atlas island. Keep indentations shallow
    # so individual texels do not read as large pits in portrait view.
    relief = relief*(1-.41*face)-.047*face*pits
    dy,dx = np.gradient(relief)
    normal = np.stack((-dx,-dy,np.ones_like(dx)),axis=2)
    normal /= np.linalg.norm(normal,axis=2,keepdims=True)
    # Quantize small slopes before PNG packing; suppress high-frequency
    # noise in distant mip levels while retaining the diagonal cloth grain.
    normal[:,:,:2] = np.round(normal[:,:,:2]*32)/32
    normal[:,:,2] = np.sqrt(np.maximum(0,1-(normal[:,:,:2]**2).sum(axis=2)))
    bump = nodes.new('ShaderNodeNormalMap')
    link(texture(nodes,'RangerWeaveAndPores',normal*.5+.5), bump.inputs['Color'])
    link(bump.outputs['Normal'], shader.inputs['Normal'])
    oil = .5+.25*np.sin(u*.101+v*.031)+.25*np.cos(v*.081-u*.05)
    rough = np.clip(.62+.23*fabric-(.065+.092*oil)*skin+.032*grain,.42,.94)
    rough = np.clip(rough + face*(.061*pits-.059*sheen),.39,.94)
    # glTF uses green for roughness and blue for metalness.
    rough = rough.reshape(h//2,2,w//2,2).mean(axis=(1,3))
    rough = np.round(rough*32)/32
    packed = np.stack((np.ones_like(rough),rough,np.zeros_like(rough)),axis=2)
    split = nodes.new('ShaderNodeSeparateColor')
    link(texture(nodes,'RangerFiberRoughness',packed),split.inputs[0])
    link(split.outputs['Green'],shader.inputs['Roughness'])
    link(split.outputs['Blue'],shader.inputs['Metallic'])

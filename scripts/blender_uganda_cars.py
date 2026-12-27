"""Blender 4.x/5.x headless automotive generator for all 6 real Ugandan vehicles.
Uses real Blender bmesh + Catmull-Clark Subdivision Surface (SUBSURF) + Weighted Normals +
meter-scale triplanar UVs + glTF 2.0 (.glb) export so every vehicle has Class-A reflections,
solid stamped-steel pillars, recessed flush glass, dark interior cabin tubs, jewel lamps,
and crisp metallic-flake / tyre-grain UV mapping in Three.js.

Run with:
  blender -b -P scripts/blender_uganda_cars.py
"""
import sys
from math import sin, cos, sqrt, exp, pi
from pathlib import Path

import bpy
import bmesh
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import rally_mesh as mesh
import uganda_cars as ug


def add_triplanar_uvs(obj, scale=1.0):
    """Assign clean meter-scale triplanar UVs in bmesh so Three.js normalMap & bumpMap render sharply."""
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    uv_layer = bm.loops.layers.uv.verify()
    for face in bm.faces:
        n = face.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in face.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * scale, co.y * scale
            elif ax >= ay and ax >= az:
                u, v = co.y * scale, co.z * scale
            else:
                u, v = co.x * scale, co.z * scale
            loop[uv_layer].uv = (u, v)
    bm.to_mesh(me)
    bm.free()


def weld_and_polish_object(obj, subsurf_levels=0, merge_dist=0.0018, uv_scale=1.0):
    """Weld panel seams, apply optional Catmull-Clark Subsurf, Weighted Normals, and triplanar UVs."""
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=merge_dist)
    bm.to_mesh(me)
    bm.free()

    for poly in me.polygons:
        poly.use_smooth = True

    if subsurf_levels > 0:
        mod = obj.modifiers.new(name='Subsurf', type='SUBSURF')
        mod.subdivision_type = 'CATMULL_CLARK'
        mod.levels = subsurf_levels
        mod.render_levels = subsurf_levels

    wn = obj.modifiers.new(name='WeightedNormal', type='WEIGHTED_NORMAL')
    wn.keep_sharp = False
    wn.weight = 50

    # Bake modifiers onto mesh data cleanly
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_obj = obj.evaluated_get(depsgraph)
    new_me = bpy.data.meshes.new_from_object(eval_obj)
    obj.modifiers.clear()
    old_me = obj.data
    obj.data = new_me
    bpy.data.meshes.remove(old_me)

    add_triplanar_uvs(obj, scale=uv_scale)


def add_solid_cabin_core(spec):
    """Build an opaque dark-charcoal interior cabin tub & solid stamped-steel window frames
    inside the greenhouse so windows look deep, flush, and never hollow."""
    kind = spec['kind']
    hw = spec['half_w']
    belt_y = spec['belt_base']
    roof_h = spec['roof_h']
    ws_base = spec['ws_base']
    roof_f = spec['roof_f']
    roof_b = spec['roof_b']
    rear_base = spec['rear_base']
    roof_w = hw * spec['roof_w_ratio']

    # Opaque interior liner (headliner + dark rear bulkhead + lower cabin tub) recessed 4.5 cm inside glass
    z_front = ws_base + 0.14
    z_back = rear_base - 0.12
    z_mid = 0.5 * (z_front + z_back)
    z_len = max(0.5, (z_back - z_front) * 0.46)
    y_bot = belt_y - 0.22
    y_top = roof_h - 0.06
    y_mid = 0.5 * (y_bot + y_top)
    y_rad = max(0.18, (y_top - y_bot) * 0.46)

    # Main opaque dark cabin core + headliner (prevents seeing road/sky through cabin!)
    ug.pod('Rubber', 0.0, y_mid - 0.06, z_mid, roof_w * 0.88, y_rad * 0.88, z_len, 0.34)
    # Dashboard cowl & steering binnacle silhouette
    ug.pod('Leather', 0.0, belt_y - 0.02, ws_base + 0.28, hw * 0.78, 0.14, 0.28, 0.32)
    # Solid stamped-steel D-pillar / rear quarter panel cheeks on SUVs, Wagon & Van
    if kind in ('prado', 'forester', 'harrier', 'hiace'):
        for s in (-1, 1):
            z_d0 = roof_b - (0.14 if kind == 'hiace' else 0.18)
            z_d1 = rear_base - 0.02
            for v_frac in (0.25, 0.55, 0.82):
                y_p = belt_y + (roof_h - belt_y) * v_frac
                x_p = s * (hw * 0.94 + (roof_w - hw * 0.94) * v_frac)
                z_p = z_d1 + (z_d0 - z_d1) * v_frac
                ug.pod('Paint', x_p - s * 0.02, y_p, z_p, 0.042, 0.12, 0.095 if kind == 'prado' else 0.085, 0.36)
            # Thick lower beltline rubber window weatherstrip along side windows
            strip_pts = [
                (
                    s * (hw * 0.955 - 0.02 * (u ** 2)),
                    belt_y + 0.02 + 0.02 * (ws_base + (rear_base - ws_base) * u),
                    ws_base + 0.05 + (rear_base - ws_base - 0.10) * u,
                )
                for u in mesh.seq(16)
            ]
            mesh.tube('Rubber', strip_pts, 0.015, 8)
            if kind in ('premio', 'harrier'):
                mesh.tube('Chrome', [(x + s * 0.006, y + 0.004, z) for x, y, z in strip_pts], 0.007, 6)


def build_uganda_car_in_blender(spec):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mesh.batches.clear()
    mesh.prefix = 'Body'

    # Generate base parametric geometry via uganda_cars.py (now running with HAS_BPY=True!)
    # We call build_vehicle's geometry pipeline, inject solid cabin core, then polish in Blender!
    palette = dict(ug.BASE_PALETTE, Paint=spec['paint'], Stripe=spec['stripe'], Alloy=spec['rim'])

    # Temporarily intercept export_glb so we can add Blender modifiers & UVs before exporting!
    orig_export = mesh.export_glb
    orig_build = mesh.build
    mesh.export_glb = lambda *_a, **_kw: None
    mesh.build = lambda *_a, **_kw: None
    try:
        ug.build_vehicle(spec)
    finally:
        mesh.export_glb = orig_export
        mesh.build = orig_build

    # Inject solid opaque cabin core + stamped rear D-pillars + window weatherstrips
    mesh.prefix = 'Body'
    add_solid_cabin_core(spec)

    # Materialize all meshes into Blender scene
    mesh.build(palette)

    # Apply real Blender welding, Catmull-Clark Subsurf, Weighted Normals & triplanar UVs!
    for obj in list(bpy.data.objects):
        if obj.type != 'MESH':
            continue
        name = obj.name
        if name in ('Body_Paint', 'Body_Stripe'):
            weld_and_polish_object(obj, subsurf_levels=1, merge_dist=0.0022, uv_scale=1.2)
        elif name in ('Wheel_Alloy', 'Wheel_Tyre', 'Wheel_Tread'):
            weld_and_polish_object(obj, subsurf_levels=1, merge_dist=0.0015, uv_scale=2.2)
        else:
            weld_and_polish_object(obj, subsurf_levels=0, merge_dist=0.0012, uv_scale=1.4)

    out_path = ROOT / 'public' / 'rally' / f"{spec['file']}.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_cameras=False,
        export_lights=False,
    )
    print(f"[Blender] Exported {out_path.name}: {out_path.stat().st_size / 1024:.1f} KB")


def polish_polo_in_blender():
    """Rebuild and polish the 2006 VW Polo 9N3 inside real Blender with Weighted Normals & triplanar UVs."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    polo_glb = ROOT / 'public' / 'rally' / 'polo-9n3.glb'
    bpy.ops.import_scene.gltf(filepath=str(polo_glb))
    for obj in list(bpy.data.objects):
        if obj.type != 'MESH':
            continue
        if obj.name == 'Body_Onyx':
            weld_and_polish_object(obj, subsurf_levels=0, merge_dist=0.0018, uv_scale=1.2)
        elif obj.name in ('Wheel_Alloy', 'Wheel_Tyre', 'Wheel_Tread'):
            weld_and_polish_object(obj, subsurf_levels=0, merge_dist=0.0012, uv_scale=2.2)
        else:
            add_triplanar_uvs(obj, scale=1.4)
    bpy.ops.export_scene.gltf(
        filepath=str(polo_glb),
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_cameras=False,
        export_lights=False,
    )
    print(f"[Blender] Polished {polo_glb.name}: {polo_glb.stat().st_size / 1024:.1f} KB")


if __name__ == '__main__':
    for spec in ug.SPECS:
        build_uganda_car_in_blender(spec)
    polish_polo_in_blender()

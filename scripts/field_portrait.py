"""Blender CPU inspection render of the exported ranger. Pass -- output.png."""
import bpy
import sys
from mathutils import Vector
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(Path(__file__).resolve().parents[1] / 'public/models/ranger-field.glb'))
scene = bpy.context.scene
for obj in scene.objects:
    if obj.name.startswith('FieldKit'):
        obj.hide_render = True
scene.render.engine = 'CYCLES'
scene.cycles.samples = 5
scene.cycles.max_bounces = 2
scene.cycles.use_denoising = True
scene.render.resolution_x = 620
scene.render.resolution_y = 700
scene.render.resolution_percentage = 100
scene.render.filepath = sys.argv[-1]
scene.world = bpy.data.worlds.new('Softbox')
scene.world.color = (.34,.38,.41)
for position, energy in [((-.6,-.9,1),36), ((.7,-.55,.4),13), ((.5,.4,.88),25)]:
    bpy.ops.object.light_add(type='AREA',location=position)
    light = bpy.context.object
    light.rotation_euler = (Vector((0,0,.27))-light.location).to_track_quat('-Z','Y').to_euler()
    light.data.energy = energy
    light.data.size = .65
bpy.ops.object.camera_add(location=(0,-2,.22),rotation=(1.5707963,0,0))
scene.camera = bpy.context.object
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=.60
bpy.ops.render.render(write_still=True)

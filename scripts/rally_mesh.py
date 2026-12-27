"""Shared surface primitives for rally assets (Blender bpy OR pure-Python glTF 2.0 .glb).
Input axes match Three.js (X right, Y up, -Z forward).
"""
from math import copysign, sin, cos, pi, sqrt
import json
import struct
from pathlib import Path

try:
    import bpy
    from mathutils import Vector
    HAS_BPY = True
except ImportError:
    bpy = None
    HAS_BPY = False

    class Vector:
        __slots__ = ('x', 'y', 'z')

        def __init__(self, coords):
            self.x, self.y, self.z = float(coords[0]), float(coords[1]), float(coords[2])

        def __sub__(self, other):
            return Vector((self.x - other.x, self.y - other.y, self.z - other.z))

        def __add__(self, other):
            return Vector((self.x + other.x, self.y + other.y, self.z + other.z))

        def __rmul__(self, scalar):
            return Vector((self.x * scalar, self.y * scalar, self.z * scalar))

        def dot(self, other):
            return self.x * other.x + self.y * other.y + self.z * other.z

        def cross(self, other):
            return Vector((
                self.y * other.z - self.z * other.y,
                self.z * other.x - self.x * other.z,
                self.x * other.y - self.y * other.x,
            ))

        def normalized(self):
            mag = sqrt(self.x * self.x + self.y * self.y + self.z * self.z)
            if mag < 1e-12:
                return Vector((0.0, 1.0, 0.0))
            return Vector((self.x / mag, self.y / mag, self.z / mag))

        def __iter__(self):
            yield self.x
            yield self.y
            yield self.z


batches = {}
prefix = 'Body'


def seq(n):
    return [i / n for i in range(n + 1)]


def grid(mat, us, vs, point, flip=False):
    verts, faces = batches.setdefault((prefix, mat), ([], []))
    start, stride = len(verts), len(us)
    for j, v in enumerate(vs):
        for i, u in enumerate(us):
            x, y, z = point(u, v)
            # Store in Blender Z-up when bpy is active, or directly in glTF Y-up otherwise.
            verts.append((float(x), float(-z), float(y)) if HAS_BPY else (float(x), float(y), float(z)))
            if i and j:
                k = start + j * stride + i
                f = (k - stride - 1, k - stride, k, k - 1)
                faces.append(f[::-1] if flip else f)


def tube(mat, path, r, n=8):
    rings = []
    pts = list(map(Vector, path))
    axis = Vector((0, 1, 0))
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        if abs(d.dot(axis)) > 0.995:
            axis = Vector((1, 0, 0))
        b = d.cross(axis).normalized()
        axis = b.cross(d)
        rings.append((p, axis, b))

    def pt(u, i):
        p, a, b = rings[i]
        return p + r * (cos(u * 2 * pi) * a + sin(u * 2 * pi) * b)

    grid(mat, seq(n), range(len(pts)), pt)


def oval(mat, center, scale, n=20, m=10, slope=0, power=1):
    def shp(x):
        return copysign(abs(x) ** power, x)

    def pt(u, v):
        a, b = u * 2 * pi, (v - 0.5) * pi
        x = scale[0] * shp(cos(b) * cos(a))
        return (
            center[0] + x,
            center[1] + scale[1] * shp(sin(b)),
            center[2] + scale[2] * shp(cos(b) * sin(a)) + slope * x,
        )

    grid(mat, seq(n), seq(m), pt, True)


def build(palette):
    if not HAS_BPY:
        return
    for (group, finish), (verts, faces) in batches.items():
        name = group + '_' + finish
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(verts, [], faces)
        mesh.validate()
        mesh.update()
        for poly in mesh.polygons:
            poly.use_smooth = True
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        mat = bpy.data.materials.get(finish) or bpy.data.materials.new(finish)
        c = bytes.fromhex(palette[finish])
        mat.diffuse_color = (
            *(max(0.001, (v / 255) ** 2.2) for v in c),
            0.62 if finish == 'Glass' else 0.24 if finish == 'Lens' else 1,
        )
        mat.metallic = 0.72 if finish in ('Alloy', 'Chrome', 'Onyx') else 0.05
        mat.roughness = 0.2 if finish in ('Glass', 'Onyx', 'Chrome', 'Lens') else 0.5
        mesh.materials.append(mat)


def export_glb(filepath, palette):
    """Export all accumulated batches directly to a binary glTF 2.0 (.glb) file."""
    if HAS_BPY:
        bpy.ops.export_scene.gltf(
            filepath=str(filepath),
            export_format='GLB',
            export_yup=True,
            export_cameras=False,
            export_lights=False,
        )
        return

    bin_chunks = bytearray()
    buffer_views = []
    accessors = []
    materials = []
    mat_index = {}
    meshes = []
    nodes = []

    def append_bytes(raw: bytes, target: int | None = None) -> int:
        while len(bin_chunks) % 4 != 0:
            bin_chunks.append(0)
        offset = len(bin_chunks)
        bin_chunks.extend(raw)
        bv = {'buffer': 0, 'byteOffset': offset, 'byteLength': len(raw)}
        if target is not None:
            bv['target'] = target
        buffer_views.append(bv)
        return len(buffer_views) - 1

    def get_material(finish: str) -> int:
        if finish in mat_index:
            return mat_index[finish]
        c = bytes.fromhex(palette[finish])
        alpha = 0.62 if finish == 'Glass' else 0.24 if finish == 'Lens' else 1.0
        base_color = [round(max(0.001, (v / 255.0) ** 2.2), 5) for v in c] + [alpha]
        mat_def = {
            'name': finish,
            'pbrMetallicRoughness': {
                'baseColorFactor': base_color,
                'metallicFactor': 0.72 if finish in ('Alloy', 'Chrome', 'Onyx') else 0.05,
                'roughnessFactor': 0.2 if finish in ('Glass', 'Onyx', 'Chrome', 'Lens') else 0.5,
            },
        }
        if alpha < 1.0:
            mat_def['alphaMode'] = 'BLEND'
        idx = len(materials)
        materials.append(mat_def)
        mat_index[finish] = idx
        return idx

    for (group, finish) in sorted(batches.keys()):
        verts, faces = batches[(group, finish)]
        if not verts or not faces:
            continue

        # Triangulate quads and compute crease-angle welded smooth vertex normals across panel seams.
        raw_tris = []
        tri_normals = []

        def add_tri(a: int, b: int, c: int):
            ax, ay, az = verts[a]
            bx, by, bz = verts[b]
            cx, cy, cz = verts[c]
            ux, uy, uz = bx - ax, by - ay, bz - az
            vx, vy, vz = cx - ax, cy - ay, cz - az
            fnx = uy * vz - uz * vy
            fny = uz * vx - ux * vz
            fnz = ux * vy - uy * vx
            mag_sq = fnx * fnx + fny * fny + fnz * fnz
            if mag_sq < 1e-20:
                return
            raw_tris.append((a, b, c))
            inv = 1.0 / sqrt(mag_sq)
            tri_normals.append((fnx, fny, fnz, fnx * inv, fny * inv, fnz * inv))

        for f in faces:
            if len(f) == 4:
                add_tri(f[0], f[1], f[2])
                add_tri(f[0], f[2], f[3])
            elif len(f) == 3:
                add_tri(f[0], f[1], f[2])

        if not raw_tris:
            continue

        # Spatial hash (~0.5 mm buckets) welds normals across adjacent grid() panels
        # whenever face normals agree within a 52-degree automotive crease angle (cos 52° ≈ 0.615),
        # while preserving sharp creases where panels meet at steeper angles.
        pos_buckets: dict[tuple[int, int, int], list[tuple[int, int]]] = {}
        for t_idx, (a, b, c) in enumerate(raw_tris):
            for corner, v_idx in enumerate((a, b, c)):
                vx, vy, vz = verts[v_idx]
                key = (int(round(vx * 2000.0)), int(round(vy * 2000.0)), int(round(vz * 2000.0)))
                bucket = pos_buckets.get(key)
                if bucket is None:
                    pos_buckets[key] = [(t_idx, corner)]
                else:
                    bucket.append((t_idx, corner))

        # Build deduplicated (position, welded_normal) vertex buffer so smooth grids share indexed vertices
        out_verts: list[tuple[float, float, float]] = []
        out_norms: list[tuple[float, float, float]] = []
        tris: list[tuple[int, int, int]] = []
        corner_out = [[0, 0, 0] for _ in range(len(raw_tris))]
        cos_crease = 0.615

        for p_key, entries in pos_buckets.items():
            if len(entries) == 1:
                t_idx, corner = entries[0]
                v_idx = raw_tris[t_idx][corner]
                _, _, _, unx, uny, unz = tri_normals[t_idx]
                out_idx = len(out_verts)
                out_verts.append(verts[v_idx])
                out_norms.append((unx, uny, unz))
                corner_out[t_idx][corner] = out_idx
                continue

            local_cache: dict[tuple[int, int, int], int] = {}
            for t_idx, corner in entries:
                v_idx = raw_tris[t_idx][corner]
                _, _, _, ref_x, ref_y, ref_z = tri_normals[t_idx]
                sx = sy = sz = 0.0
                for other_t, _ in entries:
                    awx, awy, awz, onx, ony, onz = tri_normals[other_t]
                    if ref_x * onx + ref_y * ony + ref_z * onz >= cos_crease:
                        sx += awx
                        sy += awy
                        sz += awz
                ln = sqrt(sx * sx + sy * sy + sz * sz)
                if ln > 1e-12:
                    wn = (sx / ln, sy / ln, sz / ln)
                else:
                    wn = (ref_x, ref_y, ref_z)
                n_key = (int(round(wn[0] * 4000.0)), int(round(wn[1] * 4000.0)), int(round(wn[2] * 4000.0)))
                out_idx = local_cache.get(n_key)
                if out_idx is None:
                    out_idx = len(out_verts)
                    out_verts.append(verts[v_idx])
                    out_norms.append(wn)
                    local_cache[n_key] = out_idx
                corner_out[t_idx][corner] = out_idx

        for a_out, b_out, c_out in corner_out:
            tris.append((a_out, b_out, c_out))

        pos_bytes = bytearray()
        norm_bytes = bytearray()
        min_v = [float('inf'), float('inf'), float('inf')]
        max_v = [float('-inf'), float('-inf'), float('-inf')]

        for (vx, vy, vz), (wnx, wny, wnz) in zip(out_verts, out_norms):
            if vx < min_v[0]:
                min_v[0] = vx
            if vy < min_v[1]:
                min_v[1] = vy
            if vz < min_v[2]:
                min_v[2] = vz
            if vx > max_v[0]:
                max_v[0] = vx
            if vy > max_v[1]:
                max_v[1] = vy
            if vz > max_v[2]:
                max_v[2] = vz
            pos_bytes.extend(struct.pack('<3f', vx, vy, vz))
            norm_bytes.extend(struct.pack('<3f', wnx, wny, wnz))

        use_u32 = len(out_verts) > 65535
        idx_fmt = '<3I' if use_u32 else '<3H'
        idx_comp = 5125 if use_u32 else 5123
        idx_bytes = bytearray()
        for a, b, c in tris:
            idx_bytes.extend(struct.pack(idx_fmt, a, b, c))

        pos_bv = append_bytes(bytes(pos_bytes), 34962)
        norm_bv = append_bytes(bytes(norm_bytes), 34962)
        idx_bv = append_bytes(bytes(idx_bytes), 34963)

        pos_acc = len(accessors)
        accessors.append({
            'bufferView': pos_bv,
            'componentType': 5126,
            'count': len(out_verts),
            'type': 'VEC3',
            'min': min_v,
            'max': max_v,
        })
        norm_acc = len(accessors)
        accessors.append({
            'bufferView': norm_bv,
            'componentType': 5126,
            'count': len(out_verts),
            'type': 'VEC3',
        })
        idx_acc = len(accessors)
        accessors.append({
            'bufferView': idx_bv,
            'componentType': idx_comp,
            'count': len(tris) * 3,
            'type': 'SCALAR',
        })

        name = f'{group}_{finish}'
        mesh_idx = len(meshes)
        meshes.append({
            'name': name,
            'primitives': [{
                'attributes': {'POSITION': pos_acc, 'NORMAL': norm_acc},
                'indices': idx_acc,
                'material': get_material(finish),
            }],
        })
        nodes.append({'name': name, 'mesh': mesh_idx})

    while len(bin_chunks) % 4 != 0:
        bin_chunks.append(0)

    gltf = {
        'asset': {'version': '2.0', 'generator': 'entebbe-rally-mesh-py'},
        'scene': 0,
        'scenes': [{'name': 'Scene', 'nodes': list(range(len(nodes)))}],
        'nodes': nodes,
        'meshes': meshes,
        'materials': materials,
        'accessors': accessors,
        'bufferViews': buffer_views,
        'buffers': [{'byteLength': len(bin_chunks)}],
    }
    json_bytes = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
    while len(json_bytes) % 4 != 0:
        json_bytes += b' '

    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_chunks)
    out_path = Path(filepath)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open('wb') as f:
        f.write(struct.pack('<4sII', b'glTF', 2, total_len))
        f.write(struct.pack('<I4s', len(json_bytes), b'JSON'))
        f.write(json_bytes)
        f.write(struct.pack('<I4s', len(bin_chunks), b'BIN\x00'))
        f.write(bin_chunks)

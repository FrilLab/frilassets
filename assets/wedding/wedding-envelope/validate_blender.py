"""Check model.glb geometry, pivots and motion clearance, and model.blend dependencies.

Read-only. Run with:
  Blender --background --factory-startup --python-exit-code 1 --python validate_blender.py
"""
import math
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix
from mathutils.bvhtree import BVHTree

PACKAGE = Path(__file__).resolve().parent
PARTS = {  # name: (triangles, welded vertices, origin in Blender axes)
    "Envelope_Body": (1424, 714, (0, 0, 0)),
    "Envelope_Flap": (330, 167, (0, 0.00245, 0.11039)),
    "Letter_Card": (380, 192, (0, 0.0001, 0.0905)),
}
REST_ANGLE = -11.5


def mesh(name):
    result = bmesh.new()
    result.from_mesh(bpy.data.objects[name].data)
    bmesh.ops.remove_doubles(result, verts=result.verts, dist=1e-7)
    result.faces.ensure_lookup_table()
    return result


def placed(name, angle=0.0, lift=0.0):
    """Collision tree at a hinge angle (degrees about X) and vertical offset (meters)."""
    copy = mesh(name)
    location = bpy.data.objects[name].location
    copy.transform(Matrix.Translation((location.x, location.y, location.z + lift))
                   @ Matrix.Rotation(math.radians(angle), 4, "X"))
    tree = BVHTree.FromBMesh(copy)
    copy.free()
    return tree


def check_geometry():
    for name, (triangles, vertices, origin) in PARTS.items():
        item, geometry = bpy.data.objects[name], mesh(name)
        assert (len(geometry.faces), len(geometry.verts)) == (triangles, vertices), name
        assert all(edge.is_manifold for edge in geometry.edges), f"{name}: open edge"
        assert all(face.calc_area() > 1e-14 for face in geometry.faces), f"{name}: degenerate face"
        assert (item.location - type(item.location)(origin)).length < 1e-6, f"{name}: origin moved"
        tree = BVHTree.FromBMesh(geometry)
        crossing = [pair for pair in tree.overlap(tree)
                    if not set(geometry.faces[pair[0]].verts) & set(geometry.faces[pair[1]].verts)]
        assert not crossing, f"{name}: self-intersection"
        geometry.free()
    angle = math.degrees(bpy.data.objects["Envelope_Flap"].matrix_world.to_euler().x)
    assert abs(angle - REST_ANGLE) < 0.01, f"Unexpected flap angle: {angle}"


def check_motion():
    body, rest_card, low_card = placed("Envelope_Body"), placed("Letter_Card"), placed("Letter_Card", lift=-0.03)
    rest_flap = placed("Envelope_Flap", REST_ANGLE)
    for angle in range(-130, 91):
        flap = placed("Envelope_Flap", angle)
        assert not flap.overlap(body), f"Flap meets body at {angle} degrees"
        assert not flap.overlap(low_card), f"Flap meets lowered card at {angle} degrees"
        assert angle > 2 or not flap.overlap(rest_card), f"Flap meets resting card at {angle} degrees"
    for millimeters in range(-38, 101):
        card = placed("Letter_Card", lift=millimeters / 1000)
        assert not card.overlap(body) and not card.overlap(rest_flap), f"Card collides at {millimeters} mm"
    # Known limitation: the rigid flap cannot fold flat against the front.
    assert all(placed("Envelope_Flap", angle).overlap(body) for angle in range(100, 180)), \
        "The flap can now close; update the documented motion limits"


bpy.ops.wm.open_mainfile(filepath=str(PACKAGE / "model.blend"))
assert not bpy.utils.blend_paths(), "model.blend references external files"
assert PARTS.keys() <= set(bpy.data.objects.keys()), "model.blend is missing a part"
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(PACKAGE / "model.glb"))
assert {item.name for item in bpy.data.objects} == PARTS.keys(), "Unexpected GLB objects"
check_geometry()
check_motion()
print("PASS  geometry, pivots, motion limits and source dependencies")

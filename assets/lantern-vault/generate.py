"""Run in Blender background mode. Dimensions in metres, Y up in glTF."""
import bpy, math
from pathlib import Path
from math import cos,sin,pi
root=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
def rgb(s):return tuple((v/255)**2.2 for v in bytes.fromhex(s))+(1,)
# Profiled cornices and ribs share their finish. Keep editable by finish.
parts={}
def quad(name,pts):
    vs,fs=parts.setdefault(name,([],[]))
    fs.append(tuple(range(len(vs),len(vs)+len(pts))))
    vs.extend((x,-z,y) for x,y,z in pts)
def strip(name,a,b,c,d):
    quad(name,[a,b,c,d])
def prism(name,ends):
    a,b=ends
    quad(name,a[::-1]);quad(name,b)
    for i in range(4):quad(name,[a[i-1],a[i],b[i],b[i-1]])
def block(name,x,y,z,w,h,d):
    prism(name,[[(x+i*w/2,y+j*h/2,z+k*d/2) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]] for k in (-1,1)])
def arch(name,z,d,r,h,t,steps=36):
    def row(i):
        u=pi*i/steps
        return [(a*cos(u),5.1+b*sin(u),z+k*d/2) for a,b,k in [(r,h,-1),(r+t,h+t,-1),(r+t,h+t,1),(r,h,1)]]
    for i in range(steps):
        a,b=row(i),row(i+1)
        for j in range(4):quad(name,[a[j-1],a[j],b[j],b[j-1]])
def ray(name,x,y,u,v,z,w,d):
    m=math.hypot(u-x,v-y)
    a,b=w*(y-v)/(2*m),w*(u-x)/(2*m)
    prism(name,[[(X+i*a,Y+i*b,z+k*d/2) for X,Y,i in [(x,y,-1),(u,v,-1),(u,v,1),(x,y,1)]] for k in [-1,1]])
for s in [-1,1]:
    # Side galleries. Slender pilasters frame the display surfaces.
    block('Aisle',s*7.44,5.29,0,3.24,.13,20)
    for y,w,h,n in [(.08,.09,.16,'Plinth'),(.18,.052,.037,'Shadow'),(4.69,.07,.09,'Plinth'),(4.77,.12,.035,'Bronze'),(4.85,.19,.12,'Stone'),(4.99,.32,.14,'Trim'),(5.12,.46,.13,'Plinth')]:
        block(n,s*(9-w/2),y,0,w,h,20)
        block(n,0,y,s*(10-w/2),18,h,w)
    for z in (-9.38,-6.3,6.3,9.38):
        block('Stone',s*8.89,2.47,z,.25,4.8,.62)
        block('Trim',s*8.75,2.5,z,.04,4.43,.5)
    for z in (-9.55,-6,6,9.55):
        x=s*5.97
        block('Stone',x,2.48,z,.6,4.68,.64)
        for y,w,h,n in [(.14,.87,.28,'Plinth'),(.33,.76,.1,'Trim'),(.42,.71,.07,'Stone'),(4.51,.68,.11,'Plinth'),(4.63,.77,.10,'Trim'),(4.76,.92,.15,'Stone'),(4.89,1.04,.1,'Trim'),(5,1.11,.1,'Plinth')]:
            block(n,x,y,z,w,h,w)
        block('Trim',s*7.44,5.11,z,3.1,.22,.56)
        for k in [-1,1]:
            block('Plinth',x+.201*k,2.462,z+.321,.018,4.013,.008)
            block('Plinth',x+.201*k,2.462,z-.321,.018,4.013,.008)
    block('Stone',s*5.96,5.1,0,.85,.31,20)
    block('Bronze',s*5.54,5.02,0,.035,.042,20)
    block('Glass',0,6.96,s*9.98,11.7,3.65,.025)
    # A fanlight at each end, with concentric reveals.
    z=s*9.73
    for i in range(1,14):
        a=i*pi/14
        ray('Steel',.82*cos(a),5.1+.54*sin(a),5.77*cos(a),5.1+3.57*sin(a),z,.045,.05)
    for r in (.85,2.55,4.25,5.6):
        arch('Steel',z,.09,r,r*.62,.058)
    block('Stone',0,5.15,s*9.53,11.6,.2,.28)
    block('Bronze',0,5.26,s*9.51,11.6,.031,.31)
# Glazing with a deep coffer on both sides of each transverse arch.
for i in range(26):
    a,b=pi*i/26,pi*(i+1)/26
    quad('Glass',[(5.85*cos(t),5.1+3.62*sin(t),z) for t,z in [(a,-10),(a,10),(b,10),(b,-10)]])
    block('Steel',5.81*cos(a),5.1+3.59*sin(a),0,.06,.083,20)
for z in range(-9,10):
    if z%6:arch('Steel',z,.054,5.78,3.55,.077,26)
for z in [-9.48,-6,0,6,9.48]:
    arch('Stone',z,.57,5.58,3.28,.34)
    for k in [-1,1]:
        arch('Trim',z+k*.27,.098,5.5,3.2,.14)
        arch('Plinth',z+k*.32,.055,5.64,3.34,.065)
    arch('Trim',z,.27,5.56,3.26,.04)
for z in (-2.6,3.5):
    for s in [-1,1]:
        x=s*3.52
        block('Oak',x,.423,z,.81,.115,2.85)
        for k in [-1,1]:block('Shadow',x,.19,z+k*1.03,.64,.38,.136)
# Entrance at +Z. Perimeter reveal and flush centre seam.
block('Shadow',0,2.1,9.959,4.32,4.2,.071)
for sign in [-1,1]:
    block('Oak',sign*1.015,2.046,9.89,2,4.09,.08)
    for x in [.14,1.89]:
        block('Bronze',sign*x,2.04,9.827,.026,3.804,.046)
    for y in [.14,3.94]:
        block('Bronze',sign*1.015,y,9.827,1.76,.026,.046)
    block('Bronze',sign*.26,1.23,9.77,.047,.76,.088)
    for i in range(15):
        block('Shadow',sign*(.39+.094*i),2.04,9.841,.011,3.63,.03)
palette=dict(Aisle='c7beae',Plinth='ab9e8b',Shadow='443933',Stone='deceba',Trim='f2e6d5',Bronze='90724c',Glass='fbf7ec',Steel='756958',Oak='795339')
for name,(vs,fs) in parts.items():
    me=bpy.data.meshes.new(name);me.from_pydata(vs,[],fs);me.update()
    ob=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(ob)
    mat=bpy.data.materials.new(name);mat.diffuse_color=rgb(palette[name]);mat.use_backface_culling=False
    mat.use_nodes=True
    shader=mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=mat.diffuse_color
    shader.inputs['Roughness'].default_value=.79
    me.materials.append(mat)
# Local box projection. One texture repeat per metre.
for obj in bpy.context.scene.objects:
    mesh=obj.data
    mesh.update()
    uv=mesh.uv_layers.new(name='Metric')
    for face in mesh.polygons:
        axis=max(range(3),key=lambda i:abs(face.normal[i]))
        for loop in face.loop_indices:
            co=mesh.vertices[mesh.loops[loop].vertex_index].co+obj.location
            uv.data[loop].uv=tuple(co[i] for i in range(3) if i!=axis)
bpy.ops.wm.save_as_mainfile(filepath=str(root/'model.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(root/'model.glb'),export_format='GLB',export_yup=True,export_cameras=False,export_lights=False)

"""Upright +Y after export. Node origins are the rigid bind points."""
import bpy
from math import cos, sin, pi
from pathlib import Path
root=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
mats={}
for key,color in dict(Cloth='494846',Twill='343333',Hair='342a25',Skin='b6886d',Leather='2b2420',Linen='d0bda3',Metal='b39968',Rose='91594b',Satchel='704833',Edge='59331f',Eye='efe3cf',Iris='402c26',Shade='975e49').items():
    mat=bpy.data.materials.new(key)
    mat.diffuse_color=tuple((v/255)**2.2 for v in bytes.fromhex(color))+(1,)
    mat.use_nodes=True
    shader=mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=mat.diffuse_color
    shader.inputs['Roughness'].default_value=.79
    mats[key]=mat
def xyz(x,y,z):return x,-z,y
def part(name,mat,pivot,x,rows,n=12):
    vs=[];faces=[]
    for y,z,w,d,*shift in rows:
        for i in range(n):
            a=i*2*pi/n
            if name in ('Lip','Chin'):
                vs.append(xyz(w*cos(a),y-pivot[1]+.004*cos(a)**2,z+d*sin(a)-.002*cos(a)**2))
                continue
            if name=='Duster':
                # Shallow radial pleats grow away from the waist.
                fold=(1+.045*cos(10*a)*min(1,max(0,(.94-y)*3)))
                vs.append(xyz(w*cos(a)*fold,y-pivot[1]-.004*cos(4*a),z+d*sin(a)*fold))
                continue
            vs.append(xyz(x+(shift[0] if shift else 0)+w*cos(a)-pivot[0],y-pivot[1],z+d*sin(a)-pivot[2]))
    for k in range(0,len(vs)-n,n):
        for i in range(n):
            a=k+i;b=k+(i+1)%n
            faces.append((a,a+n,b+n,b))
    faces.extend((tuple(range(n)),tuple(reversed(range(len(vs)-n,len(vs))))))
    m=bpy.data.meshes.new(name);m.from_pydata(vs,[],faces);m.materials.append(mats[mat])
    for p in m.polygons:p.use_smooth=p.index<len(faces)-2
    ob=bpy.data.objects.new(name,m);bpy.context.collection.objects.link(ob);ob.location=xyz(*pivot)
def oval(name,mat,piv,x,y,z,w,h,d):
    part(name,mat,piv,x,[(y+h*sin(a),z,w*cos(a),d*cos(a)) for a in [-1.45,-.84,-.28,.27,.83,1.46]],10)
p=(0,.928,0);head=(0,1.52,0)
part('Pelvis','Twill',p,0,[(.816,0,.105,.082),(.89,-.003,.15,.095),(1.02,0,.135,.102)])
part('Jacket','Cloth',p,0,[(.781,.003,.215,.187),(.8,.003,.214,.185),(.855,-.005,.196,.155),(.922,-.002,.181,.139),(1.04,.001,.147,.108),(1.13,.01,.155,.112),(1.31,.013,.182,.138),(1.41,.002,.202,.119),(1.457,-.012,.182,.103),(1.495,-.012,.076,.082)],18)
part('Duster','Cloth',p,0,[(.572,-.008,.257,.221),(.595,-.008,.255,.22),(.655,-.004,.246,.215),(.721,0,.23,.205),(.80,0,.218,.193),(.87,-.004,.204,.169),(.94,-.002,.185,.148),(1.038,.001,.152,.12)],28)
part('Belt','Twill',p,0,[(1.014,.001,.168,.134),(1.062,.001,.164,.131)])
part('Neck','Skin',head,0,[(1.46,0,.064,.07),(1.58,.012,.054,.053),(1.615,.018,.067,.061)])
part('Collar','Linen',p,0,[(1.405,.008,.109,.115),(1.493,-.007,.085,.091),(1.514,-.007,.081,.085)])
part('Face','Skin',head,0,[(1.532,.073,.026,.036),(1.549,.055,.05,.061),(1.572,.039,.071,.083),(1.606,.023,.084,.105),(1.626,.023,.087,.103),(1.647,.018,.088,.104),(1.705,.013,.091,.108),(1.75,0,.08,.08),(1.775,0,.043,.055)],16)
part('Bridge','Skin',head,0,[(1.593,.124,.013,.008),(1.601,.126,.014,.018),(1.613,.124,.01,.016),(1.647,.114,.007,.01)],7)
part('Crown','Hair',head,0,[(1.553,-.061,.057,.048),(1.61,-.049,.088,.071),(1.685,-.021,.105,.109),(1.718,.003,.109,.126),(1.77,.002,.091,.104),(1.79,-.006,.051,.068),(1.797,-.01,.028,.034)],16)
part('Fringe','Hair',head,0,[(1.665,.07,.006,.009,-.073),(1.688,.091,.027,.02,-.049),(1.716,.096,.05,.034,-.017),(1.743,.072,.06,.047,.003),(1.776,.043,.045,.033,.012),(1.787,.031,.016,.015,.015)],12)
oval('Bun','Hair',head,0,1.663,-.129,.078,.073,.073)
part('Bob','Hair',head,0,[(1.492,-.066,.105,.088),(1.52,-.052,.115,.092),(1.659,-.04,.107,.104),(1.728,-.019,.101,.115)])
oval('Lip','Rose',head,0,1.574,.121,.018,.003,.004)
oval('Chin','Shade',head,0,1.578,.121,.015,.0014,.003)
for i,s in enumerate([-1,1]):
    a=str(i)
    oval('Ear'+a,'Skin',head,s*.086,1.605,.01,.012,.022,.018)
    part('Brow'+a,'Hair',head,0,[(1.647,.112,.012,.004,s*.042),(1.65,.114,.02,.005,s*.036),(1.652,.116,.009,.004,s*.033)],8)
    oval('Eye'+a,'Eye',head,s*.035,1.63,.115,.014,.0055,.005)
    oval('Iris'+a,'Iris',head,s*.034,1.63,.119,.0055,.0056,.002)
    oval('Spark'+a,'Eye',head,s*.034-.0016,1.631,.121,.0015,.0015,.0012)
    oval('Lid'+a,'Hair',head,s*.035,1.634,.117,.014,.0015,.004)
    part('Lock'+a,'Hair',head,0,[(1.609,.02,.003,.006,.085*s),(1.664,.034,.014,.041,.086*s),(1.721,.026,.011,.043,.086*s)],8)
    x=.09*s
    hip=(x,.911,0);knee=(x,.491,.014);ankle=(x,.079,0)
    part('Thigh'+a,'Twill',hip,x,[(.449,.011,.067,.07),(.535,.02,.066,.074),(.715,0,.083,.105),(.817,-.004,.08,.093),(.919,-.003,.062,.079)])
    part('Shin'+a,'Twill',knee,x,[(.075,0,.063,.065),(.119,0,.069,.073),(.166,.005,.06,.062),(.338,-.013,.066,.085),(.482,.01,.068,.075),(.53,.013,.062,.068)])
    part('Shoe'+a,'Leather',ankle,x,[(0,.066,.058,.135),(.026,.066,.062,.136),(.052,.066,.058,.131),(.071,.022,.053,.094),(.108,0,.047,.059)])
    arm=(.19*s,1.385,0);el=(.22*s,1.113,-.028)
    part('Sleeve'+a,'Cloth',arm,.19*s,[(1.07,-.026,.052,.061,.031*s),(1.13,-.027,.056,.066,.03*s),(1.32,0,.064,.079,.014*s),(1.402,0,.065,.078),(1.445,0,.05,.061,-.009*s),(1.46,0,.025,.034,-.02*s)])
    part('Cuff'+a,'Cloth',el,.221*s,[(.845,.026,.042,.05),(.884,.024,.043,.048),(.974,.005,.051,.056),(1.093,-.027,.054,.062),(1.14,-.022,.052,.059)])
    part('Ribbon'+a,'Linen',el,.221*s,[(.837,.026,.039,.047),(.849,.026,.042,.049)])
    part('Hand'+a,'Skin',el,.22*s,[(.701,.048,.013,.026),(.722,.046,.021,.036),(.792,.034,.024,.044),(.83,.028,.022,.031),(.865,.023,.027,.035)],9)
    oval('Thumb'+a,'Skin',el,.206*s,.775,.069,.011,.034,.014)
    part('Lapel'+a,'Twill',p,0,[(1.156,.127,.006,.012,.009*s),(1.303,.148,.028,.012,.055*s),(1.358,.134,.034,.014,.079*s),(1.403,.117,.019,.014,.075*s),(1.423,.107,.031,.016,.097*s),(1.48,.052,.014,.022,.072*s)],6)
for j in range(3):oval('Stud'+str(j),'Metal',p,0,1.14-j*.074,.124-j*.005,.009,.009,.005)
# Optional leather shoulder bag. The three seams follow the back of the coat.
part('BagStrap','Edge',p,0,[(.902,-.18,.014,.011,.1),(1.047,-.144,.014,.011,.044),(1.206,-.132,.014,.011,-.02),(1.356,-.125,.014,.011,-.082),(1.455,-.116,.014,.011,-.127),(1.48,-.078,.014,.01,-.134),(1.487,-.014,.014,.011,-.135)])
part('BagFront','Edge',p,0,[(.91,.104,.014,.011,.142),(1.014,.12,.014,.011,.096),(1.16,.132,.014,.011,.038),(1.31,.156,.014,.011,-.032),(1.337,.157,.014,.008,-.054),(1.42,.126,.014,.009,-.102),(1.453,.099,.014,.01,-.124),(1.484,.046,.014,.012,-.131),(1.487,-.014,.014,.011,-.135)])
part('BagBody','Satchel',p,.066,[(.736,-.193,.091,.031),(.752,-.193,.137,.058),(.908,-.166,.134,.053),(.932,-.166,.106,.034)],12)
part('BagFlap','Edge',p,.066,[(.817,-.21,.116,.028),(.836,-.209,.13,.041),(.922,-.182,.126,.04),(.942,-.164,.1,.023)],12)
oval('BagClasp','Metal',p,.066,.833,-.249,.016,.013,.006)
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
bpy.ops.export_scene.gltf(filepath=str(root/'model.glb'),export_format='GLB',export_yup=True)

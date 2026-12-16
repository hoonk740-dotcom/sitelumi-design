import bpy,bmesh,math,sys,json
from mathutils import Vector
job=json.loads(sys.argv[1])
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene; S.render.engine='CYCLES'; S.cycles.device='CPU'; S.cycles.samples=job.get('spp',64); S.cycles.use_denoising=True; S.cycles.max_bounces=5
S.render.resolution_x,S.render.resolution_y=job['res']; S.view_settings.view_transform='Standard'
def srgb(h): 
    c=[int(h[i:i+2],16)/255 for i in (1,3,5)]; return [x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c]+[1]
def mat(n,col=None,rough=.5,metal=0,img=None,emit=0):
    m=bpy.data.materials.new(n); m.use_nodes=True; t=m.node_tree; b=t.nodes['Principled BSDF'] if 'Principled BSDF' in t.nodes else [x for x in t.nodes if x.type=='BSDF_PRINCIPLED'][0]
    b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if img:
        i=t.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load(img,check_existing=True)
        if emit: b.inputs['Base Color'].default_value=(0,0,0,1); t.links.new(i.outputs[0],b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value=emit; b.inputs['Specular IOR Level'].default_value=.25
        else: t.links.new(i.outputs[0],b.inputs['Base Color'])
    elif col: b.inputs['Base Color'].default_value=srgb(col)
    return m
def rr(w,h,r,n=14):
    P=[]
    for cx,cy,a in((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):
        for k in range(n+1):
            t=math.radians(a+90*k/n); P.append((cx+r*math.cos(t),cy+r*math.sin(t)))
    return P
def slab(name,w,h,r,th,m,bev=0,z0=0):
    bm=bmesh.new(); f=bm.faces.new([bm.verts.new((x,y,z0)) for x,y in rr(w,h,r)])
    e=bmesh.ops.extrude_face_region(bm,geom=[f]); bmesh.ops.translate(bm,verts=[v for v in e['geom'] if isinstance(v,bmesh.types.BMVert)],vec=(0,0,th)); bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    uv=bm.loops.layers.uv.new()
    for fc in bm.faces:
        for l in fc.loops: l[uv].uv=(l.vert.co.x/w+.5,l.vert.co.y/h+.5)
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o=bpy.data.objects.new(name,me); S.collection.objects.link(o); me.materials.append(m)
    if bev: 
        d=o.modifiers.new('b','BEVEL'); d.width=bev; d.segments=5; d.limit_method='ANGLE'; d.angle_limit=math.radians(50)
        for p in me.polygons: p.use_smooth=True
    return o
body=mat('body','#17181b',.32,.6); glass=mat('gl','#050506',.12)
def phone(scr,loc,rot):
    e=bpy.data.objects.new('ph',None); S.collection.objects.link(e)
    a=slab('b',7.15,14.9,1.0,.8,body,.14); g=slab('g',6.95,14.7,.9,.02,glass,0,.795); s=slab('s',6.7,14.5,.78,.004,mat('scr',img=scr,emit=job.get('emit',.95),rough=.2),0,.816)
    for o in(a,g,s): o.parent=e
    e.location=loc; e.rotation_euler=[math.radians(x) for x in rot]
def card(img,loc,rot):
    edge=slab('c',9,5,.04,.035,mat('p','#f7f7f5',.8)); f=slab('cf',8.99,4.99,.04,.001,mat('cf'+img,img=img,rough=.75),0,.0352)
    e=bpy.data.objects.new('cd',None); S.collection.objects.link(e); edge.parent=e; f.parent=e; e.location=loc; e.rotation_euler=[math.radians(x) for x in rot]
bg=mat('bg',job['bg'],.9)
bpy.ops.mesh.primitive_plane_add(size=400); bpy.context.object.data.materials.append(bg)
if job.get('wall'):
    bpy.ops.mesh.primitive_plane_add(size=400,location=(0,job['wall'],0),rotation=(math.pi/2,0,0)); bpy.context.object.data.materials.append(bg)
for o in job['objs']:
    (phone if o[0]=='phone' else card)(o[1],o[2],o[3])
def area(loc,size,power,tgt=(0,0,0),col=(1,1,1)):
    L=bpy.data.lights.new('l','AREA'); L.size=size; L.energy=power; L.color=col; o=bpy.data.objects.new('l',L); S.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(tgt)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
k=job.get('light',1)
area((-26,18,32),14,9000*k,col=(1,.97,.93)); area((30,-10,36),40,5200*k)
w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=job.get('amb',.45)
c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); S.collection.objects.link(o); S.camera=o; c.lens=job.get('lens',70); o.location=job['cam']; o.rotation_euler=(Vector(job['tgt'])-Vector(job['cam'])).to_track_quat('-Z','Y').to_euler()
if job.get('fstop'): c.dof.use_dof=True; c.dof.focus_distance=(Vector(job.get('foc',job['tgt']))-Vector(job['cam'])).length; c.dof.aperture_fstop=job['fstop']
S.render.image_settings.file_format='PNG'; S.render.filepath=job['out']; bpy.ops.render.render(write_still=True)

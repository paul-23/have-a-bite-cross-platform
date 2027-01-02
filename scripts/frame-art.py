"""Renderiza los marcos de las fotos de perfil (src/frames/*.webp) con Blender.

    pip install bpy numpy pillow
    python scripts/frame-art.py [id,id…]

Medidas comunes: el avatar va de -1 a 1 y el lienzo llega a 1,2. Por dentro, el aro empieza en IN; su cuerpo acaba
cerca de 1. Lo que sobresale (orejas, puntas) no debe pasar de 1,2 o se cortará.
"""
import bpy, math, random, sys, numpy as np
from mathutils import Vector, Matrix
T=2*math.pi
def lin(h,a=1):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return [x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c]+[a]
def reset(size=480,samples=48):
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene; r=s.render
    r.engine='CYCLES'; s.cycles.device='CPU'; s.cycles.samples=samples; s.cycles.use_denoising=True; s.cycles.max_bounces=6
    r.resolution_x=r.resolution_y=size; r.film_transparent=True; r.image_settings.file_format='PNG'; r.image_settings.color_mode='RGBA'
    s.view_settings.view_transform='Standard'; s.view_settings.look='None'
    w=bpy.data.worlds.new('w'); s.world=w; w.use_nodes=True; b=w.node_tree.nodes['Background']; b.inputs[0].default_value=(.93,.95,1,1); b.inputs[1].default_value=.5
    c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.ortho_scale=2.4; o=bpy.data.objects.new('c',c); o.location=(0,0,6); s.collection.objects.link(o); s.camera=o
    def area(loc,size,power,col=(1,1,1)):
        l=bpy.data.lights.new('l','AREA'); l.size=size; l.energy=power; l.color=col; q=bpy.data.objects.new('l',l); q.location=loc; q.rotation_euler=(Vector((0,0,0))-Vector(loc)).to_track_quat('-Z','Y').to_euler(); s.collection.objects.link(q)
    area((-2.4,2.8,3.4),1.5,165); area((3,-2,2.4),2.4,38,(1,.9,.95))
def mat(col=None,rough=.25,coat=.6,sss=0,trans=0,metal=0,emit=0,name='m',bump=0,bscale=60,spec=.5):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree.nodes; l=m.node_tree.links; p=n['Principled BSDF']; i=p.inputs
    if col: i['Base Color'].default_value=lin(col)
    else:
        a=n.new('ShaderNodeVertexColor'); a.layer_name='Col'; l.new(a.outputs[0],i['Base Color'])
    i['Roughness'].default_value=rough; i['Coat Weight'].default_value=coat; i['Coat Roughness'].default_value=.06; i['Metallic'].default_value=metal; i['Transmission Weight'].default_value=trans; i['Specular IOR Level'].default_value=spec
    if emit: i['Emission Color'].default_value=lin(col); i['Emission Strength'].default_value=.35*emit
    if sss: i['Subsurface Weight'].default_value=sss; i['Subsurface Scale'].default_value=.06
    if bump:
        t=n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=bscale; b=n.new('ShaderNodeBump'); b.inputs['Strength'].default_value=bump; b.inputs['Distance'].default_value=.02; l.new(t.outputs[0],b.inputs['Height']); l.new(b.outputs[0],i['Normal'])
    return m
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def ring(material,shape,colour=None,R=.88,nu=1440,nv=72):
    """shape(th,ph)->(desplazamiento radial, altura); colour(th,ph)->rgb lineal"""
    th,ph=np.meshgrid(np.arange(nu)/nu*T,np.arange(nv)/nv*T,indexing='ij'); dr,z=shape(th,ph); r=R+dr
    v=np.stack([r*np.sin(th),r*np.cos(th),z],-1).reshape(-1,3); i,j=np.meshgrid(np.arange(nu),np.arange(nv),indexing='ij'); ix=lambda a,b:(a%nu)*nv+b%nv
    f=np.stack([ix(i,j),ix(i,j+1),ix(i+1,j+1),ix(i+1,j)],-1).reshape(-1,4)
    me=bpy.data.meshes.new('r'); me.from_pydata(v.tolist(),[],f.tolist()); me.polygons.foreach_set('use_smooth',[True]*len(f))
    if colour is not None:
        c=np.ones((nu,nv,4)); c[...,:3]=colour(th,ph); a=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); a.data.foreach_set('color',c.reshape(-1))
    me.materials.append(material); o=bpy.data.objects.new('r',me); bpy.context.scene.collection.objects.link(o); return o
def tube(m=.12,sq=1): return lambda th,ph:(m*np.cos(ph),m*sq*np.sin(ph))
def pick(vals,cols): # mezcla por franjas: vals en 0..1, cols=[(color,hasta)]
    out=np.zeros(vals.shape+(3,)); prev=0
    for c,u in cols: k=(vals>=prev)&(vals<u); out[k]=lin(c)[:3]; prev=u
    return out
def stripes(k,twist,cols): return lambda th,ph: pick((k*th/T+twist*ph/T)%1,cols)
def capsule(r,l):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=10,radius=r); o=bpy.context.object
    for q in o.data.vertices: q.co.x+= (l/2 if q.co.x>0 else -l/2)*(abs(q.co.x)>1e-6)
    for p in o.data.polygons:p.use_smooth=True
    return o
def extr(pts,depth,bevel,m):
    c=bpy.data.curves.new('k','CURVE'); c.dimensions='2D'; c.fill_mode='BOTH'; sp=c.splines.new('POLY'); sp.points.add(len(pts)-1)
    for p,(x,y) in zip(sp.points,pts): p.co=(x,y,0,1)
    sp.use_cyclic_u=True; c.extrude=depth; c.bevel_depth=bevel; c.bevel_resolution=3; o=bpy.data.objects.new('k',c); c.materials.append(m); bpy.context.scene.collection.objects.link(o); return o
def star(r,k=5,q=.5): return [( (r if i%2==0 else r*q)*math.sin(i*math.pi/k),(r if i%2==0 else r*q)*math.cos(i*math.pi/k)) for i in range(2*k)]

IN=.77
def grad(a,b,ang=-.6):
    A,B=np.array(lin(a)[:3]),np.array(lin(b)[:3])
    def f(th,ph): t=(.5-.5*np.cos(th-ang))[...,None]; return A*(1-t)+B*t
    return f
def puff(outer,col,h=.13,rough=.34,coat=.35,flat=.75):
    """aro hinchado: por dentro siempre redondo; por fuera, la silueta que diga outer(th)"""
    def sh(th,ph):
        o=outer(th); w=(o-IN)/2; c,s=np.cos(ph),np.sin(ph); return IN+w+w*np.sign(c)*np.abs(c)**flat-.88,h*np.sign(s)*np.abs(s)**.9
    return ring(mat(rough=rough,coat=coat,sss=.12),sh,col,nu=2000,nv=96)
def ball(a,r,s,m,z=.05):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=28,radius=s); o=bpy.context.object; bpy.ops.object.shade_smooth(); o.data.materials.append(m); o.location=(r*math.sin(a),r*math.cos(a),z); return o
d=lambda th,a:np.abs((th-math.radians(a)+math.pi)%T-math.pi)*180/math.pi
def bump(th,a,w,p=1): return np.clip(1-d(th,a)/w,0,1)**p
soft=lambda c:mat(c,rough=.34,coat=.35,sss=.12)
S={}
def bitten(objects,crumb,holes):
    """Corta cada objeto con la dentadura; la pared del corte enseña la miga."""
    cut=[]
    for a,r,q in holes:
        bpy.ops.mesh.primitive_cylinder_add(vertices=72,radius=q,depth=1,location=(r*math.sin(math.radians(a)),r*math.cos(math.radians(a)),0)); o=bpy.context.object; o.data.materials.append(crumb); o.hide_render=True; cut.append(o)
    for o in objects:
        for c in cut: b=o.modifiers.new('b','BOOLEAN'); b.operation='DIFFERENCE'; b.solver='EXACT'; b.object=c; b.material_mode='TRANSFER'
def pizza():
    """Primer bocado: una pizza con el triángulo de Have a Bite de ingrediente y un mordisco."""
    wob=lambda th:.5*np.sin(5*th+1)+.3*np.sin(11*th+2)+.2*np.sin(23*th)
    def crust(th,ph): k=1+.07*wob(th); return .070+.056*k*np.cos(ph),.02+.078*k*np.sin(ph)
    def baked(th,ph):
        t=np.clip(.45+.55*np.sin(ph)*.6+.30*wob(th*3+ph)+.18*np.sin(31*th+4*np.sin(ph*2)),0,1)[...,None]; a,b,c=[np.array(lin(h)[:3]) for h in('#ffd58a','#f0a040','#b8621c')]
        u=np.clip(np.cos(ph)*.9+.15*np.sin(17*th),0,1)[...,None]; x=a*t+b*(1-t); return x*(1-.55*u)+c*.55*u
    O=[ring(mat(rough=.55,coat=.12,sss=.15,bump=.25,bscale=26),crust,baked,nu=720,nv=40)]
    flat=lambda inn,out,h,z=0:lambda th,ph:((inn+(out(th)-inn)/2+(out(th)-inn)/2*np.sign(np.cos(ph))*np.abs(np.cos(ph))**.6)-.88,z+h*np.sign(np.sin(ph))*np.abs(np.sin(ph))**.7)
    O.append(ring(mat('#d8321c',rough=.3,coat=.7),flat(IN,lambda th:.918+0*th,.062),nu=720,nv=40))
    O.append(ring(mat('#ffc53a',rough=.24,coat=.8,sss=.25),flat(IN-.004,lambda th:.893+.016*np.sin(13*th+.6)+.010*np.sin(29*th),.082),nu=900,nv=40))
    salami,edge,pepper=mat('#e23a2a',rough=.3,coat=.7),mat('#a81d18',rough=.35,coat=.6),mat('#b9ef35',rough=.2,coat=1,sss=.1)
    for a in (0,26,62,98,134,170,206,242,278,314,338)[1:]:
        q=math.radians(a)
        for r,h,m in((.056,.012,edge),(.046,.018,salami)):
            bpy.ops.mesh.primitive_cylinder_add(vertices=64,radius=r,depth=h*2,location=(.828*math.sin(q),.828*math.cos(q),.084)); o=bpy.context.object; o.data.materials.append(m); b=o.modifiers.new('v','BEVEL'); b.width=.008; b.segments=3; bpy.ops.object.shade_smooth(); O.append(o)
    for i,a in enumerate((80,116,152,188,224,260,296,326,8)):
        q=math.radians(a); o=extr([(0,.046),(.044,-.030),(-.044,-.030)],.006,.009,pepper); o.location=(.832*math.sin(q),.832*math.cos(q),.092); o.rotation_euler=(0,0,i*2.1)
        bpy.context.view_layer.objects.active=o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.convert(target='MESH'); O.append(bpy.context.object)
    bitten(O,mat('#fff0c8',rough=.8,coat=0,sss=.3,bump=.8,bscale=45),[(28,1.0,.135),(42.5,.99,.155),(57.5,1.0,.135)])
    for a,r,q in((31,1.0,.019),(41,1.045,.015),(52,.985,.014)): ball(math.radians(a),r,q,mat('#e9a24a',rough=.7,coat=0),0)
S['mint']=pizza
S['sun']=lambda:puff(lambda th:.915+.13*(1-np.abs(((th*14/T)%1)*2-1))**1.1,grad('#ffe23a','#ff8a1a'),h=.12)
def beads():
    cs=[np.array(lin(c)[:3]) for c in ['#ff2f55','#ff8a1c','#ffd21f','#2fce74','#1fb0ff','#4f5dff','#9f45ff','#ff4fb8']]*2; n=16
    def sh(th,ph): k=1-.30*(1-np.abs(np.sin(n/2*th)))**2.6; w=.5*(.115+.12*k); return -.115+w+w*np.cos(ph),.125*k*np.sin(ph)
    def col(th,ph): return np.array(cs)[(np.floor(th/T*n).astype(int))%n]
    ring(mat(rough=.2,coat=.8,sss=.1),sh,col,nu=2400)
S['prism']=beads
S['vault']=lambda:puff(lambda th:.925+.085*smooth(-.35,.35,np.sin(11*th)),grad('#27e6d3','#0878c9'),flat=.5)
def puffy(pts,cx,cy,h,m,layers=((1,0),(.96,.45),(.84,.8),(.55,.98),(0,1)),z=0,N=90,rnd=.16):
    # contorno redondeado (Chaikin) que se hincha hacia arriba
    p=[np.array(q,float) for q in pts]
    for _ in range(4):
        q=[]
        for i in range(len(p)): a,b=p[i],p[(i+1)%len(p)]; r=rnd if _==0 else .25; q+= [a+(b-a)*r,b+(a-b)*r]
        p=q
    c=np.array([cx,cy]); V=[];Q=[];n=len(p)
    for k,hh in layers:
        for a in p: w=c+(a-c)*k; V.append((w[0],w[1],z+h*hh))
    for l in range(len(layers)-1):
        for i in range(n): Q.append((l*n+i,l*n+(i+1)%n,(l+1)*n+(i+1)%n,(l+1)*n+i))
    me=bpy.data.meshes.new('p'); me.from_pydata(V,[],Q); me.polygons.foreach_set('use_smooth',[True]*len(Q)); me.materials.append(m); o=bpy.data.objects.new('p',me); bpy.context.scene.collection.objects.link(o); o.modifiers.new('s','SUBSURF').render_levels=1; return o
def cat():
    g=grad('#ffb04a','#ff6a1a',0); dark=np.array(lin('#a63c08')[:3])
    def col(th,ph):
        c=g(th,ph).copy(); x=np.cos(ph)
        for a,l,w in((0,1.25,3.3),(12,1.0,2.7),(-12,1.0,2.7),(88,1.0,2.9),(99,1.25,3.3),(110,1.0,2.9),(-88,1.0,2.9),(-99,1.25,3.3),(-110,1.0,2.9)):
            k=np.clip((x-(1-l))/l,0,1)**.55; m=smooth(.5,-.5,d(th,a)-w*k)*(k>0)*(np.sin(ph)>-.2); c=c*(1-m[...,None])+dark*m[...,None]
        return c
    puff(lambda th:.985+0*th,col,flat=.75)
    for s in(1,-1):
        P=[(.17,.90),(.90,.38),(.735,1.215)]; puffy([(s*x,y) for x,y in P][::s],s*.60,.83,.10,soft('#ffa843'),z=-.02)
        I=[(.37,.90),(.755,.625),(.685,1.085)]; puffy([(s*x,y) for x,y in I][::s],s*.60,.87,.035,soft('#ff8fb8'),z=.062)
S['cat']=cat
def crown():
    gold=lambda:mat(rough=.16,coat=1,sss=.05); A,B,Cc=[np.array(lin(c)[:3]) for c in('#fff07a','#ffc81f','#ff9d0a')]
    def col(th,ph):
        y=.5-.5*np.cos(th); k=np.clip(y*1.15,0,1)[...,None]; return np.where(k<.5,A*(1-2*k)+B*2*k,B*(2-2*k)+Cc*(2*k-1))
    def g(outer,inn,h,c,m,flat=.75,z=0):
        def sh(th,ph): o=outer(th); w=(o-inn)/2; q,s=np.cos(ph),np.sin(ph); return inn+w+w*np.sign(q)*np.abs(q)**flat-.88,z+h*np.sign(s)*np.abs(s)**.9
        ring(m,sh,c,nu=2800,nv=96)
    pts=[(0,.245,13),(26,.21,12),(-26,.21,12),(51,.15,11),(-51,.15,11)]
    # terciopelo detras de las puntas
    g(lambda th:.93+.125*smooth(66,50,d(th,0)),.80,.07,lambda th,ph:np.broadcast_to(np.array(lin('#8a1fd6')[:3]),th.shape+(3,)),mat(rough=.6,coat=.1,sss=.2),z=-.03)
    def outer(th):
        o=.965-.03*smooth(70,58,d(th,0))
        for a,h,w in pts: o=np.maximum(o,.895+h*np.clip(1-d(th,a)/w,0,1)**.82)
        return o
    g(outer,IN,.115,col,gold(),flat=.62)
    # cinta interior con piedras
    ring(gold(),lambda th,ph:(-.078+.028*np.cos(ph),.098+.032*np.sin(ph)),lambda th,ph:np.broadcast_to(np.array(lin('#ffdf57')[:3]),th.shape+(3,)),nv=32)
    R,Bl,Gr,W=[mat(c,rough=.05,coat=1) for c in('#ff1f4f','#1f9dff','#16c98a','#fff8e2')]
    for a,h,w in pts: ball(math.radians(a),.895+h+.012,.036 if a==0 else .033,W if a else R,.02)
    def jewel(a,r,s,m,sx=1): o=ball(math.radians(a),r,s,m,.115); o.scale=(sx,1.25,.55); o.rotation_euler=(0,0,-math.radians(a)); return o
    jewel(0,.935,.055,R); [jewel(s*26,.925,.042,Bl) for s in(1,-1)]; [jewel(s*51,.91,.034,Gr) for s in(1,-1)]
    for i in range(9):
        a=84+i*24; jewel(a,.895,.034 if i%2 else .026,[R,Bl,Gr][i%3] if i%2==0 else W)
S['crown']=crown
def nova():
    puff(lambda th:.985+0*th,grad('#8a3dff','#2418a8'))
    for a,s,c,rr in((40,.15,'#ff5cc4',.97),(232,.085,'#2fdcff',.90),(150,.06,'#ffd93b',.88)): ball(math.radians(a),rr,s,soft(c),.12)
    a=math.radians(40); bpy.ops.mesh.primitive_torus_add(major_radius=.215,minor_radius=.02,major_segments=90,minor_segments=16,location=(.97*math.sin(a),.97*math.cos(a),.12),rotation=(math.radians(-66),math.radians(20),0)); o=bpy.context.object; bpy.ops.object.shade_smooth(); o.data.materials.append(soft('#ffe14d'))
    m=soft('#ffffff')
    for a,r,s in((95,.89,.05),(118,.86,.026),(185,.9,.04),(262,.86,.028),(285,.9,.055),(318,.87,.03),(345,.9,.04),(205,.86,.022)):
        o=extr(star(s,5,.55),.004,.012,m); a=math.radians(a); o.location=(r*math.sin(a),r*math.cos(a),.125); o.rotation_euler=(0,0,a*2)
S['nova']=nova
def robot():
    """Servicio técnico: el robot de El Ahorcado, con antena, orejas de tornillo y luces."""
    n=8; seam=lambda th:1-np.abs((th*n/T)%1-.5)*2
    white,teal=grad('#f6f9ff','#b4c4ea'),grad('#62f2df','#169fb4')
    def col(th,ph):
        c=np.where((np.floor(th*n/T+.5)%2==0)[...,None],teal(th,ph),white(th,ph)); c[np.cos(ph)<-.70]=lin('#2c3763')[:3]; c[seam(th)>.965]=lin('#33406e')[:3]; return c
    def sh(th,ph): k=1-.10*smooth(.94,1,seam(th)); q,s_=np.cos(ph),np.sin(ph); return -.115+.1125+.1125*np.sign(q)*np.abs(q)**.6,.12*k*np.sign(s_)*np.abs(s_)**.75
    ring(mat(rough=.22,coat=.8),sh,col,nu=2400,nv=96)
    navy,coral,sunny,steel=mat('#2c3763',rough=.3,coat=.6),mat('#ff6a4d',rough=.22,coat=.9),mat('#ffd02e',rough=.1,coat=1,emit=1),mat('#8fa3cf',rough=.25,coat=.8)
    def disc(a,r,rad_,h,z,m,sides=64,bev=.012):
        q=math.radians(a); bpy.ops.mesh.primitive_cylinder_add(vertices=sides,radius=rad_,depth=h,location=(r*math.sin(q),r*math.cos(q),z),rotation=(0,0,-q)); o=bpy.context.object; o.data.materials.append(m); b=o.modifiers.new('v','BEVEL'); b.width=bev; b.segments=4; b.limit_method='ANGLE'
        if sides>20: bpy.ops.object.shade_smooth()
        return o
    for a in(90,-90):                                             # orejas de tornillo
        disc(a,.915,.118,.10,.10,coral); disc(a,.915,.066,.05,.16,mat('#ffe3d6',rough=.25,coat=.8),sides=6)
    for i in range(n):                                            # remaches
        if i not in(0,2,4,6):
            for d_ in(-15,15): disc(i*45+d_,.89,.024,.03,.12,steel,bev=.008)
    o=extr([(-.25,-.045),(.25,-.045),(.25,.045),(-.25,.045)],.01,.022,navy); o.location=(0,-.882,.115)   # panel de luces
    for x,c in((-.18,'#ff5470'),(-.06,'#ffd02e'),(.06,'#4be38a'),(.18,'#39c8ff')):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=18,radius=.036,location=(x,-.882,.15)); q=bpy.context.object; bpy.ops.object.shade_smooth(); q.data.materials.append(mat(c,rough=.08,coat=1))
    c=bpy.data.curves.new('a','CURVE'); c.dimensions='3D'; sp=c.splines.new('NURBS')                        # antena
    P=[(.37,.84),(.41,.985),(.62,.945),(.50,1.075),(.66,1.04),(.69,1.10)]; sp.points.add(len(P)-1)
    for p,(x,y) in zip(sp.points,P): p.co=(x,y,.10,1)
    sp.use_endpoint_u=True; sp.order_u=3; c.bevel_depth=.027; c.bevel_resolution=6; c.materials.append(steel); bpy.context.scene.collection.objects.link(bpy.data.objects.new('a',c))
    disc(23.5,.925,.088,.09,.10,coral); bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=28,radius=.092,location=(.70,1.095,.10)); q=bpy.context.object; bpy.ops.object.shade_smooth(); q.data.materials.append(sunny)
S['robot']=robot
S['winter']=lambda:ring(mat(rough=.14,coat=1,sss=.12),tube(.12),stripes(13,1,[('#ee1f3a',.36),('#fff8ef',.56),('#12a35c',.70),('#fff8ef',1.01)]))
def pump():
    def sh(th,ph): k=1-.2*(1-np.abs(np.sin(8*th)))**2.2; w=.5*(.115+.12*k); return -.115+w+w*np.cos(ph),.125*k*np.sin(ph)
    ring(mat(rough=.34,coat=.35,sss=.12),sh,grad('#ffa62e','#f4560a'),nu=2000); 
    for a,s in((0,1),):
        o=extr([(-.05,-.05),(.05,-.05),(.035,.10),(.075,.17),(.0,.19),(-.035,.10)],.02,.03,soft('#2fa84f')); o.location=(0,.95,.11)
    for s in(1,-1):
        o=extr([(0,-.04),(.07,-.02),(.17,.03),(.09,.08),(.02,.05)],.008,.02,soft('#45c765')); o.location=(s*.045,.95,.10); o.scale=(s,1,1)
S['halloween']=pump
def floaty():
    def col(th,ph): k=((th*4/T+.16)%1)<.36; o=np.zeros(th.shape+(3,)); o[:]=lin('#ffcf24')[:3]; o[k]=lin('#ffffff')[:3]; e=(np.abs(((th*4/T+.16)%1)-.0)<.03)|(np.abs(((th*4/T+.16)%1)-.36)<.03)|(((th*4/T+.16)%1)>.97); o[e]=lin('#ff5a4d')[:3]; return o
    ring(mat(rough=.2,coat=.9,sss=.1),tube(.12),col)
S['summer']=floaty
def hearts():
    n=18; ms=[soft('#ff2460'),soft('#ff8fb8'),soft('#ffe9f0')]
    for i in range(n):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=64,ring_count=40,radius=10); o=bpy.context.object
        for v in o.data.vertices: x,y,z=v.co; ax=abs(x); v.co=(x*1.02,1.15*y+ax*math.sqrt((20-ax)/15)-4,z*.62)
        bpy.ops.object.shade_smooth(); o.data.materials.append(ms[i%3]); a=i*T/n; o.scale=(.0136,)*3; o.location=(.905*math.sin(a),.905*math.cos(a),.06); o.rotation_euler=(0,0,-a)
    ring(soft('#d91c58'),tube(.105))
S['love']=hearts
def petals():
    puff(lambda th:.865+.15*np.abs(np.sin(5.5*th))**.55,grad('#ff8fd0','#ff4da6'),h=.13,flat=.8)
    ring(soft('#ffd22e'),lambda th,ph:(-.088+.034*np.cos(ph),.10+.04*np.sin(ph)),nv=40)
S['bloom']=petals
def balloons():
    cs=['#ff3f7d','#ffc928','#2bb8ff','#9450ff','#35d07f']; n=22; m=[mat(c,rough=.12,coat=1,sss=.15) for c in cs]
    for i in range(n): ball(i*T/n,.885,.1285,m[i%5],0)
    ring(mat('#5b2bd6',rough=.2,coat=.8),lambda th,ph:(-.055+.06*np.cos(ph),.05*np.sin(ph)),nv=40)
S['party']=balloons

if __name__=='__main__':
    import io,os
    from PIL import Image
    folder=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','src','frames'); os.makedirs(folder,exist_ok=True)
    for name in sys.argv[1].split(',') if len(sys.argv)>1 else S:
        reset(640); S[name](); path=f'/tmp/hab-frame-{name}.png'; bpy.context.scene.render.filepath=path; bpy.ops.render.render(write_still=True)
        Image.open(path).convert('RGBA').resize((320,320),Image.LANCZOS).save(os.path.join(folder,name+'.webp'),quality=86,alpha_quality=92,method=6)

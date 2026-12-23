import bpy, math, json, sys
from mathutils import Vector
from pathlib import Path
from math import sin,cos,pi
p=Path(__file__).resolve().parent
MOBILE='--mobile' in sys.argv
bpy.ops.wm.read_factory_settings(use_empty=True)
def xyz(v):x,h,z=v;return (x,-z,h)
def mat(n,col,rough,metal=0,coat=0):
 m=bpy.data.materials.new(n);m.use_nodes=True;b=m.node_tree.nodes.get('Principled BSDF');b.inputs['Base Color'].default_value=(*col,1);b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal;b.inputs['Coat Weight'].default_value=coat;b.inputs['Coat Roughness'].default_value=.2;return m
m={
 'paint':mat('Pearlescent Burgundy',(.24,.014,.021),.27,.48,.48),
 'trim':mat('Satin graphite panels',(.029,.035,.04),.54,.05),
 'leather':mat('Charcoal vinyl seat',(.023,.021,.018),.68),
 'rubber':mat('Rubber tread',(.016,.018,.02),.9),
 'groove':mat('Tread seam',(.008,.009,.009),.92),
 'steel':mat('Brushed cast alloy',(.47,.5,.51),.31,.85),
 'black':mat('Anodized graphite',(.035,.04,.044),.35,.65),
 'light':mat('Headlight lens',(.84,.88,.93),.17,.18,.22),
 'tail':mat('Red tail-lens',(.44,.014,.008),.2,.12,.2)
}
groups={}
if MOBILE:m['black']=m['trim']
def mesh(name,vertices,faces,material,assembly='body',smooth=True):
 if MOBILE and material=='black':material='trim'
 me=bpy.data.meshes.new(name);me.from_pydata([xyz(x) for x in vertices],[],faces);me.update()
 o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o);o.data.materials.append(m[material])
 if smooth:
  for poly in me.polygons:poly.use_smooth=True
 groups.setdefault((assembly,material),[]).append(o)
 return o
# loft: cross-sections with real contoured shoulder / lower belly, not a plain box.
def loft(name,stations,material,segments=24,power=.63):
 if MOBILE:segments=max(12,segments*2//3//4*4)
 v=[]; f=[]
 for z, y, w, h in stations:
  for i in range(segments):
   t=2*pi*i/segments
   v.append((w*math.copysign(abs(cos(t))**power,cos(t)),y+h*math.copysign(abs(sin(t))**power,sin(t)),z))
 for j in range(len(stations)-1):
  for i in range(segments):
   a=j*segments+i;b=j*segments+(i+1)%segments;c=b+segments;d=a+segments
   f.append((a,b,c,d))
 f.append(tuple(reversed(range(segments))));f.append(tuple((len(stations)-1)*segments+i for i in range(segments)))
 return mesh(name,v,f,material)
def ellipsoid(name,center,scale,material,assembly='body',seg=24,rings=12):
 if MOBILE:seg=max(8,seg*2//3//4*4);rings=max(4,rings*2//3//2*2)
 cx,cy,cz=center; sx,sy,sz=scale
 v=[(cx,cy-sy,cz)]; f=[]
 for j in range(1,rings):
  a=-pi/2+pi*j/rings
  for i in range(seg):t=2*pi*i/seg;v.append((cx+sx*cos(a)*cos(t),cy+sy*sin(a),cz+sz*cos(a)*sin(t)))
 top=len(v);v.append((cx,cy+sy,cz))
 for i in range(seg):
  ni=(i+1)%seg;f.append((0,1+ni,1+i))
 for j in range(rings-2):
  for i in range(seg):
   ni=(i+1)%seg;a=1+j*seg+i;b=1+j*seg+ni;f.append((a,b,b+seg,a+seg))
 for i in range(seg):f.append((top,1+(rings-2)*seg+i,1+(rings-2)*seg+(i+1)%seg))
 return mesh(name,v,f,material,assembly)
def tube(name,pts,r,material,assembly='body',seg=10):
 # Parallel-transport-style local cross-section using neighbor tangents.
 if MOBILE:seg=max(6,seg*2//3)
 points=[Vector(x) for x in pts]; vs=[];fs=[]
 for i,q in enumerate(points):
  d=points[min(i+1,len(points)-1)]-points[max(i-1,0)];d.normalize()
  guide=Vector((1,0,0)) if abs(d.x)<.9 else Vector((0,1,0))
  u=d.cross(guide).normalized();v=d.cross(u).normalized()
  for k in range(seg):
   t=2*pi*k/seg;vs.append(tuple(q+r*(cos(t)*u+sin(t)*v)))
 for j in range(len(points)-1):
  for k in range(seg):
   a=j*seg+k;b=j*seg+(k+1)%seg;fs.append((a,b,b+seg,a+seg))
 fs.append(tuple(reversed(range(seg))));fs.append(tuple((len(points)-1)*seg+i for i in range(seg)))
 return mesh(name,vs,fs,material,assembly)
def wheel_profile(name,z,profile,material,assembly,segments=48):
 if MOBILE:segments=max(16,segments*2//3//4*4)
 v=[];f=[]
 for x,r in profile:
  for i in range(segments):
   t=2*pi*i/segments;v.append((x,.29+r*cos(t),z+r*sin(t)))
 for j in range(len(profile)):
  k=(j+1)%len(profile)
  for i in range(segments):
   ni=(i+1)%segments;f.append((j*segments+i,j*segments+ni,k*segments+ni,k*segments+i))
 return mesh(name,v,f,material,assembly)
# 1.32 m wheelbase, .32 m radius, original fixed pivot positions.
for z,assembly in [(-.66,'rear'),(.66,'front')]:
 wheel_profile('Rounded pneumatic tyre',z,[(-.065,.235),(-.078,.26),(-.079,.282),(-.064,.304),(-.042,.316),(0,.32),(.042,.316),(.064,.304),(.079,.282),(.078,.26),(.065,.235)],'rubber',assembly)
 wheel_profile('Cast rim flanges',z,[(-.061,.223),(-.061,.244),(-.043,.249),(-.034,.236),(.034,.236),(.043,.249),(.061,.244),(.061,.223)],'steel',assembly,40)
 wheel_profile('Barrel',z,[(-.043,.224),(.043,.224),(.043,.214),(-.043,.214)],'black',assembly,40)
 wheel_profile('Axle hub',z,[(-.097,.052),(-.097,.074),(.097,.074),(.097,.052)],'steel',assembly,28)
 for i in range(5):
  t=2*pi*i/5
  for sign in [-1,1]:
   x=sign*.037
   v=[(x,.29+.065*cos(t-.16),z+.065*sin(t-.16)),(x,.29+.065*cos(t+.16),z+.065*sin(t+.16)),(x,.29+.22*cos(t+.02),z+.22*sin(t+.02)),(x,.29+.22*cos(t-.10),z+.22*sin(t-.10)),(x+sign*.016,.29+.065*cos(t-.16),z+.065*sin(t-.16)),(x+sign*.016,.29+.065*cos(t+.16),z+.065*sin(t+.16)),(x+sign*.016,.29+.22*cos(t+.02),z+.22*sin(t+.02)),(x+sign*.016,.29+.22*cos(t-.1),z+.22*sin(t-.1))]
   mesh('Sculpted cast spoke',v,[(0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0)],'steel',assembly,False)
 # Small dark embedded tread strip: stays within the original .32m radius.
 for i in range(0 if MOBILE else 28):
  t=2*pi*i/28
  q=[]
  for j in range(5):
   x=(-.045+.0225*j);a=t+(x/.045)*.035
   r=.32-.004*(abs(x)/.045)
   q.append((x,.29+r*cos(a),z+r*sin(a)))
  # thin strip on tread surface, not protruding bounding box
  v=[]
  for j,(x,y,a) in enumerate(q):
   d=t+(x/.045)*.035;r=.32-.004*(abs(x)/.045)
   for e in [-.012,.012]:v.append((x,.29+r*cos(d+e),z+r*sin(d+e)))
  mesh('Chevron tread groove',v,[(2*j,2*j+1,2*j+3,2*j+2) for j in range(4)],'groove',assembly,False)
 # Realistic brake rotor and drilled-look darker details
 wheel_profile('Brake rotor',z,[(.081,.086),(.081,.171),(.072,.171),(.072,.086)],'steel',assembly,32)
 for i in range(0 if MOBILE else 16):
  a=2*pi*i/16; r=.142
  ellipsoid('Rotor recess',(.082,.29+r*cos(a),z+r*sin(a)),(.0015,.005,.005),'black',assembly,8,4)
# Continuous rear cowl / sculpted floor, front fairing with integrated lower form.
loft('Lower rear painted shell',[(-.83,.53,.07,.06),(-.79,.57,.18,.15),(-.65,.59,.238,.21),(-.42,.60,.267,.22),(-.22,.56,.251,.17),(-.13,.51,.195,.11),(-.065,.445,.115,.05)],'paint')
loft('Lower satin rocker',[(-.78,.38,.067,.035),(-.62,.355,.21,.082),(-.40,.355,.235,.09),(-.18,.36,.232,.08),(.03,.36,.216,.067),(.24,.37,.215,.06),(.34,.38,.16,.059)],'trim')
loft('Flat foot-rest insert',[(-.22,.44,.20,.025),(-.11,.455,.245,.020),(.12,.455,.25,.020),(.27,.455,.245,.020),(.32,.455,.193,.020)],'leather',power=.32)
for x in [-.175,-.115,-.055,.055,.115,.175]:
 tube('Grip ribs',[(x,.465,-.17),(x,.466,.08),(x*.92,.48,.25)],.004,'trim',seg=6)
loft('Curved front apron',[(.29,.72,.079,.16),(.36,.75,.19,.23),(.43,.76,.272,.31),(.55,.79,.30,.27),(.68,.77,.238,.22),(.76,.72,.154,.15),(.8,.72,.053,.05)],'paint')
loft('Inset black leg shield',[(.29,.73,.06,.126),(.34,.755,.155,.16),(.39,.78,.221,.18),(.43,.78,.19,.16)],'trim',segments=20)
# Seat upholstery sculpted separate twin height pad + seam
loft('Dual padded saddle',[(-.78,.817,.045,.013),(-.73,.837,.154,.045),(-.59,.848,.202,.062),(-.37,.833,.215,.065),(-.18,.796,.191,.054),(.02,.751,.139,.042),(.10,.737,.065,.022)],'leather',power=.48)
for sign in [-1,1]:
 tube('Seat seam',[(sign*.095,.832,-.745),(sign*.164,.858,-.67),(sign*.184,.868,-.52),(sign*.193,.852,-.35),(sign*.169,.814,-.19),(sign*.12,.774,-.04),(sign*.055,.752,.06)],.0048,'trim',seg=8)
 # gold anodized / light satin side trim panel seam instead of extra body geometry
 tube('Cowl inset contour',[(sign*.115,.63,-.795),(sign*.208,.615,-.69),(sign*.263,.57,-.48),(sign*.244,.52,-.23),(sign*.195,.49,-.05)],.005,'black',seg=8)
 # front fork legs, brake calves, side suspension and shocks
 tube('Front fork',[(sign*.08,.29,.66),(sign*.085,.55,.57),(sign*.083,.80,.48),(sign*.07,.92,.46)],.023,'steel',seg=12)
 tube('Fork seal',[(sign*.081,.44,.603),(sign*.082,.53,.57)],.032,'black',seg=12)
 ellipsoid('Brake caliper',(sign*.093,.39,.54),(.027,.053,.047),'black',seg=12,rings=7)
 tube('Rear swingarm',[(sign*.08,.29,-.66),(sign*.14,.37,-.40),(sign*.15,.45,-.20)],.035,'black',seg=12)
 tube('Rear suspension',[(sign*.16,.33,-.62),(sign*.16,.62,-.48)],.020,'steel',seg=10)
 spring=[(sign*.16+.037*cos(t),.36+.23*i/60,-.606+.12*i/60+.037*sin(t)) for i in range(0,61,3 if MOBILE else 1) for t in [i*2*pi/10]]
 tube('Coil spring',spring,.006,'black',seg=6)
# wheel fenders with curved material shell, not a straight plank.
def fender(name,z,material,arc0,arc1,r,w):
 v=[]; n=12 if MOBILE else 20
 for i in range(n+1):
  a=arc0+(arc1-arc0)*i/n
  for j in [-1,-.68,0,.68,1]:
   R=r-.018*abs(j)**2
   v.append((w*j,.29+R*cos(a),z+R*sin(a)))
 return mesh(name,v,[(i*5+j,i*5+j+1,(i+1)*5+j+1,(i+1)*5+j) for i in range(n) for j in range(4)],material)
fender('Front wing',.66,'paint',-1.08,1.05,.367,.112)
fender('Rear splash guard',-.66,'trim',-1.03,1.03,.357,.107)
# Separate ribbed engine cover with plausible vents and cast exhaust.
ellipsoid('CVT case',(.145,.32,-.47),(.089,.15,.276),'black',seg=28,rings=10)
ellipsoid('Engine alloy center',(-.142,.40,-.34),(.092,.126,.161),'steel',seg=24,rings=10)
for i in range(6):
 z=-.43+i*.032;tube('Engine cooling fin',[(-.228,.37,z),(-.232,.43,z),(-.222,.462,z)],.008,'black',seg=8)
tube('Exhaust pipe',[(-.14,.34,-.23),(-.225,.27,-.37),(-.25,.24,-.55),(-.245,.27,-.69)],.035,'steel',seg=12)
ellipsoid('Exhaust muffler',(-.247,.28,-.69),(.047,.066,.19),'black',seg=24,rings=10)
ellipsoid('Exhaust heat shield',(-.278,.299,-.65),(.025,.063,.142),'steel',seg=22,rings=8)
# Cockpit nacelle, coherent lamp optics and controls
loft('Painted steering nacelle',[(.395,1.010,.052,.035),(.47,1.045,.155,.068),(.54,1.055,.195,.082),(.61,1.048,.174,.076),(.68,1.045,.104,.045),(.712,1.045,.052,.026)],'paint')
ellipsoid('Headlight housing',(0,1.012,.672),(.168,.071,.047),'black',seg=28,rings=10)
ellipsoid('Clear headlight lens',(0,1.012,.699),(.152,.055,.025),'light',seg=28,rings=10)
for sign in [-1,1]:
 ellipsoid('Front indicator insert',(sign*.216,.865,.671),(.047,.041,.018),'light',seg=16,rings=8)
 tube('Handlebar alloy',[(sign*.075,1.043,.46),(sign*.19,1.064,.48),(sign*.295,1.08,.495),(sign*.349,1.08,.49)],.016,'steel',seg=12)
 tube('Textured hand grip',[(sign*.275,1.08,.495),(sign*.365,1.08,.49)],.027,'rubber',seg=14)
 tube('Brake lever',[(sign*.224,1.085,.53),(sign*.28,1.092,.554),(sign*.347,1.09,.553)],.009,'steel',seg=10)
 tube('Mirror stem',[(sign*.245,1.089,.51),(sign*.31,1.2,.485),(sign*.36,1.257,.47)],.011,'black',seg=10)
 ellipsoid('Mirror shell',(sign*.385,1.255,.475),(.087,.047,.03),'black',seg=24,rings=10)
 ellipsoid('Mirror reflective surface',(sign*.385,1.255,.449),(.08,.039,.008),'steel',seg=24,rings=10)
# Gauge pod and visible neutral display, no logo or fake manufacturer name.
ellipsoid('Gauge housing',(0,1.105,.489),(.088,.025,.045),'black',seg=24,rings=10)
ellipsoid('Gauge glass',(0,1.124,.486),(.066,.009,.031),'light',seg=20,rings=8)
ellipsoid('Tail light housing',(0,.70,-.81),(.13,.058,.021),'black',seg=22,rings=10)
ellipsoid('Tail lens',(0,.70,-.83),(.119,.043,.012),'tail',seg=22,rings=10)
tube('Rear passenger grip',[(-.15,.82,-.65),(-.168,.82,-.77),(-.08,.82,-.82),(.08,.82,-.82),(.168,.82,-.77),(.15,.82,-.65)],.019,'steel',seg=10)
mesh('Blank neutral rear registration plate',[(-.10,.56,-.845),(.10,.56,-.845),(.10,.48,-.86),(-.10,.48,-.86)],[(0,1,2,3)],'light',smooth=False)
# Combine same-material stationary pieces, and within each wheel. Shared scene
# GLTF extras mark exactly the two mobile renderer pivots.
parents={}
for role,z in [('rear',-.66),('front',.66)]:
 o=bpy.data.objects.new('Rolling-wheel-'+role,None);bpy.context.collection.objects.link(o);o.location=xyz((0,.29,z));o['rollingWheel']={'axis':[1.,0.,0.],'radius':.32};parents[role]=o
for (assembly,material),objs in groups.items():
 bpy.ops.object.select_all(action='DESELECT')
 for o in objs:o.select_set(True)
 bpy.context.view_layer.objects.active=objs[0];bpy.ops.object.join();o=bpy.context.object;o.name=assembly+'-'+material
 # Correct winding uniformly, retain flat details and smooth curved surfaces.
 bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.normals_make_consistent(inside=False);bpy.ops.object.mode_set(mode='OBJECT')
 if assembly!='body':
  w=o.matrix_world.copy();o.parent=parents[assembly];o.matrix_world=w
bpy.ops.export_scene.gltf(filepath=str(p/('city-scooter-mobile.glb' if MOBILE else 'city-scooter-detail.glb')),export_format='GLB',export_extras=True,export_apply=True,export_yup=True)

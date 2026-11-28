"""元キットの画像輪郭・UV・GLB出力を、上面のマンタと傘形のクラゲへ適用する。"""
import os
import sys
import math
import json
import bpy
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import fishgen as fg


def silhouette(src):
    background = np.median(src[:8].reshape(-1, 3), axis=0)
    mask = np.linalg.norm(src - background, axis=-1) > 0.075
    main = fg.components(mask)[0]
    return main | fg.enclosed(main)


def photo_sheet(src, mask, step, place):
    """画素マスクの内側を格子化し、輪郭近くの頂点を有効画素へ寄せる。"""
    height, width = mask.shape
    ys, xs = np.nonzero(mask)
    vertices, uv, faces, lookup = [], [], [], {}
    def vertex(x, y):
        key = (x, y)
        if key not in lookup:
            px, py = x, y
            if not mask[min(y, height-1), min(x, width-1)]:
                y0, y1 = max(0,y-step), min(height,y+step+1)
                x0, x1 = max(0,x-step), min(width,x+step+1)
                vy, vx = np.nonzero(mask[y0:y1,x0:x1])
                if len(vx):
                    nearest = np.argmin((vx+x0-x)**2+(vy+y0-y)**2)
                    px, py = vx[nearest]+x0, vy[nearest]+y0
            lookup[key] = len(vertices)
            vertices.append(place(float(px), float(py)))
            uv.append((px/width, 1-py/height))
        return lookup[key]
    for y in range(int(ys.min()), int(ys.max()), step):
        for x in range(int(xs.min()), int(xs.max()), step):
            x1, y1 = min(x+step,width-1), min(y+step,height-1)
            if mask[y:y1+1,x:x1+1].mean() < 0.3:
                continue
            faces.append(tuple(vertex(a,b) for a,b in [(x,y),(x1,y),(x1,y1),(x,y1)]))
    return vertices, faces, [[uv[i] for i in f] for f in faces]


def whale_flukes(fish, atlas, objects):
    # 横写真に写らない水平尾びれは上面画像の輪郭から起こす。
    src = fg.load_rgb(fg.REF + 'humpback_fluke.png')
    mask = silhouette(src)
    ys,xs = np.nonzero(mask)
    span = float(ys.max()-ys.min())
    mid = (ys.max()+ys.min())/2
    length = fish.cfg['length']
    root_pixel = fish.XB - 205
    xroot,zroot = fish.to_m(root_pixel, (fish.TOP(root_pixel)+fish.BOT(root_pixel))/2)
    def place(x,y):
        return (xroot-(x-xs.min())/span*length*.29,
                (y-mid)/span*length*.29,
                zroot+length*.004*math.cos((y-mid)/span*math.pi))
    verts,faces,uvs=photo_sheet(src,mask,36 if fg.LOD else 15,place)
    # 尾の実画像を既存アトラスの右へ追加し、1マテリアルの契約を維持する。
    original_width, height = atlas.size[:]
    tail_width = 512
    width = original_width + tail_width
    rgba=np.empty(original_width*height*4,np.float32)
    atlas.pixels.foreach_get(rgba)
    combined=np.zeros((height,width,4),np.float32)
    combined[:,:original_width]=rgba.reshape(height,original_width,4)
    px,py=np.meshgrid(np.linspace(0,src.shape[1]-1,tail_width),np.linspace(src.shape[0]-1,0,height))
    combined[:,original_width:,:3]=fg.bilinear(src,px,py)
    combined[:,original_width:,3]=1
    merged=bpy.data.images.new('humpback_complete_atlas',width,height,alpha=True)
    merged.pixels.foreach_set(combined.ravel())
    for existing in objects:
        for uv in existing.data.uv_layers.active.data:
            uv.uv.x *= original_width/width
    uvs=[[(original_width/width+u*tail_width/width, v) for u,v in face] for face in uvs]
    faces=[tuple(reversed(face)) for face in faces]
    uvs=[list(reversed(face)) for face in uvs]
    ob=fg.mesh_from('humpback_flukes',verts,faces,uvs)
    # 尾は体表・口内とは別パーツ。裏面に口内色を適用させない。
    fg.set_attr(ob.data,'_FIN',np.tile([3,1,0],(len(verts),1)))
    fg.set_attr(ob.data,'_PIV',np.zeros((len(verts),3)))
    return ob, merged


def manta(src):
    # 黒い翼と暗い背景は色差だけでは区別できない。原画像の外周を手動採取する。
    with open(fg.REF+'manta_outline.json', encoding='utf-8') as source:
        outline=json.load(source)
    mask=fg.poly_mask(outline,src.shape[:2])
    ys,xs=np.nonzero(mask)
    center_y=float(np.median(ys))
    scale=4.5/(ys.max()-ys.min())
    center_x=(xs.min()+xs.max())/2
    def place(x,y,side=1):
        # 本体の厚みは中央へ滑らかに集中、翼端は薄い膜にする。
        body=math.exp(-((x-665)/290)**2-((y-center_y)/142)**2)
        thickness=.012+.19*body
        return ((center_x-x)*scale,(y-center_y)*scale,side*thickness)
    step=32 if fg.LOD else 15
    top=photo_sheet(src,mask,step,place)
    bottom=photo_sheet(src,mask,step,lambda x,y:place(x,y,-1))
    verts,faces,uvs=top
    n=len(verts)
    verts+=bottom[0]
    faces += [tuple(i+n for i in reversed(f)) for f in bottom[1]]
    uvs += [list(reversed(f)) for f in bottom[2]]
    # 境界を閉じ、翼の裏表の隙間をなくす。
    edge_count={}
    for face in top[1][:len(bottom[1])]:
        for a,b in zip(face,face[1:]+face[:1]):
            key=tuple(sorted((a,b)));edge_count[key]=edge_count.get(key,0)+1
    vertex_uv={i:uv for f,uvface in zip(faces,uvs) for i,uv in zip(f,uvface)}
    for (a,b),count in edge_count.items():
        if count==1:
            faces.append((a,b,b+n,a+n))
            uvs.append([vertex_uv[i] for i in (a,b,b+n,a+n)])
    return verts,faces,uvs,dict(length=(xs.max()-xs.min())*scale,snout=(center_x-xs.min())*scale,kind=2)


def jellyfish(src):
    height,width=src.shape[:2]
    # 傘の画像輪郭を回転させた殻。口腕は元画像の4本を別の曲面に投影する。
    mask=silhouette(src)
    center=width*.5
    rim_y=int(height*.388)
    bell_mask=mask[:rim_y+1]
    ys,xs=np.nonzero(bell_mask)
    radius=(xs.max()-xs.min())/2
    scale=.45/(radius*2)
    angles=24 if fg.LOD else 64
    rings=10 if fg.LOD else 24
    verts,faces,uvs=[],[],[]
    vertex_uv=[]
    for j in range(rings+1):
        r=radius*j/rings
        col=int(min(width-1,center+r))
        pixels=np.flatnonzero(bell_mask[:,col])
        top=float(pixels.min()) if len(pixels) else rim_y
        for k in range(angles):
            theta=2*math.pi*k/angles
            x=r*math.cos(theta); z=r*math.sin(theta)
            verts.append((x*scale,z*scale,(rim_y-top)*scale*.65))
            vertex_uv.append(((center+x)/width,1-top/height))
    for j in range(rings):
        for k in range(angles):
            f=(j*angles+k,j*angles+(k+1)%angles,(j+1)*angles+(k+1)%angles,(j+1)*angles+k)
            faces.append(f);uvs.append([vertex_uv[i] for i in f])
    # 元写真の口腕それぞれを切り出し、前後に配置。平面交差のビルボードにはしない。
    for arm,(left,right) in enumerate([(.25,.39),(.39,.52),(.52,.64),(.64,.70)]):
        arm_mask=mask.copy();arm_mask[:rim_y]=False
        arm_mask[:,:int(width*left)]=False;arm_mask[:,int(width*right):]=False
        angle=arm*math.pi/2+.35
        cx=width*(left+right)/2
        def place(x,y):
            down=(y-rim_y)*scale
            lateral=(x-cx)*scale
            offset=.025+down*.12
            return (math.cos(angle)*offset+math.sin(angle)*lateral,
                    math.sin(angle)*offset-math.cos(angle)*lateral,
                    -down)
        av,af,au=photo_sheet(src,arm_mask,26 if fg.LOD else 11,place)
        n=len(verts);verts+=av;faces +=[tuple(i+n for i in f) for f in af];uvs+=au
    return verts,faces,uvs,dict(length=.45,snout=.225,kind=3)


def make(sid):
    bpy.ops.wm.read_homefile(use_empty=True)
    src=fg.load_rgb(fg.REF+sid+'.png')
    verts,faces,uvs,meta=(manta if sid=='manta' else jellyfish)(src)
    ob=fg.mesh_from(sid,verts,faces,uvs)
    fg.set_attr(ob.data,'_FIN',np.zeros((len(verts),3)))
    fg.set_attr(ob.data,'_PIV',np.zeros((len(verts),3)))
    image=bpy.data.images.load(fg.REF+sid+'.png');image.pack()
    material=bpy.data.materials.new(sid);material.use_nodes=True
    nodes=material.node_tree.nodes
    shader=next(n for n in nodes if n.type=='BSDF_PRINCIPLED')
    texture=nodes.new('ShaderNodeTexImage');texture.image=image
    material.node_tree.links.new(texture.outputs['Color'],shader.inputs['Base Color'])
    shader.inputs['Roughness'].default_value=.55
    ob.data.materials.append(material)
    ob['swim']={**meta,'lambda':1.2,'freq':.65,'amp':.35,'env':[.002,-.015,.06],
                'flat':True,'crafted':True,'name':sid}
    ob.select_set(True);bpy.context.view_layer.objects.active=ob
    bpy.ops.export_scene.gltf(filepath=fg.OUT+sid+fg.LOD_SUFFIX+'.glb',export_format='GLB',
        use_selection=True,export_yup=True,export_attributes=True,export_extras=True,
        export_image_format='WEBP',export_image_quality=88)
    ob.data.calc_loop_triangles()
    print('FISHSTATS '+json.dumps(dict(id=sid,tris=len(ob.data.loop_triangles))))


if __name__=='__main__':
    for sid in sys.argv[sys.argv.index('--')+1:]:
        make(sid)

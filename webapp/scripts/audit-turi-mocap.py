"""Offline compatibility gate for ACCAD Male2 civilian locomotion and Turi.
Downloads and retarget playback are separate; this does not edit either asset.
"""
import argparse
import hashlib
import json
import math
import re
import struct
from pathlib import Path

NAMES = {"Hips":"Hips","ToSpine":"Spine","Spine":"Spine1","Spine1":"Spine2","Neck":"Neck","Head":"Head"}
for side in ("Left","Right"):
    for limb in ("Shoulder","Arm","ForeArm","Hand","UpLeg","Leg","Foot","ToeBase"):
        NAMES[side+limb] = side+limb

# Open Motion Project by ACCAD/The Ohio State University (CC BY 3.0).
# Hashes pin the official Male2_bvh.zip files actually audited.
CLIPS = {
    "Male2_A1_Stand.bvh":"c73f9f931ee72a5241fe8537ba48a6e70a8fa7f7f011431e3012d5247fb1d077",
    "Male2_B1_StandToWalk.bvh":"deb6cf43aa2faaaccd734853dff8567736a49126e1263aee532478d49beea7c6",
    "Male2_B2_WalkToStand.bvh":"793c7f48418c9eee4dea95077e2a2685a786f66a74dc0046b55510ed00075347",
    "Male2_B3_Walk.bvh":"6cf2fcba98c7dc5c827896edccc16a8a9444350a8833a24e8ac7f6267c81cab3",
    "Male2_B9_WalkTurnLeft90.bvh":"2eb61cd24219ecc6b523b886cfb58ab718046c348ddff28472f86615b2ca39ec",
    "Male2_B12_WalkTurnRight90.bvh":"215db16d8845535b03200ae1b0da1c41a747ce9169bb3bedc7319762d6573823",
}

def glb(path):
    data = path.read_bytes()
    magic, version, length = struct.unpack_from("<4sII", data)
    if (magic, version, length) != (b"glTF", 2, len(data)):
        raise ValueError("Invalid Turi GLB")
    size = struct.unpack_from("<I", data, 12)[0]
    j = json.loads(data[20:20+size])
    parents = {child:i for i,bone in enumerate(j["nodes"]) for child in bone.get("children", [])}
    if len(j["skins"]) != 1:
        raise ValueError("The selected model is not Turi's expected single skin")
    skin = j["skins"][0]
    indices = skin["joints"]
    names = {i:j["nodes"][i]["name"].removeprefix("mixamorig:") for i in indices}
    if len(set(names.values())) != len(indices):
        raise ValueError("Duplicate Turi joint name")
    p = {n:names.get(parents.get(i)) for i,n in names.items()}
    accessor = j["accessors"][skin["inverseBindMatrices"]]
    if accessor["type"] != "MAT4" or accessor["componentType"] != 5126 or accessor["count"] != len(indices):
        raise ValueError("Invalid inverse-bind specification")
    view = j["bufferViews"][accessor["bufferView"]]
    offset = 28+size+view.get("byteOffset",0)+accessor.get("byteOffset",0)
    for i in range(len(indices)):
        m = struct.unpack_from("<16f", data, offset + i*view.get("byteStride",64))
        if not all(map(math.isfinite,m)) or abs(m[15]-1)>0.00001:
            raise ValueError("Non-finite or non-affine inverse bind")
    count=0
    max_delta=0
    def vectors(accessor, size):
        formats={5121: "B",5123: "H",5125: "I",5126: "f"}
        component=accessor["componentType"]
        fmt="<"+formats[component]*size
        view=j["bufferViews"][accessor["bufferView"]]
        start=28+len_json+view.get("byteOffset",0)+accessor.get("byteOffset",0)
        stride=view.get("byteStride",struct.calcsize(fmt))
        divisor=255 if component==5121 else 65535 if component==5123 else 1
        for i in range(accessor["count"]):
            row=struct.unpack_from(fmt,data,start+i*stride)
            yield tuple(x/divisor for x in row) if accessor.get("normalized",False) else row
    len_json=size
    for mesh in j["meshes"]:
        for primitive in mesh["primitives"]:
            if "JOINTS_0" in primitive["attributes"]:
                first = j["accessors"][primitive["attributes"]["JOINTS_0"]]
                second = j["accessors"][primitive["attributes"]["WEIGHTS_0"]]
                if first["count"] != second["count"] or first["type"] != "VEC4" or second["type"] != "VEC4":
                    raise ValueError("Invalid skin influence accessors")
                for joints,weights in zip(vectors(first,4),vectors(second,4)):
                    if (any(not isinstance(i,int) or i<0 or i>=len(indices) for i in joints)
                        or not all(math.isfinite(w) and 0<=w<=1 for w in weights)):
                        raise ValueError("Out-of-range skin influence")
                    max_delta=max(max_delta,abs(sum(weights)-1))
                    count+=1
    if count==0 or max_delta>.01:
        raise ValueError("Unweighted or incorrectly normalized vertices")
    return data,p,{"vertices":count,"max_weight_sum_error":max_delta}

def bvh(path, checksum):
    data=path.read_bytes()
    if hashlib.sha256(data).hexdigest() != checksum:
        raise ValueError(f"Unexpected official clip bytes: {path.name}")
    raw=data.decode("ascii")
    hierarchy,motion=raw.split("MOTION",1)
    parents,orders,stack,queued={},{},[],None
    for line in hierarchy.splitlines():
        line=line.strip()
        if (m:=re.fullmatch(r"(?:ROOT|JOINT) (\w+)",line)):
            queued=m[1]
            if queued in parents:
                raise ValueError("Duplicate mocap joint")
            parents[queued]=stack[-1] if stack else None
        elif line=="End Site":
            queued="-"
        elif line=="{":
            stack.append(queued)
        elif line=="}":
            stack.pop()
        elif line.startswith("CHANNELS "):
            words=line.split()[2:]
            orders[stack[-1]]=words
            if words[-3:] != ["Zrotation","Xrotation","Yrotation"]:
                raise ValueError("Unexpected rotation order")
    header=motion.strip().splitlines()
    n=int(header[0].split(":")[1])
    step=float(header[1].split(":")[1])
    width=sum(map(len,orders.values()))
    data_rows=[list(map(float,row.split())) for row in header[2:]]
    if len(data_rows)!=n or any(len(row)!=width or not all(map(math.isfinite,row)) for row in data_rows) or not any(abs(1/step-fps)<.1 for fps in (30,120)):
        raise ValueError("Invalid motion sample shape")
    if set(parents)!=set(NAMES):
        raise ValueError("Source has unmapped joints")
    return parents, {"frames":n,"fps":round(1/step,2),"seconds":round((n-1)*step,3)}

def run(asset, source):
    data,p,weight_stats=glb(asset)
    clip_stats={}
    for name,expected in CLIPS.items():
        joints,stats=bvh(source/name,expected)
        for s,t in NAMES.items():
            if t not in p or p[t]!=NAMES.get(joints[s]):
                raise ValueError(f"Incompatible parent chain: {s} → {t}")
        clip_stats[name]=stats
    return {"scope":"topology/inverse binds/frame data only; no pose retarget or visual certification",
            "game_model_sha256":hashlib.sha256(data).hexdigest(),"game_joints":len(p),"mapped_core_joints":len(NAMES),
            "unmapped_target_joints":sorted(set(p)-set(NAMES.values())),"source_channels":"Z-X-Y",
            "source_frames":clip_stats,"skin_weights":weight_stats,"mapping":NAMES}

if __name__=="__main__":
    pa=argparse.ArgumentParser(description=__doc__)
    pa.add_argument("turi_glb",type=Path)
    pa.add_argument("accad_clip_directory",type=Path)
    a=pa.parse_args()
    print(json.dumps(run(a.turi_glb,a.accad_clip_directory),indent=2,ensure_ascii=False))

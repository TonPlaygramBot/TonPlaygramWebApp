#!/usr/bin/env python3
"""Prepare ordinary mapped boundary spans, not parcel tracing or gate placement."""
import collections
import gzip
import hashlib
import importlib.util
import json
import math
import pathlib
import sys


ROOT = pathlib.Path(__file__).resolve().parents[2]
_S = importlib.util.spec_from_file_location('walls', pathlib.Path(__file__).with_name('build-tirana-perimeter-walls.py'))
W = importlib.util.module_from_spec(_S)
_S.loader.exec_module(W)

PIN = 'dca70c5d585b90c6c042b033bb4bfb001da8b297d7767b2cd927bb1875611602'
HOME_CONTEXT = 24
PARK_CONTEXT = 3
STREET_CONTEXT = 24
RETURN_CONTEXT = 55
SENSITIVE_BUFFER = 75
MIN_SPAN = .55
STYLES = {
    'wire-mesh': (1.4, .18), 'metal-rail': (1.25, .18), 'wood-rail': (1.05, .18),
    'hedge': (1.1, .55), 'stone': (1.2, .35), 'concrete': (1.55, .24), 'masonry': (1.4, .24),
}
FENCE = {
    'chain_link': 'wire-mesh', 'wire': 'wire-mesh', 'wire_mesh': 'wire-mesh',
    'mesh': 'wire-mesh', 'metal': 'metal-rail', 'metal_bars': 'metal-rail',
    'railing': 'metal-rail', 'railings': 'metal-rail', 'bars': 'metal-rail',
    'iron': 'metal-rail', 'wood': 'wood-rail', 'wooden': 'wood-rail',
    'picket': 'wood-rail', 'split_rail': 'wood-rail', 'railing_wood': 'wood-rail',
}
OPEN_VEHICLE = {'gate', 'lift_gate', 'swing_gate', 'sliding_gate'}
RESTRICTED = {'private', 'no', 'restricted', 'military', 'permit', 'staff'}
SENSITIVE_AMENITY = {'police','prison','embassy','courthouse','fire_station','hospital','clinic','townhall','hospice','school','kindergarten','college','university','childcare'}
SENSITIVE_LANDUSE = {'military','industrial','railway','cemetery','landfill','quarry'}
SENSITIVE_BUILDING = {'military','bunker','government','prison','hospital','school','kindergarten','train_station','service','church','temple','mosque','synagogue'}
SENSITIVE_MANMADE = {'surveillance','communications_tower','water_works','water_tower','water_tank','wastewater_plant','works','monitoring_station','pier'}

def sensitive(t):
    # Do not turn a region-spanning overhead line into a whole-city box.
    return bool(t.get('military') or t.get('government') or t.get('diplomatic') or t.get('embassy')
        or t.get('power') in ('substation','plant','transformer','generator')
        or t.get('aeroway') in ('aerodrome','heliport','terminal','hangar') or t.get('security')
        or t.get('amenity') in SENSITIVE_AMENITY or t.get('landuse') in SENSITIVE_LANDUSE
        or t.get('building') in SENSITIVE_BUILDING or t.get('man_made') in SENSITIVE_MANMADE
        or t.get('office') in ('government','diplomatic','security')
        or t.get('boundary') == 'military' or t.get('barrier') == 'city_wall')

def ground_line(t):
    return (t.get('layer','0') == '0' and t.get('level','0') == '0'
        and t.get('bridge') in (None,'no') and t.get('tunnel') in (None,'no')
        and t.get('location') in (None,'surface','outdoor') and t.get('indoor') not in ('yes','room')
        and t.get('area') != 'yes' and not any(t.get(k) for k in ('building','historic','highway','railway','disused:barrier','abandoned:barrier'))
        and t.get('disused') != 'yes' and t.get('abandoned') != 'yes')

def strip_style(t):
    kind=t['barrier']
    if kind=='hedge':
        return 'hedge'
    if kind=='fence':
        material=t.get('material')
        form=t.get('fence_type')
        if form:
            return FENCE.get(form)
        if material in ('wood','timber'):
            return 'wood-rail'
        if material in ('steel','metal','iron','wrought_iron'):
            return 'metal-rail'
        return 'wire-mesh' if not material or material in ('wire','mesh') else None
    if t.get('wall') not in (None,'stone','dry_stone','concrete','brick','masonry','stone_wall') or t.get('material') not in (None,'stone','concrete','brick','masonry','wood','plaster'):
        return None
    if t.get('wall') in ('stone','dry_stone','stone_wall') or t.get('material')=='stone':
        return 'stone'
    if 'concrete' in (t.get('wall'),t.get('material')):
        return 'concrete'
    return None if t.get('material')=='wood' else 'masonry'

def inside(q, polygon):
    x,z=q
    hit=False
    for (ax,az),(bx,bz) in zip(polygon,polygon[1:]):
        if (az>z)!=(bz>z) and x<(bx-ax)*(z-az)/(bz-az)+ax:
            hit=not hit
    return hit

def strictly_inside_strip(a,b,area):
    ring,edges = area
    if not (inside(a,ring) and inside(b,ring)):
        return False
    def cross(p,q,r): return (q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0])
    for c,d in edges:
        if min(a[0],b[0])>max(c[0],d[0]) or min(a[1],b[1])>max(c[1],d[1]) or max(a[0],b[0])<min(c[0],d[0]) or max(a[1],b[1])<min(c[1],d[1]):
            continue
        if cross(a,b,c)*cross(a,b,d)<=0 and cross(c,d,a)*cross(c,d,b)<=0:
            return False
    return True

def prepare(raw,digest,already_mapped=(),*,residential_areas_only=False, residential_frontage=False,
            residential_returns=False, return_context=RETURN_CONTEXT, yard_enclosures=False):
    residential_frontage = residential_frontage or residential_returns or yard_enclosures
    kinds = ('wall','fence','hedge') if yard_enclosures else ('wall','fence')
    return_label=f'residential street {STREET_CONTEXT}–{return_context} m'
    if residential_areas_only and residential_frontage:
        raise ValueError("Choose only one residential context")
    elements=raw.get('elements',())
    nodes={e['id']:e for e in elements if e['type']=='node'}
    ways={e['id']:e for e in elements if e['type']=='way'}
    preexisting=set(already_mapped)
    coords={}
    def point(n):
        if n not in coords:
            coords[n]=W.project(nodes[n])
        return coords[n]
    def way_points(e):
        return [point(n) for n in e.get('nodes',()) if n in nodes]
    def shapes(e):
        if e['type']=='node':
            return [point(e['id'])]
        if e['type']=='way':
            return way_points(e)
        return [v for m in e.get('members',()) for v in (
            [point(m['ref'])] if m['type']=='node' and m['ref'] in nodes else
            way_points(ways[m['ref']]) if m['type']=='way' and m['ref'] in ways else [])]
    sensitive_bins=collections.defaultdict(list)
    streets=collections.defaultdict(list)
    homes,parks,opening_bins,residential_areas=map(lambda _:collections.defaultdict(list),range(4))
    for e in elements:
        t=e.get('tags',{})
        if sensitive(t) or (residential_frontage and t.get('landuse')=='education'):
            locs=shapes(e)
            if locs:
                a=(min(p[0] for p in locs),min(p[1] for p in locs)); b=(max(p[0] for p in locs),max(p[1] for p in locs))
                box=(a[0]-SENSITIVE_BUFFER,a[1]-SENSITIVE_BUFFER,b[0]+SENSITIVE_BUFFER,b[1]+SENSITIVE_BUFFER)
                for cell in W.grid_bins(a,b,SENSITIVE_BUFFER):
                    sensitive_bins[cell].append(box)
        if e['type']=='node' and (t.get('barrier') in W.OPENINGS or t.get('entrance') in ('yes','main','home','service')):
            q=point(e['id'])
            width=W.metres(t.get('width') or t.get('maxwidth'),.6,12) or (3.2 if t.get('barrier') in OPEN_VEHICLE else 1.4)
            opening_bins[next(W.grid_bins(q,q))].append((q,width))
        if e['type']!='way':
            continue
        ns=e.get('nodes',())
        if len(ns)<2 or any(k not in nodes for k in ns):
            continue
        pts=way_points(e)
        if t.get('barrier') in W.OPENINGS:
            for q in (pts[0],pts[-1]):
                opening_bins[next(W.grid_bins(q,q))].append((q,1.4))
        # A street class is corroboration only. Geometry must still come from
        # an independent OSM barrier way. Never offset a road into a new line.
        if (residential_frontage and t.get('highway') in ('residential','living_street')
                and t.get('access') not in RESTRICTED and t.get('layer','0')=='0'
                and t.get('bridge') in (None,'no') and t.get('tunnel') in (None,'no')):
            for a,b in zip(pts,pts[1:]):
                for cell in W.grid_bins(a,b,return_context if residential_returns or yard_enclosures else STREET_CONTEXT):
                    streets[cell].append((a,b))
        if ((residential_areas_only or residential_frontage) and t.get('landuse')=='residential' and t.get('access') not in RESTRICTED
                and len(ns)>=4 and ns[0]==ns[-1] and len(set(ns[:-1]))==len(ns)-1):
            a=(min(p[0] for p in pts),min(p[1] for p in pts))
            b=(max(p[0] for p in pts),max(p[1] for p in pts))
            if residential_frontage or max(b[0]-a[0],b[1]-a[1])<=900:
                span=(pts,list(zip(pts,pts[1:])))
                for cell in W.grid_bins(a,b):
                    residential_areas[cell].append(span)
        if residential_frontage and not yard_enclosures:
            continue
        idx,reach=(homes,HOME_CONTEXT) if t.get('building') in W.HOME else (parks,PARK_CONTEXT) if t.get('leisure')=='park' and t.get('access') not in RESTRICTED and len(ns)>=4 and ns[0]==ns[-1] else (None,0)
        if idx is not None:
            for a,b in zip(pts,pts[1:]):
                for cell in W.grid_bins(a,b,reach):
                    idx[cell].append((a,b))

    def near_sensitive(a,b):
        for cell in W.grid_bins(a,b,.1):
            for x0,z0,x1,z1 in sensitive_bins.get(cell,()):
                if min(a[0],b[0])<=x1 and max(a[0],b[0])>=x0 and min(a[1],b[1])<=z1 and max(a[1],b[1])>=z0:
                    return True
        return False

    source=collections.Counter()
    omissions=collections.defaultdict(collections.Counter)
    out=[]
    supported=collections.defaultdict(set)
    output_context=collections.Counter()
    omitted_segments=collections.Counter()
    for e in sorted(ways.values(),key=lambda e:e['id']):
        t=e.get('tags',{}); kind=t.get('barrier')
        if kind not in kinds:
            continue
        source[kind]+=1
        ns=e.get('nodes',()); id=e['id']
        if id in preexisting:
            omissions[kind]['existing wall source way']+=1
            continue
        if not ground_line(t):
            omissions[kind]['non-ground or ineligible line']+=1
            continue
        if (sensitive(t) or t.get('access') in RESTRICTED or t.get('motor_vehicle') in RESTRICTED
            or t.get('barbed_wire')=='yes' or t.get('electric') in ('yes','contact') or t.get('security') or t.get('fence_type') in ('barbed_wire','electric','spikes','security','bollard')):
            omissions[kind]['restricted or hazard tag']+=1
            continue
        if residential_frontage and (t.get('landuse') not in (None,'residential','grass','village_green')
                                     or t.get('leisure')=='water_park'):
            omissions[kind]['non-residential land use']+=1
            continue
        if len(ns)<2 or any(n not in nodes for n in ns):
            omissions[kind]['incomplete mapped geometry']+=1
            continue
        style=strip_style(t)
        if style is None:
            omissions[kind]['unsupported style']+=1
            continue
        h0,depth=STYLES[style]
        height=W.metres(t.get('height'),.35,2.4)
        if 'height' in t and height is None:
            omissions[kind]['out-of-range explicit height']+=1
            continue
        if kind=='hedge' and 'width' in t:
            depth=W.metres(t['width'],.2,1.2)
            if depth is None:
                omissions[kind]['unsupported hedge width']+=1
                continue
        if kind=='wall':
            depth=W.metres(t.get('width'),.12,.60) or depth
        pts=way_points(e)
        has_ordinary=False
        has_non_sensitive=False
        before=len(out)
        for i,(a,b) in enumerate(zip(pts,pts[1:])):
            length=math.dist(a,b)
            if length<MIN_SPAN:
                continue
            gaps=[]
            for cell in W.grid_bins(a,b,.48):
                for p,width in opening_bins.get(cell,()):
                    if W.distance(p,a,b)<=.45:
                        s=length*W.along(p,a,b)
                        gaps.append((s-width/2-.18,s+width/2+.18))
            for start,end in W.subtract_openings(length,gaps):
                slices=max(1,math.ceil((end-start)/7.98))
                for j in range(slices):
                    p=W.at(a,b,(start+(end-start)*j/slices)/length)
                    q=W.at(a,b,(start+(end-start)*(j+1)/slices)/length)
                    if math.dist(p,q)<MIN_SPAN:
                        continue
                    if near_sensitive(p,q):
                        omitted_segments['sensitive context buffer']+=1
                        continue
                    has_non_sensitive=True
                    centre=W.at(p,q,.5); cell=next(W.grid_bins(centre,centre))
                    # The first passes omitted large land-use outlines and
                    # entire ways if one edge had already been emitted. Here
                    # the JS clearance pass rejects overlaps per span instead.
                    if residential_frontage:
                        street_distance=min((W.distance(centre,m,n) for m,n in streets.get(cell,())), default=math.inf)
                        if yard_enclosures and any(W.distance(centre,m,n)<=HOME_CONTEXT for m,n in homes.get(cell,())):
                            context='residential'
                        elif street_distance<=STREET_CONTEXT:
                            context='residential street'
                        elif any(strictly_inside_strip(p,q,area) for area in residential_areas.get(cell,())):
                            context='residential polygon'
                        elif (residential_returns or yard_enclosures) and street_distance<=return_context:
                            context=return_label
                        else:
                            omitted_segments['outside residential area and street context']+=1
                            continue
                        if residential_returns and context!=return_label:
                            omitted_segments['previous frontage context']+=1
                            continue
                    else:
                        in_home=any(W.distance(centre,m,n)<=HOME_CONTEXT for m,n in homes.get(cell,()))
                        in_park=any(W.distance(centre,m,n)<=PARK_CONTEXT for m,n in parks.get(cell,()))
                        if residential_areas_only:
                            if in_home or in_park or not any(strictly_inside_strip(p,q,area) for area in residential_areas.get(cell,())):
                                continue
                            context='mapped residential landuse'
                        elif in_home or in_park:
                            context='residential' if in_home else 'public park edge'
                        else:
                            omitted_segments['no positive ordinary context']+=1
                            continue
                    has_ordinary=True
                    supported[kind].add(id)
                    output_context[context]+=1
                    out.append([id,i,*[round(v,4) for v in (*p,*q)],height or h0,depth,style,height is not None])
        if before==len(out):
            omissions[kind]['no positive non-sensitive span' if has_non_sensitive and not has_ordinary else 'no eligible non-sensitive span']+=1
    # Art variants may only be chosen for fence ways with no other tags.
    # Explicit wire, sports netting and established way finishes stay intact.
    draft=dict(rows=out,provenance=dict(
        sha256=digest,bbox=raw.get('selection',{}).get('bbox'),license='ODbL-1.0',
        acquiredAt=raw.get('receipts',[{}])[-1].get('acquiredAt'),
        attribution='© OpenStreetMap contributors',sourceWays=dict(source),
        eligibleWays={k:len(supported[k]) for k in kinds},
        eligibleRows=len(out),contexts=dict(output_context),
        omittedWays={k:dict(v) for k,v in omissions.items()},
        screenedSpans=dict(omitted_segments)))
    if residential_frontage:
        draft['plainFences']=sorted(i for i in supported['fence'] if ways[i]['tags']=={'barrier':'fence'})
    return draft

def read_pin(source):
    manifest=json.loads((source/'source.osm.json.gz.parts.json').read_text())
    if manifest['sha256']!=PIN:
        raise ValueError('Unexpected archive SHA-256')
    parts=[]
    for part in manifest['parts']:
        chunk=(source/part['file']).read_bytes()
        if len(chunk)!=part['bytes'] or hashlib.sha256(chunk).hexdigest()!=part['sha256']:
            raise ValueError('Archive part failed verification')
        parts.append(chunk)
    encoded=b''.join(parts)
    if hashlib.sha256(encoded).hexdigest()!=PIN:
        raise ValueError('Archive failed verification')
    return json.loads(gzip.decompress(encoded))

if __name__=='__main__':
    supplement='--residential-areas-only' in sys.argv[1:]
    frontage='--residential-frontage' in sys.argv[1:]
    returns='--residential-returns' in sys.argv[1:]
    args=[a for a in sys.argv[1:] if a not in ('--residential-areas-only','--residential-frontage','--residential-returns')]
    if len(args)!=1 or sum((supplement,frontage,returns))>1:
        raise SystemExit('Usage: python webapp/scripts/build-tirana-mapped-boundaries.py [--residential-areas-only | --residential-frontage | --residential-returns] INTERMEDIATE.json')
    raw=read_pin(ROOT/'assets-source/tirana-urban')
    prior=set() if frontage or returns else {row[0] for row in W.build(raw,PIN)[0]}
    compiled=prepare(raw,PIN,prior,residential_areas_only=supplement,residential_frontage=frontage,residential_returns=returns)
    pathlib.Path(args[0]).write_text(json.dumps(compiled,separators=(',',':'))+'\n')
    print(json.dumps(compiled['provenance'],ensure_ascii=False))

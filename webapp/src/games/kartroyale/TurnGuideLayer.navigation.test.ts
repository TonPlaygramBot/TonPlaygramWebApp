import {expect,test,vi} from 'vitest';
import * as T from 'three';
import {TurnGuideLayer} from './TurnGuideLayer';
import {makeCupTrack} from './tiranaCupTracks.mjs';

test('the live chevrons share geometry and release shared maps exactly once on exit',()=>{
  const context={
    fillRect(){},strokeRect(){},beginPath(){},moveTo(){},lineTo(){},stroke(){}
  };
  const canvas=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D);
  try{
    const layer=new TurnGuideLayer(makeCupTrack('royal-legisi'));
    const parent=new T.Group();
    parent.add(layer.group);
    const panels=layer.group.children.map(group=>group.children[1] as T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>);
    expect(panels.length).toBeGreaterThan(3);
    const maps=new Set(panels.map(panel=>panel.material.map!));
    expect(maps.size).toBe(2);
    expect(new Set(panels.map(p=>p.geometry)).size).toBe(1);
    const dispose=[...maps,panels[0].geometry].map(resource=>vi.spyOn(resource,'dispose'));
    layer.dispose();
    layer.dispose();
    expect(parent.children).toHaveLength(0);
    expect(layer.group.children).toHaveLength(0);
    for(const method of dispose)expect(method).toHaveBeenCalledTimes(1);
  }finally{
    canvas.mockRestore();
  }
});

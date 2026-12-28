import test from 'node:test';
import assert from 'node:assert/strict';
import {Group, Mesh, BoxGeometry, MeshBasicMaterial} from 'three';
import {detachRaceScenery} from './sceneryReset.mjs';

function fixture(){
  const world=new Group(),group=new Group(),track={id:'city-loop'};
  const block=new Mesh(new BoxGeometry(),new MeshBasicMaterial());
  let disposed=0;
  block.geometry.addEventListener('dispose',()=>disposed++);
  group.add(block);
  world.add(group);
  const scene={track,group,freeRoam:false,nightBoulevard:false,
    dispose(){group.removeFromParent();block.geometry.dispose();block.material.dispose();}};
  return {scene,world,track,disposed:()=>disposed};
}

test('a rematch detaches static geometry before race cleanup and keeps exactly one city',()=>{
  const {scene,world,track,disposed}=fixture();
  for(let race=0;race<10;race++){
    const grid=new Group();
    world.add(grid);
    const keep=detachRaceScenery(scene,track,false,false);
    assert.equal(keep,scene);
    assert.deepEqual(world.children,[grid]);
    world.traverse(o=>o.geometry?.dispose());
    world.clear();
    world.add(keep.group);
    assert.deepEqual(world.children,[scene.group]);
    assert.equal(grid.parent,null);
    assert.equal(disposed(),0);
  }
  scene.dispose();
  assert.equal(disposed(),1);
  assert.equal(world.children.length,0);
});

test('route, lighting and roam changes each release the old city exactly once',()=>{
  for(const change of ['layout','night','roam']){
    const {scene,world,track,disposed}=fixture();
    const keep=detachRaceScenery(scene,change==='layout'?{...track}:track,change==='roam',change==='night');
    assert.equal(keep,null);
    assert.equal(world.children.length,0);
    assert.equal(detachRaceScenery(keep,track,false,false),null);
    assert.equal(disposed(),1);
  }
});

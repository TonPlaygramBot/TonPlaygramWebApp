// The track instance owns the exclusion ribbon and turn signs. Two layouts
// with the same ID can have distinct road geometry. Keep only the active
// city, never a second cached city or a reference to a previous grid.
export function detachRaceScenery(scene,track,freeRoam,night){
  if(!scene)return null;
  if(scene.track!==track||scene.freeRoam!==freeRoam||scene.nightBoulevard!==night){
    scene.dispose();
    return null;
  }
  scene.group.removeFromParent();
  return scene;
}

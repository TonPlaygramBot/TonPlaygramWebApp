import * as THREE from 'three';

// The source lettering is physical geometry. Place stitched tabs over both
// name strips in bind space so they follow the same spine joint while walking.
export function nameTabs(label: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#111921';
  ctx.fillRect(0, 0, 512, 96);
  ctx.strokeStyle = '#455b68';
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 2;
  ctx.strokeRect(6, 6, 500, 84);
  ctx.font = 'bold 63px sans-serif';
  ctx.fillStyle = '#e2eef4';
  ctx.textAlign = 'center';
  ctx.fillText(label, 256, 70, 470);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const tab = new THREE.Mesh(new THREE.PlaneGeometry(.244, .047),
    new THREE.MeshStandardMaterial({ map, roughness: .91 }));
  const back = tab.clone();
  tab.position.set(0, 1.432, .202);
  back.position.set(0, 1.408, -.135);
  back.rotation.y = Math.PI;
  const tabs = new THREE.Group();
  tabs.add(tab, back);
  return tabs;
}

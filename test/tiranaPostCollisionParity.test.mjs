import test from 'node:test';
import assert from 'node:assert/strict';
import { createPostCollider, POST_RADIUS } from '../webapp/src/games/tirana-street-detail/roadDetailCore.mjs';

function reference(posts, body, radius) {
  if (!body || ![body.x, body.z, radius].every(Number.isFinite) || radius <= 0 || radius > 4) return false;
  const [minX, maxX, minZ, maxZ] = [
    body.x-radius-POST_RADIUS, body.x+radius+POST_RADIUS,
    body.z-radius-POST_RADIUS, body.z+radius+POST_RADIUS
  ].map(n => Math.floor(n/8));
  let hit = false;
  for (let x=minX; x<=maxX; x++) for (let z=minZ; z<=maxZ; z++) for (const post of posts) {
    if (Math.floor(post.x/8)!==x || Math.floor(post.z/8)!==z) continue;
    const dx=body.x-post.x, dz=body.z-post.z, distance=Math.hypot(dx,dz), limit=radius+post.radius;
    if (distance>=limit) continue;
    body.x=post.x+(distance>1e-8?dx/distance:1)*(limit+.001);
    body.z=post.z+(distance>1e-8?dz/distance:0)*(limit+.001);
    hit=true;
  }
  return hit;
}

test('post broad phase preserves collision resolution at negative and positive cell seams', () => {
  const posts = [-8,0,8].flatMap(edge => [-.21,-.04,0,.22]
    .flatMap((offset, i) => [-.03,.02].map(z => ({x:edge+offset,z,radius:i%2?.12:POST_RADIUS}))));
  const collide=createPostCollider(posts);
  for (let x=-9;x<=9;x+=.037) for (const z of [-.35,-.03,0,.02,.19,1,8]) for (const radius of [.15,.34,4]) {
    const before={x,z}, after={x,z};
    assert.equal(collide(after,radius),reference(posts,before,radius));
    assert.deepEqual(after,before);
  }
});

test('post broad phase leaves invalid positions and radii untouched', () => {
  const collide=createPostCollider([{x:0,z:0,radius:POST_RADIUS}]);
  assert.equal(collide(null,.34),false);
  for (const [x,z,radius] of [[NaN,0,.34],[0,Infinity,.34],[0,0,0],[0,0,-1],[0,0,4.01],[0,0,NaN]]) {
    const body={x,z};
    assert.equal(collide(body,radius),false);
    assert.deepEqual(body,{x,z});
  }
});

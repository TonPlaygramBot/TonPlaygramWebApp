import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';

// Exact coordinate/receipt contracts behind the typed local sports actors.
const directory = new URL('../webapp/src/games/shared/humanRigProfiles/', import.meta.url);
const names = (await readdir(directory)).filter(name => name.endsWith('.rig.json')).sort();
const profiles = await Promise.all(names.map(async name => JSON.parse(await readFile(new URL(name, directory), 'utf8'))));
const keys = (object, required) => assert.deepEqual(Object.keys(object).sort(), [...required].sort());
const tuple = (value, length) => {
  assert.ok(Array.isArray(value));
  assert.equal(value.length, length);
  assert.ok(value.every(Number.isFinite));
};
const matrix = (value, size) => {
  assert.ok(Array.isArray(value));
  assert.equal(value.length, size);
  value.forEach(row => tuple(row, size));
};

test('all measured rig profiles match the manifest and bind receipt declarations', () => {
  assert.ok(profiles.length > 0);
  for (const profile of profiles) {
    keys(profile, ['file','sha256','skinCount','jointCount','meshVertices','maxWeightNormalizationError',
      'maxRelativeInverseBindError','bodyFrame','bones','animations']);
    assert.equal(typeof profile.file, 'string');
    assert.match(profile.sha256, /^[a-f0-9]{64}$/);
    assert.equal(profile.skinCount, 1);
    assert.ok(Number.isInteger(profile.jointCount) && Number.isInteger(profile.meshVertices));
    assert.ok(Number.isFinite(profile.maxWeightNormalizationError));
    assert.ok(Number.isFinite(profile.maxRelativeInverseBindError));
    keys(profile.bodyFrame, ['right','up','forward']);
    for (const vector of Object.values(profile.bodyFrame)) tuple(vector, 3);
    assert.equal(profile.bones.length, profile.jointCount);
    for (const bone of profile.bones) {
      keys(bone, ['semantic','sourceName','jointIndex','nodeIndex','parent','children','localTranslation',
        'localRotation','localScale','bindWorldPosition','bindWorldRotation','childOrSkinTip','tipMethod',
        'localPrimaryAxis','localOrthonormalFrame','weightedVertexContributions','maxWeight','inverseBindMatrix']);
      assert.equal(typeof bone.semantic, 'string');
      assert.equal(typeof bone.sourceName, 'string');
      assert.ok(Number.isInteger(bone.jointIndex) && Number.isInteger(bone.nodeIndex));
      assert.ok(bone.parent === null || typeof bone.parent === 'string');
      assert.ok(Array.isArray(bone.children) && bone.children.every(child => typeof child === 'string'));
      for (const vector of [bone.localTranslation,bone.localScale,bone.bindWorldPosition,bone.localPrimaryAxis]) tuple(vector, 3);
      tuple(bone.localRotation, 4);
      matrix(bone.bindWorldRotation, 3);
      matrix(bone.localOrthonormalFrame, 3);
      matrix(bone.inverseBindMatrix, 4);
      if (bone.childOrSkinTip !== null) tuple(bone.childOrSkinTip, 3);
      assert.ok(['actual_child_bind','parent_bind_extension','weighted_skin_tip_p90'].includes(bone.tipMethod));
      assert.ok(Number.isInteger(bone.weightedVertexContributions));
      assert.ok(Number.isFinite(bone.maxWeight));
    }
    for (const animation of profile.animations) {
      keys(animation, ['name','channels']);
      assert.equal(typeof animation.name, 'string');
      assert.ok(Number.isInteger(animation.channels));
    }
  }
});

test('each manifest lists unique, connected semantic joints and exact index coverage', () => {
  for (const profile of profiles) {
    const bySemantic = new Map(profile.bones.map(bone => [bone.semantic,bone]));
    assert.equal(bySemantic.size, profile.jointCount);
    assert.deepEqual(profile.bones.map(bone => bone.jointIndex).sort((a,b)=>a-b),
      Array.from({ length: profile.jointCount }, (_, index) => index));
    assert.equal(profile.bones.filter(bone => bone.parent === null).length, 1);
    for (const bone of profile.bones) {
      if (bone.parent !== null) assert.ok(bySemantic.get(bone.parent)?.children.includes(bone.semantic));
      assert.equal(new Set(bone.children).size, bone.children.length);
      for (const child of bone.children) assert.equal(bySemantic.get(child)?.parent, bone.semantic);
    }
  }
});

import test from 'node:test'
import assert from 'node:assert/strict'
import {assertHeadGeometryIntegrity} from './headGeometryIntegrity.mjs'
import {runHeadGeometryIntegrityTests} from './headGeometryIntegrity.fixtures.mjs'
test('scanner pre-export synthetic geometry integrity cases',()=>{
 assert.equal(runHeadGeometryIntegrityTests(assertHeadGeometryIntegrity).length,13)
})

import test from 'node:test';
import assert from 'node:assert/strict';
import {parseWelcomeFixtureConnection} from '../bot/utils/welcomeFixtureConnection.js';

const env={
  WELCOME_PREFLIGHT_FIXTURE_ONLY:'true',
  WELCOME_PREFLIGHT_DB:'welcome_fixture_existing_01',
  WELCOME_PREFLIGHT_READONLY_MONGO_URI:'mongodb://127.0.0.1:27017/?replicaSet=synthetic'
};

test('only a local disposable replica target and reserved fixture namespace are accepted',()=>{
  const config=parseWelcomeFixtureConnection(env);
  assert.deepEqual(config,{uri:env.WELCOME_PREFLIGHT_READONLY_MONGO_URI,name:env.WELCOME_PREFLIGHT_DB,directConnection:true});
  for(const update of [
    {WELCOME_PREFLIGHT_FIXTURE_ONLY:undefined},
    {WELCOME_PREFLIGHT_DB:'users'},
    {WELCOME_PREFLIGHT_READONLY_MONGO_URI:'mongodb+srv://example.invalid/?replicaSet=synthetic'},
    {WELCOME_PREFLIGHT_READONLY_MONGO_URI:'mongodb://127.0.0.1:27017,example.invalid:27017/?replicaSet=synthetic'},
    {WELCOME_PREFLIGHT_READONLY_MONGO_URI:'mongodb://127.0.0.1:27017/?replicaSet=synthetic&directConnection=false'},
    {WELCOME_PREFLIGHT_READONLY_MONGO_URI:'mongodb://fixture:secret@127.0.0.1:27017/?replicaSet=synthetic'},
    {WELCOME_PREFLIGHT_READONLY_MONGO_URI:'mongodb://127.0.0.1:65536/?replicaSet=synthetic'}
  ]) assert.throws(()=>parseWelcomeFixtureConnection({...env,...update}),/fixture_connection_required/);
});

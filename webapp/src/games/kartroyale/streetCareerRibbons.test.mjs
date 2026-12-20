import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CAREER_PAINTS, RIBBON_PAINTS,
  finishStreetStage, normalizeStreetCareer, saveStreetCareer, loadStreetCareer
} from './streetCareer.mjs'

const tracks = ['main', 'east', 'west', 'south', 'north', 'final'].map(id=>({id, name:id}))
tracks.push({id:'reverse-main',series:'return',requires:'main'}, {id:'reverse-east',series:'return',requires:'east'})
const karts = [{id:'test-kart'}]
const medals = {topSpeed:36,driftDistance:28,draftSeconds:1.04,laps:[
  {valid:true,clean:true,time:24},{valid:true,clean:true,time:22}
]}
const normalize = profile=>normalizeStreetCareer(profile,tracks,karts)
function race(profile, id='main', kart={}, place=1, patch={}) {
  return finishStreetStage(profile, tracks, karts, id, {
    trackId:id, playerId:'me', racers:[
      ...Array.from({length:place-1}, (_,i)=>({id:'bot-'+i})),
      {id:'me',finished:true,finishTime:72,health:90,telemetry:medals,...kart}
    ],...patch
  })
}

test('a ribbon requires rank, condition and skill together on one local finish', ()=>{
  const first = race(normalize(), 'main', {health:89.99},3)
  assert.equal(first.completed,true)
  assert.equal(first.profile.challenges.main,'speed')
  const second = race(first.profile,'main',{telemetry:{topSpeed:20}})
  assert.deepEqual(second.profile.ribbons,{})
  const missed = race(second.profile,'main',{},4)
  assert.deepEqual(missed.profile.ribbons,{})
  for (const patch of [{online:true},{timeTrial:true},{trackId:'east'}]) {
    assert.deepEqual(race(missed.profile,'main',{},3,patch).profile,missed.profile)
  }
  for (const patch of [{health:Infinity},{health:NaN},{ai:true},{retired:true},{finished:false},{disconnected:true}]) {
    assert.deepEqual(race(missed.profile,'main',patch).profile.ribbons,{})
  }
  const won = race(missed.profile,'main',{},3)
  assert.deepEqual(won.profile.ribbons,{main:'speed'})
  assert.equal(won.bonus,0)
  assert.deepEqual(race(won.profile,'main',{health:70}).profile.ribbons,won.profile.ribbons)
})

test('ribbon paints unlock at distinct course counts and persist with the original save key', ()=>{
  let p=normalize()
  for (const {id} of tracks.slice(0,6)) {
    p=race(p,id).profile
    const repeated = race(p,id)
    assert.equal(repeated.bonus,0)
    const count=Object.keys(p.ribbons).length
    assert.equal(count,tracks.findIndex(t=>t.id===id)+1)
    assert.deepEqual(repeated.profile.ribbons,p.ribbons)
    for (const color of RIBBON_PAINTS) {
      const store={}
      const storage={setItem:(key,data)=>{store[key]=data},getItem:key=>store[key]}
      saveStreetCareer(storage,{...p,loadout:{...p.loadout,paint:color.paint}})
      const saved=loadStreetCareer(storage,tracks,karts)
      assert.equal(saved.loadout.paint,count>=color.count?color.paint:CAREER_PAINTS[0])
      assert.equal(saved.xp,p.xp)
      assert.equal(saved.resume,p.resume)
    }
  }
})

test('old saves keep XP, earned skills and free paint without receiving ribbons retroactively', ()=>{
  const old=race(normalize()).profile
  delete old.ribbons
  delete old.resume
  old.loadout.paint=CAREER_PAINTS[2]
  assert.deepEqual(normalize(old),{...old,ribbons:{},resume:null})
  const malformed=normalize({...old,ribbons:{main:'clean',east:'speed',missing:'speed'},resume:'west'})
  assert.deepEqual(malformed.ribbons,{})
  assert.equal(malformed.resume,null)
})

test('return results direct the player to a playable event when later legs are locked', ()=>{
  let p=race(normalize()).profile
  assert.equal(p.resume,'east')
  p=race(p,'reverse-main').profile
  assert.equal(p.resume,'east')
  p=race(p,'east').profile
  assert.equal(race(p,'reverse-main').profile.resume,'reverse-east')
  assert.equal(race(p,'reverse-main',{},4).profile.resume,'reverse-main')
})

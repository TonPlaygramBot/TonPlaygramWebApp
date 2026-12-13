import {westernRetail} from './westernRetail.mjs';
import {windowPlan} from './shopWindows.mjs';
import {districtFrontageStyle} from './streetModels.mjs';

// Original geometry and type typography; never an existing storefront texture
// or a claim of a road-level interactive entrance.
const foodTones=[0x5b4940,0x5f5245,0x675547];
const shopTones=[0x505f5c,0x635d50,0x535c68,0x58614f];
const trimTones=[0xb2a79b,0x8d938b,0xaca095,0x8f8c84];
const corridorTrim={
 westCorridor:{frame:0xa89d8e,transom:1.98,plinth:.145,mullion:true},
 dibra:{frame:0xc2aa87,transom:2.04,plinth:.185,mullion:true},
 northCorridor:{frame:0xafa99b,transom:2.09,plinth:.183,mullion:false},
 eastCorridor:{frame:0xae9b87,transom:2.15,plinth:.158,mullion:true},
};
function seed(s){let h=5381;for(const c of s)h=Math.imul(33,h)^c.codePointAt(0);return h>>>0;}

export function arterialFrontageModel(site){
 const h=seed(site.id),parts=[],signs=[],trim=[];
 const style=districtFrontageStyle(site);
 if(style==='westCorridor'||style==='myslym'){
  const local=westernRetail(site,h);
  if(local)return local;
 }
 const box=(color,x,y,z,w,sy,sz)=>parts.push({shape:'box',color,p:[x,y,z],s:[w,sy,sz]});
 const w=site.width,sw=(w-.28)*.40;
 const palette=site.food?foodTones:shopTones,accent=palette[h%palette.length];
 const profile=corridorTrim[style];
 const frame=profile?.frame??trimTones[(h>>>4)%trimTones.length],glass=[0x4c6365,0x4b6064,0x445961][(h>>>7)%3];
 // Narrow brass-coloured dividers below the existing fascia. Keep all
 // three glass bays and the door order used by the shared window pass.
 if(style==='dibra'&&w>=2.8){
  for(const side of [-1,1]){
   const x=side*w*.287;
   trim.push({shape:'box',color:0x294a4a,p:[x,2.205,.112],s:[sw,.028,.038]});
   for(const mullion of [-1,1])trim.push({shape:'box',color:frame,p:[x+mullion*sw*.25,2.21,.112],s:[.018,.285,.038]});
  }
 }
 box(0x444846,0,1.40,.033,w,2.77,.058);
 box(accent,0,2.62,.069,w-.05,.38,.069);
 box(frame,0,.16,.068,w-.11,.21,.065);
 for(const side of [-1,1]){
  const x=side*(w*.287);
  box(glass,x,1.37,.082,sw,1.98,.036);
  parts.at(-1).shopGlass=true;
  box(frame,x,profile?.transom??2.289,.112,sw,.05,.038);
  if(profile){
   box(frame,x,.29,.111,sw,profile.plinth,.044);
   if(profile.mullion)box(frame,x,1.34,.113,.034,1.93,.04);
  }
  box(frame,side*(w*.488-.021),1.30,.103,.042,2.317,.048);
  box(site.food?0x786553:0x737b76,x,.51,.116,sw*.83,.09,.038);
  // The extra transoms and plinths use the primary 24-part allowance.
  // Keep countertop items in the close-detail pass for those shop kits.
  if(site.food)for(let i=-1;i<=1;i++){
   box(i%2?0x806d4e:0x918574,x+i*sw*.26,.56,.118,sw*.15,.074,.024);
   if(profile)trim.push(parts.pop());
  }
 }
 box(0x415358,0,1.239,.101,w*.23,2.047,.048);
 parts.at(-1).shopGlass=true;
 for(const side of [-1,1]){
  box(frame,side*w*.117,1.28,.117,.049,2.143,.056);
  box(0xb6bdb9,side*w*.047,1.081,.134,.021,.145,.027);
 }
 box(frame,0,2.366,.122,w-.15,.047,.055);
 if(site.name) signs.push({text:site.name,p:[0,2.62,.115],s:[w-.19,.274,1],
   bg:'#'+accent.toString(16).padStart(6,'0'),fg:'#f6f0e1',yaw:0,plain:true,frontage:true});
 return {id:site.id,x:site.x,z:site.z,yaw:site.yaw,type:'arterial-storefront',parts,signs,trim:trim.length?trim:undefined,display:windowPlan(site,parts)};
}

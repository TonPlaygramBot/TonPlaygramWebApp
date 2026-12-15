import type {ShopPaint} from './observedShops';

// © OpenStreetMap contributors. Dated references in docs/tirana-east-shopfronts.md.
// These matches are specific to the named branches, including their host and pose.
export const eastSigns:readonly ShopPaint[] = [
  {id:'commercial-frontage/node/6808361633',host:'548699300',name:'Qendra E Gjuheve Te Huaja Naty',
    x:1271.756,z:419.713,yaw:-2.751,width:4.8,
    bg:'#ece5dc',fg:'#542331',edge:'#a09591',style:'serif',
    label:'“NATY”',subtitle:'QENDRA E GJUHËVE TË HUAJA',overline:true},
  {id:'arterial/node/11678989435',host:'1256330706',name:'Neptun',
    x:1591.786,z:-196.355,yaw:-.927,width:4.15,
    bg:'#1456ac',fg:'#fff8e9',edge:'#c63835',caps:true,underline:true},
  {id:'arterial/node/12104265632',host:'1256330705',name:'Globe',
    x:1602.421,z:-229.134,yaw:-.96,width:4.15,
    bg:'#e5e3dc',fg:'#326e94',edge:'#82969d',label:'globe',accentAt:2},
];

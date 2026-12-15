import {WESTERN_FACADE_PROFILES} from './westernFacadeProfiles.mjs';
import {BUSINESS_BUILDING_PROFILES,BUSINESS_OBSERVED_HEIGHTS} from './businessBuildingProfiles.mjs';
import {CITY_BUSINESS_BUILDING_PROFILES,CITY_BUSINESS_OBSERVED_HEIGHTS} from './cityBusinessProfiles.mjs';
/** Source-frame interpretations from inspected exteriors. No source photo is
 * used as a texture. Metric heights/bay spacing remain estimates where noted. */
const school={site:'education-reference',category:'school',flagCountry:'AL',floor:3.2,window:1.5,photo:null,credit:'Reference only; source imagery not redistributed'};
const book={site:'book-building',category:'mixed-use',floor:3.6,window:2.4,photo:null,color:0xd6d3c7,trim:0xe9e5d8,source:'https://51n4e.com/projects/book-building/',date:'2020 project; inspected 2026-09-12',credit:'51N4E project reference only',features:'Arched facade bays and pale balcony parapets based on the published project. Existing mapped volumes retained; not an as-built survey.',status:'project-informed; OSM site still tagged construction in July 2026',permitSource:'https://azht.gov.al/wp-content/uploads/2025/05/HARTA-E-PLANVENDOSJES-VENDIM-NR-26-DATE-20.11.2024.pdf'};
const mahmut={name:'Xhamia Mahmut Vrapi',style:'mahmut-vrapi',category:'worship',
 site:'mahmut-vrapi',height:6.8,floor:6.8,window:4.2,color:0xe0dcd0,trim:0xafa99a,
 photo:null,date:'2026-03-09',source:'https://panoramax.xyz/#pic=accd055b-ef6b-4f44-9eb9-7ca885ecfe85',
 credit:'IrdiIs, Panoramax CC BY-SA 4.0, visual reference only',
 features:'Pale hall, narrow glazing, dark dome and a single white minaret on the Pjetër Budi approach. Estimated proportions.'};
export const NEIGHBOURHOOD_REFERENCE_PROFILES={
 '473973388':mahmut,
 ...WESTERN_FACADE_PROFILES,
 ...BUSINESS_BUILDING_PROFILES,
 ...CITY_BUSINESS_BUILDING_PROFILES,
 'relation/14761294':{...school,name:'Gjimnazi Sami Frashëri',style:'sami-frasheri',color:0x969581,trim:0xb2af92,source:'https://tirana.al/artikull/gjimnazi-sami-frasheri-eshte-gati-veliaj-eshte-shkolla-e-se-ardhmes-basti-i-atyre-qe-bllokojne-punet-dhe-jane-kunder-progresit-eshte-i-humbur',date:'2023-12 Google Maps photo, Ermal Rama; city reconstruction report 2022',features:'Olive vertical wave fins, dark full-height glazing and pale roof edge. Existing four-level estimate and courtyard retained.'},
 '731114346':{...school,name:'Shkolla Servete Maçi',style:'servete-maci',color:0xc9c8bf,trim:0xe3e1d7,height:10.8,source:'https://studioarch4.com/portfolio_page/servete-maci-school/',date:'Architect gallery inspected 2026-09-12; capture undated',features:'Exposed pale concrete, turquoise and coral ground-floor volumes, tall narrow upper windows and open U-shaped courtyard. Three visible levels; 10.8 m visual estimate replaces one-storey placeholder.'},
 '885643064':{...book,name:'Book Building · kulla',style:'book-arches'},
 '885643065':{...book,name:'Book Building · godina pranë Kullës së Sahatit',style:'book-arches'},
 '885643063':{...book,name:'Book Building · podiumi',style:'book-wing'}
};
export const OBSERVED_HEIGHTS={...BUSINESS_OBSERVED_HEIGHTS,...CITY_BUSINESS_OBSERVED_HEIGHTS,
 '473973388':{height:mahmut.height,source:mahmut.source,basis:'Approximate wall height below the dome, derived from street views. No floor count inferred.'},
 '443994901':{height:6.4,basis:'Two public frontage storeys visible at Big London: ground-floor supermarket, glazed Dhoma Britanike tier. Height estimated; mapped outline and neighbouring residential roofs unchanged.',source:'https://www.google.com/maps/@?api=1&map_action=pano&pano=CIHM0ogKEICAgIDj9oG-UA&heading=10&pitch=8'},
 '1210708943':{height:16,visualLevels:5,basis:'July 2026 Petro Nini street photo shows an older multi-storey apartment frontage where the source footprint was rendered as a one-storey placeholder. Five game storeys follow the local reference and are a visual estimate, not an as-built survey.',source:'https://www.google.com/maps/@?api=1&map_action=pano&pano=yC1zRGP1mKSijlRlHG6hqA&heading=15.49&pitch=14.53'},
 '651919189':{height:22.4,basis:'The dated Vjosa street panorama shows occupied apartment tiers above the raised retail front. A conservative 22.4 m main-shell estimate replaces the 3.2 m fallback; not surveyed and localized roof setbacks are not modeled.',source:'https://www.google.com/maps/@?api=1&map_action=pano&pano=CIHM0ogKEICAgIDjgfSYeQ&heading=171&pitch=31'},
 '415633438':{height:16,basis:'June 2026 street views show ground-floor retail and four main residential tiers. The 16 m main-shell height is an estimate; inset roof enclosures are excluded.',source:'https://www.google.com/maps/@?api=1&map_action=pano&pano=LtAVfSmwniL9-HIX_QxPdA&heading=211&pitch=25'},
 '731114346':{height:10.8,basis:'Three levels visible in Studioarch4 exterior; 3.6 m per level estimated, not surveyed',source:'https://studioarch4.com/portfolio_page/servete-maci-school/'}};

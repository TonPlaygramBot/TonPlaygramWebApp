import {pointInUrbanBounds} from './urbanBounds.mjs';
// Mapped OSM roundabout rings; control phases are game simulation rules.
export const MAPPED_ROUNDABOUTS=[
  {
    "id": "552152848",
    "name": "Rrethrrotullim",
    "x": -3548.8650000000002,
    "z": -1779.4066666666668,
    "radius": 62.23971831645093,
    "source": "https://www.openstreetmap.org/way/552152848"
  },
  {
    "id": "674633068",
    "name": "Sheshi Nënë Tereza",
    "x": 210.0345652173914,
    "z": 1071.0626086956524,
    "radius": 45.07152394943822,
    "source": "https://www.openstreetmap.org/way/674633068"
  },
  {
    "id": "552398391",
    "name": "Rrethrrotullim",
    "x": -3449.8712500000006,
    "z": -1672.7131249999998,
    "radius": 37.688946805769085,
    "source": "https://www.openstreetmap.org/way/552398391"
  },
  {
    "id": "1487265240",
    "name": "Rrethrrotullim",
    "x": 321.0129999999999,
    "z": -2760.111666666667,
    "radius": 30.929238999870574,
    "source": "https://www.openstreetmap.org/way/1487265240"
  },
  {
    "id": "379536376",
    "name": "Bulevardi Migjeni",
    "x": -2982.5521428571424,
    "z": -172.28535714285712,
    "radius": 29.614717945728717,
    "source": "https://www.openstreetmap.org/way/379536376"
  },
  {
    "id": "1207734910",
    "name": "Rrethrrotullim",
    "x": 2608.808125,
    "z": -738.5725,
    "radius": 28.286127956396193,
    "source": "https://www.openstreetmap.org/way/1207734910"
  },
  {
    "id": "1488057747",
    "name": "Rruga Dine Hoxha",
    "x": -885.0043749999999,
    "z": -2729.2603124999996,
    "radius": 26.803946896646938,
    "source": "https://www.openstreetmap.org/way/1488057747"
  },
  {
    "id": "1318786616",
    "name": "Rruga Artan Boriçi",
    "x": 2927.587142857143,
    "z": -2106.559285714285,
    "radius": 23.39480760679941,
    "source": "https://www.openstreetmap.org/way/1318786616"
  },
  {
    "id": "549166142",
    "name": "Sheshi Zogu i Zi",
    "x": -1231.4475,
    "z": -628.9283333333334,
    "radius": 23.112657982754303,
    "source": "https://www.openstreetmap.org/way/549166142"
  },
  {
    "id": "627966163",
    "name": "Rrethrrotullim",
    "x": -2474.6887500000003,
    "z": 660.7675,
    "radius": 20.78222275918777,
    "source": "https://www.openstreetmap.org/way/627966163"
  },
  {
    "id": "358955898",
    "name": "Rrethrrotullim",
    "x": 1787.0979166666666,
    "z": 2206.6266666666666,
    "radius": 19.444082830466968,
    "source": "https://www.openstreetmap.org/way/358955898"
  },
  {
    "id": "1051658894",
    "name": "Rrethrrotullim",
    "x": 2107.7850000000003,
    "z": -2557.0425,
    "radius": 18.916054854276705,
    "source": "https://www.openstreetmap.org/way/1051658894"
  },
  {
    "id": "711969242",
    "name": "Rrethrrotullim",
    "x": -3728.815,
    "z": 233.52277777777778,
    "radius": 18.28848664671746,
    "source": "https://www.openstreetmap.org/way/711969242"
  },
  {
    "id": "431440651",
    "name": "Rruga Karapici",
    "x": -3988.7472727272734,
    "z": -1401.5845454545454,
    "radius": 16.883753377112306,
    "source": "https://www.openstreetmap.org/way/431440651"
  },
  {
    "id": "1305652122",
    "name": "Rrethrrotullim",
    "x": 4932.833684210527,
    "z": 824.6673684210525,
    "radius": 15.98168456550268,
    "source": "https://www.openstreetmap.org/way/1305652122"
  },
  {
    "id": "983585851",
    "name": "Rrethrrotullim",
    "x": 3057.008205128205,
    "z": -4784.54435897436,
    "radius": 15.409766355962107,
    "source": "https://www.openstreetmap.org/way/983585851"
  },
  {
    "id": "627968698",
    "name": "Rrethrrotullim",
    "x": -1028.3913636363638,
    "z": 1132.3018181818184,
    "radius": 15.2666277660496,
    "source": "https://www.openstreetmap.org/way/627968698"
  },
  {
    "id": "317219726",
    "name": "Rrethrrotullim",
    "x": -640.9216666666667,
    "z": 2006.3243333333337,
    "radius": 15.200139743509611,
    "source": "https://www.openstreetmap.org/way/317219726"
  },
  {
    "id": "317219725",
    "name": "Rruga Hiqmet Buzi",
    "x": 250.69428571428574,
    "z": 2559.1507142857145,
    "radius": 14.77406043492103,
    "source": "https://www.openstreetmap.org/way/317219725"
  },
  {
    "id": "562022038",
    "name": "Rrethrrotullim",
    "x": -1646.866111111111,
    "z": 1435.3822222222223,
    "radius": 13.726480412187652,
    "source": "https://www.openstreetmap.org/way/562022038"
  },
  {
    "id": "624433415",
    "name": "Rrethrrotullim",
    "x": 983.9750000000003,
    "z": 1052.174166666667,
    "radius": 13.253473470294026,
    "source": "https://www.openstreetmap.org/way/624433415"
  },
  {
    "id": "551640972",
    "name": "Rrethrrotullim",
    "x": -344.784375,
    "z": 1006.5925000000002,
    "radius": 13.158864422534018,
    "source": "https://www.openstreetmap.org/way/551640972"
  },
  {
    "id": "317221894",
    "name": "Rrethrrotullim",
    "x": 1443.3757692307697,
    "z": 2686.624999999999,
    "radius": 12.858825636331755,
    "source": "https://www.openstreetmap.org/way/317221894"
  },
  {
    "id": "547638636",
    "name": "Rrethrrotullim",
    "x": 2402.2616666666668,
    "z": -1756.9058333333335,
    "radius": 11.620098399133774,
    "source": "https://www.openstreetmap.org/way/547638636"
  },
  {
    "id": "442129503",
    "name": "Rrethrrotullim",
    "x": 375.1013636363636,
    "z": 861.8840909090912,
    "radius": 11.56941188316449,
    "source": "https://www.openstreetmap.org/way/442129503"
  },
  {
    "id": "465286681",
    "name": "Rrethrrotullim",
    "x": 4344.425652173912,
    "z": 3591.3186956521736,
    "radius": 11.46476487540703,
    "source": "https://www.openstreetmap.org/way/465286681"
  },
  {
    "id": "460067675",
    "name": "Rrethrrotullim",
    "x": -1722.5328571428577,
    "z": 2308.930476190477,
    "radius": 11.350947256863547,
    "source": "https://www.openstreetmap.org/way/460067675"
  },
  {
    "id": "696893429",
    "name": "Rruga e Shkodrës",
    "x": -4037.821428571428,
    "z": -2719.1185714285716,
    "radius": 11.325365516468809,
    "source": "https://www.openstreetmap.org/way/696893429"
  },
  {
    "id": "552541524",
    "name": "Rrethrrotullim",
    "x": 4470.5205000000005,
    "z": -456.90400000000017,
    "radius": 10.867042203377888,
    "source": "https://www.openstreetmap.org/way/552541524"
  },
  {
    "id": "173614268",
    "name": "Rrethrrotullim",
    "x": -1727.3795000000002,
    "z": -775.2584999999999,
    "radius": 10.777144450177591,
    "source": "https://www.openstreetmap.org/way/173614268"
  },
  {
    "id": "174802284",
    "name": "Rrethrrotullim",
    "x": 1975.7871428571439,
    "z": 4226.176190476188,
    "radius": 10.770972844131645,
    "source": "https://www.openstreetmap.org/way/174802284"
  },
  {
    "id": "465284436",
    "name": "Rrethrrotullim",
    "x": 4821.029473684212,
    "z": 3585.032631578948,
    "radius": 10.25134917139254,
    "source": "https://www.openstreetmap.org/way/465284436"
  },
  {
    "id": "173184639",
    "name": "Rrethrrotullim",
    "x": -525.8872727272727,
    "z": 1717.1459090909093,
    "radius": 10.235709176963292,
    "source": "https://www.openstreetmap.org/way/173184639"
  }
];

// The source includes six interurban junctions beyond the playable roads.
export const ROUNDABOUTS=MAPPED_ROUNDABOUTS.filter(site=>pointInUrbanBounds(site,site.radius));

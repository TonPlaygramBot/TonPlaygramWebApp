// City courier pickup and delivery points in the current WORLD metre frame.
const stop = (id,name,x,z) => Object.freeze({id,name,x,z});
export const DISPATCH_STOPS = Object.freeze([
  stop('square','Skënderbej',-65.87,96.19),
  stop('rinia','Parku Rinia',-127.81,284.55),
  stop('pyramid','Piramida',98,516.09),
  stop('blloku','Blloku',-214.51,827.03),
  stop('mother','Nënë Tereza',240.93,969.39),
  stop('lana','Lana',85.38,678.17),
  stop('delvina','Delvina',-945.21,965.65),
  stop('pazari','Pazari i Ri',419.12,-282.26),
  stop('tabaket','Ura e Tabakëve',615.72,127.39),
  stop('east','Lana Lindore',812.99,715.82),
  stop('kavaja','Rruga e Kavajës',-670.22,128.47),
  stop('zogu','Zogu I',-98.25,-622.86),
  stop('center','Qendër',7.36,177.09)
]);

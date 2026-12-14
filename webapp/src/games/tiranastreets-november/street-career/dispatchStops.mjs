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
  stop('center','Qendër',7.36,177.09),
  // Street-level game handoffs near the mapped shopping frontages.
  stop('todi','Todi Shkurti',1507.85,425.94),
  stop('petro','Petro Nini Luarasi',796.14,230),
  stop('ali','Ali Demi',1583.98,-192.97),
  stop('xhani','Fatos Xhani',2103.13,-404.6),
  stop('bosko','Don Bosko',-1299.79,-1358.83),
  stop('durres','Rruga e Durrësit',-470.31,-275.17),
  stop('vokshi','Asim Vokshi',-327.75,-918.59),
  stop('komuna','Komuna e Parisit',-776.44,790.5),
  stop('medar','Medar Shtylla',-1043.61,1323.65),
  stop('kristo','Kristo Luarasi',-535.16,1713.47),
  stop('sami','Sami Frashëri',-366.78,1021.5),
  stop('myslym','Myslym Shyri',-727.65,331.97),
  stop('kavajaW','Kavaja · perëndim',-1363.44,268.81),
  stop('agon','Agon Caffe',-1111.21,-850.1)
]);

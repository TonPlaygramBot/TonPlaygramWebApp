// One player charge still lasts 3.6 seconds. A crowd answer retains its
// original six beats and wind-up, independent of the faster player clock.
export const novaPulses = 24;
export const pulseInterval = .15;
export const chorusPulses = 6;
export const chorusInterval = .18;
// The answering sound and second layer of both double bursts coincide.
export const novaAnswer = .092;
export const novaSkyHeight = 6;

// A pulse keeps its own shape through release, impact and playback. Global
// contact IDs may interleave with other actors and must not choose the show.
// Lift is half the vertical acceleration, solved back to the live aim point.
const flights = [
  {shape:'peony',   speed:20,   lift:0,   wake:.108, width:.116},
  {shape:'rings',   speed:22,   lift:.64, wake:.092, width:.084},
  {shape:'willow',  speed:19.5, lift:1.8, wake:.156, width:.13},
  {shape:'star',    speed:21.5, lift:0,   wake:.126, width:.068},
  {shape:'fan',     speed:20.5, lift:1.1, wake:.119, width:.093},
  {shape:'palm',    speed:21,   lift:1.5, wake:.148, width:.113}
];
const colours = [0xff284f,0x24dfff,0xffb127,0xb750ff,0x2cff9f,0xff641c,0xff4cc6,0x567bff];

export const novaFlight = beat => flights[beat % flights.length];
export const novaColour = beat => colours[beat % colours.length];

// Original cosmetic panels for Racing Royal concept cards 01 and 02.
// Metres; +Z forward. Chassis, contact patches and driver stay on the common rig.
export function buildRazorIon(id, k) {
  if (id === 'razor-01') {
    const carbon = k.m('Razor satin carbon', 0x20242a, .17, .55);
    const edge = k.m('Razor tumbled alloy', 0x697078, .68, .42);
    const red = k.m('Razor red pinstripe', 0xad1822, .24, .39);
    k.loft('Razor undertray', [[-.56,.39,.13,.17],[.44,.49,.13,.18],[1.17,.55,.12,.16],[1.29,.50,.12,.14]], carbon);
    for (const s of [-1,1]) {
      // Exposed central gap and tapering paired nose blades, not painted stripes.
      k.loft('Split tapered nose blade', [[.38,.17,.18,.33,s*.23],[.66,.16,.155,.29,s*.25],[1.04,.105,.13,.217,s*.20],[1.29,.055,.12,.16,s*.10]], carbon);
      k.loft('Sweep-out corner splitter', [[.88,.10,.12,.17,s*.40],[1.12,.125,.12,.16,s*.43],[1.27,.095,.12,.145,s*.41]], carbon);
      k.path('Razor blade red edge', [[s*.52,.163,.91],[s*.53,.146,1.13],[s*.435,.137,1.27],[s*.12,.152,1.285],[s*.07,.171,1.14]], .009, red);
      k.loft('Exposed side sill skin', [[-.52,.085,.15,.20,s*.47],[-.04,.075,.145,.205,s*.47],[.50,.059,.15,.20,s*.46]], carbon);
      k.tube('Nose tie-in strut',[s*.34,.29,.385],[s*.44,.18,1.0],.016,edge);
      if (!k.low) {
        for (const z of [.58,.78,1.05]) k.box('Flush blade fastener',[s*.31,.20,z],[.017,.014,.017],edge);
      }
    }
    return;
  }
  if (id === 'ion-02') {
    const alloy = k.m('Ion brushed titanium silver', 0xbdc7d0, .62, .39);
    const cyan = k.m('Ion icy blue trim', 0x32aebe, .31, .33);
    const dark = k.m('Ion charcoal housings', 0x222b32, .24, .59);
    k.loft('Ion raised central cowl', [[.29,.11,.31,.52],[.57,.13,.23,.43],[.95,.17,.15,.33],[1.28,.16,.13,.22]], alloy);
    for (const s of [-1,1]) {
      k.loft('Silver side intake shoulder', [[.50,.085,.15,.29,s*.31],[.81,.102,.137,.31,s*.42],[1.07,.121,.129,.27,s*.43],[1.24,.138,.126,.211,s*.43]], alloy);
      k.loft('Dark horizontal intake throat', [[1.14,.062,.145,.182,s*.42],[1.25,.076,.14,.176,s*.42],[1.276,.056,.14,.167,s*.42]], dark);
      k.loft('Blue aerodynamic lower lip', [[.97,.115,.115,.132,s*.45],[1.17,.154,.115,.133,s*.44],[1.296,.121,.115,.132,s*.42]], cyan);
      k.loft('Ion side pod cover', [[-.53,.10,.172,.285,s*.43],[.04,.101,.163,.263,s*.47],[.52,.072,.15,.22,s*.42]], alloy);
      k.loft('Rear radiator pod', [[-1.255,.103,.337,.56,s*.465],[-1.1,.124,.30,.654,s*.48],[-.67,.125,.325,.675,s*.49],[-.50,.103,.36,.576,s*.48]], dark);
      const count = k.low ? 3 : 6;
      for (let i=0;i<count;i++) {
        const xx=s*(.39+i*.164/(count-1));
        k.loft('Longitudinal radiator fin', [[-1.17,.006,.568,.625,xx],[-1.06,.006,.632,.686,xx],[-.69,.006,.645,.714,xx],[-.57,.006,.579,.637,xx]], alloy);
      }
      for(const dy of [-.026,.018]) k.box('Cyan charge indicator',[s*.48,.486+dy,-.492],[.071,.013,.017],cyan);
    }
  }
}

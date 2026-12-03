/* Live operations replay: scenarios.
 *
 * Source: tools/mtr-drilltech-live/, copied into ./mtr-drilltech/ by
 * tools/build-mtr-drilltech.mjs.
 *
 * All scenarios are ILLUSTRATIVE. They were written for familiarisation and
 * are not recorded well data, not any operator's data set and not an operating
 * procedure. Depths, pressures, formations and the "scenario crew" actions are
 * authored to be internally consistent; treat every number and every decision
 * rationale as an engineering review item before using it for training credit.
 *
 * Units: metres, hours, l/min, bar, sg, tonnes.
 */

const lerp = (a, b, k) => a + (b - a) * k;

/** Smooth, repeatable noise in -1..1 so the replay is the same on every run. */
export function noise(x) {
  const i = Math.floor(x), f = x - i;
  const h = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  return lerp(h(i), h(i + 1), f * f * (3 - 2 * f));
}

const f0 = (v) => Math.round(v).toLocaleString('en-US');
const f1 = (v) => v.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const FOOTNOTE = 'Familiarisation only. Site procedures and the well-control authority on location govern.';

/* ------------------------------------------------------------------ */
/* Jack-up: drilling the 17 1/2" and 12 1/4" sections of one well      */
/* ------------------------------------------------------------------ */

function drillingChannels(c, o) {
  const type = c.op.type, sec = c.op.sec;
  const n1 = noise(c.t * 9), n2 = noise(c.t * 23 + 40), dn = noise(c.bit / 6);
  const mw = o.mw ?? c.mw;
  const buoy = 1 - mw / 7.85;
  const stringW = c.bit * 0.040 * buoy;
  let rop = 0, wob = 0, rpm = 0, flow = 0, torque = 0, hook = 40, gas = 0.05;

  if (type === 'drill') {
    rop = Math.abs(c.rate) * (1 + 0.16 * dn);
    wob = sec.wob * (1 + 0.12 * n1); rpm = sec.rpm + 4 * n2; flow = sec.flow * (1 + 0.006 * n2);
    torque = 5 + c.bit / 190 + wob * 0.45 + 1.2 * n1; hook = 40 + stringW - wob; gas = 0.45 + 0.18 * n2;
  } else if (type === 'ream') {
    rpm = 90 + 4 * n2; flow = sec.flow * 0.85; torque = 9 + c.bit / 200 + 2.5 * n1; wob = 1.2 + n1;
    hook = 40 + stringW + 3 * n1; gas = 0.4;
  } else if (type === 'circ') {
    rpm = 70 + 5 * n2; flow = sec.flow; torque = 4 + c.bit / 260 + n1; hook = 40 + stringW; gas = 0.5 + 0.15 * n1;
  } else if (type === 'trip') {
    hook = 40 + stringW * (c.rate < 0 ? 1.08 : 0.93) + 1.5 * n1;
  } else if (type === 'casing') {
    hook = 40 + c.bit * 0.101 * buoy * 0.95 + 2 * n1;
  } else if (type === 'cement') {
    flow = 900; hook = 40 + c.bit * 0.101 * buoy;
  } else if (type === 'flowcheck' || type === 'shutin' || type === 'kill') {
    hook = 40 + stringW; if (type === 'kill') flow = 900;
  } else {
    hook = c.bit > 50 ? 40 + stringW : 40;
  }

  rop = o.rop ?? rop; wob = o.wob ?? wob; rpm = o.rpm ?? rpm; flow = o.flow ?? flow;
  torque = o.torque ?? torque; hook = o.hook ?? hook; gas = o.gas ?? gas;
  let spp = flow ? sec.spp * Math.pow(flow / sec.flow, 1.8) * (0.82 + 0.18 * c.bit / sec.dRef) + 1.5 * n1 : 0;
  spp = o.spp ?? spp;
  const pumps = flow ? Math.max(1, Math.ceil(flow / 1400)) : 0;
  const spm = flow ? flow / pumps / 22.2 : 0;
  const gain = o.gain ?? 0, choke = o.choke ?? 0;
  const flowOut = Math.max(0, (flow ? flow * (1 + 0.004 * n1) : 0) + (o.dOut ?? 0));
  const shut = type === 'shutin' || type === 'kill';
  return {
    rop, wob, rpm, torque, hook, flow, spp, pumps, spm,
    spm1: pumps >= 1 ? spm : 0, spm2: pumps >= 2 ? spm : 0, spm3: pumps >= 3 ? spm : 0,
    mw, ecd: mw + (flow ? 0.02 + 0.025 * flow / sec.flow : 0),
    flowOut, pit: 612 + 3 * noise(c.t / 7) + gain, gain, gas: Math.max(0, gas), choke,
    bop: shut ? `Shut in · casing ${f0(choke)} bar` : 'Open',
  };
}

const S17 = { name: '17 1/2"', flow: 4000, rpm: 130, wob: 11, spp: 185, dRef: 1100 };
const S12 = { name: '12 1/4"', flow: 2800, rpm: 140, wob: 13, spp: 210, dRef: 2200 };

const JACKUP = {
  id: 'jackup',
  kind: 'drilling',
  title: 'Live drilling',
  name: 'Illustrative well · 17 1/2" and 12 1/4" sections',
  note: 'Illustrative training scenario. Not recorded well data and not an operating procedure.',
  hours: 216,
  mw0: 1.18,
  hole0: 610,
  holeTypes: ['drill'],
  depthName: 'Bit', holeName: 'Hole',
  well: {
    xz: [0, -38], floorY: 28.5, seabedY: -24, seabedMD: 118, td: 2790, bottom: 2520, scale: 10,
    kop: 1000, build: 2.5 / 30, maxInc: 40,
    block: [-46, 128], blockDepth: 74, cut: 1.9,
    holeR: 0.85, stringR: 0.3, markerName: 'Bit',
    casings: [
      { name: '30" conductor', shoe: 205, at: -1, r: 1.7 },
      { name: '20" casing', shoe: 610, at: -1, r: 1.45 },
      { name: '13 3/8" casing', shoe: 1555, at: 81, r: 1.15, run: true },
    ],
  },
  // Tops in metres true vertical depth below the rig floor. Names are neutral
  // on purpose: this is not a real field.
  formations: [
    { top: 118, name: 'Unit A', lith: 'Soft clay', color: '#bfae8d', gr: 55, res: 0.9 },
    { top: 430, name: 'Unit B', lith: 'Claystone', color: '#93a08a', gr: 88, res: 1.3 },
    { top: 880, name: 'Unit C', lith: 'Sandstone', color: '#e3cb7c', gr: 34, res: 0.7 },
    { top: 1020, name: 'Unit D', lith: 'Silty claystone', color: '#a6a98f', gr: 92, res: 1.7 },
    { top: 1420, name: 'Unit E', lith: 'Shale', color: '#70818a', gr: 118, res: 2.3 },
    { top: 1860, name: 'Unit F', lith: 'Sandstone, gas-bearing', color: '#f0da8e', gr: 38, res: 22 },
    { top: 2020, name: 'Unit G', lith: 'Shale', color: '#66757e', gr: 122, res: 2.6 },
    { top: 2300, name: 'Unit H', lith: 'Fractured limestone', color: '#a2bacb', gr: 22, res: 60 },
    { top: 2400, name: 'Unit I', lith: 'Marl', color: '#a99e90', gr: 70, res: 4 },
  ],
  ops: [
    { h: 2.5, type: 'drill', sec: S17, d: [610, 613], text: 'Drilled out the 20" shoe track and 3 m of new formation to 613 m.' },
    { h: 1.5, type: 'test', sec: S17, text: 'Circulated hole clean. Formation integrity test to 1.45 sg equivalent mud weight: held.' },
    { h: 8.8, type: 'drill', sec: S17, d: [613, 874], text: 'Drilling 17 1/2" hole from 613 m with 4,000 l/min, 130 rpm and 1.18 sg mud.' },
    { h: 0.2, type: 'drill', sec: S17, d: [874, 880], set: { rop: [30, 40, 48] }, text: 'Drilling 17 1/2" hole from 613 m with 4,000 l/min, 130 rpm and 1.18 sg mud.' },
    { h: 0.5, type: 'flowcheck', sec: S17, text: 'Drilling break at 880 m. Picked up off bottom, stopped the pumps and flow checked for 15 minutes. Well static.' },
    { h: 4, type: 'drill', sec: S17, d: [880, 1020], text: 'Drilling 17 1/2" hole through sandstone from 880 m to 1,020 m. Kick-off point at 1,000 m.' },
    { h: 13, type: 'drill', sec: S17, d: [1020, 1275], text: 'Drilling 17 1/2" hole and building angle at 2.5° per 30 m.' },
    { h: 3, type: 'drill', sec: S17, d: [1275, 1330], set: { torque: [17, 20, 24] }, text: 'Drilling 17 1/2" hole and building angle at 2.5° per 30 m.' },
    { h: 2.5, type: 'circ', sec: S17, text: 'Stopped drilling at 1,330 m. Circulated bottoms-up twice with rotation and reciprocation. Cuttings at the shakers increased, then cleaned up. Torque back on trend.' },
    { h: 13, type: 'drill', sec: S17, d: [1330, 1560], text: 'Drilling 17 1/2" hole from 1,330 m to section depth at 1,560 m.' },
    { h: 3, type: 'circ', sec: S17, text: 'Circulated hole clean at 1,560 m. Survey: 40° inclination. Flow check: static.' },
    { h: 0.9, type: 'trip', sec: S17, d: [1560, 1395], text: 'Pulling out of hole from 1,560 m.' },
    { h: 0.1, type: 'trip', sec: S17, d: [1395, 1380], set: { hook: [95, 104, 120] }, text: 'Pulling out of hole from 1,560 m.' },
    { h: 2.5, type: 'ream', sec: S17, d: [1408, 1340], text: 'Overpull at 1,380 m. Ran back one stand, established circulation and rotation, worked up through 1,400–1,340 m. Tight spot cleared.' },
    { h: 5.5, type: 'trip', sec: S17, d: [1340, 0], text: 'Pulled out of hole to surface. Laid out the 17 1/2" bottom hole assembly.' },
    { h: 4, type: 'rigup', sec: S17, text: 'Rigged up to run 13 3/8" casing.' },
    { h: 8.9, type: 'casing', sec: S17, d: [0, 990], text: 'Running 13 3/8" casing.' },
    { h: 0.1, type: 'casing', sec: S17, d: [990, 1000], set: { gain: [0, -1.8] }, text: 'Running 13 3/8" casing.' },
    { h: 7, type: 'casing', sec: S17, d: [1000, 1555], set: { gain: [-1.8, -1.9] }, text: 'Returns short while running casing. Slowed the running speed, filled the casing and broke circulation in stages. Ran 13 3/8" casing to 1,555 m; returns back to calculated.' },
    { h: 3, type: 'circ', sec: S17, set: { flow: 1500, rpm: 0, torque: 0, hook: 175 }, text: 'Circulated 1.5 times the casing volume at 1,500 l/min.' },
    { h: 3.9, type: 'cement', sec: S17, set: { spp: [35, 60, 85, 110], hook: 175 }, text: 'Cementing 13 3/8" casing. Displacing the plug.' },
    { h: 0.1, type: 'cement', sec: S17, set: { flow: 0, spp: [110, 0], gain: [0, 1.2], hook: 175 }, text: 'Bumped the plug at the calculated volume. Bleeding off to check the floats.' },
    { h: 12, type: 'wait', sec: S17, set: { spp: 62, hook: 175 }, text: 'Floats not holding. Pumped back the returned volume and held pressure on the casing. Waiting on cement.' },
    { h: 8, type: 'rigup', sec: S12, d: [0, 0], mw: 1.32, text: 'Installed the wellhead. Pressure tested the BOP and the 13 3/8" casing.' },
    { h: 6, type: 'trip', sec: S12, d: [0, 1520], text: 'Running in hole with the 12 1/4" bottom hole assembly.' },
    { h: 3, type: 'drill', sec: S12, d: [1520, 1563], text: 'Drilled out the shoe track, cement and 3 m of new formation. Leak-off test 1.62 sg. Displaced the well to 1.32 sg mud.' },
    { h: 25.6, type: 'drill', sec: S12, d: [1563, 2092], text: 'Drilling 12 1/4" hole at 40° with 2,800 l/min, 140 rpm and 1.32 sg mud.' },
    { h: 0.4, type: 'drill', sec: S12, d: [2092, 2100], set: { gain: [0, 0.4, 1.5], dOut: [0, 60, 160], gas: [0.6, 1.4, 2.8], rop: [21, 27, 31] }, text: 'Drilling 12 1/4" hole at 40° with 2,800 l/min, 140 rpm and 1.32 sg mud.' },
    { h: 0.5, type: 'shutin', sec: S12, set: { gain: [1.5, 1.9, 1.9], spp: [0, 16, 18], choke: [0, 21, 24], gas: 2.8 }, text: 'Positive kick indicators at 2,100 m. Picked up, stopped the pumps, flow check: well flowing. Shut in. Drill pipe 18 bar, casing 24 bar, gain 1.9 m³.' },
    { h: 8.5, type: 'kill', sec: S12, mw: 1.42, set: { mw: [1.32, 1.32, 1.37, 1.42, 1.42], spp: [50, 49, 46, 38, 33], choke: [24, 33, 38, 12, 0], gain: [1.9, 2.6, 0.6, 0, 0], gas: [2.8, 9, 26, 4, 0.8] }, text: 'Circulated the influx out through the choke, then displaced the well to 1.42 sg kill mud. Flow check: static. Opened the well.' },
    { h: 21.6, type: 'drill', sec: S12, d: [2100, 2631], text: 'Drilling 12 1/4" hole from 2,100 m with 2,800 l/min and 1.42 sg mud.' },
    { h: 0.4, type: 'drill', sec: S12, d: [2631, 2640], set: { gain: [0, -1.2, -3.5], dOut: [0, -250, -450] }, text: 'Drilling 12 1/4" hole from 2,100 m with 2,800 l/min and 1.42 sg mud.' },
    { h: 3, type: 'circ', sec: S12, set: { flow: [2000, 1400, 1400], gain: [-3.5, -11, -13], dOut: [-300, -60, -15] }, text: 'Losses at 2,640 m. Reduced the pump rate, pumped a 12 m³ lost-circulation pill and let it soak. Loss rate down to under 1 m³/h.' },
    { h: 9, type: 'drill', sec: S12, d: [2640, 2790], set: { flow: 2400, dOut: -12 }, text: 'Drilling 12 1/4" hole at a reduced 2,400 l/min from 2,640 m to section depth at 2,790 m.' },
    { h: 4, type: 'circ', sec: S12, set: { flow: 2400 }, text: 'Circulated hole clean at 2,790 m, twice bottoms-up. Flow check: static.' },
    { h: 1, type: 'trip', sec: S12, d: [2790, 2640], set: { gain: [0, 0.3, 0.8] }, text: 'Pulling out of hole from 2,790 m.' },
    { h: 1, type: 'trip', sec: S12, d: [2640, 2790], set: { gain: 0.8 }, text: 'Hole fill short by 0.8 m³. Stopped, flow check static, running back to bottom.' },
    { h: 3, type: 'circ', sec: S12, set: { flow: 2400, gas: [0.6, 4.2, 1.1, 0.5], gain: [0.8, 0.5, 0, 0] }, text: 'Circulated bottoms-up at 2,790 m. Trip gas peaked at 4.2 %. Flow check: static.' },
    { h: 12, type: 'trip', sec: S12, d: [2790, 0], text: 'Pulled out of hole at a lower pulling speed with correct hole fill.' },
    { h: 9, type: 'rigup', sec: S12, text: 'Laid out the bottom hole assembly. Rigging up to run 9 5/8" casing. End of replay.' },
  ],
  decisions: [
    {
      at: 13, title: 'Drilling break at 880 m',
      situation: [
        'ROP rose from about 30 to 48 m/h over the last 6 m with no change in weight on bit or rpm.',
        'The prognosis shows a sandstone near this depth.',
        'Flow out and pit volume are steady so far. Mud weight 1.18 sg.',
      ],
      options: ['Keep drilling and watch the pit volume', 'Pick up off bottom, stop the pumps and flow check', 'Raise the mud weight before drilling on'],
      correct: 1,
      crew: 'Picked up off bottom, stopped the pumps and flow checked for 15 minutes. The well was static and drilling resumed.',
      why: 'A sudden rise in penetration rate can mean the bit has entered a more permeable formation, one of the early warning signs of a possible influx. A flow check costs minutes and confirms the well is stable before more of that formation is exposed.',
    },
    {
      at: 33.5, title: 'Rising torque in the build section, 1,330 m',
      situation: [
        'Inclination is now about 27°. Torque has climbed from 17 to 24 kN·m in three hours at constant parameters.',
        'Cuttings volume at the shakers has dropped although ROP is unchanged.',
        'Pick-up weight on the last connection was above the trend.',
      ],
      options: ['Stop drilling, circulate bottoms-up with rotation and reciprocation, then continue', 'Carry on drilling at lower weight on bit', 'Pull out of hole straight away without circulating'],
      correct: 0,
      crew: 'Stopped drilling and circulated bottoms-up twice with rotation and reciprocation. Cuttings came over the shakers and torque returned to trend.',
      why: 'Fewer cuttings at surface with rising torque and drag points to a cuttings bed building in the inclined hole. Circulating with pipe rotation lifts the bed before it packs off around the string. Drilling on adds more cuttings, and pulling into a bed without cleaning it risks stuck pipe.',
    },
    {
      at: 53, title: '25 t overpull while pulling out, bit at 1,380 m',
      situation: [
        'Pulling out of hole after section depth. Hookload jumped 25 t above the normal pick-up weight.',
        'The tight spot is in the build section where torque rose earlier.',
        'The string is still free to move down.',
      ],
      options: ['Pull harder, up to the overpull limit', 'Fire the jar upwards immediately', 'Run back down a stand, start circulation and rotation, then work up through the tight spot'],
      correct: 2,
      crew: 'Ran back one stand, established circulation and rotation and worked up through the interval. The tight spot cleared.',
      why: 'While the string can still move down it is not stuck. Going down, establishing circulation and rotation and then working up slowly cleans the restriction. Pulling harder into it is how a tight spot becomes stuck pipe.',
    },
    {
      at: 74, title: 'Returns falling while running 13 3/8" casing',
      situation: [
        'Casing shoe at 1,000 m, running one joint every three minutes.',
        'The trip tank shows 1.8 m³ less returned than the steel displacement over the last ten joints.',
        'The open hole below the 20" shoe includes the sandstone drilled at 880–1,020 m.',
      ],
      options: ['Slow the running speed, fill the casing and break circulation in stages, and keep monitoring', 'Keep running at the same speed; the hole will heal', 'Pull the casing back to the shoe'],
      correct: 0,
      crew: 'Slowed the running speed, filled the casing and broke circulation in stages. Returns came back to the calculated volume.',
      why: 'Large casing acts like a piston. Running it fast raises the pressure below the shoe (surge) and can push mud into a weak formation. Slowing down and breaking circulation gently lowers that pressure while the volumes are watched.',
    },
    {
      at: 88, title: 'Floats do not hold after bumping the plug',
      situation: [
        'Cement displaced and the plug bumped at the calculated volume.',
        'On bleeding off, 1.2 m³ more than expected flowed back and the flow is not stopping.',
        'The cement outside the casing is still liquid.',
      ],
      options: ['Leave the casing open and wait for the flow to stop', 'Start nippling down the BOP to save time', 'Pump the returned volume back, hold pressure on the casing and wait on cement'],
      correct: 2,
      crew: 'Pumped the returned volume back, held pressure on the casing and waited on cement.',
      why: 'If the float valves leak, the heavier cement in the annulus U-tubes back into the casing. Pumping the volume back and holding pressure keeps the cement where it was placed until it sets. Barriers are not removed while that is uncertain.',
    },
    {
      at: 143, title: 'Pit gain while drilling at 2,100 m',
      situation: [
        'Pit volume is up 1.5 m³ in 20 minutes with no transfers in progress.',
        'Flow out is about 160 l/min above flow in. Total gas has risen from 0.6 to 2.8 %.',
        'ROP increased on entering a sandstone at about 2,030 m. Mud weight 1.32 sg.',
      ],
      options: ['Increase the pump rate to circulate the gas out faster', 'Stop rotating, pick up, stop the pumps and flow check; shut in if the well flows', 'Keep drilling and ask the mud engineer to check the pits'],
      correct: 1,
      crew: 'Picked up, stopped the pumps and flow checked. The well was flowing, so it was shut in. Drill pipe pressure 18 bar, casing pressure 24 bar, total gain 1.9 m³.',
      why: 'A pit gain with more flow out than in is a positive kick indicator. The priority is to stop the influx growing: confirm with a flow check and shut in. A smaller influx means lower pressures during the kill.',
    },
    {
      at: 143.5, title: 'Kill mud weight',
      situation: [
        'Well shut in and pressures stabilised: drill pipe 18 bar, casing 24 bar.',
        'Bit at 2,100 m measured depth, 1,917 m true vertical depth.',
        'Mud weight in the hole 1.32 sg. A 1.00 sg fluid gives 0.0981 bar per metre.',
      ],
      question: 'Which mud weight balances the formation?',
      options: ['1.36 sg', '1.42 sg', '1.50 sg'],
      correct: 1,
      crew: 'Calculated 1.42 sg. Circulated the influx out through the choke, then displaced the well to 1.42 sg kill mud. Flow check: static.',
      why: 'Kill mud weight = current mud weight + shut-in drill pipe pressure ÷ (0.0981 × true vertical depth) = 1.32 + 18 ÷ (0.0981 × 1,917) = 1.416, rounded up to 1.42 sg. True vertical depth is used, not measured depth, and the drill pipe pressure, because the drill pipe holds clean mud of known weight.',
    },
    {
      at: 174, title: 'Losses in limestone at 2,640 m',
      situation: [
        'Flow out dropped about 450 l/min below flow in on entering a limestone.',
        'Pit volume is down 3.5 m³ in 25 minutes. Mud weight is 1.42 sg after the kill.',
        'The gas sandstone at 2,030–2,235 m is open above the loss zone.',
      ],
      options: ['Reduce the pump rate, pump a lost-circulation pill and measure the loss rate before going on', 'Drill ahead quickly to get through the loss zone', 'Raise the mud weight to stabilise the hole'],
      correct: 0,
      crew: 'Reduced the pump rate, pumped a lost-circulation pill and let it soak. The loss rate fell to under 1 m³/h and drilling continued at a reduced flow rate.',
      why: 'Losses lower the mud level, and with a gas zone open above, a falling mud column can turn into a kick. Reducing the circulating pressure and sealing the loss zone come first. More mud weight would raise the pressure on the weak formation and make the losses worse.',
    },
    {
      at: 191, title: 'Hole not taking the right fill on the trip out',
      situation: [
        'Five stands pulled from section depth. The hole has taken 0.8 m³ less mud than the steel volume removed.',
        'The flow check before pulling was static.',
        'The bit and stabilisers are close to hole size in the 12 1/4" hole.',
      ],
      options: ['Pump a heavy slug and keep pulling', 'Stop, flow check, run back to bottom and circulate bottoms-up', 'Keep pulling; the trip tank will catch up'],
      correct: 1,
      crew: 'Stopped and flow checked, ran back to bottom and circulated bottoms-up. Trip gas peaked at 4.2 %. The trip out continued at a lower pulling speed with correct fill.',
      why: 'If the hole takes less mud than the steel removed, formation fluid has been swabbed in. The safest place to deal with it is on bottom, where it can be circulated out, rather than pulling further and lowering the pressure on the well again.',
    },
  ],
  panels: [
    { title: 'Drilling', rows: [['rop', 'Rate of penetration', 'm/h', 1], ['wob', 'Weight on bit', 't', 1], ['rpm', 'Rotation', 'rpm', 0], ['torque', 'Torque', 'kN·m', 1], ['hook', 'Hookload', 't', 0], ['block', 'Block height', 'm', 1]] },
    { title: 'Pumping', rows: [['flow', 'Flow in', 'l/min', 0], ['spp', 'Standpipe pressure', 'bar', 0], ['spm1', 'Mud pump 1', 'spm', 0], ['spm2', 'Mud pump 2', 'spm', 0], ['spm3', 'Mud pump 3', 'spm', 0], ['mw', 'Mud weight in', 'sg', 2], ['ecd', 'Downhole ECD', 'sg', 2]] },
    { title: 'Returns', rows: [['flowOut', 'Flow out', 'l/min', 0], ['pit', 'Pit volume', 'm³', 1], ['gain', 'Gain / loss', 'm³', 1, 'signed'], ['gas', 'Total gas', '%', 2], ['choke', 'Casing pressure', 'bar', 0]] },
  ],
  labels: [
    { part: 'travelling', name: 'Travelling block', pri: 1, at: 'mid', text: (s) => `${f0(s.hook)} t hookload` },
    { part: 'top-drive', name: 'Top drive', pri: 1, at: 'mid', side: 1, text: (s) => `${f0(s.rpm)} rpm · ${f1(s.torque)} kN·m` },
    { part: 'drill-floor', name: 'Drill floor', pri: 2, side: -1, text: (s) => `ROP ${f1(s.rop)} · WOB ${f1(s.wob)} t` },
    { part: 'mud-pumps', name: 'Mud pumps', pri: 2, text: (s) => (s.pumps ? `${s.pumps} × ${f0(s.spm)} spm · ${f0(s.spp)} bar` : 'Stopped') },
    { part: 'mud-tanks', name: 'Mud pits', pri: 3, text: (s) => `${f1(s.pit)} m³` },
    { part: 'shakers', name: 'Shale shakers', pri: 3, text: (s) => `out ${f0(s.flowOut)} l/min · gas ${f1(s.gas)} %` },
    { part: 'bop', name: 'BOP', pri: 2, at: 'mid', side: -1, text: (s) => s.bop },
  ],
  kindNames: { drill: 'Drilling', ream: 'Reaming', circ: 'Circulating', trip: 'Tripping', casing: 'Running casing', cement: 'Cementing', flowcheck: 'Flow check', shutin: 'Well shut in', kill: 'Well control', wait: 'Waiting on cement', rigup: 'Rig-up', test: 'Testing' },
  kindGroup: { drill: 'a', ream: 'a', circ: 'b', trip: 'c', casing: 'd', cement: 'd', flowcheck: 'e', shutin: 'e', kill: 'e', wait: 'f', rigup: 'f', test: 'f' },
  legend: [['a', 'Drilling'], ['b', 'Circulating'], ['c', 'Tripping'], ['d', 'Casing and cement'], ['e', 'Well control'], ['f', 'Other']],
  footnote: FOOTNOTE,
  channels: drillingChannels,
};

/* ------------------------------------------------------------------ */
/* Hydraulic workover unit: sand clean-out on a live well              */
/* ------------------------------------------------------------------ */

const PIPE_KG_M = 9.67;          // 2 7/8" workstring, nominal
const PIPE_AREA_M2 = 0.004185;   // 73.0 mm outside diameter

function workoverChannels(c, o) {
  const type = c.op.type;
  const n1 = noise(c.t * 11), n2 = noise(c.t * 29 + 13);
  const whp = o.whp ?? 140 + 0.6 * noise(c.t / 3);
  const pForce = whp * 1e5 * PIPE_AREA_M2 / 9806.65;
  const weight = c.bit * PIPE_KG_M / 1000;
  const moving = Math.abs(c.rate) > 0.01;
  const inWell = c.bit > 5;
  const fric = moving ? (c.rate > 0 ? -0.9 : 0.9) : 0;
  const net = inWell ? o.net ?? weight - pForce + fric + 0.15 * n1 : 0;
  const circulating = type === 'wash' || type === 'circ';
  const pump = o.pump ?? (circulating ? 320 + 3 * n2 : 0);
  const pumpP = o.pumpP ?? (pump ? 150 + c.bit * 0.013 + 2 * n1 : 0);
  const returns = o.returns ?? (pump ? pump * (1 + 0.006 * n1) : 0);
  const solids = o.solids ?? (type === 'wash' ? 3.2 + 1.4 * n2 : type === 'circ' ? 0.6 + 0.3 * n2 : 0);
  return {
    net, whp, pForce: inWell ? pForce : 0, weight,
    speed: Math.abs(c.rate) / 60,
    pipeState: !inWell ? 'Out of well' : net < 0 ? 'Pipe-light' : 'Pipe-heavy',
    hpu: o.hpu ?? (moving ? 95 + Math.abs(net) * 6.5 + 4 * n2 : 14),
    pump, pumpP, fluid: 1.03, returns, tank: 38 + 0.8 * noise(c.t / 5) + (o.tank ?? 0), solids: Math.max(0, solids),
    stack: o.stack ?? (!inWell ? 'Closed in' : moving ? 'Stripping' : 'Pipe rams closed'),
  };
}

const HWU = {
  id: 'hwu',
  kind: 'workover',
  title: 'Live workover',
  short: 'Sand clean-out',
  name: 'Illustrative live-well sand clean-out · 2 7/8" workstring',
  note: 'Illustrative training scenario. Not recorded well data and not an operating procedure.',
  hours: 96,
  mw0: 1.03,
  hole0: 2140,
  holeTypes: ['wash'],
  depthName: 'String end', holeName: 'Sand top',
  well: {
    xz: [0, 0], floorY: 8, seabedY: -4, seabedMD: 40, td: 2315, bottom: 2380, scale: 10,
    kop: 1e9, build: 0, maxInc: 0,
    block: [-52, 52], blockDepth: 60, cut: 2.1,
    holeR: 0, stringR: 0.24, markerName: 'String end',
    casings: [
      { name: '13 3/8" surface casing', shoe: 620, at: -1, r: 1.75 },
      { name: '9 5/8" casing', shoe: 1790, at: -1, r: 1.4 },
      { name: '7" production casing', shoe: 2330, at: -1, r: 1.05 },
    ],
    fill: { pbtd: 2315, r: 0.9 },
    perfs: [2262, 2288],
  },
  formations: [
    { top: 40, name: 'Unit 1', lith: 'Shallow clay', color: '#bfae8d' },
    { top: 520, name: 'Unit 2', lith: 'Claystone', color: '#93a08a' },
    { top: 1180, name: 'Unit 3', lith: 'Siltstone', color: '#a9a88c' },
    { top: 1760, name: 'Unit 4', lith: 'Shale cap rock', color: '#6c7c85' },
    { top: 2240, name: 'Unit 5', lith: 'Reservoir sandstone, gas', color: '#f0da8e' },
    { top: 2300, name: 'Unit 6', lith: 'Shale', color: '#66757e' },
  ],
  ops: [
    { h: 2.5, type: 'test', d: [0, 0], set: { whp: 140 }, text: 'Function and pressure testing the well-control stack against the closed well.' },
    { h: 3, type: 'test', set: { whp: 140 }, text: 'Stripper rams leaked on test. Bled off, replaced the seals and retested: held for 10 minutes.' },
    { h: 1.5, type: 'rigup', set: { whp: 140 }, text: 'Made up the wash nozzle and dual back-pressure valves. Stabbed in, equalised and opened the well. Wellhead pressure 140 bar.' },
    { h: 12, type: 'run', d: [0, 600], text: 'Snubbing in hole pipe-light with the jack pushing the 2 7/8" workstring against well pressure.' },
    { h: 2, type: 'run', d: [600, 650], text: 'Passing the balance point at reduced speed with the slip sequence holding the pipe both ways.' },
    { h: 11.6, type: 'run', d: [650, 1575], text: 'Stripping in hole pipe-heavy.' },
    { h: 0.4, type: 'run', d: [1575, 1590], set: { whp: [140, 148, 158] }, text: 'Stripping in hole pipe-heavy.' },
    { h: 3, type: 'test', set: { whp: [158, 150, 141], stack: 'Pipe rams closed' }, text: 'Gas past the stripper element. Stopped, closed the pipe rams below it, bled off above and replaced the element. Tested and equalised.' },
    { h: 8, type: 'run', d: [1590, 2130], text: 'Stripping in hole pipe-heavy to above the sand fill.' },
    { h: 2, type: 'circ', d: [2130, 2140], text: 'Rigged up to circulate. Broke circulation at 320 l/min and tagged the top of the sand fill at 2,140 m.' },
    { h: 8.5, type: 'wash', d: [2140, 2201], text: 'Washing down through sand fill at 320 l/min with returns through the surface manifold.' },
    { h: 0.5, type: 'wash', d: [2201, 2205], set: { pumpP: [180, 205, 232], returns: [318, 270, 210], solids: [4, 7, 11], net: [14.6, 12.8, 16.4] }, text: 'Washing down through sand fill at 320 l/min with returns through the surface manifold.' },
    { h: 3, type: 'circ', d: [2185, 2185], set: { pumpP: [215, 186, 178], returns: [280, 318, 320], solids: [9, 3, 0.8] }, text: 'Pump pressure rising with returns falling. Picked up 20 m above the fill and circulated bottoms-up twice. Returns cleaned up; pressure back to 178 bar.' },
    { h: 12, type: 'wash', d: [2205, 2310], text: 'Washing down in stages with a sweep after each joint, to 2,310 m.' },
    { h: 4, type: 'circ', text: 'Circulated at 2,310 m until the returns were clean. Sand clean-out complete: perforations at 2,262–2,288 m uncovered.' },
    { h: 14, type: 'pull', d: [2310, 700], text: 'Stripping out of hole pipe-heavy.' },
    { h: 2, type: 'pull', d: [700, 560], text: 'Stopped above the balance point and brought the snubbing slips into the sequence. Passing the balance point at reduced speed.' },
    { h: 5, type: 'pull', d: [560, 12], text: 'Snubbing out of hole pipe-light with the jack holding the workstring back against well pressure.' },
    { h: 1, type: 'rigup', d: [0, 0], text: 'Bottom hole assembly above the blind rams by tally. Closed the blind rams, bled off above, confirmed zero and laid out the assembly. Well secured. End of replay.' },
  ],
  decisions: [
    {
      at: 2.5, title: 'Pressure test drops on the stripper rams',
      situation: [
        'High-pressure test of the stripper rams before the well is opened.',
        'The test pressure fell by 12 bar in five minutes. The other rams held steady.',
        'The job is already behind plan.',
      ],
      options: ['Accept it; the other rams held', 'Bleed off, find and fix the leak and retest until it holds', 'Raise the test pressure to seat the seal'],
      correct: 1,
      crew: 'Bled off, replaced the ram seals and retested until the pressure held.',
      why: 'On a live well the stack is the barrier between well pressure and the crew in the work basket. A component that does not hold its test is not a proven barrier, whatever the schedule says.',
    },
    {
      at: 7, title: 'First joint into a live well',
      situation: [
        'Wellhead pressure 140 bar. The workstring is 2 7/8" (73 mm outside diameter) with back-pressure valves fitted.',
        'Pressure acting on the pipe cross-section gives an upward force of about 6 t.',
        'One joint of pipe weighs under 0.1 t.',
      ],
      question: 'How must the pipe be held as it enters the well?',
      options: ['By the snubbing slips, which grip against upward movement: the pipe is pipe-light', 'By the heavy slips only, as on a normal trip', 'No slips are needed until the string is heavier'],
      correct: 0,
      crew: 'Ran the first joints pipe-light: the jack pushed the pipe in and the snubbing slips held it against the well pressure.',
      why: 'Well pressure pushes the pipe out with more force than its own weight holds it in. Until enough pipe is in the hole the jack has to push the string down, and inverted slips must stop it being ejected.',
    },
    {
      at: 19, title: 'Approaching the balance point at 600 m',
      situation: [
        'String weight is now almost equal to the pressure force; the weight indicator reads close to zero.',
        'The calculated balance point is about 620 m with the pipe empty.',
        'Above this depth the pipe is pipe-light, below it pipe-heavy.',
      ],
      options: ['Speed up to get through quickly', 'Open the snubbing slips now; the pipe is nearly heavy', 'Slow down and sequence the slips so the pipe is always held against movement both up and down'],
      correct: 2,
      crew: 'Slowed down and ran through the balance point with the pipe held in both directions.',
      why: 'Near the balance point the net force can change direction with a small change in pressure, friction or fluid in the pipe. Keeping the string gripped both ways through the transition removes any chance of it moving unexpectedly.',
    },
    {
      at: 33, title: 'Gas at the work basket',
      situation: [
        'Stripping in at 1,590 m. Gas is leaking past the stripper element.',
        'Wellhead pressure has risen from 140 to 158 bar.',
        'The string is pipe-heavy and held in the slips.',
      ],
      options: ['Stop, close the pipe rams below the stripper, bleed off above them and replace the element', 'Keep running; the leak will seal as the element warms up', 'Pull out of the hole as fast as possible'],
      correct: 0,
      crew: 'Stopped, closed the pipe rams below the stripper, bled off above them and replaced the element before continuing.',
      why: 'A leaking stripper is a failing primary seal. Closing a ram below it puts a tested barrier back in place, so the element can be changed with no pressure above the rams.',
    },
    {
      at: 55, title: 'Pump pressure climbing while washing sand',
      situation: [
        'Washing down at 2,205 m. Pump pressure has gone from 180 to 232 bar at the same pump rate.',
        'Returns have dropped from 320 to about 210 l/min and carry heavy sand.',
        'The string weight is reading erratically.',
      ],
      options: ['Increase the pump rate to push the sand out', 'Pick up above the fill and circulate bottoms-up until the returns clean up', 'Slack off more weight to get through the bridge'],
      correct: 1,
      crew: 'Picked up 20 m above the fill and circulated bottoms-up twice. Returns cleaned up and the pressure came back to normal.',
      why: 'Rising pressure with falling returns shows sand loading the annulus and starting to pack off around the string. Stopping the wash and cleaning the annulus first avoids sticking the workstring in a live well.',
    },
    {
      at: 88, title: 'Pulling out towards the balance point',
      situation: [
        'String end at 700 m, pulling out pipe-heavy on the heavy slips.',
        'Net string weight falls with every joint pulled. The balance point is near 620 m.',
        'Above that depth well pressure will try to push the string out.',
      ],
      options: ['Keep pulling on the heavy slips and change over when the weight reads zero', 'Close the blind rams', 'Stop above the balance point and bring the snubbing slips into the sequence before the pipe goes light'],
      correct: 2,
      crew: 'Stopped above the balance point, brought the snubbing slips into the sequence and passed through at reduced speed.',
      why: 'The changeover has to be made while the pipe is still clearly heavy. Waiting for zero means the first sign of pipe-light could be the string moving upwards with nothing gripping it.',
    },
    {
      at: 95, title: 'Bottom hole assembly at the stack',
      situation: [
        'Last joint. The tally puts the bottom hole assembly just below the stack.',
        'Wellhead pressure 140 bar. The assembly is larger than the pipe and will not seal in the stripper.',
        'The well must stay closed in while the assembly is brought out.',
      ],
      options: ['Open the stripper and pull the assembly straight out', 'Position the assembly above the blind rams by tally, close the blind rams, bleed off above them and confirm zero before opening up', 'Bleed the well down through the stack to save time'],
      correct: 1,
      crew: 'Positioned the assembly above the blind rams by tally, closed the blind rams, bled off above them and confirmed zero before laying it out.',
      why: 'The assembly comes out through a pressure lock: a closed barrier below, pressure bled off and confirmed at zero above, and only then is the top opened. The tally is how the crew knows the assembly has cleared the rams.',
    },
  ],
  panels: [
    { title: 'Jack and string', rows: [['bit', 'String end depth', 'm', 0], ['speed', 'Pipe speed', 'm/min', 2], ['net', 'String weight (net)', 't', 1, 'signed'], ['pipeState', 'Pipe state', '', 0], ['stroke', 'Jack stroke', 'm', 1], ['hpu', 'Hydraulic pressure', 'bar', 0]] },
    { title: 'Well pressure', rows: [['whp', 'Wellhead pressure', 'bar', 0], ['pForce', 'Pressure force on pipe', 't', 1], ['stack', 'Well-control stack', '', 0]] },
    { title: 'Circulation', rows: [['pump', 'Pump rate', 'l/min', 0], ['pumpP', 'Pump pressure', 'bar', 0], ['fluid', 'Fluid weight', 'sg', 2], ['returns', 'Returns', 'l/min', 0], ['tank', 'Tank volume', 'm³', 1], ['solids', 'Sand in returns', '%', 1]] },
  ],
  labels: [
    { part: 'hwu-travelling-slips', name: 'Travelling slips', pri: 1, at: 'mid', side: 1, text: (s) => `${s.slips} · stroke ${f1(s.stroke)} m` },
    { part: 'hwu-jack', name: 'Hydraulic jack', pri: 1, at: 'mid', side: -1, text: (s) => (s.pipeState === 'Out of well' ? 'Idle' : `${s.net < 0 ? 'snub' : 'lift'} ${f1(Math.abs(s.net))} t · ${s.pipeState.toLowerCase()}`) },
    { part: 'hwu-bop', name: 'Well-control stack', pri: 1, at: 'mid', side: 1, text: (s) => `${f0(s.whp)} bar · ${s.stack.toLowerCase()}` },
    { part: 'hwu-hpu', name: 'Hydraulic power pack', pri: 2, text: (s) => `${f0(s.hpu)} bar` },
    { part: 'hwu-manifold', name: 'Flow-control manifold', pri: 2, text: (s) => (s.pump ? `returns ${f0(s.returns)} l/min · sand ${f1(s.solids)} %` : 'No circulation') },
    { part: 'hwu-tank', name: 'Fluid tank', pri: 3, text: (s) => `${f1(s.tank)} m³` },
  ],
  kindNames: { test: 'Testing', rigup: 'Rig-up', run: 'Running in', pull: 'Pulling out', wash: 'Washing sand', circ: 'Circulating' },
  kindGroup: { run: 'c', pull: 'c', wash: 'a', circ: 'b', test: 'e', rigup: 'f' },
  legend: [['a', 'Washing sand'], ['b', 'Circulating'], ['c', 'Running and pulling pipe'], ['e', 'Testing and well control'], ['f', 'Other']],
  footnote: FOOTNOTE,
  channels: workoverChannels,
};

/* ------------------------------------------------------------------ */
/* Hydraulic workover unit: plug and abandonment of a depleted well    */
/* ------------------------------------------------------------------ */
/* The six stages, the kill methods, the two-barrier rule and what makes a
 * permanent barrier follow the MTR HWU Level 1 trainer deck (modules 11 and
 * 13). Depths, pressures, volumes, times, plug lengths, the number of plugs
 * and every "programme value" are authored for this example: on a real well
 * they come from the governing abandonment standard and the approved well
 * programme. Engineering review item before any training credit.          */

const TUBING_KG_M = 13.7;        // 3 1/2" production tubing, nominal
const CASING7_KG_M = 38.7;       // 7" 26 lb/ft casing, nominal

function abandonChannels(c, o) {
  const type = c.op.type;
  const n1 = noise(c.t * 11), n2 = noise(c.t * 29 + 13);
  const fluid = c.mw, whp = o.whp ?? 0;
  const moving = Math.abs(c.rate) > 0.01, inWell = c.bit > 5;
  const weight = c.bit * (c.op.kgm ?? PIPE_KG_M) / 1000 * (1 - fluid / 7.85);
  const fric = moving ? (c.rate > 0 ? -0.5 : 0.7) : 0;
  const net = inWell ? o.net ?? weight + fric + 0.12 * n1 : 0;
  const pumping = type === 'kill' || type === 'circ' || type === 'cement';
  const pump = o.pump ?? (pumping ? (type === 'cement' ? 420 : 520) + 4 * n2 : 0);
  const pumpP = o.pumpP ?? (pump ? 28 + c.bit * 0.014 + whp * 0.5 + 2 * n1 : 0);
  const plugs = this.well.plugs, done = plugs.filter((p) => c.t >= p.tOk).length;
  return {
    net, whp, weight,
    speed: Math.abs(c.rate) / 60,
    pipeState: !inWell ? 'Out of well' : 'Pipe-heavy',
    hpu: o.hpu ?? (moving ? 80 + Math.abs(net) * 5.5 + 4 * n2 : 14),
    pump, pumpP, fluid, returns: o.returns ?? (pump ? pump * (1 + 0.006 * n1) : 0),
    tank: 42 + 0.25 * noise(c.t / 5) + (o.tank ?? 0),
    cement: o.cement ?? 0, test: o.test ?? 0,
    stack: o.stack ?? (!inWell ? 'Open · well dead' : moving ? 'Open · pipe moving' : 'Open · pipe in slips'),
    barriers: `${done} of ${plugs.length} tested`,
  };
}

const TREE = 'Christmas tree on';
const PULLING = 'Pulling the 3 1/2" completion one stroke at a time. The hole is filled from the trip tank after every stand and the volume is checked against the steel pulled.';

const HWU_PA = {
  id: 'hwu-pa',
  kind: 'workover',
  title: 'Live plug and abandonment',
  short: 'Plug and abandonment',
  jumpName: 'plug',
  name: 'Illustrative plug and abandonment · two deep plugs and a surface plug',
  note: 'Illustrative training scenario. Not recorded well data and not an operating procedure.',
  hours: 0,
  mw0: 1.12,
  hole0: 2315,
  holeTypes: [],
  depthName: 'String end', holeName: 'Plugs',
  well: {
    xz: [0, 0], floorY: 8, seabedY: -4, seabedMD: 40, td: 2315, bottom: 2380, scale: 10,
    kop: 1e9, build: 0, maxInc: 0,
    block: [-52, 52], blockDepth: 60, cut: 2.1,
    holeR: 0, stringR: 0.24, markerName: 'String end',
    casings: [
      { name: '13 3/8" surface casing', shoe: 620, at: -1, r: 1.75 },
      { name: '9 5/8" casing', shoe: 1790, at: -1, r: 1.4 },
      { name: '7" production casing', shoe: 2330, at: -1, r: 1.05 },
    ],
    perfs: [2262, 2288],
    // `in` is the index of the casing the plug sits in.
    plugs: [
      { id: 'P1', name: 'Barrier 1', base: 2235, top: 2085, r: 0.96, in: 2 },
      { id: 'P2', name: 'Barrier 2', base: 1950, top: 1800, r: 0.96, in: 2 },
      { id: 'P3', name: 'Surface plug', base: 360, top: 210, r: 1.3, in: 1 },
    ],
  },
  zoom(st) {
    const [p1, p2] = this.well.plugs;
    if (st.t < p1.tOk + 0.5) return { d: [2050, 2330], title: 'Reservoir and barrier 1', step: 50 };
    if (st.t < p2.tOk + 0.5) return { d: [1760, 2000], title: 'Barrier 2 in the cap rock', step: 50 };
    return { d: [150, 430], title: 'Surface plug', step: 50 };
  },
  subline: (st) => `Barriers ${st.barriers} · ${st.f.lith}`,
  trends: [['whp', 'Wellhead bar', '#4aa3ff', 0, 80], ['net', 'String weight t', '#38d6a0', 0, 30], ['pumpP', 'Pump bar', '#f08a3a', 0, 120]],
  formations: [
    { top: 40, name: 'Unit 1', lith: 'Shallow clay', color: '#bfae8d' },
    { top: 520, name: 'Unit 2', lith: 'Claystone', color: '#93a08a' },
    { top: 1180, name: 'Unit 3', lith: 'Siltstone', color: '#a9a88c' },
    { top: 1760, name: 'Unit 4', lith: 'Shale cap rock', color: '#6c7c85' },
    { top: 2240, name: 'Unit 5', lith: 'Reservoir sandstone, depleted', color: '#f0da8e' },
    { top: 2300, name: 'Unit 6', lith: 'Shale', color: '#66757e' },
  ],
  ops: [
    // Stage 1: kill and pull
    { h: 3, type: 'test', d: [2200, 2200], kgm: TUBING_KG_M, set: { net: 0, whp: 62, stack: TREE }, text: 'Rigged up the kill lines to the Christmas tree and pressure tested them. Shut-in tubing pressure 62 bar. Slickline has opened the sliding sleeve above the packer.' },
    { key: 'kill', h: 5, type: 'kill', kgm: TUBING_KG_M, set: { net: 0, whp: [62, 34, 8, 0], stack: TREE }, text: 'Reverse circulating 1.12 sg kill brine: down the annulus, with oil and gas leaving by the tubing through the choke.' },
    { h: 1, type: 'monitor', kgm: TUBING_KG_M, set: { net: 0, stack: TREE }, text: 'Pumps off. Tubing and annulus read zero. Flow check for 30 minutes: well static.' },
    { key: 'hanger', h: 2, type: 'test', kgm: TUBING_KG_M, set: { net: 0, stack: 'Tree on · hanger plug tested', test: [0, 100, 100, 100] }, text: 'Set a plug in the tubing hanger and pressure tested it. Two barriers in place: the kill brine and the tested plug.' },
    { h: 7, type: 'rigup', kgm: TUBING_KG_M, set: { net: 0, stack: 'Tree off · stack going on' }, text: 'Removed the Christmas tree. Installed the well-control stack and rigged up the jack on the wellhead.' },
    { h: 4, type: 'test', kgm: TUBING_KG_M, set: { net: 0, stack: 'Tested', test: [0, 200, 200, 0] }, text: 'Function and pressure tested the stack. Recovered the hanger plug through the stack.' },
    { h: 1.5, type: 'pull', d: [2200, 2190], kgm: TUBING_KG_M, text: 'Released the packer and pulled the tubing hanger to the work basket.' },
    { h: 9, type: 'pull', d: [2190, 1060], kgm: TUBING_KG_M, text: PULLING },
    { h: 0.5, type: 'pull', d: [1060, 1000], kgm: TUBING_KG_M, set: { tank: [0, 0.25, 0.6] }, text: PULLING },
    { key: 'shutin', h: 1.5, type: 'test', kgm: TUBING_KG_M, set: { tank: 0.6, whp: [0, 4, 6], stack: 'Shut in on the annular' }, text: 'Stopped the jack, set both slips, fitted and closed the safety valve on the string and closed the annular. Shut-in pressure 6 bar with 0.6 m³ gained. Supervisor and company representative informed.' },
    { h: 6, type: 'run', d: [1000, 2190], kgm: TUBING_KG_M, set: { tank: 0.6, whp: 6, stack: 'Annular closed · stripping' }, text: 'On the supervisor’s instruction, ran back to 2,190 m through the closed annular.' },
    { h: 5, type: 'kill', mw: 1.15, kgm: TUBING_KG_M, set: { whp: [6, 3, 0, 0], tank: [0.6, 0.2, 0], stack: 'Circulating through the choke' }, text: 'Circulated the influx out through the choke and raised the brine to 1.15 sg.' },
    { h: 1, type: 'monitor', kgm: TUBING_KG_M, text: 'Flow check for 30 minutes: well static. Opened the annular.' },
    { h: 16, type: 'pull', d: [2190, 0], kgm: TUBING_KG_M, text: 'Pulled the rest of the completion and laid out the packer. Trip tank volumes correct throughout.' },
    // Stage 2: log
    { h: 8, type: 'log', text: 'Wireline cement bond log in the 7" casing from 2,250 m to 300 m.' },
    // Stage 3: deep plugs
    { key: 'plug1', h: 10, type: 'run', d: [0, 2235], text: 'Running in with the 2 7/8" workstring and a permanent bridge plug.' },
    { h: 1.5, type: 'set', plug: ['P1', 'base'], set: { test: [0, 0, 120, 120] }, text: 'Set the permanent bridge plug at 2,235 m, in the cap rock above the perforations, and pressure tested it.' },
    { h: 2.5, type: 'cement', d: [2235, 2232], plug: ['P1', 'pour'], set: { cement: [0, 1.6, 3.0] }, text: 'Mixed and pumped 3.0 m³ of cement and displaced it to balance: a plug from 2,235 m up to 2,085 m.' },
    { h: 1.5, type: 'circ', d: [2232, 2030], text: 'Pulled slowly out of the cement to 2,030 m and reverse circulated the string clean.' },
    { h: 12, type: 'wait', text: 'Waiting on cement. Surface samples checked for hardness.' },
    { key: 'verify', h: 1.5, type: 'tag', d: [2030, 2086], set: { net: [17.0, 17.2, 12.2] }, text: 'Ran in and tagged the top of cement at 2,086 m with 5 t set down. Firm.' },
    { h: 1, type: 'test', plug: ['P1', 'ok'], set: { test: [0, 120, 120, 120] }, text: 'Pressure tested the plug to the programme value for 15 minutes: held. Depth, weight and chart recorded. Barrier 1 tagged and tested.' },
    { h: 9, type: 'pull', d: [2086, 0], text: 'Pulled out of the hole for the second bridge plug.' },
    { h: 9, type: 'run', d: [0, 1950], text: 'Running in with the second permanent bridge plug.' },
    { h: 1.5, type: 'set', plug: ['P2', 'base'], set: { test: [0, 0, 120, 120] }, text: 'Set the bridge plug at 1,950 m, opposite the shale cap rock and logged good cement, and pressure tested it.' },
    { h: 2.5, type: 'cement', d: [1950, 1947], plug: ['P2', 'pour'], set: { cement: [0, 1.6, 3.0] }, text: 'Placed the second cement plug from 1,950 m up to 1,800 m.' },
    { h: 1.5, type: 'circ', d: [1947, 1750], text: 'Pulled above the cement to 1,750 m and reverse circulated the string clean.' },
    { h: 12, type: 'wait', text: 'Waiting on cement.' },
    { h: 1.5, type: 'tag', d: [1750, 1801], set: { net: [14.3, 14.6, 9.8] }, text: 'Tagged the top of cement at 1,801 m with 5 t set down. Firm.' },
    { h: 1, type: 'test', plug: ['P2', 'ok'], set: { test: [0, 120, 120, 120] }, text: 'Pressure tested the plug to the programme value: held and recorded. Barrier 2 tagged and tested.' },
    { h: 8, type: 'pull', d: [1801, 0], text: 'Pulled out of the hole and laid out the cementing string.' },
    // Stage 4: cut and pull
    { key: 'cut', h: 3, type: 'run', d: [0, 380], text: 'Ran in with the casing cutter to 380 m. Space between the 7" and the 9 5/8" casing checked: zero pressure.' },
    { h: 1.5, type: 'cut', text: 'Cut the 7" casing at 380 m and circulated the space behind it to brine.' },
    { h: 2, type: 'pull', d: [380, 0], text: 'Pulled out and laid down the cutter.' },
    { h: 6, type: 'pull', d: [380, 0], kgm: CASING7_KG_M, cut: [2, 380], text: 'Speared the 7" casing and pulled 380 m of it, joint by joint.' },
    { h: 4, type: 'log', text: 'Wireline log of the 9 5/8" casing from 420 m to 150 m: good cement behind it across the clay.' },
    // Stage 5: surface plug
    { h: 2.5, type: 'run', d: [0, 360], text: 'Running in with a bridge plug for the 9 5/8" casing.' },
    { h: 1, type: 'set', plug: ['P3', 'base'], set: { test: [0, 0, 70, 70] }, text: 'Set the bridge plug at 360 m in the 9 5/8" casing, above the cut, and pressure tested it.' },
    { h: 2.5, type: 'cement', d: [360, 357], plug: ['P3', 'pour'], set: { cement: [0, 3.0, 5.7] }, text: 'Placed the surface cement plug from 360 m up to 210 m, across the full bore of the 9 5/8" casing.' },
    { h: 1, type: 'circ', d: [357, 160], text: 'Pulled above the cement to 160 m and circulated the string clean.' },
    { h: 10, type: 'wait', text: 'Waiting on cement.' },
    { h: 1, type: 'tag', d: [160, 211], text: 'Tagged the top of cement at 211 m. Firm.' },
    { h: 1, type: 'test', plug: ['P3', 'ok'], set: { test: [0, 70, 70, 70] }, text: 'Pressure tested the surface plug to the programme value: held and recorded. Surface plug tagged and tested.' },
    { h: 1.5, type: 'pull', d: [211, 0], text: 'Pulled out and laid down the workstring.' },
    // Stage 6: cap
    { key: 'observe', h: 12, type: 'monitor', text: 'Well open to the trip tank and observed. No flow and no pressure build-up; readings recorded every hour.' },
    { h: 10, type: 'rigup', set: { stack: 'Removed' }, text: 'Rigged down the jack and the well-control stack. Wellhead removed and the final cap fitted. Records handed to the company representative. Well abandoned. End of replay.' },
  ],
  // `before` names the operation that shows what the scenario crew did.
  decisions: [
    {
      before: 'kill', title: 'Choosing the kill method',
      situation: [
        'Shut-in tubing pressure is 62 bar. The well must be dead before the Christmas tree comes off.',
        'Slickline has opened the sliding sleeve above the packer, so the annulus and the tubing are connected.',
        'The well programme names the method; the crew should understand why.',
      ],
      question: 'Which kill method fits this well?',
      options: ['Bullheading: pump down the tubing and push the fluids back into the reservoir', 'Reverse circulation: kill brine down the annulus, oil and gas out through the tubing', 'Lubricate and bleed: pump a little, wait, bleed gas, repeat'],
      correct: 1,
      crew: 'Reverse circulated 1.12 sg kill brine until the tubing and annulus both read zero, then flow checked.',
      why: 'There is a path to circulate, so circulating is preferred: the hydrocarbons stay in the tubing and away from the casing, and pressure on the casing and the reservoir stays low. Bullheading and lubricate and bleed are for wells with no such path.',
    },
    {
      before: 'hanger', title: 'Taking the Christmas tree off',
      situation: [
        'The well is dead: zero pressure on tubing and annulus, and the flow check was static.',
        'The tree has to come off before the well-control stack can go on.',
        'For that time there is no pressure-control equipment on the well.',
      ],
      options: ['Remove the tree now; the kill brine is holding the well', 'Set and pressure test a plug in the tubing hanger first, so that two tested barriers are in place', 'Keep pumping brine slowly while the tree is lifted off'],
      correct: 1,
      crew: 'Set a plug in the tubing hanger and tested it, removed the tree, then installed and tested the stack before the plug was pulled.',
      why: 'The fluid column is one barrier, and fluid can be lost to the rock. Two tested barriers are in place before surface equipment comes off, and the stack is installed and tested before a barrier is pulled.',
    },
    {
      before: 'shutin', title: 'The hole is taking less fluid than the steel pulled',
      situation: [
        'Pulling the completion at 1,000 m in a dead well.',
        'Over the last stands the trip tank shows 0.6 m³ less fill than the steel pulled out.',
        'There are about a hundred joints still to pull.',
      ],
      options: ['Keep pulling and check again in ten stands', 'Pump some brine to top the hole up and carry on', 'Stop the jack, set both slips, fit and close the safety valve, close the annular, then record and report'],
      correct: 2,
      crew: 'Shut the well in with 0.6 m³ gained and 6 bar at surface, recorded both and informed the supervisor and the company representative.',
      why: 'A hole that takes less fluid than the steel pulled out is a warning sign of an influx. If in doubt, shut in first and ask afterwards: a smaller gain means lower pressures to handle later.',
    },
    {
      before: 'plug1', title: 'Where the first plug goes',
      situation: [
        'The bond log shows good cement behind the 7" casing from 1,800 m to 2,240 m, across the shale cap rock.',
        'Above 1,450 m there is no cement behind the 7" casing.',
        'The perforations are at 2,262–2,288 m.',
      ],
      question: 'Where should the base of the first permanent barrier be set?',
      options: ['At 2,235 m: just above the reservoir, opposite the cap rock and good cement', 'At 1,200 m: the unit reaches it sooner', 'At 2,275 m: inside the perforated interval'],
      correct: 0,
      crew: 'Set a permanent bridge plug at 2,235 m and placed cement on top of it up to 2,085 m.',
      why: 'A permanent barrier has to seal the whole cross-section: cement inside the casing, good cement behind it and rock that seals naturally around it. The well is sealed from the reservoir upward.',
    },
    {
      before: 'verify', title: 'Is the plug a barrier yet?',
      situation: [
        'The cement was mixed and displaced as planned and has had 12 hours to set.',
        'The surface samples are hard.',
        'The second bridge plug is ready to run.',
      ],
      options: ['Yes: the volumes matched the plan, so move on', 'Tag it with weight to confirm its position and hardness, pressure test it, and record both', 'Pressure test it only; there is no need to tag'],
      correct: 1,
      crew: 'Tagged the top of cement at 2,086 m with 5 t set down, pressure tested the plug and recorded the results.',
      why: 'A barrier counts only once it is proven: tagged with weight to confirm where it is and that it is hard, then pressure tested and recorded. Plug lengths and test values come from the approved well programme.',
    },
    {
      before: 'cut', title: 'No cement behind the casing at the surface plug depth',
      situation: [
        'The surface plug is planned at 210–360 m.',
        'The log shows no cement behind the 7" casing at that depth: the space between the 7" and the 9 5/8" casing is open.',
        'A plug set inside the 7" casing would leave that outer space unsealed.',
      ],
      options: ['Set the plug inside the 7" casing anyway; the steel will hold', 'Leave the surface plug out; two deep barriers are already tested', 'Cut the 7" casing below the plug depth and remove it, so the plug seals the full cross-section'],
      correct: 2,
      crew: 'Cut the 7" casing at 380 m and pulled it, logged the 9 5/8" casing and set the surface plug across its full bore.',
      why: 'A barrier must cover the full cross-section, inside the casing and behind it. Casing with poor cement behind it is cut and removed first.',
    },
    {
      before: 'observe', title: 'All plugs tested. Fit the cap?',
      situation: [
        'Three plugs are in place, each one tagged and pressure tested.',
        'The unit is due on the next well.',
        'Once the cap is on, the well cannot easily be entered again.',
      ],
      options: ['Fit the final cap straight away', 'Observe the well for the period in the programme, record the readings, then fit the final cap', 'Rig down now and check the well on the next platform visit'],
      correct: 1,
      crew: 'Observed the well for 12 hours with no flow and no pressure build-up, then rigged down and fitted the final cap.',
      why: 'Monitor, then cap. The observation period is the last check that the barriers are holding, made while the equipment to deal with a problem is still on the well.',
    },
  ],
  panels: [
    { title: 'Jack and string', rows: [['bit', 'String end depth', 'm', 0], ['speed', 'Pipe speed', 'm/min', 2], ['net', 'String weight', 't', 1], ['stroke', 'Jack stroke', 'm', 1], ['hpu', 'Hydraulic pressure', 'bar', 0]] },
    { title: 'Well and barriers', rows: [['whp', 'Wellhead pressure', 'bar', 0], ['fluid', 'Kill brine weight', 'sg', 2], ['stack', 'Wellhead', '', 0], ['barriers', 'Permanent barriers', '', 0], ['test', 'Test pressure', 'bar', 0]] },
    { title: 'Pumping', rows: [['pump', 'Pump rate', 'l/min', 0], ['pumpP', 'Pump pressure', 'bar', 0], ['returns', 'Returns', 'l/min', 0], ['tank', 'Trip tank', 'm³', 1], ['cement', 'Cement pumped', 'm³', 1]] },
  ],
  labels: [
    { part: 'hwu-travelling-slips', name: 'Travelling slips', pri: 1, at: 'mid', side: 1, text: (s) => `${s.slips} · stroke ${f1(s.stroke)} m` },
    { part: 'hwu-jack', name: 'Hydraulic jack', pri: 1, at: 'mid', side: -1, text: (s) => (Math.abs(s.net) < 0.05 ? 'No load' : `lift ${f1(Math.abs(s.net))} t`) },
    { part: 'hwu-bop', name: 'Wellhead and stack', pri: 1, at: 'mid', side: 1, text: (s) => `${f0(s.whp)} bar · ${s.stack.toLowerCase()}` },
    { part: 'hwu-hpu', name: 'Hydraulic power pack', pri: 2, text: (s) => `${f0(s.hpu)} bar` },
    { part: 'hwu-manifold', name: 'Flow-control manifold', pri: 2, text: (s) => (s.pump ? `returns ${f0(s.returns)} l/min` : 'No circulation') },
    { part: 'hwu-tank', name: 'Fluid tank', pri: 3, text: (s) => `${f1(s.tank)} m³ · ${f1(s.fluid * 100) / 100} sg` },
  ],
  kindNames: { test: 'Testing', rigup: 'Rig-up', kill: 'Killing the well', monitor: 'Observing', pull: 'Pulling out', run: 'Running in', log: 'Logging', set: 'Setting a plug', cement: 'Cementing', circ: 'Circulating', wait: 'Waiting on cement', tag: 'Tagging', cut: 'Cutting casing' },
  kindGroup: { set: 'a', cement: 'a', kill: 'b', circ: 'b', run: 'c', pull: 'c', log: 'd', cut: 'd', test: 'e', tag: 'e', monitor: 'e', rigup: 'f', wait: 'f' },
  legend: [['a', 'Plugs and cement'], ['b', 'Killing and circulating'], ['c', 'Running and pulling pipe'], ['d', 'Logging and cutting'], ['e', 'Testing and observing'], ['f', 'Other']],
  footnote: FOOTNOTE,
  channels: abandonChannels,
};

/** Every replay a model offers; the first is the default. */
export const SCENARIO_LIST = { jackup: [JACKUP], hwu: [HWU, HWU_PA] };

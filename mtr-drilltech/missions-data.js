/**
 * Walk-mode drills for the MTR DRILLTECH explorer.
 *
 * FAMILIARISATION ONLY. These drills teach where things are on the illustrative
 * models and the general thinking behind a response. They are not an emergency
 * response plan, an operating procedure or a competence assessment. Station
 * choices, time limits, questions and rationales are ENGINEERING REVIEW ITEMS:
 * have them checked against the site's own procedures before use in training.
 *
 * A mission is a list of stations. `at` is an equipment id on that model; the
 * crew member has to walk there. `ask` (optional) is put to them on arrival:
 * `options[correct]` is the expected answer and `why` is shown afterwards.
 * `limit` is seconds, 0 for no clock.
 */
const Q = {
  muster: {
    q: 'You have reached the muster point. What now?',
    options: ['Go back for your phone and jacket', 'Report in to be counted, then stay and listen for instructions', 'Start preparing the lifeboat on your own'],
    correct: 1,
    why: 'A muster works only if everyone is counted and stays together. Going back or acting alone turns one problem into two.',
  },
  returns: {
    q: 'Flow at the shakers is rising with the pumps at a steady rate. What do you do first?',
    options: ['Tell the driller straight away', 'Wait to see whether it settles', 'Slow the shakers down so they keep up'],
    correct: 0,
    why: 'More coming out than going in may mean the well is flowing. The driller has to know at once; waiting costs the time that keeps a kick small.',
  },
  floor: {
    q: 'The driller confirms a pit gain. Who decides how the well is shut in?',
    options: ['Whoever reaches the panel first', 'Nobody until the shift ends', 'The driller, following the rig\'s shut-in procedure'],
    correct: 2,
    why: 'Shut-in is the driller\'s action, done to the rig\'s agreed procedure. Everyone else supports: reports, line-up checks, staying clear.',
  },
  choke: {
    q: 'You are sent to the choke manifold during the drill. What is your job there?',
    options: ['Check and report the valve line-up, and change nothing unless told', 'Open every valve to bleed pressure off', 'Close every valve to be safe'],
    correct: 0,
    why: 'The manifold line-up decides where well pressure goes. It is checked and reported; it is changed only on instruction.',
  },
  isolate: {
    q: 'Maintenance is planned on a pump. The motor is switched off. Is it safe to open up?',
    options: ['Yes, off is off', 'Yes, if someone watches the switch', 'No: isolate it, lock and tag it, release stored pressure and prove it will not start'],
    correct: 2,
    why: 'A machine that is only switched off can be started by someone else or by stored energy. Isolation is locked, tagged and then tested.',
  },
  power: {
    q: 'Who may remove your lock from an isolation point?',
    options: ['Only you, under the site\'s isolation and permit system', 'Any supervisor in a hurry', 'The next shift, if the job looks finished'],
    correct: 0,
    why: 'The lock protects the person working on the equipment. The site\'s permit system sets how it is removed, and it is not removed for convenience.',
  },
  leave: {
    q: 'You are off the unit and clear of it. What now?',
    options: ['Go back up for the tools you left', 'Report in to be counted and wait for instructions', 'Head back to see what is happening'],
    correct: 1,
    why: 'Nobody can be looked for until everyone is counted. Stay where you can be found and let the response run.',
  },
  basket: {
    q: 'A gas alarm sounds while you are in the work basket. What comes first?',
    options: ['Finish the connection you were making', 'Stop work, make your position safe and leave by the escape route', 'Look over the side for the leak'],
    correct: 1,
    why: 'The basket is the highest and most exposed place on the unit. The job waits; people leave by the planned route.',
  },
  stack: {
    q: 'You see fluid weeping at the well-control stack. What do you do?',
    options: ['Tighten the nearest fitting yourself', 'Carry on and mention it at handover', 'Keep clear, tell the unit supervisor and expect work to stop'],
    correct: 2,
    why: 'A leak at the stack is a well-control matter, not housekeeping. It is reported at once and nobody works on pressurised equipment.',
  },
  hpu: {
    q: 'A hydraulic hose near the power pack is spraying a fine mist. What is the main danger?',
    options: ['A slippery deck only', 'Injection injury and fire: keep away and have the pack shut down', 'None, it is only oil'],
    correct: 1,
    why: 'Oil under pressure can pierce skin and a mist can ignite. People stay clear and the power pack is shut down from its controls.',
  },
};

const walkRound = (model, title, stations) => ({
  id: model + '-round', model, kind: 'Orientation', limit: 0, title,
  brief: 'Before a first tour: learn where the main work areas are and how you would leave them. No clock on this one.',
  steps: stations.map(([at, say]) => ({ at, say })),
});

export const MISSIONS = [
  walkRound('jackup', 'Know your rig', [
    ['drill-floor', 'Start at the drill floor, where the string is run and pulled.'],
    ['bop', 'Find the blowout preventer below the floor.'],
    ['mud-pumps', 'Walk to the mud pumps.'],
    ['shakers', 'Find the shale shakers, where returns come back.'],
    ['lifeboats', 'Finish at the lifeboats: this is where you would muster.'],
  ]),
  {
    id: 'jackup-muster', model: 'jackup', kind: 'General alarm', limit: 150, title: 'Muster',
    brief: 'The general alarm sounds. Stop what you are doing and get to the muster point at the lifeboats before the clock runs out.',
    steps: [{ at: 'lifeboats', say: 'Go to the lifeboats and report in.', ask: Q.muster }],
  },
  {
    id: 'jackup-kick', model: 'jackup', kind: 'Well control', limit: 300, title: 'Pit gain drill',
    brief: 'Returns are rising. Follow the drill from the shakers to the driller and on to the choke manifold.',
    steps: [
      { at: 'shakers', say: 'Go to the shale shakers and look at the returns.', ask: Q.returns },
      { at: 'drill-floor', say: 'Report to the driller on the drill floor.', ask: Q.floor },
      { at: 'choke', say: 'You are sent to the choke manifold.', ask: Q.choke },
    ],
  },
  {
    id: 'jackup-isolate', model: 'jackup', kind: 'Energy isolation', limit: 0, title: 'Lock it out',
    brief: 'A mud pump is going down for maintenance. Walk the isolation from the power source to the machine.',
    steps: [
      { at: 'generators', say: 'Go to power generation, where the pump is isolated.', ask: Q.power },
      { at: 'mud-pumps', say: 'Go to the mud pumps.', ask: Q.isolate },
    ],
  },

  walkRound('land', 'Know your rig', [
    ['drill-floor', 'Start at the drill floor.'],
    ['bop', 'Find the blowout preventer under the substructure.'],
    ['mud-tanks', 'Walk to the mud tanks.'],
    ['generators', 'Find the power skids.'],
    ['pipe-rack', 'Finish at the pipe rack and catwalk.'],
  ]),
  {
    id: 'land-kick', model: 'land', kind: 'Well control', limit: 300, title: 'Pit gain drill',
    brief: 'Returns are rising. Follow the drill from the shakers to the driller and on to the choke manifold.',
    steps: [
      { at: 'shakers', say: 'Go to the shale shakers and look at the returns.', ask: Q.returns },
      { at: 'drill-floor', say: 'Report to the driller on the drill floor.', ask: Q.floor },
      { at: 'choke', say: 'You are sent to the choke manifold.', ask: Q.choke },
    ],
  },
  {
    id: 'land-isolate', model: 'land', kind: 'Energy isolation', limit: 0, title: 'Lock it out',
    brief: 'A mud pump is going down for maintenance. Walk the isolation from the power source to the machine.',
    steps: [
      { at: 'generators', say: 'Go to the power skids, where the pump is isolated.', ask: Q.power },
      { at: 'mud-pumps', say: 'Go to the mud pumps.', ask: Q.isolate },
    ],
  },

  walkRound('hwu', 'Know your unit', [
    ['hwu-controls', 'Start at the operator controls.'],
    ['hwu-workbasket', 'Climb to the work basket.'],
    ['hwu-bop', 'Find the well-control stack.'],
    ['hwu-hpu', 'Walk to the hydraulic power pack.'],
    ['hwu-access', 'Finish at the access way: this is how you leave the unit.'],
  ]),
  {
    id: 'hwu-gas', model: 'hwu', kind: 'Gas alarm', limit: 180, title: 'Gas at the basket',
    brief: 'A gas alarm sounds during a live-well job. Get to the work basket, then off the unit by the access way.',
    steps: [
      { at: 'hwu-workbasket', say: 'Get to the work basket.', ask: Q.basket },
      { at: 'hwu-access', say: 'Leave by the access way.', ask: Q.leave },
    ],
  },
  {
    id: 'hwu-leak', model: 'hwu', kind: 'Leak response', limit: 0, title: 'Find the leak',
    brief: 'Something is leaking on the unit. Check the two places where a leak matters most.',
    steps: [
      { at: 'hwu-bop', say: 'Check the well-control stack.', ask: Q.stack },
      { at: 'hwu-hpu', say: 'Check the hydraulic power pack.', ask: Q.hpu },
    ],
  },
];

export const NOTE = 'Familiarisation drill on an illustrative model. Your site\'s emergency response plan and procedures always come first.';

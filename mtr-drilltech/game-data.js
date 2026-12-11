/**
 * HWU x GAMING: the crew game on the hydraulic workover unit. Content only.
 *
 * Twelve crew positions for a plug and abandonment job. Every character starts
 * with the same induction ("Day One": name the basic components, then everyday
 * HSE on the unit) and then gets missions of its own discipline.
 *
 * The roster follows the crew table of the Level 1 trainer deck, plus the
 * installation manager and the two service lines a plug and abandonment job
 * brings (cementing, wireline). Questions and expected answers are
 * familiarisation wording written for this game: who does what, the order of
 * work and every limit come from the operator's and the contractor's own
 * procedures. Treat each one as an engineering review item.
 *
 * Step kinds:
 *   tag   find the assembly yourself and tag it (no beacon until a hint is used)
 *   ask   walk to the beacon, answer a question (option 0 is the expected one;
 *         the game shuffles the order)
 *   hold  walk to the beacon and hold the action key to carry out a check
 */

export const GAME = {
  name: 'HWU x GAMING',
  eyebrow: 'HWU CREW MODE',
  tagline: 'Plug it. Cap it. For real.',
  model: 'hwu',
};

export const NOTE = 'A game for familiarisation with illustrative models. It does not assess or certify anyone. Site rules, the approved programme and your supervisor decide how work is done.';

export const SQUADS = {
  platform: 'Platform',
  operator: 'Operator',
  hwu: 'HWU contractor',
  service: 'Service line',
};

/* ------------------------------------------------------------ Day One */

export const DAY_ONE = {
  id: 'day-one',
  title: 'Day One',
  sub: 'Know the unit. Know the rules.',
  par: 420,
  // First ever run: 5 + 5. A later character gets a shorter re-induction: 3 + 3.
  full: [5, 5],
  short: [3, 3],
  tags: [
    { at: 'hwu-jack', say: 'Tag the hydraulic jack', clue: 'It lifts and lowers the pipe one stroke at a time.' },
    { at: 'hwu-bop', say: 'Tag the well-control stack', clue: 'The pressure barrier on the well, under the jack.' },
    { at: 'hwu-workbasket', say: 'Tag the work basket', clue: 'The elevated platform where the jack operator and the assistant work.' },
    { at: 'hwu-hpu', say: 'Tag the hydraulic power pack', clue: 'Engine and pumps: where the hydraulic power comes from.' },
    { at: 'hwu-manifold', say: 'Tag the flow-control manifold', clue: 'Valves and chokes that route what comes back from the well.' },
    { at: 'hwu-tank', say: 'Tag the fluid tank', clue: 'It holds kill fluid and takes the returns.' },
    { at: 'hwu-handling', say: 'Tag the pipe racks', clue: 'Where joints of tubing are stored and picked up.' },
    { at: 'hwu-access', say: 'Tag the access stairs', clue: 'The safe way between levels.' },
  ],
  asks: [
    { at: 'hwu-access', say: 'Go to the access stairs', q: 'You are taking a tool bag up the stairs. What is the move?',
      o: ['One hand stays on the handrail; the bag goes up by hoist or bag line', 'Both hands on the bag and go quickly', 'Skip the last steps to save time'],
      why: 'Falls, slips and trips are the hazards of the stairs. Keep a hand for the rail and send loads up separately.' },
    { at: 'hwu-workbasket', say: 'Go to the work basket', q: 'Tools are in use in the work basket. What stops them becoming dropped objects?',
      o: ['Tools on tethers and a tidy basket', 'Resting them on the handrail so they are easy to reach', 'Nothing: the people below wear helmets'],
      why: 'Dropped objects are a named hazard of the work basket. A helmet is the last line of defence, not the control.' },
    { at: 'hwu-jack', say: 'Go to the hydraulic jack', q: 'The jack is stroking. Where do you stand?',
      o: ['Outside the red zone, clear of the moving jack and pipe', 'Next to the cylinders so you can watch them closely', 'Anywhere, as long as you keep moving'],
      why: 'Red zones: stay out from under loads and away from moving pipe.' },
    { at: 'hwu-bop', say: 'Go to the well-control stack', q: 'Hazardous work is about to start at the stack. What must be in place first?',
      o: ['A permit to work and a job safety analysis the crew has agreed', 'A verbal OK from whoever is nearest', 'Nothing, if the job is short'],
      why: 'A permit to work is written approval before hazardous work starts; in the job safety analysis the crew agrees the steps, hazards and controls.' },
    { at: 'hwu-hpu', say: 'Go to the hydraulic power pack', q: 'You see a fine mist coming from a hydraulic hose. What do you do?',
      o: ['Keep clear, stop the job and report it. Never feel for the leak with a hand', 'Run a gloved hand along the hose to find the hole', 'Wrap a rag around it and carry on'],
      why: 'Pressurised hydraulic fluid is a named hazard of the power pack. A leak under pressure is found with the system made safe, never by touch.' },
    { at: 'hwu-manifold', say: 'Go to the flow-control manifold', q: 'Part of the job is unclear to you. What now?',
      o: ['Stop and ask. Anyone may stop the job', 'Copy what the person next to you does', 'Carry on and work it out as you go'],
      why: 'Stop when something is unsafe or unclear. Anyone may stop the job and nobody is blamed for doing so.' },
    { at: 'hwu-tank', say: 'Go to the fluid tank', q: 'Brine has spilled on the deck beside the tank. First move?',
      o: ['Make the area safe, contain it with the spill kit and report it', 'Hose it over the side', 'Leave it: brine dries by itself'],
      why: 'Spills and slippery surfaces are named hazards at the tank, and no spills is part of doing the job properly.' },
    { at: 'hwu-handling', say: 'Go to the pipe racks', q: 'A bundle of tubing is being lifted. Where are you?',
      o: ['Out from under the load, where the person directing the lift can see me', 'Under it, steadying it by hand', 'Close in, between the load and the racks'],
      why: 'Suspended loads and crush points are named hazards of pipe handling. Stay out from under loads.' },
    { at: 'hwu-controls', say: 'Go to the consoles', q: 'Minimum kit before you step onto the unit?',
      o: ['Helmet, glasses, gloves and boots, with a harness for work at height', 'Helmet only: the rest slows you down', 'Whatever is clean today'],
      why: 'Protective equipment: helmet, glasses, gloves, boots, and a harness at height.' },
    { at: 'hwu-hpu', say: 'Go to the hydraulic power pack', q: 'A pump needs repair. What happens before anyone opens it?',
      o: ['Its energy is isolated: locked out and tagged out', 'It is switched off at the console and that is enough', 'Someone stands by the start button'],
      why: 'Isolation: lock out and tag out energy before maintenance.' },
  ],
};

/* ---------------------------------------------------------------- crew */

const ask = (at, say, q, o, why) => ({ k: 'ask', at, say, q, o, why });
const tag = (at, say, clue) => ({ k: 'tag', at, say, clue });
const hold = (at, say, act, fin) => ({ k: 'hold', at, say, act, fin });

export const ROLES = [
  {
    id: 'oim', name: 'Offshore Installation Manager', short: 'OIM', nick: 'The Big Boss', squad: 'platform',
    line: 'In charge of the installation and everyone on it.',
    does: ['Signs off what happens on the platform', 'Keeps the HWU job and platform work from clashing', 'Takes command when the alarm goes'],
    outfit: { coverall: '#b3261e', vest: '#ffd23f', hat: '#f5f5f0' },
    missions: [
      { id: 'green-light', title: 'Green Light', sub: 'Nothing starts without your say.', par: 270, steps: [
        ask('hwu-controls', 'Go to the consoles', 'The permit to remove the Christmas tree is on your desk. What do you check first?',
          ['That the well barriers are in place and tested, and the work fits what else is happening on the platform', 'That the crew is in a hurry', 'Only that the form has a signature'],
          'On this job the tree comes off only after two tested barriers, and work beside a live platform is planned and controlled.'),
        ask('hwu-handling', 'Go to the pipe racks', 'A supply-boat lift and the HWU pipe handling want the same deck area at the same time. How is it settled?',
          ['As simultaneous operations: planned, one goes first, the other waits', 'Whoever starts first keeps going', 'Both go ahead and watch out for each other'],
          'Simultaneous operations with a producing platform are planned and controlled.'),
        hold('hwu-access', 'Go to the access stairs', 'Walk the escape route', 'Route to muster is clear.'),
        ask('hwu-bop', 'Go to the well-control stack', 'Someone proposes skipping a barrier test to save time. Your call?',
          ['No. The approved programme stands until a change is formally approved', 'Fine, if the cement looked good', 'Fine, if nobody writes it down'],
          'Do what was approved and keep true records. A change goes through approval first.'),
      ] },
      { id: 'alarm-era', title: 'Alarm Era', sub: 'When it goes off, you run it.', par: 270, steps: [
        ask('hwu-workbasket', 'Go to the work basket', 'The general alarm sounds while the HWU is pulling pipe. What should the crew do?',
          ['Make the well safe, stop work and go to muster', 'Finish the joint first', 'Wait in the basket to see if it is a drill'],
          'The crew secures the well and musters. The exact actions are in the station bill and the bridging document.'),
        tag('hwu-bop', 'Tag the equipment that shuts in the well', 'It sits on the well, under the jack.'),
        ask('hwu-controls', 'Go to the consoles', 'At muster one name is missing from the head count. Next?',
          ['Report it at once so a controlled search starts; nobody goes back alone', 'Send their friend to look', 'Wait ten minutes and count again'],
          'A missing person is reported straight away and the search is controlled from muster.'),
        ask('hwu-tank', 'Go to the fluid tank', 'The alarm is over. When does the job restart?',
          ['When the cause is understood, the permits are revalidated and the crew is briefed', 'Straight away: time was lost', 'When the HWU crew decides'],
          'Work restarts under valid permits and a fresh brief, not from where it stopped.'),
      ] },
    ],
  },
  {
    id: 'rep', name: 'Company Representative', short: 'Company Rep', nick: 'The Client', squad: 'operator',
    line: 'Speaks for the operator and approves each step.',
    does: ['Decides what is done; the contractor decides how', 'Accepts or rejects each barrier', 'Owns the record the regulator will read'],
    outfit: { coverall: '#e8e2d0', vest: '#ff7a1a', hat: '#f5f5f0' },
    missions: [
      { id: 'sign-off', title: 'Sign-Off Szn', sub: 'Your signature, your problem.', par: 270, steps: [
        ask('hwu-controls', 'Go to the consoles', 'Who decides what on this job?',
          ['The operator decides what is done; the contractor decides how to do it safely', 'The contractor decides everything', 'Whoever is most senior on shift'],
          'The operator decides what is done; the contractor decides how to do it safely.'),
        ask('hwu-bop', 'Go to the well-control stack', 'The bond log shows no cement behind the 7" casing above 1,450 m. Can that interval be part of a barrier?',
          ['No. A barrier needs good cement behind the casing, so that casing is cut and pulled first', 'Yes, if the plug inside is long enough', 'Yes, a bridge plug fixes it'],
          'A permanent barrier seals the full cross-section: inside the casing and behind it.'),
        ask('hwu-manifold', 'Go to the flow-control manifold', 'The first deep plug has been poured. What makes it an accepted barrier?',
          ['It is tagged with weight, pressure tested and the result recorded', 'The cementer says the job went well', 'Enough time has passed'],
          'In this example each plug is tagged and tested before it counts. The acceptance values come from the programme.'),
        hold('hwu-tank', 'Go to the fluid tank', 'Check the fluid record', 'Volumes in and out agree with the record.'),
      ] },
      { id: 'paper-trail', title: 'Paper Trail', sub: 'If it is not recorded, it did not happen.', par: 270, steps: [
        ask('hwu-manifold', 'Go to the flow-control manifold', 'Cement returns show the plug is shorter than planned. What now?',
          ['Stop, agree a formal change with the operator and record what happened', 'Call it close enough', 'Add an estimate to the report'],
          'A result outside the programme is handled as a change, with approval and a true record.'),
        ask('hwu-jack', 'Go to the hydraulic jack', 'Where does a permanent barrier belong?',
          ['Across the full cross-section, opposite rock that seals naturally', 'Wherever the pipe happens to be', 'As shallow as possible to save time'],
          'Full cross-section, opposite sealing rock: that is what makes the barrier permanent.'),
        tag('hwu-manifold', 'Tag where returns from the well are routed', 'Valves and chokes on the deck.'),
        ask('hwu-controls', 'Go to the consoles', 'The well is capped. What does the operator need from the job?',
          ['A true record of every barrier: depths, tags and test results', 'A photo of the cap', 'Nothing more: the unit can leave'],
          'Governance: do what was approved, keep true records, accept audits.'),
      ] },
    ],
  },
  {
    id: 'supervisor', name: 'HWU Supervisor', short: 'Supervisor', nick: 'Shot Caller', squad: 'hwu',
    line: 'Runs the unit and the crew for the shift.',
    does: ['Leads the toolbox talk and the job', 'Keeps the six stages in order', 'Stops the job when it is not right'],
    outfit: { coverall: '#12305a', vest: '#ff7a1a', hat: '#f5f5f0' },
    missions: [
      { id: 'toolbox-talk', title: 'Toolbox Talk', sub: 'Brief them like you mean it.', par: 270, steps: [
        ask('hwu-controls', 'Go to the consoles', 'Shift start. First thing with the crew?',
          ['A toolbox talk: the steps, the hazards and the controls, agreed by everyone', 'Straight to work: they know the job', 'Hand out the paperwork to sign'],
          'In the job safety analysis the crew agrees the steps, hazards and controls.'),
        ask('hwu-jack', 'Go to the hydraulic jack', 'Six stages of this plug and abandonment. Which comes first?',
          ['Kill the well and pull the completion', 'Set the surface plug', 'Cut and pull the casing'],
          'The order here: kill and pull, log, deep plugs, cut and pull, surface plug, cap.'),
        ask('hwu-bop', 'Go to the well-control stack', 'When may the Christmas tree come off?',
          ['After two tested barriers are in place; then the well-control stack goes on', 'As soon as the unit is rigged up', 'After the first joint is pulled'],
          'Two tested barriers, then the tree comes off and the stack goes on.'),
        hold('hwu-workbasket', 'Go to the work basket', 'Walk the basket before the first stroke', 'Basket checked: tidy, guarded, escape route clear.'),
      ] },
      { id: 'prove-it', title: 'Prove It', sub: 'A plug is a rumour until it is tested.', par: 270, steps: [
        ask('hwu-jack', 'Go to the hydraulic jack', 'The cement is in place. When do you tag it?',
          ['After waiting on cement as the programme says', 'Straight away, while the string is there', 'There is no need to tag it'],
          'Wait, then tag it with weight. The waiting time is a programme value.'),
        ask('hwu-controls', 'Go to the consoles', 'The string takes weight where the top of cement was expected, and holds firm. What does that tell you?',
          ['The top of cement is where planned and it is hard; the pressure test comes next', 'The barrier is finished', 'The string is stuck'],
          'A firm tag confirms position and strength. The pressure test and the record complete the proof.'),
        ask('hwu-workbasket', 'Go to the work basket', 'A crew member calls a stop. You are behind schedule. Your move?',
          ['Stop, listen and fix it. Nobody is blamed for stopping', 'Tell them to raise it after the shift', 'Carry on and watch closely'],
          'Everyone has authority to stop an unsafe job.'),
        tag('hwu-controls', 'Tag where the unit and well control are operated from', 'Panels and gauges, in reach of the operator.'),
      ] },
    ],
  },
  {
    id: 'jack', name: 'Jack Operator', short: 'Jack Operator', nick: 'Stroke Boss', squad: 'hwu',
    line: 'Operates jack, slips and rotary, eyes on the weight gauge.',
    does: ['Moves the pipe one stroke at a time', 'Keeps one set of slips holding, always', 'Calls overpull the moment it shows'],
    outfit: { coverall: '#0e7a5f', vest: '#d6e21f', hat: '#ffd23f' },
    missions: [
      { id: 'one-stroke', title: 'One Stroke', sub: 'Grip. Stroke. Grip. Reset.', par: 270, steps: [
        tag('hwu-travelling-slips', 'Tag the slips that travel with the jack', 'They grip the pipe on the way up or down.'),
        ask('hwu-jack', 'Go to the hydraulic jack', 'The one rule of jack and slips?',
          ['One set of slips always holds the pipe', 'Both sets open together to go faster', 'Slips are only for heavy strings'],
          'Jack and slips move the pipe one stroke at a time; one set of slips always holds it.'),
        ask('hwu-workbasket', 'Go to the work basket', 'What are you watching on every stroke?',
          ['The weight gauge: string load and any overpull', 'The clock', 'The crane'],
          'The weight gauge shows string load and any overpull.'),
        hold('hwu-controls', 'Go to the consoles', 'Check the console before the first stroke', 'Indications read as expected.'),
      ] },
      { id: 'heavy-pull', title: 'Heavy Pull', sub: 'The gauge talks. Listen.', par: 270, steps: [
        ask('hwu-jack', 'Go to the hydraulic jack', 'Pulling the completion, the weight climbs past the expected string weight. Your move?',
          ['Stop pulling, hold the pipe in the slips and tell the supervisor: that is overpull', 'Pull harder to free it', 'Open both slips to release the load'],
          'Overpull is a stop point. The limit and the next step come from the programme.'),
        ask('hwu-workbasket', 'Go to the work basket', 'Who controls what in the basket?',
          ['The jack operator controls the pipe; the assistant controls what hangs above it', 'Whoever is nearer the lever', 'The assistant controls the jack'],
          'The jack operator controls the pipe; the assistant controls what is hanging above it.'),
        ask('hwu-bop', 'Go to the well-control stack', 'Besides the main console, where else can the stack be operated from?',
          ['The work basket: the controls are repeated there', 'Only at the stack itself', 'From the power pack'],
          'BOP controls are repeated in the basket.'),
        tag('hwu-stationary-slips', 'Tag the slips that hold the pipe while the jack resets', 'They stay put, below the jack travel.'),
      ] },
    ],
  },
  {
    id: 'assistant', name: 'Assistant Operator', short: 'Assistant Operator', nick: 'Tong Lord', squad: 'hwu',
    line: 'Counterbalance, tong and pipe in the basket.',
    does: ['Runs the counterbalance winch and power tong', 'Controls what hangs above the pipe', 'Keeps hands, and the basket, clear'],
    outfit: { coverall: '#0e7a5f', vest: '#ff7a1a', hat: '#2f6fed' },
    missions: [
      { id: 'hands-off', title: 'Hands Off', sub: 'Ten fingers in, ten fingers out.', par: 270, steps: [
        ask('hwu-workbasket', 'Go to the work basket', 'You are making up a connection with the power tong. Where are your hands?',
          ['Clear of the tong and its pinch points before it turns', 'On the pipe to steady it', 'On the tong jaws to guide them'],
          'Pinch points and moving tubulars are the hazards in the basket.'),
        ask('hwu-handling', 'Go to the pipe racks', 'A joint is coming up on the counterbalance winch. Where do you not stand?',
          ['Under the joint or in its swing path', 'At the winch controls', 'Behind the handrail'],
          'Stay out from under loads and away from moving pipe.'),
        tag('hwu-guide', 'Tag the pipe guide', 'It keeps the pipe from buckling between the slips.'),
        hold('hwu-handling', 'Go to the pipe racks', 'Check the next joints on the rack', 'Next joints checked and ready.'),
      ] },
      { id: 'laydown', title: 'Laydown', sub: 'Old pipe out. Clean basket.', par: 270, steps: [
        ask('hwu-workbasket', 'Go to the work basket', 'Recovered tubing is coming out wet. What about the basket floor?',
          ['Keep it clean and dry and contain the drips', 'Leave it until the end of the shift', 'Wash it over the side'],
          'Slips and trips at height, and nothing over the side.'),
        ask('hwu-jack', 'Go to the hydraulic jack', 'You and the jack operator cannot hear each other. What now?',
          ['Stop until communication is back: radio or agreed hand signals', 'Guess the next move', 'Shout louder and keep going'],
          'Unclear is a reason to stop.'),
        ask('hwu-access', 'Go to the access stairs', 'When is a harness needed?',
          ['For work at height', 'Only in bad weather', 'Never: the handrail is enough'],
          'Protective equipment includes a harness at height.'),
        tag('hwu-pipe', 'Tag the workstring', 'The pipe the unit runs into the well.'),
      ] },
    ],
  },
  {
    id: 'pump', name: 'Pump Operator', short: 'Pump Operator', nick: 'Flow State', squad: 'hwu',
    line: 'Pumps, tanks and fluid records.',
    does: ['Pumps the kill fluid and watches the returns', 'Knows every valve on the line-up', 'Writes down what the well gives and takes'],
    outfit: { coverall: '#1a5fb4', vest: '#d6e21f', hat: '#2f6fed' },
    missions: [
      { id: 'kill-mode', title: 'Kill Mode', sub: 'Fill it. Check it. Dead well only.', par: 270, steps: [
        tag('hwu-tank', 'Tag where the kill fluid is held', 'It also takes the returns.'),
        ask('hwu-manifold', 'Go to the flow-control manifold', 'Reverse circulating the kill brine: which way does it go?',
          ['Down the annulus and back up the tubing, so hydrocarbons stay in the tubing', 'Down the tubing and up the annulus', 'Down both at once'],
          'Reverse circulation keeps hydrocarbons in the tubing and away from the casing.'),
        ask('hwu-tank', 'Go to the fluid tank', 'What do you record while pumping?',
          ['Volume pumped, volume returned, pressure and fluid density', 'Only the time you started', 'Nothing until the job is done'],
          'Pumps, tanks and fluid records are this position\'s job.'),
        ask('hwu-bop', 'Go to the well-control stack', 'Flow check after the kill. What tells you the well is dead?',
          ['No flow with the pumps off, for the whole watch period', 'The gauge looks about right', 'The tank is full'],
          'Flow check: the well is dead. How long to watch is a programme value.'),
      ] },
      { id: 'numbers', title: 'Numbers Don\'t Lie', sub: 'The tank tells the truth first.', par: 270, steps: [
        ask('hwu-tank', 'Go to the fluid tank', 'You are getting back more than you pumped. What does that mean?',
          ['The well may be flowing: tell the supervisor now', 'A good sign: the well is clean', 'A gauge error, ignore it'],
          'A gain is reported at once. The response is in the well-control procedure.'),
        ask('hwu-manifold', 'Go to the flow-control manifold', 'The tank level drops with the pumps off. What is happening?',
          ['Fluid is being lost to the well: report it and keep the hole full as instructed', 'Evaporation', 'The tank is settling'],
          'While pulling, the hole is kept full. Losses change the plan and are reported.'),
        hold('hwu-manifold', 'Go to the flow-control manifold', 'Walk the line-up valve by valve', 'Line-up matches the plan.'),
        ask('hwu-hpu', 'Go to the hydraulic power pack', 'Which depth sets hydrostatic pressure?',
          ['True vertical depth', 'Measured depth', 'Casing length'],
          'Hydrostatic pressure is calculated on true vertical depth.'),
      ] },
    ],
  },
  {
    id: 'mechanic', name: 'Mechanic', short: 'Mechanic', nick: 'Wrench Mode', squad: 'hwu',
    line: 'Keeps the equipment running.',
    does: ['Looks after the power pack, jack and hoses', 'Isolates before opening anything', 'Finds the leak before it finds someone'],
    outfit: { coverall: '#4a4f57', vest: '#ff7a1a', hat: '#1f9d55' },
    missions: [
      { id: 'lock-it-out', title: 'Lock It Out', sub: 'Dead means proven dead.', par: 270, steps: [
        tag('hwu-hpu', 'Tag the unit\'s source of hydraulic power', 'Engine and pumps, on the deck.'),
        ask('hwu-hpu', 'Go to the hydraulic power pack', 'A pump on the power pack needs a seal changed. Before you open it?',
          ['Isolate it, lock out and tag out, and prove the pressure is gone', 'Switch it off and start', 'Ask someone to keep an eye on the lever'],
          'Lock out and tag out energy before maintenance. Stored hydraulic energy is a named hazard here.'),
        ask('hwu-manifold', 'Go to the flow-control manifold', 'A hose at the manifold is chafed but not leaking yet. What do you do?',
          ['Report it and have it replaced before it fails', 'Wait until it leaks', 'Tape it up'],
          'A damaged hose is dealt with before it becomes a release.'),
        hold('hwu-jack', 'Go to the hydraulic jack', 'Inspect the jack cylinders', 'Cylinders inspected: no weeps found.'),
      ] },
      { id: 'hot-fix', title: 'Hot Fix', sub: 'Fast is fine. Skipping steps is not.', par: 270, steps: [
        ask('hwu-hpu', 'Go to the hydraulic power pack', 'The job is waiting on your repair and the permit has not arrived. What now?',
          ['No permit, no start', 'Start, and sort the permit out afterwards', 'Do the easy part first'],
          'A permit to work is written approval before hazardous work starts.'),
        ask('hwu-controls', 'Go to the consoles', 'The repair is done. Before you hand the equipment back?',
          ['Remove locks and tags properly, test it and tell the operator it is back in service', 'Just walk away: they will notice', 'Leave the locks on in case'],
          'Isolations come off in a controlled way and the equipment is proven before use.'),
        ask('hwu-tank', 'Go to the fluid tank', 'There is hydraulic oil on the deck on your way past the tank. What do you do?',
          ['Clean it up and find where it came from', 'Step around it', 'Cover it with a rag'],
          'It is a slip hazard now and a sign of a leak somewhere.'),
        tag('hwu-controls', 'Tag the consoles you hand the equipment back at', 'Where the operator sees the indications.'),
      ] },
    ],
  },
  {
    id: 'electrician', name: 'Electrician', short: 'Electrician', nick: 'Live Wire', squad: 'hwu',
    line: 'Keeps power, lights and instruments honest.',
    does: ['Isolates and proves dead before touching', 'Chases doubtful readings', 'Keeps cables out of the walkways'],
    outfit: { coverall: '#4a4f57', vest: '#d6e21f', hat: '#1f9d55' },
    missions: [
      { id: 'dead-or-alive', title: 'Dead or Alive', sub: 'Test before touch. Every time.', par: 270, steps: [
        ask('hwu-hpu', 'Go to the hydraulic power pack', 'Before you touch a circuit?',
          ['Isolate, lock, tag and test that it is dead', 'Switch it off at the nearest switch', 'Wear thicker gloves'],
          'Lock out and tag out energy before maintenance, then prove it.'),
        ask('hwu-controls', 'Go to the consoles', 'A console gauge and the local gauge disagree. What do you do?',
          ['Treat it as a fault and report it: the crew should not work on a doubtful reading', 'Use whichever reads lower', 'Tap the gauge and move on'],
          'Incorrect indications are a named hazard of the consoles.'),
        hold('hwu-manifold', 'Go to the flow-control manifold', 'Check the cable runs for damage', 'Cable runs checked.'),
        ask('hwu-access', 'Go to the access stairs', 'A cable has to cross a walkway. How?',
          ['Routed clear of the walkway or protected', 'Loose across the steps', 'Tied to the handrail at ankle height'],
          'A cable on a walkway is a trip hazard and gets damaged.'),
      ] },
      { id: 'lights-up', title: 'Lights Up', sub: 'No light, no work at height.', par: 270, steps: [
        ask('hwu-workbasket', 'Go to the work basket', 'Night shift: the lighting at the work basket fails. What happens to the job?',
          ['Work in the basket stops until there is light again', 'Carry on with head torches', 'Speed up to finish early'],
          'Unsafe or unclear is a reason to stop.'),
        tag('hwu-controls', 'Tag the panels whose readings you look after', 'Gauges and controls in reach of the operator.'),
        ask('hwu-bop', 'Go to the well-control stack', 'A gas alarm is active near the well. Can you open an electrical enclosure there?',
          ['No: not until the area is declared safe', 'Yes, if it is quick', 'Yes, with the cover held half closed'],
          'Work that could ignite gas waits for the area to be declared safe under the permit system.'),
        ask('hwu-hpu', 'Go to the hydraulic power pack', 'Someone else\'s lock is on the isolator you need. What do you do?',
          ['Leave it: only the person who fitted it takes it off', 'Cut it off', 'Find a spare key'],
          'A personal lock protects the person who fitted it.'),
      ] },
    ],
  },
  {
    id: 'roustabout', name: 'Roustabout', short: 'Roustabout', nick: 'Deck Grind', squad: 'hwu',
    line: 'Pipe preparation, slinging and housekeeping.',
    does: ['Gets the pipe ready and the deck clear', 'Slings loads and stays out from under them', 'Sees everything first, so speaks up first'],
    outfit: { coverall: '#c2410c', vest: '#d6e21f', hat: '#1f9d55' },
    missions: [
      { id: 'deck-check', title: 'Deck Check', sub: 'Your deck. Your rules. (Well, the rules.)', par: 270, steps: [
        tag('hwu-handling', 'Tag where the tubing is stored', 'Racks of pipe on the deck.'),
        ask('hwu-handling', 'Go to the pipe racks', 'Tubing on the rack starts to roll. What do you do?',
          ['Stay clear and never stop it with your body; chock it once it is still', 'Put a boot against it', 'Grab the end'],
          'Rolling tubulars and crush points are named hazards of pipe handling.'),
        ask('hwu-workbasket', 'Go to the work basket', 'A bundle of tubing is going up to the basket and you are slinging it. Your part before the lift?',
          ['Check the slings, fit tag lines, stand clear and signal through the banksman', 'Ride the load to steady it', 'Wave at the crane driver yourself'],
          'Every lift is known, sequenced and directed by one person.'),
        hold('hwu-tank', 'Go to the fluid tank', 'Check the spill kit is stocked', 'Spill kit checked and stocked.'),
      ] },
      { id: 'clean-deck', title: 'Clean Deck W', sub: 'Housekeeping is the job.', par: 270, steps: [
        ask('hwu-access', 'Go to the access stairs', 'Thread protectors and cans are piling up at the foot of the stairs. What now?',
          ['Clear them now', 'Leave them until the end of the job', 'Stack them neatly on the steps'],
          'Slips, trips and restricted access are the hazards of the stairs.'),
        ask('hwu-handling', 'Go to the pipe racks', 'Before a joint goes up to the basket?',
          ['Threads cleaned and inspected, and the joint checked clear inside', 'Straight up as it comes', 'A quick wipe of the outside'],
          'Pipe preparation is deck crew work, and a bad joint is cheaper to find on the rack.'),
        ask('hwu-jack', 'Go to the hydraulic jack', 'You see the supervisor about to walk under a suspended load. What do you do?',
          ['Shout stop. Everyone has that authority', 'Nothing: they outrank you', 'Mention it at the next break'],
          'Everyone has authority to stop an unsafe job.'),
        tag('hwu-access', 'Tag the safe way up to the work levels', 'Steps and guardrails.'),
      ] },
    ],
  },
  {
    id: 'safety', name: 'Safety Officer', short: 'Safety Officer', nick: 'Vibe Check', squad: 'hwu',
    line: 'Permits, inspections and drills.',
    does: ['Checks the permit matches the job', 'Inspects the worksite, not the paperwork', 'Makes stopping the job normal'],
    outfit: { coverall: '#1f7a3a', vest: '#f5f5f0', hat: '#1f9d55' },
    missions: [
      { id: 'permit-patrol', title: 'Permit Patrol', sub: 'Paper first. Then the spanner.', par: 270, steps: [
        ask('hwu-controls', 'Go to the consoles', 'What is a permit to work?',
          ['Written approval before hazardous work starts', 'A form filled in after the job', 'A licence to operate the crane'],
          'Permit to work: written approval before hazardous work starts.'),
        ask('hwu-workbasket', 'Go to the work basket', 'You are inspecting the work basket. What are you looking for?',
          ['Tethered tools, sound guardrails, a clear escape route and harness use', 'Whether the crew looks busy', 'That the paint is fresh'],
          'Falls from height, dropped objects and moving tubulars are the hazards of the basket.'),
        hold('hwu-access', 'Go to the access stairs', 'Inspect the stairs and guardrails', 'Stairs and guardrails inspected.'),
        ask('hwu-jack', 'Go to the hydraulic jack', 'The crew signed the job safety analysis without reading it. What do you do?',
          ['Stop and go through it with them: the crew has to agree the steps, hazards and controls', 'File it: it is signed', 'Sign it for them next time'],
          'The point of the analysis is the agreement, not the signatures.'),
      ] },
      { id: 'drill-day', title: 'Drill Day', sub: 'Practise it boring. Do it calm.', par: 270, steps: [
        ask('hwu-access', 'Go to the access stairs', 'Why run drills?',
          ['So everyone knows their action and their muster point before a real event', 'To fill in the weekly form', 'To catch people out'],
          'Drills are part of this position\'s job, with permits and inspections.'),
        ask('hwu-manifold', 'Go to the flow-control manifold', 'Someone stopped the job and it turned out to be nothing. What do you say?',
          ['Thank you. Nobody is blamed for stopping', 'Check properly before you stop us next time', 'Nothing'],
          'Anyone may stop the job; nobody is blamed for doing so.'),
        tag('hwu-bop', 'Tag the equipment the well-control drill is about', 'On the well, under the jack.'),
        ask('hwu-workbasket', 'Go to the work basket', 'A spanner fell from the basket. Nobody was hurt. What happens next?',
          ['It is reported and looked into like an incident', 'Nothing: no harm done', 'The owner is told off'],
          'The next one may hit someone. The cause is what matters.'),
      ] },
    ],
  },
  {
    id: 'cementer', name: 'Cementer', short: 'Cementer', nick: 'Mix Master', squad: 'service',
    line: 'Mixes and pumps the cement that seals the well.',
    does: ['Tests the lines before anything is pumped', 'Places the plug where the programme says', 'Leaves the cement alone until it has set'],
    outfit: { coverall: '#6b7280', vest: '#ffd23f', hat: '#ff7a1a' },
    missions: [
      { id: 'the-pour', title: 'The Pour', sub: 'Base first. Then the good stuff.', par: 270, steps: [
        ask('hwu-tank', 'Go to the fluid tank', 'Why set a bridge plug before the cement?',
          ['It is the base that holds the cement in place while it sets', 'To make the job longer', 'It replaces the cement'],
          'The permanent bridge plug is the base: it holds the cement in place.'),
        ask('hwu-manifold', 'Go to the flow-control manifold', 'Before any cement is pumped, the lines are...',
          ['Pressure tested, with everyone clear of them', 'Assumed good from the last job', 'Checked by listening'],
          'Pressurised fluid release and flowline movement are named hazards at the manifold.'),
        ask('hwu-jack', 'Go to the hydraulic jack', 'Where should the deep plug sit?',
          ['Inside the casing opposite the cap rock, where the cement behind the casing is good', 'Opposite the reservoir sand only', 'Anywhere below the wellhead'],
          'Opposite rock that seals naturally, where the bond log found good cement.'),
        hold('hwu-tank', 'Go to the fluid tank', 'Check the slurry sample', 'Sample checked and labelled.'),
      ] },
      { id: 'set', title: 'Let It Cook', sub: 'Cement sets on its own time.', par: 270, steps: [
        ask('hwu-manifold', 'Go to the flow-control manifold', 'The cement is in place. What now?',
          ['Wait on cement and leave it undisturbed', 'Tag it straight away', 'Circulate through it to clean up'],
          'Wait, then tag it with weight.'),
        ask('hwu-controls', 'Go to the consoles', 'How is the plug proven?',
          ['Tagged with weight, then pressure tested, then recorded', 'By the volume pumped alone', 'By the colour of the returns'],
          'Tagged and tested: then it goes on the barrier register.'),
        ask('hwu-tank', 'Go to the fluid tank', 'What happens to leftover cement and wash water?',
          ['Contained and disposed of as planned: nothing overboard', 'Over the side', 'Into the fluid tank'],
          'No spills, less waste: done on deck, not only in reports.'),
        tag('hwu-manifold', 'Tag the valves your pumping line ties into', 'On the deck, between the well and the tank.'),
      ] },
    ],
  },
  {
    id: 'wireline', name: 'Wireline Operator', short: 'Wireline Operator', nick: 'Signal', squad: 'service',
    line: 'Runs the logging tools that show where the cement is.',
    does: ['Runs the cement bond log', 'Shows where a barrier can and cannot go', 'Keeps people away from the wire'],
    outfit: { coverall: '#6d28d9', vest: '#d6e21f', hat: '#ff7a1a' },
    missions: [
      { id: 'read-the-log', title: 'Read the Log', sub: 'The squiggle decides the plan.', par: 270, steps: [
        ask('hwu-bop', 'Go to the well-control stack', 'What does the cement bond log tell the crew?',
          ['Where there is good cement behind the casing and where there is none', 'How much oil is left', 'The weight of the string'],
          'Stage 2: run a bond log inside the casing and find good cement opposite sealing rock.'),
        ask('hwu-controls', 'Go to the consoles', 'In this example the log shows good cement at the cap rock, 1,800 to 2,240 m. So?',
          ['That is where the deep plugs go', 'That interval is cut out', 'Nothing: the log is only for the record'],
          'Good cement at the cap rock is where the deep plugs are set.'),
        ask('hwu-jack', 'Go to the hydraulic jack', 'The log shows no cement behind the 7" casing above 1,450 m. So?',
          ['That casing cannot be part of a barrier: it is cut and pulled', 'It is fine as it is', 'A longer plug inside will do'],
          'Casing with poor cement behind it is cut and removed first.'),
        hold('hwu-bop', 'Go to the well-control stack', 'Check the wireline pressure-control rig-up', 'Rig-up checked.'),
      ] },
      { id: 'line-of-fire', title: 'Line of Fire', sub: 'The wire does not care who you are.', par: 270, steps: [
        ask('hwu-workbasket', 'Go to the work basket', 'The wire is running in the hole. Where can people walk?',
          ['Not across or beside the tensioned wire: the area is barricaded', 'Anywhere, if they duck', 'Over it, carefully'],
          'A wire under tension is a line of fire.'),
        ask('hwu-controls', 'Go to the consoles', 'The tool hangs up and tension is rising. Your move?',
          ['Stop, keep the tension inside its limit and tell the supervisor', 'Keep pulling', 'Slack off completely and walk away'],
          'Limits and next steps are in the wireline procedure; the first action is to stop.'),
        tag('hwu-bop', 'Tag the well-control equipment your rig-up sits above', 'On the well, under the jack.'),
        ask('hwu-handling', 'Go to the pipe racks', 'Before the logging tool leaves the deck?',
          ['A toolbox talk with the HWU crew: who does what while the wire is in the hole', 'Nothing: it is a wireline job', 'Tell the crane driver only'],
          'Two crews on one well agree the steps, hazards and controls together.'),
      ] },
    ],
  },
];

/* ------------------------------------------------- more kit on the unit */

/**
 * Five more pieces of equipment the game sets down on the unit (world.js). They are
 * not part of the explorer's model or its equipment records: generic training shapes
 * with familiarisation wording, each one an engineering review item like the rest.
 */
export const KIT = [
  { id: 'x-tong', name: 'Power Tong', code: 'GAME-01', system: 'DS',
    summary: 'A hydraulic power tong makes up and breaks out the threaded connections between joints of pipe.',
    engineering: 'It applies a controlled torque to the connection while a backup holds the joint below. The torque for each connection comes from the pipe maker\'s data and the job programme.',
    location: 'Hung in the work basket, beside the pipe',
    hazards: ['Rotating parts and pinch points', 'Stored hydraulic energy', 'Tong swing: stay out of its path'],
    connections: ['hwu-pipe', 'hwu-workbasket', 'hwu-hpu'] },
  { id: 'x-rotary', name: 'Rotary Table', code: 'GAME-02', system: 'DS',
    summary: 'A rotary table on the travelling head turns the workstring when the job needs rotation, such as milling or drilling out a plug.',
    engineering: 'It is driven hydraulically and passes torque to the pipe through the travelling slips. Speed and torque limits are set by the job programme.',
    location: 'On the moving head of the jack, around the pipe',
    hazards: ['Rotating equipment: keep hands, clothing and lanyards clear', 'Torque held in the string can release suddenly'],
    connections: ['hwu-travelling-slips', 'hwu-jack', 'hwu-pipe'] },
  { id: 'x-gauge', name: 'Weight Indicator', code: 'GAME-03', system: 'PS',
    summary: 'The weight indicator shows the load the jack is carrying, so the operator sees pipe weight and snub force as they change.',
    engineering: 'On a hydraulic unit the reading is derived from cylinder pressure. The operator watches it for a sudden gain or loss while pipe moves.',
    location: 'At the inner rail of the work basket, in the operator\'s view',
    hazards: ['A wrong or unread gauge hides overpull and buckling risk', 'Check it reads as expected before pipe is moved'],
    connections: ['hwu-controls', 'hwu-jack'] },
  { id: 'x-accumulator', name: 'Accumulator Unit', code: 'GAME-04', system: 'WC',
    summary: 'The accumulator unit stores hydraulic fluid under pressure so the well-control stack can be closed quickly, even if the pumps stop.',
    engineering: 'Pre-charged bottles hold the stored energy; a manifold of control valves sends it to each function of the stack. Pressures, volumes and test intervals come from the well-control standard the job follows.',
    location: 'On the main deck',
    hazards: ['Stored energy in pre-charged bottles', 'High-pressure hydraulic fluid', 'Never leave a control valve in an unknown position'],
    connections: ['hwu-bop', 'hwu-controls', 'hwu-hpu'] },
  { id: 'x-pump', name: 'Fluid Pump', code: 'GAME-05', system: 'WC',
    summary: 'The fluid pump moves kill fluid, wash fluid or spacer from the tank into the well at the rate and pressure the job needs.',
    engineering: 'A positive-displacement pump: each stroke moves a fixed volume, so strokes are counted to track the volume pumped. A relief valve protects the lines against overpressure.',
    location: 'On the main deck, near the fluid tank',
    hazards: ['High-pressure discharge lines', 'Moving parts under guards', 'Never pump against a closed valve'],
    connections: ['hwu-tank', 'hwu-manifold', 'hwu-bop'] },
];

/* --------------------------------------------------- crew on the unit */

/**
 * Crew who stand at their stations while a job runs. Aim at one and press E to hear
 * them. `at` is the equipment they stand by; `walks` sends them up and down a stretch
 * of deck. The character you are playing is not also met on deck.
 */
export const CREW = [
  { role: 'jack', at: 'x-gauge', lines: [
    'I run the jack from up here. One stroke at a time, and the slips are set before I let go.',
    'That big dial is the weight indicator. If it jumps, I stop first and ask second.',
    'Stay outside the red zone while the head is moving.'] },
  { role: 'assistant', at: 'x-tong', lines: [
    'I work the tong and the slips with the jack operator.',
    'Hands stay clear while the tong turns. No exceptions.',
    'Every tool up here is on a tether. A spanner dropped from this height is no joke.'] },
  { role: 'pump', at: 'x-pump', lines: [
    'This pump sends fluid from the tank down the well.',
    'I count the strokes, so I always know how much has gone in.',
    'What comes back should match what went in. If it does not, I shout.'] },
  { role: 'mechanic', at: 'hwu-hpu', lines: [
    'The power pack is the heart of the unit. No hydraulics, no job.',
    'See a mist near a hose? Keep clear and call me. Never feel for a leak.',
    'I isolate and lock off before I open anything up.'] },
  { role: 'roustabout', at: 'hwu-handling', walks: true, lines: [
    'I keep the pipe moving between the racks and the basket.',
    'Never walk under a load. Not even for a second.',
    'Tidy deck, safe deck. If it can roll or fall, I tie it down.'] },
  { role: 'safety', at: 'hwu-access', walks: true, lines: [
    'Morning. Permit and job safety analysis in place before you start?',
    'One hand for the rail on the stairs.',
    'See something wrong, stop the job. Anyone can. That is the rule I like most.'] },
  { role: 'rep', at: 'hwu-controls', lines: [
    'I am here for the operator. The programme says what we do; I check that we do it.',
    'A barrier is not a barrier until it is tested and recorded.',
    'If the plan has to change, we stop and agree it first.'] },
  { role: 'cementer', at: 'hwu-manifold', lines: [
    'My cement is what seals this well for good.',
    'The slurry is tested in the lab before any of it is pumped.',
    'After the plug sets, we tag it and test it. Then it counts.'] },
  { role: 'electrician', at: 'x-accumulator', lines: [
    'This unit holds the pressure that closes the stack.',
    'Even with the power off, those bottles can still do the job.',
    'I check the alarms and the lamps, so nobody finds out the hard way.'] },
];

/* ------------------------------------------------- loose items (drops) */

/**
 * What a drops sweep can leave about the unit. `ok: true` marks kit that is where it
 * should be: tagging it as loose costs XP. Wording is familiarisation only; the
 * dropped-object rules that apply are the site's own.
 */
export const LOOSE = [
  { id: 'l-spanner', name: 'Spanner left on the deck', shape: 'spanner',
    risk: 'A hand tool lying loose at height can be kicked or knocked over the edge. Even a small tool can seriously injure someone below.',
    fix: 'Tools at height are tethered, and go back in the tool bag when the task is done.' },
  { id: 'l-hammer', name: 'Hammer with no tether', shape: 'hammer',
    risk: 'A heavy tool with nothing holding it. One slip and it falls the full height of the unit.',
    fix: 'Tether it to the user or to an anchor point, and keep a register of the tools taken up.' },
  { id: 'l-bolts', name: 'Loose nuts and bolts', shape: 'bolts',
    risk: 'Small parts roll, and they fit through grating and under a toe board.',
    fix: 'Keep fasteners in a closed container, and count them in and out of the job.' },
  { id: 'l-shackle', name: 'Shackle left behind', shape: 'shackle',
    risk: 'Lifting gear left where it was last used. It is heavy, it is easy to kick, and nobody is looking after it.',
    fix: 'Lifting gear goes back to its rack or store after the lift.' },
  { id: 'l-torch', name: 'Torch put down and forgotten', shape: 'torch',
    risk: 'A round object rolls with the movement of the unit until it finds a gap.',
    fix: 'Personal items are tethered or kept in a closed pocket or pouch.' },
  { id: 'l-radio', name: 'Radio resting on its own', shape: 'radio',
    risk: 'A handheld left loose at height is a dropped object waiting for a knock.',
    fix: 'Carry it in its holster with the lanyard attached.' },
  { id: 'l-bottle', name: 'Water bottle', shape: 'bottle',
    risk: 'It looks harmless, but from this height a full bottle hits hard. Personal items count too.',
    fix: 'Leave them at deck level, or keep them in a closed bag.' },
  { id: 'l-offcut', name: 'Pipe offcut', shape: 'offcut',
    risk: 'Scrap left from a job. It rolls, and it is heavy enough to do real harm.',
    fix: 'Clear scrap as you go: housekeeping is part of the task, not an extra.' },
  { id: 'l-disc', name: 'Grinding disc', shape: 'disc',
    risk: 'A thin, flat object slides through a gap that looks far too small for it.',
    fix: 'Consumables stay in the tool bag or a closed box.' },
  { id: 'l-clamp', name: 'Scaffold fitting', shape: 'clamp',
    risk: 'A fitting left over from a temporary job. Nothing holds it where it is.',
    fix: 'Temporary equipment is removed and accounted for when the job closes.' },
  { id: 'l-tape', name: 'Tape measure', shape: 'tape',
    risk: 'Small, dense and easy to forget on a ledge or a step.',
    fix: 'Tether it, or keep it in a closed pouch.' },
  { id: 'k-tethered', name: 'Spanner on a tether', shape: 'tethered', ok: true,
    why: 'It is tied back to an anchor point by its lanyard. This is the control working.' },
  { id: 'k-bag', name: 'Closed tool bag', shape: 'bag', ok: true,
    why: 'The tools are inside and the bag is closed. Nothing here can roll or fall out.' },
  { id: 'k-ext', name: 'Fire extinguisher in its bracket', shape: 'ext', ok: true,
    why: 'It is fixed equipment, held in its bracket where it belongs.' },
];

/* ------------------------------------------------------------ side jobs */

/** Open to every character once Day One is passed. They do not count towards the rank. */
export const EXTRAS = [
  { id: 'more-kit', title: 'More Kit', sub: 'Five more things worth knowing.', par: 480, extra: true, steps: [
    tag('x-accumulator', 'Tag the accumulator unit', 'Bottles of stored pressure that close the well-control stack. On the main deck.'),
    ask('x-accumulator', 'Go to the accumulator unit', 'Why does the unit keep fluid stored under pressure?',
      ['So the stack can be closed at once, even if the pumps or the power fail', 'To save fuel', 'To keep the hoses warm'],
      'Stored energy is what closes the stack when everything else has stopped.'),
    tag('x-pump', 'Tag the fluid pump', 'It sends fluid from the tank into the well. On the main deck, near the tank.'),
    hold('x-pump', 'Go to the fluid pump', 'Walk the pump and its lines', 'Pump and lines looked over.'),
    tag('x-tong', 'Tag the power tong', 'It makes up and breaks out pipe connections. Up in the work basket.'),
    ask('x-tong', 'Go to the power tong', 'The tong is about to make up a connection. Where are your hands?',
      ['Clear of the tong, the pipe and the backup: nobody reaches in while it turns', 'On the tong body, to steady it', 'On the pipe, to feel it turn'],
      'Rotating parts and pinch points are the hazards of a power tong.'),
    tag('x-rotary', 'Tag the rotary table', 'It turns the workstring. Look at the moving head of the jack.'),
    tag('x-gauge', 'Tag the weight indicator', 'The big dial the jack operator watches while pipe moves.'),
    ask('x-gauge', 'Go to the weight indicator', 'Pipe is being pulled and the weight climbs well above what was expected. What now?',
      ['Stop, and find out why before pulling any harder', 'Pull harder: it will come free', 'Ignore it: gauges drift'],
      'A sudden change in weight is a warning. The limits are in the job programme.'),
  ] },
  { id: 'drops', kind: 'sweep', title: 'Drops Sweep', sub: 'Find what could fall before it does.', par: 300, extra: true, count: 8 },
];

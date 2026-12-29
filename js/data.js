// Exercise content. The PT block is copied from the original pt-tracker.html and is
// only changed by editing it in Settings after a PT visit. Everything else is a
// tagged library that the planner rotates through in 4-week blocks.
//
// Tags:
//   knee: true  = safe for the knee during PT. false = locked until "Cleared by PT" is on.
//   est:        estimated minutes, used by the "time available" setting.

export const PT_GROUPS = {
  pick: 'Pick 2–3 of these',
  continue: 'Continue every session',
};

export const DEFAULT_PT = [
  { id: 'kext', group: 'pick', quad: true, name: 'Open chain knee extension (seated)', prescribed: '27#',
    cue: 'Only if pain-free. Adjust the seat dump angle until there is no pain.',
    hasWeight: true, weight: 27, sets: 3, reps: 12, unit: 'reps', est: 4, active: true },
  { id: 'declsq', group: 'pick', quad: true, name: 'Decline squat on wedges', prescribed: '35# · 3×12',
    hasWeight: true, weight: 35, sets: 3, reps: 12, unit: 'reps', est: 4, active: true },
  { id: 'spanish', group: 'pick', quad: true, name: 'Spanish squat', prescribed: '35# · 3×10 + 10 sec hold',
    cue: 'Finish each set with a 10-second isometric hold.',
    hasWeight: true, weight: 35, sets: 3, reps: 10, unit: 'reps', est: 5, active: true },
  { id: 'wallsq', group: 'pick', quad: true, name: 'Single-leg wall squat, 35–50°', prescribed: '5 × 45 sec holds',
    cue: 'Isometric holds. The count is seconds held.',
    hasWeight: false, sets: 5, reps: 45, unit: 'sec', est: 6, active: true },

  { id: 'hcurl', group: 'continue', name: 'Open chain hamstring curl', prescribed: '45# · 3×12',
    hasWeight: true, weight: 45, sets: 3, reps: 12, unit: 'reps', est: 4, active: true },
  { id: 'slpress', group: 'continue', quad: true, name: 'SL press', prescribed: '105# · 3×12',
    hasWeight: true, weight: 105, sets: 3, reps: 12, unit: 'reps', est: 4, active: true },
  { id: 'ssquat', group: 'continue', quad: true, name: 'Split squat', prescribed: '3×12',
    hasWeight: false, sets: 3, reps: 12, unit: 'reps', est: 4, active: true },
  { id: 'walks', group: 'continue', name: 'Banded walks / lateral SLR', prescribed: '3×15',
    hasWeight: false, sets: 3, reps: 15, unit: 'reps', est: 3, active: true },
  { id: 'calf', group: 'continue', name: 'Calf raises', prescribed: '3×15',
    hasWeight: false, sets: 3, reps: 15, unit: 'reps', est: 3, active: true },
];

export const WARMUPS = [
  { id: 'A', label: 'Option A: Dynamic warm up', est: 6,
    detail: 'Marches, side march, hamstring scoops, side lunges (adductor stretch), back lunges (hip flexor stretch)' },
  { id: 'B', label: 'Option B: Stationary bike', est: 10, detail: '10 minutes' },
];

// Core library. One exercise per pattern is picked each block.
// scheme: 'reps' (sets × reps) or 'time' (sets × seconds). Week 4 of each block is lighter.
export const CORE_PATTERNS = {
  'anti-ext': 'Anti-extension',
  'anti-rot': 'Anti-rotation',
  'rotation': 'Rotation & flexion',
  'lateral': 'Lateral & carries',
};

export const CORE = [
  // anti-extension
  { id: 'deadbug', pattern: 'anti-ext', name: 'Dead bug', equip: 'body weight', scheme: 'reps', base: 8, knee: true,
    cue: 'Low back pressed into the floor. Reps per side.' },
  { id: 'plank', pattern: 'anti-ext', name: 'Forearm plank', equip: 'body weight', scheme: 'time', base: 30, knee: true },
  { id: 'ballrollout', pattern: 'anti-ext', name: 'Stability ball rollout', equip: 'ball', scheme: 'reps', base: 8, knee: true,
    cue: 'Kneel on a pad. Skip if kneeling bothers the knee.' },
  { id: 'abwheel', pattern: 'anti-ext', name: 'Ab wheel rollout (kneeling)', equip: 'ab wheel', scheme: 'reps', base: 6, knee: true,
    cue: 'Kneel on a pad. Only roll as far as you can keep your back flat.' },
  { id: 'hollow', pattern: 'anti-ext', name: 'Hollow body hold', equip: 'body weight', scheme: 'time', base: 20, knee: true },
  { id: 'kbpullthrough', pattern: 'anti-ext', name: 'Plank kettlebell pull-through', equip: 'kettlebell', scheme: 'reps', base: 8, knee: true,
    hasWeight: true, cue: 'Hips stay square. Reps per side.' },

  // anti-rotation
  { id: 'pallof', pattern: 'anti-rot', name: 'Cable Pallof press', equip: 'cable', scheme: 'reps', base: 10, knee: true,
    hasWeight: true, cue: 'Standing, feet hip width. Reps per side.' },
  { id: 'pallofhold', pattern: 'anti-rot', name: 'Cable Pallof hold', equip: 'cable', scheme: 'time', base: 20, knee: true,
    hasWeight: true, cue: 'Arms extended, resist the twist. Seconds per side.' },
  { id: 'renegade', pattern: 'anti-rot', name: 'Renegade row', equip: 'dumbbells', scheme: 'reps', base: 6, knee: true,
    hasWeight: true, cue: 'Wide feet, no hip sway. Reps per side.' },
  { id: 'birddog', pattern: 'anti-rot', name: 'Bird dog', equip: 'body weight', scheme: 'reps', base: 8, knee: true,
    cue: 'Kneel on a pad. Slow, 2-second pause at full reach. Reps per side.' },
  { id: 'sacarry', pattern: 'anti-rot', name: 'Single-arm overhead carry', equip: 'kettlebell', scheme: 'time', base: 30, knee: true,
    hasWeight: true, cue: 'Walk tall, ribs down. Seconds per side.' },

  // rotation / flexion
  { id: 'woodchop', pattern: 'rotation', name: 'Cable woodchop (high to low)', equip: 'cable', scheme: 'reps', base: 10, knee: true,
    hasWeight: true, cue: 'Rotate through the trunk, pivot the back foot. Reps per side.' },
  { id: 'liftchop', pattern: 'rotation', name: 'Cable lift (low to high)', equip: 'cable', scheme: 'reps', base: 10, knee: true,
    hasWeight: true, cue: 'Reps per side.' },
  { id: 'machinecrunch', pattern: 'rotation', name: 'Ab crunch machine', equip: 'machine', scheme: 'reps', base: 12, knee: true, hasWeight: true },
  { id: 'kneeraise', pattern: 'rotation', name: "Captain's chair knee raise", equip: 'machine', scheme: 'reps', base: 10, knee: true },
  { id: 'cablecrunch', pattern: 'rotation', name: 'Kneeling cable crunch', equip: 'cable', scheme: 'reps', base: 12, knee: true,
    hasWeight: true, cue: 'Kneel on a pad.' },
  { id: 'russian', pattern: 'rotation', name: 'Russian twist (feet down)', equip: 'dumbbell', scheme: 'reps', base: 10, knee: true,
    hasWeight: true, cue: 'Reps per side.' },

  // lateral / carries
  { id: 'sideplank', pattern: 'lateral', name: 'Side plank', equip: 'body weight', scheme: 'time', base: 25, knee: true,
    cue: 'Seconds per side. Bottom knee down to make it easier.' },
  { id: 'suitcase', pattern: 'lateral', name: 'Suitcase carry', equip: 'kettlebell', scheme: 'time', base: 30, knee: true,
    hasWeight: true, cue: 'One bell, walk tall, no leaning. Seconds per side.' },
  { id: 'farmer', pattern: 'lateral', name: "Farmer's carry", equip: 'kettlebells', scheme: 'time', base: 40, knee: true, hasWeight: true },
  { id: 'windmill', pattern: 'lateral', name: 'Kettlebell windmill', equip: 'kettlebell', scheme: 'reps', base: 5, knee: true,
    hasWeight: true, cue: 'Light bell, slow. Reps per side.' },
  { id: 'cablesidebend', pattern: 'lateral', name: 'Cable side bend', equip: 'cable', scheme: 'reps', base: 12, knee: true, hasWeight: true },

  // knee-loading, locked until cleared
  { id: 'kbswing', pattern: 'anti-ext', name: 'Kettlebell swing', equip: 'kettlebell', scheme: 'reps', base: 15, knee: false, hasWeight: true },
  { id: 'copenhagen', pattern: 'lateral', name: 'Copenhagen plank', equip: 'bench', scheme: 'time', base: 15, knee: false,
    cue: 'Loads the inside of the knee. Short holds.' },
  { id: 'gobletpress', pattern: 'anti-ext', name: 'Goblet squat to press', equip: 'kettlebell', scheme: 'reps', base: 10, knee: false, hasWeight: true },
];

// Cardio formats. One treadmill and one swim format are picked each block.
// weeks: the prescription for weeks 1–4 (week 4 is the lighter week).
export const CARDIO = [
  { id: 'tm-steady', mode: 'treadmill', name: 'Steady incline walk', knee: true, minutes: [30, 35, 40, 25],
    weeks: ['10% · 3.0 mph', '11% · 3.0 mph', '12% · 3.1 mph', '8% · 3.0 mph'],
    cue: 'Hands off the rails. Lower the incline if your knee complains.' },
  { id: 'tm-intervals', mode: 'treadmill', name: 'Incline intervals', knee: true, minutes: [30, 32, 36, 24],
    weeks: ['2 min 12% / 2 min 5%', '2 min 13% / 2 min 5%', '3 min 13% / 2 min 5%', '2 min 10% / 2 min 4%'],
    cue: 'Same speed throughout, about 3.0 mph. Change only the incline.' },
  { id: 'tm-pyramid', mode: 'treadmill', name: 'Incline pyramid', knee: true, minutes: [30, 33, 36, 24],
    weeks: ['+2% every 3 min to 12%, then back down', '+2% every 3 min to 14%, then back down',
      '+2% every 3 min to 15%, hold 3 min, back down', '+2% every 3 min to 10%, then back down'],
    cue: 'Start at 4%, about 3.0 mph.' },
  { id: 'tm-speedplay', mode: 'treadmill', name: 'Walk speed play', knee: true, minutes: [30, 32, 35, 24],
    weeks: ['6% · 1 min brisk 3.6 mph / 2 min 3.0', '6% · 1.5 min brisk / 1.5 min easy', '7% · 2 min brisk / 1 min easy', '5% · 1 min brisk / 3 min easy'],
    cue: 'Walking only. Brisk means hard to hold a conversation.' },

  { id: 'sw-steady', mode: 'swim', name: 'Steady swim', knee: true, minutes: [25, 30, 35, 20],
    weeks: ['Easy continuous freestyle, rest at the wall as needed', 'Continuous, aim for fewer rests', 'Continuous, try 10 min without stopping', 'Easy, any stroke except breaststroke kick'],
    cue: 'Avoid breaststroke (whip) kick until cleared. Freestyle and backstroke are fine.' },
  { id: 'sw-ladder', mode: 'swim', name: 'Ladder sets', knee: true, minutes: [25, 30, 35, 20],
    weeks: ['25-50-75-100-75-50-25 yd, 30 s rest', '50-100-150-100-50 yd, 30 s rest', '50-100-150-200-150-100-50 yd, 30 s rest', '25-50-75-50-25 yd, easy'],
    cue: 'Freestyle. Count laps on the pace clock.' },
  { id: 'sw-intervals', mode: 'swim', name: 'Swim intervals', knee: true, minutes: [25, 30, 32, 20],
    weeks: ['8 × 50 yd, 30 s rest', '10 × 50 yd, 25 s rest', '6 × 100 yd, 30 s rest', '6 × 50 yd, easy'],
    cue: 'Hard but steady. Same pace on every rep.' },
  { id: 'sw-drills', mode: 'swim', name: 'Drills and pull buoy', knee: true, minutes: [25, 28, 30, 20],
    weeks: ['4 × 50 catch-up drill, 4 × 50 pull buoy', '6 × 50 drill, 6 × 50 pull', '4 × 100 pull, 4 × 50 drill', '4 × 50 pull, easy'],
    cue: 'Pull buoy keeps the legs quiet, which is easy on the knee.' },

  // locked until cleared
  { id: 'sm-steady', mode: 'stairmaster', name: 'Stairmaster steady climb', knee: false, minutes: [15, 18, 20, 12],
    weeks: ['Level 5, steady', 'Level 6, steady', 'Level 6–7, steady', 'Level 4, easy'] },
  { id: 'sm-intervals', mode: 'stairmaster', name: 'Stairmaster intervals', knee: false, minutes: [16, 18, 20, 12],
    weeks: ['1 min hard / 1 min easy', '1 min hard / 1 min easy, level +1', '90 s hard / 1 min easy', '1 min moderate / 1 min easy'] },
  { id: 'tm-jogwalk', mode: 'treadmill', name: 'Jog / walk intervals', knee: false, minutes: [24, 26, 28, 20],
    weeks: ['1 min jog / 2 min walk', '2 min jog / 2 min walk', '3 min jog / 1 min walk', '1 min jog / 3 min walk'] },
];

// Home mobility, no equipment. A towel and a cushion are assumed.
// region is used to keep each block balanced. reps or sec per side where noted.
export const MOBILITY_REGIONS = { hips: 'Hips', spine: 'Spine', tspine: 'Upper back', shoulders: 'Shoulders', legs: 'Hamstrings & ankles' };

export const MOBILITY = [
  { id: 'hip9090', region: 'hips', name: '90/90 hip switches', dose: '8 per side', est: 2, knee: true,
    cue: 'Seated, hands behind you. Let the knees fall side to side without forcing.' },
  { id: 'figure4', region: 'hips', name: 'Figure-4 stretch (lying)', dose: '45 s per side', est: 2, knee: true },
  { id: 'hipflexor', region: 'hips', name: 'Half-kneeling hip flexor stretch', dose: '45 s per side', est: 2, knee: true,
    cue: 'Cushion under the down knee. Squeeze the glute, tuck the pelvis.' },
  { id: 'hipcars', region: 'hips', name: 'Standing hip circles (CARs)', dose: '5 slow per side', est: 2, knee: true,
    cue: 'Hold a wall. Biggest circle you can make without the pelvis moving.' },
  { id: 'adductor', region: 'hips', name: 'Seated butterfly stretch', dose: '60 s', est: 1, knee: true },
  { id: 'bridge', region: 'hips', name: 'Glute bridge with hold', dose: '10 × 3 s hold', est: 2, knee: true },
  { id: 'clamshell', region: 'hips', name: 'Clamshells', dose: '15 per side', est: 2, knee: true },

  { id: 'catcow', region: 'spine', name: 'Cat-cow', dose: '10 slow', est: 1, knee: true, cue: 'Cushion under the knees.' },
  { id: 'supinetwist', region: 'spine', name: 'Lying spinal twist', dose: '45 s per side', est: 2, knee: true },
  { id: 'pressup', region: 'spine', name: 'Prone press-up', dose: '10 reps', est: 1, knee: true },
  { id: 'segroll', region: 'spine', name: 'Segmental bridge roll-down', dose: '6 slow', est: 2, knee: true },

  { id: 'openbook', region: 'tspine', name: 'Side-lying open book', dose: '8 per side', est: 2, knee: true },
  { id: 'threadneedle', region: 'tspine', name: 'Thread the needle', dose: '8 per side', est: 2, knee: true, cue: 'Cushion under the knees.' },
  { id: 'wallangel', region: 'tspine', name: 'Wall angels', dose: '10 slow', est: 1, knee: true },
  { id: 'quadrot', region: 'tspine', name: 'Hand-behind-head rotations', dose: '8 per side', est: 2, knee: true, cue: 'On hands and knees, cushion under the knees.' },

  { id: 'towelpass', region: 'shoulders', name: 'Towel shoulder pass-throughs', dose: '10 slow', est: 1, knee: true },
  { id: 'shouldercars', region: 'shoulders', name: 'Shoulder circles (CARs)', dose: '5 per side', est: 1, knee: true },
  { id: 'doorpec', region: 'shoulders', name: 'Doorway chest stretch', dose: '45 s per side', est: 2, knee: true },
  { id: 'neck', region: 'shoulders', name: 'Neck side bends and turns', dose: '5 each way', est: 1, knee: true },

  { id: 'hamfloss', region: 'legs', name: 'Towel hamstring stretch (lying)', dose: '45 s per side', est: 2, knee: true,
    cue: 'Keep a soft bend in the knee. No pulling into pain.' },
  { id: 'ankle', region: 'legs', name: 'Ankle circles and alphabet', dose: '1 alphabet per side', est: 2, knee: true },
  { id: 'calfwall', region: 'legs', name: 'Wall calf stretch', dose: '45 s per side', est: 2, knee: true },
  { id: 'heelslide', region: 'legs', name: 'Heel slides (lying)', dose: '15 per side', est: 2, knee: true,
    cue: 'Gentle knee bend and straighten. Stop short of pain.' },

  // locked until cleared: deep knee flexion or loaded knee
  { id: 'wgs', region: 'hips', name: "World's greatest stretch", dose: '5 per side', est: 2, knee: false },
  { id: 'couch', region: 'hips', name: 'Couch stretch', dose: '60 s per side', est: 2, knee: false },
  { id: 'deepsquat', region: 'legs', name: 'Deep squat hold', dose: '60 s', est: 1, knee: false },
  { id: 'cossack', region: 'hips', name: 'Cossack squat', dose: '6 per side', est: 2, knee: false },
  { id: 'childpose', region: 'spine', name: "Child's pose", dose: '60 s', est: 1, knee: false },
];

// Block programming for core: [sets, multiplier on base] for weeks 1–4.
export const CORE_WEEKS = [
  { sets: 3, reps: (b) => b, time: (b) => b },
  { sets: 3, reps: (b) => b + 2, time: (b) => b + 10 },
  { sets: 4, reps: (b) => b + 2, time: (b) => b + 15 },
  { sets: 2, reps: (b) => b, time: (b) => b },          // lighter week
];

export const PAIN_WORDS = /\b(pain|painful|hurt|hurts|ache|achy|sore|sharp|tweak|swell|swollen|swelling|pinch|unstable|gave out|buckl)/i;

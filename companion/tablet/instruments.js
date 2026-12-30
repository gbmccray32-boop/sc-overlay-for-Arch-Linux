'use strict';

const cockpitInstruments = {
  speed: { label: 'Speed', field: 'speed', sample: 186, unit: ' m/s' },
  hydrogen: { label: 'Hydrogen fuel', field: 'hydrogen', sample: 0.78, gauge: true },
  quantum: { label: 'Quantum fuel', field: 'quantum', sample: 0.62, gauge: true },
  shields: { label: 'Shields', field: 'shields', sample: 0.94, gauge: true },
  gear: { label: 'Landing gear', field: 'gear', sample: 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_RETRACTED', prefix: 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_' },
  heading: { label: 'Heading', field: 'heading', sample: 245, unit: '°' },
  altitude: { label: 'Altitude', field: 'altitude', sample: 1480, unit: ' m' },
  'vertical-speed': { label: 'Vertical speed', field: 'verticalSpeed', sample: 12, unit: ' m/s' },
  boost: { label: 'Boost reserves', field: 'boost', sample: 0.65, gauge: true },
  hull: { label: 'Hull integrity', field: 'health', sample: 0.92, gauge: true },
  'quantum-state': { label: 'Quantum drive', field: 'quantumState', sample: 'QUANTUM_TRAVEL_STATE_IDLE', prefix: 'QUANTUM_TRAVEL_STATE_' },
  'actor-health': { label: 'Health', field: 'health', source: 'person', sample: 0.92, gauge: true },
  oxygen: { label: 'Blood oxygen', field: 'oxygen', source: 'person', sample: 0.98, gauge: true },
  hunger: { label: 'Nutrition', field: 'hunger', source: 'person', sample: 0.74, gauge: true },
  hydration: { label: 'Hydration', field: 'hydration', source: 'person', sample: 0.81, gauge: true },
  'heart-rate': { label: 'Heart rate', field: 'heartRate', source: 'person', sample: 76, unit: ' bpm' },
  'body-temperature': { label: 'Body temperature', field: 'bodyTemperature', source: 'person', sample: 37.2, unit: ' °C', decimals: 1 },
  'external-temperature': { label: 'Outside temperature', field: 'externalTemperature', source: 'person', sample: -8, unit: ' °C', decimals: 1 },
  breathable: { label: 'Atmosphere', field: 'breathable', source: 'person', sample: true, boolean: ['UNBREATHABLE', 'BREATHABLE'] },
  'master-mode': { label: 'Master mode', field: 'mode', sample: 'VEHICLE_MASTER_MODE_SCM', prefix: 'VEHICLE_MASTER_MODE_' },
};

const normalizeHeading = degrees => ((degrees % 360) + 360) % 360;
const headingLabel = degrees => String(normalizeHeading(Math.round(degrees))).padStart(3, '0');
const compassLabels = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

// Port-side outline, from nose to tail, in the shield canvas's coordinates.
const shieldHullProfiles = [
  [/^drak_cutlass_/, [[220,32],[240,38],[249,66],[265,72],[309,54],[333,59],[335,101],[309,112],[264,97],[249,114],[220,117]]],
  [/^drak_cutter(?:_|$)/, [[220,29],[246,33],[257,43],[258,69],[278,74],[279,104],[261,115],[254,125],[220,126]]],
  [/^crus_(?:spirit_c1|c1_spirit)(?:_|$)/, null, 'c1-spirit-schematic'],
  [/^crus_spirit_a1(?:_|$)/, [[220,23],[233,34],[246,58],[288,67],[349,89],[361,100],[349,107],
    [318,105],[310,116],[288,115],[272,100],[251,96],[245,118],[220,124]], 'a1-spirit'],
  [/^crus_spirit(?:_|$)/, [[220,26],[232,35],[247,66],[278,83],[330,105],[330,117],
    [257,106],[237,121],[220,122]], 'spirit'],
  [/^crus_starlifter_/, [[220,22],[245,32],[272,64],[306,70],[341,93],[357,109],[329,119],[278,109],[257,128],[220,130]]],
  [/^aegs_avenger_/, [[220,25],[234,31],[244,57],[254,69],[298,91],[314,108],[284,105],[250,94],[246,115],[220,119]]],
  [/^anvl_arrow(?:_|$)/, [[220,29],[230,35],[238,58],[267,70],[315,101],[322,114],[277,105],[252,98],[234,119],[220,119]]],
  [/^anvl_hornet_/, [[220,28],[238,37],[245,57],[271,63],[307,76],[318,105],[296,114],[264,99],[254,114],[220,120]]],
  [/^anvl_liberator(?:_|$)/, null, 'liberator'],
  [/^anvl_carrack(?:_|$)/, [[220,24],[244,31],[257,48],[271,60],[289,67],[303,90],[294,113],[271,122],[254,130],[220,131]]],
  [/^misc_prospector(?:_|$)/, [[220,24],[237,32],[243,52],[267,60],[283,71],[283,105],[265,113],[247,105],[236,123],[220,124]]],
  [/^argo_mole(?:_|$)/, [[220,27],[240,33],[248,53],[266,48],[289,53],[304,74],[307,103],[281,111],[258,108],[246,127],[220,128]]],
  [/^rsi_aurora(?:_|$)/, [[220,23],[233,35],[240,48],[251,68],[267,69],[273,88],[268,102],[248,108],[239,124],[220,128]]],
  [/^rsi_constellation_/, [[220,22],[243,30],[250,45],[247,68],[267,76],[290,69],[303,77],[304,113],[281,125],[251,116],[220,131]]],
  [/^cnou_nomad(?:_|$)/, [[220,27],[237,30],[254,51],[278,64],[296,86],[286,104],[267,111],[259,123],[220,125]]],
  [/^orig_m60(?:_|$)/, [[220,30],[231,41],[238,67],[262,61],[293,76],[300,99],
    [273,109],[248,105],[240,124],[220,124]], 'm60-schematic'],
  [/^(?:gata|gama)_hyun(?:_|$)/, [[220,28],[237,30],[259,46],[275,63],[286,88],[269,112],
    [253,106],[243,123],[220,129]], 'hyun-schematic'],
  [/^banu_merchantman(?:_|$)/, [[220,17],[244,36],[264,56],[286,58],[307,83],[312,104],
    [281,120],[251,122],[236,132],[220,133]], 'merchantman-schematic'],
  [/^aegs_sabre_raven_?ex(?:_|$)/, [[220,26],[233,35],[248,60],[269,56],[309,74],[320,104],
    [290,116],[260,104],[241,124],[220,125]], 'raven-ex-schematic'],
  [/^orig_600i(?:_|$)/, [[220,23],[240,27],[260,39],[275,60],[285,82],[278,105],[260,119],[241,127],[220,129]]],
];
function shieldProfile(className) {
  return shieldHullProfiles.find(([pattern]) => pattern.test(className?.toLowerCase() ?? ''));
}

const defaultHull = [[220,30],[255,60],[337,101],[279,112],[252,102],[220,123]];

function classHull(className) {
  if (!className) return defaultHull;
  // Paints and loadout suffixes should not change the shape of the same ship family.
  const family = className.toLowerCase().split('_').slice(0, 2).join('_');
  let seed = 0;
  for (const char of family) seed = (Math.imul(seed, 31) + char.charCodeAt(0)) >>> 0;
  const width = 64 + (seed % 43);
  const shoulder = 48 + ((seed >>> 6) % 33);
  const nose = 22 + ((seed >>> 12) % 15);
  const tail = 112 + ((seed >>> 17) % 12);
  return [[220,nose], [240,nose+4], [253,shoulder-8], [220+width,shoulder],
    [220+width-7,tail-12], [253,tail-11], [244,tail], [220,tail]];
}

function topDownProjection(size, width, length, height, pitch) {
  const span = Math.hypot(size.width, size.length, size.height);
  const sx = 136 * size.width / (span * width);
  const sy = 136 * size.length / (span * length);
  const sz = 136 * size.height / (span * height);
  const sin = Math.sin(pitch);
  const cos = Math.cos(pitch);
  return (x, depth, elevation) => [
    220 + x * sx,
    80 + depth * sy * cos + elevation * sz * sin,
    elevation * sz * cos - depth * sy * sin,
  ];
}

function drawShipHull(draw, ctx, side, size, pitch) {
  const outline = [...side, ...side.slice(1, -1).reverse().map(([x, y]) => [440-x,y])];
  const width = 2 * Math.max(...side.map(([x]) => x - 220));
  const nose = side[0][1];
  const tail = side.at(-1)[1];
  const length = tail - nose;
  const overhead = topDownProjection(size ?? { width, length, height: 17 }, width, length, 17, pitch);
  const project = ([x, y, z]) => overhead(x - 220, y - (nose + tail) / 2, z);
  const shell = (height, inset = 1) => outline.map(([x,y]) => [220+(x-220)*inset,y,height]);
  const deck = shell(4);
  const keel = shell(-7, .85);
  ctx.lineWidth = 1.5;
  draw(keel.map(project), .35, true);
  deck.forEach((point, i) => draw([point, keel[i]].map(project), .43));
  draw(deck.map(project), .92, true);
  const mid = (tail+nose)/2;
  const wing = side.reduce((outer, point) => point[0] > outer[0] ? point : outer);
  ctx.lineWidth = 1;
  draw([[220,nose,4],[220,mid,10],[220,tail,4]].map(project), .74);
  draw([[440-wing[0],wing[1],4],[220,mid,10],[...wing,4]].map(project), .67);
  for (const [x,y] of side.slice(1,-1)) {
    draw([[x,y,4],[220,mid,10],[440-x,y,4]].map(project), .24);
  }
  draw([[220,mid-16,8],[233,mid-4,8],[220,mid+8,8],[207,mid-4,8]].map(project), .9, true);
  return project;
}

function shieldColor(level) {
  const red = [255, 69, 84];
  const orange = [255, 166, 56];
  const green = [75, 226, 143];
  const [from, to, fraction] = level <= 0.5
    ? [red, orange, level * 2]
    : [orange, green, (level - 0.5) * 2];
  return 'rgb(' + from.map((channel, i) => Math.round(channel + (to[i] - channel) * fraction)).join(', ') + ')';
}

// Original carrier geometry in local coordinates: across, fore-to-aft, height.
const liberatorDeck = [[-46,-67],[39,-67],[60,-39],[78,-28],[78,57],[58,66],
  [-60,66],[-79,48],[-79,-25],[-53,-35]];
const liberatorProw = [[-39,-68],[28,-68],[41,-48],[35,-31],[-37,-31],[-48,-45]];
const liberatorBridge = [[51,-11],[70,-4],[70,17],[55,22],[48,12]];
const liberatorDrives = [[-68,-39],[39,68]];

function drawLiberatorWireframe(draw, ctx, size, pitch) {
  const overhead = topDownProjection(size ?? { width: 157, length: 140, height: 37 }, 157, 140, 37, pitch);
  const project = ([x, depth, elevation]) => overhead(x, depth - 2, elevation);
  const trace = (points, opacity, closed = false) => draw(points.map(project), opacity, closed);
  function lift(outline, height, inset = 1) {
    return outline.map(([x, depth]) => [x * inset, depth * inset, height]);
  }
  function volume(outline, bottom, top, taper = 1) {
    trace(lift(outline, bottom, taper), .42, true);
    trace(lift(outline, top), .94, true);
    const low = lift(outline, bottom, taper);
    lift(outline, top).forEach((point, index) => trace([low[index], point], .68));
  }

  ctx.lineWidth = 1.5;
  volume(liberatorDeck, -19, 2, .89);
  volume(liberatorProw, -8, 13);
  volume(liberatorBridge, 2, 18);
  for (const [left, right] of liberatorDrives) {
    volume([[left,44],[right,44],[right,72],[left,72]], -15, -4);
    for (const height of [-8, -12]) trace([[left,72,height],[right,72,height]], .76);
  }

  ctx.lineWidth = 1;
  for (const x of [-31, 30]) {
    const landingPad = [[x-21,-15],[x+21,-15],[x+21,41],[x-21,41]];
    trace(lift(landingPad, 3), .86, true);
    trace([[x-8,13,3],[x+8,13,3]], .65);
    trace([[x,4,3],[x,22,3]], .65);
  }
  trace([[-61,49,3],[51,49,3],[64,37,3]], .61);
  trace([[-62,-25,3],[-62,40,3],[-51,49,3]], .61);
  for (const depth of [-45, -38]) trace([[-28,depth,14],[22,depth,14]], .56);
}

// Each station describes depth, lateral offset, elevation, half-width and half-height.
function schematicLoft(stations, color, side = 1) {
  const rings = stations.map(([depth, offset, elevation, width, height]) =>
    Array.from({ length: 8 }, (_, i) => {
      const angle = i * Math.PI / 4;
      return [side * offset + width * Math.cos(angle), depth, elevation + height * Math.sin(angle)];
    }));
  const faces = [rings[0], [...rings.at(-1)].reverse()];
  for (let i = 1; i < rings.length; i++) {
    for (let j = 0; j < 8; j++) {
      const next = (j + 1) % 8;
      faces.push([rings[i - 1][j], rings[i][j], rings[i][next], rings[i - 1][next]]);
    }
  }
  return faces.map(points => ({ points, color }));
}

function pairedSchematicLofts(stations, color) {
  return [...schematicLoft(stations, color), ...schematicLoft(stations, color, -1)];
}

// Original hulls built from proportions and broad industrial or freighter design cues.
const detailedSchematics = {
  'c1-spirit-schematic': {
    size: { length: 44, width: 47.5, height: 10 },
    faces: [
      ...schematicLoft([[-.50,0,.06,.058,.09],[-.35,0,.06,.105,.18],[-.15,0,.02,.161,.29],
        [.17,0,0,.175,.36],[.38,0,-.01,.155,.34],[.50,0,-.08,.125,.23]], '#15394e'),
      ...schematicLoft([[-.43,0,.14,.043,.075],[-.31,0,.23,.082,.105],
        [-.16,0,.20,.106,.086]], '#346d80'),
      ...schematicLoft([[-.07,0,-.18,.12,.14],[.14,0,-.23,.153,.19],
        [.40,0,-.25,.145,.18],[.50,0,-.19,.112,.10]], '#193c50'),
      ...pairedSchematicLofts([[-.21,.13,0,.046,.09],[-.01,.213,.01,.105,.105],
        [.19,.309,.04,.179,.092],[.30,.333,.055,.16,.074],
        [.41,.297,.03,.098,.068]], '#26596e'),
      ...pairedSchematicLofts([[.065,.233,.065,.052,.11],[.225,.295,.075,.078,.182],
        [.40,.295,.04,.078,.19],[.493,.27,.015,.061,.14]], '#1c465c'),
      ...pairedSchematicLofts([[.25,.32,.15,.027,.045],[.39,.312,.265,.035,.15],
        [.485,.286,.22,.026,.085]], '#2b6175'),
    ],
  },
  'hyun-schematic': {
    size: { length: 36.8, width: 22.6, height: 31.9 },
    faces: [
      ...schematicLoft([[-.48,0,.08,.13,.11],[-.31,0,.15,.22,.25],[-.03,0,.12,.25,.33],
        [.24,0,.07,.22,.26],[.46,0,.02,.12,.13]], '#15384a'),
      ...schematicLoft([[-.50,0,.14,.10,.07],[-.38,0,.19,.15,.10],[-.22,0,.22,.11,.06]], '#285970'),
      ...pairedSchematicLofts([[-.37,.38,-.22,.11,.16],[-.13,.36,-.21,.13,.18],
        [.12,.30,-.12,.10,.12],[.22,.22,-.02,.07,.08]], '#204857'),
      ...pairedSchematicLofts([[.03,.25,.16,.11,.17],[.20,.36,.16,.13,.20],
        [.40,.32,.12,.13,.16],[.50,.26,.10,.10,.13]], '#234c60'),
      ...schematicLoft([[-.27,0,-.23,.15,.10],[-.07,0,-.29,.17,.18],
        [.19,0,-.22,.13,.16],[.36,0,-.10,.10,.08]], '#112c41'),
    ],
  },
  'merchantman-schematic': {
    size: { length: 160, width: 160, height: 65 },
    faces: [
      ...schematicLoft([[-.50,0,.08,.06,.12],[-.36,0,.08,.15,.22],[-.13,0,.03,.23,.34],
        [.14,0,.05,.22,.36],[.39,0,.06,.14,.24],[.50,0,.03,.08,.15]], '#15384a'),
      ...schematicLoft([[-.29,0,.14,.10,.08],[-.12,0,.29,.13,.14],
        [.14,0,.34,.11,.15],[.34,0,.23,.07,.10]], '#285970'),
      ...schematicLoft([[-.26,0,-.17,.12,.11],[-.03,0,-.29,.19,.19],
        [.23,0,-.27,.14,.16],[.42,0,-.15,.10,.11]], '#102c3f'),
      ...pairedSchematicLofts([[-.30,.14,.02,.05,.10],[-.16,.23,.01,.12,.14],
        [.02,.36,-.03,.13,.13],[.22,.44,.02,.06,.10],[.37,.39,.06,.03,.06]], '#214c5b'),
      ...pairedSchematicLofts([[.08,.20,-.10,.08,.13],[.26,.28,-.08,.10,.16],
        [.43,.28,-.04,.09,.13],[.50,.23,-.02,.07,.10]], '#1b3e54'),
    ],
  },
};

const fleetHullStyles = {
  // Body width and height, wing sweep, engine spacing and size, default proportions.
  fighter:    [.14, .28, .18, .26, .075, .87, .23],
  racing:     [.10, .19, .24, .29, .070, .92, .18],
  freight:    [.24, .34, .05, .33, .085, .62, .27],
  industrial: [.23, .29, .02, .36, .090, .72, .34],
  support:    [.21, .35, .11, .32, .080, .76, .32],
  explorer:   [.17, .31, .15, .29, .075, .71, .24],
  touring:    [.25, .35, .20, .29, .065, .61, .29],
  carrier:    [.29, .31, .07, .36, .090, .76, .22],
};

function fleetSchematic({ id, style }) {
  const [body, height, sweep, engine, nozzle, beam, thickness] = fleetHullStyles[style] ?? fleetHullStyles.explorer;
  let seed = 2166136261;
  for (const letter of id) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619) >>> 0;
  const offset = (shift) => (((seed >>> shift) & 15) / 15 - .5) * .12;
  const shoulder = sweep + offset(0);
  const halfWidth = body + offset(4) * .38;
  const cockpit = -.33 + offset(8);
  const podWidth = nozzle + offset(12) * .36;
  const tail = engine + offset(16) * .60;
  const wing = .47 + offset(20) * .50;
  const faces = [
    ...schematicLoft([[-.50,0,0,halfWidth*.34,height*.28],[cockpit,0,.01,halfWidth*.68,height*.69],
      [shoulder-.14,0,0,halfWidth,height],[.23,0,-.013,halfWidth*.98,height*.94],
      [.49,0,-.02,halfWidth*.62,height*.56]], '#163a4f'),
    ...schematicLoft([[cockpit-.075,0,.15,halfWidth*.28,.035],[cockpit,0,height*.69,halfWidth*.54,.105],
      [cockpit+.14,0,height*.74,halfWidth*.45,.075]], '#397387'),
    ...pairedSchematicLofts([[shoulder-.24,halfWidth*.78,0,.036,.045],
      [shoulder,wing*.69,offset(24)*.9,wing*.31,.09],
      [.36,wing*.77,0,wing*.21,.064],[.44,wing*.58,0,.055,.045]], '#2c576c'),
    ...pairedSchematicLofts([[shoulder-.08,tail*.74,.029,podWidth*.59,.085],
      [.29,tail,.035,podWidth,.17],[.50,tail,.017,podWidth*.80,.15]], '#20485e'),
  ];
  if (['freight', 'industrial', 'carrier', 'support'].includes(style)) {
    faces.push(...schematicLoft([[-.11,0,-.19,halfWidth*.78,.085],[.09,0,-.19,halfWidth*.97,.18],
      [.35,0,-.20,halfWidth*.86,.17],[.47,0,-.16,halfWidth*.65,.09]], '#255164'));
  } else {
    faces.push(...pairedSchematicLofts([[.22,tail,.10,.031,.063],[.35,tail,.19,.040,.15],
      [.47,tail*.94,.13,.030,.08]], '#2c5d70'));
  }
  return { size: { length: 1, width: beam, height: thickness }, faces };
}

function drawDetailedSchematic(ctx, schematic, size, pitch) {
  const overhead = topDownProjection(size ?? schematic.size, 1, 1, 1, pitch);
  const project = ([x, depth, elevation]) => overhead(x, depth, elevation);

  const visible = [];
  for (const face of schematic.faces) {
    const points = face.points.map(project);
    let area = 0;
    let depth = 0;
    points.forEach(([x, y, z], i) => {
      const [nextX, nextY] = points[(i + 1) % points.length];
      area += x * nextY - y * nextX;
      depth += z;
    });
    if (Math.abs(area) > .12) visible.push({ points, depth: depth / points.length, color: face.color });
  }

  ctx.lineWidth = 1;
  ctx.lineJoin = 'round';
  for (const face of visible.sort((a, b) => a.depth - b.depth)) {
    ctx.beginPath();
    face.points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    ctx.globalAlpha = .96;
    ctx.fillStyle = face.color;
    ctx.fill();
    ctx.globalAlpha = .73;
    ctx.stroke();
  }
}

let shipModelSurface;

function drawHeadingCompass(ctx, color, heading) {
  ctx.save();
  ctx.translate(220, 80);
  ctx.strokeStyle = ctx.fillStyle = color;
  ctx.lineWidth = 1;
  ctx.globalAlpha = .38;
  ctx.beginPath();
  ctx.arc(0, 0, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let degrees = 0; degrees < 360; degrees += 15) {
    const angle = degrees * Math.PI / 180;
    const x = Math.sin(angle), y = -Math.cos(angle);
    const cardinal = degrees % 90 === 0;
    ctx.globalAlpha = cardinal ? .85 : .35;
    ctx.beginPath();
    ctx.moveTo(x * (cardinal ? 67 : 70), y * (cardinal ? 67 : 70));
    ctx.lineTo(x * 74, y * 74);
    ctx.stroke();
    if (cardinal) ctx.fillText(degrees + '°', x * 88, y * 87);
  }
  if (heading !== null) {
    ctx.rotate(heading * Math.PI / 180);
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.moveTo(0, -80);
    ctx.lineTo(-5, -70);
    ctx.lineTo(5, -70);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// The telemetry SDK reports speed and vertical speed, but no ship attitude.
function flightPathAngle(ship) {
  const { speed, verticalSpeed, altitude } = ship ?? {};
  if (!Number.isFinite(altitude)) return null;
  if (!Number.isFinite(speed) || speed < 0 || !Number.isFinite(verticalSpeed)) return null;
  if (verticalSpeed === 0) return 0;
  const ratio = verticalSpeed / Math.max(speed, Math.abs(verticalSpeed));
  return Math.round(Math.asin(ratio) * 180 / Math.PI) || 0;
}

function createShieldDisplay() {
  const canvas = document.createElement('canvas');
  canvas.width = 440;
  canvas.height = 250;
  const verticalInset = (canvas.height - 160) / 2;
  canvas.className = 'shield-display';
  canvas.setAttribute('role', 'img');
  const ctx = canvas.getContext('2d');
  const display = document.createElement('div');
  display.className = 'shield-display-stack';
  const hullLayer = document.createElement('canvas');
  hullLayer.width = hullLayer.height = 352;
  hullLayer.className = 'shield-hull-layer';
  hullLayer.setAttribute('aria-hidden', 'true');
  hullLayer.hidden = true;
  const hullContext = hullLayer.getContext('2d');
  display.append(canvas, hullLayer);
  const climbLabel = document.createElement('small');
  climbLabel.className = 'flight-path-angle';
  let previous;
  let activeModel;
  let lastUpdate;
  let credit = null;
  let shownMesh;
  let shownPitch;
  let shownHeading;
  let hullAngle = 0;

  function updateHull(mesh, pitch, heading, modelSize) {
    hullLayer.hidden = !mesh;
    if (mesh) {
      const tracking = shownMesh === mesh && shownHeading !== null && heading !== null;
      hullLayer.classList.toggle('tracking', tracking);
      // Keep 359° → 0° a one-degree turn. Reset immediately when losing the reference or changing hulls.
      hullAngle = tracking
        ? hullAngle + normalizeHeading(heading - hullAngle + 180) - 180
        : heading ?? 0;
      hullLayer.style.transform = 'rotate(' + hullAngle + 'deg)';
      hullLayer.style.scale = modelSize / 200;
      if (shownMesh !== mesh || shownPitch !== pitch) {
        hullContext.clearRect(0, 0, hullLayer.width, hullLayer.height);
        hullContext.drawImage(mesh, 0, 0, hullLayer.width, hullLayer.height);
      }
    }
    shownMesh = mesh;
    shownPitch = pitch;
    shownHeading = heading;
  }

  function dispose() {
    activeModel?.abort.abort();
    activeModel?.mesh?.dispose();
    activeModel = undefined;
  }

  function update(strength, ship, modelSize) {
    if (!ctx) return;
    lastUpdate = [strength, ship, modelSize];
    const className = ship?.className?.toLowerCase();
    const { shieldFaces: faces, wireframeSize: size, schematic: fleet, showroomModelId,
      showroomModelReference, fleetYardsSlug, heading: rawHeading } = ship ?? {};
    const heading = Number.isFinite(rawHeading) ? normalizeHeading(rawHeading) : null;
    const climb = flightPathAngle(ship);
    const pitch = (climb ?? 0) * Math.PI / 180;
    const flightPath = climb === null ? 'Flight path —' : 'Flight path ' + (climb > 0 ? '+' : '') + climb + '°';
    const profile = shieldProfile(className);
    const profileId = fleet?.id === 'c1spirit' ? 'c1-spirit-schematic' : profile?.[2];
    if (showroomModelId !== activeModel?.id) {
      dispose();
      if (showroomModelId) {
        const loading = { id: showroomModelId, abort: new AbortController() };
        activeModel = loading;
        shipModelSurface ??= import('/ship-model-viewer.js').then(({ createShipModelSurface }) => createShipModelSurface());
        shipModelSurface.then(surface => surface.load(showroomModelId, loading.abort.signal)).then(mesh => {
          if (activeModel !== loading || !canvas.isConnected) {
            mesh.dispose();
            return;
          }
          loading.mesh = mesh;
          update(...lastUpdate);
        }).catch(() => {});
      }
    }
    const mesh = hullContext ? activeModel?.mesh?.view(pitch) : null;
    const color = getComputedStyle(canvas).color;
    const key = JSON.stringify([strength, className, color, faces, size, fleet, showroomModelId,
      showroomModelReference, fleetYardsSlug, Boolean(mesh), modelSize, heading, climb]);
    if (key === previous) return;
    previous = key;
    updateHull(mesh, pitch, heading, modelSize);
    const schematic = detailedSchematics[profileId] ?? (fleet && !profile ? fleetSchematic(fleet) : null);
    const level = Number.isFinite(strength) ? Math.min(1, Math.max(0, strength)) : null;
    const bubbleColor = level === null ? color : shieldColor(level);
    const direction = (heading === null ? 'Heading unavailable' : 'Heading ' + headingLabel(heading) + '°')
      + '. ' + (climb === null ? 'Flight path unavailable' : flightPath);
    climbLabel.textContent = flightPath;
    canvas.dataset.flightPath = climb === null ? '' : String(climb);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(0, verticalInset);
    ctx.strokeStyle = bubbleColor;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    function ring(rx, ry, rotation, opacity) {
      ctx.beginPath();
      ctx.ellipse(220, 80, rx, ry, rotation, 0, Math.PI * 2);
      ctx.globalAlpha = opacity;
      ctx.stroke();
    }
    function hull(points, opacity, close = false) {
      ctx.beginPath();
      points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      if (close) ctx.closePath();
      ctx.globalAlpha = opacity;
      ctx.stroke();
    }

    const directional = faces?.length === 2 || faces?.length === 4;
    function drawDirectionalPanels() {
      const sides = [
        ['Front', -90, 220, -18],
        ['Aft', 90, 220, 187],
        ['Left', 180, 48, 84],
        ['Right', 0, 392, 84],
      ];
      const labels = [];
      const halfWidth = faces.length === 2 ? 85 : 41;
      const radians = Math.PI / 180;
      for (const [index, ratio] of faces.entries()) {
        const [name, center, x, y] = sides[index];
        const start = (center - halfWidth) * radians;
        const end = (center + halfWidth) * radians;
        const shade = ratio === null ? color : shieldColor(ratio);
        const text = ratio === null ? '—' : Math.round(ratio * 100) + '%';
        labels.push(name + ' ' + text);

        ctx.beginPath();
        ctx.ellipse(220, 80, 209, 110, 0, start, end);
        ctx.ellipse(220, 80, 176, 96, 0, end, start, true);
        ctx.closePath();
        ctx.fillStyle = shade;
        ctx.globalAlpha = ratio === null ? 0.1 : 0.14 + ratio * 0.24;
        ctx.fill();
        ctx.strokeStyle = shade;
        ctx.globalAlpha = ratio === null ? 0.35 : 0.88;
        ctx.lineWidth = 2;
        ctx.setLineDash(ratio === null ? [4, 5] : []);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.font = 'bold 13px monospace';
        ctx.textAlign = 'center';
        ctx.globalAlpha = 1;
        ctx.fillText(name.charAt(0) + ' ' + text, x, y);
      }
      canvas.setAttribute('aria-label', direction + '. Shield faces: ' + labels.join(', '));
    }
    function drawShieldBubble() {
      canvas.setAttribute('aria-label', direction + '. ' + (level === null ? 'Shield strength unavailable'
        : 'Shield strength ' + Math.round(level * 100) + '%'));
      // Draw the strength from the base of the shield volume, behind the ship.
      if (level > 0) {
        const surface = 151 - 142 * level;
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(220, 80, 207, 71, 0, 0, Math.PI * 2);
        ctx.clip();
        const fill = ctx.createLinearGradient(0, surface, 0, 151);
        fill.addColorStop(0, 'transparent');
        fill.addColorStop(1, bubbleColor);
        ctx.globalAlpha = 0.27;
        ctx.fillStyle = fill;
        ctx.fillRect(0, surface, 440, 151 - surface);
        ctx.globalAlpha = 0.6;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, surface);
        ctx.lineTo(440, surface);
        ctx.stroke();
        ctx.restore();
      }
      ctx.setLineDash(level ? [] : [5, 7]);
      ctx.lineWidth = 3;
      ring(207, 71, 0, level ? 0.35 + level * 0.55 : 0.23);
      ctx.lineWidth = 2;
      ring(207, 30, 0, level ? 0.23 + level * 0.32 : 0.15);
      ring(146, 58, 0.32, level ? 0.16 + level * 0.31 : 0.12);
      ring(146, 58, -0.32, level ? 0.16 + level * 0.31 : 0.12);
      ctx.setLineDash([]);
    }
    if (directional) drawDirectionalPanels();
    else drawShieldBubble();
    drawHeadingCompass(ctx, color, heading);

    canvas.dataset.heading = heading === null ? '' : String(heading);
    canvas.dataset.hullHeading = String(heading ?? 0);
    canvas.dataset.profile = profileId ?? (profile ? 'ship-family' : className || fleet ? 'generated' : 'generic');
    canvas.dataset.hull = fleet?.id ?? '';
    canvas.dataset.showroomModel = mesh ? showroomModelId : '';
    const fleetYards = Boolean(fleetYardsSlug);
    canvas.dataset.modelSource = mesh ? (fleetYards ? 'fleetyards' : 'sc-showroom') : 'archverse';
    credit = mesh ? {
      reference: showroomModelReference,
      source: fleetYards ? 'FleetYards' : 'SC Showroom',
      ...(fleetYards && { href: 'https://fleetyards.net/ships/' + fleetYardsSlug + '/' }),
    } : null;

    // The loaded mesh is on a composited layer so it can turn between telemetry frames.
    if (mesh) {
      ctx.restore();
      return;
    }

    ctx.globalAlpha = 1;
    ctx.translate(220, 80);
    ctx.rotate((heading ?? 0) * Math.PI / 180);
    ctx.scale(modelSize / 200, modelSize / 200);
    ctx.translate(-220, -80);
    ctx.strokeStyle = color;
    if (schematic) {
      drawDetailedSchematic(ctx, schematic, size, pitch);
    } else if (profileId === 'liberator') {
      drawLiberatorWireframe(hull, ctx, size, pitch);
    } else {
      const outline = profile?.[1] ?? classHull(className);
      drawShipHull(hull, ctx, outline, size, pitch);
    }
    ctx.restore();
  }
  return { display, climbLabel, getCredit: () => credit, update, dispose };
}

function createInstrumentReadout(kind, mfd = false) {
  const definition = cockpitInstruments[kind];
  const root = document.createElement('div');
  root.className = 'instrument-readout';
  const value = document.createElement('strong');
  root.append(value);
  let meter;
  let segments = [];
  let tape;
  if (mfd && kind === 'heading') {
    tape = document.createElement('div');
    tape.className = 'heading-tape';
    tape.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 5; i++) tape.append(document.createElement('span'));
    root.append(tape);
  }
  const shieldDisplay = mfd && kind === 'shields' ? createShieldDisplay() : null;
  if (shieldDisplay) root.prepend(shieldDisplay.display, shieldDisplay.climbLabel);
  if (mfd && definition.gauge && !shieldDisplay) {
    const bar = document.createElement('div');
    bar.className = 'segmented-gauge';
    bar.setAttribute('aria-hidden', 'true');
    segments = Array.from({ length: 12 }, () => bar.appendChild(document.createElement('i')));
    root.append(bar);
  }
  if (definition.gauge && !mfd) {
    meter = document.createElement('meter');
    meter.min = 0;
    meter.max = 1;
    meter.setAttribute('aria-label', definition.label);
    root.append(meter);
  }
  function update(raw, ship, modelSize = 200) {
    const numeric = typeof raw === 'number' && Number.isFinite(raw);
    if (meter) {
      meter.hidden = !numeric;
      if (numeric) meter.value = Math.min(1, Math.max(0, raw));
    }
    if (mfd && definition.gauge) {
      const lit = numeric ? Math.round(Math.min(1, Math.max(0, raw)) * segments.length) : 0;
      segments.forEach((segment, index) => segment.classList.toggle('lit', index < lit));
      root.dataset.signal = numeric && raw <= 0.15 ? 'warning' : 'idle';
    }
    shieldDisplay?.update(raw, ship, modelSize);
    if (tape) {
      value.textContent = numeric ? headingLabel(raw) + '°' : '—';
      const center = Math.round((raw ?? 0) / 15) * 15;
      [...tape.children].forEach((tick, index) => {
        const degrees = Number(headingLabel(center + (index - 2) * 15));
        tick.textContent = numeric ? compassLabels[degrees / 45] ?? headingLabel(degrees) : '·';
      });
      return;
    }
    if (definition.boolean) {
      value.textContent = typeof raw === 'boolean' ? definition.boolean[Number(raw)] : '—';
      root.dataset.signal = raw === false ? 'warning' : 'idle';
    } else if (definition.prefix) {
      const status = typeof raw === 'string' ? raw.replace(definition.prefix, '') : '';
      root.dataset.signal = ['DEPLOYING', 'RETRACTING'].includes(status) ? 'transition'
        : status === 'DEPLOYED' ? 'active' : 'idle';
      value.textContent = status && status !== 'UNSPECIFIED' ? status.replaceAll('_', ' ') : '—';
    } else {
      value.textContent = numeric ? (definition.gauge ? Math.round(raw * 100) + '%' : raw.toFixed(definition.decimals ?? 0) + definition.unit) : '—';
    }
  }
  return { root, update, dispose: shieldDisplay?.dispose, getCredit: shieldDisplay?.getCredit };
}

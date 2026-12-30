'use strict';

const stillStanding = { seconds: 0, breath: 0, balance: 0, settle: 0 };

function standingIdle(seconds) {
  return {
    seconds,
    breath: Math.sin(seconds * 2 * Math.PI / 4.6),
    balance: Math.sin(seconds * 2 * Math.PI / 9.2),
    settle: Math.sin(seconds * 2 * Math.PI / 6.8),
  };
}

const joints = {
  torso: [null, .94], head: ['torso', 1.56], upperArm: ['torso', 1.43],
  forearm: ['upperArm', 1.16], thigh: [null, .94], shin: ['thigh', .54], foot: ['shin', .21],
};

function bindJoint(name, slot) {
  if (slot === 'helmet') return 'head';
  if (slot === 'boots') return 'foot';
  if (/forearm|glove|vambrace/i.test(name)) return 'forearm';
  if (/upper arm|pauldron/i.test(name)) return 'upperArm';
  if (/shin|greave|knee/i.test(name)) return 'shin';
  if (/thigh/i.test(name)) return 'thigh';
  return 'torso';
}

function standingTransforms({ breath, balance, settle }) {
  const idlePitch = {
    torso: .034 * breath, head: -.024 * breath + .044 * settle,
    upperArm: .070 * settle, forearm: -.060 * settle + .019 * balance,
  };
  const frames = {};
  for (const [joint, [parent, pivot]] of Object.entries(joints)) {
    const [current, dy, dz] = frames[parent] ?? [0, 0, 0];
    const theta = idlePitch[joint] ?? 0;
    const sum = current + theta;
    frames[joint] = [sum, dy + pivot * (Math.cos(current) - Math.cos(sum)),
      dz + pivot * (Math.sin(current) - Math.sin(sum))];
  }
  return frames;
}

// Original industrial suit assembled from rigid parts on the existing player rig.
const evaCoal = [.19, .23, .27];
const evaYellow = [.95, .68, .16];
const evaSteel = [.56, .63, .67];
const evaGlass = [.12, .52, .61];

function industrialParts(baseParts) {
  const templates = new Map(baseParts.map(part => [part.name, part]));
  const pieces = [];
  function piece(template, offset, scale, color) {
    const base = templates.get(template);
    if (!base) throw new Error('Missing player mesh: ' + template);
    pieces.push({ ...base, offset, scale, color, industrial: true });
  }

  piece('Helmet shell', [0, 1.72, 0], [1.14, 1.03, 1.16], evaYellow);
  piece('Visor', [0, 1.744, .116], [1.10, .88, .88], evaGlass);
  piece('Chin guard', [0, 1.649, .106], [1.16, 1.03, 1.12], evaCoal);
  for (const side of [-1, 1]) {
    piece('Chin guard', [side*.125, 1.72, .009], [.28, .88, 1.15], evaSteel);
    piece('Chin guard', [side*.119, 1.715, .108], [.10, .12, .18], evaYellow);
  }

  piece('Chest plate', [0, 1.37, .079], [1.06, 1.02, 1.04], evaCoal);
  for (const side of [-1, 1]) {
    piece('Chest plate', [side*.099, 1.385, .14], [.46, .68, .62], evaYellow);
    piece('Status strip', [side*.095, 1.415, .185], [.68, .85, 2], evaSteel);
  }
  piece('Abdominal plate', [0, 1.22, .13], [1.07, .79, .87], evaSteel);
  piece('Abdominal plate', [0, 1.146, .116], [1.06, .79, 1], evaCoal);
  piece('Abdominal plate', [0, 1.083, .11], [1.04, .73, 1], evaCoal);

  piece('Life support pack', [0, 1.295, -.161], [.91, 1.02, 1.26], evaCoal);
  for (const side of [-1, 1]) {
    piece('Life support pack', [side*.107, 1.298, -.225], [.38, .89, .72], evaYellow);
    piece('Life support pack', [side*.108, 1.385, -.255], [.39, .13, .84], evaSteel);
    piece('Life support pack', [side*.108, 1.207, -.255], [.39, .13, .84], evaSteel);

    const hand = side < 0 ? 'Left' : 'Right';
    piece(hand + ' pauldron', [side*.247, 1.435, .021], [1.08, .82, 1.13], evaYellow);
    piece(hand + ' vambrace', [side*.278, 1.06, .031], [1.12, .94, 1.19], evaCoal);
    piece(hand + ' vambrace', [side*.282, 1.067, .088], [.62, .57, .42], evaSteel);
    piece(hand + ' thigh plate', [side*.102, .767, .077], [1.09, 1.01, 1.12], evaCoal);
    piece(hand + ' thigh plate', [side*.137, .773, .111], [.53, .72, .42], evaYellow);
    piece(hand + ' knee guard', [side*.103, .541, .078], [1.07, 1.0, 1.12], evaSteel);
    piece(hand + ' greave', [side*.103, .361, .052], [1.13, .94, 1.16], evaCoal);
    piece(hand + ' greave', [side*.103, .355, .10], [.63, .70, .49], evaYellow);

    piece(hand + ' boot', [side*.103, .132, .038], [1.11, 1, 1.11], evaCoal);
    piece(hand + ' toe cap', [side*.103, .083, .139], [1.04, .91, 1.13], evaYellow);
    piece(hand + ' toe cap', [side*.103, .048, .119], [1.16, .33, 1.46], evaSteel);
  }
  return pieces;
}

const arilGearIds = {
  helmet: 'b07c855e-79ac-4c5c-b7b7-aa8df9b1a987',
  armor: '490501c8-baea-4734-b0a5-62a0cd6bd1d6',
  arms: '13814aae-488c-48c0-80a2-5501cb76343c',
  legs: 'f4255f29-7e56-424e-9d1f-9ef52c7458a5',
  backpack: '173269f1-e6fe-494a-99df-e390a63dac84',
};

function createPlayerViewer(canvas, credit, { showAnimationStatus = true } = {}) {
  let gl;
  let angle = .32;
  let outfit = {};
  let drawParts;
  let load;
  const message = canvas.parentElement.querySelector('[data-player-message]');
  const motionButton = canvas.parentElement.querySelector('[data-player-motion]');
  let local;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let motion = stillStanding;
  let visibleCanvas = canvas;
  let inView = false;
  let frame;
  let elapsed = 0;
  let lastTime;
  let motionRequested = false;
  try { motionRequested = localStorage.getItem('archverse-standing-motion') === 'play'; } catch {}
  const motionEnabled = () => motionRequested || !reducedMotion.matches;
  let lastStep = -1;
  const observer = new IntersectionObserver((entries) => {
    const entry = entries.find((item) => item.target === visibleCanvas);
    if (entry) {
      inView = entry.isIntersecting;
      syncIdle();
    }
  });
  observer.observe(canvas);

  function drawStanding() {
    if (local?.canvas.isConnected && local.viewer) local.viewer.render(motion);
    else drawParts?.(motion);
  }

  function animate(now) {
    frame = undefined;
    if (lastTime !== undefined) elapsed += Math.min(now - lastTime, 200);
    lastTime = now;
    const step = Math.floor(elapsed / 42);
    if (step !== lastStep) {
      lastStep = step;
      motion = standingIdle(elapsed / 1000);
      drawStanding();
    }
    syncIdle();
  }

  function syncIdle() {
    const ready = Boolean(drawParts || local?.viewer);
    const enabled = motionEnabled();
    const hideButton = !ready || enabled;
    if (motionButton && motionButton.hidden !== hideButton) motionButton.hidden = hideButton;
    if (ready && enabled && inView && !document.hidden) {
      frame ??= requestAnimationFrame(animate);
    } else {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = lastTime = undefined;
      lastStep = -1;
    }
  }

  function watchCanvas(next) {
    observer.unobserve(visibleCanvas);
    visibleCanvas = next;
    inView = false;
    observer.observe(next);
    syncIdle();
  }

  document.addEventListener('visibilitychange', syncIdle);
  reducedMotion.addEventListener('change', syncIdle);
  motionButton?.addEventListener('click', () => {
    motionRequested = true;
    try { localStorage.setItem('archverse-standing-motion', 'play'); } catch {}
    const rect = visibleCanvas.getBoundingClientRect();
    inView = rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight;
    syncIdle();
  });

  function isArilOutfit() {
    return outfit.arilAvailable === true && !outfit.gear?.boots &&
      Object.entries(arilGearIds).every(([slot, id]) => outfit.gear?.[slot]?.id === id);
  }

  function renderPlayer() {
    const id = outfit.previewModel ?? outfit.localModel ?? (isArilOutfit() ? 'aril' : null);
    if (id !== (local?.id ?? null)) {
      const previous = local;
      local = undefined;
      if (previous?.canvas.isConnected) {
        previous.canvas.replaceWith(canvas);
        watchCanvas(canvas);
      }
      previous?.viewer?.dispose?.();
      if (credit) {
        credit.hidden = true;
        credit.textContent = '';
      }
      if (message) message.hidden = true;
      if (id) {
        const next = { id, canvas: canvas.cloneNode(false) };
        next.canvas.dataset.modelSource = id === 'aril' ? 'aril-export' : 'dressing-room-export';
        const url = outfit.previewModel ?? (id === 'aril' ? '/player-models/aril.glb' : '/player-models/library/' + id + '.glb');
        const clipAvailable = id === 'aril' && outfit.arilStandingAvailable === true;
        local = next;
        import('/player-models/aril-viewer.js').then(({ createArilViewer }) => {
          if (local === next) return createArilViewer(next.canvas, clipAvailable, url);
        }).then((viewer) => {
          if (local !== next) {
            viewer?.dispose?.();
            return;
          }
          next.viewer = viewer;
          renderPlayer();
        }).catch(() => {
          if (local === next && message) {
            message.textContent = 'The local armor model could not load. Showing the outfit preview.';
            message.hidden = false;
          }
        });
      }
    }
    if (local?.viewer) {
      if (canvas.isConnected) {
        local.viewer.render(motion);
        canvas.replaceWith(local.canvas);
        watchCanvas(local.canvas);
      }
      if (message) {
        message.textContent = local.viewer.usesClip ? 'Local Standing clip' : 'Local Standing idle';
        message.hidden = !showAnimationStatus;
      }
      if (credit) {
        const name = outfit.modelName ?? 'Aril';
        credit.textContent = name + ' model from SC Dressing Room · © Cloud Imperium Rights LLC and Ltd.';
        credit.hidden = false;
      }
      return;
    }
    drawStanding();
    syncIdle();
  }


  function init(bytes) {
    gl = canvas.getContext('webgl', { alpha: true, antialias: true });
    if (!gl) throw new Error('3D display unavailable');
    const header = new DataView(bytes);
    const jsonLength = header.getUint32(12, true);
    const model = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, jsonLength)));
    const binary = 28 + jsonLength;
    const program = gl.createProgram();
    const compile = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    };
    compile(gl.VERTEX_SHADER, `
      attribute vec3 position, normal;
      uniform vec3 offset;
      uniform float angle, jointAngle, idleLean;
      uniform vec3 jointShift;
      uniform vec3 gearScale;
      vec3 flex(vec3 p) {
        float c = cos(jointAngle), s = sin(jointAngle);
        return vec3(p.x, c*p.y-s*p.z, s*p.y+c*p.z);
      }
      varying float light;
      vec3 rotate(vec3 p) {
        float c = cos(angle), s = sin(angle);
        return vec3(c*p.x+s*p.z, p.y, -s*p.x+c*p.z);
      }
      vec3 lean(vec3 p) {
        float c = cos(idleLean), s = sin(idleLean);
        return vec3(c*p.x-s*p.y, s*p.x+c*p.y, p.z);
      }
      void main() {
        vec3 body = flex(position*gearScale+offset)+jointShift;
        vec3 p = rotate(lean(body-vec3(0.,.94,0.))+vec3(0.,.03,0.));
        vec3 n = rotate(lean(flex(normal)));
        light = .48+.52*max(0., dot(n, normalize(vec3(-.45,.75,1.))));
        gl_Position = vec4(p.x*1.04, (p.y-.14*p.z)*.96, -p.z*.75, 1.);
      }`);
    compile(gl.FRAGMENT_SHADER, `
      precision mediump float;
      uniform vec3 color;
      varying float light;
      void main() { gl_FragColor = vec4(color*light, 1.); }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const attributes = Object.fromEntries(['position','normal'].map(name => [name, gl.getAttribLocation(program, name)]));
    const uniforms = Object.fromEntries(['offset','angle','color','jointAngle','idleLean','jointShift','gearScale'].map(name => [name, gl.getUniformLocation(program, name)]));
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(bytes, binary), gl.STATIC_DRAW);
    const indices = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(bytes, binary), gl.STATIC_DRAW);
    const accessor = (id) => {
      const a = model.accessors[id];
      return { count: a.count, offset: (a.byteOffset ?? 0) + (model.bufferViews[a.bufferView].byteOffset ?? 0) };
    };
    const baseParts = model.nodes[0].children.flatMap((id) => {
      const group = model.nodes[id];
      const slot = ({ chest: 'armor' })[group.extras.slot] ?? group.extras.slot;
      return group.children.map((child) => {
        const node = model.nodes[child];
        const primitive = model.meshes[node.mesh].primitives[0];
        return { slot, joint: bindJoint(node.name, slot), name: node.name, offset: node.translation, material: primitive.material,
          color: model.materials[primitive.material].pbrMetallicRoughness.baseColorFactor.slice(0, 3),
          position: accessor(primitive.attributes.POSITION), normal: accessor(primitive.attributes.NORMAL),
          indices: accessor(primitive.indices) };
      });
    });
    const parts = [...baseParts, ...industrialParts(baseParts)];
    gl.enable(gl.DEPTH_TEST);
    for (const location of Object.values(attributes)) gl.enableVertexAttribArray(location);
    drawParts = (idle) => {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const frames = standingTransforms(idle);
      gl.uniform1f(uniforms.angle, angle);
      for (const part of parts) {
        const equipment = outfit.gear?.[part.slot];
        const fallback = outfit[['arms', 'legs'].includes(part.slot) ? 'armor' : part.slot];
        const style = equipment && fallback === 'none' ? 'standard' : fallback;
        if (Boolean(part.industrial) !== (style === 'industrial')) continue;
        const weight = equipment?.weight;
        const thickness = weight === 'heavy' ? 1.23 : weight === 'light' ? .87 : 1;
        const [jointAngle, dy, dz] = frames[part.joint];
        gl.uniform1f(uniforms.jointAngle, jointAngle);
        const planted = ['thigh', 'shin', 'foot'].includes(part.joint);
        gl.uniform1f(uniforms.idleLean, planted ? 0 : .065 * idle.balance);
        gl.uniform3f(uniforms.jointShift, 0, dy, dz);
        const [sx, sy, sz] = part.scale ?? [thickness, 1, thickness];
        gl.uniform3f(uniforms.gearScale, sx, sy, sz);
        const baseSuit = style === 'none' && (part.name === 'Helmet shell' || part.name.endsWith(' boot'));
        if (style === 'none' && !baseSuit) continue;
        const color = baseSuit ? [.12, .17, .22] : part.material === 2 ? part.color
          : style === 'stealth' ? part.color.map((c) => c * .42 + .05)
          : style === 'rescue' ? [.92, .46, .19] : part.color;
        gl.uniform3fv(uniforms.color, color);
        gl.uniform3fv(uniforms.offset, part.offset);
        for (const [name, location] of Object.entries(attributes)) {
          gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 0, part[name].offset);
        }
        gl.drawElements(gl.TRIANGLES, part.indices.count, gl.UNSIGNED_SHORT, part.indices.offset);
      }
    };
  }

  let pointer;
  canvas.addEventListener('pointerdown', (event) => {
    pointer = { id: event.pointerId, x: event.clientX };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (pointer?.id !== event.pointerId) return;
    angle += (event.clientX - pointer.x) * .018;
    pointer.x = event.clientX;
    drawStanding();
  });
  canvas.addEventListener('lostpointercapture', () => { pointer = undefined; });
  canvas.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    angle += event.key === 'ArrowLeft' ? -.25 : .25;
    drawStanding();
  });
  return (next) => {
    const changed = next.previewModel !== outfit.previewModel || JSON.stringify(next) !== JSON.stringify(outfit);
    outfit = next;
    if (!load) {
      load = fetch('/player.glb').then((response) => {
        if (!response.ok) throw new Error('Could not load the player model');
        return response.arrayBuffer();
      }).then((bytes) => {
        init(bytes);
        if (message) message.hidden = true;
        renderPlayer();
      }).catch(() => {
        if (message) message.textContent = '3D player view is unavailable.';
      });
    } else if (changed) renderPlayer();
  };
}

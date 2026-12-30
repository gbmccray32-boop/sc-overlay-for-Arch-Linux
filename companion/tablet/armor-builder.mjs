import { readFileSync } from 'node:fs';
import { Matrix4, Quaternion, Vector3 } from 'three';

export const armorBuildSlots = {
  undersuit: 'Char_Armor_Undersuit', helmet: 'Char_Armor_Helmet', armor: 'Char_Armor_Torso',
  arms: 'Char_Armor_Arms', legs: 'Char_Armor_Legs', backpack: 'Char_Armor_Backpack',
};
const supportedExtensions = new Set(['KHR_mesh_quantization', 'KHR_texture_transform']);

function readGlb(file, { direct = false, savedGear } = {}) {
  const bytes = readFileSync(file);
  if (bytes.length < 28 || bytes.toString('ascii', 0, 4) !== 'glTF' ||
      bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) throw new Error('Invalid local armor model.');
  const end = bytes.readUInt32LE(12) + 20;
  const doc = JSON.parse(bytes.toString('utf8', 20, end));
  if (doc.buffers.length !== 1 || doc.buffers[0].uri ||
      (doc.extensionsUsed ?? []).some(name => !supportedExtensions.has(name))) throw new Error('Unsupported local armor model.');
  const roots = doc.scenes[doc.scene ?? 0].nodes;
  const rig = roots.find(index => /^rig:/.test(doc.nodes[index].name));
  if (rig === undefined && !direct) throw new Error('No compatible Standing rig was found.');
  const parents = new Map(doc.nodes.flatMap((node, id) => (node.children ?? []).map(child => [child, id])));
  const bones = new Map();
  function visit(index) {
    const node = doc.nodes[index];
    if (node.extras?.scdr?.kind === 'bone') bones.set(node.name, index);
    for (const child of node.children ?? []) visit(child);
  }
  if (rig !== undefined) visit(rig);
  const parts = {};
  const candidates = [...roots, ...[...bones.values()].flatMap(index => doc.nodes[index].children ?? [])];
  for (const [slot, type] of Object.entries(armorBuildSlots)) {
    const nodes = candidates.filter(index => {
      const node = doc.nodes[index];
      return node.extras?.scdr?.slot === type || (savedGear && node.name === type);
    });
    if (!nodes.length) continue;
    const item = doc.nodes[nodes[0]].extras?.scdr;
    const info = item?.item ? { id: item.id, name: item.item }
      : savedGear?.[slot] ?? (slot === 'undersuit' ? { name: 'Original undersuit' } : null);
    if (info) parts[slot] = { ...info, nodes };
  }
  const partRoots = new Set(Object.values(parts).flatMap(part => part.nodes));
  return { doc, rig, parts, partRoots, parents, bones, roots, binary: bytes.subarray(end + 8) };
}

export function readArmorParts(file, savedGear) {
  const model = readGlb(file, { savedGear });
  return {
    rig: model.doc.nodes[model.rig].name,
    gear: Object.fromEntries(Object.entries(model.parts).map(([slot, { id, name }]) => [slot, { id, name }])),
  };
}

function world(model, index) {
  const node = model.doc.nodes[index];
  const local = node.matrix ? new Matrix4().fromArray(node.matrix)
    : new Matrix4().compose(new Vector3().fromArray(node.translation ?? [0, 0, 0]),
      new Quaternion().fromArray(node.rotation ?? [0, 0, 0, 1]), new Vector3().fromArray(node.scale ?? [1, 1, 1]));
  const parent = model.parents.get(index);
  return parent === undefined ? local : local.premultiply(world(model, parent));
}

function swatchColor(value) {
  if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) return null;
  return [1, 3, 5].map(offset => {
    const v = parseInt(value.slice(offset, offset + 2), 16) / 255;
    return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4);
  });
}

function importWardrobePart(source, base) {
  const model = readGlb(source.file, { direct: true });
  const { doc } = model;
  const swatch = swatchColor(source.swatch);
  for (const item of doc.materials ?? []) {
    const name = (item.name ?? '').toLowerCase();
    const tint = source.colors?.[name];
    const base = tint?.color ?? [.43, .46, .49];
    const visor = /glass|visor/.test(name);
    const color = visor ? [.035, .054, .070] : swatch && (tint?.layered || !tint)
      ? swatch.map((value, channel) => value * .74 + base[channel] * .26) : base;
    item.pbrMetallicRoughness ??= {
      baseColorFactor: [...color.map(value => Math.max(.016, Math.min(1, value))), 1],
      metallicFactor: visor ? .46 : .16,
      roughnessFactor: visor ? .29 : .69,
    };
  }

  for (const mesh of doc.meshes) {
    for (const part of mesh.primitives) {
      delete part.attributes.COLOR_0;
      if (source.slot === 'backpack') {
        delete part.attributes.JOINTS_0;
        delete part.attributes.WEIGHTS_0;
      }
    }
  }
  const parts = [];
  const jointNames = new Map();
  const appendMatrices = matrices => {
    const data = Buffer.alloc(64 * matrices.length);
    matrices.forEach((matrix, index) => matrix.elements.forEach((value, i) => data.writeFloatLE(value, index * 64 + i * 4)));
    const bufferView = doc.bufferViews.push({ buffer: 0, byteOffset: model.binary.length, byteLength: data.length }) - 1;
    model.binary = Buffer.concat([model.binary, data]);
    return doc.accessors.push({ bufferView, componentType: 5126, count: matrices.length, type: 'MAT4' }) - 1;
  };
  const count = doc.nodes.length;
  for (let i = 0; i < count; i++) {
    const node = doc.nodes[i];
    if (node.mesh === undefined) continue;
    const transform = world(model, i);
    const part = { mesh: node.mesh };
    if (source.slot === 'backpack') {
      // Backpack delivery meshes use attachment coordinates, with X across,
      // Y along the back, and positive Z extending behind the character.
      const female = base.doc.nodes[base.rig].name === 'rig:female';
      const mount = new Matrix4().makeTranslation(0, female ? 1.40 : 1.44, female ? .105 : .13);
      part.matrix = world(base, base.bones.get('Spine2')).invert().multiply(mount).toArray();
    } else if (node.skin !== undefined) {
      const skin = doc.skins[node.skin];
      const accessor = doc.accessors[skin.inverseBindMatrices];
      const view = doc.bufferViews[accessor.bufferView];
      const offset = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
      const stride = view.byteStride ?? 64;
      const origin = world(model, skin.skeleton ?? skin.joints[0]);
      const alignment = new Matrix4().makeTranslation(origin.elements[12], origin.elements[13], origin.elements[14]);
      // Source inverse bind matrices already apply the mesh's Z-up conversion.
      // Translate the garment's local pivot in that coordinate frame.
      const meshFrame = transform.clone().invert().multiply(alignment).multiply(transform);
      const matrices = skin.joints.map((joint, index) => {
        let target = joint;
        while (target !== undefined && !base.bones.has(doc.nodes[target].name)) target = model.parents.get(target);
        if (target === undefined) throw new Error('This wardrobe piece has incompatible joints.');
        jointNames.set(joint, doc.nodes[target].name);
        const inverse = new Matrix4().fromArray(Array.from({ length: 16 }, (_, j) =>
          model.binary.readFloatLE(offset + index * stride + j * 4)));
        if (target !== joint) inverse.premultiply(world(model, target).invert().multiply(world(model, joint)));
        return inverse.multiply(meshFrame);
      });
      part.skin = doc.skins.push({ joints: skin.joints, inverseBindMatrices: appendMatrices(matrices) }) - 1;
    } else {
      part.matrix = transform.toArray();
    }
    parts.push(doc.nodes.push(part) - 1);
  }
  if (!parts.length) throw new Error('The selected Dressing Room mesh is empty.');
  const root = doc.nodes.push({ name: armorBuildSlots[source.slot], children: parts }) - 1;
  return { ...model, direct: true, deliveryRig: source.rig ?? 'rig:male', jointNames, parts: {
    [source.slot]: { id: source.id, name: source.name, nodes: [root] },
  } };
}

export function assembleArmor(files, selection, baseFile, savedId) {
  const loaded = new Map();
  const undersuit = files.get(selection.undersuit);
  function source(id) {
    if (!loaded.has(id)) {
      const path = files.get(id);
      loaded.set(id, typeof path === 'string' ? readGlb(path)
        : path.savedGear ? readGlb(path.file, { savedGear: path.savedGear })
        : importWardrobePart(path, base));
    }
    return loaded.get(id);
  }
  const base = savedId ? source(savedId)
    : typeof undersuit === 'string' ? source(selection.undersuit) : readGlb(baseFile);

  const out = { asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [] }],
    buffers: [{ byteLength: 0 }], nodes: [], bufferViews: [], accessors: [], meshes: [],
    skins: [], materials: [], textures: [], images: [], samplers: [] };
  const buffers = [];
  const maps = new Map();
  const used = new Set();
  const required = new Set();

  function copy(model, type, index) {
    if (index === undefined) return undefined;
    if (!maps.has(model)) {
      maps.set(model, new Map());
      for (const name of model.doc.extensionsUsed ?? []) used.add(name);
      for (const name of model.doc.extensionsRequired ?? []) required.add(name);
    }
    const cache = maps.get(model);
    const key = type + ':' + index;
    if (cache.has(key)) return cache.get(key);
    const next = structuredClone(model.doc[type][index]);
    const id = out[type].length;
    out[type].push(next);
    cache.set(key, id);
    const ref = (kind, object, field) => {
      if (object?.[field] !== undefined) object[field] = copy(model, kind, object[field]);
    };
    const refs = (kind, entries) => entries?.map(entry => copy(model, kind, entry));
    const texture = value => ref('textures', value, 'index');

    switch (type) {
      case 'nodes':
        if (next.children) next.children = refs('nodes', next.children.filter(child => !model.partRoots?.has(child)));
        ref('meshes', next, 'mesh');
        ref('skins', next, 'skin');
        break;
      case 'skins':
        ref('accessors', next, 'inverseBindMatrices');
        next.joints = next.joints.map(joint => {
          const name = model.jointNames?.get(joint) ?? model.doc.nodes[joint].name;
          const matched = model === base ? joint : base.bones.get(name);
          if (matched === undefined) throw new Error('The selected piece has incompatible bones.');
          return copy(base, 'nodes', matched);
        });
        delete next.skeleton;
        break;
      case 'meshes':
        for (const part of next.primitives) {
          for (const attr of [part.attributes, ...(part.targets ?? [])]) {
            for (const name of Object.keys(attr)) ref('accessors', attr, name);
          }
          ref('accessors', part, 'indices');
          ref('materials', part, 'material');
        }
        break;
      case 'materials':
        texture(next.pbrMetallicRoughness?.baseColorTexture);
        texture(next.pbrMetallicRoughness?.metallicRoughnessTexture);
        texture(next.normalTexture);
        texture(next.occlusionTexture);
        texture(next.emissiveTexture);
        break;
      case 'textures':
        ref('images', next, 'source');
        ref('samplers', next, 'sampler');
        break;
      case 'accessors':
      case 'images':
        ref('bufferViews', next, 'bufferView');
        break;
      case 'bufferViews': {
        const start = next.byteOffset ?? 0;
        const end = start + next.byteLength;
        if (end > model.binary.length) throw new Error('Incomplete local armor geometry.');
        buffers.push(model.binary.subarray(start, end));
        next.byteOffset = out.buffers[0].byteLength;
        const padding = (4 - next.byteLength % 4) % 4;
        if (padding) buffers.push(Buffer.alloc(padding));
        out.buffers[0].byteLength += next.byteLength + padding;
        break;
      }
    }
    return id;
  }

  const scene = out.scenes[0];
  scene.nodes.push(copy(base, 'nodes', base.rig));
  const gear = {};
  for (const [slot, id] of Object.entries(selection)) {
    if (!id) continue;
    const model = source(id);
    const part = model.parts[slot];
    const rig = model.direct ? model.deliveryRig : model.doc.nodes[model.rig].name;
    if (!part || rig !== base.doc.nodes[base.rig].name) {
      throw new Error('Choose pieces from the same body rig.');
    }
    for (const root of part.nodes) {
      const index = copy(model, 'nodes', root);
      const joint = slot === 'helmet' ? 'Head' : slot === 'backpack' ? 'Spine2' : '';
      const item = model.doc.nodes[root];
      const next = out.nodes[index];
      next.extras = { ...next.extras, scdr: { ...next.extras?.scdr, slot: armorBuildSlots[slot],
        id: part.id, item: part.name } };
      const oldBone = model.bones.get(joint);
      const attached = oldBone !== undefined && model.parents.get(root) === oldBone;
      if (joint && ((model.direct && slot === 'backpack') || attached || item.extras?.scdr?.skinned === false)) {
        const newBone = copy(base, 'nodes', base.bones.get(joint));
        if (!attached && !model.direct) {
          delete next.translation;
          delete next.rotation;
          delete next.scale;
          next.matrix = world(model, oldBone).invert().multiply(world(model, root)).toArray();
        }
        (out.nodes[newBone].children ??= []).push(index);
      } else {
        scene.nodes.push(index);
      }
    }
    gear[slot] = { id: part.id, name: part.name };
  }

  if (used.size) out.extensionsUsed = [...used];
  if (required.size) out.extensionsRequired = [...required];
  const json = JSON.stringify(out);
  const metadata = Buffer.from(json + ' '.repeat((4 - Buffer.byteLength(json) % 4) % 4));
  const header = Buffer.alloc(20), binary = Buffer.alloc(8);
  header.write('glTF');
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(28 + metadata.length + out.buffers[0].byteLength, 8);
  header.writeUInt32LE(metadata.length, 12);
  header.write('JSON', 16);
  binary.writeUInt32LE(out.buffers[0].byteLength, 0);
  binary.write('BIN\0', 4);
  return { model: Buffer.concat([header, metadata, binary, ...buffers]), gear };
}

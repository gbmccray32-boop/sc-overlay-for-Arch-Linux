import {
  AmbientLight, AnimationClip, AnimationMixer, Box3, DirectionalLight, OrthographicCamera, PropertyBinding, Quaternion, Scene, Vector3, WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const xAxis = new Vector3(1, 0, 0);
const zAxis = new Vector3(0, 0, 1);

async function loadStandingClip(loader, character) {
  try {
    const { animations } = await loader.loadAsync('/player-models/aril-standing.glb');
    const clip = animations.find(({ name }) => /standing|idle/i.test(name)) ??
      (animations.length === 1 ? animations[0] : null);
    if (!clip || clip.duration <= 0) return null;
    const tracks = clip.tracks.filter((track) => {
      const { nodeName, propertyName } = PropertyBinding.parseTrackName(track.name);
      return character.getObjectByName(nodeName)?.isBone &&
        ['position', 'quaternion', 'scale'].includes(propertyName);
    });
    return tracks.length ? new AnimationClip('Standing', clip.duration, tracks) : null;
  } catch {
    return null;
  }
}

export async function createArilViewer(canvas, standingAvailable = false, modelUrl = '/player-models/aril.glb') {
  const loader = new GLTFLoader();
  const { scene: character } = await (modelUrl instanceof ArrayBuffer
    ? loader.parseAsync(modelUrl, '') : loader.loadAsync(modelUrl));
  const scene = new Scene();
  scene.add(character, new AmbientLight(0xe4f2ff, 1.55));
  const key = new DirectionalLight(0xffedd3, 2.65);
  key.position.set(-2, 4, -3);
  const fill = new DirectionalLight(0xa1d9ff, 1.15);
  fill.position.set(1, 2, 3);
  scene.add(key, fill);
  scene.updateMatrixWorld(true);

  const names = ['Spine2', 'Head', 'LeftArm', 'LeftForeArm', 'RightArm', 'RightForeArm'];
  const bones = new Map(names.map(name => [name, character.getObjectByName(name)]));
  // glTF marks a joint as a Bone only when a selected garment uses it in a skin.
  // Unused rig joints still carry transforms for the Standing pose and attachments.
  if ([...bones.values()].some(bone => !bone?.parent)) throw new Error('The local armor rig is incomplete.');

  // The export's rigid pieces have world transforms but no joint weights.
  // Reparent them at the exported position so they follow the articulated body.
  for (const node of [...character.children]) {
    const joint = node.name.startsWith('Char_Armor_Helmet') ? 'Head'
      : node.name.startsWith('Char_Armor_Backpack') ? 'Spine2' : null;
    if (!joint) continue;
    let skinned = false;
    node.traverse(part => { if (part.isSkinnedMesh) skinned = true; });
    if (!skinned) bones.get(joint).attach(node);
  }
  character.traverse(part => {
    if (part.isSkinnedMesh) part.frustumCulled = false;
  });

  const standing = standingAvailable ? await loadStandingClip(loader, character) : null;
  const mixer = standing ? new AnimationMixer(character) : null;
  if (mixer) mixer.clipAction(standing).play();
  const rest = new Map([...bones].map(([name, bone]) => [name, bone.quaternion.clone()]));
  const localAxis = new Vector3();
  const worldQuaternion = new Quaternion();
  const rotation = new Quaternion();
  const camera = new OrthographicCamera(-1, 1, 1, -1, .01, 12);
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setSize(canvas.width, canvas.height, false);
  let angle = .35;
  let pointer;
  const bounds = new Box3().setFromObject(character, true).expandByScalar(.035);
  const target = bounds.getCenter(new Vector3());
  const projected = new Vector3();

  function turnBone(name, radians, axis = xAxis) {
    if (!radians) return;
    const bone = bones.get(name);
    bone.parent.getWorldQuaternion(worldQuaternion).invert();
    localAxis.copy(axis).applyQuaternion(worldQuaternion);
    bone.quaternion.premultiply(rotation.setFromAxisAngle(localAxis, radians));
    bone.updateWorldMatrix(true, false);
  }

  function poseStanding({ breath, balance, settle }) {
    for (const [boneName, bone] of bones) bone.quaternion.copy(rest.get(boneName));
    turnBone('Spine2', .034 * breath);
    turnBone('Spine2', .065 * balance, zAxis);
    turnBone('Head', -.024 * breath + .049 * settle);
    turnBone('Head', -.038 * balance, zAxis);
    turnBone('LeftArm', .084 * settle + .023 * breath);
    turnBone('RightArm', .073 * settle - .020 * breath);
    turnBone('LeftForeArm', -.057 * settle);
    turnBone('RightForeArm', -.049 * settle);
    scene.updateMatrixWorld(true);
  }

  function draw() {
    camera.position.set(target.x + 3.4 * Math.sin(angle), target.y + .612,
      target.z - 3.4 * Math.cos(angle));
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
    let halfWidth = 0;
    let halfHeight = 0;
    for (const x of [bounds.min.x, bounds.max.x]) {
      for (const y of [bounds.min.y, bounds.max.y]) {
        for (const z of [bounds.min.z, bounds.max.z]) {
          projected.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
          halfWidth = Math.max(halfWidth, Math.abs(projected.x));
          halfHeight = Math.max(halfHeight, Math.abs(projected.y));
        }
      }
    }
    const aspect = canvas.width / canvas.height;
    const span = Math.max(halfWidth / aspect, halfHeight) * 1.07;
    camera.left = -span * aspect;
    camera.right = span * aspect;
    camera.top = span;
    camera.bottom = -span;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  }

  canvas.addEventListener('pointerdown', (event) => {
    pointer = { id: event.pointerId, x: event.clientX };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (pointer?.id !== event.pointerId) return;
    angle += (event.clientX - pointer.x) * .018;
    pointer.x = event.clientX;
    draw();
  });
  canvas.addEventListener('lostpointercapture', () => { pointer = undefined; });
  canvas.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    angle += event.key === 'ArrowLeft' ? -.25 : .25;
    draw();
  });

  return {
    usesClip: Boolean(mixer),
    dispose() {
      mixer?.stopAllAction();
      const materials = new Set();
      const geometries = new Set();
      const skeletons = new Set();
      const textures = new Set();
      character.traverse((part) => {
        if (part.geometry) geometries.add(part.geometry);
        if (part.skeleton) skeletons.add(part.skeleton);
        for (const material of [part.material].flat()) {
          if (material) materials.add(material);
        }
      });
      for (const material of materials) {
        for (const value of Object.values(material)) {
          if (value?.isTexture) textures.add(value);
        }
        material.dispose();
      }
      for (const texture of textures) {
        texture.image?.close?.();
        texture.dispose();
      }
      for (const geometry of geometries) geometry.dispose();
      for (const skeleton of skeletons) skeleton.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
    render(idle) {
      if (mixer) {
        mixer.setTime(idle.seconds % standing.duration);
        scene.updateMatrixWorld(true);
      } else {
        poseStanding(idle);
      }
      draw();
    },
  };
}

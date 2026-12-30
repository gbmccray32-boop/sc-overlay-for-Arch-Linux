import { AmbientLight, Box3, DirectionalLight, Group, MeshStandardMaterial, OrthographicCamera,
  Scene, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export function createShipModelSurface() {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true });
  renderer.setSize(352, 352, false);
  const scene = new Scene();
  const surface = new MeshStandardMaterial({ color: 0xffffff, metalness: .06, roughness: .68 });
  scene.add(new AmbientLight(0xffffff, .75));
  const key = new DirectionalLight(0xffffff, 2.55);
  key.position.set(-3, 5, -4);
  const rim = new DirectionalLight(0xffffff, 1.25);
  rim.position.set(2, 3, 4);
  scene.add(key, rim);
  const camera = new OrthographicCamera(-1.9, 1.9, 1.9, -1.9, .1, 12);
  // Showroom models face negative Z. Project that axis directly up the display.
  camera.up.set(0, 0, -1);
  camera.position.set(0, 5, 0);
  camera.lookAt(0, 0, 0);
  const loader = new GLTFLoader();

  function release(model) {
    const geometries = new Set();
    const materials = new Set();
    model.traverse((part) => {
      if (part.geometry) geometries.add(part.geometry);
      for (const material of [part.material].flat()) if (material && material !== surface) materials.add(material);
    });
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
  }

  return {
    async load(id, signal) {
      const response = await fetch('/ship-models/' + id + '.glb', { signal });
      if (!response.ok) throw new Error('The local ship model is unavailable.');
      const data = await response.arrayBuffer();
      signal.throwIfAborted();
      const { scene: model } = await loader.parseAsync(data, '');
      if (signal.aborted) {
        release(model);
        signal.throwIfAborted();
      }
      const bounds = new Box3().setFromObject(model, true);
      const size = bounds.getSize(new Vector3());
      const span = Math.max(Math.hypot(size.x, size.z), size.y * 1.8, .0001);
      if (bounds.isEmpty()) {
        release(model);
        throw new Error('The ship model is empty.');
      }
      const center = bounds.getCenter(new Vector3());
      const previousMaterials = new Set();
      model.traverse((part) => {
        if (!part.isMesh) return;
        for (const material of [part.material].flat()) if (material) previousMaterials.add(material);
        part.material = surface;
      });
      for (const material of previousMaterials) material.dispose();
      const normalized = new Group();
      normalized.add(model);
      normalized.position.copy(center).multiplyScalar(-3.2 / span);
      normalized.scale.setScalar(3.2 / span);
      const tilt = new Group();
      tilt.add(normalized);
      const overhead = document.createElement('canvas');
      overhead.width = renderer.domElement.width;
      overhead.height = renderer.domElement.height;
      const context = overhead.getContext('2d');
      let lastAngle;
      return {
        view(pitch) {
          if (renderer.getContext().isContextLost()) return null;
          if (lastAngle !== pitch) {
            tilt.rotation.x = pitch;
            scene.add(tilt);
            renderer.render(scene, camera);
            scene.remove(tilt);
            context.clearRect(0, 0, overhead.width, overhead.height);
            context.drawImage(renderer.domElement, 0, 0);
            lastAngle = pitch;
          }
          return overhead;
        },
        dispose() { release(model); },
      };
    },
  };
}

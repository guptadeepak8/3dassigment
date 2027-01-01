import {
  forwardRef,
  memo,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ProductSchema } from '../../core/schema/types';
import { getActiveSections } from '../../core/state/serialization';
import type { ConfiguratorState } from '../../core/state/types';
import { loadCachedImage } from '../compositor/renderSection2D';
import { composeUvAtlas } from '../compositor/uvAtlasCompositor';
import {
  getCameraPoseForPreset,
  type CameraPresetId,
} from './cameraPresets';
import { ProceduralTableManager } from './proceduralTable';
import { ProceduralWallManager } from './proceduralWalls';

export interface ThreeViewportSnapshot {
  label: string;
  dataUrl: string;
}

export interface ThreeViewportHandle {
  setCameraPreset: (presetId: CameraPresetId) => void;
  captureSnapshots: (presets?: CameraPresetId[]) => ThreeViewportSnapshot[];
}

export interface ThreeViewportProps {
  schema: ProductSchema;
  state: ConfiguratorState;
  selectedSectionId?: string;
  onSelectSection?: (sectionId: string) => void;
  orbitLocked?: boolean;
  onWebglError?: (message: string) => void;
  onModelReadyChange?: (ready: boolean) => void;
  className?: string;
}

const PRESET_LABELS: Record<CameraPresetId, string> = {
  'front-3q': 'Front 3/4 View',
  'rear-3q': 'Back 3/4 View',
  top: 'Top View',
  left: 'Left View',
  right: 'Right View',
};

function disposeObjectSubtree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry?.dispose();
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of materials) {
        if (!mat) continue;
        const stdMat = mat as THREE.MeshStandardMaterial;
        stdMat.map?.dispose();
        stdMat.normalMap?.dispose();
        stdMat.roughnessMap?.dispose();
        stdMat.metalnessMap?.dispose();
        stdMat.dispose();
      }
    }
  });
}

function mapLocalTentPointToSectionId(
  point: THREE.Vector3,
  valanceYThreshold = 1.56
): string {
  const isValance = point.y < valanceYThreshold;
  const suffix = isValance ? 'valance' : 'roof';

  if (Math.abs(point.z) >= Math.abs(point.x)) {
    return point.z >= 0 ? `front-${suffix}` : `back-${suffix}`;
  }
  return point.x >= 0 ? `right-${suffix}` : `left-${suffix}`;
}

export const ThreeViewport = memo(
  forwardRef<ThreeViewportHandle, ThreeViewportProps>(
  function ThreeViewport(
    {
      schema,
      state,
      onSelectSection,
      orbitLocked = false,
      onWebglError,
      onModelReadyChange,
      className,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const schemaRef = useRef(schema);
    const stateRef = useRef(state);
    const onSelectRef = useRef(onSelectSection);
    const onWebglErrorRef = useRef(onWebglError);
    const onModelReadyRef = useRef(onModelReadyChange);

    schemaRef.current = schema;
    stateRef.current = state;
    onSelectRef.current = onSelectSection;
    onWebglErrorRef.current = onWebglError;
    onModelReadyRef.current = onModelReadyChange;

    const engineRef = useRef<{
      renderer: THREE.WebGLRenderer;
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      controls: OrbitControls;
      tentGroup: THREE.Group | null;
      fabricMesh: THREE.Mesh | null;
      fabricMaterial: THREE.MeshStandardMaterial | null;
      metalMaterial: THREE.MeshStandardMaterial | null;
      originalMetalMap: THREE.Texture | null;
      atlasCanvas: HTMLCanvasElement;
      atlasTexture: THREE.CanvasTexture;
      wallManager: ProceduralWallManager;
      tableManager: ProceduralTableManager;
      imageCache: Map<string, HTMLImageElement>;
      syncCounter: number;
      contextLost: boolean;
      applyFrameFinish: (finish: string) => void;
    } | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        setCameraPreset: (presetId: CameraPresetId) => {
          const engine = engineRef.current;
          if (!engine) return;
          const pose = getCameraPoseForPreset(
            presetId,
            schemaRef.current.previewModel.type
          );
          engine.camera.position.set(...pose.position);
          engine.controls.target.set(...pose.target);
          engine.controls.update();
        },
        captureSnapshots: (presets = ['front-3q', 'rear-3q']) => {
          const engine = engineRef.current;
          if (!engine || engine.contextLost) return [];

          const canvas = engine.renderer.domElement;
          const width = Math.max(1, canvas.clientWidth || canvas.width || 800);
          const height = Math.max(1, canvas.clientHeight || canvas.height || 600);
          const snapshotCam = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);

          const results: ThreeViewportSnapshot[] = [];
          try {
            for (const presetId of presets) {
              const pose = getCameraPoseForPreset(
                presetId,
                schemaRef.current.previewModel.type
              );
              snapshotCam.position.set(...pose.position);
              snapshotCam.lookAt(...pose.target);
              snapshotCam.updateMatrixWorld();

              engine.renderer.render(engine.scene, snapshotCam);
              const dataUrl = engine.renderer.domElement.toDataURL('image/png');
              results.push({
                label: PRESET_LABELS[presetId] ?? presetId,
                dataUrl,
              });
            }
          } catch {
            return [];
          }

          return results;
        },
      }),
      []
    );

    const previewModelKey =
      schema.previewModel.type === 'glb'
        ? `glb:${schema.previewModel.modelUrl}`
        : `table:${schema.id}`;

    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      let disposed = false;
      onModelReadyRef.current?.(false);

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: true,
          alpha: false,
          powerPreference: 'high-performance',
        });
      } catch {
        onWebglErrorRef.current?.(
          '3D preview could not start because WebGL is unavailable in this browser. You can still customize your design in the 2D editor and export your PDF.'
        );
        return;
      }

      const initialWidth = Math.max(300, container.clientWidth || 640);
      const initialHeight = Math.max(260, container.clientHeight || 480);

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(initialWidth, initialHeight);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;

      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#FAF9F7');

      const initialPose = getCameraPoseForPreset('front-3q', schema.previewModel.type);
      const camera = new THREE.PerspectiveCamera(
        40,
        initialWidth / initialHeight,
        0.1,
        100
      );
      camera.position.set(...initialPose.position);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.minDistance = 1.6;
      controls.maxDistance = 12;
      controls.maxPolarAngle = Math.PI * 0.485;
      controls.target.set(...initialPose.target);
      controls.enabled = !orbitLocked;
      controls.update();

      const hemiLight = new THREE.HemisphereLight('#FFFFFF', '#CBD5E1', 0.95);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight('#FFFDF8', 1.6);
      keyLight.position.set(5, 8, 6);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 25;
      keyLight.shadow.camera.left = -4;
      keyLight.shadow.camera.right = 4;
      keyLight.shadow.camera.top = 4;
      keyLight.shadow.camera.bottom = -4;
      keyLight.shadow.bias = -0.0005;
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight('#E0F2FE', 0.65);
      fillLight.position.set(-5, 4, -5);
      scene.add(fillLight);

      const groundGeom = new THREE.PlaneGeometry(24, 24);
      const groundMat = new THREE.ShadowMaterial({
        opacity: 0.09,
      });
      const groundMesh = new THREE.Mesh(groundGeom, groundMat);
      groundMesh.rotation.x = -Math.PI / 2;
      groundMesh.receiveShadow = true;
      scene.add(groundMesh);

      const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      const atlasSize = schema.previewModel.type === 'glb' ? schema.previewModel.atlasSize : 2048;
      const atlasCanvas = document.createElement('canvas');
      atlasCanvas.width = atlasSize;
      atlasCanvas.height = atlasSize;

      const atlasTexture = new THREE.CanvasTexture(atlasCanvas);
      atlasTexture.flipY = false;
      atlasTexture.colorSpace = THREE.SRGBColorSpace;
      atlasTexture.anisotropy = maxAnisotropy;

      const wallManager = new ProceduralWallManager(maxAnisotropy);
      const tableManager = new ProceduralTableManager(maxAnisotropy);
      const imageCache = new Map<string, HTMLImageElement>();

      const engineState = {
        renderer,
        scene,
        camera,
        controls,
        tentGroup: null as THREE.Group | null,
        fabricMesh: null as THREE.Mesh | null,
        fabricMaterial: null as THREE.MeshStandardMaterial | null,
        metalMaterial: null as THREE.MeshStandardMaterial | null,
        originalMetalMap: null as THREE.Texture | null,
        atlasCanvas,
        atlasTexture,
        wallManager,
        tableManager,
        imageCache,
        syncCounter: 0,
        contextLost: false,
        applyFrameFinish: (finish: string) => {
          const mat = engineState.metalMaterial;
          if (!mat) return;

          if (finish === 'white') {
            mat.map = null;
            mat.color.set('#F1F5F9');
            mat.metalness = 0.18;
            mat.roughness = 0.36;
          } else if (finish === 'black') {
            mat.map = engineState.originalMetalMap;
            mat.color.set('#1E293B');
            mat.metalness = 0.55;
            mat.roughness = 0.42;
          } else {
            mat.map = engineState.originalMetalMap;
            mat.color.set('#E2E8F0');
            mat.metalness = 0.72;
            mat.roughness = 0.32;
          }
          mat.needsUpdate = true;
        },
      };

      engineRef.current = engineState;

      const syncAllTextures = async () => {
        if (disposed) return;
        const currentToken = ++engineState.syncCounter;
        const curSchema = schemaRef.current;
        const curState = stateRef.current;

        const urlsToLoad = new Set<string>();
        for (const section of curSchema.sections) {
          const secState = curState.sections[section.id];
          if (!secState) continue;
          for (const imgLayer of secState.imageLayers) {
            if (imgLayer.dataUrl) {
              urlsToLoad.add(imgLayer.dataUrl);
            }
          }
        }

        if (urlsToLoad.size > 0) {
          await Promise.all(
            Array.from(urlsToLoad).map((url) =>
              loadCachedImage(url, engineState.imageCache)
            )
          );
        }

        if (disposed || currentToken !== engineState.syncCounter) return;

        if (curSchema.previewModel.type === 'glb') {
          if (engineState.fabricMaterial) {
            composeUvAtlas(curSchema, curState, {
              targetCanvas: engineState.atlasCanvas,
              imageCache: engineState.imageCache,
            });
            engineState.atlasTexture.needsUpdate = true;
          }
          engineState.wallManager.sync(
            curSchema,
            curState,
            engineState.imageCache
          );
          const finish =
            typeof curState.selectedVariants.frameFinish === 'string'
              ? curState.selectedVariants.frameFinish
              : 'silver';
          engineState.applyFrameFinish(finish);
        } else {
          engineState.tableManager.sync(
            curSchema,
            curState,
            engineState.imageCache
          );
        }
      };

      if (schema.previewModel.type === 'procedural-table') {
        scene.add(tableManager.root);
        void syncAllTextures().then(() => {
          if (!disposed) {
            onModelReadyRef.current?.(true);
          }
        });
      } else {
        const loader = new GLTFLoader();
        const modelScale = schema.previewModel.scale;
        const frameMatName = schema.previewModel.frameMaterialName;

        loader.load(
          schema.previewModel.modelUrl,
          (gltf) => {
            if (disposed) {
              disposeObjectSubtree(gltf.scene);
              return;
            }

            const tentGroup = gltf.scene;
            tentGroup.scale.set(...modelScale);

            tentGroup.traverse((child) => {
              if (!(child instanceof THREE.Mesh)) return;
              child.castShadow = true;
              child.receiveShadow = true;

              if (child.name === 'fabric') {
                engineState.fabricMesh = child;
              }

              const materials = Array.isArray(child.material)
                ? child.material
                : [child.material];
              for (const mat of materials) {
                if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
                if (mat.name === 'fabric_Mat') {
                  engineState.fabricMaterial = mat;
                  mat.map = engineState.atlasTexture;
                  mat.color.set('#FFFFFF');
                  mat.roughness = 0.78;
                  mat.metalness = 0.02;
                  mat.needsUpdate = true;
                } else if (mat.name === frameMatName) {
                  engineState.metalMaterial = mat;
                  engineState.originalMetalMap = mat.map;
                }
              }
            });

            tentGroup.add(wallManager.root);
            scene.add(tentGroup);
            engineState.tentGroup = tentGroup;

            void syncAllTextures().then(() => {
              if (!disposed) {
                onModelReadyRef.current?.(true);
              }
            });
          },
          undefined,
          () => {
            if (!disposed) {
              onWebglErrorRef.current?.(
                'Could not load the 3D tent model file. Check your connection or continue editing in the 2D view.'
              );
            }
          }
        );
      }

      const raycaster = new THREE.Raycaster();
      let pointerDownPos: { x: number; y: number } | null = null;

      const onPointerDown = (event: PointerEvent) => {
        pointerDownPos = { x: event.clientX, y: event.clientY };
      };

      const onPointerUp = (event: PointerEvent) => {
        if (!pointerDownPos || !onSelectRef.current) return;
        const dx = event.clientX - pointerDownPos.x;
        const dy = event.clientY - pointerDownPos.y;
        pointerDownPos = null;

        if (Math.hypot(dx, dy) > 6) return;

        const rect = renderer.domElement.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        const ndc = new THREE.Vector2(
          ((event.clientX - rect.left) / rect.width) * 2 - 1,
          -((event.clientY - rect.top) / rect.height) * 2 + 1
        );
        raycaster.setFromCamera(ndc, camera);

        const targets: THREE.Object3D[] = [];
        if (schemaRef.current.previewModel.type === 'glb') {
          if (engineState.fabricMesh) {
            targets.push(engineState.fabricMesh);
          }
          targets.push(...engineState.wallManager.getSelectableMeshes());
        } else {
          targets.push(...engineState.tableManager.getSelectableMeshes());
        }

        const hits = raycaster.intersectObjects(targets, true);
        if (hits.length === 0) return;

        const firstHit = hits[0];
        const directSectionId = firstHit.object.userData?.sectionId;
        if (typeof directSectionId === 'string') {
          const activeIds = new Set(
            getActiveSections(schemaRef.current, stateRef.current).map((s) => s.id)
          );
          if (activeIds.has(directSectionId)) {
            onSelectRef.current(directSectionId);
          }
          return;
        }

        if (
          engineState.fabricMesh &&
          firstHit.object === engineState.fabricMesh &&
          engineState.tentGroup
        ) {
          const localPt = engineState.tentGroup.worldToLocal(
            firstHit.point.clone()
          );
          const threshold =
            schemaRef.current.previewModel.type === 'glb'
              ? (schemaRef.current.previewModel.valanceYThreshold ?? 1.56)
              : 1.56;
          const mappedSectionId = mapLocalTentPointToSectionId(
            localPt,
            threshold
          );
          onSelectRef.current(mappedSectionId);
        }
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      const onContextLost = (event: Event) => {
        event.preventDefault();
        engineState.contextLost = true;
        onWebglErrorRef.current?.(
          'The 3D graphics context was paused by the browser. Reload or tap retry to restore 3D preview.'
        );
      };

      const onContextRestored = () => {
        engineState.contextLost = false;
        void syncAllTextures();
      };

      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener(
        'webglcontextrestored',
        onContextRestored
      );

      const resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (!entry || disposed) return;
        const w = Math.max(240, Math.round(entry.contentRect.width));
        const h = Math.max(220, Math.round(entry.contentRect.height));
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      });
      resizeObserver.observe(container);

      let rafId = 0;
      const animate = () => {
        if (disposed) return;
        rafId = requestAnimationFrame(animate);
        if (!engineState.contextLost) {
          controls.update();
          renderer.render(scene, camera);
        }
      };
      rafId = requestAnimationFrame(animate);

      return () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        resizeObserver.disconnect();

        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener(
          'webglcontextlost',
          onContextLost
        );
        renderer.domElement.removeEventListener(
          'webglcontextrestored',
          onContextRestored
        );

        controls.dispose();
        wallManager.dispose();
        tableManager.dispose();
        atlasTexture.dispose();

        if (engineState.tentGroup) {
          disposeObjectSubtree(engineState.tentGroup);
        }
        groundGeom.dispose();
        groundMat.dispose();

        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
        engineRef.current = null;
      };
    }, [previewModelKey]);

    useEffect(() => {
      const engine = engineRef.current;
      if (!engine) return;
      engine.controls.enabled = !orbitLocked;
    }, [orbitLocked]);

    const visualVariantKey = useMemo(() => {
      const v = state.selectedVariants;
      return `${String(v.frameFinish ?? '')}|${String(v.backWall ?? '')}|${String(v.leftWall ?? '')}|${String(v.rightWall ?? '')}|${String(v.tableSize ?? '')}|${String(v.backStyle ?? '')}`;
    }, [state.selectedVariants]);

    useEffect(() => {
      const engine = engineRef.current;
      if (!engine) return;

      const currentState = stateRef.current;
      let active = true;
      const currentToken = ++engine.syncCounter;

      const runSync = async () => {
        const urls = new Set<string>();
        for (const section of schema.sections) {
          const secState = currentState.sections[section.id];
          if (!secState) continue;
          for (const imgLayer of secState.imageLayers) {
            if (imgLayer.dataUrl) {
              urls.add(imgLayer.dataUrl);
            }
          }
        }

        if (urls.size > 0) {
          await Promise.all(
            Array.from(urls).map((url) =>
              loadCachedImage(url, engine.imageCache)
            )
          );
        }

        if (!active || currentToken !== engine.syncCounter) return;

        if (schema.previewModel.type === 'glb') {
          if (engine.fabricMaterial) {
            composeUvAtlas(schema, currentState, {
              targetCanvas: engine.atlasCanvas,
              imageCache: engine.imageCache,
            });
            engine.atlasTexture.needsUpdate = true;
          }
          engine.wallManager.sync(schema, currentState, engine.imageCache);
          const finish =
            typeof currentState.selectedVariants.frameFinish === 'string'
              ? currentState.selectedVariants.frameFinish
              : 'silver';
          engine.applyFrameFinish(finish);
        } else {
          engine.tableManager.sync(schema, currentState, engine.imageCache);
        }
      };

      void runSync();

      return () => {
        active = false;
      };
    }, [schema, state.sections, visualVariantKey]);

    return (
      <div
        ref={containerRef}
        className={className}
        style={{
          width: '100%',
          height: '100%',
          position: 'relative',
          touchAction: orbitLocked ? 'pan-y' : 'none',
        }}
        data-testid="three-viewport-canvas-host"
      />
    );
  }
)
);

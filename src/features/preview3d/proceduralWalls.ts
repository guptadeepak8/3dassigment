import * as THREE from 'three';
import type { ProductSchema, WallBoundsConfig } from '../../core/schema/types';
import { getSectionCanvasSize } from '../../core/state/serialization';
import type { ConfiguratorState } from '../../core/state/types';
import { renderSingleSectionCanvas } from '../compositor/uvAtlasCompositor';

const DEFAULT_WALL_BOUNDS: WallBoundsConfig = {
  width: 2.36,
  offset: 1.18,
  fullHeight: 1.22,
  halfHeight: 0.66,
};

interface WallSlotResources {
  group: THREE.Group;
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  printedMaterial: THREE.MeshStandardMaterial;
  backingMaterial: THREE.MeshStandardMaterial;
  railMaterial: THREE.MeshStandardMaterial;
  lastHeightMode: string;
}

export class ProceduralWallManager {
  public readonly root = new THREE.Group();
  private readonly slots = new Map<'back-wall' | 'left-wall' | 'right-wall', WallSlotResources>();
  private readonly maxAnisotropy: number;

  constructor(maxAnisotropy = 4) {
    this.root.name = 'procedural-walls-root';
    this.maxAnisotropy = maxAnisotropy;
  }

  private getOrCreateSlot(
    sectionId: 'back-wall' | 'left-wall' | 'right-wall'
  ): WallSlotResources {
    const existing = this.slots.get(sectionId);
    if (existing) return existing;

    const group = new THREE.Group();
    group.name = `wall-group-${sectionId}`;

    const canvas = document.createElement('canvas');
    const texture = new THREE.CanvasTexture(canvas);
    texture.flipY = true;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.maxAnisotropy;

    const printedMaterial = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.78,
      metalness: 0.02,
      side: THREE.FrontSide,
    });

    const backingMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#F1F5F9'),
      roughness: 0.85,
      metalness: 0.02,
      side: THREE.FrontSide,
    });

    const railMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#CBD5E1'),
      roughness: 0.35,
      metalness: 0.75,
    });

    const slot: WallSlotResources = {
      group,
      canvas,
      texture,
      printedMaterial,
      backingMaterial,
      railMaterial,
      lastHeightMode: '',
    };

    this.root.add(group);
    this.slots.set(sectionId, slot);
    return slot;
  }

  private rebuildWallGeometry(
    slot: WallSlotResources,
    schemaId: string,
    sectionId: 'back-wall' | 'left-wall' | 'right-wall',
    variantValue: string,
    bounds: WallBoundsConfig
  ): void {
    while (slot.group.children.length > 0) {
      const child = slot.group.children[0];
      slot.group.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    }

    const wallWidth = bounds.width;
    const isHalf = variantValue === 'half';
    const wallHeight = isHalf ? bounds.halfHeight : bounds.fullHeight;
    const centerY = wallHeight / 2 + 0.01;
    const innerOffset = bounds.offset - 0.004;
    const outerOffset = bounds.offset + 0.004;

    const geomFront = new THREE.PlaneGeometry(wallWidth, wallHeight);
    const geomBack = new THREE.PlaneGeometry(wallWidth, wallHeight);

    if (sectionId === 'back-wall') {
      const isDoubleSided = variantValue === 'full-double';

      const interiorMesh = new THREE.Mesh(geomFront, slot.printedMaterial);
      interiorMesh.position.set(0, centerY, -innerOffset);
      interiorMesh.rotation.y = 0;
      interiorMesh.castShadow = true;
      interiorMesh.receiveShadow = true;
      interiorMesh.userData.sectionId = 'back-wall';

      const exteriorMesh = new THREE.Mesh(
        geomBack,
        isDoubleSided ? slot.printedMaterial : slot.backingMaterial
      );
      exteriorMesh.position.set(0, centerY, -outerOffset);
      exteriorMesh.rotation.y = Math.PI;
      exteriorMesh.castShadow = true;
      exteriorMesh.receiveShadow = true;
      exteriorMesh.userData.sectionId = 'back-wall';

      slot.group.add(interiorMesh, exteriorMesh);
    } else if (sectionId === 'left-wall') {
      const exteriorMesh = new THREE.Mesh(geomFront, slot.printedMaterial);
      exteriorMesh.position.set(-outerOffset, centerY, 0);
      exteriorMesh.rotation.y = -Math.PI / 2;
      exteriorMesh.castShadow = true;
      exteriorMesh.receiveShadow = true;
      exteriorMesh.userData.sectionId = 'left-wall';

      const interiorMesh = new THREE.Mesh(geomBack, slot.backingMaterial);
      interiorMesh.position.set(-innerOffset, centerY, 0);
      interiorMesh.rotation.y = Math.PI / 2;
      interiorMesh.castShadow = true;
      interiorMesh.receiveShadow = true;
      interiorMesh.userData.sectionId = 'left-wall';

      slot.group.add(exteriorMesh, interiorMesh);

      if (isHalf) {
        const railGeom = new THREE.BoxGeometry(0.026, 0.026, wallWidth);
        const railMesh = new THREE.Mesh(railGeom, slot.railMaterial);
        railMesh.position.set(-bounds.offset, centerY + wallHeight / 2 + 0.013, 0);
        railMesh.userData.sectionId = 'left-wall';
        slot.group.add(railMesh);
      }
    } else {
      const exteriorMesh = new THREE.Mesh(geomFront, slot.printedMaterial);
      exteriorMesh.position.set(outerOffset, centerY, 0);
      exteriorMesh.rotation.y = Math.PI / 2;
      exteriorMesh.castShadow = true;
      exteriorMesh.receiveShadow = true;
      exteriorMesh.userData.sectionId = 'right-wall';

      const interiorMesh = new THREE.Mesh(geomBack, slot.backingMaterial);
      interiorMesh.position.set(innerOffset, centerY, 0);
      interiorMesh.rotation.y = -Math.PI / 2;
      interiorMesh.castShadow = true;
      interiorMesh.receiveShadow = true;
      interiorMesh.userData.sectionId = 'right-wall';

      slot.group.add(exteriorMesh, interiorMesh);

      if (isHalf) {
        const railGeom = new THREE.BoxGeometry(0.026, 0.026, wallWidth);
        const railMesh = new THREE.Mesh(railGeom, slot.railMaterial);
        railMesh.position.set(bounds.offset, centerY + wallHeight / 2 + 0.013, 0);
        railMesh.userData.sectionId = 'right-wall';
        slot.group.add(railMesh);
      }
    }

    slot.lastHeightMode = `${schemaId}:${sectionId}:${variantValue}`;
  }

  public sync(
    schema: ProductSchema,
    state: ConfiguratorState,
    imageCache: Map<string, HTMLImageElement>
  ): void {
    const bounds =
      schema.previewModel.type === 'glb' && schema.previewModel.wallBounds
        ? schema.previewModel.wallBounds
        : DEFAULT_WALL_BOUNDS;

    const wallSpecs: Array<{
      sectionId: 'back-wall' | 'left-wall' | 'right-wall';
      variantKey: string;
    }> = [
      { sectionId: 'back-wall', variantKey: 'backWall' },
      { sectionId: 'left-wall', variantKey: 'leftWall' },
      { sectionId: 'right-wall', variantKey: 'rightWall' },
    ];

    for (const spec of wallSpecs) {
      const rawVal = state.selectedVariants[spec.variantKey];
      const variantValue = typeof rawVal === 'string' ? rawVal : 'none';
      const slot = this.getOrCreateSlot(spec.sectionId);

      if (variantValue === 'none') {
        slot.group.visible = false;
        continue;
      }

      slot.group.visible = true;
      const modeKey = `${schema.id}:${spec.sectionId}:${variantValue}`;
      if (slot.lastHeightMode !== modeKey) {
        this.rebuildWallGeometry(slot, schema.id, spec.sectionId, variantValue, bounds);
      }

      const sectionSchema = schema.sections.find((s) => s.id === spec.sectionId);
      if (sectionSchema) {
        const size = getSectionCanvasSize(sectionSchema, state.selectedVariants);
        if (slot.canvas.width !== size.width || slot.canvas.height !== size.height) {
          slot.canvas.width = size.width;
          slot.canvas.height = size.height;
        }
        renderSingleSectionCanvas(schema, state, sectionSchema, {
          targetCanvas: slot.canvas,
          imageCache,
          showTriangleGuide: false,
          selectedLayerId: null,
        });
        slot.texture.needsUpdate = true;
      }
    }
  }

  public getSelectableMeshes(): THREE.Object3D[] {
    const meshes: THREE.Object3D[] = [];
    for (const slot of this.slots.values()) {
      if (slot.group.visible) {
        meshes.push(slot.group);
      }
    }
    return meshes;
  }

  public dispose(): void {
    for (const slot of this.slots.values()) {
      for (const child of slot.group.children) {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
        }
      }
      slot.group.clear();
      slot.texture.dispose();
      slot.printedMaterial.dispose();
      slot.backingMaterial.dispose();
      slot.railMaterial.dispose();
    }
    this.slots.clear();
  }
}

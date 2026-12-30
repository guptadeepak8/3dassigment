import * as THREE from 'three';
import type { ProductSchema } from '../../core/schema/types';
import type { ConfiguratorState } from '../../core/state/types';
import { renderSingleSectionCanvas } from '../compositor/uvAtlasCompositor';

type PanelId = 'front-panel' | 'top-panel' | 'left-panel' | 'right-panel' | 'back-panel';

interface PanelResource {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  material: THREE.MeshStandardMaterial;
  mesh?: THREE.Mesh;
}

export class ProceduralTableManager {
  public readonly root = new THREE.Group();
  private readonly panels = new Map<PanelId, PanelResource>();
  private readonly legMaterial: THREE.MeshStandardMaterial;
  private readonly underMaterial: THREE.MeshStandardMaterial;
  private readonly maxAnisotropy: number;
  private lastLayoutKey = '';

  constructor(maxAnisotropy = 4) {
    this.root.name = 'procedural-table-root';
    this.maxAnisotropy = maxAnisotropy;

    this.legMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#334155'),
      roughness: 0.45,
      metalness: 0.6,
    });

    this.underMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#E2E8F0'),
      roughness: 0.85,
      metalness: 0.02,
      side: THREE.BackSide,
    });
  }

  private getOrCreatePanel(id: PanelId): PanelResource {
    const existing = this.panels.get(id);
    if (existing) return existing;

    const canvas = document.createElement('canvas');
    const texture = new THREE.CanvasTexture(canvas);
    texture.flipY = true;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.maxAnisotropy;

    const material = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.72,
      metalness: 0.03,
      side: THREE.DoubleSide,
    });

    const resource: PanelResource = { canvas, texture, material };
    this.panels.set(id, resource);
    return resource;
  }

  private rebuildTableGeometry(tableSize: string, backStyle: string): void {
    while (this.root.children.length > 0) {
      const child = this.root.children[0];
      this.root.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    }

    const width = tableSize === '8ft' ? 2.44 : 1.83;
    const height = 0.76;
    const depth = 0.76;
    const halfW = width / 2;
    const halfD = depth / 2;

    // Subtle interior table frame legs (visible on 3-sided open-back!)
    const legOffsets: Array<[number, number]> = [
      [-halfW + 0.08, -halfD + 0.08],
      [halfW - 0.08, -halfD + 0.08],
      [-halfW + 0.08, halfD - 0.08],
      [halfW - 0.08, halfD - 0.08],
    ];
    for (const [lx, lz] of legOffsets) {
      const legGeom = new THREE.CylinderGeometry(0.018, 0.018, height - 0.03, 12);
      const leg = new THREE.Mesh(legGeom, this.legMaterial);
      leg.position.set(lx, (height - 0.03) / 2, lz);
      leg.castShadow = true;
      this.root.add(leg);
    }

    // Tabletop core slab
    const topSlab = new THREE.Mesh(
      new THREE.BoxGeometry(width - 0.01, 0.02, depth - 0.01),
      this.underMaterial
    );
    topSlab.position.set(0, height - 0.012, 0);
    this.root.add(topSlab);

    // Front panel (+Z)
    const front = this.getOrCreatePanel('front-panel');
    const frontMesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), front.material);
    frontMesh.position.set(0, height / 2, halfD);
    frontMesh.castShadow = true;
    frontMesh.receiveShadow = true;
    frontMesh.userData.sectionId = 'front-panel';
    front.mesh = frontMesh;
    this.root.add(frontMesh);

    // Top panel (+Y)
    const top = this.getOrCreatePanel('top-panel');
    const topMesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), top.material);
    topMesh.position.set(0, height + 0.002, 0);
    topMesh.rotation.x = -Math.PI / 2;
    topMesh.castShadow = true;
    topMesh.receiveShadow = true;
    topMesh.userData.sectionId = 'top-panel';
    top.mesh = topMesh;
    this.root.add(topMesh);

    // Left panel (-X)
    const left = this.getOrCreatePanel('left-panel');
    const leftMesh = new THREE.Mesh(new THREE.PlaneGeometry(depth, height), left.material);
    leftMesh.position.set(-halfW, height / 2, 0);
    leftMesh.rotation.y = -Math.PI / 2;
    leftMesh.castShadow = true;
    leftMesh.receiveShadow = true;
    leftMesh.userData.sectionId = 'left-panel';
    left.mesh = leftMesh;
    this.root.add(leftMesh);

    // Right panel (+X)
    const right = this.getOrCreatePanel('right-panel');
    const rightMesh = new THREE.Mesh(new THREE.PlaneGeometry(depth, height), right.material);
    rightMesh.position.set(halfW, height / 2, 0);
    rightMesh.rotation.y = Math.PI / 2;
    rightMesh.castShadow = true;
    rightMesh.receiveShadow = true;
    rightMesh.userData.sectionId = 'right-panel';
    right.mesh = rightMesh;
    this.root.add(rightMesh);

    // Back panel (-Z), hidden when open-back
    const back = this.getOrCreatePanel('back-panel');
    const backMesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), back.material);
    backMesh.position.set(0, height / 2, -halfD);
    backMesh.rotation.y = Math.PI;
    backMesh.castShadow = true;
    backMesh.receiveShadow = true;
    backMesh.userData.sectionId = 'back-panel';
    backMesh.visible = backStyle !== 'open-back';
    back.mesh = backMesh;
    this.root.add(backMesh);

    this.lastLayoutKey = `${tableSize}:${backStyle}`;
  }

  public sync(
    schema: ProductSchema,
    state: ConfiguratorState,
    imageCache: Map<string, HTMLImageElement>
  ): void {
    const tableSize =
      typeof state.selectedVariants.tableSize === 'string'
        ? state.selectedVariants.tableSize
        : '6ft';
    const backStyle =
      typeof state.selectedVariants.backStyle === 'string'
        ? state.selectedVariants.backStyle
        : 'full-back';
    const fabricGrade =
      typeof state.selectedVariants.fabricGrade === 'string'
        ? state.selectedVariants.fabricGrade
        : 'poly-300d';

    const layoutKey = `${tableSize}:${backStyle}`;
    if (this.lastLayoutKey !== layoutKey) {
      this.rebuildTableGeometry(tableSize, backStyle);
    }

    const panelIds: PanelId[] = [
      'front-panel',
      'top-panel',
      'left-panel',
      'right-panel',
      'back-panel',
    ];

    for (const id of panelIds) {
      const res = this.getOrCreatePanel(id);
      if (id === 'back-panel' && res.mesh) {
        res.mesh.visible = backStyle !== 'open-back';
        if (!res.mesh.visible) continue;
      }

      res.material.roughness = fabricGrade === 'stretch' ? 0.55 : 0.78;
      const sectionSchema = schema.sections.find((s) => s.id === id);
      if (sectionSchema) {
        renderSingleSectionCanvas(schema, state, sectionSchema, {
          targetCanvas: res.canvas,
          imageCache,
          showTriangleGuide: false,
          selectedLayerId: null,
        });
        res.texture.needsUpdate = true;
      }
    }
  }

  public getSelectableMeshes(): THREE.Object3D[] {
    return [this.root];
  }

  public dispose(): void {
    for (const child of this.root.children) {
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
      }
    }
    this.root.clear();
    for (const res of this.panels.values()) {
      res.texture.dispose();
      res.material.dispose();
    }
    this.panels.clear();
    this.legMaterial.dispose();
    this.underMaterial.dispose();
  }
}

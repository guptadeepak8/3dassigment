export type SectionShape = 'rect' | 'triangle-roof';

export interface UvAtlasPlacement {
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
  rotationRad: number;
  bleedQuadrant?: 'front' | 'back' | 'left' | 'right';
}

export interface WallGeometryBinding {
  kind: 'wall';
  side: 'back' | 'left' | 'right';
  variantGroupId: string;
}

export interface SectionSchema {
  id: string;
  label: string;
  group: 'Roof' | 'Valance' | 'Walls' | 'Panels';
  shape: SectionShape;
  canvasWidth: number;
  canvasHeight: number;
  dynamicHeightByVariant?: { variantGroupId: string; heights: Record<string, number> };
  defaultBackground: string;
  activeWhen?: { variantGroupId: string; notEquals?: string; in?: string[] };
  uvPlacement?: UvAtlasPlacement;
  meshBinding?: WallGeometryBinding | { kind: 'box-face'; face: 'front' | 'back' | 'left' | 'right' | 'top' };
  pricingRule?: {
    customGraphicFee: number;
    fullBleedColorFee: number;
    feeExemptValues?: string[];
  };
}

export interface VariantOptionSchema {
  id: string;
  label: string;
  description?: string;
  skuSuffix: string;
  shopifyVariantId?: string;
  priceDelta: number;
  swatchColor?: string;
  badge?: string;
}

export interface VariantGroupSchema {
  id: string;
  label: string;
  helperText?: string;
  selectionType: 'single' | 'multi';
  defaultValue: string | string[];
  options: VariantOptionSchema[];
}

export interface WallBoundsConfig {
  width: number;
  offset: number;
  fullHeight: number;
  halfHeight: number;
}

export interface ProductSchema {
  id: string;
  slug: string;
  name: string;
  shortLabel?: string;
  tagline: string;
  description: string;
  baseSku: string;
  basePrice: number;
  currency: 'USD';
  defaultShopifyVariantId: string;
  warrantyBadge: string;
  productionBadge: string;
  previewModel:
    | {
        type: 'glb';
        modelUrl: string;
        scale: [number, number, number];
        atlasSize: number;
        frameMaterialName: string;
        valanceYThreshold?: number;
        wallBounds?: WallBoundsConfig;
      }
    | { type: 'procedural-table'; dimensions: [number, number, number] };
  variantGroups: VariantGroupSchema[];
  sections: SectionSchema[];
  colorPresets: Array<{ name: string; hex: string }>;
  quantityTiers: Array<{ minQty: number; discountRate: number; label: string }>;
}

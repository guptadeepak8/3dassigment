export type SectionShape = 'rect' | 'triangle-roof';

export interface UvAtlasPlacement {
  /** Normalized UV bounds [0..1] in flipY=false space */
  uMin: number;
  uMax: number;
  vMin: number;
  vMax: number;
  /** Rotation in radians when compositing 2D canvas into UV atlas */
  rotationRad: number;
  /** Quadrant bleed hint for corner bevels */
  bleedQuadrant?: 'front' | 'back' | 'left' | 'right';
}

export interface WallGeometryBinding {
  kind: 'wall';
  side: 'back' | 'left' | 'right';
  /** Maps variant value (e.g., 'half' | 'full') to physical height ratio */
  variantGroupId: string;
}

export interface SectionSchema {
  id: string;
  label: string;
  group: 'Roof' | 'Valance' | 'Walls' | 'Panels';
  shape: SectionShape;
  canvasWidth: number;
  canvasHeight: number;
  /** Optional dynamic aspect ratio override when controlled by a variant (e.g. half vs full wall) */
  dynamicHeightByVariant?: { variantGroupId: string; heights: Record<string, number> };
  defaultBackground: string;
  /** If omitted, section is always active; otherwise active when variant value matches */
  activeWhen?: { variantGroupId: string; notEquals?: string; in?: string[] };
  uvPlacement?: UvAtlasPlacement;
  meshBinding?: WallGeometryBinding | { kind: 'box-face'; face: 'front' | 'back' | 'left' | 'right' | 'top' };
  /** Schema-driven pricing metadata consumed by PricingService (never read directly as math in UI) */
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
  /** Base delta evaluated by PricingService, never computed in UI components */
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

export interface ProductSchema {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  baseSku: string;
  basePrice: number;
  currency: 'USD';
  defaultShopifyVariantId: string;
  warrantyBadge: string;
  productionBadge: string;
  previewModel:
    | { type: 'glb'; modelUrl: string; scale: [number, number, number]; atlasSize: number; frameMaterialName: string }
    | { type: 'procedural-table'; dimensions: [number, number, number] };
  variantGroups: VariantGroupSchema[];
  sections: SectionSchema[];
  colorPresets: Array<{ name: string; hex: string }>;
  quantityTiers: Array<{ minQty: number; discountRate: number; label: string }>;
}

export interface TextLayer {
  id: string;
  text: string;
  fontFamily: string;
  fontSizePx: number;
  color: string;
  uppercase: boolean;
  /** Normalized 0..1 coordinates relative to section canvas */
  x: number;
  y: number;
  rotationDeg: number;
}

export interface ImageLayer {
  id: string;
  fileName: string;
  dataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  /** Normalized 0..1 coordinates relative to section canvas */
  x: number;
  y: number;
  scale: number; // 0.1 .. 2.0
  rotationDeg: number;
  opacity: number; // 0.1 .. 1.0
}

export interface SectionCustomization {
  sectionId: string;
  backgroundColor: string;
  textLayers: TextLayer[];
  imageLayers: ImageLayer[];
}

export interface ConfiguratorState {
  schemaVersion: 1;
  productId: string;
  quantity: number;
  selectedVariants: Record<string, string | string[]>;
  sections: Record<string, SectionCustomization>;
  customerNote: string;
  updatedAt: string;
}

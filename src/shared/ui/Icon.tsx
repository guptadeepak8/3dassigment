import {
  AlertTriangle,
  Box,
  Camera,
  Check,
  ChevronDown,
  Columns2,
  Copy,
  Download,
  FolderOpen,
  Image as ImageIcon,
  Info,
  Layers,
  Lock,
  Minus,
  Palette,
  PanelLeft,
  Plus,
  RefreshCw,
  RotateCw,
  Save,
  ShoppingCart,
  SlidersHorizontal,
  Square,
  Tag,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
  X,
  type LucideProps,
} from 'lucide-react';

export type IconName =
  | 'upload'
  | 'text'
  | 'palette'
  | 'trash'
  | 'undo'
  | 'download'
  | 'cart'
  | 'save'
  | 'folder'
  | 'rotate'
  | 'lock'
  | 'unlock'
  | 'check'
  | 'alert'
  | 'info'
  | 'chevron-down'
  | 'camera'
  | 'layers'
  | 'copy'
  | 'plus'
  | 'minus'
  | 'refresh'
  | 'sliders'
  | 'panel-left'
  | 'tag'
  | 'x'
  | 'image'
  | 'columns'
  | 'box'
  | 'square';

export interface IconProps extends Omit<LucideProps, 'ref'> {
  name: IconName;
  size?: number;
}

const ICON_MAP: Record<IconName, React.ComponentType<LucideProps>> = {
  upload: Upload,
  text: Type,
  palette: Palette,
  trash: Trash2,
  undo: Undo2,
  download: Download,
  cart: ShoppingCart,
  save: Save,
  folder: FolderOpen,
  rotate: RotateCw,
  lock: Lock,
  unlock: Unlock,
  check: Check,
  alert: AlertTriangle,
  info: Info,
  'chevron-down': ChevronDown,
  camera: Camera,
  layers: Layers,
  copy: Copy,
  plus: Plus,
  minus: Minus,
  refresh: RefreshCw,
  sliders: SlidersHorizontal,
  'panel-left': PanelLeft,
  tag: Tag,
  x: X,
  image: ImageIcon,
  columns: Columns2,
  box: Box,
  square: Square,
};

export function Icon({ name, size = 18, ...props }: IconProps) {
  const Component = ICON_MAP[name];
  return <Component size={size} strokeWidth={2} aria-hidden="true" {...props} />;
}

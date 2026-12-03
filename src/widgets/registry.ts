import type { ComponentType } from 'react';
import { Dices, Globe, Hash, ListTodo, NotebookPen, Palette, QrCode, ScanSearch, Sunset, Timer, type LucideIcon } from 'lucide-react';
import type { Lang } from '@/lib/types';

export interface WidgetProps {
  lang: Lang;
}

type Loader = () => Promise<{ default: ComponentType<WidgetProps> }>;

export const WIDGET_ICONS: Record<string, LucideIcon> = {
  'focus-timer': Timer,
  todo: ListTodo,
  notes: NotebookPen,
  'golden-hour': Sunset,
  palette: Palette,
  exif: ScanSearch,
  caption: Hash,
  picker: Dices,
  qr: QrCode,
  'world-clock': Globe,
};

/** Each tool is its own lazy chunk. */
export const WIDGET_LOADERS: Record<string, Loader> = {
  'focus-timer': () => import('./focus-timer'),
  todo: () => import('./todo'),
  notes: () => import('./notes'),
  'golden-hour': () => import('./golden-hour'),
  palette: () => import('./palette'),
  exif: () => import('./exif'),
  caption: () => import('./caption'),
  picker: () => import('./picker'),
  qr: () => import('./qr'),
  'world-clock': () => import('./world-clock'),
};

/**
 * Icons, wrapping lucide-react (ADR-0006). Directional icons flip in RTL.
 * Decorative by default; pass `label` when the icon carries meaning alone.
 */
import type { LucideIcon } from 'lucide-react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bell,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  Download,
  Eye,
  File,
  Filter,
  Home,
  Info,
  LogOut,
  MapPin,
  Menu,
  MoreHorizontal,
  Pencil,
  Plus,
  QrCode,
  Search,
  Settings,
  Trash2,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';

export const icons = {
  alert: AlertTriangle,
  arrowBack: ArrowRight,
  arrowForward: ArrowLeft,
  bell: Bell,
  calendar: Calendar,
  camera: Camera,
  check: Check,
  chevronDown: ChevronDown,
  chevronUp: ChevronUp,
  chevronBack: ChevronRight,
  chevronForward: ChevronLeft,
  close: X,
  download: Download,
  edit: Pencil,
  error: CircleAlert,
  eye: Eye,
  file: File,
  filter: Filter,
  home: Home,
  info: Info,
  location: MapPin,
  logout: LogOut,
  menu: Menu,
  more: MoreHorizontal,
  plus: Plus,
  qr: QrCode,
  search: Search,
  settings: Settings,
  success: CircleCheck,
  trash: Trash2,
  upload: Upload,
  user: User,
  users: Users,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof icons;

/**
 * "Back" and "forward" icons are drawn for RTL (forward points left). In LTR
 * the `mk-icon--directional` class mirrors them.
 */
const directional = new Set<IconName>(['arrowBack', 'arrowForward', 'chevronBack', 'chevronForward']);

export interface IconProps {
  name: IconName;
  size?: 'sm' | 'md' | 'lg' | 'xl' | undefined;
  /** Accessible name; omit for decorative icons next to text. */
  label?: string | undefined;
  className?: string | undefined;
}

export function Icon({ name, size = 'md', label, className }: IconProps) {
  const Svg = icons[name];
  const cls = [
    'mk-icon',
    `mk-icon--${size}`,
    directional.has(name) ? 'mk-icon--directional' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  return label ? (
    <Svg className={cls} role="img" aria-label={label} focusable={false} />
  ) : (
    <Svg className={cls} aria-hidden="true" focusable={false} />
  );
}

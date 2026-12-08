import {
  Bell,
  Camera,
  CalendarPlus,
  IndianRupee,
  ListChecks,
  MessageCircle,
  Package,
  PackageCheck,
  PenLine,
  UserRoundPlus,
  UserRoundX,
  type LucideIcon,
} from 'lucide-react-native';

import type { ActivityKind } from '@/data/sample';
import type { ActionKind } from '@/lib/attention';

export const ACTION_ICONS: Record<ActionKind, LucideIcon> = {
  payment: IndianRupee,
  delivery: Package,
  join: UserRoundPlus,
  crew: UserRoundX,
  inquiry: MessageCircle,
};

export const ACTIVITY_ICONS: Record<ActivityKind, LucideIcon> = {
  shot: Camera,
  editing: PenLine,
  delivered: PackageCheck,
  payment: IndianRupee,
  shotlist: ListChecks,
  reminder: Bell,
  booking: CalendarPlus,
};

import { AccountType, ActivityType, Department, MemberStatus, TicketPriority, TicketStatus, TierStatus, TierVisibility } from './admin.models';

const RIYADH = 'Asia/Riyadh';

const sarFormat = new Intl.NumberFormat('ar-SA-u-nu-latn', { maximumFractionDigits: 2 });
const intFormat = new Intl.NumberFormat('ar-SA-u-nu-latn');
const dateFormat = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', {
  timeZone: RIYADH,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const dateTimeFormat = new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', {
  timeZone: RIYADH,
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** Money arrives as integer halalas; only divide at display time. */
export function sar(halalas: number): string {
  return sarFormat.format(halalas / 100);
}

export function num(n: number): string {
  return intFormat.format(n);
}

export function date(iso: string | null | undefined): string {
  return iso ? dateFormat.format(new Date(iso)) : '—';
}

export function dateTime(iso: string | null | undefined): string {
  return iso ? dateTimeFormat.format(new Date(iso)) : '—';
}

/** ISO instant -> value for <input type="datetime-local"> in Riyadh time (UTC+3, no DST). */
export function toRiyadhInput(iso: string): string {
  const shifted = new Date(new Date(iso).getTime() + 3 * 60 * 60 * 1000);
  return shifted.toISOString().slice(0, 16);
}

/** <input type="datetime-local"> value entered in Riyadh time -> ISO instant. */
export function fromRiyadhInput(local: string): string {
  return new Date(`${local}:00+03:00`).toISOString();
}

export const MEMBER_STATUS: Record<MemberStatus, { label: string; tone: string }> = {
  PENDING_REVIEW: { label: 'قيد المراجعة', tone: 'bg-[var(--cxa-info-soft)] text-[var(--cxa-info-text)]' },
  PENDING_PAYMENT: { label: 'بانتظار السداد', tone: 'bg-[var(--cxa-warning-soft)] text-[var(--cxa-warning-text)]' },
  ACTIVE: { label: 'نشطة', tone: 'bg-[var(--cxa-success-soft)] text-[var(--cxa-success-text)]' },
  GRACE_PERIOD: { label: 'فترة سماح', tone: 'bg-[var(--cxa-warning-soft)] text-[var(--cxa-warning-text)]' },
  EXPIRED: { label: 'منتهية', tone: 'bg-[var(--cxa-cloud)] text-[var(--cxa-slate)]' },
  SUSPENDED: { label: 'موقوفة', tone: 'bg-[var(--cxa-error-soft)] text-[var(--cxa-error-text)]' },
  REJECTED: { label: 'مرفوضة', tone: 'bg-[var(--cxa-error-soft)] text-[var(--cxa-error-text)]' },
};

export const TIER_AUDIENCE: Record<AccountType, string> = {
  INDIVIDUAL: 'أفراد',
  COMPANY: 'شركات',
};

export const TIER_STATUS: Record<TierStatus, { label: string; tone: string }> = {
  DRAFT: { label: 'مسودة', tone: 'bg-[var(--cxa-warning-soft)] text-[var(--cxa-warning-text)]' },
  PUBLISHED: { label: 'منشورة', tone: 'bg-[var(--cxa-success-soft)] text-[var(--cxa-success-text)]' },
  ARCHIVED: { label: 'مؤرشفة', tone: 'bg-[var(--cxa-cloud)] text-[var(--cxa-slate)]' },
};

export const TIER_VISIBILITY: Record<TierVisibility, string> = {
  PUBLIC: 'عامة',
  PRIVATE: 'خاصة',
};

export const ACTIVITY_TYPE: Record<ActivityType, { label: string; tone: string }> = {
  EVENT: { label: 'فعالية', tone: 'bg-[var(--cxa-info-soft)] text-[var(--cxa-info-text)]' },
  WORKSHOP: { label: 'ورشة عمل', tone: 'bg-[var(--cxa-warning-soft)] text-[var(--cxa-warning-text)]' },
  VOLUNTEER: { label: 'عمل تطوعي', tone: 'bg-[var(--cxa-success-soft)] text-[var(--cxa-success-text)]' },
};

export const DEPARTMENT: Record<Department, string> = {
  MEMBERSHIP: 'العضويات',
  FINANCE: 'المالية',
  EVENTS: 'الفعاليات',
  LEGAL: 'الشؤون القانونية',
};

export const DEPARTMENT_DEFAULT_PRIORITY: Record<Department, TicketPriority> = {
  LEGAL: 'HIGH',
  FINANCE: 'HIGH',
  MEMBERSHIP: 'NORMAL',
  EVENTS: 'LOW',
};

export const TICKET_STATUS: Record<TicketStatus, { label: string; tone: string }> = {
  OPEN: { label: 'مفتوحة', tone: 'bg-red-50 text-red-700 ring-1 ring-red-200' },
  IN_PROGRESS: { label: 'قيد المعالجة', tone: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200' },
  WAITING_FOR_MEMBER: { label: 'بانتظار رد العضو', tone: 'bg-[#3D3D96]/10 text-[#3D3D96] ring-1 ring-[#3D3D96]/20' },
  CLOSED: { label: 'مغلقة', tone: 'bg-[#f4f6fb] text-[#666666] ring-1 ring-[#e5e7eb]' },
};

export const TICKET_PRIORITY: Record<TicketPriority, { label: string; tone: string }> = {
  HIGH: { label: 'عالية', tone: 'bg-red-600 text-white' },
  NORMAL: { label: 'عادية', tone: 'bg-[#23224E]/8 text-[#23224E]' },
  LOW: { label: 'منخفضة', tone: 'bg-[#f4f6fb] text-[#666666]' },
};

/** Null-safe badge for a ticket priority (missing priority is shown as normal). */
export function priorityBadge(p: TicketPriority | null | undefined): { label: string; tone: string } {
  return TICKET_PRIORITY[p ?? 'NORMAL'] ?? TICKET_PRIORITY.NORMAL;
}

/** Null-safe Arabic department label. */
export function departmentLabel(d: Department | null | undefined): string {
  return (d && DEPARTMENT[d]) || 'غير محدد';
}

export const INTENT: Record<string, string> = {
  INFORMATIONAL: 'استفسار',
  MEMBER_VERIFICATION: 'تحقق من عضوية',
  STAFF_COMMAND: 'أمر إداري',
  MEMBER_DIRECT: 'تذكرة مباشرة',
  SUPPORT_TICKET: 'طلب دعم',
};

export function intentLabel(intent: string): string {
  return INTENT[intent] ?? intent;
}

export const CES_TOUCHPOINT: Record<string, string> = {
  ONBOARDING: 'التسجيل والانضمام',
  PUBLIC_TIERS: 'مقارنة فئات العضوية',
  MEMBER_PORTAL: 'بوابة العضو',
  RENEWAL: 'تجديد العضوية',
  EVENT_CHECKIN: 'حضور الفعاليات',
};

export function touchpointLabel(code: string): string {
  return CES_TOUCHPOINT[code] ?? code;
}

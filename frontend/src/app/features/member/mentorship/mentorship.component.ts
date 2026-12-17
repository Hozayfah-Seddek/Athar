import { Component, computed, DestroyRef, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { Mentor, MentorshipBooking, MentorshipStatus } from '../../../core/models/athar.models';
import { ApiService } from '../../../core/services/api.service';
import { ToastService } from '../../../core/services/toast.service';
import { WarningService } from '../../../core/services/warning.service';
import { enableDialogLightDismiss } from '../../../shared/utils/dialog-light-dismiss';

const STATUS_LABELS: Record<MentorshipStatus, string> = {
  REQUESTED: 'بانتظار التأكيد',
  CONFIRMED: 'مؤكدة',
  COMPLETED: 'مكتملة',
  CANCELLED: 'ملغاة',
};

const STATUS_CLASSES: Record<MentorshipStatus, string> = {
  REQUESTED: 'bg-amber-50 text-amber-800 ring-amber-200',
  CONFIRMED: 'bg-[#3D3D96]/10 text-[#3D3D96] ring-[#3D3D96]/20',
  COMPLETED: 'bg-emerald-50 text-[#1E7A4D] ring-emerald-200',
  CANCELLED: 'bg-slate-100 text-slate-600 ring-slate-200',
};

function defaultMinDateTime(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

@Component({
  selector: 'athar-mentorship',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="cxa-page-shell">
      <div class="cxa-page-hero">
        <div class="mx-auto max-w-6xl sm:px-2">
          <h1 class="text-3xl font-extrabold text-white sm:text-4xl">جلسات الإرشاد مع خبراء تجربة العميل</h1>
          <p class="mt-2 max-w-2xl text-sm text-white/75 sm:text-base">
            احجز جلسة إرشاد فردية مع أحد خبراء الجمعية أو أدر طلبات الإرشاد الواردة إليك.
          </p>
        </div>
      </div>

      <section class="mx-auto max-w-6xl space-y-10 px-4 pt-8 sm:px-6">
        @if (notice()) {
          <p role="status" class="rounded-xl border border-[#3D3D96]/20 bg-[#3D3D96]/8 px-4 py-3 text-sm font-semibold text-[#3D3D96]">{{ notice() }}</p>
        }
        @if (error()) {
          <p role="alert" class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">{{ error() }}</p>
        }

        <div>
          <div class="flex flex-wrap items-end justify-between gap-3">
            <h2 class="text-xl font-extrabold text-[#23224E]">المرشدون المتاحون ({{ filteredMentors().length }})</h2>
            <div class="relative w-full sm:w-72">
              <label for="mentor-search" class="visually-hidden">ابحث باسم المرشد</label>
              <svg class="pointer-events-none absolute inset-y-0 start-3 my-auto text-slate-400" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.3-4.3" /></svg>
              <input
                id="mentor-search"
                type="search"
                placeholder="ابحث باسم المرشد"
                [value]="mentorQuery()"
                (input)="mentorQuery.set($any($event.target).value)"
                class="min-h-11 w-full rounded-xl border border-[#dfe3ee] bg-white ps-10 pe-3 text-sm"
              />
            </div>
          </div>
          @if (!loading() && specialtyOptions().length > 0) {
            <div role="group" aria-label="تصفية حسب التخصص" class="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
              <button
                type="button"
                [attr.aria-pressed]="selectedSpecialties().length === 0"
                (click)="selectedSpecialties.set([]); writeSpecialtyParam()"
                class="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition"
                [class]="selectedSpecialties().length === 0 ? 'border-[#23224E] bg-[#23224E] text-white' : 'border-[#dfe3ee] bg-white text-[#23224E] hover:border-[#3D3D96]/50'"
              >
                الكل <span class="tabular-nums opacity-75">({{ mentors().length }})</span>
              </button>
              @for (opt of specialtyOptions(); track opt.name) {
                <button
                  type="button"
                  [attr.aria-pressed]="selectedSpecialties().includes(opt.name)"
                  (click)="toggleSpecialty(opt.name)"
                  class="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-semibold transition"
                  [class]="selectedSpecialties().includes(opt.name) ? 'border-[#3D3D96] bg-[#3D3D96] text-white' : 'border-[#dfe3ee] bg-white text-[#23224E] hover:border-[#3D3D96]/50'"
                >
                  {{ opt.name }} <span class="tabular-nums opacity-75">({{ opt.count }})</span>
                </button>
              }
            </div>
          }
          @if (loading()) {
            <div class="mt-4 grid gap-5 md:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
              @for (i of [1, 2, 3]; track i) {
                <div class="h-44 animate-pulse rounded-2xl bg-slate-200/70"></div>
              }
            </div>
          } @else {
            <div class="mt-4 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              @for (m of filteredMentors(); track m.memberId) {
                <article class="ui-card ui-reveal flex flex-col justify-between rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-xs">
                  <div>
                    <div class="flex items-start justify-between gap-2">
                      <div class="flex min-w-0 items-center gap-3">
                        <span class="inline-grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[var(--cxa-indigo-soft)] text-base font-extrabold text-[var(--cxa-indigo)]" aria-hidden="true">{{ initials(m.fullNameAr) }}</span>
                      <div class="min-w-0">
                        <h3 class="text-lg font-bold text-[#23224E]">{{ m.fullNameAr }}</h3>
                        @if (m.fullNameEn) {
                          <p class="text-xs text-[#666666]" dir="ltr">{{ m.fullNameEn }}</p>
                        }
                      </div>
                      </div>
                      <span class="rounded-full bg-[#3D3D96]/10 px-3 py-1 text-xs font-bold text-[#3D3D96]">{{ m.tierNameAr }}</span>
                    </div>
                    @if (m.bioAr) {
                      <p class="mt-3 text-sm leading-relaxed text-[#666666]">{{ m.bioAr }}</p>
                    } @else {
                      <p class="mt-3 text-sm leading-relaxed text-slate-400">لم يُضف المرشد نبذة بعد. احجز جلسة للتعرف على خبرته.</p>
                    }
                    @if (m.specialties.length > 0) {
                      <div class="mt-3 flex flex-wrap gap-1.5">
                        @for (s of m.specialties; track s) {
                          <span class="rounded-lg bg-[#FAF8F5] px-2.5 py-1 text-xs font-semibold text-[#23224E]">{{ s }}</span>
                        }
                      </div>
                    }
                  </div>
                  <button
                    type="button"
                    (click)="openBooking(m)"
                    class="mt-5 w-full rounded-xl bg-[#23224E] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#3D3D96]"
                  >
                    حجز جلسة إرشاد
                  </button>
                </article>
              } @empty {
                <div class="col-span-full rounded-2xl border border-dashed border-[#dfe3ee] bg-white p-8 text-center text-sm text-[#666666]">
                  @if (mentors().length > 0) {
                    <p>لا يوجد مرشد بهذا التخصص أو الاسم حالياً.</p>
                    <button type="button" (click)="selectedSpecialties.set([]); mentorQuery.set(''); writeSpecialtyParam()" class="mt-3 min-h-10 rounded-xl border border-[#dfe3ee] px-4 text-sm font-bold text-[#23224E] hover:bg-slate-50">عرض كل المرشدين</button>
                  } @else {
                    <p>لا يوجد مرشدون متاحون حالياً.</p>
                  }
                </div>
              }
            </div>
          }
        </div>

        <div class="grid gap-8 lg:grid-cols-2">
          <div class="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-xs">
            <h2 class="text-lg font-extrabold text-[#23224E]">طلبات الإرشاد الواردة ({{ incoming().length }})</h2>
            <p class="mt-1 text-xs text-[#666666]">الجلسات التي اختارك فيها الأعضاء كمرشد.</p>
            <ul class="mt-4 space-y-3">
              @for (b of incoming(); track b.id) {
                <li class="ui-card ui-reveal rounded-xl border border-[#e5e7eb] bg-[#FAF8F5]/70 p-4">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-sm font-extrabold text-[#23224E]">{{ b.topic }}</span>
                    <span class="rounded-full px-2.5 py-0.5 text-xs font-bold ring-1" [class]="statusClass(b.status)">
                      {{ statusLabel(b.status) }}
                    </span>
                  </div>
                  <p class="mt-1.5 text-xs text-[#666666]">
                    المستفيد: <strong class="text-[#23224E]">{{ b.menteeNameAr }}</strong> ·
                    <span dir="ltr">{{ formatDate(b.scheduledAt) }}</span>
                  </p>
                  @if (b.status === 'REQUESTED' || b.status === 'CONFIRMED') {
                    <div class="mt-3 flex flex-wrap gap-2">
                      @if (b.status === 'REQUESTED') {
                        <button
                          type="button"
                          (click)="changeStatus(b, 'CONFIRMED')"
                          [disabled]="saving()"
                          class="rounded-lg bg-[#1E7A4D] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                        >
                          تأكيد الجلسة
                        </button>
                      }
                      @if (b.status === 'CONFIRMED') {
                        <button
                          type="button"
                          (click)="changeStatus(b, 'COMPLETED')"
                          [disabled]="saving()"
                          class="rounded-lg bg-[#3D3D96] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50"
                        >
                          تحديد كمكتملة
                        </button>
                      }
                      <button
                        type="button"
                        (click)="changeStatus(b, 'CANCELLED')"
                        [disabled]="saving()"
                        class="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        إلغاء
                      </button>
                    </div>
                  }
                </li>
              } @empty {
                <li class="py-6 text-center text-sm text-[#666666]">لا توجد طلبات إرشاد واردة.</li>
              }
            </ul>
          </div>

          <div class="rounded-2xl border border-[#e5e7eb] bg-white p-6 shadow-xs">
            <h2 class="text-lg font-extrabold text-[#23224E]">حجوزاتي كمستفيد ({{ outgoing().length }})</h2>
            <p class="mt-1 text-xs text-[#666666]">جلسات الإرشاد التي طلبتها من مرشدي الجمعية.</p>
            <ul class="mt-4 space-y-3">
              @for (b of outgoing(); track b.id) {
                <li class="ui-card ui-reveal rounded-xl border border-[#e5e7eb] bg-[#FAF8F5]/70 p-4">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <span class="text-sm font-extrabold text-[#23224E]">{{ b.topic }}</span>
                    <span class="rounded-full px-2.5 py-0.5 text-xs font-bold ring-1" [class]="statusClass(b.status)">
                      {{ statusLabel(b.status) }}
                    </span>
                  </div>
                  <p class="mt-1.5 text-xs text-[#666666]">
                    المرشد: <strong class="text-[#23224E]">{{ b.mentorNameAr }}</strong> ({{ b.mentorTierNameAr }}) ·
                    <span dir="ltr">{{ formatDate(b.scheduledAt) }}</span>
                  </p>
                  @if (b.status === 'REQUESTED' || b.status === 'CONFIRMED') {
                    <div class="mt-3">
                      <button
                        type="button"
                        (click)="changeStatus(b, 'CANCELLED')"
                        [disabled]="saving()"
                        class="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        إلغاء الحجز
                      </button>
                    </div>
                  }
                </li>
              } @empty {
                <li class="py-6 text-center text-sm text-[#666666]">لم تحجز أي جلسة إرشاد بعد.</li>
              }
            </ul>
          </div>
        </div>
      </section>

      <dialog
        #bookDialog
        closedby="any"
        aria-labelledby="mentorship-dialog-title"
        class="m-auto w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
      >
        <div class="flex items-start justify-between gap-4">
          <div>
            <p class="text-xs font-bold text-[#3D3D96]">طلب جلسة إرشاد فردية</p>
            <h2 id="mentorship-dialog-title" class="mt-1 text-xl font-extrabold text-[#23224E]">
              {{ selectedMentor()?.fullNameAr }}
            </h2>
          </div>

        </div>

        <form (submit)="submitBooking($event)" class="mt-5 space-y-4">
          <div>
            <label for="m-topic" class="block text-xs font-bold text-[#23224E]">موضوع الجلسة *</label>
            <input
              id="m-topic"
              name="topic"
              required
              autofocus
              maxlength="255"
              [(ngModel)]="topic"
              placeholder="مثال: تحسين مؤشر جهد العميل في الخدمات الرقمية"
              class="mt-1 w-full rounded-xl border border-[#dfe3ee] bg-white px-3.5 text-sm"
            />
          </div>
          <div>
            <label for="m-when" class="block text-xs font-bold text-[#23224E]">الموعد المقترح *</label>
            <input
              id="m-when"
              name="scheduledAt"
              type="datetime-local"
              required
              [min]="minDateTime"
              [(ngModel)]="scheduledLocal"
              dir="rtl"
              lang="ar"
              class="mt-1 min-h-12 w-full rounded-xl border border-[#dfe3ee] bg-white px-3.5 text-sm"
            />
          </div>
          @if (dialogError()) {
            <p role="alert" class="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{{ dialogError() }}</p>
          }
          <div class="flex justify-end gap-2 pt-2">
            <button
              type="button"
              (click)="bookDialog.close()"
              class="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
            >
              إلغاء
            </button>
            <button
              type="submit"
              [disabled]="saving()"
              class="rounded-xl bg-[#23224E] px-5 py-2 text-sm font-bold text-white hover:bg-[#3D3D96] disabled:opacity-50"
            >
              {{ saving() ? 'جارٍ الإرسال…' : 'إرسال طلب الحجز' }}
            </button>
          </div>
        </form>
      </dialog>
    </div>
  `,
})
export class MentorshipComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly warning = inject(WarningService);
  private readonly bookDialog = viewChild<ElementRef<HTMLDialogElement>>('bookDialog');

  protected readonly mentors = signal<Mentor[]>([]);
  protected readonly mentorQuery = signal('');
  protected readonly selectedSpecialties = signal<string[]>(this.readSpecialtyParam());
  protected readonly specialtyOptions = computed(() => {
    const counts = new Map<string, number>();
    for (const m of this.mentors()) {
      for (const s of new Set(m.specialties)) counts.set(s, (counts.get(s) ?? 0) + 1);
    }
    return [...counts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  });
  protected readonly filteredMentors = computed(() => {
    const q = this.mentorQuery().trim().toLowerCase();
    const picked = this.selectedSpecialties();
    return this.mentors().filter(
      (m) =>
        (picked.length === 0 || picked.some((s) => m.specialties.includes(s))) &&
        (!q || m.fullNameAr.toLowerCase().includes(q) || (m.fullNameEn ?? '').toLowerCase().includes(q)),
    );
  });

  protected toggleSpecialty(name: string): void {
    this.selectedSpecialties.update((list) => (list.includes(name) ? list.filter((s) => s !== name) : [...list, name]));
    this.writeSpecialtyParam();
  }

  protected initials(name: string): string {
    return name.trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0)).join(' ');
  }

  /** Keeps the chosen specialties in the address (?specialty=a,b) so a filtered view can be shared. */
  private readSpecialtyParam(): string[] {
    if (typeof location === 'undefined') return [];
    const raw = new URLSearchParams(location.search).get('specialty');
    return raw ? raw.split(',').filter(Boolean) : [];
  }

  protected writeSpecialtyParam(): void {
    if (typeof history === 'undefined' || typeof location === 'undefined') return;
    const url = new URL(location.href);
    const picked = this.selectedSpecialties();
    if (picked.length) url.searchParams.set('specialty', picked.join(','));
    else url.searchParams.delete('specialty');
    history.replaceState(history.state, '', url);
  }
  protected readonly bookings = signal<MentorshipBooking[]>([]);
  protected readonly selectedMentor = signal<Mentor | null>(null);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly notice = signal<string | null>(null);
  protected readonly dialogError = signal<string | null>(null);

  protected topic = '';
  protected scheduledLocal = defaultMinDateTime();
  protected readonly minDateTime = defaultMinDateTime();

  protected readonly incoming = computed(() => this.bookings().filter((b) => b.myRole === 'MENTOR'));
  protected readonly outgoing = computed(() => this.bookings().filter((b) => b.myRole === 'MENTEE'));

  async ngOnInit(): Promise<void> {
    const el = this.bookDialog()?.nativeElement;
    if (el) {
      const cleanup = enableDialogLightDismiss(el);
      this.destroyRef.onDestroy(cleanup);
    }
    await this.load();
  }

  protected async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [mentorList, bookingList] = await Promise.all([
        firstValueFrom(this.api.getPublicMentors()),
        firstValueFrom(this.api.getMyMentorships()),
      ]);
      this.mentors.set(mentorList);
      this.bookings.set(bookingList);
    } catch {
      this.error.set('تعذر تحميل بيانات الإرشاد المهني.');
    } finally {
      this.loading.set(false);
    }
  }

  protected openBooking(mentor: Mentor): void {
    this.selectedMentor.set(mentor);
    this.topic = '';
    this.scheduledLocal = defaultMinDateTime();
    this.dialogError.set(null);
    this.bookDialog()?.nativeElement.showModal();
  }

  protected async submitBooking(event: Event): Promise<void> {
    event.preventDefault();
    const mentor = this.selectedMentor();
    const cleanTopic = this.topic.trim();
    if (!mentor || !cleanTopic || !this.scheduledLocal || this.saving()) return;

    const parsed = new Date(this.scheduledLocal);
    if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
      this.dialogError.set('يرجى اختيار موعد مستقبلي صالح.');
      return;
    }

    this.saving.set(true);
    this.dialogError.set(null);
    this.notice.set(null);
    try {
      const created = await firstValueFrom(
        this.api.createMentorship({
          mentorId: mentor.memberId,
          topic: cleanTopic,
          scheduledAt: parsed.toISOString(),
        }),
      );
      this.bookings.update((list) => [created, ...list]);
      this.bookDialog()?.nativeElement.close();
      const msg = 'تم إرسال طلب جلسة الإرشاد بنجاح.';
      this.notice.set(msg);
      this.toast.success('تم الحجز', msg);
    } catch {
      const msg = 'تعذر إتمام الحجز. لا يمكنك الحجز مع نفسك ويجب أن يكون الموعد في المستقبل.';
      this.dialogError.set(msg);
      this.toast.error('تعذر إتمام الحجز', msg);
    } finally {
      this.saving.set(false);
    }
  }

  protected changeStatus(booking: MentorshipBooking, status: MentorshipStatus): void {
    if (this.saving()) return;
    if (status === 'CANCELLED') {
      this.warning.confirm(
        `هل أنت متأكد من إلغاء جلسة الإرشاد «${booking.topic}»؟`,
        () => void this.executeChangeStatus(booking, status),
        undefined,
        'إلغاء الجلسة',
        'warning',
        'إلغاء الجلسة',
        'تراجع',
      );
      return;
    }
    void this.executeChangeStatus(booking, status);
  }

  private async executeChangeStatus(booking: MentorshipBooking, status: MentorshipStatus): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const updated = await firstValueFrom(this.api.updateMentorshipStatus(booking.id, status));
      this.bookings.update((list) => list.map((b) => (b.id === updated.id ? updated : b)));
      const msg = 'تم تحديث حالة جلسة الإرشاد.';
      this.notice.set(msg);
      this.toast.success('تم التحديث', msg);
    } catch {
      const msg = 'تعذر تحديث حالة الجلسة.';
      this.error.set(msg);
      this.toast.error('تعذر التحديث', msg);
    } finally {
      this.saving.set(false);
    }
  }

  protected statusLabel(status: MentorshipStatus): string {
    return STATUS_LABELS[status] ?? status;
  }

  protected statusClass(status: MentorshipStatus): string {
    return STATUS_CLASSES[status] ?? '';
  }

  protected formatDate(iso: string): string {
    try {
      return new Intl.DateTimeFormat('ar-SA', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
    } catch {
      return iso;
    }
  }
}

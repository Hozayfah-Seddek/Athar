import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  Activity,
  ApplicationRow,
  BylawSummary,
  KpiSnapshot,
  SupportTicket,
  Tier,
  TierStatus,
  TierVisibility,
} from '../../../core/models/athar.models';
import { ApiService } from '../../../core/services/api.service';

@Component({
  selector: 'athar-admin-dashboard',
  standalone: true,
  imports: [FormsModule],
  template: `
    <section class="mx-auto max-w-7xl space-y-10 px-4 py-10 sm:px-6">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 class="text-3xl font-bold text-slate-900">لوحة العمليات والإدارة</h1>
          <p class="mt-1 text-sm text-slate-600">مؤشرات الأداء التنفيذية، سجل الأعضاء، الحضور، اللوائح والتذاكر.</p>
        </div>
        <button
          type="button"
          (click)="loadAll()"
          class="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
        >
          تحديث البيانات
        </button>
      </div>

      @if (notice()) {
        <div role="status" class="rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-900 ring-1 ring-emerald-200">
          {{ notice() }}
        </div>
      }

      @if (kpis(); as k) {
        <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <article class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 class="text-xs font-semibold text-slate-500">الأعضاء النشطون</h2>
            <p class="mt-2 text-3xl font-extrabold text-emerald-700">{{ k.activeMembers }}</p>
          </article>
          <article class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 class="text-xs font-semibold text-slate-500">طلبات بانتظار السداد</h2>
            <p class="mt-2 text-3xl font-extrabold text-amber-600">{{ k.pendingApplications }}</p>
          </article>
          <article class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 class="text-xs font-semibold text-slate-500">العضويات المنتهية</h2>
            <p class="mt-2 text-3xl font-extrabold text-slate-700">{{ k.expiredMembers }}</p>
          </article>
          <article class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 class="text-xs font-semibold text-slate-500">متوسط CES (30 يوماً)</h2>
            <p class="mt-2 text-3xl font-extrabold text-slate-900">
              {{ k.ces30dAverage !== null ? k.ces30dAverage.toFixed(1) : '—' }}
            </p>
            <p class="text-xs text-slate-400">{{ k.ces30dResponses }} استجابة</p>
          </article>
          <article class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 class="text-xs font-semibold text-slate-500">تذاكر الذكاء المفتوحة</h2>
            <p class="mt-2 text-3xl font-extrabold text-red-700">{{ k.openTickets }}</p>
          </article>
        </div>
      }

      @if (editingTier(); as tier) {
        <section class="rounded-2xl border border-amber-300 bg-amber-50/40 p-6 shadow-sm">
          <div class="flex items-center justify-between gap-4">
            <h2 class="text-lg font-bold text-slate-900">تحرير الفئة: {{ tier.code }}</h2>
            <button
              type="button"
              (click)="editingTier.set(null)"
              class="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700"
            >
              إغلاق المحرر
            </button>
          </div>
          <form (submit)="saveTier($event, tier.id)" class="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label for="tier-name-ar" class="block text-sm font-semibold text-slate-800">الاسم بالعربية</label>
              <input id="tier-name-ar" name="nameAr" type="text" required [(ngModel)]="tierForm.nameAr" class="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2" />
            </div>
            <div>
              <label for="tier-name-en" class="block text-sm font-semibold text-slate-800">الاسم بالإنجليزية</label>
              <input id="tier-name-en" name="nameEn" type="text" dir="ltr" required [(ngModel)]="tierForm.nameEn" class="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2" />
            </div>
            <div>
              <label for="tier-fee" class="block text-sm font-semibold text-slate-800">الرسوم السنوية (بالهللة)</label>
              <input id="tier-fee" name="annualFeeHalalas" type="number" min="0" required [(ngModel)]="tierForm.annualFeeHalalas" class="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2" />
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label for="tier-status" class="block text-sm font-semibold text-slate-800">الحالة</label>
                <select id="tier-status" name="status" [(ngModel)]="tierForm.status" class="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2">
                  <option value="DRAFT">DRAFT</option>
                  <option value="PUBLISHED">PUBLISHED</option>
                  <option value="ARCHIVED">ARCHIVED</option>
                </select>
              </div>
              <div>
                <label for="tier-vis" class="block text-sm font-semibold text-slate-800">الظهور</label>
                <select id="tier-vis" name="visibility" [(ngModel)]="tierForm.visibility" class="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2">
                  <option value="PRIVATE">PRIVATE</option>
                  <option value="PUBLIC">PUBLIC</option>
                </select>
              </div>
            </div>
            <div class="sm:col-span-2">
              <label for="tier-benefits" class="block text-sm font-semibold text-slate-800">المزايا</label>
              <textarea id="tier-benefits" name="benefitsAr" rows="2" [(ngModel)]="tierForm.benefitsAr" class="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2"></textarea>
            </div>
            <div class="sm:col-span-2">
              <button type="submit" class="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800">
                حفظ التعديلات
              </button>
            </div>
          </form>
        </section>
      }

      <div class="grid gap-6 lg:grid-cols-2">
        <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 class="text-lg font-bold text-slate-900">تسجيل حضور الفعاليات والتطوع</h2>
          <form (submit)="checkIn($event)" class="mt-4 space-y-4">
            <div>
              <label for="checkin-activity" class="block text-sm font-semibold text-slate-800">الفعالية</label>
              <select
                id="checkin-activity"
                name="activityId"
                [(ngModel)]="selectedActivityId"
                class="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                @for (act of activities(); track act.id) {
                  <option [ngValue]="act.id">{{ act.titleAr }} ({{ act.points }} نقطة)</option>
                }
              </select>
            </div>
            <div>
              <label for="checkin-member" class="block text-sm font-semibold text-slate-800">رقم العضوية (QR)</label>
              <input
                id="checkin-member"
                name="membershipNumber"
                type="text"
                dir="ltr"
                required
                placeholder="ATH-00001001"
                autocorrect="off"
                autocapitalize="none"
                spellcheck="false"
                [(ngModel)]="checkInNumber"
                class="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <button type="submit" class="rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-800">
              تأكيد الحضور ومنح النقاط
            </button>
          </form>
        </section>

        <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div class="flex items-center justify-between gap-4">
            <h2 class="text-lg font-bold text-slate-900">فهرس اللوائح (RAG)</h2>
            <button
              type="button"
              (click)="reindex()"
              class="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
            >
              إعادة فهرسة اللوائح (Reindex)
            </button>
          </div>
          <ul class="mt-4 space-y-2 text-sm">
            @for (b of bylaws(); track b.file) {
              <li class="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-2.5">
                <span>
                  <span class="font-bold text-slate-900">{{ b.title }}</span>
                  <span class="ms-2 font-mono text-xs text-slate-500">{{ b.file }}</span>
                </span>
                <span class="rounded-md bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                  {{ b.articles }} مواد
                </span>
              </li>
            } @empty {
              <li class="text-slate-500">لم تُرجع بيانات الفهرس (تأكد من تفعيل AI).</li>
            }
          </ul>
        </section>
      </div>

      <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 class="text-lg font-bold text-slate-900">سجل الأعضاء والطلبات</h2>
        <div class="mt-4 overflow-x-auto">
          <table class="w-full text-start text-sm">
            <thead class="border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th scope="col" class="py-2 pe-4 text-start">رقم العضوية</th>
                <th scope="col" class="py-2 pe-4 text-start">الاسم</th>
                <th scope="col" class="py-2 pe-4 text-start">البريد</th>
                <th scope="col" class="py-2 pe-4 text-start">الفئة</th>
                <th scope="col" class="py-2 text-start">الحالة</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @for (row of applications(); track row.id) {
                <tr>
                  <td class="py-2.5 pe-4 font-mono text-xs" dir="ltr">{{ row.membershipNumber }}</td>
                  <td class="py-2.5 pe-4 font-medium text-slate-900">{{ row.fullNameAr }}</td>
                  <td class="py-2.5 pe-4 text-slate-600" dir="ltr">{{ row.email }}</td>
                  <td class="py-2.5 pe-4">{{ row.tierCode }}</td>
                  <td class="py-2.5">
                    <span class="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold">{{ row.status }}</span>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5" class="py-4 text-center text-slate-500">لا توجد طلبات مسجلة بعد.</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 class="text-lg font-bold text-slate-900">تذاكر التصعيد من المساعد الذكي (Zero-PII)</h2>
        <div class="mt-4 overflow-x-auto">
          <table class="w-full text-start text-sm">
            <thead class="border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th scope="col" class="py-2 pe-4 text-start">#</th>
                <th scope="col" class="py-2 pe-4 text-start">القسم</th>
                <th scope="col" class="py-2 pe-4 text-start">النية</th>
                <th scope="col" class="py-2 text-start">السؤال المنقّح من البيانات الشخصية</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @for (t of tickets(); track t.id) {
                <tr>
                  <td class="py-2.5 pe-4 font-mono text-xs">{{ t.id }}</td>
                  <td class="py-2.5 pe-4 font-semibold text-amber-800">{{ t.department }}</td>
                  <td class="py-2.5 pe-4 text-xs text-slate-600">{{ t.intent }}</td>
                  <td class="py-2.5 text-slate-800">{{ t.questionRedacted }}</td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="4" class="py-4 text-center text-slate-500">لا توجد تذاكر مفتوحة حالياً.</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </section>

      <section class="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 class="text-lg font-bold text-slate-900">فئات العضوية (بما فيها المسودات)</h2>
        <div class="mt-4 flex flex-wrap gap-3">
          @for (t of tiers(); track t.id) {
            <button
              type="button"
              (click)="selectTier(t)"
              class="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium hover:bg-slate-50"
            >
              {{ t.nameAr }} ({{ t.code }}) — {{ t.status }} / {{ t.visibility }}
            </button>
          }
        </div>
      </section>
    </section>
  `,
})
export class AdminDashboardComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);

  protected readonly kpis = signal<KpiSnapshot | null>(null);
  protected readonly applications = signal<ApplicationRow[]>([]);
  protected readonly activities = signal<Activity[]>([]);
  protected readonly bylaws = signal<BylawSummary[]>([]);
  protected readonly tickets = signal<SupportTicket[]>([]);
  protected readonly tiers = signal<Tier[]>([]);
  protected readonly editingTier = signal<Tier | null>(null);
  protected readonly notice = signal<string | null>(null);

  protected selectedActivityId: number | null = null;
  protected checkInNumber = '';
  protected tierForm: {
    nameAr: string;
    nameEn: string;
    annualFeeHalalas: number;
    benefitsAr: string;
    status: TierStatus;
    visibility: TierVisibility;
  } = {
    nameAr: '',
    nameEn: '',
    annualFeeHalalas: 0,
    benefitsAr: '',
    status: 'DRAFT',
    visibility: 'PRIVATE',
  };

  async ngOnInit(): Promise<void> {
    await this.loadAll();
    const tierIdParam = this.route.snapshot.paramMap.get('id');
    if (tierIdParam) {
      const id = Number(tierIdParam);
      if (!Number.isNaN(id)) {
        try {
          this.selectTier(await firstValueFrom(this.api.getAdminTier(id)));
        } catch {
          // Ignore unknown tier ID in URL.
        }
      }
    }
  }

  protected async loadAll(): Promise<void> {
    const [kpis, apps, acts, tickets, tiers] = await Promise.all([
      firstValueFrom(this.api.getKpis()),
      firstValueFrom(this.api.getApplications(0, 20)),
      firstValueFrom(this.api.getActivities()),
      firstValueFrom(this.api.getOpenTickets()),
      firstValueFrom(this.api.getAdminTiers()),
    ]);
    this.kpis.set(kpis);
    this.applications.set(apps.content);
    this.activities.set(acts);
    if (acts.length > 0 && this.selectedActivityId === null) {
      this.selectedActivityId = acts[0].id;
    }
    this.tickets.set(tickets);
    this.tiers.set(tiers);
    try {
      this.bylaws.set(await firstValueFrom(this.api.getBylaws()));
    } catch {
      this.bylaws.set([]);
    }
  }

  protected async checkIn(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.selectedActivityId || !this.checkInNumber.trim()) {
      return;
    }
    await firstValueFrom(this.api.recordAttendance(this.selectedActivityId, this.checkInNumber.trim()));
    this.notice.set(`تم تسجيل حضور ${this.checkInNumber.trim()} وتحديث النقاط.`);
    this.checkInNumber = '';
    await this.loadAll();
  }

  protected async reindex(): Promise<void> {
    await firstValueFrom(this.api.reindexBylaws());
    this.notice.set('تم إرسال طلب إعادة فهرسة اللوائح.');
    await this.loadAll();
  }

  protected selectTier(t: Tier): void {
    this.editingTier.set(t);
    this.tierForm = {
      nameAr: t.nameAr,
      nameEn: t.nameEn,
      annualFeeHalalas: t.annualFeeHalalas,
      benefitsAr: t.benefitsAr ?? '',
      status: t.status,
      visibility: t.visibility,
    };
  }

  protected async saveTier(event: Event, id: number): Promise<void> {
    event.preventDefault();
    const updated = await firstValueFrom(this.api.updateAdminTier(id, this.tierForm));
    this.editingTier.set(updated);
    this.notice.set(`تم تحديث فئة ${updated.code}.`);
    await this.loadAll();
  }
}

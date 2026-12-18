import { Component, effect, inject, OnInit, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { CxDomain } from '../../core/models/athar.models';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'athar-profile-editor',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="cxa-page-shell">
      <div class="cxa-page-hero">
        <div class="mx-auto flex max-w-2xl flex-wrap items-end justify-between gap-3">
          <div>
            <h1 class="text-2xl font-extrabold text-white sm:text-3xl">ملفي في دليل الأعضاء</h1>
            <p class="mt-1.5 text-sm text-white/75">
              تحكّم بظهور خبراتك المهنية في الدليل العام وفق تفضيلات الخصوصية.
            </p>
          </div>
          <a routerLink="/directory" class="rounded-lg border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/20">
            عرض الدليل العام <svg class="ui-arrow inline-block" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
          </a>
        </div>
      </div>

      <section class="mx-auto max-w-2xl px-4 pt-8 sm:px-6">

      @if (notice()) {
        <p role="status" class="mt-4 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-900 ring-1 ring-emerald-200">
          {{ notice() }}
        </p>
      }
      @if (error()) {
        <p role="alert" class="mt-4 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800 ring-1 ring-red-200">
          {{ error() }}
        </p>
      }

      @if (loading()) {
        <div class="mt-6 h-64 ui-skeleton rounded-2xl bg-slate-200/70"></div>
      } @else if (!loaded()) {
        <div class="mt-6 rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <p class="text-sm text-slate-600">المحرر غير متاح حالياً حتى يتم تحميل بيانات ملفك بنجاح.</p>
          <button
            type="button"
            (click)="loadProfile()"
            class="mt-4 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800"
          >
            إعادة المحاولة
          </button>
        </div>
      } @else {
        <form (submit)="save($event)" class="mt-6 space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div>
            <label for="dir-bio" class="block text-sm font-semibold text-slate-800">النبذة المهنية</label>
            <span id="dir-bio-hint" class="mb-1 block text-xs text-slate-500">
              عرّف بخبرتك في تجربة العميل (حتى 1000 حرف).
            </span>
            <textarea
              id="dir-bio"
              name="bioAr"
              rows="4"
              maxlength="1000"
              aria-describedby="dir-bio-hint"
              [value]="bioAr()"
              (input)="bioAr.set($any($event.target).value)"
              [disabled]="saving()"
              class="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 disabled:bg-slate-100 disabled:opacity-60"
            ></textarea>
          </div>

          <div>
            <label for="dir-specs" class="block text-sm font-semibold text-slate-800">المجالات والتخصصات</label>
            <span id="dir-specs-hint" class="mb-1 block text-xs text-slate-500">
              اختر من مجالات الجمعية المعتمدة أو أضف تخصصات مفصولة بفاصلة «،» (بحد أقصى 10 تخصصات)
            </span>
            @if (domains().length > 0) {
              <div class="mb-2 flex flex-wrap gap-1.5" role="group" aria-label="مجالات الجمعية المعتمدة">
                @for (d of domains(); track d.id) {
                  <button
                    type="button"
                    (click)="toggleDomain(d.nameAr)"
                    [disabled]="saving()"
                    class="rounded-full border px-3 py-1 text-xs font-semibold transition"
                    [class]="hasSpecialty(d.nameAr) ? 'border-[#3D3D96] bg-[#3D3D96] text-white' : 'border-slate-300 bg-slate-50 text-slate-700 hover:border-[#3D3D96]'"
                  >
                    {{ hasSpecialty(d.nameAr) ? '✓ ' : '+ ' }}{{ d.nameAr }}
                  </button>
                }
              </div>
            }
            <input
              id="dir-specs"
              name="specialties"
              type="text"
              aria-describedby="dir-specs-hint"
              [value]="specialtiesText()"
              (input)="onSpecialtiesInput($any($event.target).value)"
              [disabled]="saving()"
              class="w-full rounded-xl border border-slate-300 px-3 py-2 text-slate-900 disabled:bg-slate-100 disabled:opacity-60"
            />
          </div>

          <fieldset [disabled]="saving()" class="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 disabled:opacity-60">
            <legend class="px-1 text-sm font-bold text-slate-900">تفضيلات الخصوصية والمشاركة</legend>
            <label class="flex cursor-pointer items-start gap-3 text-sm text-slate-800">
              <input
                type="checkbox"
                name="showInDirectory"
                [checked]="showInDirectory()"
                (change)="showInDirectory.set($any($event.target).checked)"
                [disabled]="saving()"
                class="mt-1 h-4 w-4 accent-emerald-700"
              />
              <span>
                <span class="font-semibold">أوافق على إظهار ملفي في دليل الأعضاء</span>
                <span class="mt-0.5 block text-xs text-slate-500">
                  عند التفعيل تظهر هذه الحقول فقط للعامة: الاسم، الفئة، النبذة المهنية، التخصصات، وحالة التحدث. لا يُنشر البريد الإلكتروني أو الجوال أو الهوية أو رقم العضوية.
                </span>
              </span>
            </label>

            <label class="flex cursor-pointer items-center gap-3 text-sm text-slate-800">
              <input
                type="checkbox"
                name="speakerAvailable"
                [checked]="speakerAvailable()"
                (change)="speakerAvailable.set($any($event.target).checked)"
                [disabled]="saving()"
                class="h-4 w-4 accent-emerald-700"
              />
              <span>متاح كمتحدث في فعاليات ولقاءات الجمعية</span>
            </label>
          </fieldset>

          <div class="flex justify-end">
            <button
              type="submit"
              [disabled]="saving()"
              class="rounded-xl bg-emerald-700 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-800 disabled:opacity-60"
            >
              {{ saving() ? 'جارٍ الحفظ…' : 'حفظ الملف' }}
            </button>
          </div>
        </form>
      }
      </section>
    </div>
  `,
})
export class ProfileEditorComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  protected readonly bioAr = signal('');
  protected readonly specialties = signal<string[]>([]);
  protected readonly specialtiesText = signal('');
  protected readonly domains = signal<CxDomain[]>([]);
  protected readonly showInDirectory = signal(false);
  protected readonly speakerAvailable = signal(false);

  protected readonly loading = signal(false);
  protected readonly loaded = signal(false);
  protected readonly saving = signal(false);
  protected readonly notice = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  private didInitSessionSync = false;
  private loadSeq = 0;
  private pendingSessionReload = false;

  constructor() {
    effect(() => {
      this.auth.sessionVersion();
      if (!this.didInitSessionSync) {
        this.didInitSessionSync = true;
        return;
      }
      untracked(() => {
        if (this.saving()) {
          this.pendingSessionReload = true;
        } else {
          void this.loadProfile();
        }
      });
    });
  }

  ngOnInit(): void {
    void this.loadProfile();
    void firstValueFrom(this.api.getPublicDomains())
      .then((list) => this.domains.set(list))
      .catch(() => this.domains.set([]));
  }

  protected hasSpecialty(name: string): boolean {
    return this.specialties().includes(name);
  }

  protected toggleDomain(name: string): void {
    const current = this.specialties();
    const next = current.includes(name)
      ? current.filter((s) => s !== name)
      : [...current, name].slice(0, 10);
    this.specialties.set(next);
    this.specialtiesText.set(next.join('، '));
  }

  protected onSpecialtiesInput(value: string): void {
    this.specialtiesText.set(value);
    this.specialties.set(this.parseSpecialtiesInput(value));
  }

  private parseSpecialtiesInput(raw: string): string[] {
    const known = this.domains()
      .map((d) => d.nameAr.trim())
      .filter((name) => name.length > 0)
      .sort((a, b) => b.length - a.length);
    const result: string[] = [];
    let i = 0;
    while (i < raw.length) {
      while (i < raw.length && (raw[i] === '،' || raw[i] === ',' || /\s/.test(raw[i]))) {
        i++;
      }
      if (i >= raw.length) break;
      const matched = known.find((name) => {
        if (!raw.startsWith(name, i)) return false;
        const rest = raw.slice(i + name.length);
        return rest.length === 0 || /^\s*(?:[،,]|$)/.test(rest);
      });
      if (matched) {
        result.push(matched);
        i += matched.length;
      } else {
        let end = i;
        while (end < raw.length && raw[end] !== '،' && raw[end] !== ',') {
          end++;
        }
        const token = raw.slice(i, end).trim();
        if (token) result.push(token);
        i = end;
      }
    }
    return result;
  }

  protected async loadProfile(): Promise<void> {
    const seq = ++this.loadSeq;
    const session = this.auth.sessionVersion();
    this.pendingSessionReload = false;
    this.loading.set(true);
    this.loaded.set(false);
    this.error.set(null);
    this.notice.set(null);
    try {
      const p = await firstValueFrom(this.api.getMemberProfile());
      if (seq !== this.loadSeq || session !== this.auth.sessionVersion()) return;
      const loadedSpecs = [...(p.specialties ?? [])];
      this.bioAr.set(p.bioAr ?? '');
      this.specialties.set(loadedSpecs);
      this.specialtiesText.set(loadedSpecs.join('، '));
      this.showInDirectory.set(p.showInDirectory);
      this.speakerAvailable.set(p.speakerAvailable);
      this.loaded.set(true);
    } catch {
      if (seq === this.loadSeq && session === this.auth.sessionVersion()) {
        this.error.set('تعذر تحميل بيانات ملفك.');
      }
    } finally {
      if (seq === this.loadSeq) {
        this.loading.set(false);
      }
    }
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    if (!this.loaded() || this.saving()) return;
    const saveSession = this.auth.sessionVersion();
    const specialties = this.specialties().slice(0, 10);
    const payload = {
      bioAr: this.bioAr().trim(),
      specialties,
      showInDirectory: this.showInDirectory(),
      speakerAvailable: this.speakerAvailable(),
    };

    this.saving.set(true);
    this.notice.set(null);
    this.error.set(null);
    try {
      await this.auth.ensureCsrf();
      if (this.auth.sessionVersion() !== saveSession) return;
      const updated = await firstValueFrom(this.api.updateMemberProfile(payload));
      if (this.auth.sessionVersion() !== saveSession) return;
      const savedSpecs = [...(updated.specialties ?? [])];
      this.bioAr.set(updated.bioAr ?? '');
      this.specialties.set(savedSpecs);
      this.specialtiesText.set(savedSpecs.join('، '));
      this.showInDirectory.set(updated.showInDirectory);
      this.speakerAvailable.set(updated.speakerAvailable);
      const msg = 'تم حفظ ملفك وتفضيلات الظهور بنجاح.';
      this.notice.set(msg);
      this.toast.success('تم حفظ الملف', msg);
    } catch {
      if (this.auth.sessionVersion() === saveSession) {
        const msg = 'تعذر حفظ الملف. تحقق من الحقول المدخلة وحاول مرة أخرى.';
        this.error.set(msg);
        this.toast.error('تعذر حفظ الملف', msg);
      }
    } finally {
      this.saving.set(false);
      if (this.pendingSessionReload || this.auth.sessionVersion() !== saveSession) {
        this.pendingSessionReload = false;
        void this.loadProfile();
      }
    }
  }
}

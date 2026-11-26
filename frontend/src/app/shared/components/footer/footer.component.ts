import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'athar-footer',
  standalone: true,
  imports: [RouterLink],
  template: `
    <footer class="bg-[#0b0e1d] px-6 pb-8 pt-16 text-white">
      <div class="mx-auto grid max-w-[1400px] gap-10 border-b border-white/10 pb-12 sm:grid-cols-2 lg:grid-cols-4">
        <div class="max-w-sm">
          <img
            src="/cxa/footer-logo.png"
            alt="جمعية تجربة العميل السعودية"
            class="mb-4 h-12 w-auto object-contain"
          />
          <p class="text-sm leading-relaxed text-white/65">
            منصة أثر — البوابة الرقمية للعضويات والفعاليات وبطاقات الهوية المهنية لجمعية تجربة العميل السعودية.
          </p>
        </div>

        <div>
          <h3 class="mb-4 text-base font-semibold text-white">العضويات والخدمات</h3>
          <ul class="space-y-3 text-sm text-white/65">
            <li><a routerLink="/tiers" class="transition hover:text-white">فئات العضوية</a></li>
            <li><a routerLink="/register" class="transition hover:text-white">طلب انضمام جديد</a></li>
            <li><a routerLink="/directory" class="transition hover:text-white">دليل الأعضاء</a></li>
            <li><a routerLink="/studio" class="transition hover:text-white">استوديو بطاقة العضوية</a></li>
          </ul>
        </div>

        <div>
          <h3 class="mb-4 text-base font-semibold text-white">بوابة الأعضاء</h3>
          <ul class="space-y-3 text-sm text-white/65">
            <li><a routerLink="/login" class="transition hover:text-white">تسجيل الدخول</a></li>
            <li><a routerLink="/member" class="transition hover:text-white">لوحة العضو</a></li>
            <li><a routerLink="/checkin" class="transition hover:text-white">تسجيل حضور الفعاليات</a></li>
          </ul>
        </div>

        <div>
          <h3 class="mb-4 text-base font-semibold text-white">تواصل معنا</h3>
          <ul class="space-y-3 text-sm text-white/65">
            <li dir="ltr" class="text-end">Care&#64;cxa.sa</li>
            <li>الرياض — المملكة العربية السعودية</li>
            <li class="text-xs text-white/45">ترخيص المركز الوطني لتنمية القطاع غير الربحي رقم (2282)</li>
          </ul>
        </div>
      </div>

      <div class="mx-auto mt-6 flex max-w-[1400px] flex-wrap items-center justify-between gap-4 text-xs text-white/50">
        <p>© جمعية تجربة العميل السعودية (CXA). جميع الحقوق محفوظة.</p>
        <p>منصة أثر — Athar CX Platform</p>
      </div>
    </footer>
  `,
})
export class FooterComponent {}

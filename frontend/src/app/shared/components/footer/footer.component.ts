import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'athar-footer',
  standalone: true,
  imports: [RouterLink],
  template: `
    <footer class="bg-[#23224E] px-6 pb-8 pt-16 text-white">
      <div class="mx-auto grid max-w-[1400px] gap-10 border-b border-white/10 pb-12 sm:grid-cols-2 lg:grid-cols-3">
        <div class="max-w-sm">
          <img
            src="/brand/cxa-logo-white.svg"
            alt="جمعية تجربة العميل السعودية"
            class="mb-4 h-11 min-w-[120px] w-auto object-contain"
          />
          <p class="text-sm leading-relaxed text-[#C7C7E4]">
            منصة أثر — البوابة الرقمية للعضويات والفعاليات وبطاقات الهوية المهنية لجمعية تجربة العميل السعودية.
          </p>
        </div>

        <div>
          @if (!auth.isLoggedIn()) {
            <h3 class="mb-4 text-base font-semibold text-white">العضويات</h3>
            <ul class="space-y-3 text-sm text-white/65">
              <li><a routerLink="/tiers" class="transition hover:text-white">فئات العضوية</a></li>
              <li><a routerLink="/news" class="transition hover:text-white">الأخبار والإعلانات</a></li>
              <li><a routerLink="/register" class="transition hover:text-white">طلب انضمام جديد</a></li>
              <li><a routerLink="/login" class="transition hover:text-white">تسجيل الدخول</a></li>
            </ul>
          } @else if (auth.isStaff()) {
            <h3 class="mb-4 text-base font-semibold text-white">لوحة العمليات</h3>
            <ul class="space-y-3 text-sm text-white/65">
              <li><a routerLink="/admin" class="transition hover:text-white">نظرة عامة</a></li>
              <li><a routerLink="/admin/applications" class="transition hover:text-white">سجل العضويات</a></li>
              <li><a routerLink="/admin/activities" class="transition hover:text-white">الفعاليات والحضور</a></li>
              <li><a routerLink="/admin/news" class="transition hover:text-white">الأخبار والإعلانات</a></li>
              <li><a routerLink="/admin/services" class="transition hover:text-white">خدمات المنشآت</a></li>
              <li><a routerLink="/admin/tickets" class="transition hover:text-white">تذاكر الدعم</a></li>
            </ul>
          } @else if (auth.hasUnlockedPortal()) {
            <h3 class="mb-4 text-base font-semibold text-white">بوابة الأعضاء</h3>
            <ul class="space-y-3 text-sm text-white/65">
              <li><a routerLink="/member" class="transition hover:text-white">لوحة العضو</a></li>
              <li><a routerLink="/services" class="transition hover:text-white">خدمات المنشآت</a></li>
              <li>
                <a routerLink="/member/services" class="transition hover:text-white">
                  {{ auth.isOrganization() ? 'إدارة خدمات المنشأة' : 'طلبات خدمات المنشآت' }}
                </a>
              </li>
              <li><a routerLink="/mentorship" class="transition hover:text-white">الإرشاد المهني</a></li>
              <li><a routerLink="/news" class="transition hover:text-white">الأخبار والإعلانات</a></li>
              <li><a routerLink="/directory" class="transition hover:text-white">دليل الأعضاء</a></li>
              <li><a routerLink="/checkin" class="transition hover:text-white">تسجيل حضور الفعاليات</a></li>
            </ul>
          } @else {
            <h3 class="mb-4 text-base font-semibold text-white">حالة العضوية</h3>
            <ul class="space-y-3 text-sm text-white/65">
              <li><a routerLink="/member" class="transition hover:text-white">حالة التفعيل</a></li>
            </ul>
          }
        </div>

        <div>
          <h3 class="mb-4 text-base font-semibold text-white">تواصل معنا</h3>
          <ul class="space-y-3 text-sm text-white/65">
            <li dir="ltr" class="text-end">
              <a href="mailto:pr@cxa.sa" class="transition hover:text-white">pr&#64;cxa.sa</a>
            </li>
            <li dir="ltr" class="flex flex-wrap justify-end gap-3 text-xs">
              <a href="https://cxa.sa" target="_blank" rel="noopener" class="transition hover:text-white">cxa.sa</a>
              <a href="https://www.linkedin.com/company/cxsaudi" target="_blank" rel="noopener" class="transition hover:text-white">LinkedIn</a>
              <a href="https://x.com/CXSaudi" target="_blank" rel="noopener" class="transition hover:text-white">X</a>
            </li>
            <li>الرياض — المملكة العربية السعودية</li>
            <li class="text-xs text-white/45">ترخيص المركز الوطني لتنمية القطاع غير الربحي رقم (2282)</li>
          </ul>
        </div>
      </div>

      <div class="mx-auto mt-6 flex max-w-[1400px] flex-wrap items-center justify-between gap-4 text-xs text-[#C7C7E4]/80">
        <p>© جمعية تجربة العميل السعودية (CXA). جميع الحقوق محفوظة.</p>
        <p>منصة أثر — Athar CX Platform</p>
      </div>
    </footer>
  `,
})
export class FooterComponent {
  protected readonly auth = inject(AuthService);
}

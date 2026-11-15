import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'athar-footer',
  standalone: true,
  imports: [RouterLink],
  template: `
    <footer class="mt-16 border-t border-slate-200 bg-white py-8 text-sm text-slate-600">
      <div class="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6">
        <p>منصة أثر — جمعية تجربة العميل السعودية. جميع الحقوق محفوظة.</p>
        <ul class="flex flex-wrap gap-4">
          <li><a routerLink="/tiers" class="hover:text-emerald-700">فئات العضوية</a></li>
          <li><a routerLink="/register" class="hover:text-emerald-700">التسجيل</a></li>
          <li><a routerLink="/studio" class="hover:text-emerald-700">بطاقة لينكدإن</a></li>
        </ul>
      </div>
    </footer>
  `,
})
export class FooterComponent {}

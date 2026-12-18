import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ServicesMarketplaceComponent } from './services-marketplace.component';

describe('ServicesMarketplaceComponent', () => {
  it('loads public services with price/category/delivery mode and filters by serviceType', async () => {
    await TestBed.configureTestingModule({
      imports: [ServicesMarketplaceComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(ServicesMarketplaceComponent);
    const httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const initReq = httpMock.expectOne('/api/member/services/catalog');
    initReq.flush([
      {
        id: '1',
        providerNameAr: 'سارة العتيبي',
        providerNameEn: 'Sara',
        providerTierNameAr: 'سفير',
        providerLinkedinUrl: 'https://www.linkedin.com/in/sara',
        title: 'تدقيق رحلة العميل',
        description: 'مراجعة رقمية',
        serviceType: 'PAID',
        category: 'تصميم الرحلات',
        deliveryMode: 'REMOTE',
        priceHalalas: 150000,
        active: true,
        createdAt: '2026-12-01T10:00:00Z',
      },
    ]);
    await fixture.whenStable();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('تدقيق رحلة العميل');
    expect(root.textContent).toContain('تصميم الرحلات');
    expect(root.textContent).toContain('عن بُعد');
    expect(root.textContent).toContain('1,500 ر.س');
    expect(root.textContent).toContain('LinkedIn');

    const volunteerBtn = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('خدمات تطوعية'),
    ) as HTMLButtonElement;
    volunteerBtn.click();
    fixture.detectChanges();

    const filteredReq = httpMock.expectOne('/api/member/services/catalog?serviceType=VOLUNTEER');
    filteredReq.flush([]);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(root.textContent).toContain('لا توجد خدمات مطابقة');
    httpMock.verify();
  });
});

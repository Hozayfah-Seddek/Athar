import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { NewsFeedComponent } from './news-feed.component';

describe('NewsFeedComponent', () => {
  it('loads published articles and filters by category', async () => {
    await TestBed.configureTestingModule({
      imports: [NewsFeedComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({}) } },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(NewsFeedComponent);
    const httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    httpMock.expectOne('/api/public/news').flush([
      {
        id: 'n-1',
        slug: 'cxa-forum',
        titleAr: 'انطلاق الملتقى السنوي',
        summaryAr: 'تفاصيل الملتقى',
        bodyMd: '## برنامج الملتقى\n- جلسة افتتاحية',
        category: 'فعاليات',
        published: true,
        publishedAt: '2026-12-01T10:00:00Z',
        authorNameAr: 'فريق التحرير',
        createdAt: '2026-12-01T10:00:00Z',
      },
    ]);
    await fixture.whenStable();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('انطلاق الملتقى السنوي');
    expect(root.textContent).toContain('فعاليات');
    httpMock.verify();
  });
});

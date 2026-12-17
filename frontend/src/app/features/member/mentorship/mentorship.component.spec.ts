import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MentorshipComponent } from './mentorship.component';

describe('MentorshipComponent', () => {
  it('loads public mentors and member mentorship bookings', async () => {
    await TestBed.configureTestingModule({
      imports: [MentorshipComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    const fixture = TestBed.createComponent(MentorshipComponent);
    const httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    httpMock.expectOne('/api/public/mentors').flush([
      {
        memberId: 'm-1',
        fullNameAr: 'نورة الشهري',
        fullNameEn: 'Noura',
        tierNameAr: 'سفير',
        bioAr: 'خبيرة مؤشر الجهد',
        specialties: ['CES'],
      },
    ]);
    httpMock.expectOne('/api/member/mentorships').flush([
      {
        id: 'b-1',
        menteeId: 'm-2',
        menteeNameAr: 'تركي الغامدي',
        mentorId: 'm-1',
        mentorNameAr: 'نورة الشهري',
        mentorTierNameAr: 'سفير',
        topic: 'تحليل نتائج CES',
        scheduledAt: '2027-01-10T10:00:00Z',
        status: 'REQUESTED',
        myRole: 'MENTOR',
        createdAt: '2026-12-01T10:00:00Z',
      },
    ]);
    await Promise.resolve();
    await fixture.whenStable();
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.textContent).toContain('نورة الشهري');
    expect(root.textContent).toContain('تحليل نتائج CES');
    expect(root.textContent).toContain('تأكيد الجلسة');
    httpMock.verify();
  });
});

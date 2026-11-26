import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { StaffMember, TicketRow } from '../admin.models';
import { AdminTicketsComponent } from './admin-tickets.component';

const STAFF_1 = '00000000-0000-0000-0000-000000000091';
const STAFF_2 = '00000000-0000-0000-0000-000000000092';
const TICKET_ID = '00000000-0000-0000-0000-000000000010';

const ASSIGNED_TICKET: TicketRow = {
  id: TICKET_ID,
  department: 'MEMBERSHIP',
  intent: 'INFORMATIONAL',
  priority: 'NORMAL',
  summaryAr: 'استفسار عضوية',
  questionRedacted: 'سؤال منقح',
  membershipNumber: 'ATH-00001001',
  requesterName: 'سارة الزهراني',
  requesterEmail: 'sara@example.sa',
  status: 'OPEN',
  staffNote: 'ملاحظة أولية',
  createdAt: '2026-06-01T10:00:00Z',
  updatedAt: '2026-06-01T10:00:00Z',
  assignedTo: STAFF_1,
};

const STAFF_LIST: StaffMember[] = [
  { id: STAFF_1, fullNameAr: 'سالم الإداري' },
  { id: STAFF_2, fullNameAr: 'نورة المشرفة' },
];

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('AdminTicketsComponent', () => {
  let fixture: ComponentFixture<AdminTicketsComponent>;
  let httpMock: HttpTestingController;

  async function setup(opts: { staffBehavior?: 'ok' | 'error' | 'delay'; tickets?: TicketRow[] } = {}): Promise<void> {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [AdminTicketsComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminTicketsComponent);
    httpMock = TestBed.inject(HttpTestingController);
    fixture.detectChanges();

    const dialog = (fixture.nativeElement as HTMLElement).querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = () => {
      dialog.open = true;
    };
    dialog.close = () => {
      dialog.open = false;
      dialog.dispatchEvent(new Event('close'));
    };

    if (opts.staffBehavior === 'error') {
      httpMock.expectOne('/api/admin/staff').flush('Error', { status: 503, statusText: 'Service Unavailable' });
    } else if (opts.staffBehavior !== 'delay') {
      httpMock.expectOne('/api/admin/staff').flush(STAFF_LIST);
    }

    httpMock
      .expectOne('/api/admin/tickets?status=OPEN')
      .flush(opts.tickets ?? [ASSIGNED_TICKET]);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => {
    httpMock?.verify();
  });

  function openFirstTicket(): HTMLElement {
    const root = fixture.nativeElement as HTMLElement;
    const detailsBtn = Array.from(root.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('التفاصيل'),
    ) as HTMLButtonElement;
    detailsBtn.click();
    fixture.detectChanges();
    httpMock.expectOne(`/api/admin/tickets/${TICKET_ID}/messages`).flush([]);
    fixture.detectChanges();
    return root;
  }

  it('shows a requester name separately from the redacted ticket question', async () => {
    await setup();
    const root = openFirstTicket();

    expect(root.textContent).toContain('الاسم المدخل للدعم');
    expect(root.textContent).toContain('سارة الزهراني');
    expect(root.textContent).toContain('sara@example.sa');
    expect(root.textContent).toContain('سؤال منقح');
  });

  it('preserves existing assignee option and omits assignedTo on note-only save when staff fails to load', async () => {
    await setup({ staffBehavior: 'error' });
    const root = openFirstTicket();

    const select = root.querySelector('#ticket-assignee') as HTMLSelectElement;
    expect(select.value).toBe(STAFF_1);
    expect(Array.from(select.options).some((o) => o.value === STAFF_1)).toBe(true);

    const noteEl = root.querySelector('#ticket-note') as HTMLTextAreaElement;
    noteEl.value = 'تمت المتابعة';
    noteEl.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    (root.querySelector('dialog form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    const patchReq = httpMock.expectOne(`/api/admin/tickets/${TICKET_ID}`);
    expect(patchReq.request.method).toBe('PATCH');
    expect(patchReq.request.body).toEqual({
      status: undefined,
      priority: undefined,
      staffNote: 'تمت المتابعة',
      assignedTo: undefined,
    });
    expect('assignedTo' in patchReq.request.body && patchReq.request.body.assignedTo !== undefined).toBe(false);

    patchReq.flush({ ...ASSIGNED_TICKET, staffNote: 'تمت المتابعة' });
    await fixture.whenStable();
  });

  it('keeps selection while staff loads late, and sends assignedTo only on explicit change or unassign', async () => {
    await setup({ staffBehavior: 'delay' });
    const root = openFirstTicket();

    const select = root.querySelector('#ticket-assignee') as HTMLSelectElement;
    expect(select.value).toBe(STAFF_1);

    httpMock.expectOne('/api/admin/staff').flush(STAFF_LIST);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(select.value).toBe(STAFF_1);
    expect(select.selectedOptions[0]?.textContent?.trim()).toBe('سالم الإداري');

    // Selecting another staff member explicitly includes assignedTo
    select.value = STAFF_2;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    (root.querySelector('dialog form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    const assignReq = httpMock.expectOne(`/api/admin/tickets/${TICKET_ID}`);
    expect(assignReq.request.body.assignedTo).toBe(STAFF_2);
    assignReq.flush({ ...ASSIGNED_TICKET, assignedTo: STAFF_2 });
    await fixture.whenStable();
    fixture.detectChanges();

    // Explicitly unassigning sends empty string ""
    openFirstTicket();
    const selectAfter = root.querySelector('#ticket-assignee') as HTMLSelectElement;
    selectAfter.value = '';
    selectAfter.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    (root.querySelector('dialog form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await flushMicrotasks();

    const unassignReq = httpMock.expectOne(`/api/admin/tickets/${TICKET_ID}`);
    expect(unassignReq.request.body.assignedTo).toBe('');
    unassignReq.flush({ ...ASSIGNED_TICKET, assignedTo: null });
    await fixture.whenStable();
  });
});

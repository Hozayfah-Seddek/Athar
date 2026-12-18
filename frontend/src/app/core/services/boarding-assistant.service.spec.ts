import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Component } from '@angular/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service';
import { BoardingAssistantService } from './boarding-assistant.service';
import { ToastService } from './toast.service';

@Component({ standalone: true, template: '' })
class DummyComponent {}

describe('BoardingAssistantService', () => {
  let service: BoardingAssistantService;
  let auth: AuthService;
  let router: Router;
  let toast: ToastService;

  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() { return store.size; },
    clear: () => store.clear(),
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => { store.delete(k); },
    setItem: (k: string, v: string) => { store.set(k, String(v)); },
  };

  beforeEach(() => {
    vi.useFakeTimers();
    store.clear();
    Object.defineProperty(window, 'localStorage', { value: mockStorage, configurable: true });
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideRouter([
          { path: 'tiers', component: DummyComponent },
          { path: 'member', component: DummyComponent },
          { path: 'studio', component: DummyComponent },
          { path: 'services', component: DummyComponent },
          { path: 'member/services', component: DummyComponent },
          { path: 'news', component: DummyComponent },
          { path: 'admin', component: DummyComponent },
          { path: 'admin/applications', component: DummyComponent },
        ]),
      ],
    });
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
    toast = TestBed.inject(ToastService);
    service = TestBed.inject(BoardingAssistantService);
  });

  afterEach(() => {
    service?.ngOnDestroy();
    toast?.clear();
    store.clear();
    vi.useRealTimers();
  });

  it('auto-opens once on first login for member after leaving guest route', async () => {
    await router.navigateByUrl('/tiers');
    auth.me.set({
      authenticated: true,
      username: 'member@athar.cx.sa',
      roles: ['ROLE_MEMBER'],
      memberStatus: 'ACTIVE',
      accountType: 'INDIVIDUAL',
    });
    TestBed.flushEffects();

    vi.advanceTimersByTime(600);
    expect(service.isOpen()).toBe(false);

    await router.navigateByUrl('/member');
    vi.advanceTimersByTime(500);
    expect(service.isOpen()).toBe(true);
    expect(service.view()).toBe('hub');
    expect(service.scenarios().some((s) => s.id === 'member-dashboard')).toBe(true);

    service.close();
    expect(service.isOpen()).toBe(false);

    // Re-login as same user does not auto-open again.
    auth.me.set({ authenticated: false, username: null, roles: [], memberStatus: null, accountType: null });
    TestBed.flushEffects();
    auth.me.set({
      authenticated: true,
      username: 'member@athar.cx.sa',
      roles: ['ROLE_MEMBER'],
      memberStatus: 'ACTIVE',
      accountType: 'INDIVIDUAL',
    });
    TestBed.flushEffects();
    vi.advanceTimersByTime(600);
    expect(service.isOpen()).toBe(false);
  });

  it('tracks staff separately, skips without completing, and completes with celebration and toast', async () => {
    await router.navigateByUrl('/admin');
    auth.me.set({
      authenticated: true,
      username: 'staff@athar.cx.sa',
      roles: ['ROLE_STAFF'],
      memberStatus: null,
      accountType: null,
    });
    TestBed.flushEffects();
    vi.advanceTimersByTime(500);
    expect(service.isOpen()).toBe(true);
    expect(service.scenarios().some((s) => s.id === 'staff-overview')).toBe(true);

    await service.startScenario('staff-overview');
    expect(service.view()).toBe('tour');
    service.skipScenario();
    expect(service.view()).toBe('hub');
    expect(service.isCompleted('staff-overview')).toBe(false);

    await service.startScenario('staff-overview');
    await service.nextStep();
    expect(service.isLastStep()).toBe(true);
    await service.nextStep();
    await Promise.resolve();

    expect(service.view()).toBe('hub');
    expect(service.isCompleted('staff-overview')).toBe(true);
    expect(service.justCompletedId()).toBe('staff-overview');
    expect(toast.toasts()).toHaveLength(1);
    expect(toast.toasts()[0].type).toBe('success');

    service.resetProgress();
    expect(service.completedCount()).toBe(0);
  });

  it('exposes restricted scenarios for pending members', () => {
    auth.me.set({
      authenticated: true,
      username: 'pending@athar.cx.sa',
      roles: ['ROLE_MEMBER'],
      memberStatus: 'PENDING_PAYMENT',
      accountType: 'INDIVIDUAL',
    });
    TestBed.flushEffects();
    expect(service.scenarios().map((s) => s.id)).toEqual(['pending-status', 'pending-news']);
  });

  it('hides and does not auto-open boarding assistant for grace-period members', async () => {
    await router.navigateByUrl('/member');
    auth.me.set({
      authenticated: true,
      username: 'grace@athar.cx.sa',
      roles: ['ROLE_MEMBER'],
      memberStatus: 'GRACE_PERIOD',
      accountType: 'INDIVIDUAL',
    });
    TestBed.flushEffects();
    vi.advanceTimersByTime(600);
    expect(service.scenarios()).toEqual([]);
    expect(service.isOpen()).toBe(false);
    service.open();
    expect(service.isOpen()).toBe(false);
  });
});

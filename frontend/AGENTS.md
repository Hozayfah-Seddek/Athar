# Frontend Rules — Angular 22 + Tailwind CSS v4 + Modern Web Standards

Inherits all rules from `../AGENTS.md`.

## Angular 22 Conventions
- **Standalone & Zoneless**: Every component, directive, and pipe MUST be standalone (no `NgModule`). The app is zoneless (`--zoneless` CLI default).
- **Signals First**: Use `signal()`, `computed()`, `input()`, and `output()` for component state and reactive bindings. Do NOT introduce `BehaviorSubject` or RxJS state stores where Signals suffice.
- **Modern Control Flow**: Use `@if`, `@else`, `@for (...; track ...)`, and `@switch` — NEVER `*ngIf`, `*ngFor`, or `*ngSwitch`.
- **OnPush / Signal-driven templates**: Avoid calling heavy methods directly inside templates; expose `computed()` signals.

## RTL Arabic Layout & Tailwind v4
- Root document is `<html lang="ar" dir="rtl">` (`src/index.html`).
- Always use CSS logical properties and Tailwind logical utilities: `ms-*`, `me-*`, `ps-*`, `pe-*`, `text-start`, `text-end`, `margin-inline-start`, `margin-block-end` — NEVER hardcode `ml-*`, `mr-*`, `text-left`, or `text-right` for directional flow.
- Keep Tailwind config in `src/styles.css` (`@import 'tailwindcss';`) alongside `tailwind.config.js`.

## Modern Web Standards (MANDATORY)
1. **Semantic HTML**:
   - Single `<h1>` per page/view (dialogs may have their own `<h1>` or heading).
   - Use `<header>`, `<nav>`, `<main>`, `<section>`, `<article>`, `<footer>`.
   - Use `<button type="button">` for non-submit actions and `<a>` strictly for route/URL navigation.
   - Hide decorative SVGs with `aria-hidden="true"`.
2. **Native Modals (`<dialog>`)**:
   - Use `<dialog #dialogRef closedby="any">` opened with `dialogRef.showModal()` — NEVER build custom `div` modal overlays or `role="dialog"` wrappers.
   - Include a visible close `<button type="button">` inside every `<dialog>`.
3. **Accessible Forms & Post-Interaction Validation**:
   - Group 2–5 mutually exclusive choices as `<input type="radio">` inside `<fieldset><legend>...</legend></fieldset>` (never `<select>` for 3 options).
   - Place format hints and password rules **above** the `<input>` so mobile keyboards and browser autofill popovers do not cover them.
   - Style invalid fields ONLY after user interaction using `:is(:user-invalid, .user-invalid-fallback)` and adjacent `.error-msg` — NEVER raw `:invalid` on page load.
   - Do not disable submit buttons to block invalid submissions; validate on submit and focus the first invalid field, and disable only while an in-flight request is submitting.
   - Include proper `autocomplete` tokens (`name`, `email`, `tel`, `username`, `current-password`, `new-password`) and `autocorrect="off" autocapitalize="none" spellcheck="false"` on email, phone, and code identifiers.
4. **IME-Safe Enter-to-Submit (Chat & Search)**:
   - On custom `Enter` keydown handlers, guard composition:
     `if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); if (event.isComposing || event.keyCode === 229) return; form.requestSubmit(); }`
   - Always keep an explicit `<button type="submit">` alongside the shortcut.

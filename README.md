# Athar (أثر) — Saudi CX Association Platform

End-to-end Customer Experience (CX) platform for the Saudi CX Association (**جمعية تجربة العميل السعودية**), built as a single-origin, Replit-compatible enterprise monolith.

## Tech Stack
- **Backend**: Java 25 LTS, Spring Boot 4.1.2, Spring Security (Session + CSRF), Spring Data JPA, Flyway
- **AI Module**: Spring AI 2.0.2 (`sa.cx.athar.ai.*`), isolated behind `@ConditionalOnAiEnabled`
- **Frontend**: Angular 22 (standalone, zoneless, Signals), Tailwind CSS v4, RTL Arabic UI
- **Database**: PostgreSQL (Flyway-managed schema; money stored in integer halalas)
- **Deployment**: Single-port bundle (`:8080`) where Spring Boot serves compiled Angular assets from `classpath:/static/`

## Quick Start

**Option A — Static Demo Mode (Zero backend, zero DB, runs in browser):**
```bash
cd frontend
npm ci
npm run start:demo      # http://localhost:4200 with built-in mock API
# Or build a static bundle for Nginx / Cloudflare Pages / GitHub Pages:
npm run build:demo
```

**Option B — Full Stack with Docker (Spring Boot + PostgreSQL + Spring AI):**
```bash
docker compose up --build
# In a second terminal once booted:
bash scripts/seed-data.sh
```

**Option C — Local full-stack coding (Docker DB + included Maven Wrapper `./mvnw`):**
```bash
docker compose up -d db
bash scripts/build-all.sh
cd backend && ./mvnw spring-boot:run
```

Open `http://localhost:8080` (demo login: `member@athar.cx.sa` / `Athar2026!` or `staff@athar.cx.sa` / `Athar2026!`).

## Documentation Index

| Document | Audience | Purpose |
|---|---|---|
| [docs/ROADMAP.md](docs/ROADMAP.md) | All developers & AI | 11-day marathon breakdown, subtasks, and verification per person |
| [docs/RUNBOOK.md](docs/RUNBOOK.md) | All developers | Step-by-step Docker, Maven Wrapper (`./mvnw`), and local run instructions |
| [docs/TOOLING_AND_SETUP.md](docs/TOOLING_AND_SETUP.md) | All developers | Exact list of apps, runtimes, IDE extensions, and AI plugins/skills to install |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Engineers & AI agents | Module isolation, `AtharEventBus`, RBAC/ABAC security, and Zero-PII RAG flow |
| [docs/DATA_SCHEMA.md](docs/DATA_SCHEMA.md) | Engineers | PostgreSQL tables, halalas money convention, and Flyway migration rules |
| [docs/API_SPEC.md](docs/API_SPEC.md) | Frontend & Backend | REST API endpoints, auth/CSRF flow, and domain event contracts |
| [docs/REPLIT_HANDOVER.md](docs/REPLIT_HANDOVER.md) | Association volunteers | Zero-dev Replit operations, secrets, bylaw updates, and ticket triage |

## AI-Friendly Guardrails
This repository includes hierarchical `AGENTS.md` files at the root, `backend/`, and `frontend/` so any AI coding assistant enforces:
- Strict isolation between `sa.cx.athar.ai.*` and core packages
- Zero-PII redaction via `PrivacyFilter`
- Angular 22 Signals + RTL Arabic + Modern Web Standards (`<dialog>`, `:user-invalid`, IME-safe Enter)
- 3-person file ownership boundaries

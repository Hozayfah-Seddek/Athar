# Athar (أثر) — Required Software, Extensions & AI Setup Guide

You **do NOT need to install Maven or PostgreSQL manually**. Choose Option A (easiest: Docker only) or Option B (local Java + Node + Docker DB + included Maven Wrapper `./mvnw`).

---

## 1. Choose What to Install on Your Machine

### Option A — Easiest (Zero Language/DB Setup: Docker Only)
Install just:
1. **Docker Desktop** ([docker.com](https://www.docker.com/products/docker-desktop/)) — runs PostgreSQL 16, builds Angular, and runs Java 25 inside containers (`docker compose up --build`).
2. **Git** (`git --version`) + an editor (Antigravity / VS Code / Cursor).

### Option B — Standard Dev Setup (Faster Edit-Compile Loop)
Install:
1. **Docker Desktop** — for PostgreSQL (`docker compose up -d db`, no local Postgres setup!).
2. **Java JDK 25 LTS** ([Adoptium Temurin 25](https://adoptium.net/) or `sdk install java 25-tem`) — **Maven is NOT required** because `backend/mvnw` (`mvnw.cmd` on Windows) downloads and runs Maven 3.9.9 automatically.
3. **Node.js 20+ LTS** ([nodejs.org](https://nodejs.org/) or `nvm install 22`) — runs Angular CLI (`npx ng ...`) & Tailwind CSS.
4. **Git** (`git --version`).

### Optional Native Installs (Only If Not Using Docker or Replit)
- **PostgreSQL 16+** (`initdb`, `pg_ctl`, `psql`) — needed only if you skip Docker and run `scripts/run-local.sh` purely natively.
- **Apache Maven 3.9+** — optional; `./mvnw` uses system `mvn` automatically if found, otherwise self-bootstraps.

> **Replit Alternative**: If a teammate's laptop cannot run Docker or JDK 25, they can edit and run everything directly inside the shared **Replit** workspace (`replit.nix` provisions JDK 25, Maven, Node 20, and PostgreSQL 16).

---

## 2. Recommended Desktop Applications

| App | Best For | Link |
|---|---|---|
| **Antigravity / VS Code / Cursor** | Primary AI-assisted editor (reads `AGENTS.md` automatically) | — |
| **Docker Desktop** (or OrbStack on macOS) | One-command PostgreSQL (`db`) and full-stack container runs | [docker.com](https://www.docker.com/products/docker-desktop/) |
| **Bruno** or **Postman** (optional) | Testing REST endpoints (`/api/public/*`, `/api/ai/chat`) | [usebruno.com](https://www.usebruno.com/) |

---

## 3. IDE Extensions (VS Code / Antigravity / Cursor)

The workspace includes [`.vscode/extensions.json`](../.vscode/extensions.json), so your IDE offers **"Install All"** automatically:

| Extension ID | Purpose | Recommended For |
|---|---|---|
| `Angular.ng-template` | Angular 22 template autocomplete & error checking | Person 1, 2, 3 |
| `bradlc.vscode-tailwindcss` | Tailwind CSS v4 class autocomplete & hover preview | Person 1, 2, 3 |
| `vscjava.vscode-java-pack` | Java 25 language server, test runner, Maven integration | Person 1, 3 |
| `vmware.vscode-boot-dev-pack` | Spring Boot `application.yml` & bean navigation | Person 1, 3 |
| `esbenp.prettier-vscode` | Consistent formatting matching `.prettierrc` | All 4 |
| `EditorConfig.EditorConfig` | Consistent indentation & line endings | All 4 |
| `mtxr.sqltools` + `mtxr.sqltools-driver-pg` | Inspect local/Docker PostgreSQL tables directly inside the IDE | Person 1, 3, 4 |
| `SonarSource.sonarlint-vscode` | SonarQube for IDE — catches Java/TS bugs, code smells, and security issues inline | All 4 |
| `coderabbit.coderabbit-vscode` | CodeRabbit — AI PR & commit review directly inside the editor | All 4 |

---

## 4. AI Plugins, Skills & DB Connection

1. **Repo Rules (`AGENTS.md`)**: Checked in at root, `backend/AGENTS.md`, and `frontend/AGENTS.md`. Modern AI editors apply them automatically.
2. **Modern Web Guidance CLI**: Runs zero-install via `npx -y modern-web-guidance@latest search "<pattern>"` when creating new forms, dialogs, or accessibility patterns.
3. **PostgreSQL Connection Details (Docker `db` or local `.pgdata`)**:
   - **Host**: `localhost`
   - **Port**: `5433`
   - **Database**: `athar`
   - **Username / Password**: `athar` / `athar`

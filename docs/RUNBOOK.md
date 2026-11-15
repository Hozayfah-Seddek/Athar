# Athar (أثر) Operational Runbook

Three ways to run Athar locally depending on what is installed on your machine — **you do not need to install Maven or PostgreSQL manually**.

---

## Choose Your Setup Path

| Path | What you need installed | Best for |
|---|---|---|
| **Path 1: Docker Everything** | Docker Desktop only | Quick demo / zero local Java, Node, Maven, or Postgres |
| **Path 2: Docker DB + Maven Wrapper** | Docker Desktop + Java 25 + Node 20+ | Active backend/frontend coding (no Maven or Postgres install needed) |
| **Path 3: Native / Replit** | Java 25 + Node 20+ + PostgreSQL 16+ | Environments without Docker (Replit or Linux dev machines) |

---

## Path 1 — Zero-Install Full Stack via Docker Compose

1. Start PostgreSQL + build and start the app container:
   ```bash
   docker compose up --build
   ```
   *(First build downloads dependencies and takes a couple of minutes; later runs are fast.)*
2. Once the log prints `Started AtharApplication`, open a second terminal and seed demo accounts & sample records:
   ```bash
   bash scripts/seed-data.sh
   ```
3. Open `http://localhost:8080`.
4. Stop containers when done:
   ```bash
   docker compose down        # keeps DB volume
   docker compose down -v     # wipes DB volume to start fresh
   ```

> **AI Live Key in Docker**: Run `OPENAI_API_KEY="sk-..." docker compose up` (or put `OPENAI_API_KEY=...` in a local `.env` file).

---

## Path 2 — Docker PostgreSQL + Maven Wrapper (`./mvnw`) (Recommended for Coding)

No PostgreSQL install, no Maven install.

1. **Start PostgreSQL 16 in Docker** (listens on `localhost:5433`, matches `application-local.yml`):
   ```bash
   docker compose up -d db
   ```
2. **Build Angular UI into Spring Boot static assets (first time or after UI edits)**:
   ```bash
   bash scripts/build-all.sh
   ```
   *(On Windows without bash, run `cd frontend && npx ng build --configuration production` or run `npx ng serve` separately.)*
3. **Run the Spring Boot backend via the bundled Maven Wrapper**:
   - **macOS / Linux / Git Bash**:
     ```bash
     cd backend
     ./mvnw spring-boot:run
     ```
   - **Windows PowerShell / CMD**:
     ```cmd
     cd backend
     mvnw.cmd spring-boot:run
     ```
   *First `./mvnw` invocation automatically downloads Apache Maven 3.9.9 into `~/.m2/wrapper/` if `mvn` is not already installed.*
4. **Seed demo data** (once the app finishes Flyway migrations):
   ```bash
   bash scripts/seed-data.sh
   ```
5. Open `http://localhost:8080`.

### Optional: Frontend Hot-Reload (`ng serve`) While Coding UI
- Terminal 1: `cd backend && ./mvnw spring-boot:run` (`:8080`)
- Terminal 2: `cd frontend && npx ng serve` (or rebuild static assets with `CI=true npx ng build --configuration production` before refreshing `:8080`).

---

## Path 3 — Local Script Auto-Runner (`scripts/run-local.sh`)

If you run `bash scripts/run-local.sh`:
- It uses **Docker** for Postgres if `USE_DOCKER_DB=true` or if local `pg_ctl` is absent.
- Otherwise it initializes a rootless PostgreSQL cluster in `.pgdata/` on port `5433`.
- Then it launches Spring Boot via `backend/mvnw` on `:8080`.

```bash
bash scripts/build-all.sh
bash scripts/run-local.sh
# In another terminal once started:
bash scripts/seed-data.sh
```

---

## Demo Login Credentials (from `scripts/seed-data.sh`)

| Role | Email | Password | Membership ID |
|---|---|---|---|
| **Staff (Operations)** | `staff@athar.cx.sa` | `Athar2026!` | `ATH-00000001` |
| **Member (Ambassador)** | `member@athar.cx.sa` | `Athar2026!` | `ATH-00001001` |

> Demo seed accounts use `{noop}` passwords for local dev only. Accounts registered through `/register` are BCrypt-hashed automatically.

---

## Toggling AI Modes

- **Mock Mode (Default, no API key needed)**: Leave `OPENAI_API_KEY` unset. `ATH-########` membership verification still queries PostgreSQL; informational chat questions redact PII and log real `SupportTicket` rows.
- **Live OpenAI RAG Mode**:
  ```bash
  OPENAI_API_KEY="sk-..." ./mvnw spring-boot:run
  ```
- **AI Completely Disabled (Isolation Check)**:
  ```bash
  ATHAR_AI_ENABLED=false ./mvnw spring-boot:run
  ```
  Core onboarding, member dashboard, event attendance, CES pulses, and KPIs run without any AI beans loaded.

---

## Verification & Health Checks

```bash
# 1. Backend tests (use -o once cached)
cd backend && ./mvnw test

# 2. Frontend production build
cd frontend && CI=true npx ng build --configuration production

# 3. Architectural isolation check (must return NO output)
grep -rn "sa.cx.athar.ai" backend/src/main/java/sa/cx/athar/{config,controller,dto,model,repository,service,event}

# 4. Full single-port JAR build
bash scripts/build-all.sh
```

---

## Troubleshooting

- **Maven wrapper download failed / offline**: Run `./mvnw -o test` once dependencies are cached in `~/.m2/`.
- **Docker `db` port `5433` already in use**: Either stop your local Postgres (`pg_ctl -D .pgdata stop`) or run `PGPORT=5434 docker compose up -d db` and set `PGPORT=5434` when running `./mvnw spring-boot:run`.
- **Port `8080` already in use**: Run `SERVER_PORT=8081` before starting Spring Boot or Docker Compose.
- **Angular CLI prompts for autocompletion**: Prefix with `CI=true` (already set in `scripts/build-all.sh`).

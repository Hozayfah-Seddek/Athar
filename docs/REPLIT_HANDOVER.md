# Replit Volunteer Handover Manual (Zero-Dev Maintenance)

This guide enables Saudi CX Association staff and volunteers to run, configure, and maintain Athar on Replit without modifying code.

## 1. Starting & Restarting on Replit
1. Open the Replit workspace and ensure **PostgreSQL** is enabled in the Replit Database pane.
2. Click the green **Run** button at the top. Replit executes `.replit`:
   `bash scripts/build-all.sh && java -Xms128m -Xmx512m -jar backend/target/athar-0.0.1-SNAPSHOT.jar`
3. Wait until the console prints `Started AtharApplication`. The web preview opens on port `8080` (exposed on HTTPS port `80`).
4. First-time setup only: open the Replit **Shell** tab and seed the initial staff account and activities:
   ```bash
   bash scripts/seed-data.sh
   ```
   **Immediately change** the default `staff@athar.cx.sa` password or register your real staff account in PostgreSQL before sharing the public URL.

## 2. Environment Secrets (Replit Secrets Tab)

| Secret Key | Required? | Default / Behavior |
|---|---|---|
| `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` | Auto-set by Replit DB | Used by `application-replit.yml` (`sslmode=require`, pool size `5`) |
| `OPENAI_API_KEY` | Optional | If unset or `mock-key`, AI assistant stays in mock mode (verification still works; informational questions create handoff tickets) |
| `ATHAR_AI_ENABLED` | Optional (`true`) | Set `false` to disable all AI beans and assistant endpoints |
| `ATHAR_MOCK_PAYMENTS` | Optional (`true`) | Set `false` only after connecting Tap Payments (`TAP_SECRET_KEY` and `ATHAR_PUBLIC_BASE_URL`) |
| `TAP_SECRET_KEY` | Required if live payments | Tap Secret API Key (`sk_test_...` / `sk_live_...`); used for Charges API auth and webhook `hashstring` HMAC-SHA256 |
| `ATHAR_PUBLIC_BASE_URL` | Required if live payments or Buffer | Public HTTPS origin (e.g. `https://<app>.replit.app`) for Tap redirects/webhooks and Buffer welcome-card image URLs |
| `ATHAR_MOCK_BUFFER` | Optional (`true`) | Set `false` to publish/queue welcome posts via Buffer instead of logging a mock post ID |
| `BUFFER_ACCESS_TOKEN` | Required if live Buffer | Buffer GraphQL API Bearer token (from `developers.buffer.com`) |
| `BUFFER_CHANNEL_IDS` | Required if live Buffer | Comma-separated Buffer channel IDs to publish to (e.g. LinkedIn Company Page, X) |
| `BUFFER_BASE_URL` | Optional (`https://api.buffer.com`) | Buffer GraphQL API endpoint (leave default unless testing against a custom endpoint) |

## 3. Updating Association Bylaws (No Code Changes Needed)
1. In the Replit file tree, open `backend/src/main/resources/ai/bylaws/`.
2. Edit existing `.md` files or add a new `.md` file using the exact two-heading structure:
   ```markdown
   # اسم اللائحة الرسمي

   ## المادة 1: عنوان المادة
   نص المادة كما ورد في اللائحة المعتمدة...
   ```
3. Restart the Replit app, OR sign in as Staff, open `/admin`, and click **إعادة فهرسة اللوائح (Reindex)** (`POST /api/ai/admin/bylaws/reindex`).

## 4. Triaging AI Support Tickets
When the assistant's confidence is below `0.82` (or when `OPENAI_API_KEY` is not set), questions are automatically stripped of Saudi phone numbers, national IDs, emails, and IBANs, then logged in the `support_ticket` table by department (`MEMBERSHIP`, `FINANCE`, `EVENTS`, `LEGAL`).
- View open tickets in `/admin` under **تذاكر التصعيد من المساعد الذكي (Zero-PII)**.

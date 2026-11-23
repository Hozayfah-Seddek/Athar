# CXA External Integration Readiness Matrix

Clear boundary between **what runs today using Athar's temporary mocks/hooks** vs. **what Saudi CX Association (`cxa.sa`) must provide to go live in production**.

---

## 1. Integration Matrix

| External System | Temporary Solution (Works Today) | Required from CXA for Production Live | DB / Code Hook Ready Today |
|---|---|---|---|
| **Tap Payments** | `ATHAR_MOCK_PAYMENTS=true` (`athar.payment.tap.mock-mode=true`) executes the exact same `PaymentService.apply()` and state machine without network calls. | Live `TAP_SECRET_KEY` (used for both Charges API auth and webhook `hashstring` HMAC-SHA256 verification), `ATHAR_PUBLIC_BASE_URL`, and `ATHAR_MOCK_PAYMENTS=false` (optional: `athar.payment.tap.source-id`, default `src_all`). | `payment` table (`tap_charge_id`, `reference`, `payment_method`, integer halalas), `TapClient`, `PaymentWebhookService` (HMAC-SHA256). |
| **OpenAI / LLM & Bylaws** | Keyword semantic router fallback + mock mode (`OPENAI_API_KEY` unset) + CXA draft bylaws (`code-of-conduct.md`, `membership-bylaw.md`, `volunteer-policy.md`). | Live `OPENAI_API_KEY` + Board-approved final Arabic bylaws Markdown files. | `athar_ai.*` schema, `IntentClassifier`, `BylawRagSkill`, `StaffDraftMembershipSkill`, `/api/ai/admin/bylaws/reindex`. |
| **Qoyod Accounting** | Nullable accounting columns persisted locally; no external Qoyod HTTP calls made yet. | Qoyod API key, Tenant/Organization ID, Chart of Accounts & VAT mapping rules. | `member.qoyod_customer_id`, `payment.qoyod_invoice_id`, `payment.qoyod_receipt_id`, `payment.payment_method` (`TAP_GATEWAY` \| `BANK_TRANSFER`). |
| **Saudi SMS / OTP** | Client + server `+9665XXXXXXXX` format validation and normalization; `is_mobile_verified` defaults to `FALSE`. | Saudi SMS gateway account (Unifonic / Taqnyat / Jawaly), API credentials, and CITC-approved Sender ID. | `member.phone`, `member.is_mobile_verified`. |
| **Transactional Email** | On-screen confirmation, copyable payment links, and staff ticket triage table. | SMTP / SendGrid / AWS SES credentials and verified `cxa.sa` DNS records (SPF/DKIM/DMARC) for `Care@cxa.sa` / `noreply@cxa.sa`. | `member.email`, `member.newsletter_opt_in`, `support_ticket` triage. |
| **WhatsApp Business AI** | Web floating `<athar-ai-widget>` running the full Zero-PII + RAG + verification pipeline. | Meta WhatsApp Business API (WABA) token, verified CXA phone number, and webhook URL pointing to `/api/ai/chat` adapter. | Same `SkillDispatcher` + `PrivacyFilter` pipeline ready for a thin webhook adapter. |
| **Apple & Google Wallet** | In-browser canonical `ATH-########` QR badge + 1200×627 PNG LinkedIn Card Studio export. | Apple Developer Pass Type ID certificate (`.p12`) + Google Wallet Issuer ID & service account key. | `member.membership_number`, `member.qr_token`. |
| **Hosting, Domain & TLS** | Single-port JAR / Docker Compose / Replit deployment on `:8080` with PostgreSQL 16. | Production `cxa.sa` subdomain DNS, TLS termination (HTTPS required for Tap webhooks & Apple Wallet), managed PostgreSQL 16+ backup policy. | Single-origin Spring Boot + Angular `:8080` bundle (`scripts/build-all.sh`, `Dockerfile`). |

---

## 2. Production Environment Variables Checklist

Set these before switching from demo/hackathon mode to live CXA production:

- `SPRING_DATASOURCE_URL`, `SPRING_DATASOURCE_USERNAME`, `SPRING_DATASOURCE_PASSWORD` (PostgreSQL 16+)
- `ATHAR_MOCK_PAYMENTS=false`
- `TAP_SECRET_KEY=<live_tap_secret>` (required when `ATHAR_MOCK_PAYMENTS=false`; signs both Charges API requests and `PaymentWebhookService` HMAC-SHA256 `hashstring` verification — no separate webhook secret)
- `ATHAR_PUBLIC_BASE_URL=https://<your-cxa-domain>`
- `ATHAR_AI_ENABLED=true`
- `OPENAI_API_KEY=<live_openai_key>`
- `ATHAR_CHECKIN_KEY=<base64_32_plus_bytes>` (required if scaling beyond 1 app instance so activity QR HMACs match across instances)

---

## 3. رسالة جاهزة للإرسال إلى الجمعية (قالب طلب المتطلبات)

> استبدل ما بين الأقواس `[...]` قبل الإرسال، ويفضّل استلام المفاتيح السرية عبر قناة آمنة أو خلال جلسة تسليم تقنية بدلاً من إرسالها نصاً في البريد الإلكتروني.

```text
الموضوع: متطلبات الربط التقني والإطلاق الفعلي لمنصة «أثر» لجمعية تجربة العميل السعودية

الأستاذ/ة [الاسم] وفريق جمعية تجربة العميل السعودية،

السلام عليكم ورحمة الله وبركاته،

يعطيكم ألف عافية، وشكراً لكم على الدعم والتوجيه المستمر لنا خلال فترة عملنا على منصة «أثر» في الهاكاثون.

حابين نبلغكم أن المنصة حالياً أصبحت جاهزة وتعمل بجميع مساراتها الأساسية في بيئة التجربة، ونقاط الربط البرمجية وقاعدة البيانات مهيأة تماماً للانتقال للتشغيل الفعلي.

عشان نقدر نكمل معكم خطوة الإطلاق ونربط الخدمات الرسمية للجمعية، لخصنا لكم المتطلبات التقنية اللازمة مقسمة حسب الأولوية:

أولاً: المتطلبات الأساسية للإطلاق الفعلي (المرحلة الأولى)
1. النطاق والاستضافة (Domain و HTTPS):
   - تحديد النطاق الفرعي المطلوب للمنصة (مثل athar.cxa.sa أو members.cxa.sa) وربط سجلات DNS.
   - تفعيل شهادة HTTPS (ضرورية لاستقبال إشعارات الدفع والربط مع المحافظ الرقمية لاحقاً).
   - اعتماد بيئة الاستضافة وقاعدة البيانات (PostgreSQL 16+) مع النسخ الاحتياطي.

2. بوابة الدفع (Tap Payments):
   - مفتاح الربط الفعلي (TAP_SECRET_KEY)، ويستخدم للمدفوعات وللتحقق الأمني التلقائي من إشعارات الدفع (ما يحتاج مفتاح منفصل للـ Webhook).
   - تأكيد وسائل الدفع المطلوبة إذا كان عندكم تفضيل معين (الإعداد الافتراضي الحالي يتيح جميع الوسائل عبر src_all).

3. اللوائح المعتمدة والمساعد الذكي (AI و Bylaws):
   - تزويدنا بالنسخ المعتمدة من اللوائح (لائحة العضويات، مدونة السلوك، سياسة التطوع والفعاليات) حتى نحدث بها النظام بدلاً من المسودات المؤقتة.
   - مفتاح OpenAI (OPENAI_API_KEY) الخاص بحساب الجمعية لتشغيل المساعد الذكي فعلياً في بيئة الإنتاج.

4. البريد الإلكتروني:
   - بيانات خدمة إرسال البريد المعتمدة عندكم (مثل SMTP أو SendGrid أو AWS SES).
   - التحقق من تفعيل سجلات التوثيق (SPF و DKIM و DMARC) على نطاق cxa.sa لعناوين الإرسال (مثل Care@cxa.sa و noreply@cxa.sa).

ثانياً: تكاملات إضافية (حسب رغبتكم وأولويات الجمعية)
5. رسائل الجوال والتحقق (SMS / OTP):
   - بيانات حساب مزود الرسائل المعتمد عندكم (مثل Unifonic أو Taqnyat أو غيرها) ومفتاح API مع اسم المرسل المعتمد (Sender ID).

6. واتساب للأعمال (WhatsApp Business API):
   - رمز الوصول (WABA Token) والرقم المعتمد إذا حابين نوفر المساعد الذكي عبر واتساب.

7. بطاقات المحفظة الرقمية (Apple Wallet و Google Wallet):
   - لمحفظة Apple: شهادة Pass Type ID بصيغة (.p12) من حساب مطوري Apple للجمعية.
   - لمحفظة Google: معرّف المصدر (Issuer ID) ومفتاح حساب الخدمة.

ملاحظة أمنية: حرصاً على أمان بيانات الجمعية وحساباتها، يفضل نشارك المفاتيح السرية وبيانات الدخول عبر جلسة عمل تقنية مشتركة أو مدير كلمات مرور بدلاً من كتابتها في الإيميل.

جاهزين ننسق معكم أو مع المسؤول التقني من طرفكم خطوة بخطوة، ويسعدنا نرتب مكالمة قصيرة إذا حابين نمر على النقاط ونراجعها سوا.

شاكرين ومقدرين حسن تعاونكم،

[الاسم]
فريق تطوير منصة «أثر»
[البريد الإلكتروني] | [رقم الجوال]
```

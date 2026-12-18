-- Seed sample organization services idempotently so /services is populated on existing deployments
-- (Fresh deployments with empty member table are populated by DemoHelperController.ensureSeedData)

INSERT INTO member_service (
    provider_member_id, title, description, service_type, category,
    delivery_mode, price_halalas, is_active, approval_status, reviewed_at, created_at
)
SELECT m.id, v.title, v.description, v.service_type, v.category,
       v.delivery_mode, v.price_halalas, TRUE, v.approval_status,
       CASE WHEN v.approval_status = 'APPROVED' THEN now() - make_interval(days => v.days_ago) END,
       now() - make_interval(days => v.days_ago)
FROM (VALUES
    ('company.demo@athar.cx.sa',
     'مراجعة وتصميم رحلة العميل الرقمية',
     'تحليل شامل لنقاط التماس الرقمية مع خريطة رحلة محدثة وتوصيات عملية قابلة للتنفيذ لرفع رضا المستفيدين.',
     'PAID', 'تصميم الرحلات', 'REMOTE', 450000, 'APPROVED', 5),
    ('company.demo@athar.cx.sa',
     'ورشة بناء برنامج صوت العميل (VoC)',
     'ورشة تطبيقية لفرق تجربة العميل لتأسيس قنوات الاستماع وتحليل الملاحظات وربط مؤشرات CES وNPS بالأهداف التشغيلية.',
     'PAID', 'قياس الأثر', 'HYBRID', 850000, 'APPROVED', 3),
    ('company.demo@athar.cx.sa',
     'جلسة تشخيص تطوعية للجهات غير الربحية',
     'جلسة استشارية مجانية مدتها 60 دقيقة لمراجعة تحديات تجربة المستفيد لدى الجمعيات والمبادرات غير الربحية الأعضاء.',
     'VOLUNTEER', 'استشارات', 'REMOTE', NULL::integer, 'APPROVED', 2),
    ('majed@athar.cx.sa',
     'تقييم سهولة التعامل ومؤشر جهد العميل (CES)',
     'اختبار عملي لمسارات الطلب والدعم مع تقرير يحدد مواطن الاحتكاك وأولويات التحسين السريعة خلال أسبوعين.',
     'PAID', 'قياس الأثر', 'REMOTE', 300000, 'APPROVED', 4),
    ('majed@athar.cx.sa',
     'تدريب فرق الصفوف الأمامية على معايير الخدمة',
     'برنامج تدريبي حضوري مخصص لرفع مهارات التواصل ومعالجة الشكاوى وتحسين جودة التفاعل اليومي مع العملاء.',
     'PAID', 'تدريب', 'IN_PERSON', NULL::integer, 'APPROVED', 1),
    ('majed@athar.cx.sa',
     'مراجعة تطوعية لسياسات ومعايير الشكاوى',
     'مبادرة تطوعية لمراجعة أدلة التعامل مع الشكاوى ومقترحات التصعيد للمنشآت الناشئة الأعضاء في الجمعية.',
     'VOLUNTEER', 'حوكمة الخدمة', 'REMOTE', NULL::integer, 'PENDING', 0)
) AS v(email, title, description, service_type, category, delivery_mode, price_halalas, approval_status, days_ago)
JOIN member m ON m.email = v.email AND m.account_type = 'COMPANY'
WHERE NOT EXISTS (SELECT 1 FROM member_service);

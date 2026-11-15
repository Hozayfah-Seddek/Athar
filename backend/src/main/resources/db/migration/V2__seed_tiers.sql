-- Reference data: the three public tiers. Fees are placeholders — confirm with the association.
INSERT INTO membership_tier (code, name_ar, name_en, annual_fee_halalas, benefits_ar, status, visibility) VALUES
('AFFILIATE',  'منتسب', 'Affiliate',  0,      'نشرة شهرية، حضور الفعاليات العامة', 'PUBLISHED', 'PUBLIC'),
('AMBASSADOR', 'سفير',  'Ambassador', 30000,  'أولوية التسجيل في الورش، شارة سفير، فرص تطوع', 'PUBLISHED', 'PUBLIC'),
('SUPPORTER',  'داعم',  'Supporter',  100000, 'جميع مزايا السفير، ظهور في تقرير الأثر السنوي، مقعد في اللقاء السنوي', 'PUBLISHED', 'PUBLIC');

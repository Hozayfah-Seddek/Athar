-- Official Saudi CX Association (cxa.sa) public tiers (fees in integer halalas: 1 SAR = 100 halalas).
INSERT INTO membership_tier (code, name_ar, name_en, annual_fee_halalas, benefits_ar, status, visibility) VALUES
('AFFILIATE',  'منتسب', 'Affiliate',  25000,    'بطاقة عضوية المنتسب، المشاركة في أنشطة الجمعية وفعالياتها، خصومات وعروض من شركاء الجمعية', 'PUBLISHED', 'PUBLIC'),
('AMBASSADOR', 'سفير',  'Ambassador', 75000,    'بطاقة عضوية السفير، الانضمام إلى أنشطة الجمعية وفعالياتها الحصرية، خصومات وعروض من شركاء الجمعية، ترحيب شخصي على وسائل التواصل الاجتماعي والبريد الإلكتروني وبوابة الجمعية', 'PUBLISHED', 'PUBLIC'),
('SUPPORTER',  'داعم',  'Supporter',  10000000, 'بطاقة عضوية الداعم، المشاركة في أنشطة الجمعية وفعالياتها، خصومات وعروض من شركاء الجمعية، الحق في حضور الجمعية العمومية والتصويت فيها', 'PUBLISHED', 'PUBLIC');

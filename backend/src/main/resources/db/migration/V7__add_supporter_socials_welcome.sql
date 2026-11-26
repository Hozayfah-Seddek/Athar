-- Include official socials, email, and portal welcome in the Supporter (داعم) tier benefits.

UPDATE membership_tier
SET benefits_ar = 'بطاقة عضوية الداعم، المشاركة في أنشطة الجمعية وفعالياتها، خصومات وعروض من شركاء الجمعية، ترحيب رسمي على وسائل التواصل الاجتماعي والبريد الإلكتروني وبوابة الجمعية، الحق في حضور الجمعية العمومية والتصويت فيها'
WHERE code = 'SUPPORTER';

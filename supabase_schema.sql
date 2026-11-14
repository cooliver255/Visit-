-- ═══════════════════════════════════════════════════════
--  اجرا کن در: Supabase Dashboard → SQL Editor
--  اگر قبلاً جدول داری، اول DROP TABLE products; اجرا کن
-- ═══════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS products (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  cat         TEXT NOT NULL,
  subcat      TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  qty         INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  updated_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS products_updated_at ON products;
CREATE TRIGGER products_updated_at
  BEFORE UPDATE ON products
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

ALTER TABLE products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "public_read"   ON products;
DROP POLICY IF EXISTS "service_write" ON products;

CREATE POLICY "public_read" ON products FOR SELECT USING (true);
CREATE POLICY "service_write" ON products FOR ALL USING (auth.role() = 'service_role');

ALTER PUBLICATION supabase_realtime ADD TABLE products;

-- ═══════════════════════════════════════════════════════
--  داده‌های پیش‌فرض — ۲۰ دسته‌بندی با زیرمجموعه
-- ═══════════════════════════════════════════════════════

INSERT INTO products (id,name,cat,subcat,description,qty) VALUES

-- ① لبنیات
('d01','شیر پاستوریزه ۱ لیتری','dairy','milk','کم‌چرب',20),
('d02','شیر کامل ۱.۵ لیتری','dairy','milk','پرچرب',15),
('d03','ماست چکیده ۴۰۰ گرمی','dairy','yogurt','فله — هر بسته',10),
('d04','ماست موسیر ۳۰۰ گرمی','dairy','yogurt','بسته‌بندی',8),
('d05','پنیر سفید ایرانی کیلویی','dairy','cheese','فله — هر کیلو',12),
('d06','پنیر پیتزا رنده‌شده ۲۰۰ گرمی','dairy','cheese','بسته‌بندی',9),
('d07','خامه صبحانه ۲۰۰ گرمی','dairy','cream','بسته‌بندی',14),
('d08','سرشیر محلی ۲۵۰ گرمی','dairy','cream','تازه',5),
('d09','کره ۱۰۰ گرمی','dairy','butter','بسته‌بندی',18),
('d10','بستنی وانیلی ۱.۵ لیتری','dairy','icecream','خانوادگی',7),
('d11','تخم‌مرغ ۱۲ عددی','dairy','eggs','درجه یک',25),
('d12','تخم‌مرغ ۳۰ عددی','dairy','eggs','درجه یک — شانه',10),
('d13','دوغ ۱.۵ لیتری','dairy','other_dairy','بسته‌بندی',16),

-- ② تنقلات
('s01','چیپس پرینگلز ۱۴۸ گرمی','snacks','chips','طعم پنیر',12),
('s02','پفک نمکی ۸۵ گرمی','snacks','chips','بسته‌بندی',20),
('s03','آجیل مخلوط ۵۰۰ گرمی','snacks','nuts','بسته‌بندی',8),
('s04','پسته ۲۵۰ گرمی','snacks','nuts','اوپن‌شده',5),
('s05','شکلات کیت‌کت','snacks','chocolate','بسته‌بندی',18),
('s06','شکلات تخته‌ای تلخ ۷۲٪','snacks','chocolate','۸۰ گرمی',9),
('s07','آبنبات مکیدنی','snacks','candy','بسته ۱۰۰ گرمی',22),
('s08','بیسکویت اوریو','snacks','cookies','بسته‌بندی',15),
('s09','کیک یزدی','snacks','cookies','بسته ۱۲ تایی',10),
('s10','ویفر شکلاتی','snacks','crackers','بسته‌بندی',14),
('s11','پاپ‌کورن کارامل','snacks','popcorn','بسته ۸۰ گرمی',11),

-- ③ آرایشی و بهداشتی
('c01','کرم مرطوب‌کننده نیوآ','cosmetics','skincare','۱۵۰ میلی',8),
('c02','ضدآفتاب SPF50','cosmetics','skincare','۵۰ میلی',5),
('c03','شامپو پانتن','cosmetics','haircare','۴۰۰ میلی',10),
('c04','نرم‌کننده مو','cosmetics','haircare','۳۰۰ میلی',7),
('c05','ریمل مژه','cosmetics','makeup','مشکی',6),
('c06','رژ لب مایع','cosmetics','makeup','شماره ۱۲',4),
('c07','عطر مردانه ۱۰۰ میلی','cosmetics','perfume','اسپری',3),
('c08','خمیر دندان کلگیت','cosmetics','toothcare','۱۲۵ گرمی',15),
('c09','مسواک متوسط','cosmetics','toothcare','بسته دو تایی',12),
('c10','لوسیون بدن','cosmetics','bodycare','۴۰۰ میلی',6),
('c11','ژل دوش','cosmetics','bodycare','۲۵۰ میلی',9),
('c12','تیغ خودتراش ۵ تیغه','cosmetics','razor','بسته دو تایی',8),

-- ④ نوشیدنی‌ها
('b01','آب معدنی ۱.۵ لیتری','beverages','water','بدون گاز',30),
('b02','آب گازدار ۱ لیتری','beverages','water','بسته‌بندی',18),
('b03','آبمیوه پرتقال ۱ لیتری','beverages','juice','طبیعی',12),
('b04','آبمیوه انبه','beverages','juice','۲۵۰ میلی',15),
('b05','نوشابه کولا ۱.۵ لیتری','beverages','soft_drink','بطری',20),
('b06','نوشابه پرتقالی قوطی','beverages','soft_drink','۳۳۰ میلی',25),
('b07','چای احمد ۵۰۰ گرمی','beverages','tea','بسته‌بندی',10),
('b08','دمنوش زنجبیل','beverages','tea','بسته ۲۰ کیسه',8),
('b09','قهوه فوری نسکافه','beverages','coffee','۱۰۰ گرمی',9),
('b10','پودر کاکائو ۲۵۰ گرمی','beverages','coffee','بسته‌بندی',7),
('b11','نوشیدنی انرژی‌زا ردبول','beverages','energy','۲۵۰ میلی',14),
('b12','شربت آلبالو ۸۰۰ گرمی','beverages','syrup','بطری',6),

-- ⑤ طعم‌دهنده‌ها
('sp01','نمک یددار ۵۰۰ گرمی','spices','salt_pepper','بسته‌بندی',20),
('sp02','فلفل سیاه آسیاب‌شده','spices','salt_pepper','۱۰۰ گرمی',12),
('sp03','زعفران ۱ گرمی','spices','spice_mix','درجه یک',5),
('sp04','ادویه کاری ۸۰ گرمی','spices','spice_mix','بسته‌بندی',9),
('sp05','رب گوجه‌فرنگی ۸۰۰ گرمی','spices','sauce','قوطی',15),
('sp06','سس مایونز ۴۵۵ گرمی','spices','sauce','بسته‌بندی',10),
('sp07','سرکه سفید ۱ لیتری','spices','vinegar','بطری',8),
('sp08','روغن آفتابگردان ۱.۵ لیتری','spices','oil','بطری',14),
('sp09','روغن زیتون ۵۰۰ میلی','spices','oil','درجه یک',7),
('sp10','شکر ۱ کیلویی','spices','sugar','بسته‌بندی',18),
('sp11','عسل طبیعی ۵۰۰ گرمی','spices','sugar','شیشه',6),

-- ⑥ شوینده‌ها
('det01','مایع ظرفشویی ۱ لیتری','detergents','dish','فاریل',15),
('det02','پودر ماشین ظرفشویی','detergents','dish','۱ کیلویی',8),
('det03','پودر لباسشویی ۲ کیلویی','detergents','laundry','اریل',10),
('det04','مایع لباسشویی ۱.۵ لیتری','detergents','laundry','بسته‌بندی',9),
('det05','نرم‌کننده لباس ۱ لیتری','detergents','softener','گل‌های بهاری',7),
('det06','شوینده کف ۱.۵ لیتری','detergents','floor','لیمویی',11),
('det07','وایتکس ۱ لیتری','detergents','toilet','سفیدکننده',12),
('det08','اسپری خوشبوکننده','detergents','airfresh','۳۰۰ میلی',9),
('det09','کیسه زباله ۲۵ تایی','detergents','trash_bag','۶۰ لیتری',14),

-- ⑦ کمپوت و کنسروها
('cn01','تن ماهی ۱۸۰ گرمی','canned','tuna','روغن آفتابگردان',20),
('cn02','ذرت کنسروی ۳۸۰ گرمی','canned','vegetables','شیرین',12),
('cn03','کمپوت هلو ۸۴۰ گرمی','canned','fruit_can','شیشه',8),
('cn04','لوبیا قرمز کنسروی','canned','beans_can','۴۰۰ گرمی',10),
('cn05','گوشت کنسروی ۳۰۰ گرمی','canned','meat_can','بدون چربی',7),
('cn06','سس پاستا کنسروی','canned','sauce_can','۴۰۰ گرمی',9),

-- ⑧ حبوبات و غلات
('gr01','برنج ایرانی طارم ۵ کیلو','grains','rice','درجه یک',8),
('gr02','برنج هندی دم‌پخت ۵ کیلو','grains','rice','بسته‌بندی',12),
('gr03','عدس ریز ۱ کیلو','grains','lentil','بسته‌بندی',15),
('gr04','نخود ۱ کیلو','grains','chickpea','بسته‌بندی',10),
('gr05','لوبیا چیتی ۱ کیلو','grains','bean','بسته‌بندی',9),
('gr06','جو پرک ۵۰۰ گرمی','grains','oat','بسته‌بندی',7),

-- ⑨ ماکارونی و پاستا
('pa01','اسپاگتی ۵۰۰ گرمی','pasta','spaghetti','مکرونی زر',14),
('pa02','اسپاگتی کامل ۴۰۰ گرمی','pasta','spaghetti','ایتالیایی',8),
('pa03','پنه ۵۰۰ گرمی','pasta','penne','بسته‌بندی',10),
('pa04','ماکارونی فرمی ۵۰۰ گرمی','pasta','macaroni','پاپیونی',9),
('pa05','نودل فوری','pasta','noodle','۷۵ گرمی',20),
('pa06','لازانیا ۵۰۰ گرمی','pasta','lasagne','بسته‌بندی',6),

-- ⑩ سلولوزی
('pp01','دستمال توالت ۱۲ رول','paper','toilet_paper','سه لایه',16),
('pp02','دستمال کاغذی ۲۰۰ برگ','paper','tissue','بسته‌بندی',18),
('pp03','حوله کاغذی ۲ رول','paper','paper_towel','بسته‌بندی',10),
('pp04','دستمال سفره ۱۰۰ برگ','paper','napkin','بسته‌بندی',14),

-- ⑪ گوشت قرمز
('rm01','راسته گوساله','red_meat','beef','تازه — هر کیلو',10),
('rm02','فیله گوساله','red_meat','beef','درجه یک — هر کیلو',6),
('rm03','ماهیچه گوساله','red_meat','beef','تازه — هر کیلو',12),
('rm04','ران گوسفند','red_meat','lamb','هر کیلو',5),
('rm05','سردست گوسفند','red_meat','lamb','هر کیلو',0),
('rm06','جگر گوساله','red_meat','veal_organ','تازه — هر کیلو',4),
('rm07','گوشت چرخ‌کرده مخلوط','red_meat','minced','گاو + گوسفند',14),

-- ⑫ مرغ
('ch01','مرغ کامل ۱۱۰۰ گرمی','chicken','whole','با پوست',16),
('ch02','مرغ کامل بدون پوست','chicken','whole','پاک‌شده',9),
('ch03','مرغ چهار تکه','chicken','piece','با استخوان',0),
('ch04','سینه مرغ فیله‌شده','chicken','breast','هر کیلو',11),
('ch05','ران مرغ','chicken','thigh','هر کیلو',8),
('ch06','بال مرغ','chicken','wing','هر کیلو',7),

-- ⑬ ماهی
('fi01','ماهی قزل‌آلا تازه','fish','fresh_fish','هر کیلو',5),
('fi02','ماهی شیر تازه','fish','fresh_fish','هر کیلو',3),
('fi03','فیله ماهی منجمد','fish','frozen_fish','۵۰۰ گرمی',9),
('fi04','میگو منجمد','fish','shrimp','۵۰۰ گرمی',7),
('fi05','ماهی مرکب','fish','seafood','تازه — هر کیلو',0),

-- ⑭ سوسیس و کالباس
('su01','سوسیس ۷۰٪ گوشت','sausage','sausage','۴۰۰ گرمی',12),
('su02','سوسیس فرانکفورتر','sausage','sausage','۳۰۰ گرمی',8),
('su03','کالباس ۹۰٪ گوشت','sausage','salami','۲۵۰ گرمی',9),
('su04','هات‌داگ مرغ','sausage','hotdog','۴۰۰ گرمی',14),
('su05','ژامبون گوشت','sausage','smoked','۲۰۰ گرمی',6),

-- ⑮ همبرگر، کباب و ساندویچ دستساز
('bu01','همبرگر ۱۵۰ گرمی','burger','burger','گاو — بسته ۴ عددی',9),
('bu02','همبرگر مرغ','burger','burger','بسته ۴ عددی',7),
('bu03','جوجه‌کباب ترش آماده','burger','kebab_ready','بسته ۵۰۰ گرمی',8),
('bu04','کباب کوبیده','burger','kebab_ready','گاو + گوسفند',10),
('bu05','ساندویچ دستساز مرغ','burger','sandwich','هر عدد',0),
('bu06','اشنیتسل مرغ','burger','schnitzel','بسته ۴ عددی',6),

-- ⑯ فینگرفودها
('ff01','ناگت مرغ ۴۰۰ گرمی','fingerfood','nugget','بسته‌بندی',11),
('ff02','اسپرینگ رول سبزیجات','fingerfood','spring_roll','بسته ۱۰ تایی',7),
('ff03','سمبوسه گوشت','fingerfood','samosa','بسته ۸ تایی',6),
('ff04','پیتزا رولی','fingerfood','pizza_bite','بسته ۶ تایی',9),
('ff05','فینگر سیب‌زمینی','fingerfood','potato_prod','بسته ۵۰۰ گرمی',13),
('ff06','کروکت سیب‌زمینی','fingerfood','potato_prod','بسته ۴۰۰ گرمی',8),

-- ⑰ ترشی و ماست فله
('pk01','ترشی مخلوط فله','pickle','pickle_mix','هر کیلو',5),
('pk02','ترشی لیته','pickle','bulk_pickle','هر کیلو',4),
('pk03','ترشی بادمجان','pickle','pickle_veg','شیشه ۷۵۰ گرمی',6),
('pk04','ماست فله','pickle','bulk_yogurt','هر کیلو',8),
('pk05','شور فله','pickle','bulk_pickle','هر کیلو',0),

-- ⑱ نان‌ها
('br01','نان لواش','bread','lavash','هر عدد تازه',30),
('br02','نان بربری','bread','barbari','هر عدد تازه',20),
('br03','نان سنگک','bread','sangak','هر عدد تازه',15),
('br04','نان تست ۴۰۰ گرمی','bread','toast','بسته‌بندی',10),
('br05','نان همبرگر','bread','bun','بسته ۴ تایی',8),
('br06','باگت فرانسوی','bread','toast','تازه — هر عدد',7),

-- ⑲ آردی‌ها
('fl01','آرد گندم ۱ کیلو','flour','flour_wheat','ستاره',16),
('fl02','آرد گندم ۵ کیلو','flour','flour_wheat','درجه یک',9),
('fl03','آرد ذرت ۵۰۰ گرمی','flour','flour_corn','بسته‌بندی',7),
('fl04','نشاسته ۲۵۰ گرمی','flour','starch','بسته‌بندی',10),
('fl05','مخلوط آماده کیک وانیلی','flour','bread_mix','۵۰۰ گرمی',8),

-- ⑳ میوه و سبزیجات
('pr01','گوجه‌فرنگی','produce','root_veg','هر کیلو',0),
('pr02','سیب‌زمینی','produce','root_veg','هر کیلو',15),
('pr03','هویج','produce','root_veg','هر کیلو',12),
('pr04','خیار','produce','root_veg','هر کیلو',0),
('pr05','اسفناج','produce','leafy','هر کیلو',5),
('pr06','کاهو','produce','leafy','هر عدد',8),
('pr07','سیب قرمز','produce','fruit_local','هر کیلو',14),
('pr08','پرتقال','produce','fruit_local','هر کیلو',10),
('pr09','موز','produce','fruit_trop','هر کیلو',9),
('pr10','آناناس','produce','fruit_trop','هر عدد',4),
('pr11','جعفری','produce','herb','هر دسته',6),
('pr12','نعناع','produce','herb','هر دسته',5),
('pr13','سبزیجات مخلوط منجمد','produce','frozen_veg','۵۰۰ گرمی',11)

ON CONFLICT (id) DO NOTHING;

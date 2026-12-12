import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

export type Product = {
  id: string
  name: string
  cat: string
  // وقتی دسته از تگ دستی سوپابیس نیامده و از خودِ سبزافزار (GoodGroupName) ساخته شده،
  // برچسب نمایشی همین‌جاست (چون cat در این حالت یک کلید ساختگی مثل "erp_123" است)
  catLabel?: string
  subcat: string
  description: string
  qty: number
  price?: number // ⚠️ فعلاً در Supabase وجود ندارد — تا اتصال واقعی API سبزافزار، 0 فرض می‌شود
  updated_at?: string
  // ✅ شناسه‌ی عددی واقعی کالا در ERP (GoodId). قبلاً تا این‌جا می‌آمد ولی به
  // سبد خرید و بعد به AddHistFactor نمی‌رسید — همیشه GoodId=0 فرستاده می‌شد
  // و همین باعث خطای «۴۰۰ The request is invalid» در ثبت فاکتور می‌شد.
  goodId?: number
}

export const CATS: Record<string, { label: string; icon: string; subcats: Record<string, string> }> = {
  uncategorized: {
    label: 'سایر / دسته‌بندی‌نشده',
    icon: '📦',
    subcats: {},
  },
  dairy: {
    label: 'لبنیات',
    icon: '🥛',
    subcats: {
      milk:    'شیر',
      yogurt:  'ماست',
      cheese:  'پنیر',
      cream:   'خامه و سرشیر',
      butter:  'کره',
      icecream:'بستنی',
      eggs:    'تخم‌مرغ',
      other_dairy: 'سایر لبنیات',
    },
  },
  snacks: {
    label: 'تنقلات',
    icon: '🍿',
    subcats: {
      chips:      'چیپس و پفک',
      nuts:       'آجیل و خشکبار',
      chocolate:  'شکلات و کاکائو',
      candy:      'آبنبات و پاستیل',
      cookies:    'بیسکویت و کیک',
      crackers:   'کراکر و ویفر',
      popcorn:    'پاپ‌کورن',
      other_snack:'سایر تنقلات',
    },
  },
  cosmetics: {
    label: 'آرایشی و بهداشتی',
    icon: '🧴',
    subcats: {
      skincare:   'مراقبت پوست',
      haircare:   'مراقبت مو',
      makeup:     'آرایش صورت',
      perfume:    'عطر و ادکلن',
      toothcare:  'بهداشت دهان و دندان',
      bodycare:   'مراقبت بدن',
      razor:      'تیغ و ریش‌تراش',
      other_cos:  'سایر بهداشتی',
    },
  },
  beverages: {
    label: 'نوشیدنی‌ها',
    icon: '🥤',
    subcats: {
      water:      'آب معدنی و گازدار',
      juice:      'آبمیوه',
      soft_drink: 'نوشابه',
      tea:        'چای و دمنوش',
      coffee:     'قهوه و کاکائو پودری',
      energy:     'نوشیدنی انرژی‌زا',
      syrup:      'شربت',
      other_bev:  'سایر نوشیدنی‌ها',
    },
  },
  spices: {
    label: 'طعم‌دهنده‌ها',
    icon: '🌶️',
    subcats: {
      salt_pepper:'نمک و فلفل',
      spice_mix:  'ادویه‌جات و زعفران',
      sauce:      'سس و رب',
      vinegar:    'سرکه و آبلیمو',
      oil:        'روغن',
      sugar:      'قند و شکر و عسل',
      pickle_paste:'خمیر و پیست',
      other_spice:'سایر طعم‌دهنده‌ها',
    },
  },
  detergents: {
    label: 'شوینده‌ها',
    icon: '🧹',
    subcats: {
      dish:       'مایع ظرفشویی',
      laundry:    'پودر و مایع لباسشویی',
      softener:   'نرم‌کننده',
      floor:      'شوینده کف و سطح',
      toilet:     'سفیدکننده و ضدعفونی',
      airfresh:   'خوشبوکننده هوا',
      trash_bag:  'کیسه زباله',
      other_det:  'سایر شوینده‌ها',
    },
  },
  canned: {
    label: 'کمپوت و کنسروها',
    icon: '🥫',
    subcats: {
      tuna:       'تن ماهی',
      vegetables: 'سبزیجات کنسروی',
      fruit_can:  'کمپوت میوه',
      beans_can:  'حبوبات کنسروی',
      meat_can:   'گوشت کنسروی',
      sauce_can:  'سس کنسروی',
      other_can:  'سایر کنسروها',
    },
  },
  grains: {
    label: 'حبوبات و غلات',
    icon: '🌾',
    subcats: {
      rice:       'برنج',
      lentil:     'عدس',
      chickpea:   'نخود',
      bean:       'لوبیا',
      wheat:      'گندم و جو',
      oat:        'بلغور و جو دوسر',
      other_grain:'سایر حبوبات',
    },
  },
  pasta: {
    label: 'ماکارونی و پاستا',
    icon: '🍝',
    subcats: {
      spaghetti:  'اسپاگتی',
      penne:      'پنه و ریگاتونی',
      macaroni:   'ماکارونی فرمی',
      noodle:     'نودل و رشته',
      lasagne:    'لازانیا',
      other_pasta:'سایر پاستا',
    },
  },
  paper: {
    label: 'سلولوزی',
    icon: '🧻',
    subcats: {
      toilet_paper:'دستمال توالت',
      tissue:      'دستمال کاغذی',
      paper_towel: 'حوله کاغذی',
      napkin:      'دستمال سفره',
      other_paper: 'سایر سلولوزی',
    },
  },
  red_meat: {
    label: 'گوشت قرمز',
    icon: '🥩',
    subcats: {
      beef:       'گوساله',
      lamb:       'گوسفند و بره',
      veal_organ: 'احشاء و جگر',
      minced:     'گوشت چرخ‌کرده',
      other_red:  'سایر گوشت قرمز',
    },
  },
  chicken: {
    label: 'مرغ',
    icon: '🍗',
    subcats: {
      whole:      'مرغ کامل',
      piece:      'مرغ تکه‌شده',
      breast:     'سینه مرغ',
      thigh:      'ران مرغ',
      wing:       'بال مرغ',
      other_chk:  'سایر مرغ',
    },
  },
  fish: {
    label: 'ماهی',
    icon: '🐟',
    subcats: {
      fresh_fish: 'ماهی تازه',
      frozen_fish:'ماهی منجمد',
      shrimp:     'میگو',
      seafood:    'سایر آبزیان',
    },
  },
  sausage: {
    label: 'سوسیس و کالباس',
    icon: '🌭',
    subcats: {
      sausage:    'سوسیس',
      salami:     'کالباس',
      hotdog:     'هات‌داگ',
      smoked:     'ژامبون و دودی',
      other_sus:  'سایر سوسیس کالباس',
    },
  },
  burger: {
    label: 'همبرگر، کباب و ساندویچ دستساز',
    icon: '🍔',
    subcats: {
      burger:     'همبرگر',
      kebab_ready:'کباب آماده',
      sandwich:   'ساندویچ دستساز',
      schnitzel:  'اشنیتسل',
      other_burg: 'سایر',
    },
  },
  fingerfood: {
    label: 'فینگرفودها',
    icon: '🍢',
    subcats: {
      nugget:     'ناگت',
      spring_roll:'رول و بورک',
      samosa:     'سمبوسه',
      pizza_bite: 'پیتزا رولی و بایت',
      potato_prod:'محصولات سیب‌زمینی (فینگر، کروکت)',
      other_ff:   'سایر فینگرفود',
    },
  },
  pickle: {
    label: 'ترشی و ماست فله',
    icon: '🫙',
    subcats: {
      pickle_veg: 'ترشی سبزیجات',
      pickle_mix: 'ترشی مخلوط',
      bulk_yogurt:'ماست فله',
      bulk_pickle:'لیته و شور فله',
      other_pick: 'سایر ترشیجات',
    },
  },
  bread: {
    label: 'نان‌ها',
    icon: '🍞',
    subcats: {
      lavash:     'لواش',
      barbari:    'بربری',
      sangak:     'سنگک',
      toast:      'نان تست و باگت',
      bun:        'نان همبرگر و ساندویچ',
      other_bread:'سایر نان‌ها',
    },
  },
  flour: {
    label: 'آردی‌ها',
    icon: '🌾',
    subcats: {
      flour_wheat:'آرد گندم',
      flour_corn: 'آرد ذرت',
      starch:     'نشاسته',
      bread_mix:  'مخلوط آماده کیک و نان',
      other_flour:'سایر آردی‌ها',
    },
  },
  produce: {
    label: 'میوه و سبزیجات',
    icon: '🥦',
    subcats: {
      leafy:      'سبزیجات برگی',
      root_veg:   'سبزیجات ریشه‌ای',
      fruit_local:'میوه داخلی',
      fruit_trop: 'میوه گرمسیری',
      herb:       'سبزی آرایشی و معطر',
      frozen_veg: 'سبزیجات و میوه منجمد',
      other_prod: 'سایر میوه و سبزیجات',
    },
  },
}

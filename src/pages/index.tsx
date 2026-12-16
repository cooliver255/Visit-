import { useEffect, useState, useRef, useCallback, useMemo, useDeferredValue } from 'react'
import Head from 'next/head'
import { CATS as BASE_CATS, type Product } from '@/lib/supabase'
import { useCart } from '@/lib/cart'
import { CategoryIcon } from '@/lib/categoryIcons'
import { NavIcon } from '@/lib/navIcons'

// ✅ (۱۴۰۴/۰۹/۲۶) رفع باگ «افزودن بی‌اثر روی کالاهای با موجودیِ منفی»: قبلاً
// اینجا فقط qty === 0 را «ناموجود» حساب می‌کرد، در حالی که addToCart با شرط
// qty <= 0 جلوی اضافه‌شدن را می‌گیرد. اگر ERP برای یک کالا موجودیِ منفی
// برگرداند (مثلاً به‌خاطر برگشتی/اصلاح انبار)، قبلاً دکمه فعال و برچسب «رو به
// اتمام» نشان داده می‌شد ولی کلیک روی آن هیچ کاری نمی‌کرد. حالا همه‌جا <= 0.
// ✅ (۱۴۰۴/۰۹/۲۶) حالت «رو به اتمام» کامل حذف شد؛ فقط دو حالتِ موجود/ناموجود.
function stockStatus(qty: number) { return qty <= 0 ? 'out' : 'in' }
function stockLabel(qty: number)  { return qty <= 0 ? 'ناموجود' : 'موجود' }
function badgeClass(st: string)   { return st === 'out' ? 'badge-out' : 'badge-in' }

const PAGE_SIZE = 15   // تعداد کارت‌هایی که هر بار بارگذاری می‌شود

// ── جایگاه تبلیغ ۴تایی (بین ۳ دسته‌بندی اول صفحه‌ی خانه) ──
// فعلاً فقط placeholder است؛ هر خانه بعداً با یک بنر/عکس واقعی تبلیغ پر می‌شود.
function AdGrid({ slot }: { slot: number }) {
  const tiles = [0, 1, 2, 3]
  return (
    <div className="ad-grid">
      {tiles.map(i => (
        <div key={i} className={`ad-tile ad-tile-pal-${(slot * 4 + i) % 4}`}>
          <span className="ad-tile-icon">🖼️</span>
          <span className="ad-tile-label">جای تبلیغ</span>
        </div>
      ))}
    </div>
  )
}

export default function Home() {
  const [allProducts, setAllProducts] = useState<Product[]>([])  // همه‌ی محصولات از ERP
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)    // چند تا نشان داده می‌شود
  const [activeCat, setActiveCat] = useState('all')
  const [dbReady, setDbReady]     = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQ, setSearchQ]     = useState('')
  // ✅ اسکنر بارکد کالا
  const [scannerOpen, setScannerOpen] = useState(false)
  const [scannerError, setScannerError] = useState('')
  const html5QrRef = useRef<any>(null)
  const [cartOpen, setCartOpen]   = useState(false)
  const [toast, setToast]         = useState('')
  const [toastVis, setToastVis]   = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [me, setMe] = useState<{ mobile: string; firstName: string; lastName: string } | null>(null)

  // اطلاعات کاربر لاگین‌کرده برای نمایش در پروفایل
  useEffect(() => {
    fetch('/api/auth/me')
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d) setMe(d) })
      .catch(() => {})
  }, [])

  // ── بنر بالای صفحه: اسکرول افقی خودکار بین اسلایدها هر ۵ ثانیه ──
  // توجه ۱: چون صفحه RTL است، محاسبه‌ی دستی scrollLeft (i * clientWidth) درست
  // کار نمی‌کند.
  // توجه ۲: scrollIntoView نباید استفاده شود، چون وقتی کاربر پایین صفحه را
  // دیده (و بنر بالای صفحه خارج از دیدش رفته)، اسکرول عمودیِ کل صفحه را هم به
  // زور به بالا برمی‌گرداند تا بنر دوباره دیده شود. به‌جایش فقط scrollLeft
  // خودِ همین ریل افقی را، بر اساس فاصله‌ی واقعی پیکسلی (getBoundingClientRect)،
  // تغییر می‌دهیم — این کار مستقل از جهت RTL/LTR است و هیچ اثری روی اسکرول
  // عمودی صفحه ندارد.
  const HERO_SLIDES = ['/hero-banner-1.webp', '/hero-banner-2.webp']
  const [heroIndex, setHeroIndex] = useState(0)
  const heroIndexRef = useRef(0)
  const heroCarouselRef = useRef<HTMLDivElement>(null)
  const heroSlideRefs = useRef<(HTMLDivElement | null)[]>([])
  // true یعنی این تغییرِ heroIndex را خودِ کاربر با اسکرول/سوایپ دستی ایجاد
  // کرده، نه تایمر یا کلیک روی دات — پس نباید دوباره برنامه‌ای اسکرولش کنیم
  // (همان تداخلی که باعث لگ/تکان موقع اسکرول دستی می‌شد).
  const heroManualScroll = useRef(false)

  useEffect(() => { heroIndexRef.current = heroIndex }, [heroIndex])

  // تایمر هر بار که heroIndex عوض شود (چه خودکار، چه با کلیک روی دات، چه با
  // اسکرول دستی کاربر) از نو شروع می‌شود؛ یعنی همیشه ۵ ثانیه بعد از «آخرین»
  // تغییر، به اسلاید بعدی می‌رود.
  useEffect(() => {
    if (HERO_SLIDES.length < 2) return
    const timer = setTimeout(() => {
      setHeroIndex(prev => (prev + 1) % HERO_SLIDES.length)
    }, 5000)
    return () => clearTimeout(timer)
  }, [heroIndex])

  useEffect(() => {
    // اگر این تغییر نتیجه‌ی اسکرول دستی خودِ کاربر بوده، اسلاید همین الان هم
    // همان‌جاست که باید باشد؛ دوباره اسکرول برنامه‌ای لازم نیست.
    if (heroManualScroll.current) {
      heroManualScroll.current = false
      return
    }
    const container = heroCarouselRef.current
    const slide = heroSlideRefs.current[heroIndex]
    if (!container || !slide) return
    const containerRect = container.getBoundingClientRect()
    const slideRect = slide.getBoundingClientRect()
    const delta = slideRect.left - containerRect.left
    container.scrollTo({ left: container.scrollLeft + delta, behavior: 'smooth' })
  }, [heroIndex])

  // اگر کاربر خودش دستی اسلایدها را اسکرول/سوایپ کند، دات فعال را هم‌زمان با
  // همان اسلاید که واقعاً دیده می‌شود به‌روز می‌کنیم (با IntersectionObserver
  // که مستقل از جهت RTL/LTR درست کار می‌کند).
  useEffect(() => {
    const root = heroCarouselRef.current
    if (!root || HERO_SLIDES.length < 2) return
    const observer = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
            const idx = heroSlideRefs.current.findIndex(el => el === entry.target)
            if (idx !== -1 && idx !== heroIndexRef.current) {
              heroManualScroll.current = true
              setHeroIndex(idx)
            }
          }
        })
      },
      { root, threshold: [0.6] }
    )
    heroSlideRefs.current.forEach(el => { if (el) observer.observe(el) })
    return () => observer.disconnect()
  }, [])

  const toastTimer   = useRef<ReturnType<typeof setTimeout>>()
  const searchRef    = useRef<HTMLInputElement>(null)
  const sentinelRef  = useRef<HTMLDivElement>(null)   // آخر صفحه — trigger lazy load
  const loadTimer    = useRef<ReturnType<typeof setTimeout>>()
  const [loadingMore, setLoadingMore] = useState(false)
  const cart = useCart()

  // ── دسته‌بندی‌ها: ترکیب تاکسونومی فارسی دستی (BASE_CATS) + دسته‌های خودِ سبزافزار ──
  // هر کالایی که در سوپابیس دستی تگ نشده، دسته‌اش از GoodGroupName/GoodGroupCode ERP
  // می‌آید (در erp/products.ts به شکل cat: "erp_<GoodGroupCode>" و catLabel: GoodGroupName
  // ساخته شده). این دسته‌های پویا اینجا به‌صورت خودکار به فهرست اضافه می‌شوند تا
  // هیچ کالایی دیگر فقط زیر «سایر» گم نشود.
  const CATS = useMemo(() => {
    const merged: Record<string, { label: string; icon: string; subcats: Record<string, string> }> = { ...BASE_CATS }
    allProducts.forEach(p => {
      if (!merged[p.cat]) {
        merged[p.cat] = { label: p.catLabel || p.cat, icon: '📦', subcats: {} }
      }
    })
    return merged
  }, [allProducts])

  const CAT_ORDER = useMemo(() => Object.keys(CATS), [CATS])

  // ── ERP products ──────────────────────────────────────────────────────────
  // ۱) اگر دفعه‌ی قبل لیست ذخیره شده، فوراً نشان بده (بدون انتظار برای ERP)
  // ۲) هم‌زمان لیست تازه را از ERP بگیر و جایگزین کن
  useEffect(() => {
    try {
      const cached = localStorage.getItem('blinket_products_v1')
      if (cached) {
        const list = JSON.parse(cached)
        if (Array.isArray(list) && list.length > 0) {
          setAllProducts(list)
          setDbReady(true)
        }
      }
    } catch { /* کش مرورگر در دسترس نیست — مشکلی نیست */ }

    fetch('/api/erp/products')
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data.products)) {
          setAllProducts(data.products)
          try { localStorage.setItem('blinket_products_v1', JSON.stringify(data.products)) } catch { /* حجم زیاد */ }
        }
      })
      .catch(err => console.error('خطا در بارگذاری محصولات:', err))
      .finally(() => setDbReady(true))   // حتی در خطا، صفحه برای همیشه در حال «بارگذاری» نماند
  }, [])

  // ── Infinite scroll (فقط داخل یک دسته‌ی مشخص، نه تب «همه») ──
  // وقتی کاربر واقعاً به انتهای لیست رسید (بدون پیش‌بارگذاری) ۲ ثانیه لودینگ نشان می‌دهیم
  // و بعد ۱۵ کالای بعدی را اضافه می‌کنیم. observer بعد از هر تغییر دوباره وصل می‌شود
  // (قبلاً فقط یک‌بار وصل می‌شد و با عوض‌کردن دسته روی موبایل از کار می‌افتاد).
  const isCatView = activeCat !== 'all'
  const catTotal = isCatView ? allProducts.filter(p => p.cat === activeCat).length : 0
  const canLoadMore = isCatView && dbReady && visibleCount < catTotal

  useEffect(() => {
    if (!canLoadMore || loadingMore) return
    const el = sentinelRef.current
    if (!el) return
    const obs = new IntersectionObserver(entries => {
      if (!entries[0]?.isIntersecting) return
      obs.disconnect()
      setLoadingMore(true)
      loadTimer.current = setTimeout(() => {
        setVisibleCount(prev => prev + PAGE_SIZE)
        setLoadingMore(false)
      }, 2000)
    }, { rootMargin: '0px', threshold: 0 })
    obs.observe(el)
    return () => obs.disconnect()
  }, [canLoadMore, loadingMore, visibleCount, activeCat])

  // وقتی دسته‌بندی عوض می‌شود، نمای اول را ریست کن و تایمر لودینگ را لغو کن
  useEffect(() => {
    clearTimeout(loadTimer.current)
    setLoadingMore(false)
    setVisibleCount(PAGE_SIZE)
  }, [activeCat])

  useEffect(() => () => clearTimeout(loadTimer.current), [])

  // ── Keyboard ──
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setSearchOpen(false); setCartOpen(false); setMobileMenuOpen(false); setProfileOpen(false) }
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); setSearchOpen(true) }
    }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [])

  useEffect(() => {
    document.body.style.overflow = (searchOpen || cartOpen || mobileMenuOpen || profileOpen) ? 'hidden' : ''
    if (searchOpen) setTimeout(() => searchRef.current?.focus(), 60)
  }, [searchOpen, cartOpen, mobileMenuOpen, profileOpen])

  const showToast = useCallback((msg: string) => {
    setToast(msg); setToastVis(true)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToastVis(false), 2800)
  }, [])

  const addToCart = useCallback((p: Product) => {
    if (p.qty <= 0) return
    cart.addItem({ id: p.id, name: p.name, price: p.price ?? 0, goodId: p.goodId }, 1)
    showToast(`«${p.name}» به سبد اضافه شد`)
  }, [cart, showToast])

  // ── Derived ──
  // محصولات فیلترشده بر اساس دسته‌بندی انتخاب‌شده
  const filteredProds = activeCat === 'all'
    ? allProducts
    : allProducts.filter(p => p.cat === activeCat)

  // محدودیت تعداد نمایش (lazy load)
  // تب «همه»: همه‌ی محصولات (هر ردیف دسته جداگانه به ۱۵ کالا محدود می‌شود)
  // داخل یک دسته: فقط به تعداد visibleCount
  const displayProds = activeCat === 'all' ? filteredProds : filteredProds.slice(0, visibleCount)

  const displayCats = activeCat === 'all'
    ? CAT_ORDER.filter(c => allProducts.some(p => p.cat === c))
    : [activeCat]

  // ── جستجو: سنگین بود چون روی هر کلیدِ تایپ‌شده، بلافاصله کل ۱۱۰۰۰+ کالا
  // فیلتر می‌شد و همین باعث لگ و تأخیر کیبورد می‌شد. دو اصلاح:
  // ۱) useDeferredValue: خودِ فیلد ورودی فوری و بدون تأخیر آپدیت می‌شود، ولی
  //    محاسبه‌ی سنگینِ فیلتر و رندرِ نتایج با یک تأخیرِ کوچکِ خودکار (که React
  //    خودش زمان‌بندی می‌کند) انجام می‌شود، در نتیجه تایپ‌کردن هیچ‌وقت قفل نمی‌شود.
  // ۲) محدودکردن تعداد نتایجِ نمایش‌داده‌شده (حداکثر ۳۰ مورد) تا برای عبارت‌های
  //    کوتاه که صدها نتیجه دارند، رندر کردنِ خودِ لیست هم سنگین نشود.
  // ✅ راه‌اندازی/خاموش‌کردن اسکنر بارکد — فقط وقتی مودال اسکنر بازه. کتابخونه
  // (html5-qrcode) با import() پویا لود می‌شه تا به باندل اولیه‌ی صفحه اضافه
  // نشه و فقط وقتی واقعاً لازم شد (کلیک روی دکمه‌ی اسکن) دانلود بشه.
  useEffect(() => {
    if (!scannerOpen) return
    let cancelled = false
    setScannerError('')

    import('html5-qrcode').then(({ Html5Qrcode, Html5QrcodeSupportedFormats }) => {
      if (cancelled) return
      const qr = new Html5Qrcode('barcode-scanner-box', {
        formatsToSupport: [
          Html5QrcodeSupportedFormats.EAN_13,
          Html5QrcodeSupportedFormats.EAN_8,
          Html5QrcodeSupportedFormats.UPC_A,
          Html5QrcodeSupportedFormats.UPC_E,
          Html5QrcodeSupportedFormats.CODE_128,
          Html5QrcodeSupportedFormats.CODE_39,
          Html5QrcodeSupportedFormats.QR_CODE,
        ],
        verbose: false,
        // ✅ (۱۴۰۴/۰۹/۲۷) رفع ضعف تشخیص بارکدهای خطی (EAN-13 و...): اگه مرورگر
        // از BarcodeDetector بومی پشتیبانی کنه (کروم اندروید)، از همون استفاده
        // می‌شه که خیلی دقیق‌تر و سریع‌تر از ZXing جاوااسکریپتیِ پیش‌فرضه.
        experimentalFeatures: { useBarCodeDetectorIfSupported: true },
      } as any)
      html5QrRef.current = qr

      qr.start(
        {
          facingMode: 'environment',
          // ✅ درخواست رزولوشن بالاتر از دوربین برای تصویر واضح‌تر = تشخیص بهتر
          advanced: [{ zoom: 1 } as any],
        } as any,
        {
          fps: 15,
          // ✅ کادر عریض‌تر (نه مربع) چون بارکدهای خطی افقی‌اند و به عرض بیشتری نیاز دارن
          qrbox: { width: 300, height: 160 },
          videoConstraints: {
            facingMode: 'environment',
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        } as any,
        (decodedText: string) => {
          // ✅ اسکن موفق: کد خونده‌شده رو مستقیم توی سرچ می‌ذاریم تا از همون
          // منطق جستجوی p.id.includes(q) که قبلاً اضافه کردیم استفاده بشه
          setSearchQ(decodedText.trim())
          setScannerOpen(false)
          setSearchOpen(true)
        },
        () => { /* فریم‌هایی که بارکد توشون پیدا نشده — نیازی به هندل کردن نیست */ }
      ).catch((err: any) => {
        if (!cancelled) setScannerError('دسترسی به دوربین ممکن نشد — لطفاً اجازه‌ی دوربین رو بده یا از HTTPS استفاده کن.')
        console.error('خطا در راه‌اندازی اسکنر بارکد:', err)
      })
    })

    return () => {
      cancelled = true
      const qr = html5QrRef.current
      if (qr) {
        qr.stop().then(() => qr.clear()).catch(() => { /* ممکنه از قبل متوقف شده باشه */ })
        html5QrRef.current = null
      }
    }
  }, [scannerOpen])

  const deferredSearchQ = useDeferredValue(searchQ)
  const searchHits = useMemo(() => {
    if (deferredSearchQ.length < 1) return allProducts.slice(0, 12)
    const q = deferredSearchQ
    const hits: Product[] = []
    for (const p of allProducts) {
      if (
        p.name.includes(q) || (p.description || '').includes(q) ||
        (CATS[p.cat]?.label || '').includes(q) ||
        (CATS[p.cat]?.subcats[p.subcat] || '').includes(q) ||
        // ✅ جستجو با کد کالا (بارکد/GoodCode) هم اضافه شد
        p.id.includes(q)
      ) {
        hits.push(p)
        if (hits.length >= 30) break
      }
    }
    return hits
  }, [deferredSearchQ, allProducts, CATS])

  return (
    <>
      <Head>
        <title>Blinket — فروشگاه آنلاین</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <link rel="icon" href="/favicon-32.png" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
      </Head>

      {/* Loading */}
      {/* صفحه‌ی تمام‌صفحه‌ی لودینگ حذف شد؛ سایت فوراً نمایش داده می‌شود و کالاها بعداً می‌آیند */}

      {/* Toast */}
      <div className={`toast${toastVis ? ' show' : ''}`}>{toast}</div>

      {/* ✅ اسکنر بارکد کالا */}
      {scannerOpen && (
        <div className="modal-bg open visible" style={{zIndex:1000}}
          onClick={e => { if (e.target === e.currentTarget) setScannerOpen(false) }}>
          <div className="modal" style={{maxWidth:420}}>
            <div className="modal-top">
              <div className="modal-title">📷 اسکن بارکد کالا</div>
              <button className="modal-close" onClick={() => setScannerOpen(false)}>✕</button>
            </div>
            <div style={{padding:'0 4px 4px'}}>
              {scannerError ? (
                <div className="modal-error">{scannerError}</div>
              ) : (
                <>
                  <div id="barcode-scanner-box" style={{width:'100%', minHeight:320, borderRadius:'var(--r-chip)', overflow:'hidden'}} />
                  <div style={{textAlign:'center', fontSize:13, color:'var(--text-4)', marginTop:10}}>
                    بارکد روی بسته‌بندی کالا رو جلوی دوربین بگیر
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Search */}
      {searchOpen && (
        <div className="search-overlay open visible"
          onClick={e => { if (e.target === e.currentTarget) setSearchOpen(false) }}>
          <div className="search-wrap">
            <div className="search-box">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{color:'var(--green-1)',flexShrink:0}}><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
              <input ref={searchRef} type="search" placeholder="جستجوی کالا یا اسکن بارکد…"
                value={searchQ} onChange={e => setSearchQ(e.target.value)} />
              {/* ✅ دکمه‌ی اسکن بارکد کالا — با زدنش دوربین باز می‌شود و بعد از
                  اسکن موفق، کد خوانده‌شده مستقیم در همین سرچ‌باکس جستجو می‌شود */}
              <button type="button" aria-label="اسکن بارکد" onClick={() => setScannerOpen(true)}
                style={{background:'var(--green-1)',border:'none',borderRadius:8,width:34,height:34,display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,cursor:'pointer'}}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 7V4a1 1 0 0 1 1-1h3" /><path d="M17 3h3a1 1 0 0 1 1 1v3" />
                  <path d="M21 17v3a1 1 0 0 1-1 1h-3" /><path d="M7 21H4a1 1 0 0 1-1-1v-3" />
                  <line x1="7" y1="8" x2="7" y2="16" /><line x1="10.5" y1="8" x2="10.5" y2="16" />
                  <line x1="13" y1="8" x2="13" y2="16" /><line x1="17" y1="8" x2="17" y2="16" />
                </svg>
              </button>
            </div>
            {searchHits.length > 0 && (
              <div className="search-results-list">
                {searchHits.map(p => {
                  const st = stockStatus(p.qty)
                  const ci = CATS[p.cat] || {icon:'📦',label:p.cat,subcats:{}}
                  return (
                    <div key={p.id} className="search-result-item">
                      <span className="sr-icon"><CategoryIcon cat={p.cat} size={22} /></span>
                      <div>
                        <div className="sr-name">{p.name}</div>
                        <div className="sr-sub">{ci.label} · {ci.subcats[p.subcat] || p.subcat}</div>
                      </div>
                      <span className={`stock-badge ${badgeClass(st)} sr-badge`}>{stockLabel(p.qty)}</span>
                      <button className="btn-add" style={{padding:'6px 12px',fontSize:12.5,flexShrink:0}}
                        onClick={e => { e.stopPropagation(); addToCart(p) }} disabled={p.qty <= 0}>
                        🛒 افزودن
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Cart Drawer */}
      {cartOpen && (
        <div className="modal-bg open visible"
          onClick={e => { if (e.target === e.currentTarget) setCartOpen(false) }}>
          <div className="modal cart-modal" style={{maxWidth:420}}>
            <div className="modal-top">
              <div className="modal-title">🛒 سبد خرید</div>
              <button className="modal-close" onClick={() => setCartOpen(false)}>✕</button>
            </div>

            {cart.items.length === 0 ? (
              <div className="empty-state" style={{padding:'40px 10px', boxShadow:'none'}}>
                <img src="/mascot-bag.png" alt="" />
                سبد خرید شما خالی است
              </div>
            ) : (
              <>
                <div className="cart-items-scroll">
                  {cart.items.map(it => (
                    <div key={it.id} className="search-result-item" style={{borderRadius:'var(--r-chip)', border:'1px solid var(--hairline)'}}>
                      <div style={{flex:1}}>
                        <div className="sr-name">{it.name}</div>
                        <div className="sr-sub">{it.price > 0 ? `${it.price.toLocaleString('fa-IR')} ریال` : 'قیمت در حال بارگذاری'}</div>
                      </div>
                      <div className="stock-ctrl">
                        <button className="qty-btn minus" onClick={() => cart.setQty(it.id, it.qty - 1)}>−</button>
                        <div className="qty-box">{it.qty}</div>
                        <button className="qty-btn" onClick={() => cart.setQty(it.id, it.qty + 1)}>+</button>
                      </div>
                      <button className="modal-close" onClick={() => cart.removeItem(it.id)} title="حذف">✕</button>
                    </div>
                  ))}
                </div>

                <div className="summary-row" style={{borderTop:'1px solid var(--hairline)', paddingTop:12, marginTop:4}}>
                  <span className="summary-label">جمع کل</span>
                  <span className="summary-num">{cart.totalPrice.toLocaleString('fa-IR')} ریال</span>
                </div>

                <div className="modal-actions">
                  <button className="btn-secondary" onClick={cart.clear}>خالی‌کردن سبد</button>
                  <a className="btn-primary" style={{textAlign:'center'}} href="/checkout"
                    onClick={e => { if (cart.items.length === 0) e.preventDefault() }}>
                    ادامه و تسویه‌حساب
                  </a>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Profile */}
      {profileOpen && (
        <div className="modal-bg open visible"
          onClick={e => { if (e.target === e.currentTarget) setProfileOpen(false) }}>
          <div className="modal" style={{maxWidth:380}}>
            <div className="modal-top">
              <div className="modal-title">👤 پروفایل من</div>
              <button className="modal-close" onClick={() => setProfileOpen(false)}>✕</button>
            </div>

            <div className="form-grid">
              <div className="summary-row">
                <span className="summary-label">نام</span>
                <span className="summary-num">{me ? `${me.firstName} ${me.lastName}` : '…'}</span>
              </div>
              <div className="summary-row">
                <span className="summary-label">شماره موبایل</span>
                <span className="summary-num" style={{direction:'ltr'}}>{me?.mobile ?? '…'}</span>
              </div>

              <button
                onClick={async () => {
                  await fetch('/api/auth/logout', { method: 'POST' })
                  window.location.href = '/login'
                }}
                style={{
                  marginTop:8, width:'100%', padding:'12px 16px',
                  borderRadius:'var(--r-md)', border:'1px solid rgba(255,59,48,0.35)',
                  background:'var(--danger-bg)', color:'var(--danger)',
                  fontSize:14, fontWeight:700, fontFamily:'var(--font)', cursor:'pointer',
                }}>
                خروج از حساب
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="mobile-menu open visible"
          onClick={e => { if (e.target === e.currentTarget) setMobileMenuOpen(false) }}>
          <div className="mobile-panel" style={{marginRight:'auto'}}>
            <div className="mobile-menu-header">
              <div className="mobile-menu-title">🛒 دسته‌بندی‌ها</div>
              <button className="mobile-close" onClick={() => setMobileMenuOpen(false)}>✕</button>
            </div>
            {/* Cats */}
            <button
              onClick={() => { setActiveCat('all'); setMobileMenuOpen(false) }}
              style={{
                width:'100%', textAlign:'right', padding:'10px 12px', borderRadius:'var(--r-md)',
                marginBottom:4, fontSize:14, fontWeight:700, fontFamily:'var(--font)',
                background: activeCat==='all' ? 'var(--green-4)' : 'transparent',
                color: activeCat==='all' ? 'var(--green-1)' : 'var(--text-2)',
              }}>
              همه محصولات ({allProducts.length})
            </button>
            {CAT_ORDER.map(k => {
              const count = allProducts.filter(p=>p.cat===k).length
              if (count === 0) return null
              return (
                <button key={k}
                  onClick={() => { setActiveCat(k); setMobileMenuOpen(false) }}
                  style={{
                    width:'100%', textAlign:'right', padding:'10px 12px', borderRadius:'var(--r-md)',
                    marginBottom:4, fontSize:13, fontWeight:500, fontFamily:'var(--font)',
                    display:'flex', alignItems:'center', gap:8,
                    background: activeCat===k ? 'var(--green-4)' : 'transparent',
                    color: activeCat===k ? 'var(--green-1)' : 'var(--text-2)',
                  }}>
                  <span style={{flexShrink:0}}><CategoryIcon cat={k} size={18} /></span>
                  <span style={{flex:1, minWidth:0, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap'}}>{CATS[k].label}</span>
                  <span style={{
                    fontSize:11,fontWeight:700, flexShrink:0,
                    background: activeCat===k?'var(--green-3)':'var(--bg)',
                    color: activeCat===k?'#fff':'var(--text-4)',
                    padding:'2px 7px',borderRadius:'var(--r-pill)'
                  }}>{count}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* ══ HEADER ══ */}
      <header className="header">
        <div className="header-top">
          {/* دکمه منو — سمت راست سرچ‌بار */}
          <button className="header-btn" id="hamburger-btn"
            onClick={() => setMobileMenuOpen(true)} title="منو" aria-label="منو">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
          </button>

          {/* سرچ‌بار — وسط و بزرگ */}
          <div className="header-search">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
            <input type="text" placeholder="جستجو در محصولات…" readOnly
              onClick={() => setSearchOpen(true)} style={{cursor:'pointer'}} />
          </div>

          {/* لوگو — سمت چپ سرچ‌بار */}
          <div className="header-brand">
            <div className="brand-logo"><img src="/logo-icon.png" alt="Blinket" /></div>
            <div className="brand-name">Blinket</div>
          </div>
        </div>

        {/* Category nav row */}
        <div className="header-nav">
          <div className="header-nav-inner">
            {CAT_ORDER.map(k => {
              const count = allProducts.filter(p=>p.cat===k).length
              if (count === 0) return null
              return (
                <button key={k} className={`nav-cat${activeCat===k?' active':''}`}
                  onClick={() => setActiveCat(k)}
                  style={{display:'inline-flex', alignItems:'center', gap:6}}>
                  <CategoryIcon cat={k} size={15} /> {CATS[k].label}
                </button>
              )
            })}
          </div>
        </div>
      </header>

      {/* ══ PAGE ══ */}
      <div className="page">

        {/* SIDEBAR */}
        <aside className="sidebar">
          {/* Category list */}
          <div className="sidebar-panel">
            <div className="sidebar-title">دسته‌بندی‌ها</div>
            <div className={`cat-item${activeCat==='all'?' active':''}`} onClick={() => setActiveCat('all')}>
              <span className="cat-item-icon">🏪</span>
              <span className="cat-item-label">همه محصولات</span>
              <span className="cat-item-count">{allProducts.length}</span>
            </div>
            {CAT_ORDER.map(k => {
              const count = allProducts.filter(p=>p.cat===k).length
              if (count === 0) return null
              return (
                <div key={k} className={`cat-item${activeCat===k?' active':''}`}
                  onClick={() => setActiveCat(k)}>
                  <span className="cat-item-icon"><CategoryIcon cat={k} size={17} /></span>
                  <span className="cat-item-label">{CATS[k].label}</span>
                  <span className="cat-item-count">{count}</span>
                </div>
              )
            })}
          </div>
        </aside>

        {/* MAIN */}
        <main className="main">
          {activeCat === 'all' && (
            // بنر بالای صفحه: ریل افقیِ اسکرول‌شونده؛ هر ۶ ثانیه خودکار به اسلاید بعدی می‌رود.
            <div className="hero-carousel-wrap">
              <div className="hero-carousel" ref={heroCarouselRef}>
                {HERO_SLIDES.map((src, i) => (
                  <div
                    className="hero-slide"
                    key={src}
                    ref={el => { heroSlideRefs.current[i] = el }}
                  >
                    <img src={src} alt={i === 0 ? 'بخر و ببر — Blinket' : 'Blinket'} />
                  </div>
                ))}
              </div>
              {HERO_SLIDES.length > 1 && (
                <div className="hero-dots">
                  {HERO_SLIDES.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      className={`hero-dot${i === heroIndex ? ' active' : ''}`}
                      aria-label={`اسلاید ${i + 1}`}
                      onClick={() => setHeroIndex(i)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ✅ (۱۴۰۴/۰۹/۲۶) متن «X کالا در Y دسته» طبق درخواست حذف شد؛ فقط وقتی
              یک دسته‌ی مشخص انتخاب شده عنوانش نشان داده می‌شود. */}
          {activeCat !== 'all' && (
            <div className="main-header">
              <h1 className="main-title">
                <CategoryIcon cat={activeCat} size={22} /> {CATS[activeCat]?.label}
              </h1>
            </div>
          )}

          {!dbReady && (
            <div>
              <div style={{textAlign:'center', padding:'8px 0 16px', color:'var(--text-4)', fontSize:13}}>
                در حال دریافت موجودی زنده از سبزافزار… (بار اول ممکن است چند ثانیه طول بکشد)
              </div>
              <div className="products-grid">
                {Array.from({length: 10}).map((_, i) => (
                  <div key={i} className="product-card" style={{opacity:.55}}>
                    <div className="product-card-art" style={{background:'var(--hairline)'}} />
                    <div className="product-card-body">
                      <div style={{height:14, width:'80%', borderRadius:6, background:'var(--hairline)'}} />
                      <div style={{height:12, width:'50%', borderRadius:6, background:'var(--hairline)', marginTop:10}} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {dbReady && filteredProds.length === 0 && (
            <div className="empty-state">
              <img src="/mascot-question.png" alt="" />
              کالایی یافت نشد
            </div>
          )}

          {displayCats.map((catKey, catIdx) => {
            const ci = CATS[catKey] || {label:catKey, icon:'📦', subcats:{}}
            // فقط محصولاتی که هم دسته درسته هم در محدوده‌ی visibleCount هستند
            const catAll = displayProds.filter(p => p.cat === catKey)
            // تب «همه»: فقط ۱۵ کالای اول هر دسته؛ بقیه با «مشاهده همه»
            const catProds = activeCat === 'all' ? catAll.slice(0, PAGE_SIZE) : catAll
            if (catProds.length === 0) return null

            // ── نمای «همه»: هر دسته یک ردیف افقیِ قابل‌اسکرول ──
            if (activeCat === 'all') {
              const palClass = `cat-row-pal-${catIdx % 4}`
              return (
                <div key={catKey}>
                  <div className={`cat-row-block ${palClass}`}>
                    <div className="cat-row-header">
                      <span className="cat-row-icon"><CategoryIcon cat={catKey} size={19} /></span>
                      <span className="cat-row-name">{ci.label}</span>
                      <span className="cat-row-badge">{allProducts.filter(p=>p.cat===catKey).length} کالا</span>
                      <button className="cat-row-more" onClick={() => setActiveCat(catKey)}>
                        مشاهده همه ←
                      </button>
                    </div>
                    <div className="cat-row-scroll">
                      {catProds.map(p => {
                        const st = stockStatus(p.qty)
                        return (
                          <div key={p.id} className="product-card">
                            <div className="product-card-art">
                              <CategoryIcon cat={catKey} size={34} />
                              {st === 'out' && <div className="card-out-overlay">ناموجود</div>}
                            </div>
                            <div className="product-card-body">
                              <div className="product-card-name">{p.name}</div>
                              <div className="product-card-price">
                                {(p.price ?? 0) > 0
                                  ? <>{(p.price ?? 0).toLocaleString('fa-IR')}<span className="price-unit"> ریال</span></>
                                  : 'قیمت در حال دریافت'}
                              </div>
                              <div className="product-card-footer">
                                <span className={`stock-badge ${badgeClass(st)}`}>{stockLabel(p.qty)}</span>
                                <button className="btn-add" style={{padding:'7px 14px',fontSize:12.5}}
                                  onClick={() => addToCart(p)} disabled={p.qty <= 0}>
                                  🛒 افزودن
                                </button>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {/* بین ۳ دسته‌ی اول صفحه‌ی خانه، ۲ جایگاه تبلیغ ۴تایی (برای آینده) */}
                  {catIdx === 0 && <AdGrid slot={1} />}
                  {catIdx === 1 && <AdGrid slot={2} />}
                </div>
              )
            }

            // ── نمای یک دسته: گروه‌بندی بر اساس زیردسته ──
            const subcatGroups: Record<string, Product[]> = {}
            catProds.forEach(p => {
              const sc = p.subcat || 'other'
              if (!subcatGroups[sc]) subcatGroups[sc] = []
              subcatGroups[sc].push(p)
            })

            return (
              <div key={catKey} className="cat-block">
                {Object.entries(subcatGroups).map(([sc, items]) => {
                  // اگر زیردسته‌ی واقعی تعریف نشده («other»)، عنوانی نمایش داده نشود
                  const scLabel = sc !== 'other' ? (ci.subcats[sc] || sc) : ''
                  return (
                    <div key={sc} style={{marginBottom:20}}>
                      {scLabel && <div className="subcat-label">{scLabel}</div>}
                      <div className="products-grid">
                        {items.map(p => {
                          const st = stockStatus(p.qty)
                          return (
                            <div key={p.id} className="product-card">
                              <div className="product-card-art">
                                <CategoryIcon cat={catKey} size={34} />
                                {st === 'out' && (
                                  <div className="card-out-overlay">ناموجود</div>
                                )}
                              </div>
                              <div className="product-card-body">
                                <div className="product-card-name">{p.name}</div>
                                <div className="product-card-price">
                                  {(p.price ?? 0) > 0
                                    ? <>{(p.price ?? 0).toLocaleString('fa-IR')}<span className="price-unit"> ریال</span></>
                                    : 'قیمت در حال دریافت'}
                                </div>
                                <div className="product-card-footer">
                                  <span className={`stock-badge ${badgeClass(st)}`}>
                                    {stockLabel(p.qty)}
                                  </span>
                                  <button className="btn-add" style={{padding:'7px 14px',fontSize:12.5}}
                                    onClick={() => addToCart(p)} disabled={p.qty <= 0}>
                                    🛒 افزودن
                                  </button>
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })}

          {/* Sentinel + نشانگر بارگذاری بیشتر */}
          {canLoadMore && (
            <div ref={sentinelRef} style={{
              display:'flex', flexDirection:'column', alignItems:'center',
              justifyContent:'center', gap:10, minHeight:110, padding:'24px 0 40px',
            }}>
              {loadingMore && (
                <>
                  <div style={{
                    width:30, height:30,
                    border:'3px solid var(--hairline)',
                    borderTopColor:'var(--green-1)',
                    borderRadius:'50%',
                    animation:'spin 0.8s linear infinite',
                  }} />
                  <div style={{fontSize:13, color:'var(--text-4)'}}>
                    در حال بارگذاری… ({Math.min(visibleCount, catTotal)} از {catTotal})
                  </div>
                </>
              )}
              <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            </div>
          )}
        </main>
      </div>

      <footer>
        <p>Blinket — فروشگاه آنلاین · موجودی زنده از سبزافزار آریا</p>
      </footer>

      {/* ══ TASK BAR پایین صفحه — خانه (راست) / سبد خرید (وسط) / پروفایل (چپ) ══ */}
      <nav className="tab-bar">
        <button
          className={`tab-bar-btn${activeCat === 'all' ? ' active' : ''}`}
          onClick={() => setActiveCat('all')}>
          <span className="tab-bar-icon"><NavIcon name="home" /></span>
          <span className="tab-bar-label">خانه</span>
        </button>

        <button className="tab-bar-btn" onClick={() => setCartOpen(true)}>
          <span className="tab-bar-icon" style={{ position: 'relative' }}>
            <NavIcon name="cart" />
            {cart.totalCount > 0 && (
              <span className="tab-bar-badge">{cart.totalCount}</span>
            )}
          </span>
          <span className="tab-bar-label">سبد خرید</span>
        </button>

        <button className="tab-bar-btn" onClick={() => setProfileOpen(true)}>
          <span className="tab-bar-icon"><NavIcon name="profile" /></span>
          <span className="tab-bar-label">پروفایل</span>
        </button>
      </nav>
    </>
  )
}

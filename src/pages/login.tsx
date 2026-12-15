import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import Head from 'next/head'

type Step = 'loading' | 'ready' | 'signup'

// ✅ (۱۴۰۴/۰۹/۲۵) رفع باگ «برگشتن از بله = شروع از اول»: وقتی کاربر توی اپ
// بله می‌ره و بعد برمی‌گرده، خیلی از مرورگرهای موبایل (خصوصاً اندروید) تبِ
// پس‌زمینه‌ی سایت رو از حافظه خالی می‌کنن (و بعضی کاربرا هم اصلاً خودِ مرورگر
// رو کامل می‌بندن)؛ برگشتن یعنی این صفحه از نو Load می‌شه (نه این‌که همون
// state قبلی ادامه پیدا کنه). قبلاً هر بار Load شدن یعنی ساختنِ یک نشستِ
// (token) کاملاً تازه با request-otp — که نشستِ قبلی (همونی که بله توش
// شماره رو تأیید کرده بود) رو بلااستفاده می‌ذاشت و کاربر دوباره می‌دید انگار
// باید از اول دکمه‌ی «ورود با بله» رو بزنه.
// راه‌حل: token (و اگه به مرحله‌ی ثبت‌نام رسیده بود، همون مرحله) رو توی
// localStorage نگه می‌داریم — نه sessionStorage، چون sessionStorage با بسته
// شدنِ کاملِ مرورگر/برگه پاک می‌شه ولی localStorage نه (تا وقتی خودمون پاکش
// کنیم یا منقضی بشه). موقع Load شدنِ صفحه، اول چک می‌کنیم آیا یک نشستِ هنوز
// معتبر (کمتر از ۱۰ دقیقه — همون سقفی که سرور هم برای این نشست می‌ذاره) از
// قبل داریم؛ اگه داشتیم همون رو ادامه می‌دیم، نه این‌که یک نشستِ تازه بسازیم.
const TOKEN_KEY = 'blinket_login_token'
const BALE_URL_KEY = 'blinket_login_bale_url'
const EXPIRES_KEY = 'blinket_login_expires'
const STEP_KEY = 'blinket_login_step' // 'ready' یا 'signup' — برای این‌که اگه وسطِ فرم اسم بسته بشه، دقیقاً همونجا برگرده
// ✅ (۱۴۰۴/۰۹/۲۶) رفع باگ «اسپینر بدون کلیک»: قبلاً resumeLogin با دیدنِ
// صرفِ وجودِ یک نشستِ ذخیره‌شده فرض می‌کرد کاربر حتماً دکمه‌ی «ورود با بله»
// رو زده — ولی نشست (توکن+لینک) همون لحظه‌ی باز شدنِ صفحه، بدون نیاز به هیچ
// کلیکی، ساخته و ذخیره می‌شه (برای آماده بودنِ لینک جلوی چشمِ آیفون). پس اگه
// کاربر فقط صفحه رو باز کنه و بدون کلیک، ببنده/مینیمایز کنه/شورتکات بسازه و
// برگرده، قبلاً اشتباهاً مستقیم اسپینرِ «در انتظار تأیید بله» نشون داده می‌شد.
// حالا کلیکِ واقعی رو جدا و صریح ذخیره می‌کنیم.
const CLICKED_KEY = 'blinket_login_clicked'

function clearSavedLogin() {
  try {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(BALE_URL_KEY)
    localStorage.removeItem(EXPIRES_KEY)
    localStorage.removeItem(STEP_KEY)
    localStorage.removeItem(CLICKED_KEY)
  } catch { /* سافاری در حالت خصوصی ممکنه localStorage رو ببنده — مهم نیست */ }
}

export default function Login() {
  const router = useRouter()
  const [step, setStep] = useState<Step>('loading')
  const [token, setToken] = useState('')
  const [baleUrl, setBaleUrl] = useState('')
  const [clicked, setClicked] = useState(false) // true فقط بعد از زدنِ دکمه‌ی «ورود با بله»
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const pollTimer = useRef<ReturnType<typeof setInterval>>()
  const stopPolling = () => { clearInterval(pollTimer.current) }

  // دیگر شماره‌ای از کاربر توی سایت نمی‌پرسیم (شماره‌ی واقعی را فقط خودِ بله،
  // با دکمه‌ی اشتراک‌گذاری شماره تماس، تأیید می‌کند) و دیگر کدی هم بین بله و
  // سایت رد و بدل نمی‌شه. به‌محض باز شدن صفحه، بدون نیاز به هیچ ورودی، یک
  // نشست ورود می‌سازیم، لینک بله رو آماده می‌کنیم، و از همون لحظه شروع
  // می‌کنیم به poll کردن سرور؛ همین که کاربر توی بله شماره‌اش رو به اشتراک
  // بذاره (bale-webhook.ts آن را روی همین Session ذخیره می‌کند)، در یکی از
  // همین پول‌ها خودکار می‌فهمیم و بدون هیچ کد یا کلیک اضافه‌ای واردش می‌کنیم.
  //
  // نکته‌ی مهم برای آیفون: قبلاً لینک بله رو با window.open(...، '_blank')
  // داخل یک تابع async (بعد از await fetch) باز می‌کردیم. سافاری روی آیفون
  // بعد از یک عملیات async، دیگر این کلیک را «اقدام مستقیم کاربر» حساب
  // نمی‌کند و اغلب به‌جای باز کردن اپ بله، فقط خودِ سایت ble.ir را باز می‌کند
  // (همونی که کاربر مجبور می‌شد توش «ثبت‌نام» کنه). راه‌حل: لینک را از قبل
  // (همین‌جا، با useEffect) می‌سازیم و دکمه‌ی ورود با بله را یک <a href=...>
  // ساده نگه می‌داریم؛ یعنی کلیک کاربر مستقیماً همون لینک نهایی رو باز می‌کنه،
  // بدون هیچ await ای وسطش — این برای هندآف درست به اپ، هم روی آیفون و هم
  // اندروید، قابل‌اعتمادتره.
  const startLogin = async () => {
    stopPolling()
    clearSavedLogin()
    setError('')
    setStep('loading')
    try {
      const res = await fetch('/api/auth/request-otp', { method: 'POST' })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'خطا در ساخت لینک ورود'); return }
      setToken(data.token)
      setBaleUrl(data.baleUrl)
      setStep('ready')
      try {
        localStorage.setItem(TOKEN_KEY, data.token)
        localStorage.setItem(BALE_URL_KEY, data.baleUrl)
        localStorage.setItem(EXPIRES_KEY, String(Date.now() + 10 * 60 * 1000))
        localStorage.setItem(STEP_KEY, 'ready')
      } catch { /* ignore */ }
      pollTimer.current = setInterval(() => checkLogin(data.token), 2500)
    } catch {
      setError('خطا در اتصال به سرور')
    }
  }

  // نشستِ ذخیره‌شده (قبل از برگشتن از بله) رو، اگه هنوز منقضی نشده، از نو شروع می‌کنه
  const resumeLogin = (savedToken: string, savedBaleUrl: string, wasClicked: boolean) => {
    stopPolling()
    setError('')
    setToken(savedToken)
    setBaleUrl(savedBaleUrl)
    // ✅ فقط اگه واقعاً قبلاً کلیک شده بود (نه صرفِ وجودِ نشست)، اسپینرِ انتظار رو نشون بده
    setClicked(wasClicked)
    setStep('ready')
    checkLogin(savedToken) // چک فوری، بدون معطلی تا دور اول تایمر برسه
    pollTimer.current = setInterval(() => checkLogin(savedToken), 2500)
  }

  const checkLogin = async (t: string) => {
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: t }),
      })
      if (res.status === 202) return // هنوز توی بله شماره‌ش رو به اشتراک نذاشته — صبر می‌کنیم

      stopPolling()
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'خطا'); clearSavedLogin(); return }

      if (data.isNewCustomer) {
        setStep('signup')
        // اینجا هنوز نباید پاک بشه: اگه کاربر درست همینجا (وسطِ نوشتنِ اسم)
        // کامل ببنده و برگرده، باید دوباره مستقیم برسه به همین فرم، نه به
        // دکمه‌ی «ورود با بله». فقط مرحله رو به‌روز می‌کنیم؛ token همون قبلیه.
        try { localStorage.setItem(STEP_KEY, 'signup') } catch { /* ignore */ }
      } else {
        clearSavedLogin()
        // ✅ (۱۴۰۴/۰۹/۲۲) replace نه push: وگرنه /login توی تاریخچه‌ی مرورگر
        // می‌مونه و دکمه‌ی برگشتِ گوشی کاربرِ لاگین‌شده رو دوباره می‌بره روی
        // فرم ورود/ثبت‌نام (با اینکه Session و کوکی کاملاً معتبره).
        router.replace('/')
      }
    } catch {
      // خطای شبکه‌ی موقت — دور بعدیِ تایمر دوباره تلاش می‌کند، همین حالا قطعش نمی‌کنیم
    }
  }

  useEffect(() => {
    let savedToken = '', savedBaleUrl = '', savedExpires = '', savedStep = '', savedClicked = ''
    try {
      savedToken = localStorage.getItem(TOKEN_KEY) || ''
      savedBaleUrl = localStorage.getItem(BALE_URL_KEY) || ''
      savedExpires = localStorage.getItem(EXPIRES_KEY) || ''
      savedStep = localStorage.getItem(STEP_KEY) || ''
      savedClicked = localStorage.getItem(CLICKED_KEY) || ''
    } catch { /* ignore */ }

    const stillValid = savedToken && savedExpires && Number(savedExpires) > Date.now()

    if (stillValid && savedStep === 'signup') {
      // دفعه‌ی قبل دقیقاً تا همینجا (فرم اسم‌ونام‌خانوادگی) پیش رفته بود —
      // شماره‌اش از قبل تأیید شده، نیازی به دوباره رفتن تو بله نیست
      setToken(savedToken)
      setStep('signup')
    } else if (stillValid && savedBaleUrl) {
      // این صفحه قبلاً یک‌بار باز شده بوده (مثلاً کاربر رفته تو بله و برگشته،
      // حتی با بستنِ کاملِ مرورگر) و نشستش هنوز معتبره — همون رو ادامه می‌دیم.
      // اسپینرِ انتظار رو فقط وقتی نشون می‌دیم که واقعاً قبلاً کلیک کرده بوده.
      resumeLogin(savedToken, savedBaleUrl, savedClicked === 'true')
    } else {
      clearSavedLogin() // اگه منقضی شده بود یا ناقص بود، پاکش کن
      startLogin()
    }

    // اگه کاربر از اپ بله برگرده و این تب (بدون Reload کامل) دوباره فعال بشه،
    // یک چکِ فوری بزن — وگرنه تا ۲.۵ ثانیه‌ی بعدیِ تایمر معطل می‌مونه (تایمرها
    // توی تبِ پس‌زمینه‌ی موبایل معمولاً کند/متوقف می‌شن). از localStorage
    // می‌خونیم نه از state، چون این closure فقط یک‌بار (موقع mount) ساخته شده
    // و state همون لحظه‌ی اول رو می‌بینه، نه مقدار به‌روزش رو.
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return
      let t = '', exp = '', st = ''
      try {
        t = localStorage.getItem(TOKEN_KEY) || ''
        exp = localStorage.getItem(EXPIRES_KEY) || ''
        st = localStorage.getItem(STEP_KEY) || ''
      } catch { /* ignore */ }
      if (t && exp && Number(exp) > Date.now() && st === 'ready') checkLogin(t)
    }
    document.addEventListener('visibilitychange', onVisible)

    return () => {
      stopPolling()
      document.removeEventListener('visibilitychange', onVisible)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const completeSignup = async () => {
    if (!firstName.trim() || !lastName.trim()) { setError('نام و نام‌خانوادگی الزامی است'); return }
    setLoading(true); setError('')
    try {
      const res = await fetch('/api/auth/complete-signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, firstName: firstName.trim(), lastName: lastName.trim() }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'خطا'); return }
      clearSavedLogin()
      // ✅ همون دلیل بالا — replace نه push
      router.replace('/')
    } catch {
      setError('خطا در اتصال به سرور')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Head><title>ورود — Blinket</title></Head>
      <div className="login-page">
        <div className="login-card" style={{ maxWidth: 420 }}>
          <img src="/mascot-hero.png" alt="Blinket" className="login-mascot" />
          <div className="login-brand">
            <div className="brand-mark"><img src="/logo-icon.png" alt="" /></div>
            <div className="brand-name">Blinket</div>
          </div>

          {(step === 'loading' || step === 'ready') && (
            <>
              <div className="login-title">ورود با بله</div>
              <div className="login-sub">
                روی دکمه‌ی زیر بزن تا اپ بله باز بشه و توی چت با ربات روی دکمه‌ی
                «اشتراک‌گذاری شماره تماس» بزن. همین که این کار رو بکنی، خودِ این
                صفحه خودکار می‌فهمه و واردت می‌کنه — نیازی نیست برگردی و کدی وارد کنی.
              </div>
              <div className="login-form">
                {error && <div className="modal-error">{error}</div>}

                {step === 'loading' && (
                  <button className="btn-primary" disabled>در حال آماده‌سازی…</button>
                )}
                {step === 'ready' && (
                  <>
                    <a
                      className="btn-primary"
                      href={baleUrl}
                      onClick={() => {
                        setClicked(true)
                        // ✅ کلیکِ واقعی رو جدا ذخیره می‌کنیم تا اگه بدون کلیک
                        // صفحه بسته/مینیمایز بشه، دفعه‌ی بعد اشتباهاً اسپینرِ
                        // انتظار نشون داده نشه (رجوع به کامنتِ بالای فایل)
                        try { localStorage.setItem(CLICKED_KEY, 'true') } catch { /* ignore */ }
                      }}
                      style={{ display: 'block', textAlign: 'center', textDecoration: 'none' }}
                    >
                      ورود با بله 🔵
                    </a>
                    {clicked && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center', fontSize: 13, color: 'var(--text-3)' }}>
                        <span className="spinner-sm" />
                        در انتظار تأیید توی بله…
                      </div>
                    )}
                  </>
                )}
              </div>
            </>
          )}

          {step === 'signup' && (
            <>
              <div className="login-title">خوش اومدی! 👋</div>
              <div className="login-sub">چون اولین باره وارد می‌شی، اسمت رو هم بگو</div>
              <div className="login-form">
                <div className="form-row">
                  <div className="field">
                    <label>نام</label>
                    <input type="text" value={firstName} onChange={e => setFirstName(e.target.value)} />
                  </div>
                  <div className="field">
                    <label>نام‌خانوادگی</label>
                    <input type="text" value={lastName} onChange={e => setLastName(e.target.value)} />
                  </div>
                </div>
                {error && <div className="modal-error">{error}</div>}
                <button className="btn-primary" onClick={completeSignup} disabled={loading}>
                  {loading ? 'در حال ثبت…' : 'شروع خرید'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}

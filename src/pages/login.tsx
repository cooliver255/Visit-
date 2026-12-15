import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import Head from 'next/head'

type Step = 'loading' | 'ready' | 'signup'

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
    setError('')
    setStep('loading')
    try {
      const res = await fetch('/api/auth/request-otp', { method: 'POST' })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'خطا در ساخت لینک ورود'); return }
      setToken(data.token)
      setBaleUrl(data.baleUrl)
      setStep('ready')
      pollTimer.current = setInterval(() => checkLogin(data.token), 2500)
    } catch {
      setError('خطا در اتصال به سرور')
    }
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
      if (!res.ok) { setError(data.error || 'خطا'); return }

      if (data.isNewCustomer) {
        setStep('signup')
      } else {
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
    startLogin()
    return stopPolling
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
                      onClick={() => setClicked(true)}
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

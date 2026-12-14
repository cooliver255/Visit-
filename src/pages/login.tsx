import { useState } from 'react'
import { useRouter } from 'next/router'
import Head from 'next/head'

type Step = 'mobile' | 'otp' | 'signup'

export default function Login() {
  const router = useRouter()
  const [step, setStep] = useState<Step>('mobile')
  const [mobile, setMobile] = useState('')
  const [token, setToken] = useState('')
  const [code, setCode] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [baleUrl, setBaleUrl] = useState('')

  const requestOtp = async () => {
    if (!/^09\d{9}$/.test(mobile.trim())) {
      setError('شماره موبایل معتبر نیست (مثال: 09123456789)'); return
    }
    setLoading(true); setError('')
    try {
      const res = await fetch('/api/auth/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile: mobile.trim() }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'خطا'); return }
      setToken(data.token)
      setBaleUrl(data.baleUrl)
      window.open(data.baleUrl, '_blank')
      setStep('otp')
    } catch {
      setError('خطا در اتصال به سرور')
    } finally {
      setLoading(false)
    }
  }

  const verifyOtp = async () => {
    if (!code.trim()) { setError('کد را وارد کن'); return }
    setLoading(true); setError('')
    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, code: code.trim() }),
      })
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
      setError('خطا در اتصال به سرور')
    } finally {
      setLoading(false)
    }
  }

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

          {step === 'mobile' && (
            <>
              <div className="login-title">ورود با شماره موبایل</div>
              <div className="login-sub">برای ادامه، شماره موبایلت رو وارد کن</div>
              <div className="login-form">
                <div className="field">
                  <label>شماره موبایل</label>
                  <input type="text" value={mobile} style={{ direction: 'ltr', textAlign: 'right' }}
                    onChange={e => setMobile(e.target.value)} placeholder="09xxxxxxxxx" />
                </div>
                {error && <div className="modal-error">{error}</div>}
                <button className="btn-primary" onClick={requestOtp} disabled={loading}>
                  {loading ? 'در حال ارسال…' : 'دریافت کد از طریق بله 🔵'}
                </button>
              </div>
            </>
          )}

          {step === 'otp' && (
            <>
              <div className="login-title">کد را وارد کن</div>
              <div className="login-sub">
                اپ بله باز شد. توی چت با ربات، روی دکمه‌ی «اشتراک‌گذاری شماره تماس» بزن
                تا کدت بیاد (اگه اپ باز نشد،{' '}
                <a href={baleUrl} target="_blank" rel="noreferrer">اینجا رو بزن</a>).
                بعد از گرفتن کد، همین‌جا واردش کن.
              </div>
              <div className="login-form">
                <div className="field">
                  <label>کد ۵ رقمی</label>
                  <input type="text" value={code} style={{ direction: 'ltr', textAlign: 'center', fontSize: 20, letterSpacing: '0.3em' }}
                    onChange={e => setCode(e.target.value.replace(/\D/g, ''))} maxLength={5} placeholder="•••••" />
                </div>
                {error && <div className="modal-error">{error}</div>}
                <button className="btn-primary" onClick={verifyOtp} disabled={loading}>
                  {loading ? 'در حال بررسی…' : 'تایید و ورود'}
                </button>
                <button className="btn-secondary" onClick={() => setStep('mobile')}>تغییر شماره موبایل</button>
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

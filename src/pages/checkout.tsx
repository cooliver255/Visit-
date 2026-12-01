import { useState } from 'react'
import { useRouter } from 'next/router'
import Head from 'next/head'
import { useCart } from '@/lib/cart'

export default function Checkout() {
  const cart = useCart()
  const router = useRouter()
  const [form, setForm] = useState({ firstName: '', lastName: '', mobileNo: '', isMale: true })
  const [deliveryType, setDeliveryType] = useState<0 | 1>(0)
  const [referralCode, setReferralCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [done, setDone] = useState<{
    factorId: number
    discountApplied: boolean
    totalAfterDiscount: number
    referralCode: string
  } | null>(null)

  const handleSubmit = async () => {
    if (!form.firstName.trim() || !form.lastName.trim() || !form.mobileNo.trim()) {
      setError('نام، نام‌خانوادگی و شماره موبایل الزامی است'); return
    }
    if (cart.items.length === 0) { setError('سبد خرید خالی است'); return }

    setLoading(true); setError('')
    try {
      const res = await fetch('/api/erp/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer: form,
          items: cart.items.map(it => ({
            GoodId: 0, // ⚠️ موقتاً صفر — تا اتصال واقعی API، شناسه واقعی کالا نداریم
            GoodCode: it.id,
            Quantity: it.qty,
            UnitPrice: it.price,
          })),
          deliveryType,
          referralCode: referralCode.trim() || undefined,
        }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'خطا در ثبت سفارش'); return }
      setDone({
        factorId: data.factorId,
        discountApplied: Boolean(data.discountApplied),
        totalAfterDiscount: data.totalAfterDiscount,
        referralCode: data.referralCode || '',
      })
      cart.clear()
    } catch {
      setError('خطا در اتصال به سرور')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Head><title>تسویه‌حساب — کاتالوگ محصولات</title></Head>
      <div className="login-page">
        <div className="login-card" style={{ maxWidth: 440 }}>
          <div className="login-brand">
            <div className="brand-mark">🧾</div>
            <div className="brand-name">تسویه‌حساب</div>
          </div>

          {done ? (
            <>
              <div className="login-title">سفارش ثبت شد ✅</div>
              <div className="login-sub">
                شماره فاکتور: {done.factorId}
                {done.discountApplied && (
                  <>
                    <br />
                    تخفیف اعمال شد — مبلغ نهایی: {Math.round(done.totalAfterDiscount).toLocaleString('fa-IR')} تومان
                  </>
                )}
              </div>

              {done.referralCode && (
                <div className="referral-box">
                  <div className="referral-label">این کد رو به دوستانت بده 🎁</div>
                  <div className="referral-code">{done.referralCode}</div>
                  <button className="btn-secondary" onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(done.referralCode)
                      setCopied(true)
                      setTimeout(() => setCopied(false), 2000)
                    } catch { /* کپی خودکار پشتیبانی نشد — کاربر دستی کپی می‌کند */ }
                  }}>
                    {copied ? 'کپی شد ✅' : 'کپی کد'}
                  </button>
                  <div className="referral-hint">
                    هر وقت یکی با این کد خرید کنه، ۱۵٪ تخفیف می‌گیره و یک پورسانت برای تو ثبت می‌شه.
                  </div>
                </div>
              )}

              <button className="btn-primary" onClick={() => router.push('/')} style={{ marginTop: 18 }}>
                بازگشت به فروشگاه
              </button>
            </>
          ) : (
            <>
              <div className="login-title">تکمیل سفارش</div>
              <div className="login-sub">
                {cart.items.length} قلم کالا — جمع کل: {cart.totalPrice.toLocaleString('fa-IR')} تومان
              </div>

              <div className="login-form">
                <div className="form-row">
                  <div className="field">
                    <label>نام</label>
                    <input type="text" value={form.firstName}
                      onChange={e => setForm(f => ({ ...f, firstName: e.target.value }))} />
                  </div>
                  <div className="field">
                    <label>نام‌خانوادگی</label>
                    <input type="text" value={form.lastName}
                      onChange={e => setForm(f => ({ ...f, lastName: e.target.value }))} />
                  </div>
                </div>
                <div className="field">
                  <label>شماره موبایل</label>
                  <input type="text" value={form.mobileNo} style={{ direction: 'ltr', textAlign: 'right' }}
                    onChange={e => setForm(f => ({ ...f, mobileNo: e.target.value }))} placeholder="09xxxxxxxxx" />
                </div>
                <div className="field">
                  <label>نحوه تحویل</label>
                  <select value={deliveryType} onChange={e => setDeliveryType(Number(e.target.value) as 0 | 1)}>
                    <option value={0}>تحویل حضوری</option>
                    <option value={1}>ارسال به آدرس</option>
                  </select>
                </div>
                <div className="field">
                  <label>کد تخفیف (اختیاری)</label>
                  <input type="text" value={referralCode} style={{ direction: 'ltr', textAlign: 'right' }}
                    onChange={e => setReferralCode(e.target.value.toUpperCase())}
                    placeholder="اگر کسی کد تخفیفش رو بهت داده، اینجا وارد کن" />
                </div>

                {error && <div className="modal-error">{error}</div>}

                <button className="btn-primary" onClick={handleSubmit} disabled={loading}>
                  {loading ? 'در حال ثبت سفارش…' : 'ثبت نهایی سفارش'}
                </button>
                <button className="btn-secondary" onClick={() => router.push('/')}>انصراف و بازگشت</button>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  )
}

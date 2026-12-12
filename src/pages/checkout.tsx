import { useEffect, useState } from 'react'
import { useRouter } from 'next/router'
import Head from 'next/head'
import { useCart } from '@/lib/cart'

type Me = { mobile: string; firstName: string; lastName: string }

export default function Checkout() {
  const cart = useCart()
  const router = useRouter()
  const [me, setMe] = useState<Me | null>(null)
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

  // اطلاعات کاربر لاگین‌کرده رو بگیر (دیگه لازم نیست دوباره نام/موبایل بپرسیم)
  useEffect(() => {
    fetch('/api/auth/me').then(async res => {
      if (!res.ok) { router.push('/login'); return }
      setMe(await res.json())
    })
  }, [router])

  const handleSubmit = async () => {
    if (cart.items.length === 0) { setError('سبد خرید خالی است'); return }
    if (!me) { setError('ابتدا وارد شوید'); return }
    setError('')
    setLoading(true)

    try {
      // آیتم‌های سبد را به فرمت ERP تبدیل کن
      // ✅ رفع باگ ۴۰۰ «The request is invalid»: قبلاً همیشه GoodId=0 فرستاده
      // می‌شد (هیچ کالایی واقعاً GoodId=0 ندارد)، در حالی که ERP برای ثبت
      // فاکتور به شناسه‌ی عددی واقعی کالا نیاز دارد. الان همان goodId واقعی
      // که از لیست محصولات ERP آمده فرستاده می‌شود.
      const items = cart.items.map(it => ({
        GoodId: it.goodId ?? 0,
        GoodCode: it.id,        // id همان barcode / GoodCode است
        Quantity: it.qty,
        UnitPrice: it.price,
        DiscountPercent: 0,
      }))

      const res = await fetch('/api/erp/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items,
          deliveryType,
          referralCode: referralCode.trim() || undefined,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'خطا در ثبت سفارش')
        return
      }

      cart.clear()
      setDone({
        factorId: data.factorId,
        discountApplied: data.discountApplied,
        totalAfterDiscount: data.totalAfterDiscount,
        referralCode: data.referralCode ?? '',
      })
    } catch (e: any) {
      setError(e.message || 'خطا در ارتباط با سرور')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Head><title>تسویه‌حساب — Blinket</title></Head>
      <div className="login-page">
        <div className="login-card" style={{ maxWidth: 440 }}>
          <div className="login-brand">
            <div className="brand-mark"><img src="/logo-icon.png" alt="" /></div>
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
                    تخفیف اعمال شد — مبلغ نهایی: {Math.round(done.totalAfterDiscount).toLocaleString('fa-IR')} ریال
                  </>
                )}
              </div>

              {done.referralCode && (
                <div className="referral-box">
                  <img src="/mascot-cool.png" alt="" className="referral-mascot" />
                  <div className="referral-label">این کد رو به دوستانت بده 🎁</div>
                  <div className="referral-code">{done.referralCode}</div>
                  <button className="btn-secondary" onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(done.referralCode)
                      setCopied(true)
                      setTimeout(() => setCopied(false), 2000)
                    } catch { /* کپی خودکار پشتیبانی نشد */ }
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
                {me && <>خریدار: {me.firstName} {me.lastName} ({me.mobile})<br /></>}
                {cart.items.length} قلم کالا — جمع کل: {cart.totalPrice.toLocaleString('fa-IR')} ریال
              </div>

              <div className="login-form">
                <div className="field">
                  <label>نحوه تحویل</label>
                  <select value={deliveryType} onChange={e => setDeliveryType(Number(e.target.value) as 0 | 1)}>
                    <option value={0}>تحویل حضوری</option>
                    <option value={1}>ارسال به آدرس</option>
                  </select>
                </div>

                <div className="referral-explain">
                  🎁 با این خرید یک <b>کد تخفیف</b> می‌گیری که مالِ خودت نیست — باید بدیش به آشناهات.
                  وقتی اون‌ها با این کد خرید کنن، <b>۱۵٪ تخفیف</b> می‌گیرن و یک <b>پورسانت</b> از خریدشون
                  برای تو ثبت می‌شه. اگه خودت از یکی کد گرفتی، همین‌جا واردش کن:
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

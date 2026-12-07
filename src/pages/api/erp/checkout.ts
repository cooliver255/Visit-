import type { NextApiRequest, NextApiResponse } from 'next'
import { addCustomer, addHistFactor, erpConfigured, toShamsiDateString, type ErpFactorDetail } from '@/lib/erpClient'
import {
  validateReferralCode,
  redeemReferralCode,
  getOrCreateReferralCodeForCustomer,
  REFERRAL_DISCOUNT_PERCENT,
  type ValidatedReferral,
} from '@/lib/referral'
import { getSessionFromCookieHeader } from '@/lib/session'

/**
 * نهایی‌کردن سفارش: فاکتور فروش نهایی ثبت می‌کند.
 *
 * ✅ از این به بعد مشتری باید لاگین‌کرده باشد (سیستم ورود با بله) —
 * نام/نام‌خانوادگی/موبایل دیگر از کلاینت گرفته نمی‌شود، از Session امن
 * سمت سرور خوانده می‌شود تا کسی نتواند جای شخص دیگری سفارش ثبت کند.
 *
 * Body:
 * {
 *   items: { GoodId, GoodCode, Quantity, UnitPrice, DiscountPercent? }[],
 *   deliveryType: 0 | 1,   // 0 = تحویل حضوری، 1 = ارسالی
 *   referralCode?: string  // کد معرف/تخفیفِ اختیاری — سیستم همکاری در فروش
 * }
 *
 * ✅ سیستم کد تخفیف/معرف: اگر referralCode معتبر باشد، REFERRAL_DISCOUNT_PERCENT
 * به کل سفارش تخفیف داده می‌شود و بعد از ثبت موفق فاکتور، یک پورسانت برای
 * صاحبِ کد در جدول referral_commissions (Supabase) ثبت می‌شود. واریز پورسانت
 * دستی توسط فروشگاه انجام می‌شود (نگاه کن: src/lib/referral.ts).
 *
 * ✅ طبق تأیید صریح تیم دیتابیس (حژبر)، از AddHistFactor استفاده می‌شود.
 *
 * ⚠️ نکته‌ی هنوز بازمانده: LocationId (نه LocationCode) با ERP_BRANCH_CODE
 * یکی نیست — مقدار واقعی را از ERP_LOCATION_ID می‌خوانیم و باید از حژبر
 * بپرسیم مقدار درستش برای این فروشگاه چیست.
 * ⚠️ IssueDate اکنون شمسی ارسال می‌شود (toShamsiDateString) طبق نمونه‌ی تأییدشده.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).end()

  const me = getSessionFromCookieHeader(req.headers.cookie)
  if (!me) return res.status(401).json({ error: 'ابتدا باید وارد حساب کاربری شوید.' })

  if (!erpConfigured()) {
    return res.status(503).json({ error: 'سرویس سبزافزار هنوز پیکربندی نشده.' })
  }

  const { items, deliveryType, referralCode } = req.body ?? {}

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'سبد خرید خالی است.' })
  }

  // اگر کد معرف وارد شده، قبل از هر کاری اعتبارش را بررسی کن
  let referral: ValidatedReferral | null = null
  if (referralCode && String(referralCode).trim()) {
    try {
      referral = await validateReferralCode(String(referralCode), me.mobile)
    } catch (e: any) {
      return res.status(400).json({ error: e.message || 'کد تخفیف نامعتبر است' })
    }
  }
  const discountPercent = referral ? REFERRAL_DISCOUNT_PERCENT : 0

  try {
    const customerRes = await addCustomer({
      firstName: me.firstName,
      lastName: me.lastName,
      mobileNo: me.mobile,
      isMale: true,
      introducerMobileNo: referral?.ownerMobile,
    })

    const now = new Date()
    const factorDetails: ErpFactorDetail[] = items.map((it: any) => ({
      GoodId: it.GoodId,
      GoodCode: it.GoodCode,
      Quantity: it.Quantity,
      UnitPrice: it.UnitPrice,
      DiscountPercent: discountPercent || (it.DiscountPercent ?? 0),
    }))

    // جمع کل پیش از تخفیف (برای محاسبه‌ی مبلغ تخفیف و پورسانت لازم است)
    const rawTotal = factorDetails.reduce((sum, d) => sum + d.Quantity * d.UnitPrice, 0)
    const totalPrice = factorDetails.reduce(
      (sum, d) => sum + d.Quantity * d.UnitPrice * (1 - (d.DiscountPercent ?? 0) / 100),
      0
    )
    const discountAmount = rawTotal - totalPrice

    // ⚠️ هنوز تأیید نشده LocationId واقعیِ فروشگاه چیست (در نمونه‌ی تست "151" بود،
    // که با ERP_BRANCH_CODE="10" یکی نیست) — فعلاً از ERP_LOCATION_ID می‌خوانیم،
    // این متغیر محیطی جدید را باید به Vercel اضافه کنید (با مقداری که حژبر تأیید می‌کند).
    const locationId = process.env.ERP_LOCATION_ID
    if (!locationId) {
      return res.status(500).json({ error: 'ERP_LOCATION_ID (شناسه‌ی محل) تنظیم نشده.' })
    }

    const factorRes = await addHistFactor({
      DocNo: `WEB-${now.getTime()}`,
      PersonId: customerRes.Id,
      IssueDate: toShamsiDateString(now), // ✅ تاریخ شمسی — تأیید شد که سرور همین فرمت را می‌خواهد
      IssueTime: now.toTimeString().slice(0, 8),
      IssueDateTime: now.toISOString(),
      TotalPrice: totalPrice,
      DiscountAmount: discountAmount, // ✅ قبلاً خالی می‌ماند — حالا طبق نمونه‌ی تأییدشده پر می‌شود
      UserDiscount: 0,
      VAT: 0,
      Toll: 0,
      DeliveryType: deliveryType === 1 ? 1 : 0,
      CreditCardAmount: 0,
      PayAmount: totalPrice,
      LocationId: locationId,
      histFactorDocDetails: factorDetails,
    })

    // از این‌جا به بعد فاکتور قطعاً با موفقیت در ERP ثبت شده — سفارش را
    // دیگر Fail نمی‌کنیم، فقط خطاهای احتمالی سیستم معرف را لاگ می‌کنیم.
    if (referral) {
      try {
        await redeemReferralCode({
          code: referral.code,
          ownerMobile: referral.ownerMobile,
          buyerOrderId: String(factorRes.Id),
          orderTotalBeforeDiscount: rawTotal,
          discountAmount,
        })
      } catch (e) {
        console.error('خطا در ثبت پورسانت معرف (سفارش قبلاً ثبت شده بود):', e)
      }
    }

    let newReferralCode = ''
    try {
      newReferralCode = await getOrCreateReferralCodeForCustomer(
        `${me.firstName} ${me.lastName}`,
        me.mobile
      )
    } catch (e) {
      console.error('خطا در ساخت کد تخفیف جدید برای خریدار:', e)
    }

    return res.status(200).json({
      ok: true,
      customerId: customerRes.Id,
      factorId: factorRes.Id,
      discountApplied: Boolean(referral),
      totalAfterDiscount: totalPrice,
      referralCode: newReferralCode,
    })
  } catch (err: any) {
    return res.status(502).json({ error: err.message || 'خطا در ثبت سفارش' })
  }
}

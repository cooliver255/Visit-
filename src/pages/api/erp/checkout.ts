import type { NextApiRequest, NextApiResponse } from 'next'
import { createClient } from '@supabase/supabase-js'
import { addCustomer, addHistFactor, erpConfigured, getCustomerByMobile, toShamsiDateString, type ErpFactorDetail, type ErpFactorInput } from '@/lib/erpClient'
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
 * ✅ رفع باگ 404: قبلاً هر بار AddCustomer صدا می‌زد و ERP وقتی موبایل
 * تکراری می‌دید 404 برمی‌گرداند. حالا ابتدا erp_person_id از جدول customers
 * در Supabase خوانده می‌شود؛ فقط اگر PersonId نداشت AddCustomer فراخوانی
 * می‌شود و نتیجه در Supabase ذخیره می‌گردد تا دفعه‌ی بعد نیازی به AddCustomer
 * نباشد.
 *
 * Body:
 * {
 *   items: { GoodId?, GoodCode, Quantity, UnitPrice, DiscountPercent? }[],
 *   deliveryType: 0 | 1,   // 0 = تحویل حضوری، 1 = ارسالی
 *   referralCode?: string  // کد معرف/تخفیفِ اختیاری — سیستم همکاری در فروش
 * }
 *
 * ✅ سیستم کد تخفیف/معرف: اگر referralCode معتبر باشد، REFERRAL_DISCOUNT_PERCENT
 * به کل سفارش تخفیف داده می‌شود و بعد از ثبت موفق فاکتور، یک پورسانت برای
 * صاحبِ کد در جدول referral_commissions (Supabase) ثبت می‌شود.
 *
 * ✅ طبق تأیید صریح تیم دیتابیس (حژبر)، از AddHistFactor استفاده می‌شود.
 * ⚠️ IssueDate اکنون شمسی ارسال می‌شود (toShamsiDateString) طبق نمونه‌ی تأییدشده.
 */

function getServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )
}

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
    // ── PersonId مشتری ──────────────────────────────────────────────────────
    // ابتدا از جدول customers در Supabase می‌خوانیم (پر می‌شود موقع اولین لاگین
    // در complete-signup.ts). اگر وجود داشت، دیگر AddCustomer نمی‌زنیم —
    // این همان چیزی است که باگ 404 تکرار AddCustomer را درست می‌کند.
    let personId: number | undefined
    const supabase = getServiceClient()

    // سعی کن erp_person_id از Supabase بخوانیم (اگه ستون وجود نداشت error نمی‌دیم)
    let customerRow: { erp_person_id: number | null } | null = null
    try {
      const { data } = await supabase
        .from('customers')
        .select('erp_person_id')
        .eq('mobile', me.mobile)
        .maybeSingle()
      customerRow = data
    } catch (_) {
      // ستون erp_person_id هنوز اضافه نشده — ادامه می‌دهیم
    }

    if (customerRow?.erp_person_id) {
      // مشتری قبلاً در ERP ثبت شده — PersonId موجود است، نیازی به AddCustomer نیست
      personId = customerRow.erp_person_id
    } else {
      // اولین خرید یا ستون هنوز خالیه — AddCustomer می‌زنیم
      // اگه ERP خطای "مشتری تکراری" داد (404)، سعی می‌کنیم PersonId رو از پاسخ بگیریم
      try {
        const customerRes = await addCustomer({
          firstName: me.firstName,
          lastName: me.lastName,
          mobileNo: me.mobile,
          isMale: true,
          introducerMobileNo: referral?.ownerMobile,
        })
        personId = customerRes.Id
      } catch (customerErr: any) {
        // ✅ (۱۴۰۴/۰۹/۲۷) حل شد: حژبر تأیید کرد وقتی موبایل قبلاً در ERP ثبت
        // شده (AddCustomer رد می‌شود)، باید با LinkjsonEshopCustomerGet
        // (تابع getCustomerByMobile) PersonId واقعی مشتری را گرفت.
        console.warn(
          'AddCustomer برای این موبایل ناموفق بود (احتمالاً قبلاً در ERP ثبت شده)؛ ' +
          'در حال گرفتن PersonId واقعی با CustomerGet:',
          customerErr?.message ?? customerErr
        )
        const existing = await getCustomerByMobile(me.mobile)
        if (existing) {
          personId = existing.Id
        } else {
          console.warn('CustomerGet هم نتوانست مشتری را پیدا کند؛ فاکتور بدون PersonId واقعی ثبت می‌شود.')
          personId = undefined
        }
      }

      // PersonId را در Supabase ذخیره کن تا دفعه‌ی بعد نیازی به AddCustomer نباشد
      if (personId) {
        try {
          await supabase
            .from('customers')
            .update({ erp_person_id: personId })
            .eq('mobile', me.mobile)
        } catch (_) {
          // ذخیره نشد — اشکالی ندارد، فاکتور را ادامه می‌دهیم
        }
      }
    }

    // ── ساخت فاکتور ─────────────────────────────────────────────────────────
    const now = new Date()
    const factorDetails: ErpFactorDetail[] = items.map((it: any) => ({
      // ⚠️ عمداً GoodId نمی‌فرستیم — نمونه‌ی موفق Postman حژبر برای
      // AddHistFactor این فیلد را توی آیتم‌ها اصلاً ندارد؛ فرستادنش باعث
      // خطای عمومی 400 (deserialize ناموفق سمت سرور) می‌شد.
      GoodCode: it.GoodCode,
      Quantity: it.Quantity,
      UnitPrice: it.UnitPrice,
      DiscountPercent: discountPercent || (it.DiscountPercent ?? 0),
      // 🧪 تست موقت (۱۴۰۴/۰۹/۲۲): حژبر تأیید کرد نه پالیسی‌ای در کاره و نه
      // تفاوتی بین localhost و production — پس این فیلدها دقیقاً مثل نمونه‌ی
      // موفق Postman‌اش اضافه شدند تا ببینیم «اختیاری» بودنشون توی تایپ‌اسکریپت
      // واقعاً سمت سرور هم اختیاریه یا نه. اگه این تست جواب نداد، این سه خط
      // (VATPercent/TollPercent/Comment) رو بردار.
      VATPercent: 0,
      TollPercent: 0,
      Comment: 'Comment',
    }))

    // جمع کل پیش از تخفیف (برای محاسبه‌ی مبلغ تخفیف و پورسانت لازم است)
    const rawTotal = factorDetails.reduce((sum, d) => sum + d.Quantity * d.UnitPrice, 0)
    const totalPrice = factorDetails.reduce(
      (sum, d) => sum + d.Quantity * d.UnitPrice * (1 - (d.DiscountPercent ?? 0) / 100),
      0
    )
    const discountAmount = rawTotal - totalPrice

    // ✅ (۱۴۰۴/۰۹/۲۲) حژبر رسماً تأیید کرد LocationId صحیح همین فروشگاه "7" است
    // (نه "151" که قبلاً اشتباهی گذاشته بودیم). این مقدار محیطی را در Vercel
    // (Settings → Environment Variables) باید به "7" تغییر بدی.
    const locationId = process.env.ERP_LOCATION_ID
    if (!locationId) {
      return res.status(500).json({ error: 'ERP_LOCATION_ID (شناسه‌ی محل) تنظیم نشده.' })
    }

    // ⚠️ DocNo باید یک رشته‌ی کاملاً عددی باشد، نه چیزی مثل "WEB-<timestamp>".
    // نمونه‌ی موفق Postman حژبر مقدار "25" را فرستاده بود (فقط رقم). اگر فیلد
    // DocNo سمت سرور از نوع عددی (int/long) باشد، رشته‌ای که حرف دارد
    // ("WEB-...") اصلاً قابل تبدیل نیست و همین باعث خطای عمومی حین
    // deserialize می‌شود (قبل از رسیدن به دیتابیس — دقیقاً همان چیزی که
    // حژبر گفت). همچنین از timestamp کامل میلی‌ثانیه (۱۳ رقمی) استفاده
    // نمی‌کنیم چون از سقف int32 (حدود ۲٫۱ میلیارد) رد می‌شود؛ ثانیه‌های
    // epoch (۱۰ رقمی، الان حدود ۱٫۷۶ میلیارد) داخل همین سقف جا می‌شود.
    const docNo = String(Math.floor(now.getTime() / 1000))

    // personId یا از Supabase (خرید قبلی)، یا از AddCustomer (مشتری جدید)،
    // یا از CustomerGet (مشتری قدیمی) می‌آید. اگه هیچ‌کدوم جواب ندادن،
    // پایین‌تر به‌جاش فقط MobileNo فرستاده می‌شه (طبق پیام حژبر).
    if (!personId) {
      console.warn('⚠️ personId واقعی نداریم (AddCustomer و CustomerGet هر دو ناموفق بودند) — فقط MobileNo فرستاده می‌شود.')
    }
    // 🧪 تست موقت (۱۴۰۴/۰۹/۲۷، دور دوم): دفعه‌ی قبل چون PersonId (فال‌بک
    // تستی) هم‌زمان با MobileNo فرستاده شد، نتونستیم بفهمیم سرور واقعاً به
    // MobileNo نگاه می‌کنه یا نه. این بار وقتی personId واقعی نداریم،
    // PersonId رو اصلاً نمی‌فرستیم و فقط MobileNo رو می‌فرستیم — طبق حرف
    // حژبر، سرور باید خودش مشتری رو با موبایل پیدا کنه، یا اگه موبایل تعریف
    // نشده بود یه پیام مشخص بده (نه خطای عمومیِ قبلی).
    const histFactorPayload: ErpFactorInput & { LocationId: string } = {
      DocNo: docNo,
      IssueDate: toShamsiDateString(now), // ✅ تاریخ شمسی — تأیید شد که سرور همین فرمت را می‌خواهد
      IssueTime: now.toTimeString().slice(0, 8),
      IssueDateTime: now.toISOString(),
      // 🧪 تست موقت (۱۴۰۴/۰۹/۲۲): همون دلیل بالا — سطح بالا هم Comment رو
      // دقیقاً مثل نمونه‌ی موفق حژبر اضافه کردیم.
      Comment: 'Comment',
      TotalPrice: totalPrice,
      DiscountAmount: discountAmount,
      UserDiscount: 0,
      VAT: 0,
      Toll: 0,
      // ⚠️ عمداً DeliveryType نمی‌فرستیم — نمونه‌ی موفق Postman حژبر این
      // فیلد را اصلاً ندارد؛ فرستادنش باعث خطای عمومی 400 می‌شد. وقتی حژبر
      // تأیید کرد نوع تحویل چطور باید فرستاده بشه (اگه اصلاً لازم باشه)،
      // اینجا برمی‌گردونیمش.
      CreditCardAmount: 0,
      PayAmount: totalPrice,
      LocationId: locationId,
      histFactorDocDetails: factorDetails,
    }

    if (personId) {
      // PersonId واقعی داریم (از Supabase یا AddCustomer) — همیشه همینو بفرست
      histFactorPayload.PersonId = personId
    } else {
      // 🧪 تست دور دوم طبق پیام حژبر: PersonId رو اصلاً نمی‌فرستیم، فقط
      // MobileNo — تا ببینیم سرور خودش مشتری رو با موبایل پیدا می‌کنه یا
      // پیام مشخصی درباره‌ی «موبایل تعریف‌نشده» می‌ده.
      histFactorPayload.MobileNo = me.mobile
    }

    // 🧪 لاگ موقت (۱۴۰۴/۰۹/۲۲): چون پنج فرضیه‌ی قبلی (و فیلدهای اختیاری) رد
    // شدند و محیط (پالیسی/localhost-production) هم مشکلی ندارد، قدم بعدی
    // اینه که عین همین JSON دقیقی که الان فرستاده می‌شه رو از Vercel Logs
    // کپی کنیم و بدیم دست حژبر تا خودش مستقیم توی Postman روی production
    // پیستش کنه و تست کنه — تا کاملاً مطمئن بشیم مشکل از payload ماست یا
    // چیز دیگه (Authorization، Content-Type، یا خودِ سرور).
    console.error('AddHistFactor outgoing payload:', JSON.stringify(histFactorPayload))

    const factorRes = await addHistFactor(histFactorPayload)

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
      customerId: personId,
      factorId: factorRes.Id,
      discountApplied: Boolean(referral),
      totalAfterDiscount: totalPrice,
      referralCode: newReferralCode,
    })
  } catch (err: any) {
    return res.status(502).json({ error: err.message || 'خطا در ثبت سفارش' })
  }
}

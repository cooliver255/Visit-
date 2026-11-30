import type { NextApiRequest, NextApiResponse } from 'next'
import { addCustomer, addHistFactor, erpConfigured, type ErpFactorDetail } from '@/lib/erpClient'

/**
 * نهایی‌کردن سفارش: در صورت نیاز مشتری جدید ثبت می‌کند، سپس فاکتور فروش نهایی ثبت می‌کند.
 *
 * Body:
 * {
 *   customer: { firstName, lastName, mobileNo, email?, isMale, nationalCode? },
 *   items: { GoodId, GoodCode, Quantity, UnitPrice, DiscountPercent? }[],
 *   deliveryType: 0 | 1   // 0 = تحویل حضوری، 1 = ارسالی
 * }
 *
 * ✅ طبق تأیید صریح تیم دیتابیس (حژبر)، از AddHistFactor استفاده می‌شود
 * (نه AddFactor) — هر سفارش مستقیماً به‌عنوان فاکتور فروش نهایی ثبت می‌شود.
 *
 * ⚠️ نکته‌ی هنوز بازمانده: این کد فرض می‌کند LocationCode مورد نیاز
 * AddHistFactor همان کد محلی است که برای branchCode استفاده می‌شود
 * (ERP_BRANCH_CODE). اگر این دو مقدار جدا باشند، باید env var جداگانه
 * (مثلاً ERP_LOCATION_CODE) اضافه شود — این را از تیم دیتابیس بپرس.
 *
 * ⚠️ نکته‌ی باز دیگر: این‌که مشتری «جدید» است یا نه هنوز روشن نیست
 * (آیا باید قبلش جستجو کنیم، یا AddCustomer خودش رکورد تکراری نمی‌سازد؟) —
 * فعلاً این کد همیشه AddCustomer را صدا می‌زند؛ باید با پاسخ تیم اصلاح شود.
 *
 * ⚠️ هنوز با سرور واقعی تست نشده (پورت هنوز توسط IT باز نشده).
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).end()

  if (!erpConfigured()) {
    return res.status(503).json({ error: 'سرویس سبزافزار هنوز پیکربندی نشده.' })
  }

  const { customer, items, deliveryType } = req.body ?? {}

  if (!customer?.firstName || !customer?.lastName || !customer?.mobileNo) {
    return res.status(400).json({ error: 'اطلاعات مشتری ناقص است (نام، نام‌خانوادگی، شماره موبایل الزامی است).' })
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'سبد خرید خالی است.' })
  }

  try {
    const customerRes = await addCustomer({
      firstName: customer.firstName,
      lastName: customer.lastName,
      mobileNo: customer.mobileNo,
      email: customer.email,
      isMale: Boolean(customer.isMale),
      nationalCode: customer.nationalCode,
    })

    const now = new Date()
    const factorDetails: ErpFactorDetail[] = items.map((it: any) => ({
      GoodId: it.GoodId,
      GoodCode: it.GoodCode,
      Quantity: it.Quantity,
      UnitPrice: it.UnitPrice,
      DiscountPercent: it.DiscountPercent ?? 0,
    }))

    const totalPrice = factorDetails.reduce((sum, d) => sum + d.Quantity * d.UnitPrice, 0)

    const locationCode = process.env.ERP_BRANCH_CODE // فرض: همان کد محل — نیاز به تأیید تیم
    if (!locationCode) {
      return res.status(500).json({ error: 'ERP_BRANCH_CODE (کد محل) تنظیم نشده.' })
    }

    const factorRes = await addHistFactor({
      DocNo: `WEB-${now.getTime()}`,
      PersonId: customerRes.Id,
      IssueDate: now.toISOString().slice(0, 10),
      IssueTime: now.toTimeString().slice(0, 8),
      IssueDateTime: now.toISOString(),
      TotalPrice: totalPrice,
      DeliveryType: deliveryType === 1 ? 1 : 0,
      PayAmount: totalPrice,
      LocationCode: locationCode,
      factorTransDetails: factorDetails,
    })

    return res.status(200).json({ ok: true, customerId: customerRes.Id, factorId: factorRes.Id })
  } catch (err: any) {
    return res.status(502).json({ error: err.message || 'خطا در ثبت سفارش' })
  }
}

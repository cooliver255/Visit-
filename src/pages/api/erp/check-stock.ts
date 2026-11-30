import type { NextApiRequest, NextApiResponse } from 'next'
import { checkStock, erpConfigured } from '@/lib/erpClient'

/**
 * قبل از نهایی‌کردن سفارش، موجودی واقعی اقلام سبد خرید رو از سبزافزار چک می‌کنه.
 * Body: { items: { barcode: string, qty: number }[] }
 *
 * ⚠️ هنوز با سرور واقعی تست نشده.
 */
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).end()

  if (!erpConfigured()) {
    return res.status(503).json({ error: 'سرویس سبزافزار هنوز پیکربندی نشده.' })
  }

  const branchCode = process.env.ERP_BRANCH_CODE
  if (!branchCode) return res.status(500).json({ error: 'ERP_BRANCH_CODE تنظیم نشده.' })

  const { items } = req.body ?? {}
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'لیست اقلام نامعتبر است.' })
  }

  try {
    const result = await checkStock(branchCode, items)
    return res.status(200).json({ stock: result })
  } catch (err: any) {
    return res.status(502).json({ error: err.message || 'خطا در ارتباط با سرویس سبزافزار' })
  }
}

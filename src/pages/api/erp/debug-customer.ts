/**
 * فقط برای دیباگ — بعد از حل مشکل حذف کن
 * GET /api/erp/debug-customer
 * پاسخ کامل AddCustomer رو نشون می‌ده
 */
import type { NextApiRequest, NextApiResponse } from 'next'
import { getSessionFromCookieHeader } from '@/lib/session'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const me = getSessionFromCookieHeader(req.headers.cookie)
  if (!me) return res.status(401).json({ error: 'login required' })

  const baseUrl = (process.env.ERP_BASE_URL ?? '').replace(/\/+$/, '')
  const username = process.env.ERP_USERNAME ?? ''
  const password = process.env.ERP_PASSWORD ?? ''

  // گرفتن توکن
  let token = ''
  try {
    const tokenRes = await fetch(`${baseUrl}/TOKEN`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'password', username, password }).toString(),
    })
    const tokenData = await tokenRes.json()
    token = tokenData.access_token ?? tokenData.token ?? ''
  } catch (e: any) {
    return res.status(500).json({ step: 'TOKEN_FAILED', error: e.message })
  }

  // صدا زدن AddCustomer
  const qs = new URLSearchParams({
    firstName: me.firstName,
    lastName: me.lastName,
    mobileNo: me.mobile,
    isMale: 'true',
  })

  const customerRes = await fetch(`${baseUrl}/api/linkJSONEShopAddCustomer?${qs.toString()}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  })

  const statusCode = customerRes.status
  let body: any
  const rawText = await customerRes.text()
  try { body = JSON.parse(rawText) } catch { body = rawText }

  return res.status(200).json({
    erpStatus: statusCode,
    erpBody: body,
    rawText: rawText.slice(0, 500),
  })
}

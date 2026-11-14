import type { NextApiRequest, NextApiResponse } from 'next'
import { jwtVerify } from 'jose'
import { createClient } from '@supabase/supabase-js'

const encoder = new TextEncoder()

// service_role client — فقط server-side، هرگز به browser نفرست
function getServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).end()

  // ── تأیید هویت ──
  const token = req.cookies['admin_token']
  if (!token) return res.status(401).json({ error: 'Unauthorized' })

  try {
    await jwtVerify(token, encoder.encode(process.env.JWT_SECRET!))
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session' })
  }

  // ── اعتبارسنجی بدنه درخواست ──
  const { id, qty } = req.body ?? {}
  if (typeof id !== 'string' || typeof qty !== 'number' || qty < 0 || !Number.isInteger(qty)) {
    return res.status(400).json({ error: 'Invalid payload' })
  }

  // ── نوشتن به Supabase ──
  const sb = getServiceClient()
  const { error } = await sb
    .from('products')
    .update({ qty })
    .eq('id', id)

  if (error) return res.status(500).json({ error: error.message })
  return res.status(200).json({ ok: true })
}

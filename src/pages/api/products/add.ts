import type { NextApiRequest, NextApiResponse } from 'next'
import { jwtVerify } from 'jose'
import { createClient } from '@supabase/supabase-js'

const encoder = new TextEncoder()

function getServiceClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  )
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).end()

  const token = req.cookies['admin_token']
  if (!token) return res.status(401).json({ error: 'Unauthorized' })

  try {
    await jwtVerify(token, encoder.encode(process.env.JWT_SECRET!))
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session' })
  }

  const { name, cat, subcat, description, qty } = req.body ?? {}
  if (!name || !cat) return res.status(400).json({ error: 'Missing fields' })

  const id = 'p' + Date.now()
  const sb = getServiceClient()
  const { data, error } = await sb
    .from('products')
    .insert({ id, name, cat, subcat: subcat || '', description: description || '—', qty: qty ?? 0 })
    .select()
    .single()

  if (error) return res.status(500).json({ error: error.message })
  return res.status(200).json({ product: data })
}

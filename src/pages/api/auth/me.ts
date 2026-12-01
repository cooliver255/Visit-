import type { NextApiRequest, NextApiResponse } from 'next'
import { getSessionFromCookieHeader } from '@/lib/session'

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const session = getSessionFromCookieHeader(req.headers.cookie)
  if (!session) return res.status(401).json({ error: 'وارد نشده‌اید' })
  return res.status(200).json(session)
}

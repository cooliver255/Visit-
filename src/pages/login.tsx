import { useState, useRef, useEffect } from 'react'
import Head from 'next/head'
import { useRouter } from 'next/router'

export default function LoginPage() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPass, setShowPass] = useState(false)
  const userRef = useRef<HTMLInputElement>(null)
  const router = useRouter()

  useEffect(() => {
    userRef.current?.focus()
    // اگر قبلاً ادمین بود، redirect
    fetch('/api/auth/me').then(r => r.json()).then(d => {
      if (d.role === 'admin') router.replace('/')
    })
  }, [router])

  const handleLogin = async () => {
    if (!username || !password) { setError('لطفاً همه فیلدها را پر کنید'); return }
    setLoading(true); setError('')
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data.error || 'خطای ورود'); return }
      router.push('/')
    } catch {
      setError('خطا در اتصال به سرور')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <Head>
        <title>ورود ادمین — کاتالوگ محصولات</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="robots" content="noindex" />
      </Head>

      <div className="login-page">
        <div className="login-card">
          <div className="login-brand">
            <div className="brand-mark">🛒</div>
            <span className="brand-name">کاتالوگ محصولات</span>
          </div>
          <div className="login-title">ورود ادمین</div>
          <p className="login-sub">با اطلاعات ادمین وارد شوید تا بتوانید موجودی را تغییر دهید.</p>

          <div className="login-form">
            <div className="field">
              <label>نام کاربری</label>
              <input
                ref={userRef}
                type="text"
                value={username}
                onChange={e => setUsername(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleLogin()}
                placeholder="admin"
                autoComplete="username"
                autoCapitalize="none"
              />
            </div>
            <div className="field">
              <label>رمز عبور</label>
              <div style={{ position: 'relative' }}>
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleLogin()}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  style={{ paddingLeft: '44px' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPass(s => !s)}
                  style={{
                    position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)',
                    border: 'none', background: 'none', cursor: 'pointer',
                    color: 'var(--text-3)', fontSize: '16px', padding: '4px',
                  }}
                  aria-label={showPass ? 'مخفی کردن رمز' : 'نمایش رمز'}
                >
                  {showPass ? '🙈' : '👁'}
                </button>
              </div>
            </div>

            {error && (
              <div style={{
                padding: '10px 14px', borderRadius: 'var(--r-card)',
                background: 'var(--danger-bg)', color: 'var(--danger)',
                fontSize: '13.5px', fontWeight: 550,
              }}>
                {error}
              </div>
            )}

            <button className="btn-primary" onClick={handleLogin} disabled={loading}
              style={{ marginTop: '4px' }}>
              {loading ? 'در حال ورود…' : 'ورود به سیستم'}
            </button>

            <a href="/" style={{
              display: 'block', textAlign: 'center', marginTop: '4px',
              fontSize: '13.5px', color: 'var(--text-3)', textDecoration: 'none',
            }}>
              ← بازگشت به کاتالوگ
            </a>
          </div>
        </div>
      </div>
    </>
  )
}

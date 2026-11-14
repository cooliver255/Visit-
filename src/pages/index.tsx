import { useEffect, useState, useRef, useCallback } from 'react'
import Head from 'next/head'
import { supabase, CATS, type Product } from '@/lib/supabase'

type Role = 'loading' | 'visitor' | 'admin'
type SyncState = 'ok' | 'pending' | 'offline'

function stockStatus(qty: number) { return qty === 0 ? 'out' : qty <= 3 ? 'low' : 'in' }
function stockLabel(qty: number)  { return qty === 0 ? 'ناموجود' : qty <= 3 ? 'رو به اتمام' : 'موجود' }
function badgeClass(st: string)   { return st === 'out' ? 'badge-out' : st === 'low' ? 'badge-low' : 'badge-in' }
function qtyClass(st: string)     { return st === 'out' ? 'qty-out' : st === 'low' ? 'qty-low' : '' }

// ─── CAT_ORDER keeps sidebar sorted ───────────────────
const CAT_ORDER = Object.keys(CATS)

export default function Home() {
  const [role, setRole]           = useState<Role>('loading')
  const [products, setProducts]   = useState<Product[]>([])
  const [activeCat, setActiveCat] = useState('all')
  const [sync, setSync]           = useState<SyncState>('ok')
  const [dbReady, setDbReady]     = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQ, setSearchQ]     = useState('')
  const [addOpen, setAddOpen]     = useState(false)
  const [addForm, setAddForm]     = useState({ name: '', cat: 'dairy', subcat: 'milk', description: '', qty: 0 })
  const [addError, setAddError]   = useState('')
  const [addLoading, setAddLoading] = useState(false)
  const [toast, setToast]         = useState('')
  const [toastVis, setToastVis]   = useState(false)
  // login modal
  const [loginOpen, setLoginOpen] = useState(false)
  const [loginUser, setLoginUser] = useState('')
  const [loginPass, setLoginPass] = useState('')
  const [loginErr, setLoginErr]   = useState('')
  const [loginLoading, setLoginLoading] = useState(false)
  const [showPass, setShowPass]   = useState(false)

  const toastTimer  = useRef<ReturnType<typeof setTimeout>>()
  const searchRef   = useRef<HTMLInputElement>(null)
  const addNameRef  = useRef<HTMLInputElement>(null)
  const loginUserRef= useRef<HTMLInputElement>(null)

  // ── Check session ──
  useEffect(() => {
    fetch('/api/auth/me').then(r => r.json())
      .then(d => setRole(d.role === 'admin' ? 'admin' : 'visitor'))
      .catch(() => setRole('visitor'))
  }, [])

  // ── Supabase realtime ──
  useEffect(() => {
    supabase.from('products').select('*').order('cat').then(({ data }) => {
      if (data) { setProducts(data); setDbReady(true) }
    })
    const ch = supabase.channel('products-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, pl => {
        if (pl.eventType === 'UPDATE')
          setProducts(prev => prev.map(p => p.id === (pl.new as Product).id ? { ...p, ...(pl.new as Product) } : p))
        else if (pl.eventType === 'INSERT')
          setProducts(prev => [...prev, pl.new as Product])
        else if (pl.eventType === 'DELETE')
          setProducts(prev => prev.filter(p => p.id !== (pl.old as Product).id))
      }).subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [])

  // ── Scroll ──
  useEffect(() => {
    const nav = document.getElementById('main-nav')
    const h = () => nav?.classList.toggle('scrolled', window.scrollY > 8)
    window.addEventListener('scroll', h, { passive: true })
    return () => window.removeEventListener('scroll', h)
  }, [])

  // ── Keyboard ──
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setSearchOpen(false); setAddOpen(false); setLoginOpen(false) }
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); setSearchOpen(true) }
    }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [])

  useEffect(() => {
    document.body.style.overflow = (searchOpen || addOpen || loginOpen) ? 'hidden' : ''
    if (searchOpen)  setTimeout(() => searchRef.current?.focus(), 60)
    if (addOpen)     setTimeout(() => addNameRef.current?.focus(), 60)
    if (loginOpen)   setTimeout(() => loginUserRef.current?.focus(), 60)
  }, [searchOpen, addOpen, loginOpen])

  // ── Toast ──
  const showToast = useCallback((msg: string) => {
    setToast(msg); setToastVis(true)
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToastVis(false), 2800)
  }, [])

  // ── Login ──
  const handleLogin = useCallback(async () => {
    if (!loginUser || !loginPass) { setLoginErr('لطفاً همه فیلدها را پر کنید'); return }
    setLoginLoading(true); setLoginErr('')
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: loginUser, password: loginPass }),
      })
      const data = await res.json()
      if (!res.ok) { setLoginErr(data.error || 'خطای ورود'); return }
      setRole('admin')
      setLoginOpen(false)
      setLoginUser(''); setLoginPass('')
      showToast('خوش آمدید، ادمین 👋')
    } catch { setLoginErr('خطا در اتصال') }
    finally { setLoginLoading(false) }
  }, [loginUser, loginPass, showToast])

  // ── Logout ──
  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' })
    setRole('visitor')
    showToast('از حساب ادمین خارج شدید')
  }, [showToast])

  // ── Change qty ──
  const changeQty = useCallback(async (id: string, delta: number) => {
    const p = products.find(x => x.id === id)
    if (!p) return
    const newQty = Math.max(0, p.qty + delta)
    if (newQty === p.qty) return
    setProducts(prev => prev.map(x => x.id === id ? { ...x, qty: newQty } : x))
    showToast(delta > 0 ? `+${delta} به «${p.name}» اضافه شد` : `−${Math.abs(delta)} از «${p.name}» کم شد`)
    setSync('pending')
    try {
      const res = await fetch('/api/products/update', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, qty: newQty }),
      })
      if (!res.ok) throw new Error()
      setSync('ok')
    } catch {
      setProducts(prev => prev.map(x => x.id === id ? { ...x, qty: p.qty } : x))
      setSync('offline')
      showToast('خطا — تغییر برگشت')
    }
  }, [products, showToast])

  // ── Add product ──
  const handleAdd = useCallback(async () => {
    if (!addForm.name.trim()) { setAddError('نام کالا را وارد کنید'); return }
    setAddLoading(true); setAddError('')
    try {
      const res = await fetch('/api/products/add', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...addForm, qty: Number(addForm.qty) || 0 }),
      })
      const data = await res.json()
      if (!res.ok) { setAddError(data.error || 'خطا'); return }
      setAddOpen(false)
      setAddForm({ name: '', cat: 'dairy', subcat: 'milk', description: '', qty: 0 })
      showToast(`«${addForm.name}» به لیست اضافه شد`)
    } catch { setAddError('خطا در اتصال') }
    finally { setAddLoading(false) }
  }, [addForm, showToast])

  // ── Derived ──
  const isAdmin   = role === 'admin'
  const syncLabel = sync === 'ok' ? 'همگام‌سازی شد' : sync === 'pending' ? 'در حال ذخیره…' : 'قطع اتصال'
  const syncDot   = sync === 'ok' ? 'var(--live)' : sync === 'pending' ? 'var(--warn)' : 'var(--danger)'

  const displayProducts = activeCat === 'all' ? products : products.filter(p => p.cat === activeCat)

  // Group by cat (sorted) → subcat
  const catList = activeCat === 'all'
    ? CAT_ORDER.filter(c => products.some(p => p.cat === c))
    : [activeCat]

  const searchHits = searchQ.length < 1 ? products.slice(0, 12)
    : products.filter(p => p.name.includes(searchQ) || p.description.includes(searchQ)
        || (CATS[p.cat]?.label || '').includes(searchQ)
        || (CATS[p.cat]?.subcats[p.subcat] || '').includes(searchQ))

  const subcatsForAddCat = CATS[addForm.cat]?.subcats || {}

  return (
    <>
      <Head>
        <title>کاتالوگ محصولات</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🛒</text></svg>" />
      </Head>

      {/* ── Loading ── */}
      {!dbReady && (
        <div className="loading-screen"><div className="spinner" /><div className="loading-text">در حال بارگذاری…</div></div>
      )}

      {/* ── Toast ── */}
      <div className={`toast${toastVis ? ' show' : ''}`}>{toast}</div>

      {/* ── Search overlay ── */}
      {searchOpen && (
        <div className="search-overlay open visible" onClick={e => { if (e.target === e.currentTarget) setSearchOpen(false) }}>
          <div className="search-box-wrap">
            <div className="search-input-wrap">
              <svg className="search-icon-pos" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
              <input ref={searchRef} type="search" className="search-input" placeholder="جستجوی کالا…"
                value={searchQ} onChange={e => setSearchQ(e.target.value)} />
              <span className="search-esc">ESC</span>
            </div>
            {searchHits.length > 0 && (
              <div className="search-results">
                {searchHits.map(p => {
                  const st = stockStatus(p.qty)
                  const ci = CATS[p.cat] || { icon: '📦', label: p.cat, subcats: {} }
                  return (
                    <div key={p.id} className="s-item">
                      <span className="s-icon">{ci.icon}</span>
                      <div>
                        <div className="s-name">{p.name}</div>
                        <div className="s-cat">{ci.label} · {ci.subcats[p.subcat] || p.subcat}</div>
                      </div>
                      <span className={`stock-badge ${badgeClass(st)} s-badge`}>{stockLabel(p.qty)}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Login Modal ── */}
      {loginOpen && (
        <div className="modal-bg open visible" onClick={e => { if (e.target === e.currentTarget) setLoginOpen(false) }}>
          <div className="modal" style={{ maxWidth: 360 }}>
            <div className="modal-top">
              <div>
                <div className="modal-title">ورود ادمین</div>
                <div style={{ fontSize: 13, color: 'var(--text-3)', marginTop: 4 }}>فقط ادمین می‌تواند موجودی را تغییر دهد</div>
              </div>
              <button className="modal-close" onClick={() => setLoginOpen(false)}>✕</button>
            </div>
            <div className="form-grid">
              <div className="field">
                <label>نام کاربری</label>
                <input ref={loginUserRef} type="text" value={loginUser}
                  onChange={e => setLoginUser(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleLogin()}
                  placeholder="admin" autoComplete="username" />
              </div>
              <div className="field">
                <label>رمز عبور</label>
                <div style={{ position: 'relative' }}>
                  <input type={showPass ? 'text' : 'password'} value={loginPass}
                    onChange={e => setLoginPass(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleLogin()}
                    placeholder="••••••••" autoComplete="current-password"
                    style={{ paddingLeft: 44 }} />
                  <button type="button" onClick={() => setShowPass(s => !s)}
                    style={{ position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',border:'none',background:'none',cursor:'pointer',color:'var(--text-3)',fontSize:16,padding:4 }}>
                    {showPass ? '🙈' : '👁'}
                  </button>
                </div>
              </div>
              {loginErr && (
                <div style={{ padding:'10px 14px',borderRadius:'var(--r-card)',background:'var(--danger-bg)',color:'var(--danger)',fontSize:13.5,fontWeight:550 }}>
                  {loginErr}
                </div>
              )}
              <div className="modal-actions">
                <button className="btn-secondary" onClick={() => setLoginOpen(false)}>انصراف</button>
                <button className="btn-primary" onClick={handleLogin} disabled={loginLoading} style={{ flex: 1 }}>
                  {loginLoading ? 'در حال ورود…' : 'ورود به سیستم'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Add Product Modal ── */}
      {isAdmin && addOpen && (
        <div className="modal-bg open visible" onClick={e => { if (e.target === e.currentTarget) setAddOpen(false) }}>
          <div className="modal">
            <div className="modal-top">
              <div className="modal-title">افزودن کالای جدید</div>
              <button className="modal-close" onClick={() => setAddOpen(false)}>✕</button>
            </div>
            <div className="form-grid">
              <div className="form-row">
                <div className="field">
                  <label>نام کالا</label>
                  <input ref={addNameRef} type="text" value={addForm.name}
                    onChange={e => setAddForm(f => ({ ...f, name: e.target.value }))}
                    onKeyDown={e => e.key === 'Enter' && handleAdd()}
                    placeholder="نام کالا را وارد کنید" />
                </div>
                <div className="field">
                  <label>موجودی اولیه</label>
                  <input type="number" min={0} value={addForm.qty}
                    onChange={e => setAddForm(f => ({ ...f, qty: Number(e.target.value) }))}
                    style={{ direction: 'ltr', textAlign: 'center' }} />
                </div>
              </div>
              <div className="form-row">
                <div className="field">
                  <label>دسته‌بندی اصلی</label>
                  <select value={addForm.cat} onChange={e => {
                    const c = e.target.value
                    const firstSub = Object.keys(CATS[c]?.subcats || {})[0] || ''
                    setAddForm(f => ({ ...f, cat: c, subcat: firstSub }))
                  }}>
                    {CAT_ORDER.map(k => (
                      <option key={k} value={k}>{CATS[k].icon} {CATS[k].label}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>زیر دسته‌بندی</label>
                  <select value={addForm.subcat} onChange={e => setAddForm(f => ({ ...f, subcat: e.target.value }))}>
                    {Object.entries(subcatsForAddCat).map(([k, v]) => (
                      <option key={k} value={k}>{v as string}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field">
                <label>توضیح کوتاه</label>
                <input type="text" value={addForm.description}
                  onChange={e => setAddForm(f => ({ ...f, description: e.target.value }))}
                  placeholder="مثلاً: بسته‌بندی ۵۰۰ گرمی" />
              </div>
              {addError && <div className="modal-error">{addError}</div>}
              <div className="modal-actions">
                <button className="btn-secondary" onClick={() => setAddOpen(false)}>انصراف</button>
                <button className="btn-primary" onClick={handleAdd} disabled={addLoading}>
                  {addLoading ? 'در حال ذخیره…' : 'افزودن به لیست'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ══════════════ NAV ══════════════ */}
      <header className="nav" id="main-nav">
        <div className="nav-inner">
          <a href="/" className="nav-brand">
            <div className="brand-mark">🛒</div>
            <span className="brand-name">کاتالوگ محصولات</span>
          </a>
          <div className="nav-links">
            {role !== 'loading' && (
              <span className={`role-chip ${isAdmin ? 'admin' : 'visitor'}`}>
                {isAdmin ? '👤 ادمین' : '👁 بازدیدکننده'}
              </span>
            )}
            {isAdmin && (
              <>
                <div className={`sync-pill nav-hide-mobile sync-${sync}`}>
                  <div className="sync-dot" style={{ background: syncDot }} />
                  {syncLabel}
                </div>
                <button className="nav-btn" style={{ color: 'var(--danger)' }} onClick={logout}>خروج</button>
              </>
            )}
            {!isAdmin && role === 'visitor' && (
              <button className="nav-btn" onClick={() => setLoginOpen(true)}>ورود ادمین</button>
            )}
            <button className="nav-search" onClick={() => setSearchOpen(true)}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
              جستجو
            </button>
          </div>
        </div>
      </header>

      {/* ══════════════ HERO ══════════════ */}
      <section className="hero">
        <div className="hero-eyebrow"><span className="live-dot" />کاتالوگ موجودی — ۲۰ دسته‌بندی</div>
        <h1>مدیریت محصولات<br />و موجودی</h1>
        <p className="hero-lede">لیست کامل محصولات با وضعیت موجودی. {isAdmin ? 'برای تغییر موجودی از دکمه‌های + و − استفاده کنید.' : 'برای تغییر موجودی وارد حساب ادمین شوید.'}</p>
        <div className="hero-badges">
          <span className="hero-badge">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 7H4a2 2 0 0 0-2 2v6c0 1.1.9 2 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></svg>
            {products.length} کالا در {CAT_ORDER.filter(c => products.some(p => p.cat === c)).length} دسته
          </span>
          <span className="hero-badge">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg>
            همگام همه دستگاه‌ها
          </span>
        </div>
      </section>

      {/* ══════════════ SUMMARY STRIP ══════════════ */}
      <div className="section">
        <div className="summary-strip">
          <div className="sum-cell">
            <div className="sum-num num-available">{products.filter(p => p.qty > 3).length}</div>
            <div className="sum-label">موجود</div>
          </div>
          <div className="sum-cell">
            <div className="sum-num num-low">{products.filter(p => p.qty > 0 && p.qty <= 3).length}</div>
            <div className="sum-label">رو به اتمام</div>
          </div>
          <div className="sum-cell">
            <div className="sum-num num-out">{products.filter(p => p.qty === 0).length}</div>
            <div className="sum-label">ناموجود</div>
          </div>
        </div>
      </div>

      {/* ══════════════ PRODUCTS ══════════════ */}
      <section className="section" id="products">
        <div className="section-header">
          <h2 className="section-title">محصولات و موجودی</h2>
          {isAdmin && (
            <button className="btn-add" onClick={() => setAddOpen(true)}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14"/></svg>
              افزودن کالا
            </button>
          )}
        </div>

        {/* Category pills */}
        <div className="cat-pills">
          <button className={`cat-pill${activeCat === 'all' ? ' active' : ''}`} onClick={() => setActiveCat('all')}>
            همه ({products.length})
          </button>
          {CAT_ORDER.map(k => {
            const count = products.filter(p => p.cat === k).length
            if (count === 0) return null
            return (
              <button key={k} className={`cat-pill${activeCat === k ? ' active' : ''}`} onClick={() => setActiveCat(k)}>
                {CATS[k].icon} {CATS[k].label} ({count})
              </button>
            )
          })}
        </div>

        {/* Products grouped by cat → subcat */}
        {!dbReady && <div style={{ textAlign:'center',padding:'48px',color:'var(--text-3)' }}>در حال بارگذاری…</div>}
        {dbReady && displayProducts.length === 0 && (
          <div style={{ textAlign:'center',padding:'48px',color:'var(--text-3)',fontSize:15 }}>کالایی یافت نشد</div>
        )}

        {catList.map(catKey => {
          const ci = CATS[catKey] || { label: catKey, icon: '📦', subcats: {} }
          const catProducts = displayProducts.filter(p => p.cat === catKey)
          if (catProducts.length === 0) return null

          // group by subcat
          const subcatGroups: Record<string, Product[]> = {}
          catProducts.forEach(p => {
            const sc = p.subcat || 'other'
            if (!subcatGroups[sc]) subcatGroups[sc] = []
            subcatGroups[sc].push(p)
          })

          return (
            <div key={catKey} className="cat-block">
              {/* Category header */}
              {activeCat === 'all' && (
                <div className="cat-block-header">
                  <span className="cat-block-icon">{ci.icon}</span>
                  <span className="cat-block-title">{ci.label}</span>
                  <span className="cat-block-count">{catProducts.length} کالا</span>
                </div>
              )}

              {/* Subcat panels */}
              {Object.entries(subcatGroups).map(([sc, items]) => {
                const scLabel = ci.subcats[sc] || sc
                return (
                  <div key={sc} className="panel-section">
                    <div className="panel-section-label">{scLabel}</div>
                    <div className="panel">
                      {items.map(p => {
                        const st = stockStatus(p.qty)
                        return (
                          <div key={p.id} className="p-row">
                            <div className="p-row-icon">{ci.icon}</div>
                            <div className="p-row-body">
                              <div className="p-row-name">{p.name}</div>
                              <div className="p-row-sub">{p.description || scLabel}</div>
                            </div>
                            <span className={`stock-badge ${badgeClass(st)}`}>{stockLabel(p.qty)}</span>
                            {isAdmin ? (
                              <div className="stock-ctrl">
                                <button className="qty-btn minus" onClick={() => changeQty(p.id, -1)}>−</button>
                                <div className={`qty-display ${qtyClass(st)}`}>{p.qty}</div>
                                <button className="qty-btn plus" onClick={() => changeQty(p.id, +1)}>+</button>
                              </div>
                            ) : (
                              <div className={`qty-display ${qtyClass(st)}`}>{p.qty}</div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          )
        })}
      </section>

      <footer>
        <div className="footer-inner">
          <p className="footer-copy">کاتالوگ موجودی — نسخه داخلی · داده‌ها روی Supabase ذخیره می‌شوند</p>
        </div>
      </footer>
    </>
  )
}

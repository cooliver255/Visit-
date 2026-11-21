import { useEffect, useState, useRef, useCallback } from 'react'
import Head from 'next/head'
import { supabase, CATS, type Product } from '@/lib/supabase'

type Role = 'loading' | 'visitor' | 'admin'
type SyncState = 'ok' | 'pending' | 'offline'

function stockStatus(qty: number) { return qty === 0 ? 'out' : qty <= 3 ? 'low' : 'in' }
function stockLabel(qty: number)  { return qty === 0 ? 'ناموجود' : qty <= 3 ? 'رو به اتمام' : 'موجود' }
function badgeClass(st: string)   { return st === 'out' ? 'badge-out' : st === 'low' ? 'badge-low' : 'badge-in' }
function qtyClass(st: string)     { return st === 'out' ? 'qty-out' : st === 'low' ? 'qty-low' : '' }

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
  const [addForm, setAddForm]     = useState({ name:'', cat:'dairy', subcat:'milk', description:'', qty:0 })
  const [addError, setAddError]   = useState('')
  const [addLoading, setAddLoading] = useState(false)
  const [toast, setToast]         = useState('')
  const [toastVis, setToastVis]   = useState(false)
  const [loginOpen, setLoginOpen] = useState(false)
  const [loginUser, setLoginUser] = useState('')
  const [loginPass, setLoginPass] = useState('')
  const [loginErr, setLoginErr]   = useState('')
  const [loginLoading, setLoginLoading] = useState(false)
  const [showPass, setShowPass]   = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const toastTimer   = useRef<ReturnType<typeof setTimeout>>()
  const searchRef    = useRef<HTMLInputElement>(null)
  const loginUserRef = useRef<HTMLInputElement>(null)
  const addNameRef   = useRef<HTMLInputElement>(null)

  // ── Session ──
  useEffect(() => {
    fetch('/api/auth/me').then(r => r.json())
      .then(d => setRole(d.role === 'admin' ? 'admin' : 'visitor'))
      .catch(() => setRole('visitor'))
  }, [])

  // ── Supabase ──
  useEffect(() => {
    supabase.from('products').select('*').order('cat')
      .then(({ data }) => { if (data) { setProducts(data); setDbReady(true) } })
    const ch = supabase.channel('products-rt')
      .on('postgres_changes', { event:'*', schema:'public', table:'products' }, pl => {
        if (pl.eventType === 'UPDATE')
          setProducts(prev => prev.map(p => p.id === (pl.new as Product).id ? {...p,...(pl.new as Product)} : p))
        else if (pl.eventType === 'INSERT')
          setProducts(prev => [...prev, pl.new as Product])
        else if (pl.eventType === 'DELETE')
          setProducts(prev => prev.filter(p => p.id !== (pl.old as Product).id))
      }).subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [])

  // ── Keyboard ──
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setSearchOpen(false); setAddOpen(false); setLoginOpen(false); setMobileMenuOpen(false) }
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); setSearchOpen(true) }
    }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [])

  useEffect(() => {
    document.body.style.overflow = (searchOpen || addOpen || loginOpen || mobileMenuOpen) ? 'hidden' : ''
    if (searchOpen) setTimeout(() => searchRef.current?.focus(), 60)
    if (loginOpen)  setTimeout(() => loginUserRef.current?.focus(), 60)
    if (addOpen)    setTimeout(() => addNameRef.current?.focus(), 60)
  }, [searchOpen, addOpen, loginOpen, mobileMenuOpen])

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
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ username: loginUser, password: loginPass }),
      })
      const data = await res.json()
      if (!res.ok) { setLoginErr(data.error || 'خطای ورود'); return }
      setRole('admin'); setLoginOpen(false)
      setLoginUser(''); setLoginPass('')
      showToast('خوش آمدید، ادمین 👋')
    } catch { setLoginErr('خطا در اتصال') }
    finally { setLoginLoading(false) }
  }, [loginUser, loginPass, showToast])

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method:'POST' })
    setRole('visitor')
    showToast('از حساب ادمین خارج شدید')
  }, [showToast])

  // ── Qty ──
  const changeQty = useCallback(async (id: string, delta: number) => {
    const p = products.find(x => x.id === id)
    if (!p) return
    const newQty = Math.max(0, p.qty + delta)
    if (newQty === p.qty) return
    setProducts(prev => prev.map(x => x.id === id ? {...x, qty:newQty} : x))
    showToast(delta > 0 ? `+${delta} به «${p.name}» اضافه شد` : `−${Math.abs(delta)} از «${p.name}» کم شد`)
    setSync('pending')
    try {
      const res = await fetch('/api/products/update', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ id, qty: newQty }),
      })
      if (!res.ok) throw new Error()
      setSync('ok')
    } catch {
      setProducts(prev => prev.map(x => x.id === id ? {...x, qty:p.qty} : x))
      setSync('offline'); showToast('خطا — تغییر برگشت')
    }
  }, [products, showToast])

  // ── Add ──
  const handleAdd = useCallback(async () => {
    if (!addForm.name.trim()) { setAddError('نام کالا را وارد کنید'); return }
    setAddLoading(true); setAddError('')
    try {
      const res = await fetch('/api/products/add', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({...addForm, qty: Number(addForm.qty) || 0}),
      })
      const data = await res.json()
      if (!res.ok) { setAddError(data.error || 'خطا'); return }
      setAddOpen(false)
      setAddForm({ name:'', cat:'dairy', subcat:'milk', description:'', qty:0 })
      showToast(`«${addForm.name}» اضافه شد`)
    } catch { setAddError('خطا در اتصال') }
    finally { setAddLoading(false) }
  }, [addForm, showToast])

  // ── Derived ──
  const isAdmin = role === 'admin'
  const syncDot = sync === 'ok' ? '#fff' : sync === 'pending' ? 'var(--warn)' : '#ff8a80'

  const displayCats  = activeCat === 'all'
    ? CAT_ORDER.filter(c => products.some(p => p.cat === c))
    : [activeCat]

  const displayProds = activeCat === 'all' ? products : products.filter(p => p.cat === activeCat)

  const searchHits = searchQ.length < 1 ? products.slice(0, 12)
    : products.filter(p =>
        p.name.includes(searchQ) || p.description.includes(searchQ) ||
        (CATS[p.cat]?.label || '').includes(searchQ) ||
        (CATS[p.cat]?.subcats[p.subcat] || '').includes(searchQ)
      )

  const subcatsForCat = CATS[addForm.cat]?.subcats || {}

  return (
    <>
      <Head>
        <title>فروشگاه — کاتالوگ محصولات</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🛒</text></svg>" />
      </Head>

      {/* Loading */}
      {!dbReady && (
        <div className="loading-screen">
          <div className="spinner" />
          <div className="loading-text">در حال بارگذاری محصولات…</div>
        </div>
      )}

      {/* Toast */}
      <div className={`toast${toastVis ? ' show' : ''}`}>{toast}</div>

      {/* Search */}
      {searchOpen && (
        <div className="search-overlay open visible"
          onClick={e => { if (e.target === e.currentTarget) setSearchOpen(false) }}>
          <div className="search-wrap">
            <div className="search-box">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{color:'var(--green-1)',flexShrink:0}}><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
              <input ref={searchRef} type="search" placeholder="جستجوی کالا…"
                value={searchQ} onChange={e => setSearchQ(e.target.value)} />
              <span style={{fontSize:12,color:'var(--text-4)',background:'var(--bg)',padding:'3px 8px',borderRadius:5,flexShrink:0}}>ESC</span>
            </div>
            {searchHits.length > 0 && (
              <div className="search-results-list">
                {searchHits.map(p => {
                  const st = stockStatus(p.qty)
                  const ci = CATS[p.cat] || {icon:'📦',label:p.cat,subcats:{}}
                  return (
                    <div key={p.id} className="search-result-item">
                      <span className="sr-icon">{ci.icon}</span>
                      <div>
                        <div className="sr-name">{p.name}</div>
                        <div className="sr-sub">{ci.label} · {ci.subcats[p.subcat] || p.subcat}</div>
                      </div>
                      <span className={`stock-badge ${badgeClass(st)} sr-badge`}>{stockLabel(p.qty)}</span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Login Modal */}
      {loginOpen && (
        <div className="modal-bg open visible"
          onClick={e => { if (e.target === e.currentTarget) setLoginOpen(false) }}>
          <div className="modal" style={{maxWidth:360}}>
            <div className="modal-top">
              <div>
                <div className="modal-title">ورود ادمین</div>
                <div style={{fontSize:13,color:'var(--text-3)',marginTop:4}}>فقط ادمین می‌تواند موجودی را تغییر دهد</div>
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
                <div style={{position:'relative'}}>
                  <input type={showPass?'text':'password'} value={loginPass}
                    onChange={e => setLoginPass(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleLogin()}
                    placeholder="••••••••" autoComplete="current-password"
                    style={{paddingLeft:44}} />
                  <button type="button" onClick={() => setShowPass(s => !s)}
                    style={{position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',border:'none',background:'none',cursor:'pointer',color:'var(--text-3)',fontSize:16,padding:4}}>
                    {showPass ? '🙈' : '👁'}
                  </button>
                </div>
              </div>
              {loginErr && <div className="modal-error">{loginErr}</div>}
              <div className="modal-actions">
                <button className="btn-secondary" onClick={() => setLoginOpen(false)}>انصراف</button>
                <button className="btn-primary" onClick={handleLogin} disabled={loginLoading}>
                  {loginLoading ? 'در حال ورود…' : 'ورود به سیستم'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add Product Modal */}
      {isAdmin && addOpen && (
        <div className="modal-bg open visible"
          onClick={e => { if (e.target === e.currentTarget) setAddOpen(false) }}>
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
                    onChange={e => setAddForm(f => ({...f, name:e.target.value}))}
                    onKeyDown={e => e.key === 'Enter' && handleAdd()}
                    placeholder="نام کالا" />
                </div>
                <div className="field">
                  <label>موجودی اولیه</label>
                  <input type="number" min={0} value={addForm.qty}
                    onChange={e => setAddForm(f => ({...f, qty:Number(e.target.value)}))}
                    style={{direction:'ltr',textAlign:'center'}} />
                </div>
              </div>
              <div className="form-row">
                <div className="field">
                  <label>دسته‌بندی</label>
                  <select value={addForm.cat} onChange={e => {
                    const c = e.target.value
                    const firstSub = Object.keys(CATS[c]?.subcats || {})[0] || ''
                    setAddForm(f => ({...f, cat:c, subcat:firstSub}))
                  }}>
                    {CAT_ORDER.map(k => (
                      <option key={k} value={k}>{CATS[k].icon} {CATS[k].label}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label>زیردسته</label>
                  <select value={addForm.subcat}
                    onChange={e => setAddForm(f => ({...f, subcat:e.target.value}))}>
                    {Object.entries(subcatsForCat).map(([k,v]) => (
                      <option key={k} value={k}>{v as string}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="field">
                <label>توضیح</label>
                <input type="text" value={addForm.description}
                  onChange={e => setAddForm(f => ({...f, description:e.target.value}))}
                  placeholder="مثلاً: بسته‌بندی ۵۰۰ گرمی" />
              </div>
              {addError && <div className="modal-error">{addError}</div>}
              <div className="modal-actions">
                <button className="btn-secondary" onClick={() => setAddOpen(false)}>انصراف</button>
                <button className="btn-primary" onClick={handleAdd} disabled={addLoading}>
                  {addLoading ? 'در حال ذخیره…' : 'افزودن'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Menu */}
      {mobileMenuOpen && (
        <div className="mobile-menu open visible"
          onClick={e => { if (e.target === e.currentTarget) setMobileMenuOpen(false) }}>
          <div className="mobile-panel" style={{marginRight:'auto'}}>
            <div className="mobile-menu-header">
              <div className="mobile-menu-title">🛒 دسته‌بندی‌ها</div>
              <button className="mobile-close" onClick={() => setMobileMenuOpen(false)}>✕</button>
            </div>
            {/* Summary */}
            <div style={{marginBottom:16,padding:'12px 0',borderBottom:'1px solid var(--hairline)'}}>
              <div style={{display:'flex',justifyContent:'space-between',marginBottom:8}}>
                <span style={{fontSize:13,color:'var(--text-3)'}}>موجود</span>
                <span style={{fontWeight:700,color:'var(--green-1)'}}>{products.filter(p=>p.qty>3).length}</span>
              </div>
              <div style={{display:'flex',justifyContent:'space-between',marginBottom:8}}>
                <span style={{fontSize:13,color:'var(--text-3)'}}>رو به اتمام</span>
                <span style={{fontWeight:700,color:'var(--warn)'}}>{products.filter(p=>p.qty>0&&p.qty<=3).length}</span>
              </div>
              <div style={{display:'flex',justifyContent:'space-between'}}>
                <span style={{fontSize:13,color:'var(--text-3)'}}>ناموجود</span>
                <span style={{fontWeight:700,color:'var(--danger)'}}>{products.filter(p=>p.qty===0).length}</span>
              </div>
            </div>
            {/* Cats */}
            <button
              onClick={() => { setActiveCat('all'); setMobileMenuOpen(false) }}
              style={{
                width:'100%', textAlign:'right', padding:'10px 12px', borderRadius:'var(--r-md)',
                marginBottom:4, fontSize:14, fontWeight:700, fontFamily:'var(--font)',
                background: activeCat==='all' ? 'var(--green-4)' : 'transparent',
                color: activeCat==='all' ? 'var(--green-1)' : 'var(--text-2)',
              }}>
              همه محصولات ({products.length})
            </button>
            {CAT_ORDER.map(k => {
              const count = products.filter(p=>p.cat===k).length
              if (count === 0) return null
              return (
                <button key={k}
                  onClick={() => { setActiveCat(k); setMobileMenuOpen(false) }}
                  style={{
                    width:'100%', textAlign:'right', padding:'10px 12px', borderRadius:'var(--r-md)',
                    marginBottom:4, fontSize:13, fontWeight:500, fontFamily:'var(--font)',
                    display:'flex', alignItems:'center', gap:8,
                    background: activeCat===k ? 'var(--green-4)' : 'transparent',
                    color: activeCat===k ? 'var(--green-1)' : 'var(--text-2)',
                  }}>
                  <span>{CATS[k].icon}</span>
                  <span style={{flex:1}}>{CATS[k].label}</span>
                  <span style={{
                    fontSize:11,fontWeight:700,
                    background: activeCat===k?'var(--green-3)':'var(--bg)',
                    color: activeCat===k?'#fff':'var(--text-4)',
                    padding:'2px 7px',borderRadius:'var(--r-pill)'
                  }}>{count}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* ══ HEADER ══ */}
      <header className="header">
        <div className="header-top">
          {/* Hamburger mobile */}
          <button className="header-btn" style={{display:'none'}} id="hamburger-btn"
            onClick={() => setMobileMenuOpen(true)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
          </button>

          <div className="header-brand">
            <div className="brand-logo">🛒</div>
            <div className="brand-name">کاتالوگ</div>
          </div>

          <div className="header-search">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
            <input type="text" placeholder="جستجو در محصولات…" readOnly
              onClick={() => setSearchOpen(true)} style={{cursor:'pointer'}} />
            <span style={{fontSize:11,opacity:.6,flexShrink:0}}>Ctrl K</span>
          </div>

          <div className="header-actions">
            {role !== 'loading' && (
              <span className={`role-chip ${isAdmin?'admin':'visitor'}`}>
                {isAdmin ? '👤 ادمین' : '👁 بازدیدکننده'}
              </span>
            )}
            {isAdmin && (
              <div className={`sync-pill ${sync}`}>
                <div className="sync-dot" style={{background:syncDot}} />
                {sync === 'ok' ? 'ذخیره شد' : sync === 'pending' ? 'ذخیره…' : 'آفلاین'}
              </div>
            )}
            {isAdmin
              ? <button className="header-btn" onClick={logout}>خروج</button>
              : <button className="header-btn primary" onClick={() => setLoginOpen(true)}>ورود ادمین</button>
            }
          </div>
        </div>

        {/* Category nav row */}
        <div className="header-nav">
          <div className="header-nav-inner">
            <button className={`nav-cat${activeCat==='all'?' active':''}`} onClick={() => setActiveCat('all')}>
              همه ({products.length})
            </button>
            {CAT_ORDER.map(k => {
              const count = products.filter(p=>p.cat===k).length
              if (count === 0) return null
              return (
                <button key={k} className={`nav-cat${activeCat===k?' active':''}`}
                  onClick={() => setActiveCat(k)}>
                  {CATS[k].icon} {CATS[k].label}
                </button>
              )
            })}
          </div>
        </div>
      </header>

      {/* ══ PAGE ══ */}
      <div className="page">

        {/* SIDEBAR */}
        <aside className="sidebar">
          {/* Summary */}
          <div className="summary-panel">
            <div className="sidebar-title">وضعیت موجودی</div>
            <div className="summary-row">
              <span className="summary-label">✅ موجود</span>
              <span className="summary-num num-ok">{products.filter(p=>p.qty>3).length}</span>
            </div>
            <div className="summary-row">
              <span className="summary-label">⚠️ رو به اتمام</span>
              <span className="summary-num num-low">{products.filter(p=>p.qty>0&&p.qty<=3).length}</span>
            </div>
            <div className="summary-row">
              <span className="summary-label">❌ ناموجود</span>
              <span className="summary-num num-out">{products.filter(p=>p.qty===0).length}</span>
            </div>
          </div>

          {/* Category list */}
          <div className="sidebar-panel">
            <div className="sidebar-title">دسته‌بندی‌ها</div>
            <div className={`cat-item${activeCat==='all'?' active':''}`} onClick={() => setActiveCat('all')}>
              <span className="cat-item-icon">🏪</span>
              <span className="cat-item-label">همه محصولات</span>
              <span className="cat-item-count">{products.length}</span>
            </div>
            {CAT_ORDER.map(k => {
              const count = products.filter(p=>p.cat===k).length
              if (count === 0) return null
              return (
                <div key={k} className={`cat-item${activeCat===k?' active':''}`}
                  onClick={() => setActiveCat(k)}>
                  <span className="cat-item-icon">{CATS[k].icon}</span>
                  <span className="cat-item-label">{CATS[k].label}</span>
                  <span className="cat-item-count">{count}</span>
                </div>
              )
            })}
          </div>
        </aside>

        {/* MAIN */}
        <main className="main">
          <div className="main-header">
            <h1 className="main-title">
              {activeCat === 'all'
                ? <><span>{products.length}</span> کالا در {CAT_ORDER.filter(c=>products.some(p=>p.cat===c)).length} دسته</>
                : <>{CATS[activeCat]?.icon} {CATS[activeCat]?.label}</>
              }
            </h1>
            {isAdmin && (
              <button className="btn-add" onClick={() => setAddOpen(true)}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14"/></svg>
                افزودن کالا
              </button>
            )}
          </div>

          {!dbReady && <div className="empty-state"><span>⏳</span>در حال بارگذاری…</div>}
          {dbReady && displayProds.length === 0 && <div className="empty-state"><span>📭</span>کالایی یافت نشد</div>}

          {displayCats.map(catKey => {
            const ci = CATS[catKey] || {label:catKey, icon:'📦', subcats:{}}
            const catProds = displayProds.filter(p => p.cat === catKey)
            if (catProds.length === 0) return null

            // group by subcat
            const subcatGroups: Record<string, Product[]> = {}
            catProds.forEach(p => {
              const sc = p.subcat || 'other'
              if (!subcatGroups[sc]) subcatGroups[sc] = []
              subcatGroups[sc].push(p)
            })

            return (
              <div key={catKey} className="cat-block">
                {activeCat === 'all' && (
                  <div className="cat-block-header">
                    <span className="cat-block-icon">{ci.icon}</span>
                    <span className="cat-block-name">{ci.label}</span>
                    <span className="cat-block-badge">{catProds.length} کالا</span>
                  </div>
                )}

                {Object.entries(subcatGroups).map(([sc, items]) => {
                  const scLabel = ci.subcats[sc] || sc
                  return (
                    <div key={sc} style={{marginBottom:20}}>
                      <div className="subcat-label">{scLabel}</div>
                      <div className="products-grid">
                        {items.map(p => {
                          const st = stockStatus(p.qty)
                          return (
                            <div key={p.id} className="product-card">
                              {/* Art */}
                              <div className="product-card-art">
                                <span style={{fontSize:44,userSelect:'none'}}>{ci.icon}</span>
                                {st === 'out' && (
                                  <div className="card-out-overlay">ناموجود</div>
                                )}
                              </div>

                              {/* Body */}
                              <div className="product-card-body">
                                <div className="product-card-name">{p.name}</div>
                                <div className="product-card-desc">{p.description || scLabel}</div>
                                <div className="product-card-footer">
                                  <span className={`stock-badge ${badgeClass(st)}`}>
                                    {stockLabel(p.qty)}
                                  </span>
                                  {isAdmin ? (
                                    <div className="stock-ctrl">
                                      <button className="qty-btn minus"
                                        onClick={() => changeQty(p.id, -1)}
                                        disabled={p.qty === 0}>−</button>
                                      <div className={`qty-box ${qtyClass(st)}`}>{p.qty}</div>
                                      <button className="qty-btn"
                                        onClick={() => changeQty(p.id, +1)}>+</button>
                                    </div>
                                  ) : (
                                    <div className={`qty-box ${qtyClass(st)}`}
                                      style={{border:'none',background:'transparent',fontSize:14,fontWeight:700}}>
                                      {p.qty}
                                    </div>
                                  )}
                                </div>
                              </div>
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
        </main>
      </div>

      <footer>
        <p>کاتالوگ موجودی — نسخه داخلی · داده‌ها روی Supabase ذخیره می‌شوند</p>
      </footer>
    </>
  )
}

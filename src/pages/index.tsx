import { useEffect, useState, useRef, useCallback } from 'react'
import Head from 'next/head'
import { supabase, CATS, type Product } from '@/lib/supabase'
import { useCart } from '@/lib/cart'

type Role = 'loading' | 'visitor' | 'admin'

function stockStatus(qty: number) { return qty === 0 ? 'out' : qty <= 3 ? 'low' : 'in' }
function stockLabel(qty: number)  { return qty === 0 ? 'ناموجود' : qty <= 3 ? 'رو به اتمام' : 'موجود' }
function badgeClass(st: string)   { return st === 'out' ? 'badge-out' : st === 'low' ? 'badge-low' : 'badge-in' }

const CAT_ORDER = Object.keys(CATS)

export default function Home() {
  const [role, setRole]           = useState<Role>('loading')
  const [products, setProducts]   = useState<Product[]>([])
  const [activeCat, setActiveCat] = useState('all')
  const [dbReady, setDbReady]     = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQ, setSearchQ]     = useState('')
  const [cartOpen, setCartOpen]   = useState(false)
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
  const cart = useCart()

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
      if (e.key === 'Escape') { setSearchOpen(false); setCartOpen(false); setLoginOpen(false); setMobileMenuOpen(false) }
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); setSearchOpen(true) }
    }
    document.addEventListener('keydown', h)
    return () => document.removeEventListener('keydown', h)
  }, [])

  useEffect(() => {
    document.body.style.overflow = (searchOpen || cartOpen || loginOpen || mobileMenuOpen) ? 'hidden' : ''
    if (searchOpen) setTimeout(() => searchRef.current?.focus(), 60)
    if (loginOpen)  setTimeout(() => loginUserRef.current?.focus(), 60)
  }, [searchOpen, cartOpen, loginOpen, mobileMenuOpen])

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

  // ── Cart ──
  // ⚠️ موجودی/قیمت فعلاً از Supabase میاد (هنوز به API سبزافزار وصل نشده)،
  // پس ممکنه با موجودی واقعی لحظه‌ی تحویل یکی نباشه. چک نهایی موجودی هنگام
  // تسویه‌حساب از طریق /api/erp/check-stock انجام می‌شه (وقتی API وصل بشه).
  const addToCart = useCallback((p: Product) => {
    if (p.qty <= 0) return
    cart.addItem({ id: p.id, name: p.name, price: p.price ?? 0 }, 1)
    showToast(`«${p.name}» به سبد اضافه شد`)
  }, [cart, showToast])

  // ── Derived ──
  const isAdmin = role === 'admin'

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

      {/* Cart Drawer */}
      {cartOpen && (
        <div className="modal-bg open visible"
          onClick={e => { if (e.target === e.currentTarget) setCartOpen(false) }}>
          <div className="modal" style={{maxWidth:420}}>
            <div className="modal-top">
              <div className="modal-title">🛒 سبد خرید</div>
              <button className="modal-close" onClick={() => setCartOpen(false)}>✕</button>
            </div>

            {cart.items.length === 0 ? (
              <div className="empty-state" style={{padding:'40px 10px', boxShadow:'none'}}>
                <span>🛒</span>سبد خرید شما خالی است
              </div>
            ) : (
              <div className="form-grid">
                {cart.items.map(it => (
                  <div key={it.id} className="search-result-item" style={{borderRadius:'var(--r-chip)', border:'1px solid var(--hairline)'}}>
                    <div style={{flex:1}}>
                      <div className="sr-name">{it.name}</div>
                      <div className="sr-sub">{it.price > 0 ? `${it.price.toLocaleString('fa-IR')} تومان` : 'قیمت پس از اتصال API'}</div>
                    </div>
                    <div className="stock-ctrl">
                      <button className="qty-btn minus" onClick={() => cart.setQty(it.id, it.qty - 1)}>−</button>
                      <div className="qty-box">{it.qty}</div>
                      <button className="qty-btn" onClick={() => cart.setQty(it.id, it.qty + 1)}>+</button>
                    </div>
                    <button className="modal-close" onClick={() => cart.removeItem(it.id)} title="حذف">✕</button>
                  </div>
                ))}

                <div className="summary-row" style={{borderTop:'1px solid var(--hairline)', paddingTop:12, marginTop:4}}>
                  <span className="summary-label">جمع کل</span>
                  <span className="summary-num">{cart.totalPrice.toLocaleString('fa-IR')} تومان</span>
                </div>

                <div className="modal-actions">
                  <button className="btn-secondary" onClick={cart.clear}>خالی‌کردن سبد</button>
                  <a className="btn-primary" style={{textAlign:'center'}} href="/checkout"
                    onClick={e => { if (cart.items.length === 0) e.preventDefault() }}>
                    ادامه و تسویه‌حساب
                  </a>
                </div>
              </div>
            )}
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
            <button className="header-btn" style={{position:'relative'}} onClick={() => setCartOpen(true)}>
              🛒 سبد
              {cart.totalCount > 0 && (
                <span style={{
                  position:'absolute', top:-6, left:-6, background:'var(--danger)', color:'#fff',
                  fontSize:10, fontWeight:800, minWidth:17, height:17, borderRadius:'var(--r-pill)',
                  display:'flex', alignItems:'center', justifyContent:'center', padding:'0 4px',
                }}>{cart.totalCount}</span>
              )}
            </button>
            {role !== 'loading' && (
              <span className={`role-chip ${isAdmin?'admin':'visitor'}`}>
                {isAdmin ? '👤 ادمین' : '👁 بازدیدکننده'}
              </span>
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
                                  <button className="btn-add" style={{padding:'7px 14px',fontSize:12.5}}
                                    onClick={() => addToCart(p)} disabled={p.qty === 0}>
                                    🛒 افزودن
                                  </button>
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

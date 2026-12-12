import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react'

export type CartItem = {
  id: string // = barcode/GoodCode فعلاً
  name: string
  price: number
  qty: number
  // ✅ شناسه‌ی عددی GoodId در ERP — برای ساخت فاکتور (AddHistFactor) لازم است؛
  // قبلاً اینجا نبود و checkout.tsx همیشه GoodId=0 می‌فرستاد که باعث خطای
  // «۴۰۰ The request is invalid» در ثبت فاکتور نهایی می‌شد.
  goodId?: number
}

type CartContextValue = {
  items: CartItem[]
  addItem: (item: Omit<CartItem, 'qty'>, qty?: number) => void
  removeItem: (id: string) => void
  setQty: (id: string, qty: number) => void
  clear: () => void
  totalCount: number
  totalPrice: number
}

export const CartContext = createContext<CartContextValue | null>(null)

const STORAGE_KEY = 'cart_v1'

export function useCartState(): CartContextValue {
  const [items, setItems] = useState<CartItem[]>([])
  const [hydrated, setHydrated] = useState(false)

  // بارگذاری از localStorage فقط سمت مرورگر
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (raw) setItems(JSON.parse(raw))
    } catch { /* نادیده بگیر — سبد خالی شروع می‌شود */ }
    setHydrated(true)
  }, [])

  // ذخیره در localStorage با هر تغییر (بعد از بارگذاری اولیه)
  useEffect(() => {
    if (!hydrated) return
    try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items)) } catch { /* ignore */ }
  }, [items, hydrated])

  const addItem = useCallback((item: Omit<CartItem, 'qty'>, qty = 1) => {
    setItems(prev => {
      const existing = prev.find(x => x.id === item.id)
      if (existing) {
        return prev.map(x => x.id === item.id ? { ...x, qty: x.qty + qty } : x)
      }
      return [...prev, { ...item, qty }]
    })
  }, [])

  const removeItem = useCallback((id: string) => {
    setItems(prev => prev.filter(x => x.id !== id))
  }, [])

  const setQty = useCallback((id: string, qty: number) => {
    setItems(prev => {
      if (qty <= 0) return prev.filter(x => x.id !== id)
      return prev.map(x => x.id === id ? { ...x, qty } : x)
    })
  }, [])

  const clear = useCallback(() => setItems([]), [])

  const totalCount = useMemo(() => items.reduce((s, x) => s + x.qty, 0), [items])
  const totalPrice = useMemo(() => items.reduce((s, x) => s + x.qty * x.price, 0), [items])

  return { items, addItem, removeItem, setQty, clear, totalCount, totalPrice }
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart باید داخل CartContext.Provider استفاده شود')
  return ctx
}

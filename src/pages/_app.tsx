import type { AppProps } from 'next/app'
import '@/styles/globals.css'
import { CartContext, useCartState } from '@/lib/cart'

export default function App({ Component, pageProps }: AppProps) {
  const cart = useCartState()
  return (
    <CartContext.Provider value={cart}>
      <Component {...pageProps} />
    </CartContext.Provider>
  )
}

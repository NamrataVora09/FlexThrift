// Gemini-F5_2026-12-15
import { trackEvent } from './analytics';

export interface CartItem {
  id: number;
  title: string;
  listing_type: string;
  price: string;
  image?: string;
  seller_name: string;
}

const CART_KEY = 'flex_cart';

function getCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try { return JSON.parse(localStorage.getItem(CART_KEY) || '[]'); } catch { return []; }
}

function saveCart(items: CartItem[]) {
  localStorage.setItem(CART_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event('cart-updated'));
}

export function addToCart(item: CartItem): boolean {
  const cart = getCart();
  if (cart.some((c) => Number(c.id) === Number(item.id))) return false;
  cart.push(item);
  saveCart(cart);
  // Gemini-F5_2026-12-15 START
  trackEvent('add_to_cart', {
    currency: 'INR',
    value: Number(item.price || 0),
    items: [
      {
        item_id: String(item.id),
        item_name: item.title,
        item_category: item.listing_type,
        price: Number(item.price || 0),
        quantity: 1,
      },
    ],
  });
  // Gemini-F5_2026-12-15 END
  return true;
}

export function removeFromCart(id: number | string) {
  saveCart(getCart().filter((c) => Number(c.id) !== Number(id)));
}

export function getCartItems(): CartItem[] {
  return getCart();
}

export function getCartCount(): number {
  return getCart().length;
}

export function isInCart(id: number | string): boolean {
  return getCart().some((c) => Number(c.id) === Number(id));
}

export function clearCart() {
  saveCart([]);
}

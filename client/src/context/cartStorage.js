export const readCart = (storage, key) => {
  try {
    const saved = storage.getItem(key);
    if (!saved) return [];
    const cart = JSON.parse(saved);
    return Array.isArray(cart) ? cart : [];
  } catch {
    return [];
  }
};

export const mergeCartItems = (...cartGroups) => {
  const merged = new Map();

  for (const cart of cartGroups) {
    if (!Array.isArray(cart)) continue;

    for (const item of cart) {
      const cartId = item.cartId || `${item.productId}-${item.variantId || `${item.color}-${item.size}`}`;
      const existing = merged.get(cartId);

      if (existing) {
        existing.quantity += Number(item.quantity) || 0;
      } else {
        merged.set(cartId, { ...item, quantity: Number(item.quantity) || 0 });
      }
    }
  }

  return [...merged.values()];
};

export const resolveCartItems = ({ cloudCart, localCart, guestCart }) => {
  const baseCart = Array.isArray(localCart) && localCart.length > 0
    ? localCart
    : cloudCart;

  return mergeCartItems(baseCart, guestCart);
};

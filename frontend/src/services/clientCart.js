const CART_KEY = "mds_client_cart";

function getCart() {
  const raw = localStorage.getItem(CART_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter(item => item && Number(item.courseId) > 0)
      : [];
  } catch {
    return [];
  }
}

function saveCart(items) {
  localStorage.setItem(CART_KEY, JSON.stringify(items));
  return items;
}

function addToCart(items, course) {
  if (items.some(item => item.courseId === course.courseId)) return items;
  return saveCart([...items, course]);
}

function removeFromCart(items, courseId) {
  return saveCart(items.filter(item => item.courseId !== courseId));
}

function clearCart() {
  localStorage.removeItem(CART_KEY);
  return [];
}

function courseDiscount(item) {
  const discount = Number(item?.discount) || 0;
  if (discount <= 0) return 0;
  return Math.min(discount, 100);
}

function priceForDuration(item, durationDays) {
  const days = Number(durationDays);
  const byDuration =
    days === 30 ? Number(item?.price30Days) :
    days === 45 ? Number(item?.price45Days) :
    days === 60 ? Number(item?.price60Days) :
    days === 90 ? Number(item?.price90Days) : 0;
  // Fall back to the course's sale rate when a duration price isn't configured.
  return byDuration > 0 ? byDuration : (Number(item?.saleRate) || 0);
}

function effectiveRate(item, durationDays) {
  const rate = durationDays ? priceForDuration(item, durationDays) : (Number(item?.saleRate) || 0);
  const discount = courseDiscount(item);
  if (discount <= 0) return rate;
  return Math.round(rate * (1 - discount / 100) * 100) / 100;
}

function cartTotal(items, durationDays) {
  return items.reduce((total, item) => total + effectiveRate(item, durationDays), 0);
}

function formatPrice(value) {
  const amount = Number(value) || 0;
  if (amount <= 0) return "Free";
  const hasDecimals = Math.round(amount * 100) % 100 !== 0;
  const [whole, decimal] = amount.toFixed(hasDecimals ? 2 : 0).split(".");
  const withSeparators = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `$${withSeparators}${decimal ? `.${decimal}` : ""}`;
}

export {
  addToCart,
  cartTotal,
  clearCart,
  courseDiscount,
  effectiveRate,
  formatPrice,
  getCart,
  priceForDuration,
  removeFromCart,
  saveCart
};

import { useEffect, useState } from 'react';
import { Eye, Heart, Search, ShoppingBag, Star, Truck, Headphones, RotateCcw, ShieldCheck, X } from 'lucide-react';

const API = import.meta.env.VITE_API_URL || '';
const formatINR = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

interface Review { reviewerName: string; rating: number; comment: string; createdAt?: string; }
interface Product {
  id: string; title: string; price: number; oldPrice: number | null;
  category: string; section: string; badge: string | null; badgeType: string | null;
  stock: number; description: string; img: string; sellerName?: string;
  rating?: number; reviewCount?: number; reviews?: Review[];
}
interface HeroSlide { kicker: string; title: string; cta: string; img: string; }
interface Settings {
  storeName: string; storeTagline: string; promoText: string; promoEnabled: boolean;
  phone: string; email: string; freeShippingAbove: number; shippingCharge: number; heroSlides: HeroSlide[];
}
interface CartItem { product: Product; qty: number; size: string; }

export default function App() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [filter, setFilter] = useState('all');
  const [slide, setSlide] = useState(0);
  const [showPromo, setShowPromo] = useState(true);
  const [cart, setCart] = useState<CartItem[]>(() => JSON.parse(localStorage.getItem('dainik_cart_v4') || '[]'));
  const [wishlist, setWishlist] = useState<string[]>(() => JSON.parse(localStorage.getItem('dainik_wish_v4') || '[]'));
  const [cartOpen, setCartOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [quickView, setQuickView] = useState<Product | null>(null);
  const [selectedSize, setSelectedSize] = useState('M');
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custAddr, setCustAddr] = useState('');
  const [revName, setRevName] = useState('');
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [newsEmail, setNewsEmail] = useState('');
  const [newsMsg, setNewsMsg] = useState('');
  const [toast, setToast] = useState('');

  const notify = (m: string) => { setToast(m); setTimeout(() => setToast(''), 2600); };

  async function loadCatalog() {
    const [s, c, p] = await Promise.all([
      fetch(`${API}/api/settings`).then(r => r.json()),
      fetch(`${API}/api/categories`).then(r => r.json()),
      fetch(`${API}/api/products`).then(r => r.json())
    ]);
    setSettings(s);
    setCategories(['all', ...c]);
    setProducts(p);
  }

  useEffect(() => {
    loadCatalog().catch(() => notify('Unable to connect to API server'));
  }, []);

  useEffect(() => { localStorage.setItem('dainik_cart_v4', JSON.stringify(cart)); }, [cart]);
  useEffect(() => { localStorage.setItem('dainik_wish_v4', JSON.stringify(wishlist)); }, [wishlist]);

  useEffect(() => {
    const len = settings?.heroSlides?.length || 1;
    const t = setInterval(() => setSlide(s => (s + 1) % len), 5500);
    return () => clearInterval(t);
  }, [settings?.heroSlides?.length]);

  const addToCart = (product: Product, size = 'M') => {
    setCart(prev => {
      const idx = prev.findIndex(i => i.product.id === product.id && i.size === size);
      if (idx > -1) { const next = [...prev]; next[idx] = { ...next[idx], qty: next[idx].qty + 1 }; return next; }
      return [...prev, { product, qty: 1, size }];
    });
    notify(`Added ${product.title} to cart`);
  };
  const updateQty = (id: string, size: string, delta: number) => {
    setCart(prev => prev.map(i => i.product.id === id && i.size === size ? { ...i, qty: i.qty + delta } : i).filter(i => i.qty > 0));
  };
  const toggleWish = (id: string) => setWishlist(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);

  const subtotal = cart.reduce((s, i) => s + i.product.price * i.qty, 0);
  const count = cart.reduce((s, i) => s + i.qty, 0);

  // Keep highest-reviewed products at the front within every category
  const sortedProducts = [...products].sort((a, b) => ((b.rating || 0) - (a.rating || 0)) || ((b.reviewCount || 0) - (a.reviewCount || 0)));
  const filtered = filter === 'all' ? sortedProducts : sortedProducts.filter(p => p.category === filter);
  const bestSellers = sortedProducts.filter(p => p.section === 'bestseller');
  const activeSlide = settings?.heroSlides?.[slide] || settings?.heroSlides?.[0];

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`${API}/api/orders`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: cart.map(i => ({ id: i.product.id, qty: i.qty, size: i.size })), customerName: custName, customerPhone: custPhone, customerAddress: custAddr })
    });
    const data = await res.json();
    if (res.ok) {
      setCart([]); setCartOpen(false); setCustName(''); setCustPhone(''); setCustAddr('');
      notify(`Order ${data.orderId} confirmed! Total ${formatINR(data.total)}`);
    } else notify(data.error || 'Checkout failed');
  }

  async function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!quickView) return;
    const res = await fetch(`${API}/api/products/${quickView.id}/reviews`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reviewerName: revName, rating: revRating, comment: revComment })
    });
    const updated = await res.json();
    if (res.ok) {
      setQuickView(updated);
      setProducts(prev => prev.map(p => p.id === updated.id ? updated : p));
      setRevName(''); setRevRating(5); setRevComment('');
      notify('Review submitted! Thank you.');
    } else notify(updated.error || 'Failed to submit review');
  }

  async function handleNewsletter(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`${API}/api/newsletter`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: newsEmail }) });
    const data = await res.json();
    setNewsMsg(data.message || data.error);
    if (res.ok) setNewsEmail('');
  }

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#222]">
      {settings?.promoEnabled && showPromo && (
        <div className="bg-[#e91e63] text-white text-xs text-center py-2 px-4 relative">
          {settings.promoText}
          <button onClick={() => setShowPromo(false)} className="absolute right-4 top-1/2 -translate-y-1/2"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}
      <div className="bg-[#f6f6f8] text-neutral-500 text-xs py-2 border-b border-neutral-200">
        <div className="max-w-7xl mx-auto px-4 flex justify-between items-center">
          <span>{settings?.phone || '+91 8858115318'} &nbsp;|&nbsp; {settings?.email || 'contact@dainik.in'}</span>
          <span>Free shipping above <strong>{formatINR(settings?.freeShippingAbove || 2000)}</strong></span>
        </div>
      </div>
      <header className="sticky top-0 z-40 bg-white border-b border-neutral-200">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <a href="#" className="text-2xl font-bold tracking-tight">{settings?.storeName || 'Dainik'}</a>
          <nav className="hidden md:flex items-center gap-7 text-sm">
            <a href="#" className="hover:text-[#56cfe1]">Home</a>
            <a href="#trending" className="hover:text-[#56cfe1]">Top Rated</a>
            <a href="#bestseller" className="hover:text-[#56cfe1]">Best Sellers</a>
          </nav>
          <div className="flex items-center gap-4">
            <button onClick={() => setSearchOpen(true)}><Search className="w-5 h-5" /></button>
            <button className="relative"><Heart className="w-5 h-5" /><span className="absolute -top-2 -right-2 bg-black text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center">{wishlist.length}</span></button>
            <button onClick={() => setCartOpen(true)} className="relative"><ShoppingBag className="w-5 h-5" /><span className="absolute -top-2 -right-2 bg-black text-white text-[10px] w-4 h-4 rounded-full flex items-center justify-center">{count}</span></button>
          </div>
        </div>
      </header>

      {activeSlide && (
        <section className="bg-gradient-to-r from-[#e8f4f5] to-[#c8eaee]">
          <div className="max-w-7xl mx-auto px-6 py-12 flex flex-col md:flex-row items-center justify-between gap-8 min-h-[420px]">
            <div className="max-w-lg text-center md:text-left">
              <p className="text-xs font-semibold tracking-[0.2em] uppercase mb-2">{activeSlide.kicker}</p>
              <h1 className="text-4xl md:text-6xl font-bold leading-tight mb-6">{activeSlide.title}</h1>
              <a href="#trending" className="inline-block bg-[#222] text-white px-8 py-3 rounded-full text-sm font-medium hover:bg-[#56cfe1] hover:text-black transition">{activeSlide.cta}</a>
            </div>
            <img src={activeSlide.img} alt={activeSlide.title} className="w-72 h-72 md:w-96 md:h-96 object-cover rounded-t-full shadow-lg" />
          </div>
        </section>
      )}

      <section id="trending" className="max-w-7xl mx-auto px-4 py-14 w-full">
        <h2 className="text-xl font-semibold tracking-wider text-center mb-2">TOP RATED BY CATEGORY</h2>
        <p className="text-xs text-neutral-500 text-center mb-6">Highest-reviewed products automatically appear first</p>
        <div className="flex justify-center flex-wrap gap-2 mb-8">
          {categories.map(c => (
            <button key={c} onClick={() => setFilter(c)} className={`px-4 py-1.5 rounded-full text-xs capitalize border ${filter === c ? 'border-black bg-white text-black font-medium' : 'border-transparent bg-[#f6f6f8] text-neutral-500'}`}>{c}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          {filtered.map(p => (
            <article key={p.id} className="group">
              <div className="relative overflow-hidden bg-[#f6f6f8] aspect-[3/4]">
                {p.badge && <span className={`absolute top-3 left-3 z-10 w-10 h-10 rounded-full text-[10px] font-semibold text-white flex items-center justify-center ${p.badgeType === 'new' ? 'bg-green-500' : 'bg-orange-500'}`}>{p.badge}</span>}
                <img src={p.img} alt={p.title} className="w-full h-full object-cover group-hover:scale-105 transition duration-500" loading="lazy" />
                <div className="absolute top-3 right-3 flex flex-col gap-2 opacity-0 group-hover:opacity-100 transition">
                  <button onClick={() => toggleWish(p.id)} className={`w-8 h-8 rounded-full shadow flex items-center justify-center ${wishlist.includes(p.id) ? 'bg-[#e91e63] text-white' : 'bg-white text-black'}`}><Heart className="w-3.5 h-3.5" /></button>
                  <button onClick={() => { setQuickView(p); setSelectedSize('M'); }} className="w-8 h-8 rounded-full bg-white text-black shadow flex items-center justify-center"><Eye className="w-3.5 h-3.5" /></button>
                </div>
                <button onClick={() => addToCart(p)} className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-white text-black text-xs font-semibold px-5 py-2 rounded-full shadow opacity-0 group-hover:opacity-100 hover:bg-black hover:text-white transition whitespace-nowrap">+ Add to Cart</button>
              </div>
              <div className="pt-3">
                <h3 className="text-sm font-medium cursor-pointer" onClick={() => setQuickView(p)}>{p.title}</h3>
                <div className="flex items-center gap-1 text-[11px] text-neutral-600 mt-0.5">
                  <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                  <span className="font-medium">{(p.rating || 0).toFixed(1)}</span>
                  <span className="text-neutral-400">({p.reviewCount || 0})</span>
                  <span className="text-neutral-300 mx-1">&middot;</span>
                  <span className="text-neutral-400 truncate">{p.sellerName || 'Dainik Official'}</span>
                </div>
                <p className="text-sm text-neutral-600 mt-0.5">{p.oldPrice && <span className="line-through mr-2">{formatINR(p.oldPrice)}</span>}<span className={p.oldPrice ? 'text-[#e91e63] font-semibold' : ''}>{formatINR(p.price)}</span></p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {bestSellers.length > 0 && (
        <section id="bestseller" className="max-w-7xl mx-auto px-4 py-10 w-full">
          <h2 className="text-xl font-semibold tracking-wider text-center mb-8">BEST SELLER</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {bestSellers.map(p => (
              <article key={p.id} className="group">
                <div className="relative overflow-hidden bg-[#f6f6f8] aspect-[3/4]">
                  <img src={p.img} alt={p.title} className="w-full h-full object-cover group-hover:scale-105 transition duration-500" loading="lazy" />
                  <button onClick={() => addToCart(p)} className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-white text-black text-xs font-semibold px-5 py-2 rounded-full shadow opacity-0 group-hover:opacity-100 hover:bg-black hover:text-white transition whitespace-nowrap">+ Add to Cart</button>
                </div>
                <div className="pt-3"><h3 className="text-sm font-medium">{p.title}</h3><p className="text-sm text-neutral-500">{formatINR(p.price)}</p></div>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="border-t border-b border-neutral-200 py-10 mt-8">
        <div className="max-w-7xl mx-auto px-4 grid grid-cols-2 lg:grid-cols-4 gap-6 text-sm">
          <div className="flex gap-3"><Truck className="w-6 h-6 text-neutral-400" /><div><strong>FREE SHIPPING</strong><p className="text-xs text-neutral-500">Above {formatINR(settings?.freeShippingAbove || 2000)}</p></div></div>
          <div className="flex gap-3"><Headphones className="w-6 h-6 text-neutral-400" /><div><strong>SUPPORT 24/7</strong><p className="text-xs text-neutral-500">Always here to help</p></div></div>
          <div className="flex gap-3"><RotateCcw className="w-6 h-6 text-neutral-400" /><div><strong>30 DAYS RETURN</strong><p className="text-xs text-neutral-500">Easy exchanges</p></div></div>
          <div className="flex gap-3"><ShieldCheck className="w-6 h-6 text-neutral-400" /><div><strong>100% SECURE</strong><p className="text-xs text-neutral-500">Protected checkout</p></div></div>
        </div>
      </section>

      <footer className="bg-[#f6f6f8] pt-10 pb-6 mt-auto">
        <div className="max-w-7xl mx-auto px-4 grid grid-cols-1 md:grid-cols-2 gap-8 pb-6">
          <div><div className="text-2xl font-bold mb-2">{settings?.storeName || 'Dainik'}</div><p className="text-xs text-neutral-500">{settings?.storeTagline}</p></div>
          <form onSubmit={handleNewsletter} className="max-w-md md:ml-auto w-full">
            <h4 className="text-sm font-semibold mb-2">Newsletter</h4>
            <div className="flex border border-black rounded-full overflow-hidden bg-white">
              <input type="email" required value={newsEmail} onChange={e => setNewsEmail(e.target.value)} placeholder="Enter email..." className="flex-1 px-4 py-2 text-xs outline-none" />
              <button type="submit" className="bg-[#222] text-white text-xs px-5">Subscribe</button>
            </div>
            {newsMsg && <p className="text-xs text-green-600 mt-1">{newsMsg}</p>}
          </form>
        </div>
        <div className="text-center text-xs text-neutral-500 border-t border-neutral-200 pt-4 px-4">
          &copy; 2026 {settings?.storeName || 'Dainik'}. All Rights Reserved. &nbsp;|&nbsp; Built by <strong>Abhigraphics &amp; IT</strong> &nbsp;&middot;&nbsp; Contact: <a href="tel:8858115318" className="font-medium text-neutral-700 hover:underline">8858115318</a>
        </div>
      </footer>

      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-black/40" onClick={() => setCartOpen(false)} />
          <aside className="relative bg-white w-full max-w-sm h-full flex flex-col shadow-xl">
            <div className="p-4 border-b flex justify-between items-center"><h3 className="font-semibold">Cart</h3><button onClick={() => setCartOpen(false)}><X className="w-5 h-5" /></button></div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {cart.length === 0 ? <p className="text-sm text-neutral-500 text-center mt-10">Cart is empty</p> : cart.map(i => (
                <div key={`${i.product.id}-${i.size}`} className="flex gap-3 border-b pb-3">
                  <img src={i.product.img} alt={i.product.title} className="w-14 h-18 object-cover" />
                  <div className="flex-1 text-sm">
                    <p className="font-medium">{i.product.title}</p>
                    <p className="text-xs text-neutral-500">Size {i.size} &middot; {formatINR(i.product.price)}</p>
                    <div className="inline-flex items-center border mt-1"><button onClick={() => updateQty(i.product.id, i.size, -1)} className="px-2">-</button><span className="px-2 text-xs">{i.qty}</span><button onClick={() => updateQty(i.product.id, i.size, 1)} className="px-2">+</button></div>
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={handleCheckout} className="p-4 border-t space-y-2">
              <div className="flex justify-between font-semibold text-sm"><span>Subtotal</span><span>{formatINR(subtotal)}</span></div>
              <input required placeholder="Full Name" value={custName} onChange={e => setCustName(e.target.value)} className="w-full border px-3 py-1.5 text-xs" />
              <input required placeholder="Mobile Number" value={custPhone} onChange={e => setCustPhone(e.target.value)} className="w-full border px-3 py-1.5 text-xs" />
              <input required placeholder="Delivery Address" value={custAddr} onChange={e => setCustAddr(e.target.value)} className="w-full border px-3 py-1.5 text-xs" />
              <button type="submit" className="w-full bg-[#222] text-white py-2.5 rounded-full text-sm">Place Order</button>
            </form>
          </aside>
        </div>
      )}

      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setSearchOpen(false)} />
          <div className="relative bg-white w-full max-w-lg p-5 shadow-xl max-h-[70vh] overflow-y-auto">
            <div className="flex justify-between mb-3"><h3 className="font-semibold">Search</h3><button onClick={() => setSearchOpen(false)}><X className="w-5 h-5" /></button></div>
            <input autoFocus value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search products..." className="w-full border px-3 py-2 text-sm mb-3" />
            {products.filter(p => p.title.toLowerCase().includes(searchQuery.toLowerCase())).map(p => (
              <div key={p.id} onClick={() => { setQuickView(p); setSearchOpen(false); }} className="flex items-center gap-3 p-1 hover:bg-neutral-50 cursor-pointer">
                <img src={p.img} alt={p.title} className="w-10 h-12 object-cover" /><div><p className="text-sm font-medium">{p.title}</p><p className="text-xs text-neutral-500">{formatINR(p.price)}</p></div>
              </div>
            ))}
          </div>
        </div>
      )}

      {quickView && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setQuickView(null)} />
          <div className="relative bg-white w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 shadow-xl">
            <button onClick={() => setQuickView(null)} className="absolute top-3 right-3"><X className="w-5 h-5" /></button>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <img src={quickView.img} alt={quickView.title} className="w-full h-80 object-cover rounded" />
              <div className="flex flex-col justify-center">
                <p className="text-xs uppercase text-neutral-500">{quickView.category} &middot; {quickView.sellerName || 'Dainik Official'}</p>
                <h2 className="text-xl font-bold mt-1">{quickView.title}</h2>
                <div className="flex items-center gap-1 text-xs mt-1">
                  <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                  <strong>{(quickView.rating || 0).toFixed(1)}</strong>
                  <span className="text-neutral-500">({quickView.reviewCount || 0} reviews)</span>
                </div>
                <p className="text-xs text-neutral-600 mt-2">{quickView.description}</p>
                <p className="text-lg font-semibold mt-3 mb-4">{formatINR(quickView.price)}</p>
                <div className="flex gap-2 mb-4">{['S', 'M', 'L', 'XL'].map(s => <button key={s} onClick={() => setSelectedSize(s)} className={`px-3 py-1 border text-xs ${selectedSize === s ? 'bg-black text-white' : ''}`}>{s}</button>)}</div>
                <button onClick={() => { addToCart(quickView, selectedSize); setQuickView(null); setCartOpen(true); }} className="w-full bg-[#222] text-white py-2.5 rounded-full text-sm">Add to Cart</button>
              </div>
            </div>

            <div className="mt-6 pt-5 border-t grid grid-cols-1 md:grid-cols-2 gap-6">
              <form onSubmit={handleReviewSubmit} className="space-y-2 text-sm">
                <h3 className="font-semibold">Write a Review</h3>
                <input required placeholder="Your Name" value={revName} onChange={e => setRevName(e.target.value)} className="w-full border rounded px-3 py-1.5 text-xs" />
                <select value={revRating} onChange={e => setRevRating(Number(e.target.value))} className="w-full border rounded px-3 py-1.5 text-xs bg-white">
                  <option value={5}>5 Stars — Excellent</option>
                  <option value={4}>4 Stars — Good</option>
                  <option value={3}>3 Stars — Average</option>
                  <option value={2}>2 Stars — Poor</option>
                  <option value={1}>1 Star — Very Poor</option>
                </select>
                <textarea required placeholder="Share your experience..." value={revComment} onChange={e => setRevComment(e.target.value)} className="w-full border rounded px-3 py-1.5 text-xs" rows={2} />
                <button type="submit" className="bg-black text-white text-xs px-4 py-2 rounded-full">Submit Review</button>
              </form>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                <h3 className="font-semibold text-sm">Customer Reviews</h3>
                {(!quickView.reviews || quickView.reviews.length === 0) ? (
                  <p className="text-xs text-neutral-400">No reviews yet. Be the first to review!</p>
                ) : quickView.reviews.map((r, i) => (
                  <div key={i} className="border rounded p-2 text-xs">
                    <div className="flex justify-between"><strong>{r.reviewerName}</strong><span className="text-amber-600">{'★'.repeat(r.rating)}</span></div>
                    <p className="text-neutral-600 mt-1">{r.comment}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-black text-white text-xs px-5 py-2.5 rounded-full shadow-lg z-50">{toast}</div>}
    </div>
  );
}

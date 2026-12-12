import { useEffect, useState } from 'react';
import { KeyRound, Lock, MessageSquareWarning, Package, Pencil, Plus, RefreshCw, Settings, ShoppingBag, Star, Store, Tags, Trash2, Users, X } from 'lucide-react';

const API = import.meta.env.VITE_API_URL || '';
const formatINR = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

interface Review { _id?: string; reviewerName: string; rating: number; comment: string; createdAt?: string; }
interface Product {
  id: string; title: string; price: number; oldPrice: number | null;
  category: string; section: string; badge: string | null; stock: number;
  description?: string; img: string; sellerName?: string; approved?: boolean;
  rating?: number; reviewCount?: number; reviews?: Review[];
}
interface Seller { id: string; name: string; businessName: string; email: string; phone: string; status: string; }
interface Order { orderId: string; createdAt: string; status: string; customerName: string; customerPhone: string; items: { title: string; qty: number }[]; total: number; }
interface HeroSlide { kicker: string; title: string; cta: string; img: string; }
interface StoreSettings { storeName: string; storeTagline: string; promoText: string; promoEnabled: boolean; phone: string; email: string; freeShippingAbove: number; shippingCharge: number; heroSlides: HeroSlide[]; }

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('dainik_admin_token_v3') || '');
  const [otpStep, setOtpStep] = useState<'request' | 'verify'>('request');
  const [otpInput, setOtpInput] = useState('');
  const [sending, setSending] = useState(false);
  const [authed, setAuthed] = useState(Boolean(sessionStorage.getItem('dainik_admin_token_v3')));
  const [tab, setTab] = useState<'products' | 'sellers' | 'orders' | 'categories' | 'settings' | 'newsletter'>('products');
  const [msg, setMsg] = useState('');

  const [products, setProducts] = useState<Product[]>([]);
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [subscribers, setSubscribers] = useState<{ email: string; subscribedAt: string }[]>([]);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [newCat, setNewCat] = useState('');
  const [form, setForm] = useState({ title: '', price: '', oldPrice: '', category: 'women', section: 'trending', badge: '', stock: '20', img: '', description: '' });

  // Edit Product & Review Moderation modals
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [reviewProduct, setReviewProduct] = useState<Product | null>(null);
  // Seller Password Reset modal
  const [resetSeller, setResetSeller] = useState<Seller | null>(null);
  const [newSellerPwd, setNewSellerPwd] = useState('');

  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

  async function loadAll(activeToken: string) {
    const h = { Authorization: `Bearer ${activeToken}` };
    try {
      const [p, sl, o, c, s, n] = await Promise.all([
        fetch(`${API}/api/admin/products`, { headers: h }).then(r => { if (!r.ok) throw new Error(); return r.json(); }),
        fetch(`${API}/api/admin/sellers`, { headers: h }).then(r => r.json()),
        fetch(`${API}/api/orders`, { headers: h }).then(r => r.json()),
        fetch(`${API}/api/categories`).then(r => r.json()),
        fetch(`${API}/api/settings`).then(r => r.json()),
        fetch(`${API}/api/newsletter`, { headers: h }).then(r => r.json())
      ]);
      setProducts(p); setSellers(sl); setOrders(o); setCategories(c); setSettings(s); setSubscribers(n);
    } catch {
      setAuthed(false); setToken(''); sessionStorage.removeItem('dainik_admin_token_v3');
    }
  }

  useEffect(() => { if (authed && token) loadAll(token); }, [authed, token]);

  async function sendOtp() {
    setSending(true); setMsg('');
    try {
      const res = await fetch(`${API}/api/admin/send-otp`, { method: 'POST' });
      const data = await res.json();
      if (res.ok) { setOtpStep('verify'); setMsg(data.message || 'OTP sent.'); }
      else setMsg(data.error || 'Failed to send OTP.');
    } catch { setMsg('Cannot reach API server.'); } finally { setSending(false); }
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault(); setMsg('');
    const res = await fetch(`${API}/api/admin/verify-otp`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ otp: otpInput.trim() }) });
    const data = await res.json();
    if (res.ok && data.token) { sessionStorage.setItem('dainik_admin_token_v3', data.token); setToken(data.token); setAuthed(true); setOtpInput(''); setOtpStep('request'); }
    else setMsg(data.error || 'Invalid OTP.');
  }

  async function addProduct(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`${API}/api/products`, { method: 'POST', headers, body: JSON.stringify({ ...form, price: Number(form.price), oldPrice: form.oldPrice ? Number(form.oldPrice) : null, stock: Number(form.stock) }) });
    if (res.ok) { setForm({ title: '', price: '', oldPrice: '', category: categories[0] || 'women', section: 'trending', badge: '', stock: '20', img: '', description: '' }); setMsg('Product added!'); loadAll(token); }
  }

  async function saveEditProduct(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProduct) return;
    const res = await fetch(`${API}/api/products/${editingProduct.id}`, {
      method: 'PUT', headers,
      body: JSON.stringify({
        title: editingProduct.title,
        price: Number(editingProduct.price),
        oldPrice: editingProduct.oldPrice ? Number(editingProduct.oldPrice) : null,
        category: editingProduct.category,
        section: editingProduct.section,
        badge: editingProduct.badge || null,
        stock: Number(editingProduct.stock),
        description: editingProduct.description || '',
        img: editingProduct.img,
        approved: Boolean(editingProduct.approved)
      })
    });
    if (res.ok) {
      setEditingProduct(null);
      setMsg('Product updated!');
      loadAll(token);
    } else setMsg('Failed to update product.');
  }

  async function deleteReview(productId: string, reviewId: string) {
    const res = await fetch(`${API}/api/admin/products/${productId}/reviews/${reviewId}`, { method: 'DELETE', headers });
    if (res.ok) {
      const updated = await res.json();
      setReviewProduct(updated);
      setProducts(prev => prev.map(p => p.id === updated.id ? updated : p));
      setMsg('Review deleted and rating recalculated.');
    }
  }

  async function submitSellerPasswordReset(e: React.FormEvent) {
    e.preventDefault();
    if (!resetSeller) return;
    const res = await fetch(`${API}/api/admin/sellers/${resetSeller.id}/password`, {
      method: 'PATCH', headers,
      body: JSON.stringify({ newPassword: newSellerPwd })
    });
    const data = await res.json();
    if (res.ok) {
      setMsg(data.message || 'Password reset!');
      setResetSeller(null);
      setNewSellerPwd('');
    } else setMsg(data.error || 'Failed to reset password.');
  }

  async function deleteProduct(id: string) { await fetch(`${API}/api/products/${id}`, { method: 'DELETE', headers }); loadAll(token); }
  async function updateSellerStatus(id: string, status: string) { await fetch(`${API}/api/admin/sellers/${id}/status`, { method: 'PATCH', headers, body: JSON.stringify({ status }) }); loadAll(token); }
  async function updateOrderStatus(orderId: string, status: string) { await fetch(`${API}/api/orders/${orderId}/status`, { method: 'PATCH', headers, body: JSON.stringify({ status }) }); loadAll(token); }
  async function addCategory(e: React.FormEvent) { e.preventDefault(); await fetch(`${API}/api/categories`, { method: 'POST', headers, body: JSON.stringify({ name: newCat }) }); setNewCat(''); loadAll(token); }
  async function deleteCategory(name: string) { await fetch(`${API}/api/categories/${encodeURIComponent(name)}`, { method: 'DELETE', headers }); loadAll(token); }
  async function saveSettings(e: React.FormEvent) { e.preventDefault(); if (!settings) return; await fetch(`${API}/api/settings`, { method: 'PUT', headers, body: JSON.stringify(settings) }); setMsg('Store settings saved & live!'); loadAll(token); }

  if (!authed) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#0f172a]">
        <div className="bg-white p-8 rounded-xl shadow-xl w-full max-w-sm">
          <div className="flex items-center gap-2 mb-2"><Lock className="w-5 h-5 text-blue-600" /><h1 className="text-xl font-bold">Dainik Admin Portal</h1></div>
          <p className="text-xs text-neutral-500 mb-5">Platform Owner Control — OTP Protected</p>
          {otpStep === 'request' ? (
            <button onClick={sendOtp} disabled={sending} className="w-full bg-blue-600 text-white py-2.5 rounded-lg text-sm font-medium">{sending ? 'Sending OTP...' : 'Send OTP to Admin Email'}</button>
          ) : (
            <form onSubmit={verifyOtp} className="space-y-3">
              <input maxLength={6} value={otpInput} onChange={e => setOtpInput(e.target.value.replace(/\D/g, ''))} placeholder="Enter 6-digit OTP" className="w-full border rounded-lg px-3 py-2 text-sm text-center tracking-[0.4em] font-semibold" required />
              <button type="submit" className="w-full bg-blue-600 text-white py-2.5 rounded-lg text-sm font-medium">Verify &amp; Sign In</button>
              <button type="button" onClick={sendOtp} className="w-full text-xs text-blue-600 hover:underline">Resend OTP</button>
            </form>
          )}
          {msg && <p className="text-xs mt-3 text-blue-600">{msg}</p>}
          <p className="text-[11px] text-neutral-400 text-center mt-6 pt-4 border-t">Abhigraphics &amp; IT &middot; 8858115318</p>
        </div>
      </div>
    );
  }

  const revenue = orders.reduce((s, o) => s + o.total, 0);

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      <aside className="w-full md:w-60 bg-[#0f172a] text-white p-4 flex flex-col shrink-0">
        <div className="text-lg font-bold mb-1">Dainik Admin</div>
        <p className="text-[11px] text-slate-400 mb-6">Master Marketplace Panel</p>
        <nav className="space-y-1 flex-1 text-sm">
          <button onClick={() => setTab('products')} className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg ${tab === 'products' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}><Package className="w-4 h-4" /> Products ({products.length})</button>
          <button onClick={() => setTab('sellers')} className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg ${tab === 'sellers' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}><Store className="w-4 h-4" /> Sellers ({sellers.length})</button>
          <button onClick={() => setTab('orders')} className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg ${tab === 'orders' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}><ShoppingBag className="w-4 h-4" /> Orders ({orders.length})</button>
          <button onClick={() => setTab('categories')} className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg ${tab === 'categories' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}><Tags className="w-4 h-4" /> Categories</button>
          <button onClick={() => setTab('settings')} className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg ${tab === 'settings' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}><Settings className="w-4 h-4" /> Dynamic Site</button>
          <button onClick={() => setTab('newsletter')} className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg ${tab === 'newsletter' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}><Users className="w-4 h-4" /> Subscribers</button>
        </nav>
        <div className="mt-4 pt-4 border-t border-slate-800 text-[11px] text-slate-400">
          <p className="mb-2">Abhigraphics &amp; IT &middot; 8858115318</p>
          <button onClick={() => { sessionStorage.removeItem('dainik_admin_token_v3'); setToken(''); setAuthed(false); setOtpStep('request'); }} className="text-xs text-slate-300 hover:text-white">Logout</button>
        </div>
      </aside>

      <main className="flex-1 p-6 overflow-x-auto">
        <div className="flex justify-between items-center mb-4">
          <h2 className="text-xl font-bold capitalize">{tab} Management</h2>
          <button onClick={() => loadAll(token)} className="flex items-center gap-1 text-xs bg-white border px-3 py-1.5 rounded-lg"><RefreshCw className="w-3.5 h-3.5" /> Refresh</button>
        </div>
        {msg && <div className="mb-4 text-xs bg-blue-50 border border-blue-200 text-blue-800 px-3 py-2 rounded-lg flex justify-between items-center"><span>{msg}</span><button onClick={() => setMsg('')}><X className="w-3.5 h-3.5" /></button></div>}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
          <div className="bg-white p-4 rounded-xl border"><p className="text-xs text-neutral-500">Products</p><p className="text-2xl font-bold">{products.length}</p></div>
          <div className="bg-white p-4 rounded-xl border"><p className="text-xs text-neutral-500">Sellers</p><p className="text-2xl font-bold">{sellers.length}</p></div>
          <div className="bg-white p-4 rounded-xl border"><p className="text-xs text-neutral-500">Orders</p><p className="text-2xl font-bold">{orders.length}</p></div>
          <div className="bg-white p-4 rounded-xl border"><p className="text-xs text-neutral-500">Revenue</p><p className="text-2xl font-bold text-emerald-600">{formatINR(revenue)}</p></div>
        </div>

        {tab === 'products' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={addProduct} className="bg-white p-5 rounded-xl border space-y-3 h-fit text-sm">
              <h3 className="font-semibold flex items-center gap-1"><Plus className="w-4 h-4" /> Add Official Product</h3>
              <input required placeholder="Title" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} className="w-full border rounded px-3 py-2" />
              <div className="grid grid-cols-2 gap-2">
                <input required type="number" placeholder="Price (₹)" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} className="w-full border rounded px-3 py-2" />
                <input type="number" placeholder="Old Price (₹)" value={form.oldPrice} onChange={e => setForm({ ...form, oldPrice: e.target.value })} className="w-full border rounded px-3 py-2" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} className="w-full border rounded px-3 py-2 bg-white">{categories.map(c => <option key={c} value={c}>{c}</option>)}</select>
                <select value={form.section} onChange={e => setForm({ ...form, section: e.target.value })} className="w-full border rounded px-3 py-2 bg-white"><option value="trending">Trending</option><option value="bestseller">Best Seller</option></select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input placeholder="Badge (New / -20%)" value={form.badge} onChange={e => setForm({ ...form, badge: e.target.value })} className="w-full border rounded px-3 py-2" />
                <input type="number" placeholder="Stock" value={form.stock} onChange={e => setForm({ ...form, stock: e.target.value })} className="w-full border rounded px-3 py-2" />
              </div>
              <input placeholder="Image URL" value={form.img} onChange={e => setForm({ ...form, img: e.target.value })} className="w-full border rounded px-3 py-2" />
              <textarea placeholder="Description" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} className="w-full border rounded px-3 py-2" rows={2} />
              <button type="submit" className="w-full bg-blue-600 text-white py-2 rounded-lg font-medium">Add Product</button>
            </form>
            <div className="lg:col-span-2 bg-white rounded-xl border overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-neutral-50 border-b text-xs uppercase text-neutral-500"><tr><th className="p-3">Product</th><th className="p-3">Seller</th><th className="p-3">Price</th><th className="p-3">Reviews</th><th className="p-3">Live</th><th className="p-3 text-right">Actions</th></tr></thead>
                <tbody className="divide-y">{products.map(p => (
                  <tr key={p.id}>
                    <td className="p-3 flex items-center gap-2"><img src={p.img} className="w-9 h-11 object-cover rounded" />{p.title}</td>
                    <td className="p-3 text-xs">{p.sellerName || 'Dainik Official'}</td>
                    <td className="p-3 font-medium">{formatINR(p.price)}</td>
                    <td className="p-3 text-xs">
                      <button onClick={() => setReviewProduct(p)} className="inline-flex items-center gap-1 text-blue-600 hover:underline">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />{(p.rating || 0).toFixed(1)} ({p.reviewCount || 0})
                      </button>
                    </td>
                    <td className="p-3 text-xs">{p.approved ? 'Yes' : 'Pending'}</td>
                    <td className="p-3 text-right whitespace-nowrap space-x-2">
                      <button onClick={() => setEditingProduct({ ...p })} title="Edit Product" className="text-blue-600"><Pencil className="w-4 h-4 inline" /></button>
                      <button onClick={() => setReviewProduct(p)} title="Moderate Reviews" className="text-amber-600"><MessageSquareWarning className="w-4 h-4 inline" /></button>
                      <button onClick={() => deleteProduct(p.id)} title="Delete Product" className="text-red-500"><Trash2 className="w-4 h-4 inline" /></button>
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'sellers' && (
          <div className="bg-white rounded-xl border overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-neutral-50 border-b text-xs uppercase text-neutral-500"><tr><th className="p-3">Business</th><th className="p-3">Owner</th><th className="p-3">Contact</th><th className="p-3">Status</th><th className="p-3 text-right">Security</th></tr></thead>
              <tbody className="divide-y">{sellers.map(s => (
                <tr key={s.id}>
                  <td className="p-3 font-medium">{s.businessName}</td>
                  <td className="p-3">{s.name}</td>
                  <td className="p-3 text-xs">{s.email}<br />{s.phone}</td>
                  <td className="p-3"><select value={s.status} onChange={e => updateSellerStatus(s.id, e.target.value)} className="border rounded px-2 py-1 text-xs"><option value="pending">pending</option><option value="approved">approved</option><option value="suspended">suspended</option></select></td>
                  <td className="p-3 text-right">
                    <button onClick={() => { setResetSeller(s); setNewSellerPwd(''); }} className="inline-flex items-center gap-1 text-xs bg-slate-100 hover:bg-slate-200 px-2.5 py-1 rounded border">
                      <KeyRound className="w-3.5 h-3.5" /> Reset Password
                    </button>
                  </td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}

        {tab === 'orders' && (
          <div className="bg-white rounded-xl border overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-neutral-50 border-b text-xs uppercase text-neutral-500"><tr><th className="p-3">Order ID</th><th className="p-3">Customer</th><th className="p-3">Items</th><th className="p-3">Total</th><th className="p-3">Status</th></tr></thead>
              <tbody className="divide-y">{orders.map(o => (
                <tr key={o.orderId}><td className="p-3 font-medium">{o.orderId}</td><td className="p-3">{o.customerName}<div className="text-xs text-neutral-500">{o.customerPhone}</div></td><td className="p-3 text-xs">{o.items.map(i => `${i.title} x${i.qty}`).join(', ')}</td><td className="p-3 font-semibold">{formatINR(o.total)}</td><td className="p-3"><select value={o.status} onChange={e => updateOrderStatus(o.orderId, e.target.value)} className="border rounded px-2 py-1 text-xs"><option>Pending</option><option>Packed</option><option>Shipped</option><option>Delivered</option><option>Cancelled</option></select></td></tr>
              ))}</tbody>
            </table>
          </div>
        )}

        {tab === 'categories' && (
          <div className="bg-white p-6 rounded-xl border max-w-md space-y-4">
            <form onSubmit={addCategory} className="flex gap-2">
              <input required value={newCat} onChange={e => setNewCat(e.target.value)} placeholder="New category name" className="flex-1 border rounded px-3 py-2 text-sm" />
              <button type="submit" className="bg-blue-600 text-white px-4 rounded text-sm">Add</button>
            </form>
            <div className="space-y-2">{categories.map(c => (
              <div key={c} className="flex justify-between items-center border px-3 py-2 rounded text-sm capitalize"><span>{c}</span><button onClick={() => deleteCategory(c)} className="text-red-500"><Trash2 className="w-4 h-4" /></button></div>
            ))}</div>
          </div>
        )}

        {tab === 'settings' && settings && (
          <form onSubmit={saveSettings} className="bg-white p-6 rounded-xl border max-w-2xl space-y-3 text-sm">
            <h3 className="font-semibold text-base">Dynamic Storefront Controls</h3>
            <label className="block">Store Name<input value={settings.storeName} onChange={e => setSettings({ ...settings, storeName: e.target.value })} className="w-full border rounded px-3 py-2 mt-1" /></label>
            <label className="block">Tagline<input value={settings.storeTagline} onChange={e => setSettings({ ...settings, storeTagline: e.target.value })} className="w-full border rounded px-3 py-2 mt-1" /></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={settings.promoEnabled} onChange={e => setSettings({ ...settings, promoEnabled: e.target.checked })} /> Enable Top Promo Banner</label>
            <label className="block">Promo Banner Text<input value={settings.promoText} onChange={e => setSettings({ ...settings, promoText: e.target.value })} className="w-full border rounded px-3 py-2 mt-1" /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">Phone<input value={settings.phone} onChange={e => setSettings({ ...settings, phone: e.target.value })} className="w-full border rounded px-3 py-2 mt-1" /></label>
              <label className="block">Email<input value={settings.email} onChange={e => setSettings({ ...settings, email: e.target.value })} className="w-full border rounded px-3 py-2 mt-1" /></label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">Free Shipping Above (₹)<input type="number" value={settings.freeShippingAbove} onChange={e => setSettings({ ...settings, freeShippingAbove: Number(e.target.value) })} className="w-full border rounded px-3 py-2 mt-1" /></label>
              <label className="block">Shipping Charge (₹)<input type="number" value={settings.shippingCharge} onChange={e => setSettings({ ...settings, shippingCharge: Number(e.target.value) })} className="w-full border rounded px-3 py-2 mt-1" /></label>
            </div>
            <button type="submit" className="bg-blue-600 text-white px-6 py-2 rounded-lg font-medium">Save &amp; Update Live Store</button>
          </form>
        )}

        {tab === 'newsletter' && (
          <div className="bg-white rounded-xl border max-w-lg overflow-hidden">
            <table className="w-full text-sm text-left">
              <thead className="bg-neutral-50 border-b text-xs uppercase text-neutral-500"><tr><th className="p-3">Email</th><th className="p-3">Subscribed At</th></tr></thead>
              <tbody className="divide-y">{subscribers.map(s => (
                <tr key={s.email}><td className="p-3">{s.email}</td><td className="p-3 text-xs text-neutral-500">{new Date(s.subscribedAt).toLocaleString()}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </main>

      {/* Inline Product Edit Modal */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <form onSubmit={saveEditProduct} className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6 space-y-3 text-sm max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center"><h3 className="font-bold text-base">Edit Product</h3><button type="button" onClick={() => setEditingProduct(null)}><X className="w-5 h-5" /></button></div>
            <label className="block">Title<input required value={editingProduct.title} onChange={e => setEditingProduct({ ...editingProduct, title: e.target.value })} className="w-full border rounded px-3 py-1.5 mt-1" /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">Price (₹)<input required type="number" value={editingProduct.price} onChange={e => setEditingProduct({ ...editingProduct, price: Number(e.target.value) })} className="w-full border rounded px-3 py-1.5 mt-1" /></label>
              <label className="block">Old Price (₹)<input type="number" value={editingProduct.oldPrice ?? ''} onChange={e => setEditingProduct({ ...editingProduct, oldPrice: e.target.value ? Number(e.target.value) : null })} className="w-full border rounded px-3 py-1.5 mt-1" /></label>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="block">Category<select value={editingProduct.category} onChange={e => setEditingProduct({ ...editingProduct, category: e.target.value })} className="w-full border rounded px-2 py-1.5 mt-1 bg-white">{categories.map(c => <option key={c} value={c}>{c}</option>)}</select></label>
              <label className="block">Section<select value={editingProduct.section} onChange={e => setEditingProduct({ ...editingProduct, section: e.target.value })} className="w-full border rounded px-2 py-1.5 mt-1 bg-white"><option value="trending">Trending</option><option value="bestseller">Best Seller</option></select></label>
              <label className="block">Stock<input type="number" value={editingProduct.stock} onChange={e => setEditingProduct({ ...editingProduct, stock: Number(e.target.value) })} className="w-full border rounded px-2 py-1.5 mt-1" /></label>
            </div>
            <label className="block">Badge<input value={editingProduct.badge ?? ''} onChange={e => setEditingProduct({ ...editingProduct, badge: e.target.value })} className="w-full border rounded px-3 py-1.5 mt-1" /></label>
            <label className="block">Image URL / Base64<input value={editingProduct.img} onChange={e => setEditingProduct({ ...editingProduct, img: e.target.value })} className="w-full border rounded px-3 py-1.5 mt-1" /></label>
            <label className="block">Description<textarea value={editingProduct.description ?? ''} onChange={e => setEditingProduct({ ...editingProduct, description: e.target.value })} className="w-full border rounded px-3 py-1.5 mt-1" rows={3} /></label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={Boolean(editingProduct.approved)} onChange={e => setEditingProduct({ ...editingProduct, approved: e.target.checked })} /> Live on Storefront (approved)</label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingProduct(null)} className="px-4 py-2 border rounded-lg">Cancel</button>
              <button type="submit" className="px-5 py-2 bg-blue-600 text-white rounded-lg font-medium">Save Changes</button>
            </div>
          </form>
        </div>
      )}

      {/* Review Moderation Modal */}
      {reviewProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="font-bold text-base">Moderate Reviews</h3>
                <p className="text-xs text-neutral-500">{reviewProduct.title} &middot; {(reviewProduct.rating || 0).toFixed(1)}★ ({reviewProduct.reviewCount || 0})</p>
              </div>
              <button onClick={() => setReviewProduct(null)}><X className="w-5 h-5" /></button>
            </div>
            {(!reviewProduct.reviews || reviewProduct.reviews.length === 0) ? (
              <p className="text-xs text-neutral-400">No reviews on this product.</p>
            ) : (
              <div className="space-y-2">
                {reviewProduct.reviews.map(r => (
                  <div key={r._id || r.reviewerName + r.comment} className="border rounded-lg p-3 text-xs flex justify-between gap-3">
                    <div>
                      <div className="font-semibold">{r.reviewerName} <span className="text-amber-500 ml-1">{'★'.repeat(r.rating)}</span></div>
                      <p className="text-neutral-600 mt-1">{r.comment}</p>
                    </div>
                    {r._id && (
                      <button onClick={() => deleteReview(reviewProduct.id, r._id!)} title="Delete Review" className="text-red-500 shrink-0"><Trash2 className="w-4 h-4" /></button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Seller Password Reset Modal */}
      {resetSeller && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <form onSubmit={submitSellerPasswordReset} className="bg-white rounded-xl shadow-xl w-full max-w-sm p-6 space-y-3 text-sm">
            <div className="flex justify-between items-center"><h3 className="font-bold text-base">Reset Seller Password</h3><button type="button" onClick={() => setResetSeller(null)}><X className="w-5 h-5" /></button></div>
            <p className="text-xs text-neutral-500">Set a new password for <strong>{resetSeller.businessName}</strong> ({resetSeller.email}).</p>
            <input required minLength={6} type="password" placeholder="New password (min 6 chars)" value={newSellerPwd} onChange={e => setNewSellerPwd(e.target.value)} className="w-full border rounded px-3 py-2" />
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setResetSeller(null)} className="px-4 py-1.5 border rounded-lg">Cancel</button>
              <button type="submit" className="px-4 py-1.5 bg-blue-600 text-white rounded-lg font-medium">Update Password</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

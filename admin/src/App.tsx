import { useEffect, useState } from 'react';
import { Lock, Package, Plus, RefreshCw, Settings, ShoppingBag, Tags, Trash2, Users } from 'lucide-react';

interface Product {
  id: string;
  title: string;
  price: number;
  oldPrice: number | null;
  category: string;
  section: string;
  badge: string | null;
  stock: number;
  img: string;
}

interface Order {
  orderId: string;
  createdAt: string;
  status: string;
  customerName: string;
  customerPhone: string;
  items: { title: string; qty: number }[];
  total: number;
}

interface StoreSettings {
  storeName: string;
  storeTagline: string;
  promoText: string;
  promoEnabled: boolean;
  phone: string;
  email: string;
  freeShippingAbove: number;
  shippingCharge: number;
}

const formatINR = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('dainik_admin_token_5174') || '');
  const [otpStep, setOtpStep] = useState<'request' | 'verify'>('request');
  const [otpInput, setOtpInput] = useState('');
  const [sending, setSending] = useState(false);
  const [authed, setAuthed] = useState(Boolean(sessionStorage.getItem('dainik_admin_token_5174')));
  const [tab, setTab] = useState<'products' | 'orders' | 'categories' | 'settings' | 'newsletter'>('products');
  const [msg, setMsg] = useState('');

  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [subscribers, setSubscribers] = useState<{ email: string; subscribedAt: string }[]>([]);
  const [settings, setSettings] = useState<StoreSettings | null>(null);

  const [newCat, setNewCat] = useState('');
  const [form, setForm] = useState({ title: '', price: '', oldPrice: '', category: 'women', section: 'trending', badge: '', stock: '20', img: '' });

  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

  async function loadAll(activeToken: string) {
    const h = { Authorization: `Bearer ${activeToken}` };
    try {
      const [p, o, c, s, n] = await Promise.all([
        fetch('/api/products').then(r => r.json()),
        fetch('/api/orders', { headers: h }).then(r => { if (!r.ok) throw new Error(); return r.json(); }),
        fetch('/api/categories').then(r => r.json()),
        fetch('/api/settings').then(r => r.json()),
        fetch('/api/newsletter', { headers: h }).then(r => r.json())
      ]);
      setProducts(p); setOrders(o); setCategories(c); setSettings(s); setSubscribers(n);
    } catch {
      setAuthed(false);
      setToken('');
      sessionStorage.removeItem('dainik_admin_token_5174');
    }
  }

  useEffect(() => { if (authed && token) loadAll(token); }, [authed, token]);

  async function sendOtp() {
    setSending(true);
    setMsg('');
    try {
      const res = await fetch('/api/admin/send-otp', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        setOtpStep('verify');
        setMsg(data.message || 'OTP sent to your admin email.');
      } else {
        setMsg(data.error || 'Failed to send OTP.');
      }
    } catch {
      setMsg('Cannot reach API server.');
    } finally {
      setSending(false);
    }
  }

  async function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    try {
      const res = await fetch('/api/admin/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otp: otpInput.trim() })
      });
      const data = await res.json();
      if (res.ok && data.token) {
        sessionStorage.setItem('dainik_admin_token_5174', data.token);
        setToken(data.token);
        setAuthed(true);
        setOtpInput('');
        setOtpStep('request');
      } else {
        setMsg(data.error || 'Invalid or expired OTP.');
      }
    } catch {
      setMsg('Verification failed. Check server console.');
    }
  }

  async function addProduct(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch('/api/products', { method: 'POST', headers, body: JSON.stringify({ ...form, price: Number(form.price), oldPrice: form.oldPrice ? Number(form.oldPrice) : null, stock: Number(form.stock) }) });
    if (res.ok) {
      setForm({ title: '', price: '', oldPrice: '', category: categories[0] || 'women', section: 'trending', badge: '', stock: '20', img: '' });
      setMsg('Product added!'); loadAll(token);
    }
  }

  async function deleteProduct(id: string) {
    await fetch(`/api/products/${id}`, { method: 'DELETE', headers }); loadAll(token);
  }

  async function updateOrderStatus(orderId: string, status: string) {
    await fetch(`/api/orders/${orderId}/status`, { method: 'PATCH', headers, body: JSON.stringify({ status }) }); loadAll(token);
  }

  async function addCategory(e: React.FormEvent) {
    e.preventDefault();
    await fetch('/api/categories', { method: 'POST', headers, body: JSON.stringify({ name: newCat }) });
    setNewCat(''); loadAll(token);
  }

  async function deleteCategory(name: string) {
    await fetch(`/api/categories/${encodeURIComponent(name)}`, { method: 'DELETE', headers }); loadAll(token);
  }

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    await fetch('/api/settings', { method: 'PUT', headers, body: JSON.stringify(settings) });
    setMsg('Storefront settings saved!'); loadAll(token);
  }

  if (!authed) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#0f172a]">
        <div className="bg-white p-8 rounded-xl shadow-xl w-full max-w-sm">
          <div className="flex items-center gap-2 mb-2">
            <Lock className="w-5 h-5 text-blue-600" />
            <h1 className="text-xl font-bold">Dainik Admin Portal</h1>
          </div>
          <p className="text-xs text-neutral-500 mb-5">
            2-Step Email OTP Login (Rate-Limited)
          </p>

          {otpStep === 'request' ? (
            <button
              type="button"
              onClick={sendOtp}
              disabled={sending}
              className="w-full bg-blue-600 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-60"
            >
              {sending ? 'Sending OTP...' : 'Send OTP to Admin Email'}
            </button>
          ) : (
            <form onSubmit={verifyOtp} className="space-y-3">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otpInput}
                onChange={e => setOtpInput(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 6-digit OTP"
                className="w-full border rounded-lg px-3 py-2 text-sm text-center tracking-[0.4em] font-semibold outline-none focus:border-blue-600"
                required
              />
              <button
                type="submit"
                className="w-full bg-blue-600 text-white py-2.5 rounded-lg text-sm font-medium hover:bg-blue-700"
              >
                Verify &amp; Sign In
              </button>
              <button
                type="button"
                onClick={sendOtp}
                disabled={sending}
                className="w-full text-xs text-blue-600 hover:underline"
              >
                {sending ? 'Resending...' : 'Resend OTP'}
              </button>
            </form>
          )}

          {msg && (
            <p className={`text-xs mt-3 ${msg.toLowerCase().includes('sent') ? 'text-emerald-600' : 'text-red-600'}`}>
              {msg}
            </p>
          )}
          <p className="text-[11px] text-neutral-400 text-center mt-6 pt-4 border-t">
            Built by Abhigraphics &amp; IT &middot; 8858115318
          </p>
        </div>
      </div>
    );
  }

  const revenue = orders.reduce((s, o) => s + o.total, 0);

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      <aside className="w-full md:w-60 bg-[#0f172a] text-white p-4 flex flex-col shrink-0">
        <div className="text-lg font-bold mb-1">Dainik Admin</div>
        <p className="text-[11px] text-slate-400 mb-6">Secured Admin Portal</p>
        <nav className="space-y-1 flex-1 text-sm">
          <button onClick={() => setTab('products')} className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg ${tab === 'products' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}><Package className="w-4 h-4" /> Products ({products.length})</button>
          <button onClick={() => setTab('orders')} className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg ${tab === 'orders' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}><ShoppingBag className="w-4 h-4" /> Orders ({orders.length})</button>
          <button onClick={() => setTab('categories')} className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg ${tab === 'categories' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}><Tags className="w-4 h-4" /> Categories</button>
          <button onClick={() => setTab('settings')} className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg ${tab === 'settings' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}><Settings className="w-4 h-4" /> Store Settings</button>
          <button onClick={() => setTab('newsletter')} className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg ${tab === 'newsletter' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}><Users className="w-4 h-4" /> Subscribers</button>
        </nav>
        <div className="mt-4 pt-4 border-t border-slate-800 text-[11px] text-slate-400">
          <p className="mb-2">Abhigraphics &amp; IT &middot; 8858115318</p>
          <button onClick={() => { sessionStorage.removeItem('dainik_admin_token_5174'); setToken(''); setAuthed(false); setOtpStep('request'); }} className="text-xs text-slate-300 hover:text-white">Logout</button>
        </div>
      </aside>

      <main className="flex-1 p-6 overflow-x-auto">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold capitalize">{tab} Management</h2>
          <button onClick={() => loadAll(token)} className="flex items-center gap-1 text-xs bg-white border px-3 py-1.5 rounded-lg hover:bg-neutral-50"><RefreshCw className="w-3.5 h-3.5" /> Refresh</button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
          <div className="bg-white p-4 rounded-xl border"><p className="text-xs text-neutral-500">Products</p><p className="text-2xl font-bold">{products.length}</p></div>
          <div className="bg-white p-4 rounded-xl border"><p className="text-xs text-neutral-500">Orders</p><p className="text-2xl font-bold">{orders.length}</p></div>
          <div className="bg-white p-4 rounded-xl border"><p className="text-xs text-neutral-500">Revenue</p><p className="text-2xl font-bold text-emerald-600">{formatINR(revenue)}</p></div>
        </div>

        {tab === 'products' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={addProduct} className="bg-white p-5 rounded-xl border space-y-3 h-fit text-sm">
              <h3 className="font-semibold flex items-center gap-1"><Plus className="w-4 h-4" /> Add Product</h3>
              <input required placeholder="Title" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} className="w-full border rounded px-3 py-2" />
              <div className="grid grid-cols-2 gap-2">
                <input required type="number" placeholder="Price (₹)" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} className="w-full border rounded px-3 py-2" />
                <input type="number" placeholder="Old Price (₹)" value={form.oldPrice} onChange={e => setForm({ ...form, oldPrice: e.target.value })} className="w-full border rounded px-3 py-2" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} className="w-full border rounded px-3 py-2 bg-white">
                  {categories.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <select value={form.section} onChange={e => setForm({ ...form, section: e.target.value })} className="w-full border rounded px-3 py-2 bg-white">
                  <option value="trending">Trending</option><option value="bestseller">Best Seller</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input placeholder="Badge (New / -20%)" value={form.badge} onChange={e => setForm({ ...form, badge: e.target.value })} className="w-full border rounded px-3 py-2" />
                <input type="number" placeholder="Stock" value={form.stock} onChange={e => setForm({ ...form, stock: e.target.value })} className="w-full border rounded px-3 py-2" />
              </div>
              <input placeholder="Image URL" value={form.img} onChange={e => setForm({ ...form, img: e.target.value })} className="w-full border rounded px-3 py-2" />
              <button type="submit" className="w-full bg-blue-600 text-white py-2 rounded-lg font-medium">Add Product</button>
              {msg && <p className="text-xs text-green-600">{msg}</p>}
            </form>
            <div className="lg:col-span-2 bg-white rounded-xl border overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-neutral-50 border-b text-xs uppercase text-neutral-500"><tr><th className="p-3">Product</th><th className="p-3">Category</th><th className="p-3">Price</th><th className="p-3">Stock</th><th className="p-3"></th></tr></thead>
                <tbody className="divide-y">{products.map(p => (
                  <tr key={p.id}><td className="p-3 flex items-center gap-2"><img src={p.img} className="w-9 h-11 object-cover rounded" />{p.title}</td><td className="p-3 capitalize">{p.category}</td><td className="p-3 font-medium">{formatINR(p.price)}</td><td className="p-3">{p.stock}</td><td className="p-3 text-right"><button onClick={() => deleteProduct(p.id)} className="text-red-500"><Trash2 className="w-4 h-4" /></button></td></tr>
                ))}</tbody>
              </table>
            </div>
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
          <form onSubmit={saveSettings} className="bg-white p-6 rounded-xl border max-w-xl space-y-3 text-sm">
            <label className="block">Store Name<input value={settings.storeName} onChange={e => setSettings({ ...settings, storeName: e.target.value })} className="w-full border rounded px-3 py-2 mt-1" /></label>
            <label className="block">Tagline<input value={settings.storeTagline} onChange={e => setSettings({ ...settings, storeTagline: e.target.value })} className="w-full border rounded px-3 py-2 mt-1" /></label>
            <label className="block">Top Promo Banner Text<input value={settings.promoText} onChange={e => setSettings({ ...settings, promoText: e.target.value })} className="w-full border rounded px-3 py-2 mt-1" /></label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">Phone<input value={settings.phone} onChange={e => setSettings({ ...settings, phone: e.target.value })} className="w-full border rounded px-3 py-2 mt-1" /></label>
              <label className="block">Email<input value={settings.email} onChange={e => setSettings({ ...settings, email: e.target.value })} className="w-full border rounded px-3 py-2 mt-1" /></label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">Free Shipping Above (₹)<input type="number" value={settings.freeShippingAbove} onChange={e => setSettings({ ...settings, freeShippingAbove: Number(e.target.value) })} className="w-full border rounded px-3 py-2 mt-1" /></label>
              <label className="block">Shipping Charge (₹)<input type="number" value={settings.shippingCharge} onChange={e => setSettings({ ...settings, shippingCharge: Number(e.target.value) })} className="w-full border rounded px-3 py-2 mt-1" /></label>
            </div>
            <button type="submit" className="bg-blue-600 text-white px-6 py-2 rounded-lg font-medium">Save Store Settings</button>
            {msg && <p className="text-xs text-green-600">{msg}</p>}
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
    </div>
  );
}

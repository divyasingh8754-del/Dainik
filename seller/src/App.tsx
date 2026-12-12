import { useEffect, useState } from 'react';
import { Package, Plus, RefreshCw, ShoppingBag, Star, Store, Trash2, Upload } from 'lucide-react';

const API = import.meta.env.VITE_API_URL || '';
const formatINR = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN')}`;

interface Seller { id: string; name: string; businessName: string; email: string; phone: string; status: string; }
interface Product { id: string; title: string; price: number; category: string; stock: number; img: string; approved: boolean; rating?: number; reviewCount?: number; }
interface SellerOrder { orderId: string; createdAt: string; status: string; customerName: string; items: { title: string; qty: number }[]; sellerTotal: number; }

export default function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('dainik_seller_token') || '');
  const [seller, setSeller] = useState<Seller | null>(null);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [authForm, setAuthForm] = useState({ name: '', businessName: '', email: '', phone: '', password: '' });
  const [msg, setMsg] = useState('');
  const [tab, setTab] = useState<'products' | 'orders'>('products');
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [form, setForm] = useState({ title: '', price: '', oldPrice: '', category: 'women', stock: '10', description: '', img: '' });

  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

  async function loadAll(activeToken: string) {
    const h = { Authorization: `Bearer ${activeToken}` };
    try {
      const [me, p, o, c] = await Promise.all([
        fetch(`${API}/api/seller/me`, { headers: h }).then(r => { if (!r.ok) throw new Error(); return r.json(); }),
        fetch(`${API}/api/seller/products`, { headers: h }).then(r => r.json()),
        fetch(`${API}/api/seller/orders`, { headers: h }).then(r => r.json()),
        fetch(`${API}/api/categories`).then(r => r.json())
      ]);
      setSeller(me); setProducts(p); setOrders(o); setCategories(c);
    } catch {
      setToken(''); setSeller(null); sessionStorage.removeItem('dainik_seller_token');
    }
  }

  useEffect(() => { if (token) loadAll(token); }, [token]);

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault(); setMsg('');
    const url = mode === 'login' ? `${API}/api/seller/login` : `${API}/api/seller/register`;
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(authForm) });
    const data = await res.json();
    if (res.ok && data.token) {
      sessionStorage.setItem('dainik_seller_token', data.token);
      setToken(data.token); setSeller(data.seller);
    } else setMsg(data.error || 'Authentication failed.');
  }

  function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setMsg('Image must be under 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm(prev => ({ ...prev, img: String(reader.result || '') }));
    reader.readAsDataURL(file);
  }

  async function addProduct(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    const res = await fetch(`${API}/api/seller/products`, {
      method: 'POST', headers,
      body: JSON.stringify({ ...form, price: Number(form.price), oldPrice: form.oldPrice ? Number(form.oldPrice) : null, stock: Number(form.stock) })
    });
    if (res.ok) {
      setForm({ title: '', price: '', oldPrice: '', category: categories[0] || 'women', stock: '10', description: '', img: '' });
      setMsg('Product submitted!'); loadAll(token);
    } else {
      const err = await res.json().catch(() => ({}));
      setMsg(err.error || 'Failed to add product.');
    }
  }

  async function deleteProduct(id: string) {
    await fetch(`${API}/api/seller/products/${id}`, { method: 'DELETE', headers }); loadAll(token);
  }

  if (!seller) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-[#1e293b]">
        <div className="bg-white p-8 rounded-xl shadow-xl w-full max-w-sm">
          <div className="flex items-center gap-2 mb-2"><Store className="w-5 h-5 text-blue-600" /><h1 className="text-xl font-bold">Dainik Seller Central</h1></div>
          <p className="text-xs text-neutral-500 mb-5">{mode === 'login' ? 'Sign in to manage your store' : 'Register as a Dainik seller'}</p>
          <form onSubmit={handleAuth} className="space-y-3 text-sm">
            {mode === 'register' && (
              <>
                <input required placeholder="Full Name" value={authForm.name} onChange={e => setAuthForm({ ...authForm, name: e.target.value })} className="w-full border rounded px-3 py-2" />
                <input required placeholder="Business / Shop Name" value={authForm.businessName} onChange={e => setAuthForm({ ...authForm, businessName: e.target.value })} className="w-full border rounded px-3 py-2" />
                <input required placeholder="Mobile Number" value={authForm.phone} onChange={e => setAuthForm({ ...authForm, phone: e.target.value })} className="w-full border rounded px-3 py-2" />
              </>
            )}
            <input required type="email" placeholder="Email Address" value={authForm.email} onChange={e => setAuthForm({ ...authForm, email: e.target.value })} className="w-full border rounded px-3 py-2" />
            <input required type="password" placeholder="Password (min 6 chars)" value={authForm.password} onChange={e => setAuthForm({ ...authForm, password: e.target.value })} className="w-full border rounded px-3 py-2" />
            <button type="submit" className="w-full bg-blue-600 text-white py-2.5 rounded-lg font-medium">{mode === 'login' ? 'Sign In' : 'Create Seller Account'}</button>
          </form>
          {msg && <p className="text-xs text-red-600 mt-3">{msg}</p>}
          <button onClick={() => setMode(mode === 'login' ? 'register' : 'login')} className="w-full text-xs text-blue-600 hover:underline mt-4">
            {mode === 'login' ? 'New seller? Register here' : 'Already registered? Sign in'}
          </button>
          <p className="text-[11px] text-neutral-400 text-center mt-5 pt-3 border-t">Abhigraphics &amp; IT &middot; 8858115318</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      <aside className="w-full md:w-60 bg-[#0f172a] text-white p-4 flex flex-col shrink-0">
        <div className="text-lg font-bold mb-1">{seller.businessName}</div>
        <p className="text-[11px] text-slate-400 mb-6 capitalize">Status: {seller.status}</p>
        <nav className="space-y-1 flex-1 text-sm">
          <button onClick={() => setTab('products')} className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg ${tab === 'products' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}><Package className="w-4 h-4" /> My Products ({products.length})</button>
          <button onClick={() => setTab('orders')} className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg ${tab === 'orders' ? 'bg-blue-600' : 'hover:bg-slate-800'}`}><ShoppingBag className="w-4 h-4" /> My Orders ({orders.length})</button>
        </nav>
        <button onClick={() => { sessionStorage.removeItem('dainik_seller_token'); setToken(''); setSeller(null); }} className="text-xs text-slate-300 hover:text-white text-left">Logout</button>
      </aside>
      <main className="flex-1 p-6 overflow-x-auto">
        {seller.status === 'pending' && (
          <div className="bg-amber-50 border border-amber-200 text-amber-800 text-xs p-3 rounded-lg mb-4">
            Your seller account is awaiting Admin approval. Products you add will go live automatically once approved.
          </div>
        )}
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-bold capitalize">Seller {tab}</h2>
          <button onClick={() => loadAll(token)} className="flex items-center gap-1 text-xs bg-white border px-3 py-1.5 rounded-lg"><RefreshCw className="w-3.5 h-3.5" /> Refresh</button>
        </div>

        {tab === 'products' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={addProduct} className="bg-white p-5 rounded-xl border space-y-3 h-fit text-sm">
              <h3 className="font-semibold flex items-center gap-1"><Plus className="w-4 h-4" /> Add Listing</h3>
              <input required placeholder="Product Title" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} className="w-full border rounded px-3 py-2" />
              <div className="grid grid-cols-2 gap-2">
                <input required type="number" placeholder="Price (₹)" value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} className="w-full border rounded px-3 py-2" />
                <input type="number" placeholder="Stock" value={form.stock} onChange={e => setForm({ ...form, stock: e.target.value })} className="w-full border rounded px-3 py-2" />
              </div>
              <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} className="w-full border rounded px-3 py-2 bg-white">{categories.map(c => <option key={c} value={c}>{c}</option>)}</select>

              <div className="border border-dashed rounded-lg p-3 text-center space-y-2">
                <label className="cursor-pointer inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:underline">
                  <Upload className="w-4 h-4" /> Upload Product Image (max 2MB)
                  <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                </label>
                {form.img && <img src={form.img} alt="preview" className="w-20 h-24 object-cover rounded mx-auto border" />}
                <input placeholder="Or paste Image URL" value={form.img.startsWith('data:') ? '' : form.img} onChange={e => setForm({ ...form, img: e.target.value })} className="w-full border rounded px-2 py-1.5 text-xs" />
              </div>

              <textarea required placeholder="Product Description (materials, size, features)" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} className="w-full border rounded px-3 py-2" rows={3} />
              <button type="submit" className="w-full bg-blue-600 text-white py-2 rounded-lg font-medium">Submit Product</button>
              {msg && <p className="text-xs text-green-600">{msg}</p>}
            </form>
            <div className="lg:col-span-2 bg-white rounded-xl border overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-neutral-50 border-b text-xs uppercase text-neutral-500"><tr><th className="p-3">Product</th><th className="p-3">Price</th><th className="p-3">Rating</th><th className="p-3">Stock</th><th className="p-3">Status</th><th className="p-3"></th></tr></thead>
                <tbody className="divide-y">{products.map(p => (
                  <tr key={p.id}>
                    <td className="p-3 flex items-center gap-2"><img src={p.img} className="w-9 h-11 object-cover rounded" />{p.title}</td>
                    <td className="p-3 font-medium">{formatINR(p.price)}</td>
                    <td className="p-3 text-xs"><span className="inline-flex items-center gap-1"><Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />{(p.rating || 0).toFixed(1)} ({p.reviewCount || 0})</span></td>
                    <td className="p-3">{p.stock}</td>
                    <td className="p-3 text-xs">{p.approved ? 'Live' : 'Pending'}</td>
                    <td className="p-3 text-right"><button onClick={() => deleteProduct(p.id)} className="text-red-500"><Trash2 className="w-4 h-4" /></button></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'orders' && (
          <div className="bg-white rounded-xl border overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-neutral-50 border-b text-xs uppercase text-neutral-500"><tr><th className="p-3">Order ID</th><th className="p-3">Customer</th><th className="p-3">My Items</th><th className="p-3">Total</th><th className="p-3">Status</th></tr></thead>
              <tbody className="divide-y">{orders.map(o => (
                <tr key={o.orderId}><td className="p-3 font-medium">{o.orderId}</td><td className="p-3">{o.customerName}</td><td className="p-3 text-xs">{o.items.map(i => `${i.title} x${i.qty}`).join(', ')}</td><td className="p-3 font-semibold">{formatINR(o.sellerTotal)}</td><td className="p-3 text-xs">{o.status}</td></tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}

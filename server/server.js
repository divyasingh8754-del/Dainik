require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const mongoose = require('mongoose');
const { Seller, Product, Order, Category, Setting, Newsletter, Otp } = require('./models');

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI;
const JWT_SECRET = process.env.JWT_SECRET;
const isProd = process.env.NODE_ENV === 'production';

if (!MONGO_URI) {
  console.error('FATAL: MONGO_URI is missing in environment variables.');
  process.exit(1);
}
if (!JWT_SECRET || (isProd && JWT_SECRET.length < 24)) {
  console.error('FATAL: JWT_SECRET must be set (min 24 chars in production).');
  process.exit(1);
}

app.use(helmet());
app.set('trust proxy', 1);

const allowedOrigins = [
  process.env.CLIENT_URL,
  process.env.ADMIN_URL,
  process.env.SELLER_URL,
  process.env.RENDER_EXTERNAL_URL,
  'https://dainik.onrender.com',
  'https://dainik-admin.onrender.com',
  'https://dainik-seller.onrender.com',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175'
].filter(Boolean);

app.use('/api', cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true
}));

app.use(express.json({ limit: '5mb' }));

const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false });
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 15, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many auth attempts. Please wait 15 minutes.' } });
const orderLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 25, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many requests. Please wait a few minutes.' } });

app.use('/api/', apiLimiter);

const hasEmailConfig = Boolean(process.env.ADMIN_EMAIL && process.env.EMAIL_APP_PASSWORD);
const mailer = hasEmailConfig
  ? nodemailer.createTransport({ service: 'gmail', auth: { user: process.env.ADMIN_EMAIL, pass: process.env.EMAIL_APP_PASSWORD } })
  : null;

function requireAdmin(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Unauthorized: Please login with OTP' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.role !== 'admin') return res.status(403).json({ error: 'Admin access required.' });
    next();
  } catch {
    return res.status(401).json({ error: 'Session expired. Please login again.' });
  }
}

async function requireSeller(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Unauthorized: Please login as seller.' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.role !== 'seller') return res.status(403).json({ error: 'Seller access required.' });
    const seller = await Seller.findById(decoded.sellerId);
    if (!seller) return res.status(401).json({ error: 'Seller account not found.' });
    if (seller.status === 'suspended') return res.status(403).json({ error: 'Seller account is suspended.' });
    req.seller = seller;
    next();
  } catch {
    return res.status(401).json({ error: 'Session expired. Please login again.' });
  }
}

function pick(obj, keys) {
  const out = {};
  for (const k of keys) {
    if (obj && obj[k] !== undefined) out[k] = obj[k];
  }
  return out;
}

const VALID_ORDER_STATUSES = ['Pending', 'Packed', 'Shipped', 'Delivered', 'Cancelled'];
const VALID_SELLER_STATUSES = ['pending', 'approved', 'suspended'];

app.get('/', (req, res) => res.json({ status: 'ok', service: 'dainik-marketplace-api' }));
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'dainik-api', db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' });
});

// ---------------- ADMIN OTP AUTH ----------------
app.post('/api/admin/send-otp', authLimiter, async (req, res) => {
  try {
    const code = crypto.randomInt(100000, 999999).toString();
    await Otp.deleteMany({});
    await Otp.create({ code });
    if (!mailer) {
      if (isProd) return res.status(500).json({ error: 'Email service is not configured.' });
      console.log(`[DEV OTP] Admin OTP: ${code}`);
      return res.json({ ok: true, message: 'Dev mode: OTP printed in server console.' });
    }
    await mailer.sendMail({
      from: process.env.ADMIN_EMAIL,
      to: process.env.ADMIN_EMAIL,
      subject: 'Dainik Admin Portal OTP',
      text: `Your Dainik Admin login OTP is: ${code} (valid for 5 minutes).`
    });
    res.json({ ok: true, message: 'OTP sent to your admin email.' });
  } catch (err) {
    console.error('OTP error:', err.message);
    res.status(500).json({ error: 'Failed to send OTP email.' });
  }
});

app.post('/api/admin/verify-otp', authLimiter, async (req, res) => {
  try {
    const otp = String(req.body.otp || '').trim();
    if (!/^\d{6}$/.test(otp)) return res.status(400).json({ error: 'OTP must be a 6-digit number.' });
    const record = await Otp.findOne({ code: otp });
    if (!record) return res.status(401).json({ error: 'Invalid or expired OTP.' });
    await Otp.deleteMany({});
    const token = jwt.sign({ role: 'admin' }, JWT_SECRET, { expiresIn: '2h' });
    res.json({ ok: true, token });
  } catch {
    res.status(500).json({ error: 'Verification failed.' });
  }
});

// ---------------- SELLER AUTH ----------------
app.post('/api/seller/register', authLimiter, async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const businessName = String(req.body.businessName || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim();
    const password = String(req.body.password || '');
    if (!name || !businessName || !email || !phone || password.length < 6) {
      return res.status(400).json({ error: 'All fields required (password min 6 chars).' });
    }
    const exists = await Seller.findOne({ email });
    if (exists) return res.status(409).json({ error: 'Email already registered.' });
    const passwordHash = await bcrypt.hash(password, 10);
    const seller = await Seller.create({ name, businessName, email, phone, passwordHash, status: 'pending' });
    const token = jwt.sign({ role: 'seller', sellerId: seller._id.toString() }, JWT_SECRET, { expiresIn: '24h' });
    res.status(201).json({ ok: true, token, seller });
  } catch {
    res.status(500).json({ error: 'Registration failed.' });
  }
});

app.post('/api/seller/login', authLimiter, async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const seller = await Seller.findOne({ email });
    if (!seller) return res.status(401).json({ error: 'Invalid email or password.' });
    const ok = await bcrypt.compare(password, seller.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Invalid email or password.' });
    if (seller.status === 'suspended') return res.status(403).json({ error: 'Account suspended by admin.' });
    const token = jwt.sign({ role: 'seller', sellerId: seller._id.toString() }, JWT_SECRET, { expiresIn: '24h' });
    res.json({ ok: true, token, seller });
  } catch {
    res.status(500).json({ error: 'Login failed.' });
  }
});

app.get('/api/seller/me', requireSeller, (req, res) => {
  res.json(req.seller);
});

// ---------------- ADMIN SELLER MANAGEMENT ----------------
app.get('/api/admin/sellers', requireAdmin, async (req, res) => {
  try {
    res.json(await Seller.find().sort({ createdAt: -1 }));
  } catch {
    res.status(500).json({ error: 'Failed to load sellers.' });
  }
});

app.patch('/api/admin/sellers/:id/status', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid seller ID.' });
    const status = String(req.body.status || '');
    if (!VALID_SELLER_STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid seller status.' });
    const updated = await Seller.findByIdAndUpdate(req.params.id, { $set: { status } }, { new: true });
    if (!updated) return res.status(404).json({ error: 'Seller not found.' });
    if (status === 'suspended') {
      await Product.updateMany({ sellerId: updated._id }, { $set: { approved: false } });
    } else if (status === 'approved') {
      await Product.updateMany({ sellerId: updated._id }, { $set: { approved: true } });
    }
    res.json(updated);
  } catch {
    res.status(500).json({ error: 'Failed to update seller status.' });
  }
});


// Admin: Reset a seller's password
app.patch('/api/admin/sellers/:id/password', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid seller ID.' });
    const newPassword = String(req.body.newPassword || '');
    if (newPassword.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    const passwordHash = await bcrypt.hash(newPassword, 10);
    const updated = await Seller.findByIdAndUpdate(req.params.id, { $set: { passwordHash } }, { new: true });
    if (!updated) return res.status(404).json({ error: 'Seller not found.' });
    res.json({ ok: true, message: `Password reset for ${updated.businessName}.` });
  } catch {
    res.status(500).json({ error: 'Failed to reset seller password.' });
  }
});

// Admin: Delete a customer review & recalculate product rating
app.delete('/api/admin/products/:productId/reviews/:reviewId', requireAdmin, async (req, res) => {
  try {
    const { productId, reviewId } = req.params;
    if (!mongoose.isValidObjectId(productId) || !mongoose.isValidObjectId(reviewId)) {
      return res.status(400).json({ error: 'Invalid product or review ID.' });
    }
    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    const before = product.reviews.length;
    product.reviews = product.reviews.filter(r => r._id.toString() !== reviewId);
    if (product.reviews.length === before) return res.status(404).json({ error: 'Review not found.' });
    product.reviewCount = product.reviews.length;
    product.rating = product.reviewCount === 0
      ? 0
      : Number((product.reviews.reduce((sum, r) => sum + r.rating, 0) / product.reviewCount).toFixed(1));
    await product.save();
    res.json(product);
  } catch {
    res.status(500).json({ error: 'Failed to delete review.' });
  }
});

// ---------------- STOREFRONT SETTINGS ----------------
app.get('/api/settings', async (req, res) => {
  try {
    let settings = await Setting.findOne({ key: 'default' });
    if (!settings) settings = await Setting.create({ key: 'default' });
    res.json(settings);
  } catch {
    res.status(500).json({ error: 'Failed to load settings.' });
  }
});

app.put('/api/settings', requireAdmin, async (req, res) => {
  try {
    const allowed = pick(req.body, [
      'storeName', 'storeTagline', 'promoText', 'promoEnabled',
      'phone', 'email', 'freeShippingAbove', 'shippingCharge', 'heroSlides'
    ]);
    if (allowed.freeShippingAbove !== undefined) allowed.freeShippingAbove = Math.max(0, Number(allowed.freeShippingAbove) || 0);
    if (allowed.shippingCharge !== undefined) allowed.shippingCharge = Math.max(0, Number(allowed.shippingCharge) || 0);
    const updated = await Setting.findOneAndUpdate({ key: 'default' }, { $set: allowed }, { new: true, upsert: true });
    res.json(updated);
  } catch {
    res.status(400).json({ error: 'Invalid settings data.' });
  }
});

// ---------------- CATEGORIES ----------------
app.get('/api/categories', async (req, res) => {
  try {
    const cats = await Category.find().sort({ name: 1 });
    res.json(cats.map(c => c.name));
  } catch {
    res.status(500).json({ error: 'Failed to load categories.' });
  }
});

app.post('/api/categories', requireAdmin, async (req, res) => {
  try {
    const name = String(req.body.name || '').trim().toLowerCase();
    if (!name || name.length > 40) return res.status(400).json({ error: 'Valid category name required.' });
    await Category.updateOne({ name }, { name }, { upsert: true });
    const cats = await Category.find().sort({ name: 1 });
    res.status(201).json(cats.map(c => c.name));
  } catch {
    res.status(500).json({ error: 'Failed to add category.' });
  }
});

app.delete('/api/categories/:name', requireAdmin, async (req, res) => {
  try {
    await Category.deleteOne({ name: String(req.params.name).toLowerCase() });
    const cats = await Category.find().sort({ name: 1 });
    res.json(cats.map(c => c.name));
  } catch {
    res.status(500).json({ error: 'Failed to delete category.' });
  }
});

// ---------------- PRODUCTS (PUBLIC + ADMIN + SELLER) ----------------
app.get('/api/products', async (req, res) => {
  try {
    const { category, section, q } = req.query;
    const filter = { approved: true };
    if (category && category !== 'all') filter.category = String(category).toLowerCase();
    if (section) filter.section = String(section);
    if (q) filter.title = { $regex: String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    // Automatically rank highest-rated & most-reviewed products first in every category
    res.json(await Product.find(filter).sort({ rating: -1, reviewCount: -1, createdAt: -1 }));
  } catch {
    res.status(500).json({ error: 'Failed to load products.' });
  }
});

// Add customer review & recalculate product rating
app.post('/api/products/:id/reviews', orderLimiter, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid product ID.' });
    const reviewerName = String(req.body.reviewerName || '').trim().slice(0, 60);
    const comment = String(req.body.comment || '').trim().slice(0, 400);
    const rating = Math.round(Number(req.body.rating));
    if (!reviewerName || !comment || Number.isNaN(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ error: 'Name, comment, and rating (1-5) are required.' });
    }
    const product = await Product.findById(req.params.id);
    if (!product) return res.status(404).json({ error: 'Product not found.' });
    product.reviews.unshift({ reviewerName, rating, comment, createdAt: new Date() });
    product.reviewCount = product.reviews.length;
    product.rating = Number((product.reviews.reduce((sum, r) => sum + r.rating, 0) / product.reviewCount).toFixed(1));
    await product.save();
    res.status(201).json(product);
  } catch {
    res.status(500).json({ error: 'Failed to submit review.' });
  }
});

app.get('/api/admin/products', requireAdmin, async (req, res) => {
  try {
    res.json(await Product.find().sort({ createdAt: -1 }));
  } catch {
    res.status(500).json({ error: 'Failed to load all products.' });
  }
});

app.post('/api/products', requireAdmin, async (req, res) => {
  try {
    const { title, price, oldPrice, category, section, badge, stock, description, img } = req.body;
    const numPrice = Number(price);
    if (!title || !category || Number.isNaN(numPrice) || numPrice <= 0) {
      return res.status(400).json({ error: 'Valid title, positive price, and category are required.' });
    }
    const product = await Product.create({
      title: String(title).trim(),
      price: numPrice,
      oldPrice: oldPrice ? Number(oldPrice) : null,
      category: String(category).trim().toLowerCase(),
      section: section === 'bestseller' ? 'bestseller' : 'trending',
      badge: badge ? String(badge).trim().slice(0, 12) : null,
      badgeType: badge && String(badge).toLowerCase() === 'new' ? 'new' : badge ? 'sale' : null,
      stock: stock !== undefined ? Math.max(0, Number(stock) || 0) : 25,
      description: description ? String(description).trim() : undefined,
      img: img ? String(img).trim() : undefined,
      sellerId: null,
      sellerName: 'Dainik Official',
      approved: true
    });
    res.status(201).json(product);
  } catch {
    res.status(400).json({ error: 'Failed to create product.' });
  }
});

app.put('/api/products/:id', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid product ID.' });
    const allowed = pick(req.body, ['title', 'price', 'oldPrice', 'category', 'section', 'badge', 'badgeType', 'stock', 'description', 'img', 'approved']);
    const updated = await Product.findByIdAndUpdate(req.params.id, { $set: allowed }, { new: true });
    if (!updated) return res.status(404).json({ error: 'Product not found' });
    res.json(updated);
  } catch {
    res.status(400).json({ error: 'Failed to update product.' });
  }
});

app.delete('/api/products/:id', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid product ID.' });
    await Product.findByIdAndDelete(req.params.id);
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete product.' });
  }
});

// Seller product routes
app.get('/api/seller/products', requireSeller, async (req, res) => {
  try {
    res.json(await Product.find({ sellerId: req.seller._id }).sort({ createdAt: -1 }));
  } catch {
    res.status(500).json({ error: 'Failed to load seller products.' });
  }
});

app.post('/api/seller/products', requireSeller, async (req, res) => {
  try {
    const { title, price, oldPrice, category, stock, description, img } = req.body;
    const numPrice = Number(price);
    if (!title || !category || Number.isNaN(numPrice) || numPrice <= 0) {
      return res.status(400).json({ error: 'Valid title, positive price, and category are required.' });
    }
    const product = await Product.create({
      title: String(title).trim(),
      price: numPrice,
      oldPrice: oldPrice ? Number(oldPrice) : null,
      category: String(category).trim().toLowerCase(),
      section: 'trending',
      stock: stock !== undefined ? Math.max(0, Number(stock) || 0) : 10,
      description: description ? String(description).trim() : undefined,
      img: img ? String(img).trim() : undefined,
      sellerId: req.seller._id,
      sellerName: req.seller.businessName,
      approved: req.seller.status === 'approved'
    });
    res.status(201).json(product);
  } catch {
    res.status(400).json({ error: 'Failed to add product.' });
  }
});

app.delete('/api/seller/products/:id', requireSeller, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid product ID.' });
    await Product.findOneAndDelete({ _id: req.params.id, sellerId: req.seller._id });
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Failed to delete product.' });
  }
});

// ---------------- ORDERS ----------------
app.post('/api/orders', orderLimiter, async (req, res) => {
  try {
    const { items, customerName, customerPhone, customerAddress } = req.body;
    if (!Array.isArray(items) || !items.length) return res.status(400).json({ error: 'Cart is empty.' });
    const name = String(customerName || '').trim();
    const phone = String(customerPhone || '').trim();
    const address = String(customerAddress || '').trim();
    if (!name || !phone || !address) return res.status(400).json({ error: 'Name, phone, and address are required.' });

    const validIds = items.map(i => i.id).filter(id => mongoose.isValidObjectId(id));
    if (!validIds.length) return res.status(400).json({ error: 'No valid products in cart.' });

    const settings = (await Setting.findOne({ key: 'default' })) || { freeShippingAbove: 2000, shippingCharge: 99 };
    const dbProducts = await Product.find({ _id: { $in: validIds }, approved: true });

    const enrichedItems = items.map(item => {
      const p = dbProducts.find(x => x._id.toString() === String(item.id));
      if (!p) return null;
      const qty = Math.max(1, Math.min(20, Number(item.qty) || 1));
      return {
        id: p._id.toString(),
        title: p.title,
        price: p.price,
        qty,
        size: String(item.size || 'M').slice(0, 10),
        lineTotal: p.price * qty,
        sellerId: p.sellerId ? p.sellerId.toString() : null,
        sellerName: p.sellerName || 'Dainik Official'
      };
    }).filter(Boolean);

    if (!enrichedItems.length) return res.status(400).json({ error: 'Products not found.' });

    const subtotal = enrichedItems.reduce((sum, i) => sum + i.lineTotal, 0);
    const shipping = subtotal >= settings.freeShippingAbove || subtotal === 0 ? 0 : settings.shippingCharge;
    const order = await Order.create({
      orderId: 'DNK-' + crypto.randomInt(100000, 999999),
      customerName: name.slice(0, 100),
      customerPhone: phone.slice(0, 20),
      customerAddress: address.slice(0, 300),
      items: enrichedItems,
      subtotal,
      shipping,
      total: subtotal + shipping
    });
    res.status(201).json(order);
  } catch {
    res.status(500).json({ error: 'Failed to place order.' });
  }
});


// Public: Customer Order Tracking by Order ID (e.g. DNK-123456)
app.get('/api/orders/track/:orderId', orderLimiter, async (req, res) => {
  try {
    const orderId = String(req.params.orderId || '').trim().toUpperCase();
    if (!/^DNK-\d{6}$/.test(orderId)) return res.status(400).json({ error: 'Invalid Order ID format (e.g. DNK-123456).' });
    const order = await Order.findOne({ orderId });
    if (!order) return res.status(404).json({ error: 'Order not found.' });
    res.json({
      orderId: order.orderId,
      status: order.status,
      createdAt: order.createdAt,
      items: order.items.map(i => ({ title: i.title, qty: i.qty, size: i.size, lineTotal: i.lineTotal, sellerName: i.sellerName })),
      subtotal: order.subtotal,
      shipping: order.shipping,
      total: order.total
    });
  } catch {
    res.status(500).json({ error: 'Failed to track order.' });
  }
});

app.get('/api/orders', requireAdmin, async (req, res) => {
  try {
    res.json(await Order.find().sort({ createdAt: -1 }));
  } catch {
    res.status(500).json({ error: 'Failed to load orders.' });
  }
});

app.get('/api/seller/orders', requireSeller, async (req, res) => {
  try {
    const sid = req.seller._id.toString();
    const orders = await Order.find({ 'items.sellerId': sid }).sort({ createdAt: -1 });
    const filtered = orders.map(o => ({
      orderId: o.orderId,
      createdAt: o.createdAt,
      status: o.status,
      customerName: o.customerName,
      items: o.items.filter(i => i.sellerId === sid),
      sellerTotal: o.items.filter(i => i.sellerId === sid).reduce((s, i) => s + i.lineTotal, 0)
    }));
    res.json(filtered);
  } catch {
    res.status(500).json({ error: 'Failed to load seller orders.' });
  }
});

app.patch('/api/orders/:orderId/status', requireAdmin, async (req, res) => {
  try {
    const status = String(req.body.status || '');
    if (!VALID_ORDER_STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid order status.' });
    const updated = await Order.findOneAndUpdate({ orderId: req.params.orderId }, { $set: { status } }, { new: true });
    if (!updated) return res.status(404).json({ error: 'Order not found' });
    res.json(updated);
  } catch {
    res.status(500).json({ error: 'Failed to update order status.' });
  }
});

// ---------------- NEWSLETTER ----------------
app.get('/api/newsletter', requireAdmin, async (req, res) => {
  try {
    res.json(await Newsletter.find().sort({ subscribedAt: -1 }));
  } catch {
    res.status(500).json({ error: 'Failed to load subscribers.' });
  }
});

app.post('/api/newsletter', orderLimiter, async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Valid email is required.' });
    await Newsletter.updateOne({ email }, { email }, { upsert: true });
    res.json({ success: true, message: 'Subscribed! Check your inbox for offers.' });
  } catch {
    res.status(500).json({ error: 'Failed to subscribe.' });
  }
});

app.use((err, req, res, next) => {
  if (err && err.message === 'Not allowed by CORS') return res.status(403).json({ error: 'CORS policy blocked this request.' });
  console.error('Unhandled error:', err.message);
  res.status(500).json({ error: 'Internal server error.' });
});

mongoose.connect(MONGO_URI)
  .then(() => {
    console.log('MongoDB Atlas connected');
    app.listen(PORT, () => console.log(`Dainik Marketplace API running on port ${PORT}`));
  })
  .catch(err => {
    console.error('MongoDB connection error:', err.message);
    process.exit(1);
  });

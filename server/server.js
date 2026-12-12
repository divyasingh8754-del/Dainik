require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const mongoose = require('mongoose');
const { Product, Order, Category, Setting, Newsletter, Otp } = require('./models');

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

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      scriptSrc: ["'self'", "'unsafe-inline'"]
    }
  }
}));

// Required on Render so rate-limit uses the real client IP
app.set('trust proxy', 1);

const allowedOrigins = [
  process.env.CLIENT_URL,
  process.env.ADMIN_URL,
  process.env.RENDER_EXTERNAL_URL,
  'https://dainik.onrender.com',
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5000'
].filter(Boolean);

// Apply CORS only to /api routes so same-origin static assets (JS/CSS) are never blocked
app.use('/api', cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true
}));

app.use(express.json({ limit: '1mb' }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again later.' }
});

const otpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many OTP attempts. Please wait 15 minutes.' }
});

const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many order requests. Please wait a few minutes.' }
});

app.use('/api/', apiLimiter);

const hasEmailConfig = Boolean(process.env.ADMIN_EMAIL && process.env.EMAIL_APP_PASSWORD);
const mailer = hasEmailConfig
  ? nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.ADMIN_EMAIL, pass: process.env.EMAIL_APP_PASSWORD }
    })
  : null;

function requireAdmin(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Unauthorized: Please login with OTP' });
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded.role !== 'admin') return res.status(403).json({ error: 'Forbidden' });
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

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'dainik-api', db: mongoose.connection.readyState === 1 ? 'connected' : 'disconnected' });
});

app.post('/api/admin/send-otp', otpLimiter, async (req, res) => {
  try {
    const code = crypto.randomInt(100000, 999999).toString();
    await Otp.deleteMany({});
    await Otp.create({ code });

    if (!mailer) {
      if (isProd) return res.status(500).json({ error: 'Email service is not configured on the server.' });
      console.log(`[DEV OTP] Your Dainik Admin OTP is: ${code}`);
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
    console.error('OTP mail error:', err.message);
    res.status(500).json({ error: 'Failed to send OTP email. Check server credentials.' });
  }
});

app.post('/api/admin/verify-otp', otpLimiter, async (req, res) => {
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

    const updated = await Setting.findOneAndUpdate(
      { key: 'default' },
      { $set: allowed },
      { new: true, upsert: true }
    );
    res.json(updated);
  } catch {
    res.status(400).json({ error: 'Invalid settings data.' });
  }
});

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
    if (!name || name.length > 40) return res.status(400).json({ error: 'Valid category name required (max 40 chars).' });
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

app.get('/api/products', async (req, res) => {
  try {
    const { category, section, q } = req.query;
    const filter = {};
    if (category && category !== 'all') filter.category = String(category).toLowerCase();
    if (section) filter.section = String(section);
    if (q) filter.title = { $regex: String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    const products = await Product.find(filter).sort({ createdAt: -1 });
    res.json(products);
  } catch {
    res.status(500).json({ error: 'Failed to load products.' });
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
      img: img ? String(img).trim() : undefined
    });
    res.status(201).json(product);
  } catch {
    res.status(400).json({ error: 'Failed to create product.' });
  }
});

app.put('/api/products/:id', requireAdmin, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ error: 'Invalid product ID.' });
    const allowed = pick(req.body, ['title', 'price', 'oldPrice', 'category', 'section', 'badge', 'badgeType', 'stock', 'description', 'img']);
    if (allowed.price !== undefined && Number(allowed.price) <= 0) return res.status(400).json({ error: 'Price must be positive.' });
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
    const dbProducts = await Product.find({ _id: { $in: validIds } });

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
        lineTotal: p.price * qty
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

app.get('/api/orders', requireAdmin, async (req, res) => {
  try {
    res.json(await Order.find().sort({ createdAt: -1 }));
  } catch {
    res.status(500).json({ error: 'Failed to load orders.' });
  }
});

app.patch('/api/orders/:orderId/status', requireAdmin, async (req, res) => {
  try {
    const status = String(req.body.status || '');
    if (!VALID_ORDER_STATUSES.includes(status)) return res.status(400).json({ error: 'Invalid order status.' });
    const updated = await Order.findOneAndUpdate(
      { orderId: req.params.orderId },
      { $set: { status } },
      { new: true }
    );
    if (!updated) return res.status(404).json({ error: 'Order not found' });
    res.json(updated);
  } catch {
    res.status(500).json({ error: 'Failed to update order status.' });
  }
});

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

app.use('/admin', express.static(path.join(__dirname, '../admin/dist')));
app.get('/admin/*', (req, res) => {
  res.sendFile(path.join(__dirname, '../admin/dist/index.html'));
});

app.use(express.static(path.join(__dirname, '../client/dist')));
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/dist/index.html'));
});

app.use((err, req, res, next) => {
  if (err && err.message === 'Not allowed by CORS') {
    return res.status(403).json({ error: 'CORS policy blocked this request.' });
  }
  console.error('Unhandled error:', err.message);
  res.status(500).json({ error: 'Internal server error.' });
});

mongoose.connect(MONGO_URI)
  .then(() => {
    console.log('MongoDB Atlas connected');
    app.listen(PORT, () => console.log(`Dainik API & Dynamic Store running at http://localhost:${PORT}`));
  })
  .catch(err => {
    console.error('MongoDB connection error:', err.message);
    process.exit(1);
  });

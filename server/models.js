const mongoose = require('mongoose');

const productSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  price: { type: Number, required: true },
  oldPrice: { type: Number, default: null },
  category: { type: String, required: true, lowercase: true, index: true },
  section: { type: String, default: 'trending', index: true },
  badge: { type: String, default: null },
  badgeType: { type: String, default: null },
  stock: { type: Number, default: 25 },
  description: { type: String, default: 'Premium quality product crafted for everyday comfort.' },
  img: { type: String, default: 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=600&q=80' }
}, { timestamps: true });

productSchema.set('toJSON', {
  virtuals: true,
  transform: (_, ret) => { ret.id = ret._id.toString(); delete ret.__v; return ret; }
});

const orderSchema = new mongoose.Schema({
  orderId: { type: String, required: true, unique: true },
  status: { type: String, default: 'Pending' },
  customerName: { type: String, default: 'Guest Customer' },
  customerPhone: { type: String, default: '' },
  customerAddress: { type: String, default: '' },
  items: [{
    id: String,
    title: String,
    price: Number,
    qty: Number,
    size: String,
    lineTotal: Number
  }],
  subtotal: Number,
  shipping: Number,
  total: Number
}, { timestamps: true });

const categorySchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true, lowercase: true, trim: true }
});

const settingSchema = new mongoose.Schema({
  key: { type: String, default: 'default', unique: true },
  storeName: { type: String, default: 'Dainik' },
  storeTagline: { type: String, default: 'Everyday fashion & lifestyle essentials priced in Indian Rupees (₹).' },
  promoText: { type: String, default: 'Today deal sale off 70%. Free shipping on orders over ₹2,000!' },
  promoEnabled: { type: Boolean, default: true },
  phone: { type: String, default: '+91 8858115318' },
  email: { type: String, default: 'contact@dainik.in' },
  freeShippingAbove: { type: Number, default: 2000 },
  shippingCharge: { type: Number, default: 99 },
  heroSlides: [{ kicker: String, title: String, cta: String, img: String }]
});

const newsletterSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  subscribedAt: { type: Date, default: Date.now }
});

// TTL index automatically deletes OTP document after 5 minutes (300 seconds)
const otpSchema = new mongoose.Schema({
  code: { type: String, required: true },
  createdAt: { type: Date, default: Date.now, expires: 300 }
});

module.exports = {
  Product: mongoose.model('Product', productSchema),
  Order: mongoose.model('Order', orderSchema),
  Category: mongoose.model('Category', categorySchema),
  Setting: mongoose.model('Setting', settingSchema),
  Newsletter: mongoose.model('Newsletter', newsletterSchema),
  Otp: mongoose.model('Otp', otpSchema)
};

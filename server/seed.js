require('dotenv').config();
const mongoose = require('mongoose');
const fs = require('fs');
const path = require('path');
const { Product, Category, Setting } = require('./models');

async function seed() {
  if (!process.env.MONGO_URI) {
    console.error('Error: MONGO_URI is not set in server/.env');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGO_URI);
  const dataDir = path.join(__dirname, 'data');

  const categories = JSON.parse(fs.readFileSync(path.join(dataDir, 'categories.json'), 'utf-8'));
  for (const name of categories) {
    await Category.updateOne({ name }, { name }, { upsert: true });
  }

  const settings = JSON.parse(fs.readFileSync(path.join(dataDir, 'settings.json'), 'utf-8'));
  await Setting.updateOne({ key: 'default' }, { ...settings, key: 'default' }, { upsert: true });

  const products = JSON.parse(fs.readFileSync(path.join(dataDir, 'products.json'), 'utf-8'));
  await Product.deleteMany({ sellerId: null });
  await Product.insertMany(products.map(({ id, ...rest }) => ({ ...rest, sellerName: 'Dainik Official', approved: true })));

  console.log('Seeded categories, settings, and', products.length, 'products into MongoDB Atlas.');
  process.exit(0);
}

seed().catch(err => {
  console.error('Seed error:', err.message);
  process.exit(1);
});

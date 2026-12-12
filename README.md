# Dainik Multi-Site Marketplace (Storefront + Admin + Seller + API)

Built by **Abhigraphics & IT** | Contact: **8858115318**

Separate websites like **Amazon / Flipkart**, all powered by **one MongoDB Atlas database** and **one Express API**:

| Site | Purpose | Render Type | Root Directory |
| :--- | :--- | :--- | :--- |
| **API (`server/`)** | Central secured API + MongoDB Atlas | Web Service | `server` |
| **Storefront (`client/`)** | Customer shopping site | Static Site | `client` |
| **Admin Portal (`admin/`)** | Platform owner control panel (OTP) | Static Site | `admin` |
| **Seller Central (`seller/`)** | Vendor registration, products & orders | Static Site | `seller` |

## Dynamic Store Control (From Admin)
Everything on the storefront updates live from MongoDB Atlas:
- Store name, tagline, phone, email, footer copyright
- Promo banner text & ON/OFF toggle
- Free shipping threshold & shipping charge
- Hero carousel slides (add/edit/delete)
- Categories & Products (from Admin or approved Sellers)
- Seller approval & suspension
- Order statuses & Newsletter subscribers

## Environment Variables
### For API (`server`) Web Service
- `NODE_ENV` = `production`
- `MONGO_URI` = your MongoDB Atlas URI
- `JWT_SECRET` = random string (min 24 chars)
- `ADMIN_EMAIL` = your Gmail address
- `EMAIL_APP_PASSWORD` = 16-char Gmail App Password
- `CLIENT_URL` = live storefront URL (e.g. `https://dainik.onrender.com`)
- `ADMIN_URL` = live admin URL (e.g. `https://dainik-admin.onrender.com`)
- `SELLER_URL` = live seller URL (e.g. `https://dainik-seller.onrender.com`)

### For Static Sites (`client`, `admin`, `seller`)
- `VITE_API_URL` = live API URL (e.g. `https://dainik-api.onrender.com`)

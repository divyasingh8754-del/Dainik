# Dainik Dynamic E-Commerce (Secured — GitHub + Render + MongoDB Atlas)

Built by **Abhigraphics & IT** | Contact: **8858115318**

Single-service full-stack deployment:
- **Customer Storefront:** `/`
- **Admin Portal (OTP Protected):** `/admin`
- **API Health Check:** `/api/health`

## Deploy on Render (1 Web Service)
1. Push this repository to **GitHub**.
2. Create a **Web Service** on Render connected to the repo.
3. Configure:
   - **Root Directory:** *(leave blank)*
   - **Build Command:** `npm run install:all && npm run build`
   - **Start Command:** `npm start`
4. Add **Environment Variables** in Render Dashboard:
   - `NODE_ENV` = `production`
   - `MONGO_URI` = your MongoDB Atlas connection string
   - `JWT_SECRET` = long random string (min 24 chars)
   - `ADMIN_EMAIL` = your Gmail address
   - `EMAIL_APP_PASSWORD` = 16-char Gmail App Password
5. After the first deploy, seed the sample products once by running `npm --prefix server run seed` locally (with `MONGO_URI` in `server/.env`).

## Security Features Included
- Helmet security headers (CSP configured for Unsplash images & Google Fonts)
- Rate limiting on `/api/`, OTP endpoints (5/15m), and order/newsletter endpoints (20/15m)
- Strict CORS allowlist
- Required `MONGO_URI` and `JWT_SECRET` (min 24 chars in production)
- Safe field picking, input validation, regex-escaped search, allowlisted order statuses
- `crypto.randomInt` for OTP and Order IDs, global error handler

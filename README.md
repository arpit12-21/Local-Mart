# LocalMart Full-Stack Project

LocalMart is a working local marketplace demo with a Node.js + Express backend, persistent JSON data, image uploads, sessions and three separate roles.

## Requirements
- Install Node.js LTS (18+ recommended)
- Internet connection for Google Fonts and the sample product photos

## Run on Windows
1. Extract `LocalMart-FullStack.zip`.
2. Open the extracted `LocalMart-FullStack` folder.
3. Click the folder address bar, type `cmd`, and press Enter.
4. Run:
   ```bash
   npm install
   npm start
   ```
5. Open http://localhost:3000 in Chrome.

## Demo logins
All three demo accounts use password: `password`

| Role | Email |
|---|---|
| Customer | customer@localmart.in |
| Vendor | vendor@localmart.in |
| Delivery Partner | delivery@localmart.in |

## What works
### Customer
- Login or register as a customer
- Browse products with images and shop names
- Add items to cart and place an order with delivery address
- View own order status

### Vendor
- Register with a shop name or use demo vendor
- Upload product images (JPG, PNG, WEBP, GIF; max 4 MB)
- Add products, prices, stock and descriptions
- View orders containing their shop's products
- Mark orders ready for pickup

### Delivery partner
- Register or use demo delivery login
- See orders marked ready for pickup
- See customer delivery address, items and demo delivery earning
- Accept a delivery, mark picked up / out for delivery, and mark delivered

## Data and images
- User, product and order data is stored in `data/db.json`.
- Uploaded product photos are stored in `public/uploads/`.
- The included sample products use remote sample photos; vendor uploads are stored locally.

## Important notes
- This is a learning/demo project, not production-ready.
- It uses Express's in-memory session store; sessions reset if the server restarts.
- Before public deployment, set a strong `SESSION_SECRET`, use HTTPS and secure cookies, replace the in-memory session store, validate uploads more strictly, add CSRF/rate limiting, and use a production database.
- Demo delivery earning is shown as ₹30 per order for illustration only; configure a real payout policy before using this commercially.
- This demo has role-specific API permissions: customers cannot access vendor or delivery endpoints.

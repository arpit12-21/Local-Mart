const path = require("path");
const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const app = express();
app.use(express.static(path.join(__dirname, "public")));

app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "public", "index.html"));
});
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, "data", "db.json");
const UPLOAD_DIR = path.join(__dirname, "public", "uploads");

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: process.env.SESSION_SECRET || "change-this-localmart-secret-before-deployment",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: false, maxAge: 24 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, "public")));

function readDB() { return JSON.parse(fs.readFileSync(DATA_FILE, "utf8")); }
function writeDB(db) { fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2)); }
function safeUser(user) {
  const { passwordHash, ...publicUser } = user;
  return publicUser;
}
function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: "Please log in first." });
  const db = readDB();
  const user = db.users.find(u => u.id === req.session.userId);
  if (!user) return res.status(401).json({ error: "Session expired. Please log in again." });
  req.user = user;
  next();
}
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ error: "You do not have permission for this action." });
    next();
  };
}
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `product-${Date.now()}-${Math.round(Math.random()*1e9)}${ext}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 4 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error("Only JPG, PNG, WEBP or GIF images are allowed."));
  }
});

app.get("/api/health", (_req, res) => res.json({ ok: true, service: "LocalMart API" }));
app.get("/api/me", requireAuth, (req, res) => res.json({ user: safeUser(req.user) }));

app.post("/api/register", async (req, res) => {
  try {
    const { name, email, password, role, shopName } = req.body;
    const allowedRoles = ["customer", "vendor", "delivery"];
    if (!name || !email || !password || !allowedRoles.includes(role)) return res.status(400).json({ error: "Please complete all required fields." });
    if (password.length < 6) return res.status(400).json({ error: "Password must contain at least 6 characters." });
    if (role === "vendor" && !shopName) return res.status(400).json({ error: "Please enter your shop name." });
    const db = readDB();
    if (db.users.some(u => u.email.toLowerCase() === email.toLowerCase())) return res.status(409).json({ error: "This email is already registered." });
    const user = { id: db.nextIds.user++, name, email: email.toLowerCase(), passwordHash: await bcrypt.hash(password, 10), role };
    if (role === "vendor") user.shopName = shopName;
    db.users.push(user); writeDB(db);
    req.session.userId = user.id;
    res.status(201).json({ user: safeUser(user) });
  } catch (err) { res.status(500).json({ error: "Could not create account." }); }
});

app.post("/api/login", async (req, res) => {
  const { email, password, role } = req.body;
  const db = readDB();
  const user = db.users.find(u => u.email.toLowerCase() === String(email || "").toLowerCase());
  if (!user || user.role !== role || !(await bcrypt.compare(password || "", user.passwordHash))) {
    return res.status(401).json({ error: "Email, password or selected account type is incorrect." });
  }
  req.session.userId = user.id;
  res.json({ user: safeUser(user) });
});
app.post("/api/logout", (req, res) => req.session.destroy(() => res.json({ ok: true })));

app.get("/api/products", (_req, res) => {
  const db = readDB();
  res.json({ products: db.products.map(p => ({ ...p, inStock: p.stock > 0 })) });
});
app.post("/api/products", requireAuth, requireRole("vendor"), upload.single("image"), (req, res) => {
  const { name, category, price, stock, description } = req.body;
  if (!name || !category || Number(price) <= 0 || Number(stock) < 0) return res.status(400).json({ error: "Enter a product name, category, valid price and stock." });
  const db = readDB();
  const product = {
    id: db.nextIds.product++, vendorId: req.user.id, shopName: req.user.shopName || req.user.name,
    name, category, price: Number(price), stock: Number(stock), description: description || "",
    imageUrl: req.file ? `/uploads/${req.file.filename}` : "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=700&q=80"
  };
  db.products.unshift(product); writeDB(db);
  res.status(201).json({ product });
});

app.get("/api/vendor/orders", requireAuth, requireRole("vendor"), (req, res) => {
  const db = readDB();
  const myProductIds = db.products.filter(p => p.vendorId === req.user.id).map(p => p.id);
  const orders = db.orders.map(o => ({ ...o, items: o.items.filter(i => myProductIds.includes(i.productId)) }))
    .filter(o => o.items.length);
  res.json({ orders });
});
app.patch("/api/vendor/orders/:id/ready", requireAuth, requireRole("vendor"), (req, res) => {
  const db = readDB(); const order = db.orders.find(o => o.id === Number(req.params.id));
  if (!order) return res.status(404).json({ error: "Order not found." });
  const ownsItems = order.items.some(i => db.products.some(p => p.id === i.productId && p.vendorId === req.user.id));
  if (!ownsItems) return res.status(403).json({ error: "This order does not belong to your shop." });
  order.status = "Ready for pickup"; writeDB(db); res.json({ order });
});

app.post("/api/orders", requireAuth, requireRole("customer"), (req, res) => {
  const { items, address } = req.body;
  if (!Array.isArray(items) || !items.length || !address) return res.status(400).json({ error: "Add products and a delivery address." });
  const db = readDB(); const orderItems = [];
  for (const requested of items) {
    const product = db.products.find(p => p.id === Number(requested.productId));
    const qty = Number(requested.quantity);
    if (!product || !Number.isInteger(qty) || qty < 1 || product.stock < qty) return res.status(400).json({ error: "A product is unavailable or has insufficient stock. Refresh and try again." });
    orderItems.push({ productId: product.id, name: product.name, vendorId: product.vendorId, shopName: product.shopName, quantity: qty, unitPrice: product.price });
  }
  orderItems.forEach(i => { db.products.find(p => p.id === i.productId).stock -= i.quantity; });
  const order = {
    id: db.nextIds.order++, customerId: req.user.id, customerName: req.user.name,
    address, items: orderItems, total: orderItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0),
    status: "Placed", deliveryPartnerId: null, createdAt: new Date().toISOString()
  };
  db.orders.unshift(order); writeDB(db); res.status(201).json({ order });
});
app.get("/api/customer/orders", requireAuth, requireRole("customer"), (req, res) => {
  const db = readDB(); res.json({ orders: db.orders.filter(o => o.customerId === req.user.id) });
});

app.get("/api/delivery/orders", requireAuth, requireRole("delivery"), (req, res) => {
  const db = readDB();
  res.json({ orders: db.orders.filter(o => ["Ready for pickup", "Accepted", "Out for delivery"].includes(o.status))
    .map(o => ({ ...o, canAccept: !o.deliveryPartnerId || o.deliveryPartnerId === req.user.id })) });
});
app.patch("/api/delivery/orders/:id/accept", requireAuth, requireRole("delivery"), (req, res) => {
  const db = readDB(); const order = db.orders.find(o => o.id === Number(req.params.id));
  if (!order) return res.status(404).json({ error: "Order not found." });
  if (order.deliveryPartnerId && order.deliveryPartnerId !== req.user.id) return res.status(409).json({ error: "Another delivery partner has accepted this order." });
  if (order.status !== "Ready for pickup" && order.status !== "Accepted") return res.status(400).json({ error: "This order is not ready for pickup yet." });
  order.deliveryPartnerId = req.user.id; order.status = "Accepted"; writeDB(db); res.json({ order });
});
app.patch("/api/delivery/orders/:id/status", requireAuth, requireRole("delivery"), (req, res) => {
  const { status } = req.body; const db = readDB(); const order = db.orders.find(o => o.id === Number(req.params.id));
  if (!order || order.deliveryPartnerId !== req.user.id) return res.status(404).json({ error: "Assigned order not found." });
  if (!["Out for delivery", "Delivered"].includes(status)) return res.status(400).json({ error: "Invalid delivery status." });
  order.status = status; writeDB(db); res.json({ order });
});

app.use((err, _req, res, _next) => {
  const message = err.code === "LIMIT_FILE_SIZE" ? "Image must be smaller than 4 MB." : err.message || "Something went wrong.";
  res.status(400).json({ error: message });
});
app.listen(PORT, () => console.log(`LocalMart is running at http://localhost:${PORT}`));
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});

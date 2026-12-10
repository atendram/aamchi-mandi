CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, password TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('admin','maintainer','delivery'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY, price INTEGER NOT NULL CHECK(price > 0)
);
CREATE TABLE IF NOT EXISTS lots (
  id TEXT PRIMARY KEY, product_id TEXT NOT NULL REFERENCES products(id),
  weight REAL NOT NULL, available INTEGER NOT NULL CHECK(available >= 0),
  use_by TEXT NOT NULL, received TEXT NOT NULL, supplier TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS lots_pick ON lots(product_id,weight,use_by,received);
CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY, owner TEXT NOT NULL, request_id TEXT NOT NULL, request_hash TEXT NOT NULL,
  created TEXT NOT NULL, status TEXT NOT NULL, driver TEXT REFERENCES users(id),
  payment TEXT NOT NULL DEFAULT 'pending', total INTEGER NOT NULL, details TEXT NOT NULL,
  UNIQUE(owner, request_id)
);
CREATE INDEX IF NOT EXISTS orders_owner ON orders(owner,created);
CREATE INDEX IF NOT EXISTS orders_driver ON orders(driver,created);
CREATE TABLE IF NOT EXISTS allocations (
  order_id TEXT NOT NULL REFERENCES orders(id), lot_id TEXT NOT NULL REFERENCES lots(id),
  quantity INTEGER NOT NULL CHECK(quantity > 0), PRIMARY KEY(order_id,lot_id)
);
CREATE TABLE IF NOT EXISTS movements (
  id INTEGER PRIMARY KEY, lot_id TEXT NOT NULL REFERENCES lots(id),
  quantity INTEGER NOT NULL, reason TEXT NOT NULL, actor TEXT NOT NULL,
  created TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY, priority INTEGER NOT NULL, data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tickets (
  id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id),
  message TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open',
  response TEXT NOT NULL DEFAULT '', created TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY, entity TEXT NOT NULL, action TEXT NOT NULL,
  actor TEXT NOT NULL, created TEXT NOT NULL
);

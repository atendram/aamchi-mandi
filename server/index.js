import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, createHash, scryptSync, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, statSync, createReadStream } from 'node:fs';
import { resolve, extname, sep } from 'node:path';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { storefrontSettings } from '../dist/storefront-settings.js';
import { packPrice } from '../dist/campaign-model.js';
import { couponQuote } from '../dist/coupon-model.js';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const state = resolve(process.env.MANDI_DATA_DIR || 'var');
mkdirSync(state, { recursive: true });
const db = new DatabaseSync(resolve(state, 'aamchi-mandi.sqlite'));
db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
const window = {};
runInNewContext(readFileSync(resolve(root, 'data.js'), 'utf8'), { window });
const catalogue = window.MANDI;
const id = () => randomBytes(18).toString('hex');
const hash = input => createHash('sha256').update(input).digest('hex');
const now = () => new Date().toISOString();
const dateInIndia = (offset = 0) => new Date(Date.now() + 19_800_000 + offset * 86_400_000).toISOString().slice(0, 10);
const run = (sql, ...args) => db.prepare(sql).run(...args);
const get = (sql, ...args) => db.prepare(sql).get(...args);
const all = (sql, ...args) => db.prepare(sql).all(...args);
function transaction(work) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
function requireThat(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
function field(value, max, min = 1) {
  requireThat(typeof value === 'string' && value.trim().length >= min && value.trim().length <= max, 'Invalid text field.');
  return value.trim();
}
function integer(value, min, max) {
  requireThat(Number.isSafeInteger(value) && value >= min && value <= max, 'Invalid numeric field.');
  return value;
}
function email(value) {
  const address = field(value, 254).toLowerCase();
  requireThat(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address), 'Invalid email address.');
  return address;
}
function addUser(address, password, role) {
  requireThat(typeof password === 'string' && password.length >= 12 && password.length <= 128, 'Use a password of 12–128 characters.');
  requireThat(['admin', 'maintainer', 'delivery'].includes(role), 'Invalid staff role.');
  requireThat(!get('SELECT id FROM users WHERE email=?', address), 'That email already exists.', 409);
  const salt = id();
  return run('INSERT INTO users VALUES (?,?,?,?)', id(), address, salt + ':' + scryptSync(password, salt, 64).toString('hex'), role);
}
const dummySalt = id();
function verifyPassword(password, user) {
  if (typeof password !== 'string' || password.length > 128) return false;
  const [salt, expected] = user?.password.split(':') || [dummySalt, '00'.repeat(64)];
  return timingSafeEqual(scryptSync(password, salt, 64), Buffer.from(expected, 'hex')) && Boolean(user);
}
const bootstrap = process.env.MANDI_ADMIN_PASSWORD;
transaction(() => {
  for (const product of catalogue.products) {
    run('INSERT OR IGNORE INTO products VALUES (?,?)', product.id, Math.round(product.price * 100));
  }
  if (!get("SELECT id FROM users WHERE role='admin'") && bootstrap) {
    addUser(email(process.env.MANDI_ADMIN_EMAIL || 'admin@aamchi.local'), bootstrap, 'admin');
  }
  for (const [priority, campaign] of [...storefrontSettings.campaigns, {
    id: 'fruit-picks', enabled: true, theme: 'none', revision: 1,
    startsAt: '2026-12-10T00:00:00+05:30', endsAt: '2027-01-01T00:00:00+05:30',
    label: 'Fruit picks', title: 'Fill your fruit bowl.', description: 'Browse oranges and bananas for the week.',
    offer: { percent: 0, productIds: ['orange','banana'] }, image: 'auto'
  }].entries()) {
    run('INSERT OR IGNORE INTO campaigns VALUES (?,?,?)', campaign.id, priority, JSON.stringify(campaign));
  }
});

const campaigns = () => all('SELECT data,priority FROM campaigns ORDER BY priority,id').map(row => ({ ...JSON.parse(row.data), priority: row.priority }));
const activeCampaigns = () => {
  const time = Date.now();
  return campaigns().filter(c => c.enabled && Date.parse(c.startsAt) <= time && time < Date.parse(c.endsAt));
};
const products = () => {
  const prices = new Map(all('SELECT id,price FROM products').map(p => [p.id, p.price]));
  const stock = all('SELECT product_id,weight,SUM(available) AS quantity FROM lots WHERE use_by>=? GROUP BY product_id,weight', dateInIndia(1));
  return catalogue.products.map(p => ({ ...p, price: prices.get(p.id) / 100,
    stock: Object.fromEntries(stock.filter(lot => lot.product_id === p.id).map(lot => [lot.weight, lot.quantity])) }));
};
const movement = (lot, qty, reason, actor) => run('INSERT INTO movements(lot_id,quantity,reason,actor,created) VALUES (?,?,?,?,?)', lot, qty, reason, actor, now());
const audit = (entity, action, actor) => run('INSERT INTO audit(entity,action,actor,created) VALUES (?,?,?,?)', entity, action, actor, now());
const viewOrder = row => ({ ...JSON.parse(row.details), id: row.id, date: row.created,
  status: row.status, payment: row.payment, driver: row.driver, totalPaise: row.total,
  timeline: all('SELECT action,created FROM audit WHERE entity=? ORDER BY id', row.id) });
const pins = new Set((process.env.MANDI_DELIVERY_PINS || '400001,400028').split(',').map(value => value.trim()));
const slotCapacity = 20;
const slotOptions = () => [1, 2].map(days => ({ date: dateInIndia(days), label: '07:00–09:00 IST' }));
function createOrder(owner, input) {
  const requestId = field(input.requestId, 80);
  const fingerprint = hash(JSON.stringify(input));
  return transaction(() => {
    const prior = get('SELECT * FROM orders WHERE owner=? AND request_id=?', owner, requestId);
    if (prior) {
      requireThat(prior.request_hash === fingerprint, 'That checkout key was already used.', 409);
      return viewOrder(prior);
    }
    requireThat(Array.isArray(input.items) && input.items.length > 0 && input.items.length <= 40, 'Add products to your tokri.');
    const address = Object.fromEntries(Object.entries({ name:80, phone:10, line:200, area:80, city:60, pin:6 })
      .map(([key,max]) => [key, field(input.address?.[key], max)]));
    requireThat(/^[6-9]\d{9}$/.test(address.phone), 'Enter a valid 10-digit mobile number.');
    requireThat(pins.has(address.pin), 'This PIN code is outside the delivery area.');
    const slot = slotOptions().find(s => s.date === input.slot);
    requireThat(slot, 'Choose an available delivery date.');
    const slotLabel = slot.date + ' · ' + slot.label;
    requireThat(get("SELECT COUNT(*) AS n FROM orders WHERE json_extract(details,'$.slot')=? AND status<>'cancelled'", slotLabel).n < slotCapacity, 'That slot is full.', 409);
    const catalog = products();
    const active = activeCampaigns();
    const seen = new Set();
    const items = input.items.map(item => {
      const product = item && catalog.find(p => p.id === item.id);
      requireThat(product && product.weights.includes(item.weight), 'Invalid product pack.');
      const key = product.id + ':' + item.weight;
      requireThat(!seen.has(key), 'Duplicate product pack.');
      seen.add(key);
      const { regular, amount } = packPrice(product, item.weight, active);
      return { id: product.id, name: product.name, weight: item.weight, qty: integer(item.qty, 1, 20), regularPaise: regular, packPaise: amount };
    });
    const merchandise = items.reduce((sum, item) => sum + item.qty * item.packPaise, 0);
    const coupon = couponQuote(input.couponCode, merchandise);
    const net = merchandise - coupon.discountPaise;
    const deliveryPaise = net < 49_900 ? 2900 : 0;
    const total = net + deliveryPaise;
    requireThat(input.expectedTotalPaise === total, 'Prices or offers changed. Refresh the page and review your tokri.', 409);
    const orderId = 'AM-' + id();
    const details = { address, slot: slotLabel, deliveryPaise, items, coupon, server: true };
    run('INSERT INTO orders(id,owner,request_id,request_hash,created,status,total,details) VALUES (?,?,?,?,?,?,?,?)',
      orderId, owner, requestId, fingerprint, now(), 'placed', total, JSON.stringify(details));
    for (const item of items) {
      let remaining = item.qty;
      const lots = all('SELECT * FROM lots WHERE product_id=? AND weight=? AND use_by>=? AND available>0 ORDER BY use_by,received,id',
        item.id, item.weight, slot.date);
      for (const lot of lots) {
        const quantity = Math.min(remaining, lot.available);
        run('UPDATE lots SET available=available-? WHERE id=?', quantity, lot.id);
        run('INSERT INTO allocations VALUES (?,?,?)', orderId, lot.id, quantity);
        movement(lot.id, -quantity, 'reserved for ' + orderId, 'checkout');
        remaining -= quantity;
        if (!remaining) break;
      }
      requireThat(!remaining, productName(item) + ' has insufficient stock for that slot.', 409);
    }
    audit(orderId, 'placed', 'checkout');
    return viewOrder(get('SELECT * FROM orders WHERE id=?', orderId));
  });
}
const productName = item => item.name + ' (' + item.weight + ' kg or unit)';

function staffData(user) {
  if (user.role === 'delivery') return { orders: all("SELECT * FROM orders WHERE driver=? AND status IN ('packed','out','failed','delivered') ORDER BY created DESC LIMIT 100", user.id).map(viewOrder) };
  const reserved = "SELECT a.lot_id, SUM(a.quantity) AS packs FROM allocations a JOIN orders o ON o.id=a.order_id WHERE o.status IN ('placed','packed') GROUP BY a.lot_id";
  return {
    orders: all('SELECT * FROM orders ORDER BY created DESC LIMIT 100').map(viewOrder),
    report: all('SELECT status,payment,COUNT(*) AS orders,SUM(total) AS totalPaise FROM orders GROUP BY status,payment'),
    products: products(),
    lots: all(`SELECT l.*,COALESCE(r.packs,0) AS reserved FROM lots l LEFT JOIN (${reserved}) r ON r.lot_id=l.id ORDER BY l.use_by,l.id LIMIT 200`),
    stockTotals: all(`SELECT l.product_id,l.weight,SUM(COALESCE(r.packs,0)) AS reserved,
      SUM(l.available+COALESCE(r.packs,0)) AS onHand,
      MIN(CASE WHEN l.use_by>=? AND (l.available>0 OR r.packs>0) THEN l.use_by END) AS nextUseBy
      FROM lots l LEFT JOIN (${reserved}) r ON r.lot_id=l.id GROUP BY l.product_id,l.weight`, dateInIndia()),
    movements: all('SELECT * FROM movements ORDER BY id DESC LIMIT 100'),
    waste: all("SELECT l.product_id,l.weight,m.reason,-SUM(m.quantity) AS packs FROM movements m JOIN lots l ON l.id=m.lot_id WHERE m.reason IN ('spoilage','damage','expired','donation','failed delivery write-off') GROUP BY l.product_id,l.weight,m.reason"),
    customers: all("SELECT json_extract(details,'$.address.name') AS name,json_extract(details,'$.address.pin') AS pin,COUNT(*) AS orders,MAX(created) AS lastOrder FROM orders GROUP BY owner ORDER BY lastOrder DESC LIMIT 100"),
    campaigns: campaigns(), drivers: all("SELECT id,email FROM users WHERE role='delivery' ORDER BY email"),
    users: user.role === 'admin' ? all('SELECT id,email,role FROM users ORDER BY email') : [],
    tickets: all('SELECT * FROM tickets ORDER BY created DESC LIMIT 100'),
    settings: { pins: [...pins], slotCapacity }
  };
}
function staffWrite(user, resource, input) {
  const actor = user.id;
  return transaction(() => {
    if (resource === 'orders') {
      const order = get('SELECT * FROM orders WHERE id=?', field(input.id, 80));
      requireThat(order && (user.role !== 'delivery' || order.driver === actor), 'Order unavailable.', 404);
      if (input.driver !== undefined) {
        requireThat(user.role !== 'delivery' && ['placed','packed','failed'].includes(order.status), 'Assignment unavailable.', 403);
        requireThat(get("SELECT id FROM users WHERE id=? AND role='delivery'", input.driver), 'Choose a delivery user.');
        run('UPDATE orders SET driver=? WHERE id=?', input.driver, order.id);
        audit(order.id, 'driver assigned', actor);
      } else if (input.payment === 'reconciled') {
        requireThat(user.role !== 'delivery' && order.payment === 'collected', 'Payment cannot be reconciled.', 409);
        run("UPDATE orders SET payment='reconciled' WHERE id=?", order.id);
        audit(order.id, 'COD reconciled', actor);
      } else {
        const next = input.status;
        const permitted = user.role === 'delivery'
          ? { packed:['out'], out:['delivered','failed'] }
          : { placed:['packed','cancelled'], packed:['out','cancelled'], out:['delivered','failed'], failed:['packed','cancelled'] };
        requireThat(permitted[order.status]?.includes(next), 'Invalid order transition.', 409);
        requireThat(next !== 'out' || order.driver, 'Assign a driver before dispatch.', 409);
        if (['packed','out'].includes(next)) {
          requireThat(!get('SELECT 1 FROM allocations a JOIN lots l ON l.id=a.lot_id WHERE a.order_id=? AND l.use_by<?', order.id, dateInIndia()),
            'A reserved lot has passed its use-by date. Cancel the order and take a new order with fresh stock.', 409);
        }
        requireThat(next !== 'delivered' || input.cashCollected === true, 'Confirm COD collection before delivery.', 409);
        if (next === 'failed') field(input.reason, 200);
        if (next === 'cancelled') {
          for (const allocation of all('SELECT * FROM allocations WHERE order_id=?', order.id)) {
            if (order.status === 'failed') {
              movement(allocation.lot_id, -allocation.quantity, 'failed delivery write-off', actor);
            } else {
              run('UPDATE lots SET available=available+? WHERE id=?', allocation.quantity, allocation.lot_id);
              movement(allocation.lot_id, allocation.quantity, 'cancelled ' + order.id, actor);
            }
          }
        }
        run('UPDATE orders SET status=?,payment=? WHERE id=?', next, next === 'delivered' ? 'collected' : order.payment, order.id);
        audit(order.id, next === 'failed' ? 'failed: ' + input.reason.trim() : next, actor);
      }
      return viewOrder(get('SELECT * FROM orders WHERE id=?', order.id));
    }
    requireThat(user.role !== 'delivery', 'Staff role required.', 403);
    if (resource === 'lots') {
      const item = catalogue.products.find(p => p.id === input.productId);
      requireThat(item?.weights.includes(input.weight), 'Choose a product pack.');
      const useBy = field(input.useBy, 10);
      requireThat(/^\d{4}-\d{2}-\d{2}$/.test(useBy) && useBy >= dateInIndia() && useBy <= dateInIndia(365)
        && Number.isFinite(Date.parse(useBy)) && new Date(useBy).toISOString().slice(0,10) === useBy, 'Choose a valid use-by date.');
      const lot = id();
      const qty = integer(input.quantity, 1, 100000);
      run('INSERT INTO lots VALUES (?,?,?,?,?,?,?)', lot, item.id, input.weight, qty, useBy, now(), field(input.supplier, 100));
      movement(lot, qty, 'received', actor);
      return { id: lot };
    }
    if (resource === 'waste') {
      const qty = integer(input.quantity, 1, 100000);
      requireThat(['spoilage','damage','expired','donation'].includes(input.reason), 'Choose a write-off reason.');
      requireThat(run('UPDATE lots SET available=available-? WHERE id=? AND available>=?', qty, field(input.id, 80), qty).changes, 'Insufficient stock for write-off.', 409);
      movement(input.id, -qty, input.reason, actor);
      return { ok: true };
    }
    if (resource === 'products') {
      requireThat(run('UPDATE products SET price=? WHERE id=?', integer(input.price, 1, 1_000_000), field(input.id, 80)).changes, 'Unknown product.', 404);
      audit(input.id, 'price updated', actor);
      return { ok: true };
    }
    if (resource === 'tickets') {
      requireThat(['open','resolved'].includes(input.status), 'Invalid case status.');
      requireThat(run('UPDATE tickets SET status=?,response=? WHERE id=?', input.status, field(input.response, 1000, 0), field(input.id, 80)).changes, 'Unknown ticket.', 404);
      audit(input.id, 'support updated', actor);
      return { ok: true };
    }
    if (resource === 'campaigns') {
      const campaignId = field(input.id, 50);
      requireThat(/^[a-z0-9-]+$/.test(campaignId), 'Use lowercase letters, digits and hyphens for the campaign ID.');
      const dates = [input.startsAt,input.endsAt].map(value => {
        requireThat(typeof value === 'string' && /(Z|[+-]\d\d:\d\d)$/.test(value) && Number.isFinite(Date.parse(value)), 'Use ISO dates with a timezone.');
        return new Date(value).toISOString();
      });
      requireThat(dates[0] < dates[1], 'End must follow start.');
      const productIds = input.productIds;
      requireThat(Array.isArray(productIds) && productIds.length <= catalogue.products.length &&
        productIds.every(key => catalogue.products.some(p => p.id === key)), 'Invalid campaign products.');
      requireThat(['none','christmas','diwali','new-year'].includes(input.theme), 'Invalid campaign theme.');
      const previous = get('SELECT data FROM campaigns WHERE id=?', campaignId);
      const campaign = { id: campaignId, revision: (previous ? JSON.parse(previous.data).revision : 0) + 1,
        enabled: input.enabled === true, startsAt: dates[0], endsAt: dates[1], theme: input.theme,
        label: field(input.label, 50), title: field(input.title, 100), description: field(input.description, 240),
        offer: { percent: integer(input.percent, 0, 100), productIds }, image: 'auto',
        decor: { banner: true, rangoli: true, pages: 'sections', motion: 'hover' } };
      run('INSERT INTO campaigns VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET priority=excluded.priority,data=excluded.data',
        campaignId, integer(input.priority, 0, 999), JSON.stringify(campaign));
      audit(campaignId, 'campaign saved', actor);
      return campaign;
    }
    if (resource === 'users') {
      requireThat(user.role === 'admin', 'Administrator role required.', 403);
      const address = email(input.email);
      addUser(address, input.password, input.role);
      audit(address, 'staff created', actor);
      return { ok: true };
    }
    requireThat(false, 'Unknown staff action.', 404);
  });
}

const bind = '127.0.0.1';
const port = Number(process.env.PORT || 3000);
const origin = 'http://' + bind + ':' + port;
const attempts = new Map();
function limit(key, maximum) {
  const time = Date.now();
  for (const [bucket, value] of attempts) if (time >= value.until) attempts.delete(bucket);
  const attempt = attempts.get(key) || { count:0, until:time + 600_000 };
  requireThat(++attempt.count <= maximum, 'Too many requests. Try again later.', 429);
  attempts.set(key, attempt);
}
async function body(req) {
  requireThat(req.headers['content-type']?.split(';')[0] === 'application/json', 'Send JSON.', 415);
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length <= 32768) chunks.push(chunk);
  }
  requireThat(length <= 32768, 'Request too large.', 413);
  let data;
  try { data = JSON.parse(Buffer.concat(chunks).toString()); } catch { requireThat(false, 'Invalid JSON.'); }
  requireThat(data && typeof data === 'object' && !Array.isArray(data), 'Expected an object.');
  return data;
}
const cookie = (req, name) => req.headers.cookie?.split(/; */).find(c => c.startsWith(name + '='))?.slice(name.length + 1);
function setCookie(res, name, value, age) {
  res.setHeader('Set-Cookie', name + '=' + value + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + age);
}
function guest(req, res) {
  const value = cookie(req, 'mandi_guest');
  if (/^[a-f0-9]{36}$/.test(value || '')) return hash(value);
  const token = id();
  setCookie(res, 'mandi_guest', token, 60 * 60 * 24 * 90);
  return hash(token);
}
async function api(req,res,path) {
  const { method } = req;
  if (method === 'POST') requireThat(req.headers.origin === origin, 'Invalid request origin.', 403);
  if (method === 'GET' && path === 'storefront') {
    guest(req, res);
    return { products: products(), campaigns: activeCampaigns(), slots: slotOptions() };
  }
  if (method === 'POST' && path === 'login') {
    limit('login:' + req.socket.remoteAddress, 15);
    const input = await body(req);
    const user = get('SELECT * FROM users WHERE email=?', email(input.email));
    requireThat(verifyPassword(input.password, user), 'Invalid credentials.', 401);
    const token = id();
    run('DELETE FROM sessions WHERE expires<=?', Date.now());
    run('INSERT INTO sessions VALUES (?,?,?)', hash(token), user.id, Date.now() + 28_800_000);
    setCookie(res, 'mandi_staff', token, 28_800);
    return { role: user.role };
  }
  if (path === 'session' || path === 'logout' || path.startsWith('staff')) {
    const token = hash(cookie(req, 'mandi_staff') || '');
    const user = get('SELECT u.id,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>?', token, Date.now());
    requireThat(user, 'Sign in to continue.', 401);
    if (method === 'GET' && path === 'session') return user;
    if (method === 'POST' && path === 'logout') {
      run('DELETE FROM sessions WHERE token=?', token);
      setCookie(res, 'mandi_staff', '', 0);
      return { ok:true };
    }
    if (method === 'GET' && path === 'staff') return staffData(user);
    if (method === 'POST' && /^staff\/[a-z]+$/.test(path)) return staffWrite(user, path.split('/')[1], await body(req));
  }
  if (path === 'orders' && method === 'GET') {
    return all('SELECT * FROM orders WHERE owner=? ORDER BY created DESC LIMIT 100', guest(req,res)).map(viewOrder);
  }
  if (path === 'orders' && method === 'POST') {
    limit('orders:' + req.socket.remoteAddress, 60);
    return createOrder(guest(req,res), await body(req));
  }
  if (path === 'support' && method === 'POST') {
    limit('support:' + req.socket.remoteAddress, 30);
    const input = await body(req);
    const order = get('SELECT id FROM orders WHERE id=? AND owner=?', field(input.orderId, 80), guest(req,res));
    requireThat(order, 'Order unavailable.', 404);
    const ticket = id();
    run('INSERT INTO tickets(id,order_id,message,created) VALUES (?,?,?,?)', ticket, order.id, field(input.message, 1000), now());
    return { id: ticket };
  }
  if (method === 'GET' && /^orders\/AM-[0-9a-f]+\/(receipt|support)$/.test(path)) {
    const [, orderId, action] = path.split('/');
    const row = get('SELECT * FROM orders WHERE id=? AND owner=?', orderId, guest(req,res));
    requireThat(row, 'Order unavailable.', 404);
    return action === 'receipt' ? viewOrder(row) : all('SELECT id,message,status,response,created FROM tickets WHERE order_id=? ORDER BY created DESC LIMIT 100', orderId);
  }
  requireThat(false, 'Endpoint unavailable.', 404);
}

const contentTypes = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8',
  '.png':'image/png', '.jpg':'image/jpeg', '.webp':'image/webp', '.ttf':'font/ttf' };
createServer(async (req,res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'; form-action 'self'");
  try {
    requireThat(req.headers.host === bind + ':' + port, 'Use the displayed local URL.', 400);
    const pathname = decodeURIComponent(new URL(req.url, origin).pathname);
    if (pathname.startsWith('/api/v1/')) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(await api(req,res,pathname.slice(8))));
      return;
    }
    requireThat(req.method === 'GET' || req.method === 'HEAD', 'Method unavailable.', 405);
    const path = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    const type = contentTypes[extname(path)];
    requireThat(path.startsWith(resolve(root) + sep) && type && statSync(path,{ throwIfNoEntry:false })?.isFile(), 'File unavailable.', 404);
    res.setHeader('Content-Type', type);
    if (req.method === 'HEAD') res.end();
    else createReadStream(path).on('error', () => res.destroy()).pipe(res);
  } catch (error) {
    if (!error.status) console.error(error);
    res.statusCode = error.status || 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: error.status ? error.message : 'The server could not complete the request.' }));
  }
}).listen(port, bind, () => {
  console.log('Aamchi Mandi at ' + origin + ' · database ' + resolve(state, 'aamchi-mandi.sqlite'));
  const admin = get("SELECT email FROM users WHERE role='admin' ORDER BY email LIMIT 1");
  if (admin) console.log('Staff administrator: ' + admin.email);
  else console.warn('Staff sign-in requires an administrator. Set MANDI_ADMIN_PASSWORD in this terminal and restart the server.');
});

import { currentCampaigns, inCampaignPreview, offerPercent, packPrice } from './campaign-model.js';
import { mountStorefrontExtras } from './storefront-extras.js';
import { couponPreview, couponQuote, normalizeCoupon } from './coupon-model.js';

import { api, loadPilot } from './pilot-api.js';

const $ = (s,root=document) => root.querySelector(s);
const $$ = (s,root=document) => [...root.querySelectorAll(s)];
const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money = value => new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:Number.isInteger(value)?0:2,maximumFractionDigits:2}).format(value);
const asset = name => './assets/'+name;
const page = location.pathname.split('/').pop().replace('.html','') || 'index';
const params = new URLSearchParams(location.search);
const isPreview = inCampaignPreview();
let pilot;
try { pilot = await loadPilot(isPreview); }
catch { document.querySelector('#app').textContent = 'The store is temporarily unavailable. Please reload to try again.'; throw new Error('Storefront API unavailable'); }
const campaigns = pilot?.campaigns ?? currentCampaigns({ preview: isPreview });
const statePrefix = isPreview ? 'am-fresh-campaign-preview-' : 'am-fresh-';
const {products,categories} = { ...window.MANDI, ...pilot };
const product = id => products.find(p=>p.id===id);
const available = (p, weight) => pilot ? (p.stock[weight] || 0) : Infinity;
const packAvailability = (p, weight) => pilot && !available(p, weight) ? ' · Sold out' : '';
const weightLabel = (p,w) => p.unit ? (w>1?w+' ':'')+p.unit+(w>1?'s':'') : w<1 ? w*1000+' g' : w+' kg';
const read = (key,fallback) => {try {return JSON.parse(localStorage.getItem(statePrefix+key)) ?? fallback;} catch {return fallback;}};
const save = (key,value) => {try {localStorage.setItem(statePrefix+key,JSON.stringify(value));return true;} catch {return false;}};
const validRows = rows => Array.isArray(rows) ? rows.filter(x=>x&&product(x.id)&&product(x.id).weights.includes(x.weight)&&Number.isInteger(x.qty)&&x.qty>0&&x.qty<=20).map(x=>({id:x.id,weight:x.weight,qty:x.qty})) : [];
let cart = validRows(read('cart',[]));
let couponCode = cart.length ? normalizeCoupon(read('coupon','')) : '';
let favourites = read('favourites',[]); if(!Array.isArray(favourites))favourites=[]; favourites=favourites.filter(id=>product(id));
let profile = read('profile',{});if(!profile||typeof profile!=='object'||Array.isArray(profile))profile={};
let addresses = read('addresses',[]);if(!Array.isArray(addresses))addresses=[]; addresses=addresses.filter(x=>x&&typeof x==='object'&&typeof x.line==='string'&&typeof x.id==='string');
profile=Object.fromEntries(['name','email','phone'].map(key=>[key,typeof profile[key]==='string'?profile[key].trim():'']));
const recentDate = days => {const d=new Date();d.setDate(d.getDate()-days);return d.toISOString();};
const initialOrders = [
  {id:'AM-DEMO-1028',date:recentDate(0),status:'out',items:[{id:'tomato',weight:0.5,qty:2},{id:'greens',weight:0.25,qty:1},{id:'orange',weight:0.5,qty:1}],address:{name:'Mandi shopper',line:'Sample apartment, Mumbai',pin:'400001',phone:'Demo address'},slot:'Tomorrow, 7–9 am',sample:true},
  {id:'AM-DEMO-1021',date:recentDate(4),status:'delivered',items:[{id:'family',weight:1,qty:1},{id:'banana',weight:0.5,qty:1}],address:{name:'Mandi shopper',line:'Sample apartment, Mumbai',pin:'400001',phone:'Demo address'},slot:'Morning, 7–9 am',sample:true},
  {id:'AM-DEMO-1014',date:recentDate(9),status:'delivered',items:[{id:'sabzi-kit',weight:1,qty:2},{id:'orange',weight:1,qty:1}],address:{name:'Mandi shopper',line:'Sample apartment, Mumbai',pin:'400001',phone:'Demo address'},slot:'Morning, 7–9 am',sample:true}
];
// An order stores pack prices at checkout so seasonal expiry cannot change a receipt.
function validOrderRows(rows) {
  return validRows(rows).map(row => {
    const stored = rows.find(item => item?.id === row.id && item.weight === row.weight);
    const regular = stored.regularPaise, amount = stored.packPaise;
    if (!Number.isSafeInteger(regular) || !Number.isSafeInteger(amount) ||
        amount < 0 || regular < amount) return row;
    return { ...row, regularPaise: regular, packPaise: amount };
  });
}
let storedOrders=read('orders',null);
let orders=Array.isArray(storedOrders)?storedOrders.filter(x=>x&&typeof x.id==='string'&&typeof x.date==='string'&&['placed','packed','out','delivered','cancelled'].includes(x.status)&&Array.isArray(x.items)).map(x=>({...x,items:validOrderRows(x.items)})):initialOrders;
if (pilot && ['orders','order','track'].includes(page)) {
  try { orders = await api('orders'); }
  catch { $('#app').textContent = 'Order history could not load. Please reload to try again.'; throw new Error('Orders API unavailable'); }
}
const dateLabel=d=>{const date=new Date(d);return Number.isNaN(date.getTime())?'Sample date':new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric'}).format(date);};
const statuses={placed:'Order placed',packed:'Packed with care',out:'Out for delivery',delivered:'Delivered',cancelled:'Cancelled',failed:'Delivery attempted'};
const priceFor = (item, weight) => packPrice(item, weight, campaigns);
const rowPrice = (row, receipt = false) => {
  if (!receipt) return priceFor(product(row.id), row.weight);
  if (row.packPaise !== undefined) return { amount: row.packPaise, regular: row.regularPaise };
  return packPrice(product(row.id), row.weight);
};
const subtotalPaise = (rows, receipt = false) =>
  rows.reduce((sum, row) => sum + rowPrice(row, receipt).amount * row.qty, 0);
const subtotal = (rows, receipt = false) => subtotalPaise(rows, receipt) / 100;
const savings = (rows, receipt = false) => rows.reduce((sum, row) => {
  const { regular, amount } = rowPrice(row, receipt);
  return sum + (regular - amount) * row.qty;
}, 0) / 100;
function deliveryPaise(rows, netPaise) {
  return rows.length && netPaise < 49_900 ? 2900 : 0;
}
function cartTotals(rows = cart) {
  const merchandisePaise = subtotalPaise(rows);
  const coupon = couponQuote(couponCode, merchandisePaise);
  const netPaise = merchandisePaise - coupon.discountPaise;
  return { merchandisePaise, coupon, netPaise, deliveryPaise: deliveryPaise(rows, netPaise) };
}
function receiptTotals(order) {
  const merchandisePaise = subtotalPaise(order.items, true);
  const stored = order.coupon;
  const coupon = typeof stored?.code === 'string' && Number.isSafeInteger(stored.discountPaise) &&
    stored.discountPaise > 0 && stored.discountPaise <= merchandisePaise ? stored : null;
  const netPaise = merchandisePaise - (coupon?.discountPaise || 0);
  const delivery = Number.isSafeInteger(order.deliveryPaise) && order.deliveryPaise >= 0
    ? order.deliveryPaise : deliveryPaise(order.items, netPaise);
  return { coupon, delivery, total: (netPaise + delivery) / 100 };
}
const count = () => cart.reduce((n,x)=>n+x.qty,0);
const initials = () => String(profile.name || 'Mandi Shopper').trim().split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase();
const icons={
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
 basket:'<path d="M3 10h18l-2 10H5L3 10Z"/><path d="m7 10 4-7m6 7-4-7M8 13v4m4-4v4m4-4v4M2 10h20"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 22v-3a8 8 0 0 1 16 0v3"/>',
 leaf:'<path d="M20 3C10 1 3 6 5 15c9 5 16-2 15-12Z"/><path d="M3 21 16 8"/>',
 heart:'<path d="m12 21-8-8C-3 6 7-1 12 6c5-7 15 0 8 7l-8 8Z"/>',
 pin:'<path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.5"/>',
 truck:'<path d="M2 5h12v12H2zM14 9h4l4 5v3h-8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
 check:'<path d="m5 12 4 4L19 6"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',
 box:'<path d="m3 7 9-5 9 5v11l-9 4-9-4V7Zm0 0 9 5 9-5M12 12v10M7 4l10 5"/>',
 home:'<path d="m2 11 10-9 10 9M5 9v12h14V9M9 21v-8h6v8"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9 8a3 3 0 1 1 4 3c-1 0-1 2-1 2m0 4h.01"/>',
 edit:'<path d="m4 16-1 5 5-1L21 7l-4-4L4 16Zm10-10 4 4"/>',
 shield:'<path d="m12 2 8 4v6c0 5-8 10-8 10S4 17 4 12V6l8-4Z"/><path d="m8 12 3 3 5-6"/>',
 chevron:'<path d="m8 10 4 4 4-4"/>',
 pause:'<path d="M8 5v14M16 5v14"/>',
 play:'<path d="m8 4 12 8-12 8V4Z"/>'
};
function icon(name,extra=''){return `<svg class="icon ${extra}" viewBox="0 0 24 24" aria-hidden="true">${icons[name]||icons.leaf}</svg>`;}
function imageHTML(p,extra='',loading='lazy'){
 if(p.images)return `<div class="produce-collage ${extra}" aria-label="${esc(p.name)}">${p.images.slice(0,4).map((name,i)=>`<img src="${asset(name)}" alt="${i?'':esc(p.name)}" loading="${loading}">`).join('')}</div>`;
 return `<img class="${extra}" src="${asset(p.image)}" alt="${esc(p.name)}" loading="${loading}" width="420" height="320">`;
}
function header(){return `<div class="topline"><div class="wrap"><span>${icon('leaf')} A little closer to fresh.</span><span>Design demo <i>·</i> Sample prices & orders</span></div></div>
 <header class="header"><div class="header-main wrap"><a class="brand" href="./index.html" aria-label="Aamchi Mandi home"><img src="${asset('aamchi-mandi-logo.png')}" alt="Aamchi Mandi — Taza Mandi, Smart Delivery" width="146" height="78"></a><button class="location-button" data-location>${icon('pin')}<span><small>YOUR NEIGHBOURHOOD</small><strong id="location-label">${esc(read('pin','Mumbai'))}</strong></span>${icon('chevron')}</button><form class="header-search" action="./shop.html">${icon('search')}<input name="q" aria-label="Search produce" placeholder="What’s cooking? Find your fresh picks…" value="${esc(params.get('q')||'')}"></form><a aria-label="My account" class="account-link ${['account','orders','addresses','track','order'].includes(page)?'active':''}" href="./account.html">${icon('user')}<span>My account</span></a><a class="header-basket" href="./cart.html" aria-label="Your tokri, ${count()} items">${icon('basket')}<span>My tokri<strong data-cart-total>${money(cartTotals().netPaise / 100)}</strong></span><b data-cart-count>${count()}</b></a></div>
 <nav class="main-nav wrap" aria-label="Main navigation"><a class="${page==='index'?'active':''}" href="./index.html">Home</a><a class="${page==='shop'&&!params.has('category')?'active':''}" href="./shop.html">Shop all</a><a href="./shop.html?category=vegetables">Vegetables</a><a href="./shop.html?category=fruits">Fruits</a><a href="./shop.html?category=baskets">Family baskets</a><a href="./shop.html?category=kits">Meal combos</a><a href="./about.html">Our story</a><a class="rozana-nav" href="./wishlist.html">${icon('heart')} My Rozana list</a></nav></header>`;}
function footer(){return `<footer class="footer"><div class="wrap footer-grid"><div class="footer-intro"><span class="wordmark">aamchi <em>mandi.</em>${icon('leaf')}</span><p>Familiar freshness.<br>A little closer to home.</p><span class="footer-marathi" lang="mr">आपली माणसं. आपली मंडी.</span></div><div><h3>Your daily mandi</h3><a href="./shop.html">Shop all produce</a><a href="./shop.html?category=baskets">Family baskets</a><a href="./shop.html?category=kits">Meal combos & kits</a><a href="./wishlist.html">Your Rozana list</a></div><div><h3>A little help</h3><a href="./account.html">My account</a><a href="./orders.html">Orders & tracking</a><a href="./addresses.html">Saved addresses</a><a href="./help.html">Help & FAQs</a></div><div class="footer-note"><h3>Made for your everyday.</h3><p>This is an interactive design demo. Prices, delivery slots and orders are samples. No payments or real deliveries.</p></div></div><div class="wrap footer-bottom"><span>© ${new Date().getFullYear()} Aamchi Mandi · Fresh design concept</span><span>With a little Indian warmth. ${icon('leaf')}</span></div></footer><nav class="mobile-nav" aria-label="Mobile navigation">${[['index','home','Home'],['shop','grid','Shop'],['cart','basket','Tokri'],['orders','box','Orders'],['account','user','You']].map(([p,i,label])=>`<a href="./${p}.html" ${p===page?'aria-current="page"':''}>${icon(i)}<span>${label}</span>${p==='cart'?`<b data-cart-count>${count()}</b>`:''}</a>`).join('')}</nav>`;}
function crumbs(title){return `<div class="breadcrumbs"><a href="./index.html">Home</a><span>/</span><span>${esc(title)}</span></div>`;}
function heading(eyebrow,title,description=''){return `<div class="page-heading"><span class="eyebrow">${eyebrow}</span><h1>${title}</h1>${description?`<p>${description}</p>`:''}</div>`;}
function discountBadge(p, className = '') {
  const percent = offerPercent(campaigns, p.id);
  return percent ? `<span class="offer-badge ${className}">${percent}% off</span>` : '';
}
function priceMarkup(p, weight) {
  const { regular, amount } = priceFor(p, weight);
  return `${amount < regular ? `<del aria-label="Regular price ${money(regular / 100)}">${money(regular / 100)}</del>` : ''}<strong>${money(amount / 100)}</strong>`;
}
function card(p){return `<article class="product-card" data-product="${p.id}"><a class="product-photo ${p.tone}" href="./product.html?id=${p.id}">${imageHTML(p)}${discountBadge(p,'product-tag') || `<span class="product-tag">${p.tag}</span>`}</a><button class="wish-button ${favourites.includes(p.id)?'saved':''}" data-wish="${p.id}" aria-label="${favourites.includes(p.id)?'Remove':'Save'} ${p.name} ${favourites.includes(p.id)?'from':'to'} Rozana list" aria-pressed="${favourites.includes(p.id)}">${icon('heart')}</button><div class="product-info"><span class="local-name" lang="mr">${p.local}</span><h3><a href="./product.html?id=${p.id}">${p.name}</a></h3><div class="product-weight"><label class="sr-only" for="weight-${p.id}">Pack size for ${p.name}</label><select id="weight-${p.id}" data-weight="${p.id}">${p.weights.map(w=>`<option value="${w}">${weightLabel(p,w)}${packAvailability(p,w)}</option>`).join('')}</select>${icon('chevron')}<span>${pilot?'Pack price':'Sample price'}</span></div><div class="product-actions"><span class="pack-price" data-price="${p.id}" aria-live="polite">${priceMarkup(p,p.weights[0])}</span><button class="add-button" data-add="${p.id}" aria-label="Add ${p.name} to tokri">Add ${icon('plus')}</button></div></div></article>`;}
function categoryCard(c){return `<a class="category-card" href="./shop.html?category=${c.id}"><div class="category-image ${c.tone}">${imageHTML(c)}</div><h3>${c.name}</h3><span>${c.caption}</span></a>`;}
function shopIllustration() {
  return `<div class="hero-art" id="hero-art">
    <div class="art-orbit" aria-hidden="true"></div>
    <div class="hero-stall">
      <img class="hero-stall-image" src="${asset('mandi-stall.webp')}" alt="Painted neighbourhood produce shop with fresh fruit and vegetables and a woven tokri out front" width="1536" height="1024" fetchpriority="high">
      <span class="hero-stall-sign">Aamchi Mandi</span>
      <svg class="stall-motion" viewBox="0 0 1536 1024" aria-hidden="true">
        <defs>
          <radialGradient id="stall-mango-shade" cx="32%" cy="24%" r="76%"><stop stop-color="#ffda67"/><stop offset=".62" stop-color="#efb62c"/><stop offset="1" stop-color="#c6871d"/></radialGradient>
          <radialGradient id="stall-tomato-shade" cx="30%" cy="25%" r="75%"><stop stop-color="#fb8952"/><stop offset=".57" stop-color="#df4729"/><stop offset="1" stop-color="#9b3121"/></radialGradient>
          <linearGradient id="stall-carrot-shade"><stop stop-color="#ffc078"/><stop offset=".55" stop-color="#ec7a34"/><stop offset="1" stop-color="#ba541f"/></linearGradient>
        </defs>
        <g class="stall-pick stall-mango">
          <path d="M-47 1c3-34 34-47 65-28C53-6 36 31 7 37c-29 6-57-8-54-36Z" fill="url(#stall-mango-shade)"/>
          <path d="M-20-22q-3-16 6-19m-5 10q19-15 35-8q-14 19-34 9" fill="#52743b" stroke="#52743b" stroke-width="2"/>
          <path d="M-35-2q2-11 12-17" fill="none" stroke="#ffe9a2" stroke-width="4" stroke-linecap="round" opacity=".6"/>
        </g>
        <g class="stall-pick stall-tomato">
          <path d="M-34-8c0-21 19-28 36-24c18-5 33 7 33 23C35 15 18 31 0 29c-22 4-35-15-34-37Z" fill="url(#stall-tomato-shade)"/>
          <path d="m-2-28-15-7 7 10-13 2 17 3-2 7 9-7 13 6-6-11 14-6-19 3 2-13-4-2Z" fill="#476b35"/>
          <path d="M-22-11q4-8 10-10" fill="none" stroke="#ffad81" stroke-width="4" stroke-linecap="round" opacity=".75"/>
        </g>
        <g class="stall-pick stall-carrot">
          <path d="M-6-28q-9-13-19-16q0-11 21 7q-9-17-4-25q8 2 10 23q4-17 12-17q4 5-10 26" fill="#6f904a"/>
          <path d="M-16-22q15-18 31-3C23-12 3 32-10 45q-12-34-6-67Z" fill="url(#stall-carrot-shade)"/>
          <path d="m-14-12 9 2m10 8-9 1m-8 11 6 1m7 8-7 2" fill="none" stroke="#a95a34" stroke-width="2" stroke-linecap="round" opacity=".7"/>
        </g>
      </svg>
    </div>
    <div class="harvest-caption"><span class="tiny-leaf">${icon('leaf')}</span><span>Picked with care.<br><strong>Packed with a little love.</strong></span></div>
    <button type="button" class="animation-toggle" id="animation-toggle" aria-pressed="false">${icon('pause')} Pause illustration</button>
  </div>`;
}
function home(){return `<section class="hero wrap"><div class="hero-copy"><span class="eyebrow"><i></i> YOUR EVERYDAY, A LITTLE FRESHER</span><h1>Your mandi.<br>A little <em>closer.</em></h1><p>Fresh fruits. Everyday veggies. Your daily tokri of goodness.</p><div class="hero-actions"><a class="button primary" href="./shop.html">Fill your tokri ${icon('basket')}</a><a class="quiet-link" href="./about.html">Meet Aamchi Mandi</a></div><div class="hero-marathi"><span lang="mr">ताजी मंडी. स्मार्ट डिलिव्हरी.</span><span>A familiar feeling. A fresh beginning.</span></div></div>${shopIllustration()}</section>
 <div class="promise-band"><div class="wrap promise-grid"><span>${icon('leaf')} A fresh pick for every day</span><span>${icon('basket')} Weights that work for you</span><span>${icon('truck')} From mandi to your doorstep</span></div></div>
 <section class="section wrap"><div class="section-heading"><div><span class="eyebrow">A LITTLE OF WHAT YOU LOVE</span><h2>What’s in your tokri today?</h2></div><a class="text-link" href="./shop.html">Explore all categories</a></div><div class="category-grid">${categories.map(categoryCard).join('')}</div></section>
 <section class="section picks-section wrap"><div class="section-heading"><div><span class="eyebrow">YOUR DAILY DOSE OF GOODNESS</span><h2>Fresh picks. Familiar favourites.</h2></div><a class="text-link" href="./shop.html">See the whole mandi</a></div><div class="product-grid">${products.slice(0,4).map(card).join('')}</div></section>
 <section class="family-section wrap"><div class="family-copy"><span class="eyebrow">A LITTLE LESS PLANNING</span><h2>One tokri.<br>So many good meals.</h2><p>Our family baskets and ready-to-cook combinations make the everyday question a little easier.</p><span class="family-hindi" lang="mr">आज काय शिजवायचं?</span><a class="button primary" href="./shop.html?category=baskets">Find your family basket</a></div><div class="family-preview">${imageHTML(products[6])}<div class="family-sticker">The family<br><em>tokri</em><small>Sample basket · ${money(priceFor(products[6],1).amount/100)}</small></div></div></section>
 <section class="section wrap story-strip"><div><span class="eyebrow">ROOTED IN SOMETHING FAMILIAR</span><h2>A neighbourhood feeling.<br>A simpler way to shop.</h2></div><div><p>The joy of choosing your greens. That first bite of a sweet orange. Aamchi Mandi brings the little things you love about your local mandi a little closer.</p><a class="text-link" href="./about.html">Our little story</a></div></section>`;}
let shopOffer = params.get('offer') === 'festival' && campaigns.some(campaign => campaign.offer?.percent > 0);
let shopCategory=params.get('category')||'all', shopQuery=params.get('q')||'', shopSort='featured', shopPrice='all';
if(!['all',...categories.map(c=>c.id)].includes(shopCategory))shopCategory='all';
function filteredProducts(){let rows=products.filter(p=>(shopCategory==='all'||p.category===shopCategory||shopCategory==='seasonal'&&p.seasonal)&&(`${p.name} ${p.local} ${p.tag}`.toLowerCase().includes(shopQuery.toLowerCase()))&&(shopPrice==='all'||priceFor(p,p.weights[0]).amount<=Number(shopPrice)*100)&&(!shopOffer||offerPercent(campaigns,p.id)>0));if(shopSort==='low')rows.sort((a,b)=>priceFor(a,a.weights[0]).amount-priceFor(b,b.weights[0]).amount);if(shopSort==='high')rows.sort((a,b)=>priceFor(b,b.weights[0]).amount-priceFor(a,a.weights[0]).amount);if(shopSort==='name')rows.sort((a,b)=>a.name.localeCompare(b.name));return rows;}
function shop(){return `<div class="wrap">${crumbs('Shop the mandi')}${heading('THE LITTLE EVERYDAY ESSENTIALS','A fresh pick for every kind of day.','Pick your favourites, choose a weight, and make this tokri yours.')}<div class="shop-layout"><aside class="shop-filters"><h2>Shop by category</h2><div class="filter-categories">${[{id:'all',name:'All produce'},...categories].map(c=>`<button data-filter="${c.id}" class="${shopCategory===c.id?'selected':''}" aria-pressed="${shopCategory===c.id}">${c.name}<span>${c.id==='all'?products.length:products.filter(p=>p.category===c.id||c.id==='seasonal'&&p.seasonal).length}</span></button>`).join('')}</div><fieldset><legend>Sample pack price</legend>${[['all','All prices'],['30','Up to ₹30'],['60','Up to ₹60'],['100','Up to ₹100']].map(([v,l])=>`<label><input type="radio" name="price" value="${v}" ${v==='all'?'checked':''}> ${l}</label>`).join('')}</fieldset><div class="filter-note">${icon('leaf')}<h3>A little note on prices.</h3><p>All prices and availability in this concept are illustrative.</p></div></aside><div><div class="shop-toolbar"><p id="shop-results"></p><label class="sort-control">Sort by <select id="shop-sort"><option value="featured">Our favourites</option><option value="low">Price: low to high</option><option value="high">Price: high to low</option><option value="name">Name: A–Z</option></select>${icon('chevron')}</label></div><div id="shop-query"></div><div class="product-grid shop-grid" id="shop-grid"></div><div id="shop-empty" class="empty-state" hidden>${icon('search')}<h2>No fresh picks found.</h2><p>Try a different word or clear your filters.</p><button class="button primary" data-clear-filters>Show all produce</button></div></div></div></div>`;}
function renderShop(){const rows=filteredProducts();$('#shop-grid').innerHTML=rows.map(card).join('');$('#shop-results').textContent=`${rows.length} fresh find${rows.length===1?'':'s'}`;$('#shop-empty').hidden=rows.length>0;$('#shop-query').innerHTML=shopOffer?`<div class="search-result-note">Festival offer <button data-clear-filters>Show all produce</button></div>`:shopQuery?`<div class="search-result-note">Searching for “${esc(shopQuery)}” <button data-clear-filters>Clear search</button></div>`:'';$$('[data-filter]').forEach(b=>{b.classList.toggle('selected',b.dataset.filter===shopCategory);b.setAttribute('aria-pressed',String(b.dataset.filter===shopCategory));});}
function detail(){const p=product(params.get('id'));if(!p)return notFound('This fresh pick is missing.','Explore the other good things in our mandi.','./shop.html','Explore the mandi');return `<div class="wrap">${crumbs(p.name)}<div class="product-detail"><div class="detail-photo ${p.tone}">${imageHTML(p,'','eager')}${discountBadge(p) || `<span>${p.tag}</span>`}</div><div class="detail-info"><span class="eyebrow">${categories.find(c=>c.id===p.category).name}</span><p class="local-name" lang="mr">${p.local}</p><h1>${p.name}</h1><p class="detail-description">${p.detail}</p><div class="detail-price"><span class="pack-price" id="detail-price" aria-live="polite">${priceMarkup(p,p.weights[0])}</span><span>${pilot?'Selected pack price':'Sample price for selected pack'}</span></div><fieldset class="weight-options"><legend>Pick your pack</legend>${p.weights.map((w,i)=>`<label class="${i?'':'chosen'}"><input type="radio" name="detail-weight" value="${w}" ${i?'':'checked'}>${weightLabel(p,w)}<small>${money(priceFor(p,w).amount/100)}${packAvailability(p,w)}</small></label>`).join('')}</fieldset><div class="detail-actions"><button class="button primary" data-add="${p.id}" data-detail>Add to my tokri ${icon('basket')}</button><button class="button secondary" data-wish="${p.id}" aria-pressed="${favourites.includes(p.id)}">${icon('heart')} Save to Rozana</button></div><div class="detail-assurance"><span>${icon('leaf')} Selected with care</span><span>${icon('shield')} Simple weight selection</span></div><details open><summary>Keep it fresh</summary><p>${p.storage}</p></details><details><summary>Delivery</summary><p>${pilot?'Check your PIN and choose a delivery date at checkout.':'Try a sample delivery slot at checkout.'}</p></details></div></div><section class="section"><div class="section-heading"><h2>A few more good things.</h2><a class="text-link" href="./shop.html">Explore the mandi</a></div><div class="product-grid">${products.filter(x=>x.id!==p.id).slice(0,4).map(card).join('')}</div></section></div>`;}
function couponMessage(coupon) {
  if (coupon.status === 'empty') return 'Enter a coupon code.';
  if (coupon.status === 'unknown') return 'That coupon code is unavailable.';
  if (coupon.status === 'minimum') return `Add ${money(coupon.remainingPaise / 100)} more in items after offers to use ${coupon.code}.`;
  return `${coupon.code} applied. You saved ${money(coupon.discountPaise / 100)}.`;
}
function couponForm(coupon) {
  const { code, percent, minimumPaise, maxDiscountPaise } = couponPreview;
  const selected = coupon.status === 'applied' || coupon.status === 'minimum';
  return `<div class="coupon-box">
    <form id="coupon-form">
      <label for="coupon-code">Coupon code</label>
      <div class="coupon-entry">
        <input id="coupon-code" name="coupon" type="text" maxlength="32" autocapitalize="characters" spellcheck="false" autocomplete="off" placeholder="Enter coupon code" value="${selected ? esc(coupon.code) : ''}" aria-describedby="coupon-hint coupon-feedback">
        <button type="submit" class="button secondary small">Apply</button>
      </div>
    </form>
    <p id="coupon-hint" class="fine-print">Try <strong>${code}</strong> for ${percent}% off orders of ${money(minimumPaise / 100)} or more after festival offers. Max saving ${money(maxDiscountPaise / 100)}.</p>
    <div class="coupon-result">
      <p id="coupon-feedback" class="coupon-feedback" data-error="${coupon.status === 'minimum'}" role="status">${selected ? esc(couponMessage(coupon)) : ''}</p>
      ${selected ? '<button type="button" class="quiet-link" data-remove-coupon>Remove coupon</button>' : ''}
    </div>
  </div>`;
}
function summary(rows = cart, checkoutLink = true) {
  const { merchandisePaise, coupon, netPaise, deliveryPaise: delivery } = cartTotals(rows);
  const discount = savings(rows);
  return `<div class="order-summary">
    <span class="eyebrow">A LITTLE LOOK INSIDE</span><h2>Your tokri total</h2>
    <div class="summary-row"><span>${discount ? 'Items before offer' : 'Subtotal'}</span><strong>${money(merchandisePaise / 100 + discount)}</strong></div>
    ${discount ? `<div class="summary-row festival-saving"><span>Festival savings</span><strong>−${money(discount)}</strong></div>` : ''}
    ${couponForm(coupon)}
    ${coupon.discountPaise ? `<div class="summary-row festival-saving"><span>Coupon · ${esc(coupon.code)}</span><strong>−${money(coupon.discountPaise / 100)}</strong></div>` : ''}
    <div class="summary-row"><span>Delivery</span><strong>${delivery ? money(delivery / 100) : 'Free'}</strong></div>
    <div class="summary-row total"><span>Total</span><strong>${money((netPaise + delivery) / 100)}</strong></div>
    <p class="delivery-hint">${delivery ? `${money((49_900 - netPaise) / 100)} more for free sample delivery (after discounts).` : 'A full tokri, with free sample delivery.'}</p>
    ${checkoutLink ? '<a class="button primary full" href="./checkout.html">Continue to checkout</a>' : '<p id="checkout-error" role="alert" class="form-error"></p><button type="button" id="place-order" class="button primary full">Place '+(pilot?'COD':'demo')+' order</button>'}
    <p class="fine-print">Illustrative prices. No real payment or delivery.</p>
  </div>`;
}
function cartRow(x,i,editable=true){const p=product(x.id);return `<article class="cart-row"><a class="cart-thumb ${p.tone}" href="./product.html?id=${p.id}">${imageHTML(p)}</a><div class="cart-row-info"><span class="local-name" lang="mr">${p.local}</span><h3><a href="./product.html?id=${p.id}">${p.name}</a></h3><span>${weightLabel(p,x.weight)} ${editable?'per pack':'× '+x.qty}</span>${editable?`<button class="remove-button" data-remove="${i}">Remove</button>`:''}</div>${editable?`<div class="quantity-control"><button data-quantity="${i}" data-delta="-1" aria-label="Remove one pack of ${p.name}">−</button><span>${x.qty}</span><button data-quantity="${i}" data-delta="1" aria-label="Add one pack of ${p.name}">+</button></div>`:''}<strong class="row-price">${money(rowPrice(x,!editable).amount*x.qty/100)}</strong></article>`;}
function cartPage(){return `<div class="wrap">${crumbs('Your tokri')}${heading('GOOD THINGS, ALL TOGETHER','Your little tokri of goodness.')}<div id="cart-content">${cartContents()}</div></div>`;}
function cartContents(){if(!cart.length)return `<div class="empty-state spacious">${icon('basket')}<h2>A little empty. A lot of possibility.</h2><p>Your everyday favourites are waiting to come home.</p><a class="button primary" href="./shop.html">Let’s fill your tokri</a></div><section class="section"><h2>A few familiar favourites.</h2><div class="product-grid">${products.slice(0,4).map(card).join('')}</div></section>`;return `<div class="cart-layout"><div class="panel cart-list"><div class="panel-heading"><h2>${count()} good thing${count()===1?'':'s'} in your tokri</h2><a class="text-link" href="./shop.html">Keep shopping</a></div>${cart.map((x,i)=>cartRow(x,i)).join('')}<div class="cart-bottom-note">${icon('leaf')} Every little choice makes a lovely meal.</div></div>${summary()}</div>`;}
function addressForm(value={},id='address-form'){return `<form id="${id}" class="address-form"><input type="hidden" name="id" value="${esc(value.id||'')}"><div class="form-grid"><label>Full name<input name="name" autocomplete="name" required maxlength="80" value="${esc(value.name||profile.name||'')}" placeholder="Your full name"></label><label>Mobile number<input name="phone" type="tel" autocomplete="tel" pattern="[6-9][0-9]{9}" maxlength="10" required value="${esc(value.phone||profile.phone||'')}" placeholder="10-digit mobile number"></label><label class="wide">House, building & street<input name="line" autocomplete="street-address" required maxlength="200" value="${esc(value.line||'')}" placeholder="House / flat no., building, street"></label><label>Area / locality<input name="area" autocomplete="address-line2" required maxlength="80" value="${esc(value.area||'')}" placeholder="e.g. Dadar West"></label><label>PIN code<input name="pin" autocomplete="postal-code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required value="${esc(value.pin||'')}" placeholder="e.g. 400028"></label><label>City<input name="city" autocomplete="address-level2" required maxlength="60" value="${esc(value.city||'Mumbai')}"></label><label>Address label<select name="label"><option ${value.label==='Home'?'selected':''}>Home</option><option ${value.label==='Work'?'selected':''}>Work</option><option ${value.label==='Other'?'selected':''}>Other</option></select></label></div><p class="fine-print">${pilot?'Saved addresses stay in this browser. Checkout saves a delivery address with your order.':'Use sample details for this design review. This saves only in this browser.'}</p><button class="button primary" type="submit">${id==='checkout-address'?'Use this address':'Save address'}</button></form>`;}
let selectedAddress=addresses[0]?.id||'';
function checkout(){if(!cart.length)return `<div class="wrap">${crumbs('Checkout')}${notFound('Your tokri is waiting to be filled.','Add a few fresh picks before you check out.','./shop.html','Shop the mandi')}</div>`;return `<div class="wrap">${crumbs('Checkout')}${heading('THE LAST LITTLE STEP','Goodness, on its way.',pilot?'Pay cash when your order arrives.':'Complete a sample checkout. No payment will be taken.')}<div class="cart-layout"><div class="checkout-panels"><section class="panel"><div class="panel-heading"><h2>${icon('pin')} Where’s your tokri going?</h2></div><div id="checkout-addresses">${checkoutAddresses()}</div><details ${addresses.length?'':'open'} class="new-address"><summary>Add a delivery address</summary>${addressForm({},'checkout-address')}</details></section><section class="panel"><h2>${icon('clock')} A good time to arrive.</h2><p class="muted">${pilot?"Choose a delivery date.":"Choose an illustrative delivery slot."}</p><div class="slot-options">${pilot ? pilot.slots.map((slot,index)=>`<label><input type="radio" name="slot" value="${esc(slot.date)}" ${index===0?"checked":""}><span>${esc(slot.date)}<strong>${esc(slot.label)}</strong></span></label>`).join("") : `<label><input type="radio" name="slot" value="Tomorrow, 7–9 am" checked><span>Tomorrow morning<strong>7–9 am</strong></span></label><label><input type="radio" name="slot" value="Day after tomorrow, 7–9 am"><span>Day after tomorrow<strong>7–9 am</strong></span></label>`}</div></section><section class="panel"><h2>${icon('shield')} ${pilot?"Cash on delivery":"A simple demo checkout."}</h2><div class="demo-payment">${icon('check')}<div><strong>${pilot?'Pay on delivery':'Simulate an order'}</strong><p>No card, UPI or payment details needed.</p></div></div><label class="checkbox-line"><input type="checkbox" id="demo-confirm"> ${pilot?'I confirm my delivery details and cash payment.':'I understand this creates a sample order only.'}</label></section></div>${summary(cart,false)}</div></div>`;}
function checkoutAddresses(){return addresses.length?`<div class="address-choices">${addresses.map(a=>`<label class="address-choice"><input type="radio" name="address" value="${esc(a.id)}" ${selectedAddress===a.id?'checked':''}><span><strong>${esc(a.label)} · ${esc(a.name)}</strong><span>${esc(a.line)}, ${esc(a.area)}, ${esc(a.city)} ${esc(a.pin)}</span><small>${esc(a.phone)}</small></span></label>`).join('')}</div>`:'<p class="muted">Add a sample address to continue.</p>';}
function accountNav(){return `<aside class="account-sidebar"><div class="mini-profile"><span class="avatar">${initials()}</span><strong>${esc(profile.name||'Mandi shopper')}</strong><small>Your demo account</small></div><nav aria-label="Account navigation">${[['account','user','My profile'],['orders','box','My orders'],['addresses','pin','My addresses'],['wishlist','heart','My Rozana list'],['help','help','Help & FAQs']].map(([p,i,label])=>`<a class="${page===p||p==='orders'&&['order','track'].includes(page)?'selected':''}" href="./${p}.html">${icon(i)}${label}</a>`).join('')}</nav><div class="account-privacy">${icon('shield')}<span>Private concept.<br>Sample account & orders.</span></div></aside>`;}
function accountLayout(content){return `<div class="wrap">${crumbs('My account')}<div class="account-layout">${accountNav()}<div class="account-content">${content}</div></div></div>`;}
function account(){return accountLayout(`${heading('A LITTLE SPACE, JUST FOR YOU',`Hello, ${esc(profile.name?.split(' ')[0]||'mandi shopper')}.`,'Your details, your favourites, your everyday goodness.')}<div class="account-stats"><a href="./orders.html">${icon('box')}<span><strong>${orders.length}</strong>Orders</span></a><a href="./wishlist.html">${icon('heart')}<span><strong>${favourites.length}</strong>Saved favourites</span></a><a href="./addresses.html">${icon('pin')}<span><strong>${addresses.length}</strong>Saved addresses</span></a></div><section class="panel"><div class="panel-heading"><h2>Your personal details</h2><span class="pill neutral">Demo profile</span></div><form id="profile-form"><div class="form-grid"><label>Full name<input name="name" autocomplete="name" required maxlength="80" value="${esc(profile.name||'')}" placeholder="Your name"></label><label>Mobile number<input name="phone" type="tel" pattern="[6-9][0-9]{9}" maxlength="10" value="${esc(profile.phone||'')}" placeholder="10-digit mobile number"></label><label class="wide">Email address<input type="email" name="email" autocomplete="email" maxlength="120" value="${esc(profile.email||'')}" placeholder="you@example.com"></label></div><p class="fine-print">For review only. No login or OTP is connected. Details stay in this browser.</p><button class="button primary">Save my details</button></form></section><section class="account-welcome"><div>${icon('basket')}<h2>Your next good meal is waiting.</h2><p>A little planning, a little freshness. Start with your favourites.</p></div><a class="button secondary" href="./shop.html">Back to the mandi</a></section>`);}
let orderFilter='all';
function orderCard(o){return `<article class="panel order-card"><div class="order-card-head"><div><span class="order-id">${esc(o.id)}</span><small>${dateLabel(o.date)} · ${o.items.reduce((n,x)=>n+x.qty,0)} packs</small></div><span class="pill ${o.status}">${statuses[o.status]}</span></div><div class="order-preview"><div class="order-images">${o.items.slice(0,3).map(x=>`<div class="order-thumb">${imageHTML(product(x.id))}</div>`).join('')}</div><div><h3>${o.status==='out'?'A little freshness is on its way.':o.status==='delivered'?'Goodness, delivered.':o.status==='cancelled'?'This demo order was cancelled.':'Getting your tokri ready.'}</h3><p>${o.items.map(x=>esc(product(x.id).name)).join(', ')}</p></div><strong>${money(receiptTotals(o).total)}</strong></div><div class="order-card-foot"><span class="fine-print">${o.server?'Cash on delivery':o.sample?'Sample order · Illustrative tracking':'Demo checkout · No real delivery'}</span><div><a class="text-link" href="./order.html?id=${encodeURIComponent(o.id)}">View details</a>${o.status!=='cancelled'?`<a class="button ${o.status==='delivered'?'secondary':'primary'} small" href="./track.html?id=${encodeURIComponent(o.id)}">${o.status==='delivered'?'View journey':'Track order'}</a>`:''}</div></div></article>`;}
function ordersPage(){return accountLayout(`${heading('EVERY TOKRI HAS A STORY','Your orders.','A little look at what’s on its way, and what’s been enjoyed.')}<div class="order-tabs" role="group" aria-label="Filter orders">${[['all','All orders'],['active','On the way'],['delivered','Delivered']].map(([id,name])=>`<button class="${id==='all'?'selected':''}" data-order-filter="${id}" aria-pressed="${id==='all'}">${name}</button>`).join('')}</div><div id="orders-list">${orders.map(orderCard).join('')}</div><p class="fine-print">${pilot?'Orders placed from this browser appear here.':'All order histories and tracking events here are examples for design review.'}</p>`);}
function currentOrder(){return orders.find(o=>o.id===params.get('id'));}
function orderDetail(){const o=currentOrder();if(!o)return accountLayout(notFound('We couldn’t find that order.','Your sample orders are in your order history.','./orders.html','View my orders'));const receipt=receiptTotals(o);return accountLayout(`<a class="text-link back-link" href="./orders.html">All my orders</a>${heading('A TOKRI FULL OF GOOD THINGS',esc(o.id),`Placed ${dateLabel(o.date)} · ${o.server?'Cash on delivery':o.sample?'Sample order':'Demo checkout'}`)}${params.get('placed')==='1'?'<div class="success-banner">'+icon('check')+(o.server?' Order placed. Pay cash on delivery.':' Your demo order is placed. No payment was taken.')+'</div>':''}<div class="order-detail-top"><span class="pill ${o.status}">${statuses[o.status]}</span>${o.status!=='cancelled'?`<a class="button primary small" href="./track.html?id=${encodeURIComponent(o.id)}">Track this tokri</a>`:''}</div><section class="panel">${o.items.map((x,i)=>cartRow(x,i,false)).join('')}<div class="receipt-summary">${savings(o.items,true)?`<div class="festival-saving"><span>Festival savings included</span><strong>${money(savings(o.items,true))}</strong></div>`:''}<div><span>Subtotal</span><strong>${money(subtotal(o.items,true))}</strong></div>${receipt.coupon ? `<div class="festival-saving"><span>Coupon · ${esc(receipt.coupon.code)}</span><strong>−${money(receipt.coupon.discountPaise / 100)}</strong></div>` : ''}<div><span>Sample delivery</span><strong>${receipt.delivery ? money(receipt.delivery / 100) : 'Free'}</strong></div><div><span>Total</span><strong>${money(receipt.total)}</strong></div></div></section><div class="two-panels"><section class="panel"><h2>${icon('pin')} Delivery address</h2><p><strong>${esc(o.address?.name||'Mandi shopper')}</strong><br>${esc(o.address?.line||'Sample address')}${o.address?.area?', '+esc(o.address.area):''}<br>${esc(o.address?.city||'Mumbai')} ${esc(o.address?.pin||'')}<br>${esc(o.address?.phone||'')}</p></section><section class="panel"><h2>${icon('clock')} Delivery & payment</h2><p>${esc(o.slot)}<br>${o.server?'Cash on delivery · '+esc(o.payment):'Simulated checkout · No payment taken'}</p></section></div><div class="order-detail-actions"><button class="button secondary" data-reorder="${esc(o.id)}">Add these to my tokri</button>${!o.server&&['placed','packed'].includes(o.status)?`<button class="quiet-link" data-cancel-order="${esc(o.id)}">Cancel demo order</button>`:''}<a class="text-link" href="./help.html">Need a little help?</a></div>${o.server ? `<section class="panel"><h2>Receipt and support</h2><button type="button" class="button secondary" id="print-order">Print order receipt</button><form id="order-support"><label>How can we help?<textarea name="message" required maxlength="1000"></textarea></label><button class="button primary">Send request</button></form><div id="ticket-feedback" aria-live="polite"></div><ul id="order-tickets"></ul></section>` : ''}`);}
function track(){const o=currentOrder();if(!o)return accountLayout(notFound('Which tokri are we following?','Pick an order from your history to see its journey.','./orders.html','See my orders'));if(o.status==='cancelled')return accountLayout(notFound('This demo order was cancelled.','You can always put those favourites back in your tokri.','./orders.html','View orders'));const steps=[['Order received','Your order is in.'],['Selected at the mandi','A fresh start for your tokri.'],['Checked & packed','A little care in every pack.'],['Out for delivery','Your everyday goodness is on its way.'],['Delivered','A little freshness, at your doorstep.']],active={placed:0,packed:2,out:3,failed:3,delivered:4}[o.status];return accountLayout(`<a class="text-link back-link" href="./order.html?id=${encodeURIComponent(o.id)}">Order details</a>${heading('FROM OUR MANDI TO YOUR HOME',o.status==='delivered'?'Goodness, delivered.':'Follow your tokri.',esc(o.id))}<section class="tracking-hero"><span class="tracking-icon">${icon(o.status==='delivered'?'check':'truck')}</span><div><span class="eyebrow">${o.status==='delivered'?'YOUR TOKRI MADE IT':o.server?'DELIVERY UPDATE':'ILLUSTRATIVE DELIVERY UPDATE'}</span><h2>${statuses[o.status]}</h2><p>${o.status==='delivered'?'We hope it made for a lovely meal.':`Sample slot: ${esc(o.slot)}`}</p></div><span class="pill neutral">${o.server?'Order tracking':'Demo tracking'}</span></section><div class="tracking-layout"><section class="panel tracking-panel"><h2>A little journey. A lot of care.</h2><ol class="tracking-steps">${steps.map(([title,description],i)=>`<li class="${i<active?'complete':i===active?'current':'upcoming'}"><span class="step-marker">${i<=active?icon(i<active?'check':'leaf'):icon('clock')}</span><div><h3>${title}</h3><p>${description}</p>${i===active?'<span class="step-state">'+(active===4?'Completed':'Current stage')+'</span>':''}</div></li>`).join('')}</ol></section><aside><section class="panel"><h2>${icon('pin')} At your doorstep</h2><p><strong>${esc(o.address?.name||'Mandi shopper')}</strong><br>${esc(o.address?.line||'Sample apartment, Mumbai')}<br>${esc(o.address?.pin||'')}</p></section><div class="tracking-note">${icon('help')}<p>${o.server ? 'Tracking updates appear as the team packs and delivers your order.' : 'This is a sample timeline.'}</p></div><a class="button secondary full" href="./help.html">Get a little help</a></aside></div>`);}
function addressCard(a){return `<article class="panel saved-address"><div class="saved-address-title"><span class="pill neutral">${esc(a.label)}</span>${icon('home')}</div><h3>${esc(a.name)}</h3><p>${esc(a.line)}<br>${esc(a.area)}, ${esc(a.city)} ${esc(a.pin)}<br>${esc(a.phone)}</p><div><button class="text-link" data-edit-address="${esc(a.id)}">Edit</button><button class="quiet-link" data-delete-address="${esc(a.id)}">Remove</button></div></article>`;}
function addressesPage(){return accountLayout(`${heading('WHERE GOODNESS FINDS YOU','Your saved addresses.','A little less typing for your next tokri.')}<div class="address-grid" id="address-list">${addresses.map(addressCard).join('')}</div><section class="panel address-editor"><h2 id="address-form-heading">Add a new address</h2><div id="address-form-container">${addressForm()}</div></section>`);}
function wishlist(){return accountLayout(`${heading('THE LITTLE THINGS YOU COME BACK FOR','Your Rozana list.','Save your everyday staples, then add them to your tokri in a moment.')}<div id="wishlist-content">${wishlistContents()}</div>`);}
function wishlistContents(){return favourites.length?`<div class="product-grid wishlist-grid">${favourites.map(id=>card(product(id))).join('')}</div>`:`<div class="empty-state">${icon('heart')}<h2>Your everyday favourites belong here.</h2><p>Tap the heart on a fresh pick to save it to your Rozana list.</p><a class="button primary" href="./shop.html">Find your favourites</a></div>`;}
function help(){return accountLayout(`${heading('A LITTLE HELP GOES A LONG WAY','We’re here for your tokri.','A few helpful answers for this fresh design concept.')}<div class="help-grid"><a class="help-card" href="./orders.html">${icon('box')}<h2>Orders & delivery</h2><p>${pilot?'Follow your tokri’s journey.':'Follow your sample tokri’s journey.'}</p></a><a class="help-card" href="./account.html">${icon('user')}<h2>Your account</h2><p>Update your details and preferences.</p></a></div><section class="panel faq-panel"><h2>A few things you might wonder.</h2>${(pilot ? [['How do I pay?','Pay cash when your order arrives.'],['Where can I get order help?','Open your order to send a support request and read replies.'],['How do I find my orders?','Return to this browser and open My orders.']] : [['Is this a working online store?','This is an interactive design prototype. You can browse, build a tokri, choose a sample address and place a demo order. It does not process payments or real deliveries.'],['What happens to the details I enter?','Your sample profile, addresses, favourites and orders stay in this browser. There is no live account, customer database or OTP connection in this review. Please use sample details.'],['Are prices and delivery slots final?','No. Product prices, delivery fees, service areas and time slots are illustrative. They need business approval before launch.'],['Can I save my daily staples?','Yes. Tap the heart on a product to keep it in your Rozana list. You can come back and add those favourites to your tokri.'],['How does order tracking work here?','Tracking is a sample order journey. Demo orders begin at Order received. The included sample order shows what the Out for delivery experience will look like. Live courier or driver updates are a later integration.']]).map(([q,a])=>`<details><summary>${q}</summary><p>${a}</p></details>`).join('')}</section>`);}
function about(){return `<div class="wrap">${crumbs('Our story')}<section class="about-hero"><div>${heading('ROOTED IN THE LITTLE THINGS','A familiar feeling.<br>A fresher everyday.','The local mandi has always been about more than a shopping list. It’s the familiar faces, the bright colours, the little joy of choosing something good.')}<p>That’s the feeling behind Aamchi Mandi. A simpler way to bring fresh produce into your everyday, with a tokri that fits the way you live.</p><span class="about-marathi" lang="mr">मंडी आपली. निवड आपली.</span><a class="button primary" href="./shop.html">Find your everyday favourites</a></div><img src="${asset('harvest-illustration.webp')}" alt="An illustrated mango tree and a fresh produce tokri" width="1536" height="1024"></section><section class="section values-grid">${[['leaf','A little closer to fresh','Produce for your daily meals, from the familiar to the seasonal.'],['basket','A little more your way','Choose a weight, save your staples and make every tokri your own.'],['heart','A little Indian warmth','A neighbourhood spirit, reimagined for the way you shop today.']].map(([i,t,p])=>`<article>${icon(i)}<h2>${t}</h2><p>${p}</p></article>`).join('')}</section></div>`;}
function notFound(title,text,url,label){return `<div class="empty-state spacious">${icon('basket')}<h1>${title}</h1><p>${text}</p><a class="button primary" href="${url}">${label}</a></div>`;}
const renders={index:home,shop,product:detail,cart:cartPage,checkout,account,orders:ordersPage,order:orderDetail,track,addresses:addressesPage,wishlist,about,help};
$('#app').innerHTML=header()+`<main id="main" class="page-${page}">${(renders[page]||home)()}</main>`+footer()+`<dialog id="location-dialog"><div class="dialog-heading"><h2>Your neighbourhood.</h2><button data-close-location class="icon-button" aria-label="Close location">${icon('close')}</button></div><p>Try a PIN code to preview the delivery selector.</p><form id="location-form"><label>Delivery PIN code<input name="pin" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required placeholder="e.g. 400028"></label><p class="fine-print">Sample location only. Delivery availability is not connected.</p><button class="button primary full">Use this location</button></form></dialog>`;
if(page==='shop')renderShop();
let toastTimer;
function notify(message){clearTimeout(toastTimer);$('#toast').textContent=message;$('#toast').classList.add('visible');toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),3200);}
function setCoupon(code) {
  couponCode = code;
  save('coupon', code);
  $$('[data-cart-total]').forEach(el => el.textContent = money(cartTotals().netPaise / 100));
}
function refreshCouponSummary(focus) {
  $('.order-summary').outerHTML = summary(cart, page === 'cart');
  $(focus)?.focus();
}
function updateCart(){save('cart',cart);if(!cart.length&&couponCode)setCoupon('');$$('[data-cart-count]').forEach(el=>el.textContent=count());$$('[data-cart-total]').forEach(el=>el.textContent=money(cartTotals().netPaise / 100));$('.header-basket').setAttribute('aria-label',`Your tokri, ${count()} items`);}
function addItem(id,weight,qty=1){const p=product(id);if(!p||!p.weights.includes(weight))return false;const existing=cart.find(x=>x.id===id&&x.weight===weight);if((existing?.qty||0)+qty>available(p,weight)){notify('This pack has insufficient stock.');return false;}if(existing&&existing.qty+qty>20){notify('You can add up to 20 packs of each size in this demo.');return false;}if(existing)existing.qty+=qty;else cart.push({id,weight,qty:Math.min(20,qty)});updateCart();return true;}
function flyToBasket(button,p){const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,target=$('.header-basket'),end=target.getBoundingClientRect();if(reduced||!button.animate||end.bottom<0)return;const start=button.closest('.product-card,.detail-info')?.querySelector('img')?.getBoundingClientRect()||button.getBoundingClientRect();const flight=document.createElement('img');flight.src=asset(p.image||p.images[0]);flight.alt='';flight.className='flying-produce';document.body.append(flight);const x=start.left+start.width/2-24,y=start.top+start.height/2-24,ex=end.left+end.width/2-24,ey=end.top+end.height/2-24;flight.style.left=x+'px';flight.style.top=y+'px';const animation=flight.animate([{transform:'translate(0,0) scale(1)',opacity:1},{transform:`translate(${(ex-x)*.55}px,${Math.min(ey-y,-130)}px) scale(.85) rotate(12deg)`,opacity:1,offset:.52},{transform:`translate(${ex-x}px,${ey-y}px) scale(.2) rotate(-10deg)`,opacity:.2}],{duration:720,easing:'cubic-bezier(.2,.6,.3,1)'});animation.onfinish=()=>{flight.remove();target.animate([{transform:'scale(1)'},{transform:'scale(1.1)'},{transform:'scale(1)'}],{duration:280});};}
document.addEventListener('click',e=>{
 if(e.target.closest('#place-order')){placeOrder();return;}
 if(e.target.closest('[data-remove-coupon]')){
  setCoupon('');
  refreshCouponSummary('#coupon-code');
  $('#coupon-feedback').textContent = 'Coupon removed.';
  return;
 }
 const add=e.target.closest('[data-add]');if(add){const p=product(add.dataset.add),weight=Number(add.hasAttribute('data-detail')?$('[name="detail-weight"]:checked').value:$('#weight-'+p.id)?.value||p.weights[0]);if(addItem(p.id,weight)){flyToBasket(add,p);notify(`${weightLabel(p,weight)} ${p.name.toLowerCase()} added to your tokri`);if(page==='cart'&&!$('#cart-content .cart-layout'))$('#cart-content').innerHTML=cartContents();}return;}
 const wish=e.target.closest('[data-wish]');if(wish){const id=wish.dataset.wish;if(favourites.includes(id)){favourites=favourites.filter(x=>x!==id);notify('Removed from your Rozana list.');}else{favourites.push(id);notify('Saved for your everyday.');}save('favourites',favourites);$$(`[data-wish="${id}"]`).forEach(b=>{const saved=favourites.includes(id);b.classList.toggle('saved',saved);b.setAttribute('aria-pressed',String(saved));if(b.classList.contains('wish-button'))b.setAttribute('aria-label',`${saved?'Remove':'Save'} ${product(id).name} ${saved?'from':'to'} Rozana list`);});if(page==='wishlist')$('#wishlist-content').innerHTML=wishlistContents();return;}
 const filter=e.target.closest('[data-filter]');if(filter){shopCategory=filter.dataset.filter;renderShop();return;}
 if(e.target.closest('[data-clear-filters]')){shopQuery='';shopCategory='all';shopPrice='all';shopOffer=false;$('[name="price"][value="all"]').checked=true;$('.header-search input').value='';renderShop();return;}
 const quantity=e.target.closest('[data-quantity]');if(quantity){const row=cart[Number(quantity.dataset.quantity)];if(!row)return;const next=row.qty+Number(quantity.dataset.delta);if(next>20){notify('Maximum 20 packs per size in this preview.');return;}if(next<1)cart.splice(Number(quantity.dataset.quantity),1);else row.qty=next;updateCart();$('#cart-content').innerHTML=cartContents();return;}
 const remove=e.target.closest('[data-remove]');if(remove){cart.splice(Number(remove.dataset.remove),1);updateCart();$('#cart-content').innerHTML=cartContents();notify('Removed from your tokri.');return;}
 const orderTab=e.target.closest('[data-order-filter]');if(orderTab){orderFilter=orderTab.dataset.orderFilter;$$('[data-order-filter]').forEach(b=>{b.classList.toggle('selected',b===orderTab);b.setAttribute('aria-pressed',String(b===orderTab));});const rows=orders.filter(o=>orderFilter==='all'||orderFilter==='active'&&['placed','packed','out'].includes(o.status)||orderFilter==='delivered'&&o.status==='delivered');$('#orders-list').innerHTML=rows.length?rows.map(orderCard).join(''):'<div class="empty-state"><h2>No orders here yet.</h2><p>Your next lovely meal could start at the mandi.</p><a class="button primary" href="./shop.html">Explore the mandi</a></div>';return;}
 const edit=e.target.closest('[data-edit-address]');if(edit){const address=addresses.find(a=>a.id===edit.dataset.editAddress);$('#address-form-heading').textContent='Edit your address';$('#address-form-container').innerHTML=addressForm(address);$('#address-form-container').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'center'});return;}
 const del=e.target.closest('[data-delete-address]');if(del){addresses=addresses.filter(a=>a.id!==del.dataset.deleteAddress);save('addresses',addresses);$('#address-list').innerHTML=addresses.map(addressCard).join('');notify('Address removed.');return;}
 const reorder=e.target.closest('[data-reorder]');if(reorder){const o=orders.find(x=>x.id===reorder.dataset.reorder);if(o){let added=0;for(const row of o.items)if(addItem(row.id,row.weight,row.qty))added++;notify(added?'Fresh favourites added to your tokri.':'Your tokri already has the maximum packs.');}return;}
 const cancel=e.target.closest('[data-cancel-order]');if(cancel){const o=orders.find(x=>x.id===cancel.dataset.cancelOrder);if(o&&['placed','packed'].includes(o.status)){o.status='cancelled';save('orders',orders);location.href='./order.html?id='+encodeURIComponent(o.id);}return;}
 if(e.target.closest('[data-location]'))$('#location-dialog').showModal();
 if(e.target.closest('[data-close-location]'))$('#location-dialog').close();
});
document.addEventListener('change',e=>{
 if(e.target.matches('[data-weight]')){const p=product(e.target.dataset.weight);$(`[data-price="${p.id}"]`).innerHTML=priceMarkup(p,Number(e.target.value));}
 if(e.target.matches('[name="detail-weight"]')){const p=product(params.get('id'));$('#detail-price').innerHTML=priceMarkup(p,Number(e.target.value));$$('.weight-options label').forEach(l=>l.classList.toggle('chosen',$('input',l).checked));}
 if(e.target.matches('#shop-sort')){shopSort=e.target.value;renderShop();}
 if(e.target.matches('[name="price"]')){shopPrice=e.target.value;renderShop();}
 if(e.target.matches('[name="address"]'))selectedAddress=e.target.value;
});
document.addEventListener('submit',e=>{
 const form=e.target;
 const formId=form.getAttribute('id');
 if(formId==='coupon-form'){
  e.preventDefault();
  const coupon = couponQuote(new FormData(form).get('coupon'), subtotalPaise(cart));
  if(coupon.status !== 'applied'){
   const feedback = $('#coupon-feedback');
   feedback.dataset.error = 'true';
   feedback.textContent = couponMessage(coupon);
   $('#coupon-code').setAttribute('aria-invalid', 'true');
   return;
  }
  setCoupon(coupon.code);
  refreshCouponSummary('[data-remove-coupon]');
  return;
 }
 if(formId==='profile-form'){e.preventDefault();profile=Object.fromEntries(new FormData(form));save('profile',profile);notify('Your demo profile has been saved.');$('.mini-profile strong').textContent=profile.name;$('.mini-profile .avatar').textContent=initials();$('.page-heading h1').textContent='Hello, '+profile.name.split(' ')[0]+'.';}
 if(['address-form','checkout-address'].includes(formId)){e.preventDefault();const a=Object.fromEntries(new FormData(form));a.id=a.id||'address-'+Date.now();const i=addresses.findIndex(x=>x.id===a.id);if(i>=0)addresses[i]=a;else addresses.push(a);save('addresses',addresses);if(formId==='checkout-address'){selectedAddress=a.id;$('#checkout-addresses').innerHTML=checkoutAddresses();$('.new-address').open=false;$('#checkout-error').textContent='';}else{$('#address-list').innerHTML=addresses.map(addressCard).join('');$('#address-form-heading').textContent='Add a new address';$('#address-form-container').innerHTML=addressForm();}notify('Sample address saved.');}
 if(formId==='location-form'){e.preventDefault();const pin=new FormData(form).get('pin');save('pin','PIN '+pin);$('#location-label').textContent='PIN '+pin;$('#location-dialog').close();notify('Sample neighbourhood updated.');}
});
async function placeOrder(){const address=addresses.find(a=>a.id===selectedAddress),error=$('#checkout-error');if(!address){error.textContent='Add and select a delivery address first.';return;}if(!$('#demo-confirm').checked){error.textContent=pilot?'Please confirm your delivery details and cash payment.':'Please confirm this is a sample order.';return;}if(!cart.length){error.textContent='Your tokri is empty.';return;}const totals=cartTotals();
 if (pilot) {
   const button = $('#place-order');
   if (button.disabled) return;
   button.disabled = true;
   error.textContent = '';
   const data = { items:cart, address, slot:$('[name="slot"]:checked')?.value,
     couponCode, expectedTotalPaise:totals.netPaise + totals.deliveryPaise };
   const signature = JSON.stringify(data);
   const pending = read('pending-order', null);
   const requestId = pending?.signature === signature ? pending.requestId : crypto.randomUUID();
   save('pending-order', { signature, requestId });
   try {
     const order = await api('orders', { ...data, requestId });
     cart=[]; updateCart(); save('pending-order',null);
     location.href='./order.html?id='+encodeURIComponent(order.id)+'&placed=1';
   } catch (failure) {
     error.textContent = failure.message;
     button.disabled = false;
   }
   return;
 }
 const o={id:'AM-'+Date.now().toString(36).toUpperCase(),date:new Date().toISOString(),status:'placed',items:cart.map(row=>{
 const { regular, amount } = rowPrice(row);
 return { ...row, regularPaise: regular, packPaise: amount };
}),coupon:totals.coupon.discountPaise?{code:totals.coupon.code,discountPaise:totals.coupon.discountPaise}:null,deliveryPaise:totals.deliveryPaise,address:{...address},slot:$('[name="slot"]:checked').value,sample:false};orders.unshift(o);if(!save('orders',orders)){orders.shift();error.textContent='This browser cannot save the demo order. Please enable browser storage and try again.';return;}cart=[];updateCart();location.href='./order.html?id='+encodeURIComponent(o.id)+'&placed=1';}
const art=$('#hero-art');
if(art){let manualPause=false,visible=true;const toggle=$('#animation-toggle');function updateArt(){art.classList.toggle('paused',manualPause||document.hidden||!visible);}toggle.addEventListener('click',()=>{manualPause=!manualPause;toggle.setAttribute('aria-pressed',String(manualPause));toggle.innerHTML=icon(manualPause?'play':'pause')+' '+(manualPause?'Play illustration':'Pause illustration');updateArt();});document.addEventListener('visibilitychange',updateArt);if('IntersectionObserver'in window)new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;updateArt();}).observe(art);}

mountStorefrontExtras({
  campaigns,
  page,
  esc,
  icon,
  money,
  cartLines: () => cart.map(row => {
    const item = product(row.id);
    return {
      name: item.name,
      qty: row.qty,
      weight: weightLabel(item, row.weight),
      amount: rowPrice(row).amount * row.qty / 100
    };
  }),
  orderReference: () => ['order', 'track'].includes(page) ? currentOrder()?.id : null
});

const orderSupport = $('#order-support');
if (orderSupport) {
  const reference = currentOrder().id;
  const feedback = $('#ticket-feedback');
  async function showTickets() {
    const tickets = await api('orders/' + reference + '/support');
    $('#order-tickets').replaceChildren(...tickets.map(ticket => {
      const item = document.createElement('li');
      item.textContent = ticket.status + ' · ' + ticket.message + (ticket.response ? ' · ' + ticket.response : '');
      return item;
    }));
  }
  $('#print-order').addEventListener('click', () => window.print());
  showTickets().catch(error => { feedback.textContent = error.message; });
  orderSupport.addEventListener('submit', async event => {
    event.preventDefault();
    const button = orderSupport.querySelector('button');
    button.disabled = true;
    try {
      await api('support', { orderId: reference, message: new FormData(orderSupport).get('message') });
      orderSupport.reset();
      feedback.textContent = 'Support request saved.';
      await showTickets();
    } catch (error) { feedback.textContent = error.message; }
    finally { button.disabled = false; }
  });
}

import { api } from './pilot-api.js';
import { designData } from './admin-design.js';
import { festivalThemes, campaignDraftKey } from './campaign-model.js';
import { couponPreview, couponQuote } from './coupon-model.js';

const find = selector => document.querySelector(selector);
const feedback = find('#feedback');
const workspace = find('#workspace');
const nav = find('#navigation');
const login = find('#login');
const logout = find('#logout');
const params = new URLSearchParams(location.search);
const preview = params.get('preview') === '1';
const dialog = find('#task-dialog');
const taskBody = find('#task-body');
const reviewData = preview ? structuredClone(designData) : null;
const money = paise => new Intl.NumberFormat('en-IN',{ style:'currency', currency:'INR' }).format(paise / 100);
const istFormat = new Intl.DateTimeFormat('en-IN',{ timeZone:'Asia/Kolkata', dateStyle:'medium', timeStyle:'short' });
const ist = value => Number.isFinite(Date.parse(value)) ? istFormat.format(new Date(value)) + ' IST' : value;
const today = (days=0) => new Date(Date.now()+19_800_000+days*86_400_000).toISOString().slice(0,10);
const orderLabels = { placed:'New', packed:'Ready', out:'Out for delivery', delivered:'Delivered', failed:'Failed delivery', cancelled:'Cancelled' };
const paymentLabels = { pending:'COD pending', collected:'Collected', reconciled:'Reconciled' };
const navPaths = {
  Dashboard:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  Orders:'M8 4H5v17h14V4h-3M8 2h8v5H8zM8 11h8m-8 5h8',
  Dispatch:'M2 5h12v12H2zM14 9h4l4 5v3h-8M7 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm14 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  Inventory:'m3 7 9-5 9 5v11l-9 4-9-4V7Zm0 0 9 5 9-5M12 12v10M7 4l10 5',
  Campaigns:'M3 10v5h5l10 4V6L8 10zm5 5 2 6m11-12 2-1m-2 7 2 1',
  Coupons:'M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4zm12 2v2m0 2v2m0 2v2',
  Payments:'M3 5h18v14H3zM3 9h18M6 15h3',
  Customers:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 22v-3a8 8 0 0 1 16 0v3',
  Support:'M4 14v-2a8 8 0 0 1 16 0v4a4 4 0 0 1-4 4h-3M4 12h3v6H4zm13 0h3v6h-3z'
};
let user;
let section = 'Dashboard';
let returnFocus;
let taskStatus;

function node(tag, content) {
  const element = document.createElement(tag);
  if (content !== undefined) element.textContent = content;
  return element;
}
function button(label, action) {
  const control = node('button', label);
  control.type = 'button';
  control.addEventListener('click', () => perform(control, () => action(control)));
  return control;
}
function navIcon(name) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  const path=document.createElementNS(svg.namespaceURI,'path');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  svg.classList.add('nav-icon');
  path.setAttribute('d',navPaths[name]);
  svg.append(path);
  return svg;
}
async function perform(control, action) {
  if (control.disabled) return;
  control.disabled = true;
  feedback.textContent = '';
  try { await action(); }
  catch (error) {
    const status = control.closest('#login') ? find('#login-status') : dialog.open ? taskStatus : feedback;
    if (!control.closest('#login')) status.textContent = error.message;
    else status.textContent = error.status===401 ? 'Email or password is incorrect.' : error.message;
  }
  finally { control.disabled = false; }
}
function table(headers, rows, { mobile=false, amounts=[] }={}) {
  const wrapper = node('div');
  wrapper.className = mobile ? 'table mobile-records' : 'table';
  const result = node('table');
  const head = result.createTHead().insertRow();
  head.append(...headers.map((label,index) => {
    const cell=node('th',label);
    cell.scope='col';
    if (amounts.includes(index)) cell.className='amount';
    return cell;
  }));
  const body = result.createTBody();
  for (const values of rows) body.insertRow().append(...values.map((value,index) => {
    const cell = node('td');
    cell.dataset.label=headers[index];
    if (amounts.includes(index)) cell.className='amount';
    if (value instanceof Node) cell.append(value);
    else cell.textContent = value ?? '';
    return cell;
  }));
  wrapper.append(result);
  return wrapper;
}
function grid(children) {
  const layout = node('div');
  layout.className = 'grid';
  layout.append(...children);
  return layout;
}
function form(title, resource, specs, convert, label = 'Save') {
  const result = node('form');
  if (title) result.append(node('h3', title));
  for (const [name, caption, type, value, choices] of specs) {
    const wrap = node('label', caption);
    const field = node(choices ? 'select' : type === 'textarea' ? 'textarea' : 'input');
    field.name = name;
    field.required = !['checkbox','optional'].includes(type);
    if (choices) {
      for (const [key, text] of choices) field.add(new Option(text, key));
    } else if (field.tagName === 'INPUT') {
      field.type = type === 'optional' ? 'text' : type;
      if (type === 'number') field.min = '0';
      if (type === 'password') { field.minLength = 12; field.autocomplete = 'new-password'; }
    }
    if (type === 'checkbox') field.checked = Boolean(value);
    else if (value !== undefined) field.value = value;
    wrap.append(field);
    result.append(wrap);
  }
  const submit = node('button', label);
  result.append(submit);
  result.addEventListener('submit', event => {
    event.preventDefault();
    perform(submit, async () => write(resource, convert(Object.fromEntries(new FormData(result)))));
  });
  return result;
}
async function write(resource, input) {
  if (preview) {
    const order=resource==='orders' && reviewData.orders.find(row=>row.id===input.id);
    if (order) {
      if (input.driver) order.driver=input.driver;
      if (input.status) order.status=input.status;
      if (input.status==='delivered') order.payment='collected';
      if (input.payment) order.payment=input.payment;
      order.timeline.push({ action:input.status ? orderLabels[input.status] : input.payment ? paymentLabels[input.payment] : 'Driver assigned',created:new Date().toISOString() });
    } else if (resource==='lots') {
      reviewData.lots.push({ id:'LOT-'+String(reviewData.lots.length+1).padStart(3,'0'),product_id:input.productId,weight:input.weight,
        available:input.quantity,use_by:input.useBy,supplier:input.supplier,reserved:0 });
    } else if (resource==='waste') {
      const lot=reviewData.lots.find(row=>row.id===input.id);
      if (!lot || !Number.isInteger(input.quantity) || input.quantity<1 || input.quantity>lot.available) throw new Error('Enter a quantity within the available packs.');
      lot.available-=input.quantity;
      reviewData.waste.push({ product_id:lot.product_id,weight:lot.weight,reason:input.reason,packs:input.quantity });
    } else if (resource==='products') {
      reviewData.products.find(row=>row.id===input.id).price=input.price/100;
    } else {
      (dialog.open ? taskStatus : feedback).textContent='This action is available in the signed-in pilot.';
      return;
    }
  } else {
    await api('staff/' + resource, input);
  }
  const focusKey=returnFocus?.dataset.focusKey;
  if (dialog.open) dialog.close();
  await refresh();
  workspace.querySelectorAll('[data-focus-key]').forEach(control=>{
    if (focusKey && control.dataset.focusKey===focusKey) control.focus();
  });
  feedback.textContent = preview ? 'Saved for this preview.' : 'Saved.';
}

function task(title, content, mode='focused', trigger=document.activeElement) {
  if (!dialog.open) returnFocus=trigger;
  dialog.className=mode;
  find('#task-title').textContent=title;
  taskStatus=node('p');
  taskStatus.className='form-status';
  taskStatus.setAttribute('role','alert');
  taskBody.replaceChildren(taskStatus,content);
  if (!dialog.open) dialog.showModal();
  find('#task-close').focus();
}

function chip(label,tone='neutral') {
  const status=node('span',label);
  status.className='status-chip '+tone;
  return status;
}
function fulfilment(status) {
  return chip(orderLabels[status] || status,({
    packed:'progress',out:'progress',delivered:'success',failed:'danger',cancelled:'danger'
  })[status]);
}
function payment(status) {
  return chip(paymentLabels[status] || status,status==='pending'?'warning':'success');
}

function control(label, input) {
  const wrapper = node('label', label);
  wrapper.append(input);
  return wrapper;
}
function field(value = '', type = 'text') {
  const input = node('input');
  input.type = type;
  input.value = value;
  return input;
}
function select(choices, value) {
  const input = node('select');
  for (const [key,label] of choices) input.add(new Option(label,key));
  if (value !== undefined) input.value = value;
  return input;
}
function surface(title) {
  const panel = node('section');
  panel.className = 'surface';
  panel.append(node('h2', title));
  return panel;
}
function metricStrip(entries) {
  const strip=grid(entries.map(([label,value])=>{
    const card=node('article');
    card.className='metric';
    card.append(node('strong',value),node('small',label));
    return card;
  }));
  strip.classList.add('metrics','compact-metrics');
  return strip;
}
function screen(data) {
  render(data);
  workspace.querySelector('h1')?.focus();
}
function jump(name, data) {
  toggleMenu(false);
  section = name;
  screen(data);
}
function reviewLink(label, target) {
  const link = node('a', label);
  link.className = 'link-button';
  link.href = './admin.html?preview=1&section=' + encodeURIComponent(target);
  return link;
}
const productStock = product => Object.values(product.stock || {}).reduce((sum, count) => sum + count, 0);

function dashboard(data) {
  const first = grid([
    ['To pack',data.orders.filter(o=>o.status==='placed').length,'Orders'],
    ['Ready to dispatch',data.orders.filter(o=>o.status==='packed').length,'Dispatch'],
    ['Low-stock products',data.products.filter(p=>productStock(p)<10).length,'Inventory'],
    ['COD to reconcile',money(data.orders.filter(o=>o.payment==='collected').reduce((sum,o)=>sum+o.totalPaise,0)),'Payments']
  ].map(([label,count,destination]) => {
    const panel = node('article');
    panel.className = 'metric';
    panel.append(node('h3',label),node('strong',count),button('View ' + destination.toLowerCase(),()=>jump(destination,data)));
    return panel;
  }));
  first.classList.add('metrics');
  const recent = surface('Recent orders');
  recent.append(table(['Order','Customer','Delivery','COD','Total'], data.orders.slice(0,6).map(order =>
    [order.id,order.address.name,order.status,order.payment,money(order.totalPaise)])));
  const stock = surface('Stock to check');
  stock.append(table(['Product','Available packs'],data.products.filter(p=>productStock(p)<10).map(p=>[p.name,productStock(p)])));
  return [first,grid([recent,stock])];
}

let editingProduct;
function cataloguePanel(data) {
  const search = field('', 'search');
  search.placeholder = 'Search product, category or SKU';
  search.setAttribute('aria-label', search.placeholder);
  const filters = node('div');
  filters.className = 'toolbar';
  filters.append(search);
  const results = node('div');
  function update() {
    const value = search.value.trim().toLowerCase();
    const rows = data.products.filter(p=>[p.id,p.name,p.category].join(' ').toLowerCase().includes(value)).map(p=>{
      const photo = node('img');
      photo.src = './assets/' + (p.image || p.images?.[0] || 'mandi-stall.webp');
      photo.alt = '';
      const badge=node('span',p.status || 'Published');
      badge.className='badge';
      const actions=node('div');
      actions.className='actions';
      const price=button('Change price',()=>task('Product pricing',priceEditor(p)));
      price.className='secondary';
      actions.append(price);
      if (preview) actions.append(button('Edit',()=>{
        editingProduct=p;
        jump('Product editor',data);
      }));
      return [photo,p.name,p.category,p.weights.map(weight=>packLabel(p,weight)+' · '+money(Math.round((p.packPrices?.[weight] ?? p.price*weight)*100))).join(', '),
        money(Math.round(p.price*100)),productStock(p),badge,actions];
    });
    results.replaceChildren(rows.length ? table(['','Product','Category','Packs','Base price','In stock','Status','Actions'],rows,{mobile:true,amounts:[4,5]}) : node('p','No matching products.'));
  }
  search.addEventListener('input',update);
  update();
  return [filters,results];
}

function productEditor(data) {
  const product = editingProduct || {};
  const editor = surface('Product details');
  const name = field(product.name);
  const local = field(product.local);
  const sku = field(product.id);
  const category = select(['Fruits','Vegetables','Leafy greens','Seasonal favourites','Family baskets','Meal kits'].map(c=>[c,c]),product.category);
  const description = node('textarea',product.detail || '');
  const storage = node('textarea',product.storage || '');
  const packs = node('div');
  function addPack(weight, price) {
    const row = grid([control('Pack size (kg)',field(weight,'number')),control('Pack price (₹)',field(price,'number'))]);
    row.querySelectorAll('input').forEach(input=>{ input.min='0.01'; input.step='0.01'; });
    packs.append(row);
  }
  (product.weights || [0.5]).forEach(weight=>addPack(weight,product.packPrices?.[weight] ?? (product.price ? product.price*weight : '')));
  editor.append(grid([control('Product name',name),control('Marathi name',local),control('SKU',sku),control('Category',category)]),
    control('Description',description),control('Storage advice',storage),node('h3','Pack sizes and prices'),packs,
    button('Add pack size',()=>addPack('','')));
  const sample = surface('Storefront preview');
  const photo = node('img');
  photo.src = './assets/' + (product.image || 'oranges.jpg');
  photo.alt = '';
  const image = field('', 'file');
  image.accept = 'image/jpeg,image/png,image/webp';
  let objectUrl;
  image.addEventListener('change',()=>{
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    if (image.files[0]) photo.src = objectUrl = URL.createObjectURL(image.files[0]);
  });
  const copy = node('h3');
  const update = () => { copy.textContent = name.value.trim() || 'Product name'; };
  update();
  name.addEventListener('input',update);
  sample.append(control('Product photo',image),photo,copy);
  photo.className = 'product-preview-image';
  const save = status => {
    if (!name.value.trim() || !sku.value.trim()) throw new Error('Enter a product name and SKU.');
    const rows = [...packs.children].map(row=>[...row.querySelectorAll('input')].map(input=>Number(input.value)));
    if (rows.some(([weight,price])=>weight<=0 || price<=0) || new Set(rows.map(([weight])=>weight)).size!==rows.length) {
      throw new Error('Enter a positive price and a unique size for each pack.');
    }
    if (data.products.some(p=>p.id===sku.value.trim() && p!==editingProduct)) throw new Error('That SKU already exists.');
    const updated = { ...product,id:sku.value.trim(),name:name.value.trim(),local:local.value,category:category.value,
      detail:description.value,storage:storage.value,weights:rows.map(([weight])=>weight),
      packPrices:Object.fromEntries(rows),price:rows[0][1]/rows[0][0],status };
    if (editingProduct) Object.assign(editingProduct,updated);
    else data.products.push(updated);
    jump('Products',data);
    feedback.textContent = 'Product saved for this preview.';
  };
  const actions = node('div');
  actions.className = 'actions';
  actions.append(button('Save draft',()=>save('Draft')),button('Publish product',()=>save('Published')));
  if (editingProduct) actions.append(button('Archive',()=>{
    editingProduct.status='Archived';
    jump('Products',data);
    feedback.textContent='Product archived for this preview.';
  }));
  sample.append(actions);
  const layout = node('div');
  layout.className = 'split';
  layout.append(editor,sample);
  return [layout];
}

function bannerPanel(data) {
  const list = surface('Homepage slide order');
  const editor = surface('Slide editor');
  const cards = node('div');
  list.append(cards);
  const banners = data.banners;
  function edit(index) {
    const config = banners[index];
    editor.replaceChildren(node('h2','Slide editor'));
    const title = field(config.title);
    const copy = field(config.copy);
    const alt = field(config.alt);
    const link = field(config.link);
    const image = select([
      ['christmas-tokri.webp','Christmas tokri'],['oranges.jpg','Fresh oranges'],['harvest-illustration.webp','Market harvest']
    ],config.image);
    const state = select([['Draft','Draft'],['Scheduled','Scheduled'],['Published','Published']],config.state);
    const slide = node('div');
    slide.className = 'slide-preview';
    const slideText = node('div');
    const artwork = node('img');
    slide.append(slideText,artwork);
    function update() {
      slideText.replaceChildren(node('h3',title.value),node('p',copy.value));
      artwork.src = './assets/'+image.value;
      artwork.alt = alt.value;
    }
    editor.append(control('Headline',title),control('Description',copy),control('Image',image),
      control('Image alternative text',alt),control('Shop destination',link),control('Status',state),
      button('Toggle mobile preview',()=>slide.classList.toggle('narrow')),slide,button('Save slide',()=>{
        if (!title.value.trim() || !alt.value.trim() || !/^\.\/shop\.html(?:\?|$)/.test(link.value)) {
          throw new Error('Enter a headline, image description and a storefront shop link.');
        }
        Object.assign(config,{title:title.value,copy:copy.value,alt:alt.value,link:link.value,image:image.value,state:state.value});
        refreshList();
        feedback.textContent = 'Slide saved for this preview.';
      }));
    editor.oninput=update;
    update();
  }
  function refreshList() {
    cards.replaceChildren(...banners.map((config,index)=>{
      const row = node('article');
      const image = node('img');
      image.src = './assets/'+config.image;
      image.alt = '';
      image.className = 'banner-thumb';
      row.append(image,node('h3',config.title),node('p',config.state),button('Edit',()=>edit(index)));
      if (index) row.append(button('Move earlier',()=>{
        [banners[index-1],banners[index]] = [banners[index],banners[index-1]];
        refreshList();
        edit(index-1);
      }));
      return row;
    }));
  }
  list.append(button('Add slide',()=>{
    banners.push({title:'',copy:'',alt:'',image:'oranges.jpg',link:'./shop.html',state:'Draft'});
    refreshList();
    edit(banners.length-1);
  }));
  refreshList();
  edit(0);
  const layout = node('div');
  layout.className = 'split';
  layout.append(list,editor);
  return [layout];
}

function orderCard(order, data) {
  const card = node('article');
  const statuses=node('div');
  statuses.className='toolbar';
  statuses.append(fulfilment(order.status),payment(order.payment));
  card.append(node('h3', order.id), statuses);
  const address = order.address;
  card.append(node('h3','Delivery'), node('p', order.slot), node('p', [address.name,address.line,address.area,address.city,address.pin,address.phone].filter(Boolean).join(' · ')),
    node('h3','Order items'),table(['Item','Qty','Line total'],order.items.map(item=>[
      item.name+' · '+packLabel(data.products?.find(product=>product.id===item.id),item.weight),item.qty,money(item.qty*item.packPaise)
    ]),{amounts:[2]}),node('p','Order total · '+money(order.totalPaise)));
  const history = node('details');
  history.append(node('summary','Status history'), ...order.timeline.map(event => node('p', ist(event.created) + ' · ' + event.action)));
  card.append(history);
  const actions = node('div');
  actions.className = 'actions';
  const change = (label, status, extra = {}) => button(label, () => write('orders', { id:order.id, status, ...extra }));
  const staff = user.role !== 'delivery';
  if (staff && ['placed','packed','failed'].includes(order.status)) {
    if (data.drivers.length) {
      card.append(form('', 'orders', [['driver','Delivery person','select',order.driver || data.drivers[0].id,data.drivers.map(driver=>[driver.id,driver.email])]],
        input => ({ id:order.id, driver:input.driver }), 'Assign driver'));
    }
    if (order.status !== 'packed') actions.append(change('Mark packed', 'packed'));
    const cancel=button('Cancel order',()=>{
      const warning=node('section');
      warning.append(node('p','Cancel '+order.id+'? Review the stock and payment impact before confirming.'),
        button('Keep order',()=>task('Order details',orderCard(order,data),'drawer')),
        change('Confirm cancellation','cancelled'));
      warning.lastElementChild.className='danger-action';
      task('Cancel order',warning,'drawer');
    });
    cancel.className='secondary';
    actions.append(cancel);
  }
  if (order.status === 'packed' && order.driver) actions.append(change('Dispatch', 'out'));
  if (order.status === 'out') {
    actions.append(change('Confirm cash collected and delivered', 'delivered', { cashCollected:true }));
    card.append(form('', 'orders', [['reason','Failed delivery reason','text']], input => ({ id:order.id, status:'failed', reason:input.reason }), 'Record failed delivery'));
  }
  if (staff && order.payment === 'collected') actions.append(button('Reconcile COD', () => write('orders',{ id:order.id, payment:'reconciled' })));
  if (staff) actions.append(button('Print receipt', () => {
    card.classList.add('print-order');
    try { window.print(); } finally { card.classList.remove('print-order'); }
  }));
  card.append(actions);
  return card;
}

const packLabel=(product,weight)=>product?.unit ? (weight===1 ? '1 '+product.unit : weight+' '+product.unit+'s') : weight<1 ? Math.round(weight*1000)+' g' : weight+' kg';
function receiveStock(data) {
  const packs = data.products.flatMap(product => product.weights.map(weight => [
    product.id + ':' + weight, product.name + ' · ' + packLabel(product,weight)
  ]));
  const editor=form('', 'lots', [['pack','Product and pack size','select',packs[0]?.[0],packs],['quantity','Number of packs','number'],
    ['supplier','Supplier or batch reference','text'],['useBy','Use by (IST)','date',today()]], input => {
    const [productId,weight] = input.pack.split(':');
    return { productId, weight:Number(weight), quantity:Number(input.quantity), supplier:input.supplier, useBy:input.useBy };
  },'Receive stock');
  editor.elements.quantity.min='1';
  editor.elements.useBy.min=today();
  return editor;
}
function priceEditor(product) {
  const per=product.unit || 'kg';
  const panel=node('div');
  panel.append(node('p','Current price · '+money(Math.round(product.price*100))+' per '+per));
  const estimate=node('p');
  estimate.setAttribute('aria-live','polite');
  const editor=form('', 'products', [['price','Proposed price per '+per+' (₹)','text',product.price.toFixed(2)]], input=>{
    const match=/^(\d{1,5})(?:\.(\d{1,2}))?$/.exec(input.price.trim());
    if (!match) throw new Error('Enter an amount in rupees with up to two decimal places.');
    const price=Number(match[1])*100+Number((match[2] || '').padEnd(2,'0'));
    if (price<1 || price>1_000_000) throw new Error('Enter a price between ₹0.01 and ₹10,000.');
    return { id:product.id,price };
  },'Save price');
  editor.elements.price.inputMode='decimal';
  const update=()=>{
    const proposed=Number(editor.elements.price.value);
    estimate.textContent=Number.isFinite(proposed) && proposed>0
      ? 'Pack prices · '+product.weights.map(weight=>packLabel(product,weight)+' '+money(Math.round(proposed*weight*100))).join(' · ')
      : '';
  };
  editor.addEventListener('input',update);
  update();
  panel.append(editor,estimate,node('small','Applies immediately when saved.'));
  return panel;
}
function adjustLot(lot) {
  const panel=node('div');
  const effect=node('p');
  effect.setAttribute('aria-live','polite');
  const editor=form('', 'waste', [['quantity','Packs to write off','number'],
    ['reason','Reason','select','spoilage',['spoilage','damage','expired','donation'].map(reason=>[reason,reason])]],
  input => ({ ...input,id:lot.id,quantity:Number(input.quantity) }),'Confirm write-off');
  editor.elements.quantity.min='1';
  editor.elements.quantity.max=String(lot.available);
  editor.querySelector('button').className='danger-action';
  const update=()=>{ effect.textContent='Available in this lot after write-off · '+(lot.available-(Number(editor.elements.quantity.value)||0)); };
  editor.addEventListener('input',update);
  update();
  panel.append(node('p',lot.id+' · '+lot.available+' packs in this lot'),effect,editor);
  return panel;
}
function inventory(data) {
  const summary=surface('Stock by pack');
  const urgent=surface('Lots to check');
  const cutoff=today(2);
  const stock = data.products.flatMap(product=>product.weights.map(weight=>{
    const lots=data.lots.filter(lot=>lot.product_id===product.id && lot.weight===weight);
    const totals=data.stockTotals?.find(row=>row.product_id===product.id&&row.weight===weight);
    const next=totals?.nextUseBy || lots.filter(lot=>(lot.available>0 || lot.reserved>0) && lot.use_by>=today())
      .map(lot=>lot.use_by).sort()[0];
    const available=preview ? lots.reduce((sum,lot)=>sum+(lot.use_by>=today(1) ? lot.available : 0),0) : product.stock?.[weight] || 0;
    const missingTotals=!preview && !data.stockTotals;
    const reserved=missingTotals ? '—' : totals?.reserved ?? lots.reduce((sum,lot)=>sum+(lot.reserved || 0),0);
    const onHand=missingTotals ? '—' : totals?.onHand ?? lots.reduce((sum,lot)=>sum+lot.available+(lot.reserved || 0),0);
    const level = available===0 ? chip('Out of stock','danger') : next && next<=cutoff ? chip('Expiring soon','warning')
      : available<5 ? chip('Low stock','warning') : chip('In stock','success');
    const details=button('View lots',()=>{
      const panel=surface(product.name+' · '+packLabel(product,weight));
      const price=button('Change price',()=>task('Product pricing',priceEditor(product)));
      price.className='secondary';
      panel.append(price);
      if (lots.length) panel.append(table(['Lot','Available','Reserved','Use by (IST)','Supplier','Action'],lots.map(lot=>[
        lot.id,lot.available,lot.reserved ?? '—',lot.use_by,lot.supplier,lot.available>0 ? button('Adjust stock',()=>task('Adjust stock',adjustLot(lot))) : ''
      ]),{mobile:true}));
      else panel.append(node('p','No lots received for this pack.'));
      const movementRows=data.movements.filter(row=>lots.some(lot=>lot.id===row.lot_id));
      if (movementRows.length) panel.append(node('h3','Recent lot movements'),table(['Time','Lot','Packs','Reason'],movementRows.map(row=>
        [ist(row.created),row.lot_id,row.quantity,row.reason]),{mobile:true}));
      task('Pack inventory',panel,'drawer');
    });
    details.className='secondary';
    return { cells:[product.name,packLabel(product,weight),available,reserved,onHand,next || '—',level,details],available };
  }));
  summary.append(table(['Product','Pack','Available','Reserved','On hand','Next use-by (IST)','Status','Actions'],stock.map(row=>row.cells),{mobile:true,amounts:[2,3,4]}));
  const expiring = data.lots.filter(lot=>(lot.available>0||lot.reserved>0)&&lot.use_by<=cutoff);
  urgent.append(expiring.length ? table(['Product','Pack','Lot','Use by (IST)','Status'],expiring.map(lot=>{
    const product=data.products.find(item=>item.id===lot.product_id);
    return [product?.name || lot.product_id,packLabel(product,lot.weight),lot.id,lot.use_by,
      lot.use_by<today() ? chip('Expired stock','danger') : chip('Expiring soon','warning')];
  }),{mobile:true}) : node('p','No lots are due for review in the next two days.'));
  return [
    metricStrip([['Available packs',stock.reduce((sum,row)=>sum+row.available,0)],['Low-stock packs',stock.filter(row=>row.available<5).length],['Lots to check',expiring.length]]),
    urgent,summary
  ];
}

function waste(data) {
  const lots = data.lots.filter(lot => lot.available > 0).map(lot => [lot.id, lot.product_id + ' · ' + lot.weight + ' · ' + lot.use_by + ' · ' + lot.available + ' packs · ' + lot.id.slice(0,8)]);
  return [
    lots.length ? form('Record a write-off','waste', [['id','Lot','select',lots[0][0],lots],['quantity','Packs','number'],
      ['reason','Reason','select','spoilage',['spoilage','damage','expired','donation'].map(reason=>[reason,reason])]],
      input => ({ ...input, quantity:Number(input.quantity) })) : node('p','No available lots to write off.'),
    table(['Product','Pack size','Reason','Packs'], data.waste.map(row=>[row.product_id,row.weight,row.reason,row.packs]))
  ];
}
function campaignEditor(campaign, products) {
  const themeChoices = preview ? Object.entries(festivalThemes) : [
    ['none','No decoration'],['christmas','Christmas'],['diwali','Diwali'],['new-year','New Year']
  ];
  const localTime=value=>new Date(Date.parse(value)+19_800_000).toISOString().slice(0,19);
  const inIST=value=>new Date(value+'+05:30').toISOString();
  return form(campaign.label || 'New campaign','campaigns', [
    ['id','Campaign ID','text',campaign.id], ['label','Slide label','text',campaign.label],
    ['title','Headline','text',campaign.title], ['description','Description','text',campaign.description],
    ['theme','Theme','select',preview && campaign.theme==='new-year' ? 'newyear' : campaign.theme || 'none',themeChoices],
    ['startsAt','Starts (IST)','datetime-local',campaign.startsAt ? localTime(campaign.startsAt) : today()+'T00:00'],
    ['endsAt','Ends (IST, exclusive)','datetime-local',campaign.endsAt ? localTime(campaign.endsAt) : today(7)+'T00:00'],
    ['priority','Priority (lower shows first)','number',campaign.priority ?? 10],
    ['percent','Percent off','number',campaign.offer?.percent ?? 0],
    ['productIds','Product IDs, comma separated. Blank applies to all. Choices include ' + products.map(p=>p.id).join(', '),'optional',campaign.offer?.productIds.join(',')],
    ['enabled','Published','checkbox',campaign.enabled]
  ], input => ({ ...input, startsAt:inIST(input.startsAt),endsAt:inIST(input.endsAt),priority:Number(input.priority), percent:Number(input.percent), enabled:input.enabled === 'on',
    productIds:input.productIds.split(',').map(key=>key.trim()).filter(Boolean) }));
}

let manualCustomer;
let manualDraft;
const packPaise = row => Math.round((row.product.packPrices?.[row.weight] ?? row.product.price*row.weight)*100);
function manualOrder(data) {
  const customer = surface('Customer and delivery');
  const phone = field(manualDraft?.phone || manualCustomer?.phone, 'tel');
  const name = field(manualDraft?.name || manualCustomer?.name);
  const address = field(manualDraft?.address || manualCustomer?.address);
  const pin = field(manualDraft?.pin || manualCustomer?.pin);
  const source = select([['Phone','Phone'],['WhatsApp','WhatsApp'],['Walk-in','Walk-in']],manualDraft?.source);
  const slot = select([['Tomorrow · 07:00–09:00 IST','Tomorrow · 07:00–09:00 IST'],['Day after tomorrow · 07:00–09:00 IST','Day after tomorrow · 07:00–09:00 IST'],['Pickup','Pickup']],manualDraft?.slot);
  const match = node('p');
  match.setAttribute('aria-live','polite');
  const lines = node('div');
  const summary = surface('Order summary');
  summary.classList.add('summary-card');
  const totals = node('div');
  const receipt = surface('Receipt preview');
  receipt.hidden = true;
  let currentCustomer = manualCustomer;
  const readLines = () => [...lines.children].map(row=>{
    const [item,pack,qty] = row.querySelectorAll('select,input');
    return { product:data.products.find(p=>p.id===item.value),weight:Number(pack.value),qty:Number(qty.value) };
  });
  function calculate() {
    const rows = readLines();
    const subtotal = rows.reduce((sum,row)=>sum+packPaise(row)*row.qty,0);
    const delivery = slot.value==='Pickup' || !rows.length || subtotal>=49900 ? 0 : 2900;
    totals.replaceChildren(table(['Charges','Amount'],[['Subtotal',money(subtotal)],['Delivery',money(delivery)],['Total',money(subtotal+delivery)]]));
    return { rows,subtotal,delivery,total:subtotal+delivery };
  }
  function addLine(item=data.products[0], weight=item.weights[0], qty=1) {
    const row = node('div');
    row.className = 'sale-line';
    const choose = select(data.products.map(p=>[p.id,p.name]),item.id);
    const pack = select([]);
    const quantity = field(qty,'number');
    quantity.min='1';
    quantity.max='20';
    function options(selected) {
      const selectedProduct = data.products.find(p=>p.id===choose.value);
      pack.replaceChildren(...selectedProduct.weights.map(size=>new Option(size+' kg · '+(selectedProduct.stock?.[size]||0)+' available',size)));
      if (selected !== undefined) pack.value=selected;
      calculate();
    }
    options(weight);
    choose.addEventListener('change',()=>options());
    pack.addEventListener('change',calculate);
    quantity.addEventListener('input',calculate);
    row.append(control('Product',choose),control('Pack',pack),control('Qty',quantity),button('Remove',()=>{
      row.remove(); calculate();
    }));
    lines.append(row);
    calculate();
  }
  phone.addEventListener('input',()=>{
    currentCustomer = data.customers.find(c=>c.phone===phone.value.trim());
    match.textContent = currentCustomer ? 'Existing customer · '+currentCustomer.name : 'New customer';
  });
  const customerActions = node('div');
  customerActions.className = 'actions';
  customerActions.append(button('Use existing customer',()=>{
    currentCustomer = data.customers.find(c=>c.phone===phone.value.trim());
    if (!currentCustomer) throw new Error('No existing customer found. Enter their details below.');
    name.value=currentCustomer.name; address.value=currentCustomer.address; pin.value=currentCustomer.pin;
    match.textContent='Loaded '+currentCustomer.name;
  }),button('Add last order items',()=>{
    const item=data.products.find(p=>p.id===currentCustomer?.previous);
    if (!item) throw new Error('Look up an existing customer with a previous order.');
    addLine(item);
  }));
  customer.append(grid([control('Mobile number',phone),control('Order source',source)]),match,customerActions,
    grid([control('Customer name',name),control('PIN code',pin)]),control('Delivery address',address),control('Delivery slot',slot));
  slot.addEventListener('change',calculate);
  const produce = surface('Order items');
  produce.append(lines,button('Add item',()=>addLine()));
  const draftFields = () => ({ phone:phone.value,name:name.value,address:address.value,pin:pin.value,source:source.value,slot:slot.value,
    lines:readLines().map(row=>({ id:row.product.id,weight:row.weight,qty:row.qty })) });
  summary.append(node('p','Cash on delivery'),totals,button('Save draft',()=>{
    manualDraft=draftFields();
    feedback.textContent='Draft saved for this preview.';
  }),button('Review order & receipt',()=>{
    const {rows,subtotal,delivery,total}=calculate();
    if (!/^[6-9]\d{9}$/.test(phone.value.trim()) || !name.value.trim()) throw new Error('Enter the customer name and a valid 10-digit mobile number.');
    if (slot.value!=='Pickup' && (!address.value.trim() || !/^[1-9]\d{5}$/.test(pin.value.trim()))) throw new Error('Enter the delivery address and PIN code.');
    if (!rows.length || rows.some(row=>!Number.isInteger(row.qty)||row.qty<1||row.qty>20)) throw new Error('Add an item with a valid pack quantity.');
    const counted = new Map();
    for (const row of rows) {
      const key=row.product.id+':'+row.weight;
      const quantity=(counted.get(key)||0)+row.qty;
      if (quantity>(row.product.stock?.[row.weight]||0)) throw new Error('Insufficient stock for '+row.product.name+' ('+row.weight+' kg).');
      counted.set(key,quantity);
    }
    receipt.hidden=false;
    receipt.replaceChildren(node('h2','Order receipt preview'),node('p',name.value+' · '+phone.value),
      node('p',slot.value==='Pickup' ? 'Pickup' : address.value+' · '+pin.value+' · '+slot.value),node('p',source.value+' · COD payment due'),
      table(['Product','Pack','Quantity','Line total'],rows.map(row=>[row.product.name,row.weight+' kg',row.qty,money(packPaise(row)*row.qty)])),
      table(['Subtotal','Delivery','Total'],[[money(subtotal),money(delivery),money(total)]]),
      button('Print preview',()=>{
        receipt.classList.add('print-order');
        try { window.print(); } finally { receipt.classList.remove('print-order'); }
      }));
    receipt.scrollIntoView({block:'nearest'});
  }));
  const layout=node('div');
  layout.className='split';
  const work=node('div');
  work.append(customer,produce);
  layout.append(work,summary);
  if (manualDraft?.lines.length) {
    for (const item of manualDraft.lines) {
      const product=data.products.find(p=>p.id===item.id);
      if (product) addLine(product,item.weight,item.qty);
    }
  } else addLine();
  return [layout,receipt];
}

const queueFilters = { Orders:{},Dispatch:{} };
function orderQueue(data, deliveryOnly=false) {
  const state=queueFilters[deliveryOnly?'Dispatch':'Orders'];
  const statuses=deliveryOnly ? ['packed','out','failed','delivered'] : Object.keys(orderLabels);
  const queue=data.orders.filter(order=>!deliveryOnly || statuses.includes(order.status));
  const toolbar=node('div');
  toolbar.className='toolbar';
  const options = (items,label) => [['',label],...Array.from(new Set(items.filter(Boolean))).sort().map(value=>[value,value])];
  const search=field(state.search,'search');
  search.placeholder='Order ID, customer or area';
  const status=select([['','All fulfilment states'],...statuses.map(value=>[value,orderLabels[value]])],state.status);
  const charge=select([['','All payment states'],...Object.entries(paymentLabels)],state.charge);
  const slot=select(options(queue.map(order=>order.slot),'All slots'),state.slot);
  const pin=select(options(queue.map(order=>order.address.pin),'All PIN codes'),state.pin);
  const date=field(state.date,'date');
  const filters={search,status,charge,slot,pin,date};
  const tabs=node('div');
  tabs.className='queue-tabs';
  tabs.setAttribute('aria-label','Fulfilment quick filters');
  for (const value of ['',...statuses]) {
    const tab=button(value ? orderLabels[value] : 'All orders',()=>{
      status.value=value;
      update();
    });
    tab.dataset.state=value;
    tabs.append(tab);
  }
  const results=node('div');
  const count=node('p');
  count.className='muted result-count';
  count.setAttribute('aria-live','polite');
  function update() {
    for (const [key,input] of Object.entries(filters)) state[key]=input.value;
    for (const tab of tabs.children) tab.setAttribute('aria-pressed',String(tab.dataset.state===status.value));
    const searchValue=search.value.trim().toLowerCase();
    const matches=queue.filter(order=>(!status.value||order.status===status.value) &&
      (!charge.value||order.payment===charge.value) && (!slot.value||order.slot===slot.value) &&
      (!pin.value||order.address.pin===pin.value) && (!date.value||order.slot.startsWith(date.value)) &&
      [order.id,order.address.name,order.address.area,order.address.city,order.address.pin].join(' ').toLowerCase().includes(searchValue));
    count.textContent=matches.length+' '+(matches.length===1?'order':'orders');
    if (!matches.length) { results.replaceChildren(node('p','No orders match these filters.')); return; }
    const groups = new Map();
    for (const order of matches) {
      const key=deliveryOnly ? order.slot+' · PIN '+order.address.pin : 'Order queue';
      if (!groups.has(key)) groups.set(key,[]);
      groups.get(key).push(order);
    }
    results.replaceChildren(...Array.from(groups,([label,orders])=>{
      const panel=surface(label);
      if (deliveryOnly && user.role!=='delivery') panel.append(node('p',orders.filter(order=>order.status==='packed'&&!order.driver).length+' ready orders awaiting assignment'));
      panel.append(table(['Order','Customer / area','Delivery slot','Fulfilment','Payment','Total','Action'],orders.map(order=>{
        const customer=node('div',order.address.name);
        const area=node('small',[order.address.area || order.address.city,order.address.pin].filter(Boolean).join(' · '));
        customer.append(area);
        const open=button('View order',trigger=>task('Order '+order.id,orderCard(order,data),'drawer',trigger));
        open.className='secondary';
        open.dataset.focusKey=order.id;
        open.setAttribute('aria-label','View order '+order.id);
        return [order.id,customer,order.slot,fulfilment(order.status),payment(order.payment),money(order.totalPaise),open];
      }),{mobile:true,amounts:[5]}));
      return panel;
    }));
  }
  const advanced=node('details');
  advanced.className='queue-filters';
  advanced.open=Boolean(state.slot || state.pin || state.charge || state.date);
  advanced.append(node('summary','More filters'),grid([control('Payment',charge),control('Slot',slot),control('PIN code',pin),control('Delivery date (IST)',date)]));
  toolbar.append(control('Search orders',search),control('Fulfilment status',status),button('Clear filters',()=>{
    for (const input of Object.values(filters)) input.value='';
    update();
  }));
  toolbar.lastElementChild.className='secondary';
  for (const input of Object.values(filters)) input.addEventListener('input',update);
  update();
  return [metricStrip([['New orders',queue.filter(order=>order.status==='placed').length],
    ['Ready to dispatch',queue.filter(order=>order.status==='packed').length],['Delivered',queue.filter(order=>order.status==='delivered').length]]),
  tabs,toolbar,advanced,count,results];
}

let campaignSelection;
function campaignPanel(data) {
  const overview = surface('Campaign schedule');
  const editor = surface('Offer editor');
  const status = campaign => {
    if (!campaign.enabled) return 'Draft';
    const when = Date.now();
    if (when < Date.parse(campaign.startsAt)) return 'Scheduled';
    if (when >= Date.parse(campaign.endsAt)) return 'Ended';
    return 'Live';
  };
  const cards = table(['Campaign','Status','Starts','Ends',''],data.campaigns.map(campaign=>[
    campaign.label,chip(status(campaign),({ Live:'success',Scheduled:'scheduled' })[status(campaign)]),ist(campaign.startsAt),ist(campaign.endsAt),button('Edit',()=>{
      campaignSelection=campaign.id;
      jump('Campaigns',data);
    })
  ]));
  overview.append(cards,button('New campaign',()=>{
    campaignSelection='';
    jump('Campaigns',data);
  }));
  const campaign = data.campaigns.find(item=>item.id===campaignSelection) || {};
  const fields = campaignEditor(campaign,data.products);
  fields.elements.startsAt.step='1';
  fields.elements.endsAt.step='1';
  if (preview) {
    fields.addEventListener('submit',event=>{
      event.preventDefault();
      event.stopImmediatePropagation();
      const values=Object.fromEntries(new FormData(fields));
      const startsAt=Date.parse(values.startsAt+'+05:30');
      const endsAt=Date.parse(values.endsAt+'+05:30');
      const percent=Number(values.percent);
      const productIds=values.productIds.split(',').map(value=>value.trim()).filter(Boolean);
      if (!(startsAt < endsAt) || percent<0 || percent>100 || productIds.some(id=>!data.products.some(p=>p.id===id))) {
        feedback.textContent='Check campaign dates, discount percentage, and product IDs.';
        return;
      }
      const saved={...campaign,...values,startsAt:new Date(startsAt).toISOString(),endsAt:new Date(endsAt).toISOString(),
        enabled:values.enabled==='on',priority:Number(values.priority),offer:{percent,productIds}};
      const existing=data.campaigns.findIndex(item=>item.id===campaign.id || item.id===saved.id);
      if (existing===-1) data.campaigns.push(saved);
      else data.campaigns[existing]=saved;
      campaignSelection=saved.id;
      jump('Campaigns',data);
      feedback.textContent='Campaign saved for this preview.';
    },{capture:true});
  }
  const quote=node('p');
  quote.className='preview-banner';
  function updateQuote() {
    const percent=Number(fields.elements.percent.value);
    quote.textContent='Sample eligible basket · '+money(30000)+' → '+money(30000-Math.round(30000*Math.max(0,Math.min(100,percent))/100));
  }
  fields.addEventListener('input',updateQuote);
  updateQuote();
  const review=surface('Storefront preview');
  const current=node('div');
  const show=(width)=>{
    const values=Object.fromEntries(new FormData(fields));
    if (!values.title.trim() || !values.description.trim()) throw new Error('Enter a headline and description before previewing.');
    const percent=Number(values.percent);
    if (!Number.isInteger(percent) || percent<0 || percent>90) throw new Error('Use 0–90% in the storefront preview.');
    const theme=values.theme==='new-year'?'newyear':values.theme;
    if (theme==='custom' && !values.label.trim()) throw new Error('Enter a slide label to use as the custom festival name.');
    sessionStorage.setItem(campaignDraftKey+'-admin',JSON.stringify({
      theme,festivalName:values.label,title:values.title,description:values.description,
      offer:{ percent,productIds:values.productIds.split(',').map(value=>value.trim()).filter(Boolean) }
    }));
    const frame=node('iframe');
    frame.id='campaign-storefront';
    frame.dataset.draftKey='admin';
    frame.title=width==='mobile'?'Mobile storefront preview':'Desktop storefront preview';
    frame.className='storefront-frame '+width;
    frame.src='./index.html';
    current.replaceChildren(frame);
  };
  const controls=node('div');
  controls.className='actions';
  controls.append(button('Desktop preview',()=>show('desktop')),button('Mobile preview',()=>show('mobile')));
  const designer=node('a','Open full storefront campaign designer');
  designer.href='./campaign-preview.html';
  review.append(controls,designer,current);
  editor.append(quote,fields);
  return [overview,editor,review];
}

function couponsPanel() {
  const panel=surface('Coupon rules');
  const { code,percent,minimumPaise,maxDiscountPaise }=couponPreview;
  panel.append(table(['Code','Offer','Minimum','Cap','Availability'],[[
    code,percent+'%',money(minimumPaise),money(maxDiscountPaise),chip('Pilot coupon','neutral')
  ]],{mobile:true,amounts:[2,3]}));
  const subtotal=field('300');
  subtotal.inputMode='decimal';
  const quote=node('p');
  quote.setAttribute('aria-live','polite');
  const update=()=>{
    const value=subtotal.value.trim();
    if (!/^\d+(?:\.\d{1,2})?$/.test(value)) { quote.textContent='Enter an amount in rupees.'; return; }
    const paise=Math.round(Number(value)*100);
    if (!Number.isSafeInteger(paise)) { quote.textContent='Enter a smaller subtotal.'; return; }
    const result=couponQuote(code,paise);
    quote.textContent=result.discountPaise ? 'Coupon discount '+money(result.discountPaise)+' · Merchandise total '+money(paise-result.discountPaise)
      : 'Minimum merchandise spend after offers is '+money(minimumPaise)+'.';
  };
  subtotal.addEventListener('input',update);
  update();
  panel.append(control('Merchandise subtotal after festival offers (₹)',subtotal),quote);
  return [panel];
}

function settingsPanel(data) {
  const delivery=surface('Delivery');
  delivery.append(table(['Setting','Current value'],[
    ['Service PIN codes',data.settings?.pins?.join(', ') || (preview?'400001, 400028':'—')],
    ['Orders per slot',data.settings?.slotCapacity ?? (preview?20:'—')],
    ['Time zone','Asia/Kolkata']
  ],{mobile:true}));
  const access=surface('Team access');
  access.append(node('p','Admins manage staff access. Maintainers manage store operations. Delivery staff work assigned routes.'));
  if (user.role==='admin') access.append(button('Manage staff',()=>jump('Staff users',data)));
  return [grid([delivery,access])];
}

function render(data) {
  const panels = {
    Dashboard: () => dashboard(data),
    Orders: () => orderQueue(data),
    Dispatch: () => orderQueue(data,true),
    Products: () => cataloguePanel(data),
    Inventory: () => inventory(data),
    'Waste & donations': () => waste(data),
    Payments: () => [table(['Order','Fulfilment','COD','Amount','Action'],data.orders.map(order=>[
      order.id,fulfilment(order.status),payment(order.payment),money(order.totalPaise),
      button('View order',()=>task('Order '+order.id,orderCard(order,data),'drawer'))
    ]),{mobile:true,amounts:[3]})],
    Customers: () => [table(['Customer','PIN','Orders','Last order',...(preview?['Action']:[])],data.customers.map(row=>[row.name,row.pin,row.orders,row.lastOrder,
      ...(preview?[button('Create order',()=>{
        manualDraft=null;
        manualCustomer=row;
        jump('Manual order',data);
      })]:[])]))],
    Support: () => data.tickets.length ? data.tickets.map(ticket => {
      const card = node('article');
      card.append(node('h3', ticket.order_id), node('p',ticket.message), form('', 'tickets', [
        ['status','Status','select',ticket.status,[['open','Open'],['resolved','Resolved']]],['response','Customer reply','optional',ticket.response]
      ], input => ({ ...input, id:ticket.id })));
      return card;
    }) : [node('p','No support tickets.')],
    Banners: () => preview ? bannerPanel(data) : [reviewLink('Open banner design preview','Banners')],
    Campaigns: () => campaignPanel(data),
    Coupons: () => couponsPanel(),
    Settings: () => settingsPanel(data),
    'Staff users': () => [
      form('Create staff user','users',[['email','Email','email'],['password','Temporary password (12+ characters)','password'],
        ['role','Role','select','maintainer',[['maintainer','Maintainer'],['delivery','Delivery'],['admin','Admin']]]],input=>input),
      table(['Email','Role'],data.users.map(account=>[account.email,account.role]))
    ],
    'Product editor': () => productEditor(data),
    'Manual order': () => manualOrder(data)
  };
  const groups = user.role==='delivery' ? [['Delivery',['Dispatch']]] : [
    ['Workspace',['Dashboard','Orders','Dispatch']],
    ['Store',['Products','Inventory','Waste & donations']],
    ['Sales',['Payments','Customers','Support']],
    ['Marketing',['Banners','Campaigns','Coupons']],
    ['Administration',user.role==='admin'?['Staff users','Settings']:['Settings']]
  ];
  const sections=groups.flatMap(([,names])=>names);
  if (!sections.includes(section) && !(preview && ['Product editor','Manual order'].includes(section))) section=sections[0];
  const parent = ({'Product editor':'Products','Manual order':'Orders'})[section] || section;
  nav.replaceChildren(...groups.filter(([,names])=>names.length).flatMap(([label,names])=>[
    Object.assign(node('p',label),{className:'nav-heading'}),
    ...names.map(name=>{
      const tab=button(name,()=>jump(name,data));
      if (navPaths[name]) tab.prepend(navIcon(name));
      if (name===parent) tab.setAttribute('aria-current','page');
      return tab;
    })
  ]));
  const quickLinks=user.role==='delivery' ? ['Dispatch'] : ['Orders','Dispatch','Inventory'];
  find('#mobile-nav').replaceChildren(...quickLinks.map(name=>{
    const link=button(name==='Inventory'?'Stock':name,()=>jump(name,data));
    if (name===parent) link.setAttribute('aria-current','page');
    return link;
  }),button('More',()=>toggleMenu()));
  find('#breadcrumb').textContent='Operations / '+parent;
  const heading=node('div');
  heading.className='page-heading';
  const title=node('h1',section);
  title.tabIndex=-1;
  heading.append(title);
  if (section==='Orders' || section==='Dashboard') heading.append(preview ? button('New order',()=>{
    manualCustomer=null; jump('Manual order',data);
  }) : reviewLink('Preview new order','Manual order'));
  if (section==='Products') heading.append(preview ? button('Add product',()=>{
    editingProduct=null; jump('Product editor',data);
  }) : reviewLink('Preview add product','Product editor'));
  if (section==='Inventory') heading.append(button('Receive stock',trigger=>task('Receive stock',receiveStock(data),'focused',trigger)));
  if (section!==parent) heading.append(button('Back to '+parent.toLowerCase(),()=>jump(parent,data)));
  workspace.replaceChildren(heading,...panels[section]());
}
function toggleMenu(open=!document.body.classList.contains('menu-open')) {
  document.body.classList.toggle('menu-open',open);
  find('#menu-toggle').setAttribute('aria-expanded',String(open));
  if (open) nav.querySelector('button')?.focus();
}
async function refresh() {
  render(preview ? reviewData : await api('staff'));
  find('#sign-in').hidden = true;
  find('#sidebar').hidden = false;
  find('#topbar').hidden = false;
  find('#identity').textContent = preview ? '' : user.email + ' · ' + user.role;
  find('#preview-label').hidden=!preview;
  find('#mobile-nav').hidden=false;
  logout.textContent = preview ? 'Exit preview' : 'Sign out';
  document.body.classList.add('signed-in');
}
find('#show-password').addEventListener('change', event => {
  login.elements.password.type = event.target.checked ? 'text' : 'password';
});
find('#menu-toggle').addEventListener('click',()=>toggleMenu());
find('#menu-close').addEventListener('click',()=>{
  toggleMenu(false);
  find('#menu-toggle').focus();
});
document.addEventListener('keydown',event=>{
  if (event.key==='Escape' && document.body.classList.contains('menu-open') && !dialog.open) {
    toggleMenu(false);
    find('#menu-toggle').focus();
  }
});
find('#task-close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('close',()=>{
  if (returnFocus?.isConnected) returnFocus.focus();
});
const registration=find('#registration');
find('#show-new-password').addEventListener('change',event=>{
  registration.elements.password.type=registration.elements.confirm.type=event.target.checked?'text':'password';
});
registration.addEventListener('submit',event=>{
  event.preventDefault();
  const status=find('#registration-status');
  if (registration.elements.password.value!==registration.elements.confirm.value) {
    status.textContent='Passwords must match.';
    registration.elements.confirm.focus();
    return;
  }
  registration.reset();
  registration.elements.password.type=registration.elements.confirm.type='password';
  status.textContent='Account setup preview complete. For pilot access, ask your administrator to create a staff account.';
});
login.addEventListener('submit', event => {
  event.preventDefault();
  find('#login-status').textContent='';
  perform(login.querySelector('button'), async () => {
    const submit=login.querySelector('button');
    submit.textContent='Signing in…';
    try {
      user = await api('login',Object.fromEntries(new FormData(login)));
      login.reset();
      login.elements.password.type='password';
      await refresh();
      workspace.querySelector('h1')?.focus();
    } finally { submit.textContent='Sign in'; }
  });
});
logout.addEventListener('click', () => perform(logout, async () => {
  if (preview) { location.href='./admin.html'; return; }
  await api('logout',{});
  workspace.replaceChildren();
  nav.replaceChildren();
  find('#sidebar').hidden = true;
  find('#topbar').hidden = true;
  find('#mobile-nav').hidden = true;
  find('#sign-in').hidden = false;
  document.body.classList.remove('signed-in');
  section = 'Dashboard';
}));
try {
  if (preview) {
    user={role:'admin'};
    section=params.get('section') || 'Dashboard';
    await refresh();
  } else if (['register','help'].includes(params.get('auth'))) {
    login.hidden=true;
    find(params.get('auth')==='register'?'#registration':'#auth-help').hidden=false;
  } else {
    user = await api('session');
    await refresh();
  }
}
catch (error) { if (error.status !== 401) feedback.textContent = error.message; }

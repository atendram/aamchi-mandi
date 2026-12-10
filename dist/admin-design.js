import { storefrontSettings } from './storefront-settings.js';

const products = [
  { id:'banana',name:'Sweet bananas',category:'Fruits',image:'bananas.jpg',price:60,weights:[0.5,1],stock:{0.5:28,1:12} },
  { id:'orange',name:'Juicy oranges',category:'Fruits',image:'oranges.jpg',price:100,weights:[0.5,1],stock:{0.5:16,1:8} },
  { id:'tomato',name:'Fresh tomatoes',category:'Vegetables',image:'tomatoes.jpg',price:40,weights:[0.5,1],stock:{0.5:22,1:10} },
  { id:'greens',name:'Leafy salad mix',category:'Leafy greens',image:'greens.jpg',price:120,weights:[0.25,0.5],stock:{0.25:4,0.5:0} }
];
const customers = [
  { name:'Asha Patil',phone:'9000000001',address:'Sample Building, Dadar West, Mumbai',pin:'400028',orders:3,lastOrder:'10 Dec 2026',previous:'banana' },
  { name:'Rohan Shah',phone:'9000000002',address:'Sample Apartments, Fort, Mumbai',pin:'400001',orders:2,lastOrder:'9 Dec 2026',previous:'orange' }
];
const sampleDate = (offset) => new Date(Date.now()+19_800_000+offset*86_400_000).toISOString().slice(0,10);
const orders = [
  { id:'AM-1042',status:'placed',payment:'pending',customer:0 },
  { id:'AM-1041',status:'packed',payment:'pending',customer:1 },
  { id:'AM-1040',status:'delivered',payment:'collected',customer:0 }
].map(order => ({
  ...order,totalPaise:5900,slot:sampleDate(1)+' · 07:00–09:00 IST',
  address:{ ...customers[order.customer],line:customers[order.customer].address,city:'Mumbai' },
  items:[{ id:'banana',name:'Sweet bananas',qty:1,weight:0.5,packPaise:3000 }],
  timeline:[{ action:'Order placed',created:'10 Dec 2026, 09:10 IST' }]
}));
export const designData = {
  products, customers, orders, drivers:[{ id:'preview-driver',email:'Delivery staff' }],
  users:[{ email:'admin@aamchi.local',role:'admin' },{ email:'delivery@aamchi.local',role:'delivery' }],
  lots:products.flatMap(product=>product.weights.filter(weight=>product.stock[weight]>0).map(weight=>({
    id:product.id+'-'+weight,product_id:product.id,weight,available:product.stock[weight],
    reserved:product.id==='banana' && weight===0.5 ? 2 : 0,use_by:sampleDate(product.id==='greens'?1:4),supplier:'Sample supplier'
  }))),
  movements:[{ created:'2026-12-10 08:30',lot_id:'LOT-021',quantity:28,reason:'received' }],
  waste:[{ product_id:'greens',weight:0.25,reason:'spoilage',packs:2 }],
  tickets:[{ id:'CASE-24',order_id:'AM-1040',message:'Could I get a copy of my receipt?',status:'open',response:'' }],
  campaigns:[{ ...storefrontSettings.campaigns[0],priority:0 }],
  banners:[
    { title:'A festive tokri for less.',copy:'Save on your Christmas fruit and vegetables.',image:'christmas-tokri.webp',alt:'Illustrated Christmas produce basket',link:'./shop.html?offer=festival',state:'Scheduled' },
    { title:'Fill your fruit bowl.',copy:'Shop juicy oranges and sweet bananas.',image:'oranges.jpg',alt:'Fresh oranges',link:'./shop.html?category=fruits',state:'Draft' },
    { title:'Fresh, familiar, everyday.',copy:'Shop everyday produce and pantry staples.',image:'harvest-illustration.webp',alt:'Illustrated market produce',link:'./shop.html',state:'Published' }
  ]
};

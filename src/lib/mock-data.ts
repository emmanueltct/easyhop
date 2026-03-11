export interface Market {
  id: string;
  name: string;
  description: string;
  image: string;
  lat: number;
  lng: number;
  productCount: number;
  sellerCount: number;
}

export interface ProductVariation {
  id: string;
  unit: string;
  quantity: number;
  price: number;
}

export interface Product {
  id: string;
  name: string;
  description: string;
  category: string;
  image: string;
  marketPrices: { marketId: string; variations: ProductVariation[] }[];
  rating: number;
  reviewCount: number;
  seller: string;
  inStock: boolean;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  count: number;
}

export const categories: Category[] = [
  { id: "fruits", name: "Fruits", icon: "🍎", count: 45 },
  { id: "vegetables", name: "Vegetables", icon: "🥕", count: 62 },
  { id: "grains", name: "Grains & Cereals", icon: "🌾", count: 28 },
  { id: "dairy", name: "Dairy & Eggs", icon: "🥚", count: 18 },
  { id: "meat", name: "Meat & Fish", icon: "🥩", count: 24 },
  { id: "spices", name: "Spices & Herbs", icon: "🌿", count: 36 },
  { id: "beverages", name: "Beverages", icon: "🥤", count: 15 },
  { id: "snacks", name: "Snacks", icon: "🍿", count: 22 },
];

export const markets: Market[] = [
  {
    id: "kigali-modern",
    name: "Kigali Modern Market",
    description: "The largest modern market in Kigali with over 200 sellers offering fresh produce and goods.",
    image: "/market-kigali.jpg",
    lat: -1.9441,
    lng: 29.8739,
    productCount: 342,
    sellerCount: 128,
  },
  {
    id: "kimironko",
    name: "Kimironko Market",
    description: "Popular local market known for fresh fruits, vegetables, and traditional crafts.",
    image: "/market-kimironko.jpg",
    lat: -1.9397,
    lng: 29.8997,
    productCount: 256,
    sellerCount: 95,
  },
  {
    id: "nyamata",
    name: "Nyamata Market",
    description: "Rural market offering farm-fresh produce at the best prices in the region.",
    image: "/market-nyamata.jpg",
    lat: -2.1467,
    lng: 29.9889,
    productCount: 178,
    sellerCount: 64,
  },
];

export const products: Product[] = [
  {
    id: "tomatoes-1",
    name: "Fresh Tomatoes",
    description: "Locally grown, vine-ripened tomatoes perfect for cooking and salads.",
    category: "vegetables",
    image: "",
    rating: 4.5,
    reviewCount: 128,
    seller: "Farm Fresh Rwanda",
    inStock: true,
    marketPrices: [
      { marketId: "kigali-modern", variations: [
        { id: "t1", unit: "kg", quantity: 1, price: 1200 },
        { id: "t2", unit: "kg", quantity: 2.5, price: 2800 },
        { id: "t3", unit: "kg", quantity: 5, price: 5000 },
      ]},
      { marketId: "kimironko", variations: [
        { id: "t4", unit: "kg", quantity: 1, price: 1000 },
        { id: "t5", unit: "kg", quantity: 2.5, price: 2300 },
        { id: "t6", unit: "kg", quantity: 5, price: 4200 },
      ]},
      { marketId: "nyamata", variations: [
        { id: "t7", unit: "kg", quantity: 1, price: 900 },
        { id: "t8", unit: "kg", quantity: 2.5, price: 2000 },
        { id: "t9", unit: "kg", quantity: 5, price: 3800 },
      ]},
    ],
  },
  {
    id: "bananas-1",
    name: "Sweet Bananas",
    description: "Naturally sweet, locally harvested bananas. Great for snacking.",
    category: "fruits",
    image: "",
    rating: 4.8,
    reviewCount: 256,
    seller: "Green Valley Farms",
    inStock: true,
    marketPrices: [
      { marketId: "kigali-modern", variations: [
        { id: "b1", unit: "kg", quantity: 1, price: 800 },
        { id: "b2", unit: "kg", quantity: 2.5, price: 1800 },
        { id: "b3", unit: "bunch", quantity: 1, price: 1500 },
      ]},
      { marketId: "kimironko", variations: [
        { id: "b4", unit: "kg", quantity: 1, price: 700 },
        { id: "b5", unit: "kg", quantity: 2.5, price: 1600 },
      ]},
      { marketId: "nyamata", variations: [
        { id: "b6", unit: "kg", quantity: 1, price: 600 },
        { id: "b7", unit: "bunch", quantity: 1, price: 1200 },
      ]},
    ],
  },
  {
    id: "avocados-1",
    name: "Ripe Avocados",
    description: "Creamy, perfectly ripe avocados from local farms.",
    category: "fruits",
    image: "",
    rating: 4.6,
    reviewCount: 89,
    seller: "Highland Produce",
    inStock: true,
    marketPrices: [
      { marketId: "kigali-modern", variations: [
        { id: "a1", unit: "piece", quantity: 1, price: 500 },
        { id: "a2", unit: "kg", quantity: 1, price: 1500 },
      ]},
      { marketId: "kimironko", variations: [
        { id: "a3", unit: "piece", quantity: 1, price: 400 },
        { id: "a4", unit: "kg", quantity: 1, price: 1300 },
      ]},
      { marketId: "nyamata", variations: [
        { id: "a5", unit: "piece", quantity: 1, price: 350 },
        { id: "a6", unit: "kg", quantity: 1, price: 1100 },
      ]},
    ],
  },
  {
    id: "eggs-1",
    name: "Farm Eggs",
    description: "Free-range eggs from healthy, well-fed chickens.",
    category: "dairy",
    image: "",
    rating: 4.7,
    reviewCount: 195,
    seller: "Poultry Plus",
    inStock: true,
    marketPrices: [
      { marketId: "kigali-modern", variations: [
        { id: "e1", unit: "piece", quantity: 1, price: 150 },
        { id: "e2", unit: "tray", quantity: 1, price: 4200 },
        { id: "e3", unit: "pack", quantity: 1, price: 2100 },
      ]},
      { marketId: "kimironko", variations: [
        { id: "e4", unit: "piece", quantity: 1, price: 130 },
        { id: "e5", unit: "tray", quantity: 1, price: 3800 },
      ]},
      { marketId: "nyamata", variations: [
        { id: "e6", unit: "piece", quantity: 1, price: 120 },
        { id: "e7", unit: "tray", quantity: 1, price: 3500 },
      ]},
    ],
  },
  {
    id: "potatoes-1",
    name: "Irish Potatoes",
    description: "Fresh, quality potatoes perfect for all your cooking needs.",
    category: "vegetables",
    image: "",
    rating: 4.3,
    reviewCount: 67,
    seller: "Farm Fresh Rwanda",
    inStock: true,
    marketPrices: [
      { marketId: "kigali-modern", variations: [
        { id: "p1", unit: "kg", quantity: 1, price: 600 },
        { id: "p2", unit: "kg", quantity: 5, price: 2500 },
      ]},
      { marketId: "kimironko", variations: [
        { id: "p3", unit: "kg", quantity: 1, price: 500 },
        { id: "p4", unit: "kg", quantity: 5, price: 2200 },
      ]},
      { marketId: "nyamata", variations: [
        { id: "p5", unit: "kg", quantity: 1, price: 450 },
        { id: "p6", unit: "kg", quantity: 5, price: 2000 },
      ]},
    ],
  },
  {
    id: "onions-1",
    name: "Red Onions",
    description: "Fresh red onions, essential for every kitchen.",
    category: "vegetables",
    image: "",
    rating: 4.4,
    reviewCount: 104,
    seller: "Green Valley Farms",
    inStock: true,
    marketPrices: [
      { marketId: "kigali-modern", variations: [
        { id: "o1", unit: "kg", quantity: 1, price: 1000 },
        { id: "o2", unit: "kg", quantity: 3, price: 2700 },
      ]},
      { marketId: "kimironko", variations: [
        { id: "o3", unit: "kg", quantity: 1, price: 900 },
      ]},
      { marketId: "nyamata", variations: [
        { id: "o4", unit: "kg", quantity: 1, price: 800 },
      ]},
    ],
  },
];

import "dotenv/config";
import { connectDatabase, disconnectDatabase } from "../config/db";
import { CategoryModel } from "../models/Category.model";
import { ProductModel } from "../models/Product.model";
import { StoreModel } from "../models/Store.model";
import { UserModel } from "../models/User.model";
import { toSlug } from "../utils/slug";

const SEED_STORES = [
  {
    name: "GreenBasket Dhaka Central",
    description: "Neighborhood fresh produce and daily grocery hub.",
    address: "Dhanmondi 27, Dhaka",
    phone: "+8801700000001",
  },
  {
    name: "Fresh Valley Mart",
    description: "Quality pantry staples, dairy, and organic greens.",
    address: "Banani Road 11, Dhaka",
    phone: "+8801700000002",
  },
];

const SEED_CATEGORIES = [
  {
    name: "Fresh Vegetables",
    image:
      "https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Farm-picked seasonal vegetables delivered fresh.",
  },
  {
    name: "Seasonal Fruits",
    image:
      "https://images.unsplash.com/photo-1619566636858-adf3ef46400b?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Sweet, ripe fruits sourced directly from orchards.",
  },
  {
    name: "Dairy & Eggs",
    image:
      "https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Fresh milk, yogurt, cheese, and farm eggs.",
  },
  {
    name: "Rice & Grains",
    image:
      "https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Everyday staples including rice, lentils, and flour.",
  },
  {
    name: "Cooking Oils & Spices",
    image:
      "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Essential spices, mustard oil, and pantry seasonings.",
  },
  {
    name: "Bakery & Snacks",
    image:
      "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Freshly baked bread, biscuits, and tea-time snacks.",
  },
];

const SEED_PRODUCTS = [
  // Fresh Vegetables (3)
  {
    name: "Red Vine Tomatoes",
    category: "Fresh Vegetables",
    store: "GreenBasket Dhaka Central",
    unit: "1 kg",
    price: 90,
    discountPrice: 72,
    stock: 40,
    isFeatured: true,
    image:
      "https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Juicy ripe red tomatoes ideal for curries and fresh salads.",
  },
  {
    name: "Organic Baby Spinach",
    category: "Fresh Vegetables",
    store: "Fresh Valley Mart",
    unit: "250 g",
    price: 45,
    discountPrice: null,
    stock: 30,
    isFeatured: false,
    image:
      "https://images.unsplash.com/photo-1576045057995-568f588f82fb?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Crisp green spinach leaves washed and packed daily.",
  },
  {
    name: "Fresh Carrots",
    category: "Fresh Vegetables",
    store: "GreenBasket Dhaka Central",
    unit: "500 g",
    price: 55,
    discountPrice: null,
    stock: 35,
    isFeatured: false,
    image:
      "https://images.unsplash.com/photo-1598170845058-32b9d6a5da37?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Crunchy sweet carrots harvested from local farms.",
  },

  // Seasonal Fruits (3)
  {
    name: "Sweet Honey Mangoes",
    category: "Seasonal Fruits",
    store: "GreenBasket Dhaka Central",
    unit: "1 kg",
    price: 180,
    discountPrice: 145,
    stock: 25,
    isFeatured: true,
    image:
      "https://images.unsplash.com/photo-1553279768-865429fa0078?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Naturally ripened sweet mangoes with rich aroma.",
  },
  {
    name: "Ripe Sagar Bananas",
    category: "Seasonal Fruits",
    store: "Fresh Valley Mart",
    unit: "1 dozen",
    price: 120,
    discountPrice: null,
    stock: 50,
    isFeatured: false,
    image:
      "https://images.unsplash.com/photo-1571771894821-ce9b6c11b08e?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Fresh yellow bananas packed with potassium and energy.",
  },
  {
    name: "Crisp Gala Apples",
    category: "Seasonal Fruits",
    store: "GreenBasket Dhaka Central",
    unit: "1 kg",
    price: 260,
    discountPrice: 225,
    stock: 22,
    isFeatured: false,
    image:
      "https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Sweet and crunchy red apples for daily snacking.",
  },

  // Dairy & Eggs (3)
  {
    name: "Farm Fresh Brown Eggs",
    category: "Dairy & Eggs",
    store: "Fresh Valley Mart",
    unit: "12 pcs",
    price: 155,
    discountPrice: 135,
    stock: 60,
    isFeatured: true,
    image:
      "https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Clean, protein-rich farm eggs packed safely.",
  },
  {
    name: "Full Cream Pasteurized Milk",
    category: "Dairy & Eggs",
    store: "GreenBasket Dhaka Central",
    unit: "1 liter",
    price: 95,
    discountPrice: null,
    stock: 28,
    isFeatured: false,
    image:
      "https://images.unsplash.com/photo-1563636619-e9143da7973b?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Pure pasteurized cow milk delivered chilled.",
  },
  {
    name: "Creamy Greek Yogurt",
    category: "Dairy & Eggs",
    store: "Fresh Valley Mart",
    unit: "500 g",
    price: 190,
    discountPrice: null,
    stock: 16,
    isFeatured: false,
    image:
      "https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Thick strained natural yogurt with active cultures.",
  },

  // Rice & Grains (3)
  {
    name: "Premium Miniket Rice",
    category: "Rice & Grains",
    store: "GreenBasket Dhaka Central",
    unit: "5 kg",
    price: 390,
    discountPrice: null,
    stock: 45,
    isFeatured: true,
    image:
      "https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Polished long-grain Miniket rice for everyday family meals.",
  },
  {
    name: "Red Masoor Dal",
    category: "Rice & Grains",
    store: "Fresh Valley Mart",
    unit: "1 kg",
    price: 140,
    discountPrice: 120,
    stock: 40,
    isFeatured: false,
    image:
      "https://images.unsplash.com/photo-1515543904379-3d757afe72e4?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Cleaned and sorted red lentils that cook quickly.",
  },
  {
    name: "Whole Grain Rolled Oats",
    category: "Rice & Grains",
    store: "Fresh Valley Mart",
    unit: "500 g",
    price: 160,
    discountPrice: null,
    stock: 20,
    isFeatured: false,
    image:
      "https://images.unsplash.com/photo-1517673400267-0251440c45dc?auto=format&fit=crop&w=800&h=600&q=80",
    description: "High-fiber breakfast oats ready in minutes.",
  },

  // Cooking Oils & Spices (3)
  {
    name: "Cold-Pressed Mustard Oil",
    category: "Cooking Oils & Spices",
    store: "GreenBasket Dhaka Central",
    unit: "1 liter",
    price: 290,
    discountPrice: 249,
    stock: 18,
    isFeatured: false,
    image:
      "https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Pure aromatic mustard oil for traditional cooking.",
  },
  {
    name: "Pure Turmeric Powder",
    category: "Cooking Oils & Spices",
    store: "Fresh Valley Mart",
    unit: "200 g",
    price: 85,
    discountPrice: null,
    stock: 35,
    isFeatured: false,
    image:
      "https://images.unsplash.com/photo-1615485500704-8e990f9900f7?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Bright golden turmeric ground from sun-dried roots.",
  },
  {
    name: "Whole Green Cardamom",
    category: "Cooking Oils & Spices",
    store: "GreenBasket Dhaka Central",
    unit: "100 g",
    price: 320,
    discountPrice: null,
    stock: 0,
    isFeatured: false,
    image:
      "https://images.unsplash.com/photo-1596040033229-a9821ebd058d?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Fragrant whole cardamom pods for tea and biriyani.",
  },

  // Bakery & Snacks (3)
  {
    name: "Artisan Whole Wheat Bread",
    category: "Bakery & Snacks",
    store: "GreenBasket Dhaka Central",
    unit: "400 g",
    price: 85,
    discountPrice: null,
    stock: 20,
    isFeatured: false,
    image:
      "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Soft whole-wheat loaf baked fresh every morning.",
  },
  {
    name: "Roasted Salted Almonds",
    category: "Bakery & Snacks",
    store: "Fresh Valley Mart",
    unit: "250 g",
    price: 340,
    discountPrice: 295,
    stock: 15,
    isFeatured: false,
    image:
      "https://images.unsplash.com/photo-1508061253366-f7da158b6d46?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Crunchy roasted almonds lightly seasoned with sea salt.",
  },
  {
    name: "Butter Croissant Pack",
    category: "Bakery & Snacks",
    store: "GreenBasket Dhaka Central",
    unit: "4 pcs",
    price: 220,
    discountPrice: null,
    stock: 12,
    isFeatured: false,
    image:
      "https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Flaky golden croissants baked with real butter.",
  },
];

async function seedCatalogue(): Promise<void> {
  await connectDatabase();

  const adminUser = await UserModel.findOne({ role: "admin" });

  const storeMap = new Map<string, string>();
  for (const s of SEED_STORES) {
    const slug = toSlug(s.name);
    const saved = await StoreModel.findOneAndUpdate(
      { slug },
      {
        $setOnInsert: {
          name: s.name,
          slug,
          description: s.description,
          address: s.address,
          phone: s.phone,
          managerId: adminUser?._id ?? null,
          isActive: true,
        },
      },
      { upsert: true, returnDocument: "after" },
    );
    storeMap.set(s.name, String(saved._id));
  }

  const categoryMap = new Map<string, string>();
  for (const cat of SEED_CATEGORIES) {
    const slug = toSlug(cat.name);
    const saved = await CategoryModel.findOneAndUpdate(
      { slug },
      {
        $set: {
          name: cat.name,
          slug,
          image: cat.image,
          description: cat.description,
          isActive: true,
        },
      },
      { upsert: true, returnDocument: "after" },
    );
    categoryMap.set(cat.name, String(saved._id));
  }

  for (const item of SEED_PRODUCTS) {
    const categoryId = categoryMap.get(item.category);
    const storeId = storeMap.get(item.store);
    if (!categoryId || !storeId) continue;

    const slug = toSlug(item.name);
    await ProductModel.findOneAndUpdate(
      { slug },
      {
        $set: {
          name: item.name,
          slug,
          description: item.description,
          image: item.image,
          categoryId,
          storeId,
          unit: item.unit,
          price: item.price,
          discountPrice: item.discountPrice,
          stock: item.stock,
          isFeatured: item.isFeatured,
          isAvailable: item.stock > 0,
        },
      },
      { upsert: true, returnDocument: "after" },
    );
  }

  console.log(
    `[seed:catalogue] Seeded ${SEED_STORES.length} stores, ${SEED_CATEGORIES.length} categories, and ${SEED_PRODUCTS.length} products`,
  );
  await disconnectDatabase();
}

seedCatalogue().catch(async (err) => {
  console.error("[seed:catalogue] Failed:", err);
  await disconnectDatabase();
  process.exit(1);
});

import "dotenv/config";
import { connectDatabase, disconnectDatabase } from "../config/db";
import { CategoryModel } from "../models/Category.model";
import { ProductModel } from "../models/Product.model";
import { StoreModel } from "../models/Store.model";
import { UserModel } from "../models/User.model";
import { toSlug } from "../utils/slug";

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
  {
    name: "Red Vine Tomatoes",
    category: "Fresh Vegetables",
    unit: "1 kg",
    price: 90,
    discountPrice: 72,
    stock: 40,
    isFeatured: true,
    image:
      "https://images.unsplash.com/photo-1546470427-e26264be0b0d?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Juicy ripe red tomatoes ideal for curries and fresh salads.",
  },
  {
    name: "Organic Baby Spinach",
    category: "Fresh Vegetables",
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
    unit: "500 g",
    price: 55,
    discountPrice: null,
    stock: 35,
    isFeatured: false,
    image:
      "https://images.unsplash.com/photo-1598170845058-32b9d6a5da37?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Crunchy sweet carrots harvested from local farms.",
  },
  {
    name: "Sweet Honey Mangoes",
    category: "Seasonal Fruits",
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
    unit: "1 kg",
    price: 260,
    discountPrice: null,
    stock: 22,
    isFeatured: false,
    image:
      "https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Sweet and crunchy red apples for daily snacking.",
  },
  {
    name: "Farm Fresh Brown Eggs",
    category: "Dairy & Eggs",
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
    name: "Premium Miniket Rice",
    category: "Rice & Grains",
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
    unit: "1 kg",
    price: 140,
    discountPrice: null,
    stock: 40,
    isFeatured: false,
    image:
      "https://images.unsplash.com/photo-1515543904379-3d757afe72e4?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Cleaned and sorted red lentils that cook quickly.",
  },
  {
    name: "Cold-Pressed Mustard Oil",
    category: "Cooking Oils & Spices",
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
    name: "Artisan Whole Wheat Bread",
    category: "Bakery & Snacks",
    unit: "400 g",
    price: 85,
    discountPrice: null,
    stock: 20,
    isFeatured: false,
    image:
      "https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=800&h=600&q=80",
    description: "Soft whole-wheat loaf baked fresh every morning.",
  },
];

async function seedCatalogue(): Promise<void> {
  await connectDatabase();

  const adminUser = await UserModel.findOne({ role: "admin" });

  const store = await StoreModel.findOneAndUpdate(
    { slug: "greenbasket-dhaka-central" },
    {
      $setOnInsert: {
        name: "GreenBasket Dhaka Central",
        slug: "greenbasket-dhaka-central",
        description: "Neighborhood fresh produce and daily grocery hub.",
        address: "Dhanmondi 27, Dhaka",
        phone: "+8801700000001",
        managerId: adminUser?._id ?? null,
        isActive: true,
      },
    },
    { upsert: true, returnDocument: "after" },
  );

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
    if (!categoryId) continue;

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
          storeId: store._id,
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
    `[seed:catalogue] Seeded ${SEED_CATEGORIES.length} categories and ${SEED_PRODUCTS.length} products`,
  );
  await disconnectDatabase();
}

seedCatalogue().catch(async (err) => {
  console.error("[seed:catalogue] Failed:", err);
  await disconnectDatabase();
  process.exit(1);
});

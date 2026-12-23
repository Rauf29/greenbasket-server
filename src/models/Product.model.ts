import mongoose, { Document, Schema, Types } from "mongoose";

export interface IProduct extends Document {
  name: string;
  slug: string;
  description: string;
  image: string;
  categoryId: Types.ObjectId;
  storeId: Types.ObjectId;
  unit: string;
  price: number;
  discountPrice?: number | null;
  stock: number;
  isFeatured: boolean;
  isAvailable: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const productSchema = new Schema<IProduct>(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    image: { type: String, required: true, trim: true },
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", required: true, index: true },
    storeId: { type: Schema.Types.ObjectId, ref: "Store", required: true, index: true },
    unit: { type: String, required: true, trim: true, maxlength: 40 },
    price: { type: Number, required: true, min: 0 },
    discountPrice: {
      type: Number,
      default: null,
      min: 0,
    },
    stock: { type: Number, required: true, min: 0, default: 0 },
    isFeatured: { type: Boolean, default: false, index: true },
    isAvailable: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
);

productSchema.pre("validate", function () {
  if (
    this.discountPrice !== null &&
    this.discountPrice !== undefined &&
    this.discountPrice >= this.price
  ) {
    this.invalidate("discountPrice", "discountPrice must be strictly less than regular price");
  }
});

productSchema.index({ name: "text", description: "text", unit: "text" });
productSchema.index({ storeId: 1, categoryId: 1, isAvailable: 1 });

export const ProductModel =
  mongoose.models.Product || mongoose.model<IProduct>("Product", productSchema);

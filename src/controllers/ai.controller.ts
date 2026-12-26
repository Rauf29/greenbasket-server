import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { env } from "../config/env";
import "../models/Category.model";
import { ProductModel } from "../models/Product.model";
import "../models/Store.model";
import { AppError } from "../utils/AppError";

export const aiChatSchema = z.object({
  message: z.string().trim().min(1, "Please enter a question").max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(2000),
      }),
    )
    .max(12)
    .optional(),
});

interface CatalogueSummaryItem {
  name: string;
  unit: string;
  price: number;
  discountPrice?: number | null;
  stock: number;
  isAvailable: boolean;
  categoryId?: { name?: string } | null;
  storeId?: { name?: string } | null;
}

export async function askGroceryAssistant(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!env.GEMINI_API_KEY) {
      throw new AppError(
        "Gemini AI assistant is not configured on the server",
        503,
        "AI_NOT_CONFIGURED",
      );
    }

    const { message, history = [] } = req.body as z.infer<typeof aiChatSchema>;

    const products = (await ProductModel.find()
      .populate("categoryId", "name")
      .populate("storeId", "name")
      .limit(40)
      .lean()) as unknown as CatalogueSummaryItem[];

    const catalogueLines = products.map((p) => {
      const effective =
        typeof p.discountPrice === "number" && p.discountPrice > 0 && p.discountPrice < p.price
          ? `৳${p.discountPrice} (was ৳${p.price})`
          : `৳${p.price}`;
      const status = p.isAvailable && p.stock > 0 ? `In stock (${p.stock})` : "OUT OF STOCK";
      return `- ${p.name} | Category: ${p.categoryId?.name ?? "Grocery"} | Store: ${
        p.storeId?.name ?? "Partner Store"
      } | Unit: ${p.unit} | Price: ${effective} | ${status}`;
    });

    const systemInstruction = [
      "You are GreenBasket's friendly Grocery Shopping Assistant.",
      "Help customers with grocery questions, meal-based grocery lists, weekly shopping plans, product unit/quantity explanations, and product recommendations.",
      "Always prioritize suggesting real products from the GreenBasket catalogue below (mentioning exact name, unit, store, and ৳ price).",
      "If a requested item is OUT OF STOCK or not in the catalogue, clearly say so and recommend available in-stock alternatives from the catalogue.",
      "Keep answers concise, helpful, and formatted with clean bullet points.",
      "",
      "CURRENT GREENBASKET CATALOGUE:",
      ...catalogueLines,
    ].join("\n");

    const contents = [
      ...history.map((turn) => ({
        role: turn.role === "assistant" ? "model" : "user",
        parts: [{ text: turn.content }],
      })),
      {
        role: "user",
        parts: [{ text: message }],
      },
    ];

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(
      env.GEMINI_API_KEY,
    )}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig: {
          temperature: 0.5,
          maxOutputTokens: 700,
        },
      }),
    });

    if (response.status === 429) {
      throw new AppError(
        "AI assistant is temporarily busy due to rate limits. Please try again in a moment.",
        429,
        "AI_RATE_LIMITED",
      );
    }

    if (!response.ok) {
      throw new AppError("Failed to get a response from Gemini AI", 502, "AI_UPSTREAM_ERROR");
    }

    const json = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };

    const reply =
      json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ??
      "I could not generate a suggestion right now. Please try rephrasing your grocery question.";

    res.status(200).json({
      success: true,
      data: { reply },
    });
  } catch (err) {
    next(err);
  }
}

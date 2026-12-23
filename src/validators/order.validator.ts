import { z } from "zod";
import { PAYMENT_METHODS } from "../models/Order.model";

export const checkoutSchema = z.object({
  deliveryAddress: z.object({
    name: z.string().trim().min(2, "Customer name is required").max(120),
    phone: z.string().trim().min(6, "Valid contact number is required").max(30),
    address: z.string().trim().min(5, "Delivery address is required").max(300),
  }),
  paymentMethod: z.enum(PAYMENT_METHODS),
});

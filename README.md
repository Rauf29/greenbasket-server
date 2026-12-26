# GreenBasket — Server API (Smart Grocery Marketplace & Delivery System)

## Project Purpose
RESTful backend API for **GreenBasket**, an online grocery marketplace and delivery platform built with Node.js, Express, TypeScript, and MongoDB using an MVC + Service Layer architecture. It powers Better Auth authentication, role-based access control (`admin`, `store_manager`, `customer`), catalogue search/filtering/pagination, multi-store cart & checkout splitting, atomic inventory reservation, Stripe Test Mode & Cash on Delivery payments, refund workflows, MongoDB aggregation analytics, Cloudinary image uploads, Admin–Manager messaging, and Google Gemini AI shopping assistance.

## Live URL
- **API Base URL:** `<Add your deployed backend URL here>`
- **Health Check:** `<Add your deployed backend URL>/health`
- **Readiness Check:** `<Add your deployed backend URL>/ready`

## Key Features
- **Authentication & RBAC:** Better Auth with MongoDB adapter, Google OAuth, password policy validation, role guards (`admin`, `store_manager`, `customer`), inactive manager blocking, and a one-time admin seed script.
- **Catalogue, Categories & Search:** Category CRUD (Admin + Store Manager creation), product listing with regex search, category/price/stock/discount filters, sorting, and pagination.
- **Cart & Multi-Store Checkout:** Live database price calculation, automatic per-store order splitting, atomic stock reservation, and stock restoration on cancellation.
- **Payments & Refunds:** Cash on Delivery and Stripe Checkout Test Mode (`/confirm-session`, `/cancel-session`, `/fail-session`), plus customer cancellation refund requests with Admin approve/reject & Stripe refund execution.
- **Order Tracking & Messaging:** Order `statusHistory` timestamps at every transition, Admin All Orders monitoring, and internal Admin ↔ Store Manager messaging with unread counts.
- **Analytics, Media & AI:** MongoDB aggregation pipelines for Admin/Manager/Customer dashboards, Cloudinary direct image upload (`/api/upload/image` & store product uploads with rate limiting), and a rate-limited Google Gemini AI assistant grounded in the live catalogue.

## Local Setup & Scripts
1. Copy `.env.example` to `.env` and fill in `MONGODB_URI`, `BETTER_AUTH_SECRET`, `STRIPE_SECRET_KEY`, `GEMINI_API_KEY`, `CLOUDINARY_*`, and `GOOGLE_CLIENT_*`.
2. Install dependencies: `npm install`
3. Seed initial data (optional): `npm run seed:admin` and `npm run seed:catalogue`
4. Run development server: `npm run dev` (defaults to `PORT=5050`)
5. Verify: `npm run typecheck && npm run lint && npm test && npm run build`

## npm Packages Used
- **Core & Security:** `express`, `cors`, `helmet`, `dotenv`, `zod`
- **Database & Auth:** `mongoose`, `better-auth`
- **Payments & Media:** `stripe`, `cloudinary`, `multer`
- **Tooling & Testing:** `typescript`, `tsx`, `vitest`, `supertest`, `eslint`, `prettier`

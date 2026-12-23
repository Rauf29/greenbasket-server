# GreenBasket — Server API (Smart Grocery Marketplace & Delivery System)

## Project Purpose
RESTful backend API for GreenBasket built with Express, TypeScript, and MongoDB using an MVC + Service Layer architecture. Handles authentication, role-based access control, catalogue search/filtering/pagination, cart management, multi-store order splitting, atomic inventory reservation, Stripe & COD payments, MongoDB aggregation analytics, Cloudinary image uploads, and Google Gemini AI shopping assistance.

## Live URL
- **API Base URL:** `<Add your deployed backend URL here>`
- **Health Check:** `<Add your deployed backend URL>/health`

## Key Features
- **Authentication & RBAC:** Better Auth with MongoDB adapter, Google OAuth, role guards (`admin`, `store_manager`, `customer`), inactive manager blocking, and one-time admin seed script.
- **Catalogue & Search:** Category CRUD, product listing with regex search, category/price/stock/discount filters, sorting, and pagination.
- **Cart & Multi-Store Checkout:** Live DB price calculation, per-store order splitting, atomic stock reservation & cancellation rollback.
- **Payments:** Cash on Delivery and Stripe Checkout Test Mode (`/confirm-session`, `/cancel-session`, `/fail-session`).
- **Analytics & AI:** MongoDB aggregation pipelines for Admin, Store Manager, and Customer dashboards, plus Gemini AI assistant grounded in the live product catalogue.

## npm Packages Used
- `express`, `cors`, `helmet`, `dotenv`, `zod`
- `mongoose`, `better-auth`
- `stripe`, `cloudinary`, `multer`
- `typescript`, `tsx`, `vitest`, `supertest`, `eslint`, `prettier`

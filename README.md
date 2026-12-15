# HardwareHub — Hardware Shop Billing & Inventory Management System

HardwareHub is a full-stack MERN billing and inventory management application built for an Indian hardware shop with two simultaneous billing counters. It replaces handwritten billing and manual stock ledgers with transaction-safe digital billing, sequential GST invoices, atomic inventory management, and real-time sales reporting.

> **Security Notice (Prototype):** Authentication is intentionally excluded from this prototype so counter staff can open directly into the billing dashboard. A public, unauthenticated deployment must only be used with demonstration data.

---

## Tech Stack

- **Frontend:** React.js (Vite, JavaScript), Tailwind CSS, Lucide React, React Router DOM, Axios, Recharts, Sonner
- **Backend:** Node.js, Express.js, Mongoose, MongoDB Atlas
- **Testing:** Vitest, Supertest, `mongodb-memory-server` (Replica Set for multi-document transactions)
- **Deployment:** Separate Vercel deployments for `frontend` and `backend`

---

## Monorepo Structure

```text
├── backend/
│   ├── api/index.js                 # Vercel serverless entry point
│   ├── src/
│   │   ├── config/db.js             # Cached MongoDB connection & index/counter init
│   │   ├── controllers/             # Product, Bill, Report controllers
│   │   ├── middleware/errorHandler.js
│   │   ├── models/                  # Product, Bill, BillCounter (mapped to bills)
│   │   ├── routes/
│   │   ├── scripts/seed.js          # ~27 realistic hardware products + sample bills
│   │   ├── services/billingService.js
│   │   ├── utils/                   # Integer paise math, errors, IST timezone helpers
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/integration.test.js    # Backend integration test suite
│   ├── .env.example
│   └── vercel.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── bills/               # BillDetailsModal, PrintableReceipt
│   │   │   ├── layout/              # AppLayout (dark navy sidebar + header)
│   │   │   └── ui/                  # Reusable UI primitives
│   │   ├── lib/                     # Axios client, INR/IST/stock formatters
│   │   ├── pages/                   # BillingPage (/), ProductsPage (/products), BillsPage (/bills)
│   │   ├── App.jsx
│   │   ├── index.css                # Tailwind + @media print receipt styles
│   │   └── main.jsx
│   ├── .env.example
│   └── vercel.json
└── README.md
```

---

## Database Architecture (2 Collections)

HardwareHub strictly uses **two physical MongoDB collections**:

1. **`products`**:
   - Stores `name`, `unit`, `sellingPrice` (GST-exclusive), `currentStock`, `createdAt`, `updatedAt`.
2. **`bills`**:
   - Stores bill documents (`docType: "BILL"`) with `billNumber` (`BILL-000001`), `requestId`, `customerName`, embedded `items[]` (with `productId`, historical `productName`, `unit`, `sellingPrice`, `quantity`, `lineTotal`), `subtotal`, `gstRate` (18), `gstAmount`, `grandTotal`, `status` (`COMPLETED` | `RETURNED`), `returnedAt`, `createdAt`, `updatedAt`.
   - Also stores a single counter document (`_id: "bill_counter"`, `docType: "COUNTER"`, `seq: N`) via a separate `BillCounter` Mongoose model mapped to `bills`.
   - Partial unique indexes (`partialFilterExpression: { docType: "BILL" }`) enforce uniqueness on `billNumber` and `requestId` without colliding with the counter document.
   - All queries, counts, and aggregation pipelines filter `docType: "BILL"` so the counter document is never exposed as a bill.

---

## Transaction-Safe Billing & Returns

- **Idempotency:** The frontend generates a UUID `requestId` per bill draft and reuses it on uncertain network retries. The backend checks `requestId` and handles concurrent duplicate key conflicts gracefully.
- **Multi-Document Transactions:** `POST /api/bills` runs inside a MongoDB transaction (`snapshot` read concern, `majority` write concern) with automatic retries on transient transaction errors (`TransientTransactionError` / `WriteConflict`).
- **Server-Authoritative Pricing & Totals:** The server fetches latest product prices from MongoDB and computes line totals, 18% GST, and grand total using integer paise arithmetic (`Math.round(price * 100)`).
- **Atomic Conditional Stock Deduction:** Each item is deducted with `{ _id, currentStock: { $gte: quantity } }` and `$inc: { currentStock: -quantity }`. If any item lacks stock, the entire transaction aborts—no stock changes and no bill number is consumed.
- **Atomic Returns:** `PATCH /api/bills/:id/return` conditionally transitions `status` from `COMPLETED` to `RETURNED` inside a transaction and atomically restores every item's `currentStock`. Duplicate return requests return `409 Conflict`.

---

## Local Setup

### 1. Backend

```bash
cd backend
cp .env.example .env
# Edit .env with your MongoDB Atlas URI (must support replica set transactions)
npm install
npm run seed      # Optional: seeds ~27 hardware products + 4 sample bills
npm run dev       # Starts API on http://localhost:5000
```

### 2. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev       # Starts Vite dev server on http://localhost:5173
```

### 3. Run Backend Integration Tests

```bash
cd backend
npm test
```

---

## API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Health check |
| `GET` | `/api/products` | List products (`search`, `stockStatus`, `page`, `limit`) + inventory summary |
| `POST` | `/api/products` | Create product (`name`, `unit`, `sellingPrice`, `currentStock`) |
| `PATCH` | `/api/products/:id` | Update product (`name`, `sellingPrice`, `unit`) or atomic restock (`restockQuantity`) |
| `GET` | `/api/bills` | List bills newest first (`search`, `status`, `startDate`, `endDate`, `page`, `limit`) |
| `POST` | `/api/bills` | Create bill transactionally (`requestId`, `customerName`, `items`) |
| `GET` | `/api/bills/:id` | Get single bill details |
| `PATCH` | `/api/bills/:id/return` | Return a completed bill and restore stock transactionally |
| `GET` | `/api/reports` | Aggregation reports (`summary`, `salesOverview`, `bestSellers`) in `Asia/Kolkata` |

---

## Deployment on Vercel

1. **Backend Project:**
   - Root Directory: `backend`
   - Environment Variables:
     - `MONGODB_URI`: MongoDB Atlas connection string
     - `FRONTEND_URL`: Deployed frontend URL (e.g. `https://hardwarehub.vercel.app`)
     - `NODE_ENV`: `production`
2. **Frontend Project:**
   - Root Directory: `frontend`
   - Build Command: `npm run build`
   - Output Directory: `dist`
   - Environment Variables:
     - `VITE_API_URL`: Deployed backend URL + `/api` (e.g. `https://hardwarehub-api.vercel.app/api`)

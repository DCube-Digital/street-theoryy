# STREET.THEORYY — Phase 1 & Phase 2

Men's contemporary clothing e-commerce web application built with React, Vite, Tailwind CSS, and Firebase.

## Tech Stack

- **Frontend:** React 19, Vite, JavaScript, Tailwind CSS v4, React Router DOM, Lucide React
- **Backend / Cloud:** Firebase Authentication (Google + Email/Password), Cloud Firestore, Firebase Storage

## Project Structure

```text
street-theoryy/
├── .env.example
├── firebase.json
├── firestore.rules
├── storage.rules
├── index.html
├── package.json
├── vite.config.js
└── src/
    ├── assets/
    ├── components/
    │   ├── auth/
    │   │   └── GoogleAuthButton.jsx
    │   └── common/
    │       ├── BrandWordmark.jsx
    │       ├── FirebaseConfigNotice.jsx
    │       ├── Header.jsx
    │       └── LoadingScreen.jsx
    ├── config/
    │   └── firebase.js
    ├── context/
    │   └── AuthContext.jsx
    ├── hooks/
    │   └── useDocumentTitle.js
    ├── pages/
    │   ├── admin/
    │   │   ├── AdminDashboard.jsx
    │   │   └── AdminLogin.jsx
    │   └── customer/
    │       ├── CustomerSectionPlaceholder.jsx
    │       ├── Home.jsx
    │       └── Login.jsx
    ├── routes/
    │   ├── AdminRoute.jsx
    │   └── ProtectedRoute.jsx
    ├── services/
    │   ├── authService.js
    │   └── userService.js
    ├── utils/
    │   ├── customerId.js
    │   ├── firebaseErrors.js
    │   └── roles.js
    ├── App.jsx
    ├── index.css
    └── main.jsx
```

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your Firebase Web App values:
   ```bash
   cp .env.example .env
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```

## Firebase Console Setup (Manual Steps)

1. **Create Firebase Project:**
   - Open [Firebase Console](https://console.firebase.google.com/) and create project `street-theoryy`.
   - Register a **Web App** in Project Settings and copy the config values into `.env`.
2. **Authentication Providers:**
   - Go to **Authentication -> Sign-in method**.
   - Enable **Google** (for Customer login).
   - Enable **Email/Password** (for Admin login; keep public registration disabled in app UI).
   - Verify `localhost` is listed under **Authentication -> Settings -> Authorized domains**.
3. **Cloud Firestore:**
   - Create a **Cloud Firestore** database (Standard edition / production mode).
4. **Initialize Sequential Counters (REQUIRED BEFORE FIRST ORDER):**
   - Go to **Firestore Database -> Data tab**.
   - Click **"+ Start collection"** → Collection ID: `counters` → Click **"Next"**.
   - Create document `orders`:
     - Document ID: `orders`
     - Add field: `count` (number) = `0`
     - Add field: `updatedAt` (timestamp) = (click "Set to current time")
     - Click **"Save"**
   - In the `counters` collection, click **"+ Add document"**:
     - Document ID: `customers`
     - Add field: `count` (number) = `0`
     - Add field: `updatedAt` (timestamp) = (click "Set to current time")
     - Click **"Save"**
   - **Alternative**: Run initialization script: `node scripts/initCounters.js` (requires `npm install dotenv`)
5. **Firebase Storage:**
   - Enable **Firebase Storage** and create folders/prefixes `products/` and `categories/` when uploading assets in Phase 3.
6. **Provision an Admin Account (Trusted Process Only):**
   - Create the admin user under **Authentication -> Users** (Email/Password) and copy its **User UID**.
   - Either:
     - **Option A (Console / Spark Plan friendly):** In Firestore, create document `admins/<ADMIN_UID>` with `{ uid: "<ADMIN_UID>", email: "<ADMIN_EMAIL>", role: "admin", isActive: true, createdAt: <Timestamp> }`. (`firestore.rules` blocks all client writes to `admins/*`.)
     - **Option B (Recommended for production):** Set Firebase Auth Custom Claims `{ admin: true, role: "admin" }` from a trusted server/Admin SDK script (never store service-account keys in frontend code).

## Deploying Security Rules

```bash
npx -y firebase-tools@latest login
npx -y firebase-tools@latest use <YOUR_FIREBASE_PROJECT_ID>
npx -y firebase-tools@latest deploy --only firestore:rules,storage
```

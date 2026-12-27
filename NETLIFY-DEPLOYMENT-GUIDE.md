# 🚀 Netlify Deployment Guide - Street Theory

## ✅ Pre-Deployment Checklist

### 1. Build Configuration Files

#### Create `netlify.toml`
Configuration file for Netlify build settings.

#### Create `_redirects` 
Handle client-side routing.

#### Update `.gitignore`
Ensure sensitive files are not committed.

---

## 📋 Step-by-Step Deployment Process

### Step 1: Prepare Build Configuration

Create `netlify.toml` in project root with these settings.

### Step 2: Create Redirects File

Create `public/_redirects` for SPA routing.

### Step 3: Environment Variables

Set up environment variables in Netlify dashboard.

### Step 4: Firebase Configuration

Ensure Firebase is configured for production domain.

### Step 5: Build and Deploy

Build locally first, then deploy to Netlify.

---

## 🔧 Configuration Files Needed

### File 1: `netlify.toml`

```toml
[build]
  command = "npm run build"
  publish = "dist"
  
[build.environment]
  NODE_VERSION = "18"

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```

### File 2: `public/_redirects`

```
/*  /index.html  200
```

### File 3: `.gitignore` (verify)

```
# Dependencies
node_modules/
.pnp
.pnp.js

# Production
dist/
build/

# Environment variables
.env
.env.local
.env.production.local
.env.development.local
.env.test.local

# IDE
.vscode/
.idea/

# OS
.DS_Store
Thumbs.db

# Logs
npm-debug.log*
yarn-debug.log*
yarn-error.log*
pnpm-debug.log*
lerna-debug.log*

# Testing
coverage/

# Misc
*.log
.cache
```

---

## 🔐 Environment Variables for Netlify

### Required Variables

Add these in Netlify Dashboard → Site Settings → Environment Variables:

```
VITE_FIREBASE_API_KEY="AIzaSyD7liHn9miKY7EqKMfocFSpIeQDAlAulUQ"
VITE_FIREBASE_AUTH_DOMAIN="streettheoryy-01.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="streettheoryy-01"
VITE_FIREBASE_STORAGE_BUCKET="streettheoryy-01.firebasestorage.app"
VITE_FIREBASE_MESSAGING_SENDER_ID="314098545777"
VITE_FIREBASE_APP_ID="1:314098545777:web:83c3494f81ffb1617a57d0"

VITE_WHATSAPP_ADMIN_PHONE="918248134357"

VITE_CLOUDINARY_CLOUD_NAME="streettheoryy"
VITE_CLOUDINARY_UPLOAD_PRESET="streettheory_unsigned"

VITE_DELIVERY_CHARGE_INR=0
VITE_FREE_SHIPPING_THRESHOLD_INR=0
```

---

## 🔥 Firebase Configuration for Production

### Step 1: Add Netlify Domain to Firebase

1. Go to Firebase Console: https://console.firebase.google.com/
2. Select project: `streettheoryy-01`
3. Go to **Authentication** → **Settings** → **Authorized domains**
4. Click **Add domain**
5. Add your Netlify domain: `your-site-name.netlify.app`
6. Click **Add**

### Step 2: Update Firestore Rules to Production

Replace permissive rules with secure ones:

```bash
Copy-Item firestore.rules.v2 firestore.rules -Force
npx firebase-tools deploy --only firestore:rules
```

---

## 🏗️ Build Steps

### Step 1: Test Build Locally

```bash
# Clean install dependencies
npm ci

# Run build
npm run build

# Test production build locally
npm run preview
```

### Step 2: Verify Build Output

Check `dist/` folder contains:
- ✅ `index.html`
- ✅ `assets/` folder with JS and CSS
- ✅ All static files

### Step 3: Check Build Size

```bash
# Check build size
Get-ChildItem -Path dist -Recurse | Measure-Object -Property Length -Sum
```

Should be under 50MB for free Netlify tier.

---

## 📦 Netlify Deployment Options

### Option A: Deploy via Netlify CLI

```bash
# Install Netlify CLI globally
npm install -g netlify-cli

# Login to Netlify
netlify login

# Initialize site
netlify init

# Deploy
netlify deploy --prod
```

### Option B: Deploy via Git (Recommended)

1. Push code to GitHub/GitLab
2. Connect repository to Netlify
3. Configure build settings
4. Deploy automatically on push

### Option C: Manual Deploy (Drag & Drop)

1. Build locally: `npm run build`
2. Go to Netlify Dashboard
3. Drag `dist/` folder to deploy zone
4. Site deploys instantly

---

## ⚙️ Netlify Build Settings

If deploying via Git integration:

**Build command**: `npm run build`  
**Publish directory**: `dist`  
**Node version**: `18`

---

## 🔒 Security Checklist

### Before Going Live

- [ ] **Firestore Rules**: Switch from permissive to secure rules
- [ ] **Environment Variables**: All set in Netlify
- [ ] **API Keys**: Verified and working
- [ ] **Firebase Domain**: Netlify domain added to authorized domains
- [ ] **.gitignore**: `.env` file not in git
- [ ] **Admin Access**: Create admin user in Firestore
- [ ] **Test Auth**: Google login works on production

---

## 🧪 Testing After Deployment

### Test Checklist

1. **Homepage**
   - [ ] Loads correctly
   - [ ] Navigation works
   - [ ] Images load
   - [ ] No console errors

2. **Authentication**
   - [ ] Google login works
   - [ ] User profile loads
   - [ ] Logout works

3. **Shopping Flow**
   - [ ] Can browse products
   - [ ] Can add to cart
   - [ ] Cart persists
   - [ ] Can update quantities

4. **Checkout**
   - [ ] Saved address loads
   - [ ] Can edit address
   - [ ] Order creation works
   - [ ] WhatsApp opens correctly

5. **Admin Panel**
   - [ ] Admin can login
   - [ ] Can view orders
   - [ ] Can update order status
   - [ ] Can manage products

---

## 🌐 Custom Domain (Optional)

### Add Custom Domain

1. Go to Netlify Dashboard
2. Site Settings → Domain Management
3. Click **Add custom domain**
4. Enter your domain: `streettheory.com`
5. Follow DNS configuration steps
6. Add domain to Firebase authorized domains

---

## 📊 Performance Optimization

### Before Deployment

```bash
# Analyze bundle size
npm run build -- --mode=production

# Check for large dependencies
npx vite-bundle-visualizer
```

### Netlify Optimizations

Enable in Netlify Dashboard:
- ✅ Asset optimization
- ✅ Image optimization
- ✅ Compression
- ✅ HTTP/2 Server Push

---

## 🐛 Common Issues & Fixes

### Issue 1: Build Fails

**Error**: `Module not found`

**Fix**:
```bash
# Clean install
rm -rf node_modules package-lock.json
npm install
npm run build
```

### Issue 2: Routes Don't Work

**Error**: 404 on page refresh

**Fix**: Ensure `_redirects` file exists in `public/` folder

### Issue 3: Environment Variables Not Working

**Error**: Firebase not configured

**Fix**: 
- Check all VITE_ prefixed variables are set in Netlify
- Redeploy after adding variables

### Issue 4: Google Login Fails

**Error**: Unauthorized domain

**Fix**: Add Netlify domain to Firebase authorized domains

---

## 📝 Deployment Checklist

### Pre-Deployment
- [ ] All features tested locally
- [ ] Build succeeds without errors
- [ ] Environment variables documented
- [ ] `.gitignore` configured
- [ ] `netlify.toml` created
- [ ] `_redirects` file created
- [ ] Git repository clean

### During Deployment
- [ ] Repository pushed to Git
- [ ] Netlify site created
- [ ] Build settings configured
- [ ] Environment variables added
- [ ] Deploy triggered

### Post-Deployment
- [ ] Site loads correctly
- [ ] All pages accessible
- [ ] Authentication works
- [ ] Firebase connection works
- [ ] WhatsApp integration works
- [ ] SSL certificate active
- [ ] Custom domain configured (if applicable)

---

## 🚀 Quick Deploy Steps

### Fastest Way to Deploy

1. **Create files**:
```bash
# Run the setup script (will create in next step)
```

2. **Build locally**:
```bash
npm run build
```

3. **Deploy to Netlify**:
   - Go to: https://app.netlify.com/drop
   - Drag `dist/` folder
   - Done!

4. **Configure**:
   - Add environment variables
   - Add domain to Firebase
   - Test site

---

## 📞 Support

### If Something Goes Wrong

1. **Check Build Logs**: Netlify Dashboard → Deploys → Build log
2. **Check Browser Console**: F12 → Console tab
3. **Check Firestore Rules**: Firebase Console → Firestore → Rules
4. **Check Environment Variables**: Netlify → Site Settings → Environment

---

## ✅ Final Checklist Before Going Live

- [ ] ✅ All features working locally
- [ ] ✅ Production build tested
- [ ] ✅ Environment variables ready
- [ ] ✅ Firebase configured for production
- [ ] ✅ Secure Firestore rules deployed
- [ ] ✅ Admin user created
- [ ] ✅ Payment method configured (WhatsApp)
- [ ] ✅ Domain ready (if custom)
- [ ] ✅ SSL certificate (automatic on Netlify)
- [ ] ✅ Backup of current working state

---

**Next Step**: Run the automated setup script to create all necessary files!


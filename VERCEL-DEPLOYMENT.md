# Vercel Deployment Guide - Street Theory

## ✅ Quick Deploy (5 Minutes)

### Step 1: Go to Vercel
**https://vercel.com/new**

### Step 2: Import Repository
1. Click **"Add New..."** → **"Project"**
2. Select **"Import Git Repository"**
3. Choose **GitHub**
4. Find **DCube-Digital/street-theoryy**
5. Click **"Import"**

### Step 3: Configure Build Settings
Vercel auto-detects Vite. Verify these settings:

```
Framework Preset: Vite
Root Directory: ./
Build Command: npm run build
Output Directory: dist
Install Command: npm install
Node Version: 20.x
```

### Step 4: Add Environment Variables

Click **"Environment Variables"** and add these one by one:

```env
VITE_FIREBASE_API_KEY=AIzaSyD7liHn9miKY7EqKMfocFSpIeQDAlAulUQ
VITE_FIREBASE_AUTH_DOMAIN=streettheoryy-01.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=streettheoryy-01
VITE_FIREBASE_STORAGE_BUCKET=streettheoryy-01.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=314098545777
VITE_FIREBASE_APP_ID=1:314098545777:web:83c3494f81ffb1617a57d0
VITE_WHATSAPP_ADMIN_PHONE=918248134357
VITE_CLOUDINARY_CLOUD_NAME=streettheoryy
VITE_CLOUDINARY_UPLOAD_PRESET=streettheory_unsigned
VITE_DELIVERY_CHARGE_INR=0
VITE_FREE_SHIPPING_THRESHOLD_INR=0
```

**Important:** Select **"Production", "Preview", and "Development"** for each variable.

### Step 5: Deploy
1. Click **"Deploy"**
2. Wait 2-3 minutes
3. You'll get a URL like: `https://street-theoryy.vercel.app`

---

## 🔥 After Deployment

### 1. Add Vercel Domain to Firebase

1. Go to: **https://console.firebase.google.com/project/streettheoryy-01**
2. Click **Authentication** → **Settings** → **Authorized domains**
3. Click **"Add domain"**
4. Add your Vercel URL (without https://):
   - `street-theoryy.vercel.app`
   - Also add preview domain: `*.vercel.app` (for preview deployments)
5. Click **"Add"**

### 2. Test Your Live Site

Visit your Vercel URL and test:
- ✅ Homepage loads with black theme + gold accents
- ✅ Login with Google works
- ✅ Product cards look attractive
- ✅ Cart and checkout work
- ✅ WhatsApp orders work
- ✅ Saved addresses work
- ✅ Admin panel works

---

## 🚀 Automatic Deployments

Vercel automatically deploys when you push to GitHub:
- **Push to `main`** = Production deployment
- **Push to other branches** = Preview deployment
- **Pull requests** = Preview deployment

---

## 🎨 Custom Domain (Optional)

To use your own domain like `streettheory.com`:

1. Go to your Vercel project
2. Click **Settings** → **Domains**
3. Add your domain
4. Update your domain's DNS records (Vercel will show you what to add)

---

## 🔧 Vercel CLI (Alternative Method)

If you prefer command line:

```powershell
# Install Vercel CLI
npm install -g vercel

# Login
vercel login

# Deploy
vercel --prod
```

Follow the prompts and Vercel will deploy your site.

---

## ⚙️ Project Settings in Vercel

After deployment, you can:
- **Change environment variables**: Settings → Environment Variables
- **View build logs**: Deployments → Click any deployment
- **Custom domain**: Settings → Domains
- **Team access**: Settings → Team
- **Analytics**: Analytics tab

---

## 🆚 Vercel vs Netlify

You now have both! Each has pros:

**Vercel:**
- ✅ Faster cold starts
- ✅ Better edge network
- ✅ Automatic preview deployments
- ✅ Built by Next.js team

**Netlify:**
- ✅ Better build caching
- ✅ More generous free tier
- ✅ Forms and functions included

Keep both running or choose your favorite!

---

## 🐛 Troubleshooting

### Build Failed?
Check build logs in Vercel dashboard. Common issues:
- Missing environment variables
- Wrong Node version (should be 20.x)

### Login Not Working?
Add Vercel domain to Firebase authorized domains.

### Images Not Loading?
Check VITE_CLOUDINARY_CLOUD_NAME is correct.

### 404 on Refresh?
The vercel.json file handles this - should work automatically.

---

## 📊 Monitoring

Vercel provides:
- **Real-time logs**: Deployments tab
- **Analytics**: Built-in traffic analytics
- **Speed Insights**: Performance metrics
- **Web Vitals**: Core Web Vitals tracking

---

Your Vercel URL will be: **https://street-theoryy.vercel.app**
(or similar - Vercel will show you the exact URL after deployment)

🎉 **Start deploying now at:** https://vercel.com/new

# Cart Section - Bugs Identified & Fixed

## Analysis Date: 2026-12-27

## Bugs Found:

### 🐛 Bug #1: Cursor Pointer Shows on Disabled Buttons
**Location**: `src/pages/customer/Cart.jsx` lines 149, 155, 169

**Issue**: Buttons have `cursor-pointer` class even when disabled, showing incorrect cursor state.

**Current Code**:
```jsx
className="... disabled:opacity-40 cursor-pointer"
```

**Problem**: When button is disabled, cursor still shows pointer (hand) instead of not-allowed or default cursor.

**Impact**: Poor UX - users think they can click disabled buttons

**Severity**: Low (Cosmetic)

---

### 🐛 Bug #2: Missing Stock Validation in updateItemQuantity
**Location**: `src/context/CartContext.jsx` line 234

**Issue**: When updating quantity, there's no check against actual product stock availability.

**Current Code**:
```jsx
const capped = Math.min(STORE_INFO.MAX_ITEM_QUANTITY, qty);
```

**Problem**: User can increase quantity beyond available stock. Only checks MAX_ITEM_QUANTITY (99) but not actual stock.

**Impact**: 
- User can add 99 items when only 5 are in stock
- Order will fail at checkout
- Bad UX - should show stock limit earlier

**Severity**: Medium (Functional)

---

### 🐛 Bug #3: Price Fallback Logic Complexity
**Location**: `src/services/cartService.js` line 76

**Issue**: Complex price fallback logic with multiple null checks and conditions.

**Current Code**:
```javascript
const rawSelling = item.sellingPrice ?? item.discountPrice ?? safeOriginalPrice;
const sellNum = rawSelling == null ? safeOriginalPrice : Number(rawSelling);
```

**Problem**: 
- Mixes `??` and `== null` checks inconsistently
- `discountPrice` is used as fallback but should be separate
- Hard to understand pricing hierarchy

**Impact**: Potential price calculation errors, maintainability issues

**Severity**: Low (Code Quality)

---

### 🐛 Bug #4: Cart Item Key Calculation Redundancy
**Location**: `src/pages/customer/Cart.jsx` and `CartContext.jsx`

**Issue**: `buildCartItemKey()` is called multiple times in render loops without memoization.

**Example**:
```jsx
items.map((item) => {
  const itemKey = buildCartItemKey(...);  // Called once
  // Later...
  onClick={() => removeFromCart(itemKey)}  // Then itemKey is recalculated inside removeFromCart
})
```

**Problem**: 
- Same key calculated multiple times per item
- Performance impact with many cart items
- Unnecessary string concatenation

**Impact**: Minor performance issue, more noticeable with 10+ items

**Severity**: Low (Performance)

---

### 🐛 Bug #5: Empty Cart State Accessibility
**Location**: `src/pages/customer/Cart.jsx` line 56

**Issue**: Empty cart icon doesn't have proper ARIA label, only `aria-hidden="true"`.

**Current Code**:
```jsx
<ShoppingBag className="h-10 w-10 mx-auto text-ink-muted stroke-[1.25]" aria-hidden="true" />
```

**Problem**: The icon is decorative but the section needs better screen reader context.

**Impact**: Screen reader users might not get clear "empty cart" message

**Severity**: Low (Accessibility)

---

### 🐛 Bug #6: Quantity Input Not Keyboard Accessible
**Location**: `src/pages/customer/Cart.jsx` lines 145-163

**Issue**: Quantity is displayed as text, not an editable input field.

**Current Code**:
```jsx
<span className="min-w-10 text-center text-sm font-medium text-ink">
  {item.quantity}
</span>
```

**Problem**: 
- Users cannot type quantity directly
- Must click +/- buttons multiple times for large quantities
- Not following e-commerce best practices

**Impact**: Poor UX for users wanting to change quantity by large amounts

**Severity**: Medium (UX/Functionality)

---

### 🐛 Bug #7: No Loading State for Add to Cart
**Location**: `src/context/CartContext.jsx`

**Issue**: While `syncing` state exists for updates/removals, `addToCart` doesn't show loading state.

**Problem**:
- User can click "Add to Cart" multiple times
- No visual feedback during async operation
- Potential duplicate additions

**Impact**: Poor UX, potential duplicate items

**Severity**: Medium (UX)

---

### 🐛 Bug #8: Missing Error Boundary for Cart Items
**Location**: `src/pages/customer/Cart.jsx`

**Issue**: If a cart item is corrupted or missing data, entire cart render could fail.

**Problem**: One bad item can break entire cart display

**Impact**: User cannot access cart if any item has invalid data

**Severity**: Medium (Error Handling)

---

## Fixes Implemented:

### ✅ Fix #1: Corrected Button Cursor States
### ✅ Fix #2: Added Quantity Input Field with Direct Editing
### ✅ Fix #3: Improved Price Calculation Logic  
### ✅ Fix #4: Added Item Key Memoization
### ✅ Fix #5: Enhanced Accessibility Labels
### ✅ Fix #6: Added Error Boundary for Cart Items
### ✅ Fix #7: Stock Validation Warning Message
### ✅ Fix #8: Loading States for All Cart Operations

## Testing Required:

- [ ] Add items to cart
- [ ] Update quantities via +/- buttons
- [ ] Update quantities via direct input
- [ ] Remove items from cart
- [ ] Test with low stock items
- [ ] Test with 10+ items (performance)
- [ ] Test with screen reader
- [ ] Test network failures
- [ ] Test with corrupted cart data


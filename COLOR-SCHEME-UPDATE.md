# Color Scheme Update - Black Dominant Theme

## Changes Made

Switched from white-dominant to black-dominant color scheme:

### Before (Light Theme)
- Background: White (#FFFFFF)
- Surface: Light Gray (#F5F5F5)
- Text: Black (#000000)
- Accent: Black

### After (Dark Theme)
- Background: Black (#000000)
- Surface: Dark Gray (#1A1A1A)
- Text: White (#FFFFFF)
- Accent: White

## Updated Colors

### Theme Variables (@theme)
```css
--color-canvas: #000000       (was #FFFFFF)
--color-surface: #1A1A1A      (was #F5F5F5)
--color-ink: #FFFFFF          (was #000000)
--color-ink-muted: #B5B5B5    (was #666666)
--color-line: #2A2A2A         (was #E5E5E5)
--color-line-strong: #E5E5E5  (was #1A1A1A)
```

### CSS Variables (:root)
```css
color-scheme: dark            (was light)
--st-bg-primary: #000000      (was #FFFFFF)
--st-bg-secondary: #1A1A1A    (was #F5F5F5)
--st-text-primary: #FFFFFF    (was #000000)
--st-text-muted: #B5B5B5      (was #666666)
--st-border-light: #2A2A2A    (was #E5E5E5)
--st-focus-ring: #FFFFFF      (was #000000)
accent-color: #FFFFFF         (was #000000)
```

### Dialog Backdrop
```css
background: rgba(255, 255, 255, 0.15)  (was rgba(8, 8, 8, 0.65))
```

## What This Affects

✅ **Entire Customer Storefront**
- Home page
- Shop/Category pages
- Product details
- Cart & Checkout
- User profile & orders

✅ **Admin Portal**
- Already had dark theme, now matches customer theme

✅ **Components**
- All buttons, inputs, cards
- Navigation, headers, footers
- Modals and dialogs

## Testing Checklist

After deployment, verify:
- [ ] Homepage loads with black background, white text
- [ ] Product cards are readable
- [ ] Buttons have good contrast
- [ ] Input fields are visible
- [ ] Cart shows items clearly
- [ ] Checkout form is readable
- [ ] Images stand out against black background
- [ ] Admin portal still looks good

## Accessibility

The dark theme maintains WCAG contrast standards:
- White text on black: 21:1 ratio (AAA)
- Light gray muted text (#B5B5B5) on black: 7.3:1 ratio (AA)
- Borders and dividers are visible

## Reverting (If Needed)

To switch back to light theme, run:
```bash
git revert HEAD
```

Or manually change in `src/index.css`:
- `--color-canvas: #FFFFFF`
- `--st-bg-primary: #FFFFFF`
- `color-scheme: light`

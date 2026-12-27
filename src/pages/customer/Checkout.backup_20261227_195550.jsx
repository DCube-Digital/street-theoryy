import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  MapPin,
  MessageCircle,
  Shirt,
  ShoppingBag,
} from 'lucide-react';
import Footer from '../../components/common/Footer';
import Header from '../../components/common/Header';
import LoadingScreen from '../../components/common/LoadingScreen';
import {
  DELIVERY_CONFIG,
  WHATSAPP_ADMIN_PHONE,
  calculateDeliveryCharge,
} from '../../config/store';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { buildCartItemKey, getCartItemUnitPrice } from '../../services/cartService';
import { createWhatsAppOrder } from '../../services/orderService';
import { getReadableFirebaseError } from '../../utils/firebaseErrors';
import { formatCurrency } from '../../utils/formatters';
import { validateDeliveryAddressForm } from '../../utils/validation';

function buildEmptyAddressForm(userProfile) {
  const saved = userProfile?.defaultAddress;
  if (saved) {
    return {
      fullName: saved.fullName || userProfile?.name || '',
      mobileNumber: saved.mobileNumber || saved.phone || userProfile?.mobileNumber || userProfile?.phone || '',
      houseAddress: saved.houseAddress || saved.line1 || '',
      area: saved.area || '',
      city: saved.city || '',
      state: saved.state || '',
      pincode: saved.pincode || '',
    };
  }
  return {
    fullName: userProfile?.name || '',
    mobileNumber: userProfile?.mobileNumber || userProfile?.phone || '',
    houseAddress: '',
    area: '',
    city: '',
    state: '',
    pincode: '',
  };
}

function generateClientIdempotencyKey() {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID().replace(/-/g, '');
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
}

export default function Checkout() {
  useDocumentTitle('Checkout');
  const { firebaseUser, userProfile, saveDefaultAddress } = useAuth();
  const { items, loading, totalQuantity, subtotal, clearCart } = useCart();

  const savedAddress = userProfile?.defaultAddress || null;
  const hasSavedAddress = Boolean(
    savedAddress &&
      savedAddress.fullName &&
      (savedAddress.mobileNumber || savedAddress.phone) &&
      (savedAddress.houseAddress || savedAddress.line1) &&
      savedAddress.city &&
      savedAddress.state &&
      savedAddress.pincode,
  );

  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [addressForm, setAddressForm] = useState(() => buildEmptyAddressForm(userProfile));
  const [addressFieldErrors, setAddressFieldErrors] = useState({});
  const [addressSaveError, setAddressSaveError] = useState('');
  const [addressSaveNotice, setAddressSaveNotice] = useState('');
  const [savingAddress, setSavingAddress] = useState(false);

  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [completedOrder, setCompletedOrder] = useState(null);
  const [whatsappPopupBlocked, setWhatsappPopupBlocked] = useState(false);
  const [copiedMessage, setCopiedMessage] = useState(false);

  const addressFormHeadingId = useId();
  const deliverySectionRef = useRef(null);
  const addressSignatureRef = useRef('');

  // Sync form defaults cleanly when customer's saved address loads asynchronously without overriding active edits
  const savedSignature = useMemo(() => JSON.stringify(savedAddress || null), [savedAddress]);
  useEffect(() => {
    if (!isEditingAddress && addressSignatureRef.current !== savedSignature) {
      addressSignatureRef.current = savedSignature;
      setAddressForm(buildEmptyAddressForm(userProfile));
    }
  }, [savedSignature, isEditingAddress, userProfile]);

  // Stable idempotency key per distinct cart state so retries/double-clicks never create duplicate orders
  const cartSignature = useMemo(
    () =>
      items
        .map(
          (i) =>
            `${i.productId}:${i.variantId || ''}:${i.size || ''}:${i.color || ''}:${i.quantity}`,
        )
        .join('|'),
    [items],
  );
  const idempotencyRef = useRef({ signature: '', key: '' });
  useEffect(() => {
    if (idempotencyRef.current.signature !== cartSignature) {
      idempotencyRef.current = {
        signature: cartSignature,
        key: generateClientIdempotencyKey(),
      };
    }
  }, [cartSignature]);

  const deliveryCharge = useMemo(() => calculateDeliveryCharge(subtotal), [subtotal]);
  const finalTotal = useMemo(
    () => Math.round((subtotal + deliveryCharge) * 100) / 100,
    [subtotal, deliveryCharge],
  );

  if (loading) {
    return <LoadingScreen message="Preparing checkout..." tone="light" />;
  }

  const showAddressForm = !hasSavedAddress || isEditingAddress;

  const handleAddressChange = (field, value) => {
    setAddressForm((prev) => ({ ...prev, [field]: value }));
    setAddressSaveError('');
    setAddressSaveNotice('');
    if (addressFieldErrors[field]) {
      const nextValues = { ...addressForm, [field]: value };
      const revalidated = validateDeliveryAddressForm(nextValues);
      if (!revalidated[field]) {
        setAddressFieldErrors((prev) => {
          const next = { ...prev };
          delete next[field];
          return next;
        });
      }
    }
  };

  const handleFieldBlur = (field) => {
    const errors = validateDeliveryAddressForm(addressForm);
    setAddressFieldErrors((prev) => {
      const next = { ...prev };
      if (errors[field]) {
        next[field] = errors[field];
      } else {
        delete next[field];
      }
      return next;
    });
  };

  const focusFirstInvalidField = (errors) => {
    const order = [
      'fullName',
      'mobileNumber',
      'houseAddress',
      'area',
      'city',
      'state',
      'pincode',
    ];
    const firstKey = order.find((k) => errors[k]);
    if (!firstKey) return;
    const el = document.getElementById(`checkout-${firstKey}`);
    el?.focus();
  };

  const handleSaveAddress = async (event) => {
    event.preventDefault();
    setAddressSaveError('');
    setAddressSaveNotice('');

    const errors = validateDeliveryAddressForm(addressForm);
    if (Object.keys(errors).length > 0) {
      setAddressFieldErrors(errors);
      focusFirstInvalidField(errors);
      return;
    }

    setSavingAddress(true);
    try {
      await saveDefaultAddress(addressForm);
      setAddressFieldErrors({});
      setIsEditingAddress(false);
      setAddressSaveNotice('Delivery address saved to your profile.');
    } catch (err) {
      setAddressSaveError(getReadableFirebaseError(err, 'Unable to save delivery address.'));
    } finally {
      setSavingAddress(false);
    }
  };

  const handlePlaceOrder = async () => {
    setSubmitError('');

    if (showAddressForm) {
      const errors = validateDeliveryAddressForm(addressForm);
      if (Object.keys(errors).length > 0) {
        setAddressFieldErrors(errors);
        setSubmitError('Please save a valid delivery address before placing your order.');
        focusFirstInvalidField(errors);
        return;
      }

      // First save address smoothly before proceeding if customer filled the form without clicking Save first
      setSavingAddress(true);
      try {
        await saveDefaultAddress(addressForm);
        setIsEditingAddress(false);
      } catch (err) {
        setAddressSaveError(getReadableFirebaseError(err, 'Unable to save delivery address.'));
        setSavingAddress(false);
        return;
      } finally {
        setSavingAddress(false);
      }
    }

    const activeAddress = hasSavedAddress && !isEditingAddress ? savedAddress : addressForm;
    const validationErrors = validateDeliveryAddressForm(activeAddress);
    if (Object.keys(validationErrors).length > 0) {
      setAddressFieldErrors(validationErrors);
      setIsEditingAddress(true);
      setSubmitError('Please review and fix your delivery information.');
      return;
    }

    if (!idempotencyRef.current.key) {
      idempotencyRef.current = {
        signature: cartSignature,
        key: generateClientIdempotencyKey(),
      };
    }

    setSubmitting(true);
    setWhatsappPopupBlocked(false);

    try {
      const result = await createWhatsAppOrder({
        uid: firebaseUser.uid,
        customerId: userProfile?.customerId || '',
        customerEmail: userProfile?.email || firebaseUser?.email || '',
        customerInfo: activeAddress,
        items,
        idempotencyKey: idempotencyRef.current.key,
      });

      await clearCart().catch(() => {});
      setCompletedOrder(result);

      if (typeof window !== 'undefined') {
        try {
          const popup = window.open(result.whatsappUrl, '_blank', 'noopener,noreferrer');
          if (!popup) {
            setWhatsappPopupBlocked(true);
          }
        } catch {
          setWhatsappPopupBlocked(true);
        }
      }
    } catch (err) {
      setSubmitError(getReadableFirebaseError(err, 'Unable to submit order. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyMessage = async () => {
    if (!completedOrder?.whatsappMessage) return;
    try {
      await navigator.clipboard.writeText(completedOrder.whatsappMessage);
      setCopiedMessage(true);
      setTimeout(() => setCopiedMessage(false), 2500);
    } catch {
      // Clipboard API unavailable
    }
  };

  if (completedOrder) {
    return (
      <div className="min-h-dvh bg-canvas text-ink flex flex-col">
        <Header />
        <main id="storefront" tabIndex={-1} className="flex-1 mx-auto w-full max-w-3xl px-4 sm:px-6 py-12 space-y-8">
          <section className="border border-ink bg-canvas p-6 sm:p-10 space-y-6">
            <div className="flex items-start gap-3 border-b border-line pb-6">
              <CheckCircle2 className="h-6 w-6 text-ink shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-[11px] tracking-[0.2em] uppercase text-ink-muted">
                  Order Saved · {completedOrder.deduplicated ? 'Existing Order Retrieved' : 'Ready for WhatsApp'}
                </p>
                <h1 className="text-2xl sm:text-3xl font-light tracking-[0.06em] uppercase text-ink">
                  Complete Your Order On WhatsApp
                </h1>
                <div className="flex flex-wrap gap-4 text-xs font-mono text-ink-muted pt-1">
                  <span>Order ID: {completedOrder.orderId}</span>
                  {completedOrder.order?.customerId ? (
                    <span>Customer ID: {completedOrder.order.customerId}</span>
                  ) : null}
                </div>
              </div>
            </div>

            {whatsappPopupBlocked ? (
              <div role="alert" className="border border-ink bg-surface p-4 text-xs text-ink space-y-1">
                <p className="font-semibold uppercase tracking-[0.12em]">
                  WhatsApp Window Did Not Open Automatically
                </p>
                <p className="text-ink-muted">
                  Your order <span className="font-mono text-ink">{completedOrder.orderId}</span> is already saved safely. Click &ldquo;Send Order via WhatsApp&rdquo; below to launch WhatsApp without creating a duplicate order.
                </p>
              </div>
            ) : null}

            {!WHATSAPP_ADMIN_PHONE ? (
              <div className="border border-line bg-surface p-4 text-xs text-ink-muted">
                Configuration note: Set <code className="text-ink font-medium">VITE_WHATSAPP_ADMIN_PHONE</code> in{' '}
                <code className="text-ink font-medium">.env</code> so WhatsApp opens directly to the Street Theory admin chat number.
              </div>
            ) : null}

            <div className="border border-line bg-surface p-4 text-xs space-y-1.5">
              <p className="font-semibold uppercase tracking-[0.14em] text-ink">
                Manual UPI Payment Workflow
              </p>
              <p className="text-ink-muted leading-relaxed">
                Payment Method: <span className="text-ink font-medium">{DELIVERY_CONFIG.PAYMENT_METHOD}</span> · Current Status:{' '}
                <span className="text-ink font-medium uppercase">{completedOrder.order?.paymentStatus || 'pending'}</span>. Our team will share UPI payment details on WhatsApp and verify your payment manually before confirmation.
              </p>
            </div>

            <div className="space-y-2">
              <h2 className="text-xs font-semibold tracking-[0.16em] uppercase text-ink">
                WhatsApp Order Summary
              </h2>
              <pre className="border border-line bg-surface p-4 text-xs text-ink whitespace-pre-wrap font-mono leading-relaxed overflow-x-auto">
                {completedOrder.whatsappMessage}
              </pre>
            </div>

            <div className="flex flex-wrap gap-3">
              <a
                href={completedOrder.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 min-h-12 bg-ink text-canvas px-6 text-xs font-medium tracking-[0.18em] uppercase hover:bg-neutral-800 transition-colors"
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                <span>Send Order via WhatsApp</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>

              <button
                type="button"
                onClick={handleCopyMessage}
                className="inline-flex items-center justify-center gap-2 min-h-12 border border-ink bg-canvas text-ink px-5 text-xs font-medium tracking-[0.16em] uppercase hover:bg-surface cursor-pointer"
              >
                {copiedMessage ? (
                  <>
                    <Check className="h-4 w-4" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    <span>Copy Summary</span>
                  </>
                )}
              </button>
            </div>

            <div className="pt-4 border-t border-line flex flex-wrap gap-6 text-xs uppercase tracking-[0.14em]">
              <Link to="/profile#my-orders" className="underline underline-offset-4 hover:text-ink-muted">
                Track Order in Profile
              </Link>
              <Link to="/my-orders" className="underline underline-offset-4 hover:text-ink-muted">
                View My Orders
              </Link>
              <Link to="/shop" className="text-ink-muted hover:text-ink">
                Continue Shopping
              </Link>
            </div>
          </section>
        </main>
        <Footer />
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="min-h-dvh bg-canvas text-ink flex flex-col">
        <Header />
        <main id="storefront" tabIndex={-1} className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 py-16">
          <div className="border border-line bg-surface p-10 text-center space-y-4">
            <ShoppingBag className="h-10 w-10 mx-auto text-ink-muted stroke-[1.25]" aria-hidden="true" />
            <h1 className="text-xl font-medium tracking-[0.14em] uppercase text-ink">
              Nothing To Checkout
            </h1>
            <p className="text-sm text-ink-muted">
              Add at least one item to your cart before proceeding to checkout.
            </p>
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 min-h-11 bg-ink text-canvas px-6 text-xs font-medium tracking-[0.16em] uppercase hover:bg-neutral-800"
            >
              <span>Browse Catalog</span>
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-canvas text-ink flex flex-col">
      <Header />

      <main id="storefront" tabIndex={-1} className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-10 space-y-8">
        <div className="border-b border-line pb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <Link
              to="/cart"
              className="inline-flex items-center gap-1.5 text-xs tracking-[0.16em] uppercase text-ink-muted hover:text-ink"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Cart</span>
            </Link>
            <h1 className="text-3xl sm:text-4xl font-light tracking-[0.08em] uppercase text-ink">
              Checkout
            </h1>
          </div>
          <div className="text-right space-y-1">
            <p className="text-xs tracking-[0.14em] uppercase text-ink-muted">
              Manual UPI · WhatsApp Order
            </p>
            {userProfile?.customerId ? (
              <p className="text-xs font-mono text-ink-muted">
                Customer ID: {userProfile.customerId}
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* A. Delivery Information */}
          <section
            ref={deliverySectionRef}
            aria-labelledby={addressFormHeadingId}
            className="lg:col-span-7 border border-line bg-canvas p-6 sm:p-8 space-y-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
              <div className="space-y-1">
                <h2
                  id={addressFormHeadingId}
                  className="text-sm font-semibold tracking-[0.18em] uppercase text-ink flex items-center gap-2"
                >
                  <MapPin className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  <span>Delivery Information</span>
                </h2>
                <p className="text-xs text-ink-muted">
                  {showAddressForm
                    ? 'Enter and save your default delivery details to continue.'
                    : 'Your saved default delivery address will be snapshotted with this order.'}
                </p>
              </div>

              {hasSavedAddress && !isEditingAddress ? (
                <button
                  type="button"
                  onClick={() => {
                    setAddressForm(buildEmptyAddressForm(userProfile));
                    setAddressFieldErrors({});
                    setAddressSaveError('');
                    setAddressSaveNotice('');
                    setIsEditingAddress(true);
                  }}
                  className="inline-flex items-center gap-1.5 min-h-10 border border-ink bg-canvas px-4 text-xs font-medium tracking-[0.14em] uppercase text-ink hover:bg-surface cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit Address</span>
                </button>
              ) : null}
            </div>

            {addressSaveNotice ? (
              <div
                role="status"
                aria-live="polite"
                className="flex items-start gap-2.5 border border-ink bg-surface p-3.5 text-xs text-ink"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{addressSaveNotice}</span>
              </div>
            ) : null}

            {addressSaveError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 border border-ink bg-surface p-3.5 text-sm text-ink"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{addressSaveError}</span>
              </div>
            ) : null}

            {submitError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 border border-ink bg-surface p-3.5 text-sm text-ink"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="space-y-1">
                  <p>{submitError}</p>
                  {(submitError.includes('counter') || submitError.includes('first order')) && (
                    <p className="text-xs text-ink-muted mt-2">
                      If this is your first order on the platform, the system may need a moment to initialize. 
                      Please try again, or contact support if the issue persists.
                    </p>
                  )}
                  <Link
                    to="/cart"
                    className="inline-block text-xs uppercase tracking-[0.12em] underline underline-offset-4"
                  >
                    Review Cart
                  </Link>
                </div>
              </div>
            ) : null}

            {!showAddressForm ? (
              <div className="space-y-6">
                <div className="border border-line bg-surface p-5 space-y-2 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-ink">{savedAddress.fullName}</p>
                    <span className="border border-ink px-2 py-0.5 text-[10px] font-medium tracking-[0.14em] uppercase text-ink">
                      Default Address
                    </span>
                  </div>
                  <p className="text-xs font-mono text-ink">+91 {savedAddress.mobileNumber || savedAddress.phone}</p>
                  <p className="text-ink-muted leading-relaxed">
                    {[savedAddress.houseAddress || savedAddress.line1, savedAddress.area]
                      .filter(Boolean)
                      .join(', ')}
                  </p>
                  <p className="text-ink-muted">
                    {savedAddress.city}, {savedAddress.state} – {savedAddress.pincode}
                  </p>
                </div>

                <div className="border border-line bg-canvas p-4 text-xs text-ink-muted space-y-1">
                  <p className="font-medium uppercase tracking-[0.12em] text-ink">
                    Payment Method: {DELIVERY_CONFIG.PAYMENT_METHOD}
                  </p>
                  <p>
                    No online payment gateway is charged now. Our team confirms availability and shares UPI details over WhatsApp.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handlePlaceOrder}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-12 bg-ink text-canvas px-6 text-xs font-medium tracking-[0.18em] uppercase hover:bg-neutral-800 disabled:opacity-50 cursor-pointer transition-colors"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>{submitting ? 'Creating Order...' : 'Place Order & Proceed to WhatsApp'}</span>
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSaveAddress}
                noValidate
                aria-labelledby={addressFormHeadingId}
                className="space-y-5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="checkout-fullName"
                      className="block text-xs font-medium tracking-[0.16em] uppercase text-ink"
                    >
                      Full Name <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="checkout-fullName"
                      name="fullName"
                      type="text"
                      autoComplete="name"
                      required
                      maxLength={100}
                      aria-invalid={addressFieldErrors.fullName ? 'true' : 'false'}
                      aria-describedby={addressFieldErrors.fullName ? 'err-fullName' : undefined}
                      value={addressForm.fullName}
                      onChange={(e) => handleAddressChange('fullName', e.target.value)}
                      onBlur={() => handleFieldBlur('fullName')}
                      placeholder="Enter your full name"
                      className="w-full min-h-12 border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-ink"
                    />
                    {addressFieldErrors.fullName ? (
                      <p id="err-fullName" className="text-xs text-red-700">
                        {addressFieldErrors.fullName}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="checkout-mobileNumber"
                      className="block text-xs font-medium tracking-[0.16em] uppercase text-ink"
                    >
                      Mobile Number <span aria-hidden="true">*</span>
                    </label>
                    <span id="hint-mobileNumber" className="block text-[11px] text-ink-muted">
                      10-digit Indian mobile number
                    </span>
                    <input
                      id="checkout-mobileNumber"
                      name="mobileNumber"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      required
                      maxLength={16}
                      aria-invalid={addressFieldErrors.mobileNumber ? 'true' : 'false'}
                      aria-describedby={
                        addressFieldErrors.mobileNumber
                          ? 'hint-mobileNumber err-mobileNumber'
                          : 'hint-mobileNumber'
                      }
                      value={addressForm.mobileNumber}
                      onChange={(e) => handleAddressChange('mobileNumber', e.target.value)}
                      onBlur={() => handleFieldBlur('mobileNumber')}
                      placeholder="9876543210"
                      className="w-full min-h-12 border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-ink"
                    />
                    {addressFieldErrors.mobileNumber ? (
                      <p id="err-mobileNumber" className="text-xs text-red-700">
                        {addressFieldErrors.mobileNumber}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="checkout-houseAddress"
                    className="block text-xs font-medium tracking-[0.16em] uppercase text-ink"
                  >
                    House Number / Street Address <span aria-hidden="true">*</span>
                  </label>
                  <textarea
                    id="checkout-houseAddress"
                    name="houseAddress"
                    autoComplete="address-line1"
                    required
                    rows={2}
                    maxLength={200}
                    aria-invalid={addressFieldErrors.houseAddress ? 'true' : 'false'}
                    aria-describedby={addressFieldErrors.houseAddress ? 'err-houseAddress' : undefined}
                    value={addressForm.houseAddress}
                    onChange={(e) => handleAddressChange('houseAddress', e.target.value)}
                    onBlur={() => handleFieldBlur('houseAddress')}
                    placeholder="Flat / House No., Building, Street Name"
                    className="w-full border border-line bg-canvas p-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-ink"
                  />
                  {addressFieldErrors.houseAddress ? (
                    <p id="err-houseAddress" className="text-xs text-red-700">
                      {addressFieldErrors.houseAddress}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="checkout-area"
                    className="block text-xs font-medium tracking-[0.16em] uppercase text-ink"
                  >
                    Area / Locality <span className="text-ink-muted font-normal">(Optional)</span>
                  </label>
                  <input
                    id="checkout-area"
                    name="area"
                    type="text"
                    autoComplete="address-line2"
                    maxLength={120}
                    aria-invalid={addressFieldErrors.area ? 'true' : 'false'}
                    aria-describedby={addressFieldErrors.area ? 'err-area' : undefined}
                    value={addressForm.area}
                    onChange={(e) => handleAddressChange('area', e.target.value)}
                    onBlur={() => handleFieldBlur('area')}
                    placeholder="Area, Colony, or Landmark"
                    className="w-full min-h-12 border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-ink"
                  />
                  {addressFieldErrors.area ? (
                    <p id="err-area" className="text-xs text-red-700">
                      {addressFieldErrors.area}
                    </p>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="checkout-city"
                      className="block text-xs font-medium tracking-[0.16em] uppercase text-ink"
                    >
                      City <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="checkout-city"
                      name="city"
                      type="text"
                      autoComplete="address-level2"
                      required
                      maxLength={100}
                      aria-invalid={addressFieldErrors.city ? 'true' : 'false'}
                      aria-describedby={addressFieldErrors.city ? 'err-city' : undefined}
                      value={addressForm.city}
                      onChange={(e) => handleAddressChange('city', e.target.value)}
                      onBlur={() => handleFieldBlur('city')}
                      placeholder="Chennai"
                      className="w-full min-h-12 border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-ink"
                    />
                    {addressFieldErrors.city ? (
                      <p id="err-city" className="text-xs text-red-700">
                        {addressFieldErrors.city}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="checkout-state"
                      className="block text-xs font-medium tracking-[0.16em] uppercase text-ink"
                    >
                      State <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="checkout-state"
                      name="state"
                      type="text"
                      autoComplete="address-level1"
                      required
                      maxLength={100}
                      aria-invalid={addressFieldErrors.state ? 'true' : 'false'}
                      aria-describedby={addressFieldErrors.state ? 'err-state' : undefined}
                      value={addressForm.state}
                      onChange={(e) => handleAddressChange('state', e.target.value)}
                      onBlur={() => handleFieldBlur('state')}
                      placeholder="Tamil Nadu"
                      className="w-full min-h-12 border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-ink"
                    />
                    {addressFieldErrors.state ? (
                      <p id="err-state" className="text-xs text-red-700">
                        {addressFieldErrors.state}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="checkout-pincode"
                      className="block text-xs font-medium tracking-[0.16em] uppercase text-ink"
                    >
                      Pincode <span aria-hidden="true">*</span>
                    </label>
                    <input
                      id="checkout-pincode"
                      name="pincode"
                      type="text"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      required
                      maxLength={6}
                      aria-invalid={addressFieldErrors.pincode ? 'true' : 'false'}
                      aria-describedby={addressFieldErrors.pincode ? 'err-pincode' : undefined}
                      value={addressForm.pincode}
                      onChange={(e) => handleAddressChange('pincode', e.target.value.replace(/[^\d]/g, ''))}
                      onBlur={() => handleFieldBlur('pincode')}
                      placeholder="600001"
                      className="w-full min-h-12 border border-line bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-ink"
                    />
                    {addressFieldErrors.pincode ? (
                      <p id="err-pincode" className="text-xs text-red-700">
                        {addressFieldErrors.pincode}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={savingAddress}
                    className="min-h-12 bg-ink text-canvas px-6 text-xs font-medium tracking-[0.16em] uppercase hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
                  >
                    {savingAddress
                      ? 'Saving Address...'
                      : isEditingAddress
                        ? 'Save Updated Address'
                        : 'Save Address & Continue to Review'}
                  </button>

                  {isEditingAddress ? (
                    <button
                      type="button"
                      disabled={savingAddress}
                      onClick={() => {
                        setIsEditingAddress(false);
                        setAddressFieldErrors({});
                        setAddressSaveError('');
                      }}
                      className="min-h-12 border border-ink bg-canvas px-5 text-xs font-medium tracking-[0.16em] uppercase text-ink hover:bg-surface cursor-pointer"
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
              </form>
            )}
          </section>

          {/* B. Order Summary */}
          <aside className="lg:col-span-5 border border-line bg-surface p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-line pb-4">
              <h2 className="text-sm font-semibold tracking-[0.18em] uppercase text-ink">
                Order Summary
              </h2>
              <span className="text-xs text-ink-muted">
                {totalQuantity} {totalQuantity === 1 ? 'item' : 'items'}
              </span>
            </div>

            <ul className="divide-y divide-line">
              {items.map((item) => {
                const key = buildCartItemKey(
                  item.productId,
                  item.size,
                  item.color,
                  item.variantId,
                  item.colorId,
                );
                const unitPrice = getCartItemUnitPrice(item);
                const lineTotal = unitPrice * item.quantity;
                return (
                  <li key={key} className="py-3 flex items-start justify-between gap-3 text-xs">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="h-14 w-11 border border-line bg-canvas shrink-0 overflow-hidden flex items-center justify-center">
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Shirt className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                        )}
                      </div>
                      <div className="space-y-1 min-w-0">
                        <p className="font-medium text-ink truncate">{item.name}</p>
                        <p className="text-ink-muted">
                          {[
                            item.size ? `Size: ${item.size}` : null,
                            item.color ? `Color: ${item.color}` : null,
                            `Qty: ${item.quantity}`,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        <p className="text-ink-muted">Unit Price: {formatCurrency(unitPrice)}</p>
                      </div>
                    </div>
                    <span className="font-semibold text-ink shrink-0">
                      {formatCurrency(lineTotal)}
                    </span>
                  </li>
                );
              })}
            </ul>

            <dl className="space-y-2.5 border-t border-line pt-4 text-sm">
              <div className="flex items-center justify-between text-ink-muted">
                <dt>Subtotal</dt>
                <dd className="font-medium text-ink">{formatCurrency(subtotal)}</dd>
              </div>
              <div className="flex items-center justify-between text-ink-muted">
                <dt>Delivery Charges</dt>
                <dd className="font-medium text-ink">
                  {deliveryCharge === 0 ? 'Free (₹0)' : formatCurrency(deliveryCharge)}
                </dd>
              </div>
              {DELIVERY_CONFIG.DELIVERY_CHARGE_INR > 0 &&
              DELIVERY_CONFIG.FREE_SHIPPING_THRESHOLD_INR > 0 &&
              deliveryCharge > 0 ? (
                <p className="text-[11px] text-ink-muted">
                  Free delivery on orders of {formatCurrency(DELIVERY_CONFIG.FREE_SHIPPING_THRESHOLD_INR)} or above.
                </p>
              ) : null}
              <div className="flex items-center justify-between border-t border-line pt-3 text-base font-semibold text-ink">
                <dt>Total Amount</dt>
                <dd>{formatCurrency(finalTotal)}</dd>
              </div>
            </dl>

            <button
              type="button"
              disabled={submitting || savingAddress}
              onClick={handlePlaceOrder}
              className="w-full inline-flex items-center justify-center gap-2 min-h-12 bg-ink text-canvas px-6 text-xs font-medium tracking-[0.18em] uppercase hover:bg-neutral-800 disabled:opacity-50 cursor-pointer transition-colors"
            >
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>{submitting ? 'Submitting Order...' : 'Place Order & Proceed to WhatsApp'}</span>
            </button>

            <p className="text-[11px] text-ink-muted leading-relaxed">
              Stock, variant availability, and product prices are verified directly against Cloud Firestore when placing your order.
            </p>
          </aside>
        </div>
      </main>

      <Footer />
    </div>
  );
}

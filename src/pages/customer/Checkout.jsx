/**
 * Checkout Page
 * Styled with the storefront dark monochrome palette and accessible form controls
 */

import { useId, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Edit2,
  Loader,
  MapPin,
  MessageCircle,
  ShoppingBag,
  X,
} from 'lucide-react';
import Footer from '../../components/common/Footer';
import Header from '../../components/common/Header';
import { calculateDeliveryCharge } from '../../config/store';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { createWhatsAppOrder } from '../../services/orderService';
import { formatCurrency } from '../../utils/formatters';

export default function Checkout() {
  useDocumentTitle('Checkout - Street Theory');

  const navigate = useNavigate();
  const { userProfile, saveDefaultAddress } = useAuth();
  const { items, loading: cartLoading, subtotal, clearCart } = useCart();

  const addressHeadingId = useId();
  const summaryHeadingId = useId();

  const hasSavedAddress = Boolean(
    userProfile?.defaultAddress?.fullName &&
    userProfile?.defaultAddress?.mobileNumber &&
    userProfile?.defaultAddress?.houseAddress &&
    userProfile?.defaultAddress?.city &&
    userProfile?.defaultAddress?.state &&
    userProfile?.defaultAddress?.pincode,
  );

  const savedDefaultAddress = useMemo(() => {
    if (hasSavedAddress) {
      const addr = userProfile.defaultAddress;
      return {
        fullName: addr.fullName || '',
        mobileNumber: addr.mobileNumber || '',
        houseAddress: addr.houseAddress || '',
        area: addr.area || '',
        city: addr.city || '',
        state: addr.state || '',
        pincode: addr.pincode || '',
      };
    }

    return {
      fullName: userProfile?.name || '',
      mobileNumber: userProfile?.phone || userProfile?.mobileNumber || '',
      houseAddress: '',
      area: '',
      city: '',
      state: '',
      pincode: '',
    };
  }, [userProfile, hasSavedAddress]);

  const [draftAddress, setDraftAddress] = useState(null);
  const [editingOverride, setEditingOverride] = useState(null);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const deliveryAddress = draftAddress ?? savedDefaultAddress;
  const isEditingAddress = editingOverride ?? !hasSavedAddress;

  const deliveryCharge = useMemo(() => calculateDeliveryCharge(subtotal), [subtotal]);
  const total = useMemo(() => subtotal + deliveryCharge, [subtotal, deliveryCharge]);

  const handleChange = (field, value) => {
    setDraftAddress((prev) => ({
      ...(prev ?? savedDefaultAddress),
      [field]: value,
    }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    setSubmitError('');
  };

  const validateForm = () => {
    const newErrors = {};

    if (!deliveryAddress.fullName.trim()) {
      newErrors.fullName = 'Full name is required';
    }

    if (!deliveryAddress.mobileNumber.trim()) {
      newErrors.mobileNumber = 'Mobile number is required';
    } else if (!/^[6-9]\d{9}$/.test(deliveryAddress.mobileNumber.replace(/\D/g, ''))) {
      newErrors.mobileNumber = 'Enter valid 10-digit mobile number';
    }

    if (!deliveryAddress.houseAddress.trim()) {
      newErrors.houseAddress = 'House/Flat address is required';
    }

    if (!deliveryAddress.city.trim()) {
      newErrors.city = 'City is required';
    }

    if (!deliveryAddress.state.trim()) {
      newErrors.state = 'State is required';
    }

    if (!deliveryAddress.pincode.trim()) {
      newErrors.pincode = 'Pincode is required';
    } else if (!/^\d{6}$/.test(deliveryAddress.pincode.trim())) {
      newErrors.pincode = 'Enter valid 6-digit pincode';
    }

    return newErrors;
  };

  const handlePlaceOrder = async () => {
    try {
      const validationErrors = validateForm();
      if (Object.keys(validationErrors).length > 0) {
        setErrors(validationErrors);
        const firstErrorField = Object.keys(validationErrors)[0];
        const targetEl = document.getElementById(firstErrorField);
        targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        targetEl?.focus();
        return;
      }

      if (!items || items.length === 0) {
        setSubmitError('Your cart is empty');
        return;
      }

      setSubmitting(true);
      setSubmitError('');

      try {
        await saveDefaultAddress(deliveryAddress);
      } catch (err) {
        console.error('Failed to save address:', err);
      }

      const result = await createWhatsAppOrder(items, deliveryAddress, userProfile);

      if (!result.success) {
        throw new Error(result.error || 'Failed to create order');
      }

      await clearCart();
      window.open(result.whatsappUrl, '_blank', 'noopener,noreferrer');

      setTimeout(() => {
        navigate('/my-orders');
      }, 1000);
    } catch (error) {
      console.error('Order placement failed:', error);
      setSubmitError(error.message || 'Failed to place order. Please try again.');
      setSubmitting(false);
    }
  };

  const getInputClass = (hasError) =>
    `w-full min-h-12 bg-[#18181F] px-3.5 py-2.5 text-sm text-ink placeholder:text-neutral-500 border transition-colors focus:outline-none focus:border-[#D4AF37] disabled:opacity-50 ${
      hasError ? 'border-red-400' : 'border-[#2F2F3A] hover:border-[#3E3E4C]'
    }`;

  if (cartLoading) {
    return (
      <div className="min-h-dvh bg-canvas text-ink flex flex-col">
        <Header />
        <main id="storefront" tabIndex={-1} className="flex-1 bg-canvas" aria-busy="true" />
        <Footer />
      </div>
    );
  }

  if (!items || items.length === 0) {
    return (
      <div className="min-h-dvh bg-canvas text-ink flex flex-col">
        <Header />
        <main id="storefront" tabIndex={-1} className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 py-16">
          <div className="border border-line bg-surface p-10 sm:p-12 text-center space-y-5">
            <ShoppingBag className="h-10 w-10 mx-auto text-ink-muted stroke-[1.25]" aria-hidden="true" />
            <div className="space-y-2">
              <h1 className="text-xl sm:text-2xl font-light tracking-[0.12em] uppercase text-ink">
                Your Cart Is Empty
              </h1>
              <p className="text-sm text-ink-muted max-w-md mx-auto">
                Add some pieces to your bag before proceeding to checkout.
              </p>
            </div>
            <Link
              to="/shop"
              className="inline-flex items-center justify-center gap-2 min-h-12 bg-[#D4AF37] text-[#070709] px-7 text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#E6C35A] transition-colors"
            >
              Continue Shopping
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

      <main
        id="storefront"
        tabIndex={-1}
        className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-6 sm:py-10 space-y-6 sm:space-y-8"
      >
        <div className="border-b border-line pb-5 sm:pb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5 sm:space-y-2">
            <Link
              to="/cart"
              className="inline-flex items-center gap-1.5 text-xs tracking-[0.16em] uppercase text-ink-muted hover:text-ink transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Cart</span>
            </Link>
            <h1 className="text-2xl sm:text-4xl font-light tracking-[0.08em] uppercase text-ink">
              Checkout
            </h1>
          </div>
          <div className="sm:text-right space-y-1">
            <p className="text-xs tracking-[0.14em] uppercase text-[#D4AF37]">
              WhatsApp Order Checkout
            </p>
            {userProfile?.customerId ? (
              <p className="text-xs font-mono text-[#D4AF37]">
                Customer ID: {userProfile.customerId}
              </p>
            ) : null}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Delivery Address */}
          <section
            aria-labelledby={addressHeadingId}
            className="lg:col-span-7 border border-line bg-surface p-4 sm:p-8 space-y-5 sm:space-y-6"
          >
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
              <h2
                id={addressHeadingId}
                className="text-sm font-semibold tracking-[0.18em] uppercase text-ink flex items-center gap-2"
              >
                <MapPin className="h-4 w-4 text-accent-gold" aria-hidden="true" />
                <span>Delivery Address</span>
              </h2>

              {hasSavedAddress && !isEditingAddress ? (
                <button
                  type="button"
                  onClick={() => {
                    setDraftAddress(savedDefaultAddress);
                    setEditingOverride(true);
                  }}
                  className="inline-flex items-center gap-1.5 min-h-10 border border-[#383846] bg-[#18181F] px-4 text-xs font-medium tracking-[0.14em] uppercase text-ink hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors cursor-pointer"
                >
                  <Edit2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Edit Address</span>
                </button>
              ) : hasSavedAddress && isEditingAddress ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => {
                    setDraftAddress(null);
                    setEditingOverride(false);
                    setErrors({});
                    setSubmitError('');
                  }}
                  className="inline-flex items-center gap-1.5 min-h-10 border border-[#383846] bg-[#18181F] px-4 text-xs font-medium tracking-[0.14em] uppercase text-ink-muted hover:text-ink hover:border-white transition-colors cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Cancel</span>
                </button>
              ) : null}
            </div>

            {submitError ? (
              <div
                role="alert"
                className="flex items-start gap-3 border border-red-400/70 bg-red-950/50 p-4 text-sm text-red-100"
              >
                <AlertCircle className="h-5 w-5 text-red-300 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{submitError}</span>
              </div>
            ) : null}

            {hasSavedAddress && !isEditingAddress ? (
              <div className="space-y-4">
                <div className="border border-[#272730] bg-[#18181F] p-5 space-y-2 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-ink">{deliveryAddress.fullName}</p>
                    <span className="border border-[#D4AF37]/50 bg-[#D4AF37]/12 px-2 py-0.5 text-[10px] font-semibold tracking-[0.14em] uppercase text-[#D4AF37]">
                      Default Address
                    </span>
                  </div>
                  <p className="text-xs font-mono text-ink-muted">
                    {deliveryAddress.mobileNumber}
                  </p>
                  <p className="text-ink-muted leading-relaxed">
                    {[deliveryAddress.houseAddress, deliveryAddress.area].filter(Boolean).join(', ')}
                  </p>
                  <p className="text-ink-muted">
                    {deliveryAddress.city}, {deliveryAddress.state} – {deliveryAddress.pincode}
                  </p>
                </div>

                <div className="inline-flex items-center gap-2 border border-line bg-surface px-4 py-2.5 text-xs text-ink">
                  <Check className="h-4 w-4 text-accent-gold shrink-0" aria-hidden="true" />
                  <span>Using saved delivery address</span>
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handlePlaceOrder();
                }}
                noValidate
                aria-labelledby={addressHeadingId}
                className="space-y-5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="fullName"
                      className="block text-xs font-medium tracking-[0.16em] uppercase text-ink"
                    >
                      Full Name <span aria-hidden="true">*</span>
                    </label>
                    <input
                      type="text"
                      id="fullName"
                      name="fullName"
                      autoComplete="name"
                      required
                      aria-invalid={Boolean(errors.fullName)}
                      aria-describedby={errors.fullName ? 'err-fullName' : undefined}
                      value={deliveryAddress.fullName}
                      onChange={(e) => handleChange('fullName', e.target.value)}
                      className={getInputClass(errors.fullName)}
                      placeholder="Enter your full name"
                      disabled={submitting}
                    />
                    {errors.fullName ? (
                      <p id="err-fullName" className="text-xs text-red-300">
                        {errors.fullName}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="mobileNumber"
                      className="block text-xs font-medium tracking-[0.16em] uppercase text-ink"
                    >
                      Mobile Number <span aria-hidden="true">*</span>
                    </label>
                    <input
                      type="tel"
                      id="mobileNumber"
                      name="mobileNumber"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      required
                      aria-invalid={Boolean(errors.mobileNumber)}
                      aria-describedby={errors.mobileNumber ? 'err-mobileNumber' : undefined}
                      value={deliveryAddress.mobileNumber}
                      onChange={(e) => handleChange('mobileNumber', e.target.value)}
                      className={getInputClass(errors.mobileNumber)}
                      placeholder="10-digit mobile number"
                      disabled={submitting}
                    />
                    {errors.mobileNumber ? (
                      <p id="err-mobileNumber" className="text-xs text-red-300">
                        {errors.mobileNumber}
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="houseAddress"
                    className="block text-xs font-medium tracking-[0.16em] uppercase text-ink"
                  >
                    House/Flat/Building <span aria-hidden="true">*</span>
                  </label>
                  <input
                    type="text"
                    id="houseAddress"
                    name="houseAddress"
                    autoComplete="address-line1"
                    required
                    aria-invalid={Boolean(errors.houseAddress)}
                    aria-describedby={errors.houseAddress ? 'err-houseAddress' : undefined}
                    value={deliveryAddress.houseAddress}
                    onChange={(e) => handleChange('houseAddress', e.target.value)}
                    className={getInputClass(errors.houseAddress)}
                    placeholder="House number, building name"
                    disabled={submitting}
                  />
                  {errors.houseAddress ? (
                    <p id="err-houseAddress" className="text-xs text-red-300">
                      {errors.houseAddress}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="area"
                    className="block text-xs font-medium tracking-[0.16em] uppercase text-ink"
                  >
                    Area/Locality{' '}
                    <span className="text-ink-muted font-normal">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    id="area"
                    name="area"
                    autoComplete="address-line2"
                    value={deliveryAddress.area}
                    onChange={(e) => handleChange('area', e.target.value)}
                    className={getInputClass(false)}
                    placeholder="Area, street, sector"
                    disabled={submitting}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="city"
                      className="block text-xs font-medium tracking-[0.16em] uppercase text-ink"
                    >
                      City <span aria-hidden="true">*</span>
                    </label>
                    <input
                      type="text"
                      id="city"
                      name="city"
                      autoComplete="address-level2"
                      required
                      aria-invalid={Boolean(errors.city)}
                      aria-describedby={errors.city ? 'err-city' : undefined}
                      value={deliveryAddress.city}
                      onChange={(e) => handleChange('city', e.target.value)}
                      className={getInputClass(errors.city)}
                      placeholder="City"
                      disabled={submitting}
                    />
                    {errors.city ? (
                      <p id="err-city" className="text-xs text-red-300">
                        {errors.city}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="state"
                      className="block text-xs font-medium tracking-[0.16em] uppercase text-ink"
                    >
                      State <span aria-hidden="true">*</span>
                    </label>
                    <input
                      type="text"
                      id="state"
                      name="state"
                      autoComplete="address-level1"
                      required
                      aria-invalid={Boolean(errors.state)}
                      aria-describedby={errors.state ? 'err-state' : undefined}
                      value={deliveryAddress.state}
                      onChange={(e) => handleChange('state', e.target.value)}
                      className={getInputClass(errors.state)}
                      placeholder="State"
                      disabled={submitting}
                    />
                    {errors.state ? (
                      <p id="err-state" className="text-xs text-red-300">
                        {errors.state}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="pincode"
                      className="block text-xs font-medium tracking-[0.16em] uppercase text-ink"
                    >
                      Pincode <span aria-hidden="true">*</span>
                    </label>
                    <input
                      type="text"
                      id="pincode"
                      name="pincode"
                      inputMode="numeric"
                      autoComplete="postal-code"
                      required
                      maxLength={6}
                      aria-invalid={Boolean(errors.pincode)}
                      aria-describedby={errors.pincode ? 'err-pincode' : undefined}
                      value={deliveryAddress.pincode}
                      onChange={(e) => handleChange('pincode', e.target.value.replace(/[^\d]/g, ''))}
                      className={getInputClass(errors.pincode)}
                      placeholder="6-digit"
                      disabled={submitting}
                    />
                    {errors.pincode ? (
                      <p id="err-pincode" className="text-xs text-red-300">
                        {errors.pincode}
                      </p>
                    ) : null}
                  </div>
                </div>
              </form>
            )}
          </section>

          {/* Right: Order Summary */}
          <aside
            aria-labelledby={summaryHeadingId}
            className="lg:col-span-5 border border-line bg-surface p-6 sm:p-7 space-y-6 lg:sticky lg:top-24"
          >
            <h2
              id={summaryHeadingId}
              className="text-sm font-semibold tracking-[0.18em] uppercase text-ink border-b border-line pb-4"
            >
              Order Summary
            </h2>

            <div className="space-y-3 border-b border-line pb-4">
              {items.map((item, idx) => {
                const originalPrice = Number(item.originalPrice) || Number(item.price) || 0;
                const sellingPrice =
                  Number(item.sellingPrice) || Number(item.price) || originalPrice;
                const hasDiscount = originalPrice > sellingPrice;
                const lineTotal = sellingPrice * item.quantity;

                return (
                  <div
                    key={item.variantId || `${item.productId}-${idx}`}
                    className="flex justify-between gap-4 text-sm"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-ink truncate">{item.name}</p>
                      {(item.size || item.color) ? (
                        <p className="text-ink-muted text-xs">
                          {[item.size, item.color].filter(Boolean).join(' • ')}
                        </p>
                      ) : null}
                      <div className="text-xs mt-1">
                        <span className="text-ink-muted">Qty: {item.quantity}</span>
                        {hasDiscount ? (
                          <span className="ml-2">
                            <span className="line-through text-ink-muted/70">
                              {formatCurrency(originalPrice)}
                            </span>
                            <span className="ml-1.5 text-accent-gold font-medium">
                              {formatCurrency(sellingPrice)}
                            </span>
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-semibold text-ink">{formatCurrency(lineTotal)}</p>
                      {hasDiscount ? (
                        <p className="text-xs text-accent-gold">
                          Save {formatCurrency((originalPrice - sellingPrice) * item.quantity)}
                        </p>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>

            <dl className="space-y-2.5 text-sm">
              {(() => {
                const totalOriginal = items.reduce((sum, item) => {
                  const orig = Number(item.originalPrice) || Number(item.price) || 0;
                  return sum + orig * item.quantity;
                }, 0);
                const totalDiscount = totalOriginal - subtotal;
                const hasDiscount = totalDiscount > 0;

                return (
                  <>
                    {hasDiscount ? (
                      <>
                        <div className="flex justify-between text-ink-muted">
                          <dt>Original Total</dt>
                          <dd className="line-through text-ink-muted/70">
                            {formatCurrency(totalOriginal)}
                          </dd>
                        </div>
                        <div className="flex justify-between text-accent-gold">
                          <dt>Discount</dt>
                          <dd className="font-medium">-{formatCurrency(totalDiscount)}</dd>
                        </div>
                      </>
                    ) : null}
                    <div className="flex justify-between text-ink-muted">
                      <dt>Subtotal</dt>
                      <dd className="text-ink font-medium">{formatCurrency(subtotal)}</dd>
                    </div>
                  </>
                );
              })()}
              <div className="flex justify-between text-ink-muted">
                <dt>Delivery</dt>
                <dd className={deliveryCharge === 0 ? 'text-accent-gold font-medium' : 'text-ink'}>
                  {deliveryCharge === 0 ? 'FREE' : formatCurrency(deliveryCharge)}
                </dd>
              </div>
              <div className="flex justify-between text-lg font-bold text-ink border-t border-line pt-3">
                <dt>Total</dt>
                <dd>{formatCurrency(total)}</dd>
              </div>
            </dl>

            <div className="space-y-3 pt-1">
              <button
                type="button"
                onClick={handlePlaceOrder}
                disabled={submitting}
                className="w-full min-h-12 bg-[#D4AF37] text-[#070709] px-6 py-3 text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#E6C35A] transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader className="w-4 h-4" aria-hidden="true" />
                    <span>Placing Order...</span>
                  </>
                ) : (
                  <>
                    <MessageCircle className="w-4 h-4" aria-hidden="true" />
                    <span>Place Order via WhatsApp</span>
                  </>
                )}
              </button>

              <p className="text-xs text-ink-muted text-center">
                Order details will be sent to WhatsApp
              </p>
            </div>
          </aside>
        </div>
      </main>

      <Footer />
    </div>
  );
}

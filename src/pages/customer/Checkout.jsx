/**
 * Checkout Page - Clean Rebuild
 * Simple, reliable checkout with WhatsApp integration
 */

import { useState, useMemo, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ShoppingBag, AlertCircle, MessageCircle, Loader, Edit2, Check } from 'lucide-react';
import Header from '../../components/common/Header';
import Footer from '../../components/common/Footer';
import LoadingScreen from '../../components/common/LoadingScreen';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { createWhatsAppOrder } from '../../services/orderService';
import { calculateDeliveryCharge } from '../../config/store';
import { formatCurrency } from '../../utils/formatters';

export default function Checkout() {
  useDocumentTitle('Checkout - Street Theory');
  
  const navigate = useNavigate();
  const { userProfile, saveDefaultAddress } = useAuth();
  const { items, loading: cartLoading, subtotal, clearCart } = useCart();
  
  // Check if user has saved address
  const hasSavedAddress = Boolean(
    userProfile?.defaultAddress?.fullName &&
    userProfile?.defaultAddress?.mobileNumber &&
    userProfile?.defaultAddress?.houseAddress &&
    userProfile?.defaultAddress?.city &&
    userProfile?.defaultAddress?.state &&
    userProfile?.defaultAddress?.pincode
  );
  
  const [isEditingAddress, setIsEditingAddress] = useState(!hasSavedAddress);
  
  // Form state
  const [deliveryAddress, setDeliveryAddress] = useState({
    fullName: '',
    mobileNumber: '',
    houseAddress: '',
    area: '',
    city: '',
    state: '',
    pincode: '',
  });
  
  // Load saved address when component mounts
  useEffect(() => {
    if (userProfile) {
      if (hasSavedAddress) {
        setDeliveryAddress({
          fullName: userProfile.defaultAddress.fullName || '',
          mobileNumber: userProfile.defaultAddress.mobileNumber || '',
          houseAddress: userProfile.defaultAddress.houseAddress || '',
          area: userProfile.defaultAddress.area || '',
          city: userProfile.defaultAddress.city || '',
          state: userProfile.defaultAddress.state || '',
          pincode: userProfile.defaultAddress.pincode || '',
        });
      } else {
        setDeliveryAddress(prev => ({
          ...prev,
          fullName: userProfile.name || '',
          mobileNumber: userProfile.phone || userProfile.mobileNumber || '',
        }));
      }
    }
  }, [userProfile, hasSavedAddress]);
  
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  
  // Calculate totals
  const deliveryCharge = useMemo(() => calculateDeliveryCharge(subtotal), [subtotal]);
  const total = useMemo(() => subtotal + deliveryCharge, [subtotal, deliveryCharge]);
  
  // Handle form field change
  const handleChange = (field, value) => {
    setDeliveryAddress(prev => ({ ...prev, [field]: value }));
    // Clear field error when user types
    if (errors[field]) {
      setErrors(prev => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    setSubmitError('');
  };
  
  // Validate form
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
  
  // Handle order submission
  const handlePlaceOrder = async () => {
    try {
      // Validate form
      const validationErrors = validateForm();
      if (Object.keys(validationErrors).length > 0) {
        setErrors(validationErrors);
        // Scroll to first error
        const firstErrorField = Object.keys(validationErrors)[0];
        document.getElementById(firstErrorField)?.scrollIntoView({ 
          behavior: 'smooth', 
          block: 'center' 
        });
        return;
      }
      
      // Check cart
      if (!items || items.length === 0) {
        setSubmitError('Your cart is empty');
        return;
      }
      
      setSubmitting(true);
      setSubmitError('');
      
      // Save address to user profile for future use
      try {
        await saveDefaultAddress(deliveryAddress);
      } catch (err) {
        console.error('Failed to save address:', err);
        // Continue with order even if address save fails
      }
      
      // Create order and get WhatsApp URL
      const result = await createWhatsAppOrder(items, deliveryAddress, userProfile);
      
      if (!result.success) {
        throw new Error(result.error || 'Failed to create order');
      }
      
      // Clear cart
      await clearCart();
      
      // Open WhatsApp
      window.open(result.whatsappUrl, '_blank');
      
      // Redirect to orders page
      setTimeout(() => {
        navigate('/customer/orders');
      }, 1000);
      
    } catch (error) {
      console.error('Order placement failed:', error);
      setSubmitError(error.message || 'Failed to place order. Please try again.');
      setSubmitting(false);
    }
  };
  
  // Loading state
  if (cartLoading) {
    return <LoadingScreen message="Loading checkout..." />;
  }
  
  // Empty cart
  if (!items || items.length === 0) {
    return (
      <>
        <Header />
        <main className="min-h-screen bg-gray-50 py-12">
          <div className="container mx-auto px-4 max-w-2xl text-center">
            <ShoppingBag className="w-16 h-16 mx-auto text-gray-400 mb-4" />
            <h1 className="text-2xl font-bold text-gray-900 mb-2">Your Cart is Empty</h1>
            <p className="text-gray-600 mb-6">Add some products to checkout</p>
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 bg-black text-white px-6 py-3 rounded-lg hover:bg-gray-800 transition-colors"
            >
              Continue Shopping
            </Link>
          </div>
        </main>
        <Footer />
      </>
    );
  }
  
  return (
    <>
      <Header />
      
      <main className="min-h-screen bg-gray-50 py-8">
        <div className="container mx-auto px-4 max-w-6xl">
          
          {/* Header */}
          <div className="mb-8">
            <Link
              to="/cart"
              className="inline-flex items-center gap-2 text-gray-600 hover:text-black transition-colors mb-4"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Cart
            </Link>
            <h1 className="text-3xl font-bold text-gray-900">Checkout</h1>
          </div>
          
          <div className="grid lg:grid-cols-3 gap-8">
            
            {/* Left: Delivery Form */}
            <div className="lg:col-span-2">
              <div className="bg-white rounded-lg shadow-sm p-6">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-bold text-gray-900">Delivery Address</h2>
                  {hasSavedAddress && !isEditingAddress && (
                    <button
                      onClick={() => setIsEditingAddress(true)}
                      className="inline-flex items-center gap-2 text-sm text-blue-600 hover:text-blue-700"
                    >
                      <Edit2 className="w-4 h-4" />
                      Edit Address
                    </button>
                  )}
                </div>
                
                {submitError && (
                  <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
                    <p className="text-sm text-red-800">{submitError}</p>
                  </div>
                )}
                
                {/* Show saved address */}
                {hasSavedAddress && !isEditingAddress ? (
                  <div className="space-y-4">
                    <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                      <div className="space-y-2">
                        <p className="font-medium text-gray-900">{deliveryAddress.fullName}</p>
                        <p className="text-gray-700">{deliveryAddress.mobileNumber}</p>
                        <p className="text-gray-700">{deliveryAddress.houseAddress}</p>
                        {deliveryAddress.area && (
                          <p className="text-gray-700">{deliveryAddress.area}</p>
                        )}
                        <p className="text-gray-700">
                          {deliveryAddress.city}, {deliveryAddress.state} - {deliveryAddress.pincode}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 px-4 py-2 rounded-lg">
                      <Check className="w-4 h-4" />
                      Using saved delivery address
                    </div>
                  </div>
                ) : (
                  /* Show form */
                <div className="space-y-4">
                  
                  {/* Full Name */}
                  <div>
                    <label htmlFor="fullName" className="block text-sm font-medium text-gray-700 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      id="fullName"
                      value={deliveryAddress.fullName}
                      onChange={(e) => handleChange('fullName', e.target.value)}
                      className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-black focus:border-black ${
                        errors.fullName ? 'border-red-500' : 'border-gray-300'
                      }`}
                      placeholder="Enter your full name"
                      disabled={submitting}
                    />
                    {errors.fullName && (
                      <p className="mt-1 text-sm text-red-600">{errors.fullName}</p>
                    )}
                  </div>
                  
                  {/* Mobile Number */}
                  <div>
                    <label htmlFor="mobileNumber" className="block text-sm font-medium text-gray-700 mb-1">
                      Mobile Number *
                    </label>
                    <input
                      type="tel"
                      id="mobileNumber"
                      value={deliveryAddress.mobileNumber}
                      onChange={(e) => handleChange('mobileNumber', e.target.value)}
                      className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-black focus:border-black ${
                        errors.mobileNumber ? 'border-red-500' : 'border-gray-300'
                      }`}
                      placeholder="10-digit mobile number"
                      disabled={submitting}
                    />
                    {errors.mobileNumber && (
                      <p className="mt-1 text-sm text-red-600">{errors.mobileNumber}</p>
                    )}
                  </div>
                  
                  {/* House Address */}
                  <div>
                    <label htmlFor="houseAddress" className="block text-sm font-medium text-gray-700 mb-1">
                      House/Flat/Building *
                    </label>
                    <input
                      type="text"
                      id="houseAddress"
                      value={deliveryAddress.houseAddress}
                      onChange={(e) => handleChange('houseAddress', e.target.value)}
                      className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-black focus:border-black ${
                        errors.houseAddress ? 'border-red-500' : 'border-gray-300'
                      }`}
                      placeholder="House number, building name"
                      disabled={submitting}
                    />
                    {errors.houseAddress && (
                      <p className="mt-1 text-sm text-red-600">{errors.houseAddress}</p>
                    )}
                  </div>
                  
                  {/* Area */}
                  <div>
                    <label htmlFor="area" className="block text-sm font-medium text-gray-700 mb-1">
                      Area/Locality (Optional)
                    </label>
                    <input
                      type="text"
                      id="area"
                      value={deliveryAddress.area}
                      onChange={(e) => handleChange('area', e.target.value)}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black"
                      placeholder="Area, street, sector"
                      disabled={submitting}
                    />
                  </div>
                  
                  {/* City, State, Pincode */}
                  <div className="grid md:grid-cols-3 gap-4">
                    
                    {/* City */}
                    <div>
                      <label htmlFor="city" className="block text-sm font-medium text-gray-700 mb-1">
                        City *
                      </label>
                      <input
                        type="text"
                        id="city"
                        value={deliveryAddress.city}
                        onChange={(e) => handleChange('city', e.target.value)}
                        className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-black focus:border-black ${
                          errors.city ? 'border-red-500' : 'border-gray-300'
                        }`}
                        placeholder="City"
                        disabled={submitting}
                      />
                      {errors.city && (
                        <p className="mt-1 text-sm text-red-600">{errors.city}</p>
                      )}
                    </div>
                    
                    {/* State */}
                    <div>
                      <label htmlFor="state" className="block text-sm font-medium text-gray-700 mb-1">
                        State *
                      </label>
                      <input
                        type="text"
                        id="state"
                        value={deliveryAddress.state}
                        onChange={(e) => handleChange('state', e.target.value)}
                        className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-black focus:border-black ${
                          errors.state ? 'border-red-500' : 'border-gray-300'
                        }`}
                        placeholder="State"
                        disabled={submitting}
                      />
                      {errors.state && (
                        <p className="mt-1 text-sm text-red-600">{errors.state}</p>
                      )}
                    </div>
                    
                    {/* Pincode */}
                    <div>
                      <label htmlFor="pincode" className="block text-sm font-medium text-gray-700 mb-1">
                        Pincode *
                      </label>
                      <input
                        type="text"
                        id="pincode"
                        value={deliveryAddress.pincode}
                        onChange={(e) => handleChange('pincode', e.target.value)}
                        className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-black focus:border-black ${
                          errors.pincode ? 'border-red-500' : 'border-gray-300'
                        }`}
                        placeholder="6-digit"
                        disabled={submitting}
                      />
                      {errors.pincode && (
                        <p className="mt-1 text-sm text-red-600">{errors.pincode}</p>
                      )}
                    </div>
                  </div>
                  
                </div>
                )}
              </div>
            </div>
            
            {/* Right: Order Summary */}
            <div className="lg:col-span-1">
              <div className="bg-white rounded-lg shadow-sm p-6 sticky top-4">
                <h2 className="text-xl font-bold text-gray-900 mb-4">Order Summary</h2>
                
                {/* Items */}
                <div className="space-y-3 mb-4 border-b pb-4">
                  {items.map((item, idx) => {
                    const originalPrice = Number(item.originalPrice) || Number(item.price) || 0;
                    const sellingPrice = Number(item.sellingPrice) || Number(item.price) || originalPrice;
                    const hasDiscount = originalPrice > sellingPrice;
                    const lineTotal = sellingPrice * item.quantity;
                    
                    return (
                      <div key={idx} className="flex justify-between text-sm">
                        <div className="flex-1">
                          <p className="font-medium text-gray-900">{item.name}</p>
                          {(item.size || item.color) && (
                            <p className="text-gray-600 text-xs">
                              {[item.size, item.color].filter(Boolean).join(' • ')}
                            </p>
                          )}
                          <div className="text-xs mt-1">
                            <span className="text-gray-600">Qty: {item.quantity}</span>
                            {hasDiscount && (
                              <span className="ml-2">
                                <span className="line-through text-gray-400">{formatCurrency(originalPrice)}</span>
                                <span className="ml-1 text-green-600 font-medium">{formatCurrency(sellingPrice)}</span>
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="ml-2 text-right">
                          <p className="font-medium text-gray-900">{formatCurrency(lineTotal)}</p>
                          {hasDiscount && (
                            <p className="text-xs text-green-600">
                              Save {formatCurrency((originalPrice - sellingPrice) * item.quantity)}
                            </p>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
                
                {/* Totals */}
                <div className="space-y-2 mb-6">
                  {(() => {
                    const totalOriginal = items.reduce((sum, item) => {
                      const orig = Number(item.originalPrice) || Number(item.price) || 0;
                      return sum + (orig * item.quantity);
                    }, 0);
                    const totalDiscount = totalOriginal - subtotal;
                    const hasDiscount = totalDiscount > 0;
                    
                    return (
                      <>
                        {hasDiscount && (
                          <>
                            <div className="flex justify-between text-sm">
                              <span className="text-gray-600">Original Total</span>
                              <span className="text-gray-400 line-through">{formatCurrency(totalOriginal)}</span>
                            </div>
                            <div className="flex justify-between text-sm">
                              <span className="text-green-600">Discount</span>
                              <span className="text-green-600 font-medium">-{formatCurrency(totalDiscount)}</span>
                            </div>
                          </>
                        )}
                        <div className="flex justify-between text-sm">
                          <span className="text-gray-600">Subtotal</span>
                          <span className="text-gray-900 font-medium">{formatCurrency(subtotal)}</span>
                        </div>
                      </>
                    );
                  })()}
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600">Delivery</span>
                    <span className="text-gray-900">
                      {deliveryCharge === 0 ? 'FREE' : formatCurrency(deliveryCharge)}
                    </span>
                  </div>
                  <div className="flex justify-between text-lg font-bold border-t pt-2">
                    <span>Total</span>
                    <span>{formatCurrency(total)}</span>
                  </div>
                </div>
                
                {/* Place Order Button */}
                <button
                  onClick={handlePlaceOrder}
                  disabled={submitting}
                  className="w-full bg-black text-white py-3 rounded-lg font-medium hover:bg-gray-800 transition-colors disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {submitting ? (
                    <>
                      <Loader className="w-5 h-5 animate-spin" />
                      Placing Order...
                    </>
                  ) : (
                    <>
                      <MessageCircle className="w-5 h-5" />
                      Place Order via WhatsApp
                    </>
                  )}
                </button>
                
                <p className="text-xs text-gray-600 text-center mt-3">
                  Order details will be sent to WhatsApp
                </p>
              </div>
            </div>
            
          </div>
        </div>
      </main>
      
      <Footer />
    </>
  );
}

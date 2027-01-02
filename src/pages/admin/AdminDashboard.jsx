import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Box,
  FolderTree,
  PackageCheck,
  Plus,
  Shirt,
  Users,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import DashboardCard from '../../components/admin/DashboardCard';
import { subscribeToAllCategoriesAdmin } from '../../services/categoryService';
import { subscribeToAllCustomersAdmin } from '../../services/customerService';
import { subscribeToAllOrdersAdmin } from '../../services/orderService';
import { subscribeToAllProductsAdmin } from '../../services/productService';
import { getReadableFirebaseError } from '../../utils/firebaseErrors';
import { formatCurrency, formatTimestamp } from '../../utils/formatters';

export default function AdminDashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [orders, setOrders] = useState([]);
  const [customers, setCustomers] = useState([]);

  useEffect(() => {
    let active = true;
    const settled = {
      products: false,
      categories: false,
      orders: false,
      customers: false,
    };

    const checkSettled = () => {
      if (
        active &&
        settled.products &&
        settled.categories &&
        settled.orders &&
        settled.customers
      ) {
        setLoading(false);
      }
    };

    const handleSubError = (key) => (err) => {
      if (!active) return;
      settled[key] = true;
      setError(getReadableFirebaseError(err, 'Unable to load dashboard data from Firestore.'));
      checkSettled();
    };

    const unsubProducts = subscribeToAllProductsAdmin((list) => {
      if (!active) return;
      setProducts(list);
      setError('');
      settled.products = true;
      checkSettled();
    }, handleSubError('products'));

    const unsubCategories = subscribeToAllCategoriesAdmin((list) => {
      if (!active) return;
      setCategories(list);
      settled.categories = true;
      checkSettled();
    }, handleSubError('categories'));

    const unsubOrders = subscribeToAllOrdersAdmin((list) => {
      if (!active) return;
      setOrders(list);
      settled.orders = true;
      checkSettled();
    }, handleSubError('orders'));

    const unsubCustomers = subscribeToAllCustomersAdmin((list) => {
      if (!active) return;
      setCustomers(list);
      settled.customers = true;
      checkSettled();
    }, handleSubError('customers'));

    return () => {
      active = false;
      unsubProducts();
      unsubCategories();
      unsubOrders();
      unsubCustomers();
    };
  }, []);

  const liveProducts = products.filter((p) => p.status !== 'deleted');
  const recentOrders = orders.slice(0, 5);
  const recentProducts = liveProducts.slice(0, 5);
  const activeProductsCount = liveProducts.filter((p) => p.status === 'active').length;
  const totalVariantsCount = liveProducts.reduce((sum, p) => sum + (p.variants?.length || 0), 0);
  const activeCategoriesCount = categories.filter((c) => c.isActive).length;

  return (
    <AdminLayout
      title="Dashboard"
      subtitle="Overview"
      actions={
        <Link
          to="/admin/products?new=1"
          className="inline-flex items-center gap-2 min-h-10 bg-[#D4AF37] text-[#070709] px-4 text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#E6C35A] transition-colors"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Quick Add Product</span>
        </Link>
      }
    >
      <div className="space-y-6 sm:space-y-8">
        {error ? (
          <div role="alert" className="border border-red-500/60 bg-red-950/40 p-4 text-sm text-red-200">
            {error}
          </div>
        ) : null}

        {/* KPI Cards */}
        <section aria-label="Store Statistics" className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <DashboardCard
            label="Total Products"
            value={loading ? '—' : liveProducts.length}
            helperText={loading ? 'Loading...' : `${activeProductsCount} active · ${totalVariantsCount} SKUs`}
            icon={Box}
          />
          <DashboardCard
            label="Total Categories"
            value={loading ? '—' : categories.length}
            helperText={loading ? 'Loading...' : `${activeCategoriesCount} active categories`}
            icon={FolderTree}
          />
          <DashboardCard
            label="Total Customers"
            value={loading ? '—' : customers.length}
            helperText={loading ? 'Loading...' : 'Registered accounts'}
            icon={Users}
          />
          <DashboardCard
            label="Total Orders"
            value={loading ? '—' : orders.length}
            helperText={loading ? 'Loading...' : 'WhatsApp & storefront orders'}
            icon={PackageCheck}
          />
        </section>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {/* Recent Orders */}
          <section className="border border-[#272730] bg-[#111115]">
            <div className="flex items-center justify-between gap-3 border-b border-[#272730] px-5 py-4">
              <h2 className="text-xs font-semibold tracking-[0.18em] uppercase text-white">
                Recent Orders
              </h2>
              <Link
                to="/admin/orders"
                className="inline-flex items-center gap-1 text-xs font-medium tracking-[0.14em] uppercase text-[#D4AF37] hover:text-[#E6C35A] transition-colors"
              >
                <span>View All</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {loading ? (
              <div className="p-6 text-xs text-neutral-400">Loading recent orders...</div>
            ) : recentOrders.length === 0 ? (
              <div className="p-8 text-center text-xs text-neutral-400">
                No customer orders recorded in Firestore yet.
              </div>
            ) : (
              <>
                {/* Mobile Order Cards */}
                <ul className="md:hidden divide-y divide-[#24242C]">
                  {recentOrders.map((order) => (
                    <li key={order.orderId} className="p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[#D4AF37] truncate">{order.orderId}</span>
                        <span className="inline-block border border-[#383846] bg-[#18181F] text-white px-2 py-0.5 text-[10px] uppercase tracking-[0.12em]">
                          {order.statusLabel}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-white truncate">{order.customerName}</span>
                        <span className="font-semibold text-white shrink-0">
                          {formatCurrency(order.totalAmount)}
                        </span>
                      </div>
                      <p className="text-[11px] text-neutral-400">{formatTimestamp(order.createdAt)}</p>
                    </li>
                  ))}
                </ul>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-[#272730] bg-[#18181F] text-[10px] font-semibold tracking-[0.16em] uppercase text-neutral-300">
                        <th scope="col" className="py-3 px-4">Order ID</th>
                        <th scope="col" className="py-3 px-4">Customer</th>
                        <th scope="col" className="py-3 px-4">Total</th>
                        <th scope="col" className="py-3 px-4">Date</th>
                        <th scope="col" className="py-3 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#24242C] text-xs text-white">
                      {recentOrders.map((order) => (
                        <tr key={order.orderId} className="hover:bg-[#1A1A22] transition-colors">
                          <td className="py-3 px-4 font-mono text-[#D4AF37] truncate max-w-28">{order.orderId}</td>
                          <td className="py-3 px-4 font-medium">{order.customerName}</td>
                          <td className="py-3 px-4 font-medium">{formatCurrency(order.totalAmount)}</td>
                          <td className="py-3 px-4 text-neutral-400">
                            {formatTimestamp(order.createdAt)}
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-block border border-[#383846] bg-[#18181F] text-white px-2 py-0.5 text-[10px] uppercase tracking-[0.12em]">
                              {order.statusLabel}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>

          {/* Recently Added Products */}
          <section className="border border-[#272730] bg-[#111115]">
            <div className="flex items-center justify-between gap-3 border-b border-[#272730] px-5 py-4">
              <h2 className="text-xs font-semibold tracking-[0.18em] uppercase text-white">
                Recently Added Products
              </h2>
              <Link
                to="/admin/products"
                className="inline-flex items-center gap-1 text-xs font-medium tracking-[0.14em] uppercase text-[#D4AF37] hover:text-[#E6C35A] transition-colors"
              >
                <span>Manage All</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {loading ? (
              <div className="p-6 text-xs text-neutral-400">Loading recent products...</div>
            ) : recentProducts.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-xs text-neutral-400">No products created yet.</p>
                <Link
                  to="/admin/products?new=1"
                  className="inline-flex items-center gap-2 min-h-9 bg-[#D4AF37] text-[#070709] px-4 text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#E6C35A] transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add First Product</span>
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-[#24242C]">
                {recentProducts.map((product) => (
                  <li key={product.productId} className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-[#1A1A22] transition-colors">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-12 w-10 border border-[#2F2F3A] bg-[#18181F] shrink-0 overflow-hidden flex items-center justify-center">
                        {product.primaryImage ? (
                          <img
                            src={product.primaryImage}
                            alt={product.productName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Shirt className="h-4 w-4 text-neutral-500" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{product.productName}</p>
                        <p className="text-xs text-neutral-400">
                          {product.categoryLabel} · {product.productCode} · Stock: {product.stockQuantity}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 space-y-1">
                      <p className="text-sm font-medium text-white">
                        {product.effectivePrice > 0 ? formatCurrency(product.effectivePrice) : '—'}
                      </p>
                      <span
                        className={`inline-block border px-2 py-0.5 text-[10px] uppercase tracking-[0.12em] ${
                          product.status === 'active'
                            ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#D4AF37]'
                            : 'border-[#383846] bg-[#18181F] text-neutral-300'
                        }`}
                      >
                        {product.status}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </AdminLayout>
  );
}

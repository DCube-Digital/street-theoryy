import { useEffect, useMemo, useState } from 'react';
import { Eye, Search, Users, X } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import {
  fetchCustomerOrderHistoryAdmin,
  subscribeToAllCustomersAdmin,
} from '../../services/customerService';
import { getReadableFirebaseError } from '../../utils/firebaseErrors';
import { formatCurrency, formatTimestamp } from '../../utils/formatters';

export default function CustomersPage() {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [customerOrders, setCustomerOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  useEffect(() => {
    let active = true;

    const unsubscribe = subscribeToAllCustomersAdmin(
      (list) => {
        if (!active) return;
        setCustomers(list);
        setError('');
        setLoading(false);
      },
      (err) => {
        if (!active) return;
        setError(getReadableFirebaseError(err, 'Unable to load customer accounts.'));
        setLoading(false);
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) =>
      `${c.name} ${c.email} ${c.phone} ${c.customerId}`.toLowerCase().includes(q),
    );
  }, [customers, searchQuery]);

  const handleOpenCustomer = async (customer) => {
    setSelectedCustomer(customer);
    setCustomerOrders([]);
    setLoadingOrders(true);
    try {
      const orders = await fetchCustomerOrderHistoryAdmin(customer.uid);
      setCustomerOrders(orders);
    } catch {
      setCustomerOrders([]);
    } finally {
      setLoadingOrders(false);
    }
  };

  return (
    <AdminLayout title="Customers" subtitle="Customer Directory">
      <div className="space-y-6">
        {error ? (
          <div role="alert" className="border border-red-500/60 bg-red-950/40 p-4 text-xs text-red-200">
            {error}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <search className="flex-1 min-w-64 max-w-md">
            <div className="relative flex items-center">
              <Search
                className="h-4 w-4 text-neutral-400 absolute left-3 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="admin-customer-search" className="visually-hidden">
                Search customers
              </label>
              <input
                id="admin-customer-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, email, phone, or customer ID..."
                className="w-full min-h-11 border border-[#2F2F3A] bg-[#18181F] pl-10 pr-3 text-sm text-white placeholder:text-neutral-500 focus:border-[#D4AF37]"
              />
            </div>
          </search>

          <p className="text-xs tracking-[0.14em] uppercase text-[#D4AF37]">
            {filteredCustomers.length} {filteredCustomers.length === 1 ? 'Customer' : 'Customers'}
          </p>
        </div>

        {loading ? (
          <div className="border border-[#272730] bg-[#111115] p-10 text-center text-xs text-neutral-400">
            Loading registered customers...
          </div>
        ) : filteredCustomers.length === 0 ? (
          <div className="border border-[#272730] bg-[#111115] p-12 text-center space-y-3">
            <Users className="h-8 w-8 mx-auto text-[#D4AF37]/70" aria-hidden="true" />
            <h2 className="text-sm font-medium tracking-[0.14em] uppercase text-white">
              No Customers Found
            </h2>
            <p className="text-xs text-neutral-400 max-w-md mx-auto">
              Customer accounts appear here automatically once users sign in via Google on the
              storefront.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Customer Cards (< md) */}
            <div className="md:hidden space-y-3">
              {filteredCustomers.map((customer) => (
                <article
                  key={customer.uid}
                  className="border border-[#272730] bg-[#111115] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{customer.name}</p>
                      <p className="text-[11px] font-mono text-[#D4AF37]">
                        {customer.customerId || '—'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenCustomer(customer)}
                      aria-label={`View details for ${customer.name}`}
                      className="inline-flex h-10 w-10 items-center justify-center border border-[#383846] bg-[#18181F] text-white hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors cursor-pointer shrink-0"
                    >
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="text-xs text-neutral-300 space-y-1 border-t border-[#24242C] pt-2.5">
                    <p className="break-all text-neutral-200">{customer.email || '—'}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-400">
                      <span className="font-mono">{customer.phone || '—'}</span>
                      <span>{formatTimestamp(customer.createdAt)}</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop Customers Table (md+) */}
            <div
              tabIndex={0}
              role="region"
              aria-label="Registered customers table"
              className="hidden md:block border border-[#272730] bg-[#111115] overflow-x-auto"
            >
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-[#272730] bg-[#18181F] text-[11px] font-semibold tracking-[0.16em] uppercase text-neutral-300">
                    <th scope="col" className="py-3.5 px-4">Customer Name</th>
                    <th scope="col" className="py-3.5 px-4">Customer ID</th>
                    <th scope="col" className="py-3.5 px-4">Email</th>
                    <th scope="col" className="py-3.5 px-4">Phone Number</th>
                    <th scope="col" className="py-3.5 px-4">Registration Date</th>
                    <th scope="col" className="py-3.5 px-4 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#24242C] text-sm text-white">
                  {filteredCustomers.map((customer) => (
                    <tr key={customer.uid} className="hover:bg-[#1A1A22] transition-colors">
                      <td className="py-3.5 px-4 font-medium text-white">{customer.name}</td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#D4AF37]">
                        {customer.customerId || '—'}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-neutral-200">{customer.email || '—'}</td>
                      <td className="py-3.5 px-4 text-xs text-neutral-300 font-mono">{customer.phone || '—'}</td>
                      <td className="py-3.5 px-4 text-xs text-neutral-400">
                        {formatTimestamp(customer.createdAt)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleOpenCustomer(customer)}
                          aria-label={`View details for ${customer.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center border border-[#383846] bg-[#18181F] text-white hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Customer Details & Order History Modal */}
      {selectedCustomer ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-2.5 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-detail-title"
        >
          <div className="w-full max-w-2xl max-h-[92dvh] overflow-y-auto overscroll-contain border border-[#D4AF37]/40 bg-[#111115] p-4 sm:p-6 space-y-5 text-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#272730] pb-4">
              <div>
                <p className="text-[11px] font-mono text-[#D4AF37]">
                  {selectedCustomer.customerId || selectedCustomer.uid}
                </p>
                <h2
                  id="customer-detail-title"
                  className="text-xl font-medium tracking-[0.08em] uppercase text-white"
                >
                  {selectedCustomer.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                aria-label="Close customer details"
                className="inline-flex h-8 w-8 items-center justify-center border border-[#383846] bg-[#18181F] text-white hover:border-white transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 border border-[#272730] bg-[#18181F] p-4 text-xs">
              <div>
                <dt className="uppercase tracking-[0.14em] text-neutral-400">Email</dt>
                <dd className="mt-1 font-medium text-white break-all">
                  {selectedCustomer.email || '—'}
                </dd>
              </div>
              <div>
                <dt className="uppercase tracking-[0.14em] text-neutral-400">Phone</dt>
                <dd className="mt-1 text-white font-mono">{selectedCustomer.phone || '—'}</dd>
              </div>
              <div>
                <dt className="uppercase tracking-[0.14em] text-neutral-400">Registered</dt>
                <dd className="mt-1 text-white">{formatTimestamp(selectedCustomer.createdAt)}</dd>
              </div>
              <div>
                <dt className="uppercase tracking-[0.14em] text-neutral-400">Account Status</dt>
                <dd className="mt-1 text-[#D4AF37] font-semibold uppercase tracking-[0.12em]">
                  {selectedCustomer.isActive ? 'Active' : 'Inactive'}
                </dd>
              </div>
              {selectedCustomer.defaultAddress ? (
                <div className="sm:col-span-2">
                  <dt className="uppercase tracking-[0.14em] text-neutral-400">Default Address</dt>
                  <dd className="mt-1 text-white leading-relaxed">
                    {[
                      selectedCustomer.defaultAddress.houseAddress || selectedCustomer.defaultAddress.line1,
                      selectedCustomer.defaultAddress.area,
                      selectedCustomer.defaultAddress.city,
                      selectedCustomer.defaultAddress.state,
                      selectedCustomer.defaultAddress.pincode,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </dd>
                </div>
              ) : null}
            </dl>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold tracking-[0.16em] uppercase text-white">
                Order History
              </h3>

              {loadingOrders ? (
                <p className="text-xs text-neutral-400 py-4">Loading customer orders...</p>
              ) : customerOrders.length === 0 ? (
                <p className="border border-[#272730] bg-[#18181F] p-4 text-xs text-neutral-400">
                  No orders found for this customer.
                </p>
              ) : (
                <ul className="divide-y divide-[#24242C] border border-[#272730] bg-[#16161C]">
                  {customerOrders.map((order) => (
                    <li
                      key={order.orderId}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs"
                    >
                      <div className="space-y-0.5">
                        <p className="font-mono text-[#D4AF37]">#{order.orderId}</p>
                        <p className="text-neutral-400">
                          {formatTimestamp(order.createdAt)} · {order.totalQuantity} item(s)
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="border border-[#383846] bg-[#18181F] text-white px-2 py-0.5 text-[10px] uppercase tracking-[0.12em]">
                          {order.statusLabel}
                        </span>
                        <span className="font-semibold text-white">
                          {formatCurrency(order.totalAmount)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </AdminLayout>
  );
}

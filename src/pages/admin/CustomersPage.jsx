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
          <div role="alert" className="border border-black bg-neutral-100 p-4 text-xs text-black">
            {error}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="relative flex-1 min-w-64 max-w-md flex items-center">
            <Search
              className="h-4 w-4 text-neutral-500 absolute left-3 pointer-events-none"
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
              className="w-full min-h-11 border border-black bg-white pl-10 pr-3 text-sm text-black placeholder:text-neutral-500"
            />
          </div>

          <p className="text-xs tracking-[0.14em] uppercase text-neutral-600">
            {filteredCustomers.length} {filteredCustomers.length === 1 ? 'Customer' : 'Customers'}
          </p>
        </div>

        {loading ? (
          <div className="border border-neutral-200 bg-white p-10 text-center text-xs text-neutral-600">
            Loading registered customers...
          </div>
        ) : filteredCustomers.length === 0 ? (
          <div className="border border-neutral-200 bg-white p-12 text-center space-y-3">
            <Users className="h-8 w-8 mx-auto text-neutral-500" aria-hidden="true" />
            <h2 className="text-sm font-medium tracking-[0.14em] uppercase text-black">
              No Customers Found
            </h2>
            <p className="text-xs text-neutral-600 max-w-md mx-auto">
              Customer accounts appear here automatically once users sign in via Google on the
              storefront.
            </p>
          </div>
        ) : (
          <div className="border border-neutral-200 bg-white overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[760px]">
              <thead>
                <tr className="border-b border-black bg-neutral-50 text-[11px] font-semibold tracking-[0.16em] uppercase text-black">
                  <th className="py-3.5 px-4">Customer Name</th>
                  <th className="py-3.5 px-4">Customer ID</th>
                  <th className="py-3.5 px-4">Email</th>
                  <th className="py-3.5 px-4">Phone Number</th>
                  <th className="py-3.5 px-4">Registration Date</th>
                  <th className="py-3.5 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 text-sm text-black">
                {filteredCustomers.map((customer) => (
                  <tr key={customer.uid} className="hover:bg-neutral-50 transition-colors">
                    <td className="py-3.5 px-4 font-medium text-black">{customer.name}</td>
                    <td className="py-3.5 px-4 font-mono text-xs text-neutral-700">
                      {customer.customerId || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-neutral-800">{customer.email || '—'}</td>
                    <td className="py-3.5 px-4 text-xs text-neutral-700">{customer.phone || '—'}</td>
                    <td className="py-3.5 px-4 text-xs text-neutral-700">
                      {formatTimestamp(customer.createdAt)}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleOpenCustomer(customer)}
                        aria-label={`View details for ${customer.name}`}
                        className="inline-flex h-8 w-8 items-center justify-center border border-neutral-300 bg-white text-black hover:border-black cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Customer Details & Order History Modal */}
      {selectedCustomer ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-detail-title"
        >
          <div className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto border border-black bg-white p-6 space-y-5 text-black">
            <div className="flex items-start justify-between gap-4 border-b border-neutral-200 pb-4">
              <div>
                <p className="text-[11px] font-mono text-neutral-600">
                  {selectedCustomer.customerId || selectedCustomer.uid}
                </p>
                <h2
                  id="customer-detail-title"
                  className="text-xl font-medium tracking-[0.08em] uppercase text-black"
                >
                  {selectedCustomer.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomer(null)}
                aria-label="Close customer details"
                className="inline-flex h-8 w-8 items-center justify-center border border-neutral-300 text-black hover:border-black cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 border border-neutral-200 bg-neutral-50 p-4 text-xs">
              <div>
                <dt className="uppercase tracking-[0.14em] text-neutral-500">Email</dt>
                <dd className="mt-1 font-medium text-black break-all">
                  {selectedCustomer.email || '—'}
                </dd>
              </div>
              <div>
                <dt className="uppercase tracking-[0.14em] text-neutral-500">Phone</dt>
                <dd className="mt-1 text-black">{selectedCustomer.phone || '—'}</dd>
              </div>
              <div>
                <dt className="uppercase tracking-[0.14em] text-neutral-500">Registered</dt>
                <dd className="mt-1 text-black">{formatTimestamp(selectedCustomer.createdAt)}</dd>
              </div>
              <div>
                <dt className="uppercase tracking-[0.14em] text-neutral-500">Account Status</dt>
                <dd className="mt-1 text-black uppercase tracking-[0.12em]">
                  {selectedCustomer.isActive ? 'Active' : 'Inactive'}
                </dd>
              </div>
              {selectedCustomer.defaultAddress ? (
                <div className="sm:col-span-2">
                  <dt className="uppercase tracking-[0.14em] text-neutral-500">Default Address</dt>
                  <dd className="mt-1 text-black leading-relaxed">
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
              <h3 className="text-xs font-semibold tracking-[0.16em] uppercase text-black">
                Order History
              </h3>

              {loadingOrders ? (
                <p className="text-xs text-neutral-600 py-4">Loading customer orders...</p>
              ) : customerOrders.length === 0 ? (
                <p className="border border-neutral-200 bg-neutral-50 p-4 text-xs text-neutral-600">
                  No orders found for this customer.
                </p>
              ) : (
                <ul className="divide-y divide-neutral-200 border border-neutral-200">
                  {customerOrders.map((order) => (
                    <li
                      key={order.orderId}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs"
                    >
                      <div className="space-y-0.5">
                        <p className="font-mono text-black">#{order.orderId}</p>
                        <p className="text-neutral-600">
                          {formatTimestamp(order.createdAt)} · {order.totalQuantity} item(s)
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="border border-black px-2 py-0.5 text-[10px] uppercase tracking-[0.12em]">
                          {order.statusLabel}
                        </span>
                        <span className="font-semibold text-black">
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

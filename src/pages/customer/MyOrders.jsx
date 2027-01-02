import Footer from '../../components/common/Footer';
import Header from '../../components/common/Header';
import CustomerOrdersSection from '../../components/store/CustomerOrdersSection';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';

export default function MyOrders() {
  useDocumentTitle('My Orders');

  return (
    <div className="min-h-dvh bg-canvas text-ink flex flex-col">
      <Header />

      <main id="storefront" tabIndex={-1} className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 py-6 sm:py-10">
        <CustomerOrdersSection id="my-orders-list" />
      </main>

      <Footer />
    </div>
  );
}

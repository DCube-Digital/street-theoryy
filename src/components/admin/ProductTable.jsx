import { Eye, Pencil, Shirt, Trash2 } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';

export default function ProductTable({
  products = [],
  onView,
  onEdit,
  onToggleStatus,
  onDelete,
  statusBusyId = '',
}) {
  return (
    <div
      tabIndex={0}
      role="region"
      aria-label="Products catalog table"
      className="border border-neutral-800 bg-black overflow-x-auto"
    >
      <table className="w-full text-left border-collapse min-w-[900px]">
        <thead>
          <tr className="border-b border-black bg-neutral-900 text-[11px] font-semibold tracking-[0.16em] uppercase text-white">
            <th scope="col" className="py-3.5 px-4">Product</th>
            <th scope="col" className="py-3.5 px-4">Code</th>
            <th scope="col" className="py-3.5 px-4">Category</th>
            <th scope="col" className="py-3.5 px-4">Price</th>
            <th scope="col" className="py-3.5 px-4">Colors &amp; Sizes</th>
            <th scope="col" className="py-3.5 px-4">Variants / Stock</th>
            <th scope="col" className="py-3.5 px-4">Status</th>
            <th scope="col" className="py-3.5 px-4 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-200 text-sm text-white">
          {products.map((product) => (
            <tr key={product.productId} className="hover:bg-neutral-900 transition-colors">
              <th scope="row" className="py-3.5 px-4 font-normal text-left">
                <div className="flex items-center gap-3">
                  <div className="h-14 w-11 border border-neutral-800 bg-neutral-900 shrink-0 overflow-hidden flex items-center justify-center">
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
                    <p className="font-medium text-white truncate max-w-48">{product.productName}</p>
                    <p className="text-[11px] text-neutral-500 truncate max-w-48">
                      {[product.gender, product.fit].filter(Boolean).join(' · ') || product.productId}
                    </p>
                  </div>
                </div>
              </th>
              <td className="py-3.5 px-4 font-mono text-xs">{product.productCode || '—'}</td>
              <td className="py-3.5 px-4 text-xs uppercase tracking-[0.1em]">
                {product.categoryLabel}
              </td>
              <td className="py-3.5 px-4 font-medium whitespace-nowrap text-xs">
                {product.effectivePrice > 0 ? (
                  product.hasPriceRange ? (
                    `${formatCurrency(product.minSellingPrice)} – ${formatCurrency(product.maxSellingPrice)}`
                  ) : (
                    formatCurrency(product.effectivePrice)
                  )
                ) : (
                  '—'
                )}
              </td>
              <td className="py-3.5 px-4 text-xs text-neutral-300 max-w-44">
                <div className="flex flex-wrap items-center gap-1.5 mb-1">
                  {(product.colors || []).map((c) => (
                    <span
                      key={c.colorId}
                      title={`${c.colorName}${c.isActive ? '' : ' (Inactive)'}`}
                      className="inline-flex items-center gap-1 border border-neutral-700 px-1.5 py-0.5 text-[10px]"
                    >
                      <span
                        className="h-2.5 w-2.5 border border-black shrink-0"
                        style={{ backgroundColor: c.colorCode }}
                        aria-hidden="true"
                      />
                      <span>{c.colorName}</span>
                    </span>
                  ))}
                </div>
                <p className="text-[11px] text-neutral-500 truncate">
                  {product.sizes.length > 0 ? product.sizes.join(', ') : 'No sizes'}
                </p>
              </td>
              <td className="py-3.5 px-4 font-mono text-xs whitespace-nowrap">
                {(product.variants || []).length} SKUs · {product.stockQuantity} qty
              </td>
              <td className="py-3.5 px-4">
                {product.status !== 'deleted' && onToggleStatus ? (
                  <button
                    type="button"
                    disabled={statusBusyId === product.productId}
                    onClick={() => onToggleStatus(product)}
                    title={
                      product.status === 'active'
                        ? 'Click to set Inactive (hide from storefront)'
                        : 'Click to publish as Active on storefront'
                    }
                    className={`inline-block px-2.5 py-1 text-[10px] font-medium tracking-[0.14em] uppercase border cursor-pointer disabled:opacity-50 ${
                      product.status === 'active'
                        ? 'border-black bg-black text-white hover:bg-neutral-800'
                        : 'border-black bg-black text-white hover:bg-neutral-900'
                    }`}
                  >
                    {statusBusyId === product.productId
                      ? '...'
                      : product.status === 'active'
                        ? 'Active'
                        : `${product.status} · Publish`}
                  </button>
                ) : (
                  <span
                    className={`inline-block px-2.5 py-1 text-[10px] font-medium tracking-[0.14em] uppercase border ${
                      product.status === 'active'
                        ? 'border-black bg-black text-white'
                        : 'border-black bg-black text-white'
                    }`}
                  >
                    {product.status}
                  </span>
                )}
              </td>
              <td className="py-3.5 px-4">
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => onView(product)}
                    aria-label={`View ${product.productName}`}
                    className="inline-flex h-9 w-9 items-center justify-center border border-neutral-700 bg-black text-white hover:border-black cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onEdit(product)}
                    aria-label={`Edit ${product.productName}`}
                    className="inline-flex h-9 w-9 items-center justify-center border border-neutral-700 bg-black text-white hover:border-black cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  {product.status !== 'deleted' ? (
                    <button
                      type="button"
                      onClick={() => onDelete(product)}
                      aria-label={`Soft delete ${product.productName}`}
                      className="inline-flex h-9 w-9 items-center justify-center border border-neutral-700 bg-black text-white hover:bg-black hover:text-white cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

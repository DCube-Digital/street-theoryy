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
    <>
      {/* Mobile Catalog Cards (< md) */}
      <div className="md:hidden space-y-3">
        {products.map((product) => (
          <article
            key={product.productId}
            className="border border-[#272730] bg-[#111115] p-4 space-y-3"
          >
            <div className="flex items-start gap-3">
              <div className="h-16 w-12 border border-[#2F2F3A] bg-[#18181F] shrink-0 overflow-hidden flex items-center justify-center">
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

              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-medium text-white truncate">
                    {product.productName}
                  </h3>
                  <span className="font-mono text-[11px] text-[#D4AF37] shrink-0">
                    {product.productCode || '—'}
                  </span>
                </div>
                <p className="text-[11px] uppercase tracking-[0.1em] text-neutral-400">
                  {[product.categoryLabel, product.fit].filter(Boolean).join(' · ')}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
                  <span className="font-semibold text-white">
                    {product.effectivePrice > 0
                      ? product.hasPriceRange
                        ? `${formatCurrency(product.minSellingPrice)} – ${formatCurrency(product.maxSellingPrice)}`
                        : formatCurrency(product.effectivePrice)
                      : '—'}
                  </span>
                  <span className="font-mono text-[11px] text-neutral-300">
                    {(product.variants || []).length} SKUs · {product.stockQuantity} qty
                  </span>
                </div>
              </div>
            </div>

            {product.colors?.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {product.colors.map((c) => (
                  <span
                    key={c.colorId}
                    className="inline-flex items-center gap-1 border border-[#2F2F3A] bg-[#18181F] px-2 py-0.5 text-[10px] text-neutral-200"
                  >
                    <span
                      className="h-2.5 w-2.5 border border-neutral-400 shrink-0"
                      style={{ backgroundColor: c.colorCode }}
                      aria-hidden="true"
                    />
                    <span>{c.colorName}</span>
                  </span>
                ))}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#24242C] pt-3">
              {product.status !== 'deleted' && onToggleStatus ? (
                <button
                  type="button"
                  disabled={statusBusyId === product.productId}
                  onClick={() => onToggleStatus(product)}
                  className={`min-h-9 px-3 py-1 text-[10px] font-semibold tracking-[0.14em] uppercase border transition-colors cursor-pointer disabled:opacity-50 ${
                    product.status === 'active'
                      ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#D4AF37]'
                      : 'border-[#383846] bg-[#18181F] text-neutral-300'
                  }`}
                >
                  {statusBusyId === product.productId
                    ? '...'
                    : product.status === 'active'
                      ? 'Active'
                      : `${product.status} · Publish`}
                </button>
              ) : (
                <span className="px-2.5 py-1 text-[10px] font-semibold tracking-[0.14em] uppercase border border-red-500/50 bg-red-950/40 text-red-200">
                  {product.status}
                </span>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onView(product)}
                  aria-label={`View ${product.productName}`}
                  className="inline-flex h-10 w-10 items-center justify-center border border-[#383846] bg-[#18181F] text-white hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors cursor-pointer"
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onEdit(product)}
                  aria-label={`Edit ${product.productName}`}
                  className="inline-flex h-10 w-10 items-center justify-center border border-[#383846] bg-[#18181F] text-white hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors cursor-pointer"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                </button>
                {product.status !== 'deleted' ? (
                  <button
                    type="button"
                    onClick={() => onDelete(product)}
                    aria-label={`Soft delete ${product.productName}`}
                    className="inline-flex h-10 w-10 items-center justify-center border border-[#383846] bg-[#18181F] text-neutral-300 hover:border-red-400 hover:bg-red-950/50 hover:text-red-200 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Desktop Products Table (md+) */}
      <div
        tabIndex={0}
        role="region"
        aria-label="Products catalog table"
        className="hidden md:block border border-[#272730] bg-[#111115] overflow-x-auto"
      >
        <table className="w-full text-left border-collapse min-w-[900px]">
          <thead>
            <tr className="border-b border-[#272730] bg-[#18181F] text-[11px] font-semibold tracking-[0.16em] uppercase text-neutral-300">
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
          <tbody className="divide-y divide-[#24242C] text-sm text-white">
            {products.map((product) => (
              <tr key={product.productId} className="hover:bg-[#1A1A22] transition-colors">
                <th scope="row" className="py-3.5 px-4 font-normal text-left">
                  <div className="flex items-center gap-3">
                    <div className="h-14 w-11 border border-[#2F2F3A] bg-[#18181F] shrink-0 overflow-hidden flex items-center justify-center">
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
                      <p className="text-[11px] text-neutral-400 truncate max-w-48">
                        {[product.gender, product.fit].filter(Boolean).join(' · ') || product.productId}
                      </p>
                    </div>
                  </div>
                </th>
                <td className="py-3.5 px-4 font-mono text-xs text-[#D4AF37]">{product.productCode || '—'}</td>
                <td className="py-3.5 px-4 text-xs uppercase tracking-[0.1em] text-neutral-200">
                  {product.categoryLabel}
                </td>
                <td className="py-3.5 px-4 font-medium whitespace-nowrap text-xs text-white">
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
                        className="inline-flex items-center gap-1 border border-[#2F2F3A] bg-[#18181F] px-1.5 py-0.5 text-[10px]"
                      >
                        <span
                          className="h-2.5 w-2.5 border border-neutral-400 shrink-0"
                          style={{ backgroundColor: c.colorCode }}
                          aria-hidden="true"
                        />
                        <span>{c.colorName}</span>
                      </span>
                    ))}
                  </div>
                  <p className="text-[11px] text-neutral-400 truncate">
                    {product.sizes.length > 0 ? product.sizes.join(', ') : 'No sizes'}
                  </p>
                </td>
                <td className="py-3.5 px-4 font-mono text-xs whitespace-nowrap text-neutral-200">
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
                      className={`inline-block px-2.5 py-1 text-[10px] font-semibold tracking-[0.14em] uppercase border transition-colors cursor-pointer disabled:opacity-50 ${
                        product.status === 'active'
                          ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#D4AF37] hover:bg-[#D4AF37]/25'
                          : 'border-[#383846] bg-[#18181F] text-neutral-300 hover:border-white hover:text-white'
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
                      className={`inline-block px-2.5 py-1 text-[10px] font-semibold tracking-[0.14em] uppercase border ${
                        product.status === 'deleted'
                          ? 'border-red-500/50 bg-red-950/40 text-red-200'
                          : 'border-[#383846] bg-[#18181F] text-neutral-300'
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
                      className="inline-flex h-9 w-9 items-center justify-center border border-[#383846] bg-[#18181F] text-white hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEdit(product)}
                      aria-label={`Edit ${product.productName}`}
                      className="inline-flex h-9 w-9 items-center justify-center border border-[#383846] bg-[#18181F] text-white hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    {product.status !== 'deleted' ? (
                      <button
                        type="button"
                        onClick={() => onDelete(product)}
                        aria-label={`Soft delete ${product.productName}`}
                        className="inline-flex h-9 w-9 items-center justify-center border border-[#383846] bg-[#18181F] text-neutral-300 hover:border-red-400 hover:bg-red-950/50 hover:text-red-200 transition-colors cursor-pointer"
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
    </>
  );
}

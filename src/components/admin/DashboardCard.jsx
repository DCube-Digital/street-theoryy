export default function DashboardCard({ label, value, helperText = '', icon: Icon }) {
  return (
    <div className="border border-[#272730] bg-gradient-to-br from-[#16161C] to-[#111115] p-4 sm:p-6 space-y-3 sm:space-y-4 card-hover border-gradient relative overflow-hidden group">
      {/* Subtle gold ambient sheen on hover */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#D4AF37]/8 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />

      <div className="relative z-10">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] sm:text-[11px] font-semibold tracking-[0.16em] sm:tracking-[0.2em] uppercase text-neutral-300 truncate">
            {label}
          </span>
          {Icon ? (
            <span className="inline-flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center border border-[#D4AF37]/30 bg-[#D4AF37]/10 shrink-0">
              <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#D4AF37] shrink-0" aria-hidden="true" />
            </span>
          ) : null}
        </div>
        <p className="text-2xl sm:text-4xl font-bold tracking-tight text-white mt-2 sm:mt-3">{value}</p>
        {helperText ? <p className="text-[11px] sm:text-xs text-neutral-400 mt-1.5 sm:mt-2 line-clamp-2">{helperText}</p> : null}
      </div>
    </div>
  );
}

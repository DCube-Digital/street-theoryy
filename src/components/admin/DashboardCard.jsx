export default function DashboardCard({ label, value, helperText = '', icon: Icon }) {
  return (
    <div className="border border-neutral-800 bg-gradient-to-br from-neutral-900 to-black p-6 space-y-4 card-hover border-gradient relative overflow-hidden group">
      {/* Animated background effect */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#D4AF37]/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
      
      <div className="relative z-10">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold tracking-[0.2em] uppercase text-neutral-400">
            {label}
          </span>
          {Icon ? <Icon className="h-5 w-5 text-[#D4AF37] shrink-0" aria-hidden="true" /> : null}
        </div>
        <p className="text-4xl font-bold tracking-tight text-white mt-3 gradient-text">{value}</p>
        {helperText ? <p className="text-xs text-neutral-400 mt-2">{helperText}</p> : null}
      </div>
    </div>
  );
}

export default function DashboardCard({ label, value, helperText = '', icon: Icon }) {
  return (
    <div className="border border-neutral-200 bg-white p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium tracking-[0.18em] uppercase text-neutral-600">
          {label}
        </span>
        {Icon ? <Icon className="h-4 w-4 text-black shrink-0" aria-hidden="true" /> : null}
      </div>
      <p className="text-3xl font-light tracking-tight text-black">{value}</p>
      {helperText ? <p className="text-xs text-neutral-600">{helperText}</p> : null}
    </div>
  );
}

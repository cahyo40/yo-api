export function BrandLogo() {
  return (
    <div className="flex items-center gap-2.5">
      <svg
        aria-hidden="true"
        viewBox="0 0 32 32"
        fill="none"
        className="size-7 shrink-0"
      >
        <rect
          x="1"
          y="1"
          width="30"
          height="30"
          rx="6"
          fill="#171A21"
          stroke="#232733"
          strokeWidth="1.5"
        />
        <path
          d="M12.5 9.5C10.8 9.5 10 10.3 10 11.8V14.2C10 15.2 9.3 15.8 8.2 16C9.3 16.2 10 16.8 10 17.8V20.2C10 21.7 10.8 22.5 12.5 22.5"
          stroke="#E7E9EE"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M16.2 11.2L22.4 16L16.2 20.8"
          stroke="#C9F65A"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="22.4" cy="16" r="1.35" fill="#C9F65A" />
      </svg>

      <div className="flex items-baseline gap-0.5">
        <span className="text-[16px] font-semibold tracking-tight text-fg">
          yo
        </span>
        <span className="font-mono text-[15px] font-semibold tracking-tight text-accent">
          api
        </span>
      </div>
    </div>
  );
}

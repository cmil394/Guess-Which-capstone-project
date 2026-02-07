// src/components/Loading.tsx
export default function Loading() {
  return (
    <div
      className="relative grid min-h-screen w-full place-items-center overflow-hidden
                 bg-gradient-to-b from-[#15538a] via-[#122c42] to-black text-white"
      aria-busy="true"
      aria-live="polite"
    >
      {/* subtle background pattern */}
      <div className="pointer-events-none absolute inset-0 bg-[url('/Images/background.png')] bg-cover bg-center opacity-20" />

      {/* content */}
      <div className="relative z-10 flex flex-col items-center gap-6 px-6">
        {/* title */}
        <h1 className="text-center leading-none [text-wrap:balance]">
          <span className="block text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-normal">
            Guess{" "}
            <span className="italic font-extrabold text-sky-200">WHICH</span>
          </span>
        </h1>

        {/* spinner */}
        <div className="h-24 w-24 md:h-28 md:w-28 drop-shadow-[0_6px_10px_rgba(0,0,0,0.25)]">
          <svg
            viewBox="0 0 100 100"
            className="h-full w-full animate-[spin_8s_linear_infinite]"
            role="img"
            aria-hidden="true"
          >
            {/* track */}
            <circle
              cx="50"
              cy="50"
              r="36"
              fill="none"
              stroke="white"
              strokeOpacity="0.28"
              strokeWidth="10"
            />
            {/* arc */}
            <path
              d="M50 14 a36 36 0 0 1 0 72"
              fill="none"
              stroke="white"
              strokeLinecap="round"
              strokeWidth="10"
              /* a fixed dash makes a clean rotating “slice” */
              strokeDasharray="180 400"
              strokeDashoffset="0"
            />
          </svg>
        </div>

        {/* label */}
        <p className="text-lg sm:text-xl italic font-semibold tracking-wide text-white/95">
          Loading
        </p>
      </div>
    </div>
  );
}

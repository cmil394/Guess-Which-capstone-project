const baseBtn =
    "btn-reset btn-bottom-only inline-flex items-center justify-center rounded px-4 py-2.5 font-bold shadow-lg shadow-sky-700/30 focus:outline-none focus:ring-2 focus:ring-sky-400 disabled:opacity-50" + 
    "";

export const blueBtn   = `${baseBtn} text-white btn-scheme-blue`;
export const redBtn    = `${baseBtn} text-white btn-scheme-red`;
export const orangeBtn = `${baseBtn} text-white btn-scheme-orange`;
export const purpleBtn =
  `${baseBtn} text-white ` +
  `bg-gradient-to-b from-[#7c3aed] via-[#6d28d9] to-[#5b21b6] 
   hover:from-[#6d28d9] hover:to-[#4c1d95]
   focus:ring-[#a78bfa]`;
export const refreshBtn = `${baseBtn} text-white bg-fuchsia-600 hover:bg-fuchsia-500 active:bg-fuchsia-700 focus:ring-fuchsia-300`;
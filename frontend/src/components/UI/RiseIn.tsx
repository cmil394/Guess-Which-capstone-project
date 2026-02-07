import { useEffect, useState } from "react";

type RiseInProps = {
  children: React.ReactNode;
  delayMs?: number;
  distancePx?: number;
  className?: string;
  fade?: boolean;
  durationMs?: number; 
};

export default function RiseIn({
  children,
  delayMs = 0,
  distancePx = 40,
  className = "",
  fade = false,
  durationMs,
}: RiseInProps) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setShow(true));
    return () => cancelAnimationFrame(id);
  }, []);


  return (
    <div
      style={{
        transitionDelay: `${delayMs}ms`,
        transitionDuration: `${durationMs}ms`,
        transform: show
          ? "translateY(0)"
          : `translateY(${distancePx}px)`,
        opacity: fade ? (show ? 1 : 0) : 1,
      }}
      className={`transition-all ease-out ${className}`}
    >
      {children}
    </div>
  );
}

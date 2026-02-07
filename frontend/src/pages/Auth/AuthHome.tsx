import React, { useEffect, useState } from "react";
import { motion, useAnimation, useReducedMotion, AnimatePresence } from "framer-motion";
import { useNavigate } from "react-router-dom";        
import AuthSignIn from "./AuthSignIn";
import AuthCreate from "./AuthCreate";
import VolumeControl from "../../components/VolumeControl";

export default function LandingAuthGate({
  isAuthenticated = false,
  onContinue,
  accessibilityPath = "/help",                    
}: {
  isAuthenticated?: boolean;
  onContinue?: () => void;
  accessibilityPath?: string;
}) {
  const navigate = useNavigate();                          
  const handleAccessibilityClick = () => {
    navigate(accessibilityPath);                            
  };
  type Mode = "start" | "signin" | "signup";
  const [mode, setMode] = useState<Mode>("start");
  const [lifted, setLifted] = useState(false);
  const [ready, setReady] = useState(false);

  const reduce = useReducedMotion();
  const logoCtrls = useAnimation();

  //UI
  const primaryBtn = "btn-reset  rounded-2xl bg-sky-300 text-slate-900 font-medium shadow hover:opacity-90 active:opacity-80 transition"
  const secondayBtn = " rounded-2xl border border-slate-700 bg-white/40 font-medium hover:bg-white/30 transition"
  const clear =
    " text-md text-slate-400 underline decoration-dotted hover:text-slate-300 bg-transparent border-0 p-0 appearance-none";

  // Transitions
  const enterT = reduce ? { duration: 0 } : { delay: 0.15, duration: 0.55, ease: [0.22, 1, 0.36, 1] as const };
  const exitT = reduce ? { duration: 0 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] as const };

  const panelVariants = {
    hidden: { opacity: 0, y: 28 },
    enter: { opacity: 1, y: 0, transition: enterT },
    exit: { opacity: 0, y: 10, transition: exitT },
  } as const;

  const startVariants = {
    hidden: { opacity: 0, y: 8 },
    enter: { opacity: 1, y: 0, transition: enterT },
    exit: { opacity: 0, y: 8, transition: exitT },
  } as const;

  useEffect(() => {
    let raf1: number, raf2: number;
    raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setReady(true));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    (async () => {
      await logoCtrls.set({ y: 0, opacity: 0, scale: 0.96 });
      await logoCtrls.start({
        opacity: 1,
        scale: 1,
        transition: reduce ? { duration: 0 } : { delay: 0.2, duration: 0.5, ease: [0.16, 1, 0.3, 1] },
      });
    })();
  }, [ready, logoCtrls, reduce]);

  const liftLogo = async () => {
    if (lifted) return;
    setLifted(true);
    const base = 900;
    const maxLift = Math.min(base, Math.floor(window.innerHeight * 0.6));
    const targetY = -maxLift;

    if (reduce) {
      await logoCtrls.set({ y: targetY, opacity: 1, scale: 1 });
    } else {
      await logoCtrls.start({
        y: targetY,
        transition: { type: "spring", stiffness: 180, damping: 26, mass: 0.9, restDelta: 0.5 },
      });
    }
  };

  const lowerLogo = async () => {
    if (!lifted) return;
    setLifted(false);
    if (reduce) {
      await logoCtrls.set({ y: 0 });
    } else {
      await new Promise((r) => setTimeout(r, 200));
      await logoCtrls.start({
        y: 0,
        transition: { type: "spring", stiffness: 160, damping: 24, mass: 0.95, restDelta: 0.5 },
      });
    }
  };

  const goStart = async () => {
    setMode("start");
    await lowerLogo();
  };

  const chooseMode = (next: Mode) => {
    if (next === mode) return;
    if (next === "start") return void goStart();
    liftLogo();
    setMode(next);
    if (isAuthenticated) onContinue?.();
  };

  const isPanel = mode !== "start";

  return (
    <div className="min-h-screen relative bg-gradient-to-b from-[#15538a] via-[#122c42] to-black overflow-hidden">
      {/* Background */}
      <img src="/Images/background.svg" alt="" className="pointer-events-none select-none fixed inset-0 h-full w-full object-cover opacity-30" />

    {/* SFX & Help buttons overlay */}
    <div className="fixed inset-x-0 top-0 z-50 pointer-events-none">
      <div className="flex justify-between items-start p-4">
        {/* Volume – top-left */}
        <div className="pointer-events-auto">
          <VolumeControl />
        </div>

        {/* Help – top-right, uses primaryBtn */}
        <button
          onClick={handleAccessibilityClick}
          className={`${primaryBtn} pointer-events-auto rounded-xl shadow-md h-10 px-4`}
          aria-label="Open accessibility options"
        >
          Help
        </button>
      </div>
    </div>

      {/* Optional corner glow */}
      <div aria-hidden className="pointer-events-none absolute inset-0" />

      <div className="mx-auto flex min-h-svh max-w-4xl flex-col items-center justify-center text-center">
        {/* LOGO */}
        {ready && (
          <motion.div initial={false} animate={logoCtrls} className={`select-none will-change-transform ${isPanel ? "" : "pb-4"}`}>
            <h1 className="shrink-0 text-7xl text-white drop-shadow-lg inline-block">
              Guess <span className="font-extrabold text-sky-300 italic">WHICH</span>
            </h1>
          </motion.div>
        )}

        {/* START / PANEL */}
        <AnimatePresence mode="wait">
          {mode === "start" && (
            <motion.div
              key="start"
              variants={startVariants}
              initial="hidden"
              animate="enter"
              exit="exit"
              className="flex flex-col items-center gap-4"
            >
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={() => chooseMode("signin")}
                  className={`${primaryBtn} h-12 w-40`} 
                >
                  Sign in
                </button>
                <button
                  onClick={() => chooseMode("signup")}
                  className={`${secondayBtn} h-12 w-40`} 
                >
                  Create account
                </button>
              </div>
            </motion.div>
          )}

          {(mode === "signin" || mode === "signup") && (
            <motion.div
              key={`panel-${mode}`}
              variants={panelVariants}
              initial="hidden"
              animate="enter"
              exit="exit"
              className="w-full rounded-2xl max-w-2xl text-left will-change-transform backdrop-blur"
            >
              <div className="container-tw">
                <div className="flex items-center justify-between border-b border-slate-800/60">
                  <h2 className="text-lg font-semibold">{mode === "signin" ? "Sign in" : "Create account"}</h2>
                  <button
                    onClick={goStart}
                    className="btn-reset rounded bg-slate-500 hover:bg-slate-600 text-sm text-white hover:text-white/50"
                    aria-label="Back to start"
                  >
                    Back
                  </button>
                </div>

                <div>
                  {mode === "signin" ? <AuthSignIn /> : <AuthCreate />}

                  <div className="mt-4 text-center text-sm">
                    {mode === "signin" ? (
                      <button onClick={() => chooseMode("signup")} className={clear}>
                        Don't have an account? Create one
                      </button>
                    ) : (
                      <button onClick={() => chooseMode("signin")} className={clear}>
                        Already have an account? Sign in
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

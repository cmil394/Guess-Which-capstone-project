// /src/Home.tsx
import { useState, useEffect, } from "react";
import { Link, useNavigate, useMatch, Outlet, useLocation  } from "react-router-dom";
import { Gamepad2, School, LibraryBig, LayoutDashboard, User, HelpCircle , PencilRuler   } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import type { Variants } from "framer-motion";

import { useAuth } from "../auth/AuthProvider";
import "./other_pages.css";
import api from "../lib/http";
import CreateLobbyModal from "../components/lobby/CreateLobby";
import PreviewDeckModal from "../components/modals/DeckPreview";

// normal pages
import PlayNow from "./NormalDash/StudentPlayNow";
import type { JoinLobbySuccess } from "./NormalDash/StudentPlayNow";
import StudentClassRooms from "./NormalDash/StudentClassRooms";
import StudentLibrary from "./NormalDash/StudentLibrary";
import { signOut } from "firebase/auth";
import { auth } from "../lib/firebase";

import { useConfirm } from "../components/modals/ConfirmModal";

import Loading from "../components/UI/Loading";

import ProfileModal from "../components/modals/Profile/ProfileModal";
import StudentProfile from "./NormalDash/StudentProfile";

import TeacherDashboard from "./AdvancedDash/AdvDashboard";

import TeacherClassRoomsV2 from "./AdvancedDash/AdvClassrooms";
import TeacherDecksV2 from "./AdvancedDash/AdvLibrary";
import AdvTemplates from "./AdvancedDash/AdvTemplate";


// ------ API SERVICE ------
// POST /api/lobby/join/<code> -> { lobby_id: string }
async function joinLobbyByCode(code: string): Promise<JoinLobbySuccess> {
  const res = await api.post<JoinLobbySuccess>(
    `/api/lobby/join/${encodeURIComponent(code)}`
  );
  return res.data;
}

type Mode = "normal" | "advanced";
type Tab = "play" | "library" | "classes" | "profile";
type AdvancedTab = "dashboard" | "library" | "classes" | "templates";



/** ONE source of truth for “which modal is open?” */
type ModalState =
  | { id: null }
  | { id: "createLobby" }
  | { id: "deckPreview"; deckId: string }; // add payloads as needed

export default function Home() {
  const [mode, setMode] = useState<Mode>(() => (localStorage.getItem("mode") as Mode) || "normal");
  const [tab, setTab] = useState<Tab>("play");
  const [aTab, setATab] = useState<AdvancedTab>("dashboard");
  const [modal, setModal] = useState<ModalState>({ id: null });
  const [loading, setLoading] = useState(false);   // <-- add
  const [direction, setDirection] = useState<"toAdvanced" | "toNormal">("toAdvanced");


  useEffect(() => {
    localStorage.setItem("mode", mode);
  }, [mode]);

  const { user } = useAuth();  
  const navigate = useNavigate();
  const location = useLocation();

  function switchToNormalTab(newTab: Tab) {
    // Reset to root route when switching tabs
    if (location.pathname !== "/") {
      navigate("/", { replace: true });
    }
    setTab(newTab);
  }

  function switchToAdvancedTab(newTab: AdvancedTab) {
    // Reset to base advanced route (no classroom id)
    if (location.pathname !== "/") {
      navigate("/", { replace: true });
    }
    setATab(newTab);
  }

  const iconBase = "h-10 w-10";
  const iconColor = mode === "normal" ? "text-slate-200" : "text-indigo-200";
  const iconActiveColor = mode === "normal" ? "text-sky-300" : "text-indigo-400";

 const barVariants = {
  initial: {},
  animate: { transition: { staggerChildren: 0.06, delayChildren: 0.05 } },
} satisfies Variants;

 const itemVariantsLeft = {
  initial: { x: 0, opacity: 1 },
  animate: { x: 0, opacity: 1, transition: { type: "spring", stiffness: 420, damping: 28 } },
  exit: { x: -24, opacity: 0, transition: { duration: 0.2 } },
} satisfies Variants;

 const itemVariantsRight = {
  initial: { x: 24, opacity: 0 },
  animate: { x: 0, opacity: 1, transition: { type: "spring", stiffness: 420, damping: 28 } },
  exit: { x: 24, opacity: 0, transition: { duration: 0.2 } },
} satisfies Variants;

 const itemVariantsLeftReverse: Variants = {
  initial: { x: -24, opacity: 0 },
  animate: { x: 0, opacity: 1, transition: { type: "spring", stiffness: 420, damping: 28 } },
  exit: { x: -24, opacity: 0, transition: { duration: 0.2 } },
};

 const itemVariantsRightReverse: Variants = {
  initial: { x: 0, opacity: 1 },
  animate: { x: 0, opacity: 1, transition: { type: "spring", stiffness: 420, damping: 28 } },
  exit: { x: 24, opacity: 0, transition: { duration: 0.2 } },
};

  const normalItemVariants = direction === "toAdvanced" ? itemVariantsLeft : itemVariantsLeftReverse;
  const advancedItemVariants = direction === "toAdvanced" ? itemVariantsRight : itemVariantsRightReverse;


  // Wrap join call to navigate on success
   const joinAndGo = async (code: string): Promise<JoinLobbySuccess> => {
    setLoading(true);                           // <-- show loader
    try {
      const data = await joinLobbyByCode(code);
      const lobbyId = (data as any)?.lobby_id ?? (data as any)?.id;
      if (typeof lobbyId === "string" && lobbyId.length > 0) {
        setLoading(false);                      // <-- hide loader
        navigate(`/lobby/${encodeURIComponent(lobbyId)}`);
      }
      return data;
    } finally {
      setLoading(false);                        // <-- hide loader
    }
  };

  const confirm = useConfirm();

  const handleSignOut = async () => {
    const ok = await confirm({
      title: "Sign Out?",       //Modal Title
      message: "You’ll have to sign in again.",   //Modal Message
      confirmText: "Sign Out",   
      cancelText: "Stay",
      dangerous: true,
    });
    
    if (!ok) return;

    setLoading(true);
    try {
      // Call backend first while token is still valid
      await api.post("/api/user/logout");
    } catch (e) {
      //console.warn("logout api failed (ignored):", e);
    }
    try {
      await signOut(auth);
    } finally {
      setLoading(false);
      navigate("/");
    }
  };

  

  // Reusable auth button styles
  const authBtn =
    "inline-flex items-center rounded-full px-4 py-1.5 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-0 focus-visible:ring-sky-300";
  const signInBtn =
    authBtn + " bg-sky-500 text-white hover:bg-sky-600 shadow-md shadow-sky-900/30";
  const signUpBtn =
    authBtn + " text-sky-100 border border-sky-300/50 hover:bg-sky-300/10";
  const signOutBtn =
    authBtn + " bg-rose-500 text-white hover:bg-rose-600 shadow-md shadow-rose-900/30";
  // New: Advanced Dashboard button style
  const dashBtn =
    authBtn + " bg-indigo-500 text-white hover:bg-indigo-600 shadow-md shadow-indigo-900/30";

  // Helpers to open/close specific modals
  const openCreateLobby = () => setModal({ id: "createLobby" });
  const openDeckPreview = (deckId: string) =>
    setModal({ id: "deckPreview", deckId });
  const closeModal = () => setModal({ id: null });

  const classroomMatch = useMatch("/classroom/:id");
  const showingClassroomDetail = Boolean(classroomMatch);

useEffect(() => {
  if (showingClassroomDetail) {
    if (mode !== "advanced") {
      setMode("advanced");
      setDirection("toAdvanced");
    }
    if (aTab !== "classes") {
      setATab("classes");
    }
  }
}, [showingClassroomDetail]);

  const libraryMatch = useMatch("/deck/:id");
  const showingLibraryDetail = Boolean(libraryMatch);

  useEffect(() => {
    if (showingLibraryDetail) {
      if (mode !== "advanced") {
        setMode("advanced");
        setDirection("toAdvanced");
      }
      if (aTab !== "library") {
        setATab("library");
      }
    }
  }, [showingLibraryDetail]);

  useEffect(() => {
    const goTo = (location.state as any)?.goTo;
    if (!goTo) return;

    // switch mode + tab based on the request
    if (goTo.mode && goTo.mode !== mode) {
      setMode(goTo.mode);
      setDirection(goTo.mode === "advanced" ? "toAdvanced" : "toNormal");
    }
    if (goTo.aTab) {
      setATab(goTo.aTab);
    }

  // clear the state so it doesn't retrigger on back/forward
  navigate(location.pathname, { replace: true, state: {} });
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [location.state]);

  
  return (
    <>
      {/* GLOBAL LOADER OVERLAY */}
      {loading && (
        <div className="fixed inset-0 z-[9999] grid place-items-center bg-black/40 backdrop-blur-sm">
          <Loading />
        </div>
      )}


      <div
        className={`min-h-screen text-slate-100 relative ${
          mode === "normal"
            ? "bg-gradient-to-b from-[#15538a] via-[#122c42] to-black"
            : "bg-gradient-to-b from-indigo-900 via-slate-900 to-black"
        }`}
      >
        {/* background image */}
        <img
          src="/Images/background.svg"
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none fixed inset-0 h-full w-full object-cover opacity-30"
        />

        <main
          id="main-content"
          role="main"
          aria-busy={loading ? "true" : "false"}
          className="h-full relative z-10 min-h-[calc(100vh-3.5rem)] px-4 flex flex-col items-center justify-start"
        >
          {/* Heading */}
          <header
            aria-label="Site header"
            className="
              grid w-full max-w-5xl mt-8 px-4 gap-4 items-center
              grid-cols-[1fr_auto_1fr]
            "
          >
            {/* LEFT: brand */}
            <div className="justify-self-start">
              <button className="btn-reset bg-transparent" onClick={() => setTab('play')}>
                <span className="inline-flex items-start gap-2 whitespace-nowrap">
                  <h1 className="shrink-0 text-4xl text-white drop-shadow-lg leading-tight">
                    Guess{' '}
                    <span
                      className={
                        mode === 'normal'
                          ? 'font-extrabold text-sky-300 italic'
                          : 'font-extrabold italic text-indigo-400'
                      }
                    >
                      WHICH
                    </span>
                  </h1>

                  {mode === 'advanced' && (
                    <span className="translate-y-[2px]">
                        <NavBadge tone="purple" >
                            Advanced
                        </NavBadge>
                    </span>
                  )}
                </span>
              </button>
            </div>

            {/* CENTER: nav icons (stays perfectly centered) */}
            <nav aria-label={mode === "normal" ? "Student navigation" : "Teacher navigation"} className="justify-self-center">
              <motion.div
                key={mode}
                variants={barVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="flex gap-4"
              >
                <AnimatePresence mode="popLayout">
                  {mode === "normal" ? (
                    <motion.div
                      key="normal-icons"
                      className="flex gap-4"
                      variants={barVariants}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                    >
                      <motion.div variants={normalItemVariants} key="play">
                        <NavItem onClick={() => switchToNormalTab("play")}>
                          <Gamepad2 className={`${iconBase} ${tab === "play" ? iconActiveColor : iconColor}`} aria-hidden="true" />
                          <span className="sr-only">Play now</span>
                        </NavItem>
                      </motion.div>

                      <motion.div variants={normalItemVariants} key="library">
                        <NavItem onClick={() => switchToNormalTab("library")}>
                          <LibraryBig className={`${iconBase} ${tab === "library" ? iconActiveColor : iconColor}`} aria-hidden="true" />
                          <span className="sr-only">Library</span>
                        </NavItem>
                      </motion.div>

                      <motion.div variants={normalItemVariants} key="classes">
                        <NavItem onClick={() => switchToNormalTab("classes")}>
                          <School className={`${iconBase} ${tab === "classes" ? iconActiveColor : iconColor}`} aria-hidden="true" />
                          <span className="sr-only">Classrooms</span>
                        </NavItem>
                      </motion.div>

                      <motion.div variants={normalItemVariants} key="profile">
                        <NavItem onClick={() => switchToNormalTab("profile")}>
                          <User className={`${iconBase} ${tab === "profile" ? iconActiveColor : iconColor}`} aria-hidden="true" />
                          <span className="sr-only">Profile</span>
                        </NavItem>
                      </motion.div>

                      <motion.div key="to-advanced" variants={normalItemVariants}>
                        <NavItem
                          onClick={() => {
                            setDirection("toAdvanced");
                            setMode("advanced");
                            switchToAdvancedTab("dashboard");
                          }}
                        >
                          <LayoutDashboard className={`${iconBase} ${iconColor}`} aria-hidden="true" />
                          <span className="sr-only">Switch to advanced dashboard</span>
                        </NavItem>
                      </motion.div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="advanced-icons"
                      className="flex gap-4"
                      variants={barVariants}
                      initial="initial"
                      animate="animate"
                      exit="exit"
                    >
                      <motion.div variants={advancedItemVariants} key="advanced-dashboard">
                        <NavItem onClick={() => switchToAdvancedTab("dashboard")}>
                          <LayoutDashboard className={`${iconBase} ${aTab === "dashboard" ? iconActiveColor : iconColor}`} aria-hidden="true" />
                          <span className="sr-only">Advanced Dashboard</span>
                        </NavItem>
                      </motion.div>

                      <motion.div variants={advancedItemVariants} key="advanced-library">
                        <NavItem onClick={() => switchToAdvancedTab("library")}>
                          <LibraryBig className={`${iconBase} ${aTab === "library" ? iconActiveColor : iconColor}`} aria-hidden="true" />
                          <span className="sr-only">Deck Manager</span>
                        </NavItem>
                      </motion.div>

                      <motion.div variants={advancedItemVariants} key="advanced-classes">
                        <NavItem onClick={() => switchToAdvancedTab("classes")}>
                          <School className={`${iconBase} ${aTab === "classes" ? iconActiveColor : iconColor}`} aria-hidden="true" />
                          <span className="sr-only">Classroom Manager</span>
                        </NavItem>
                      </motion.div>

                      <motion.div variants={advancedItemVariants} key="teacher-templates">
                        <NavItem onClick={() => switchToAdvancedTab("templates")}>
                          <PencilRuler className={`${iconBase} ${aTab === "templates" ? iconActiveColor : iconColor}`} aria-hidden="true" />
                          <span className="sr-only">Template Manager</span>
                        </NavItem>
                      </motion.div>

                      <motion.div variants={advancedItemVariants} key="back-to-normal">
                        <NavItem
                          onClick={() => {
                            setDirection("toNormal");
                            setMode("normal");
                            switchToNormalTab("play");
                          }}
                        >
                          <Gamepad2 className={`${iconBase} ${iconColor}`} aria-hidden="true" />
                          <span className="sr-only">Return to student view</span>
                        </NavItem>
                      </motion.div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            </nav>

            {/* RIGHT: auth/profile */}
            <div className="justify-self-end flex gap-3 items-center">
              {/* <div className="hidden sm:block"> 
                <VolumeControl />
              </div> */}
              {/* If signed out, show auth links. If signed in, show the Profile modal trigger */}
              
                {!user ? (
                  <>
                    <Link to="/signin" className={signInBtn}>Sign in</Link>
                    <Link to="/signup" className={signUpBtn}>Sign up</Link>
                  </>
                ) : (
                  // ⬇️ This button + menu come from your modal component
                  <ProfileModal 
                      mode={mode}
                      nameClass={mode === "normal" ? "text-sky-300" : "text-indigo-300"}
                  />
                )}
                <Link
                  to="/help"
                  aria-label="Help & documentation"
                  className=" rounded-full hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
                  title="Help"
                >
                  <HelpCircle
                    className={`h-8 w-8 ${
                      mode === "normal" ? "text-slate-200" : "text-indigo-200"
                    }`}
                  />
                </Link>
            </div>
            
          </header>
          {/* Content panel */}
          <section className=" w-full mt-12 mb-4">
            {/* Centered, max width content wrapper */}
            <div className="relative mx-auto w-full">
              <AnimatePresence mode="wait">
              {mode === "normal" ? (
                <motion.div
                  key="normal-pages"
                  className="block w-full"
                  initial={{ opacity: 0, y: direction === "toAdvanced" ? 8 : -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: direction === "toAdvanced" ? -8 : 8 }}
                  transition={{ duration: 0.25 }}
                >
                    {tab === "play" && (
                      <section aria-labelledby="student-play-heading" className="w-full">
                        <h2 id="student-play-heading" className="sr-only">Play now</h2>
                        <PlayNow joinLobbyByCode={joinAndGo} onOpenCreateLobby={openCreateLobby} />
                      </section>
                    )}

                    {tab === "library" && (
                      <section aria-labelledby="student-library-heading" className="w-full">
                        <h2 id="student-library-heading" className="sr-only">Student library</h2>
                        <StudentLibrary onOpenDeckPreview={(deckId) => openDeckPreview(deckId)} />
                      </section>
                    )}

                    {tab === "classes" && (
                      <section aria-labelledby="student-classes-heading" className="w-full">
                        <h2 id="student-classes-heading" className="sr-only">Student classrooms</h2>
                        <StudentClassRooms />
                      </section>
                    )}

                    {tab === "profile" && (
                      <section aria-labelledby="student-profile-heading" className="w-full">
                        <h2 id="student-profile-heading" className="sr-only">Student profile</h2>
                        <StudentProfile />
                      </section>
                    )}
                  </motion.div>
                ) : (
                  <motion.div
                    key="advanced-pages"
                    className="block w-full"
                    initial={{ opacity: 0, y: direction === "toAdvanced" ? 8 : -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: direction === "toAdvanced" ? -8 : 8 }}
                    transition={{ duration: 0.25 }}
                  >
                    {aTab === "dashboard" && (
                      <section aria-labelledby="teacher-dashboard-heading" className="w-full">
                        <h2 id="teacher-dashboard-heading" className="sr-only">Teacher dashboard</h2>
                        <TeacherDashboard />
                      </section>
                    )}

                    {aTab === "classes" && (
                      <section aria-labelledby="teacher-classes-heading" className="w-full">
                        <h2 id="teacher-classes-heading" className="sr-only">Teacher classrooms</h2>
                        {!showingClassroomDetail && <TeacherClassRoomsV2 />}
                        <div className="mt-6">
                          <Outlet />
                        </div>
                      </section>
                    )}

                    {aTab === "library" && (
                      <section aria-labelledby="teacher-library-heading" className="w-full">
                        <h2 id="teacher-library-heading" className="sr-only">Teacher library</h2>
                        {!showingLibraryDetail && <TeacherDecksV2 />}
                        <div className="mt-6">
                          <Outlet />
                        </div>
                      </section>
                    )}

                    {aTab === "templates" && (
                      <section aria-labelledby="teacher-templates-heading" className="w-full">
                        <h2 id="teacher-templates-heading" className="sr-only">Teacher templates</h2>
                        <AdvTemplates />
                      </section>
                    )}
                  </motion.div>
                )}
                
              </AnimatePresence>
            </div>
            </section>
        </main>
      {/* ---------- Modals (exactly one can be open) ---------- */}

      {/* Create Lobby Modal */}
      <CreateLobbyModal
        open={modal.id === "createLobby"}
        onClose={closeModal}
        onCreated={(id) => {
          closeModal();
          navigate(`/lobby/${encodeURIComponent(id)}`);  // navigate after create, too
        }}
      />

     
      <PreviewDeckModal
        open={modal.id === "deckPreview"}
        onClose={closeModal}
        deckId={modal.id === "deckPreview" ? modal.deckId : undefined}
      />
      
      </div>
    </>
  );
}

function NavItem({
  active,        // keep for future if you want
  onClick,
  children,
}: {
  active?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={{ y: -6, scale: 1.05 }}
      whileTap={{ scale: 0.95, y: -6 }}
      className="border-0 m-0 p-0 bg-transparent"
    >
      {children}
    </motion.button>
  );
}

function NavBadge({
  children,
  tone = "sky",
}: {
  children: React.ReactNode;
  tone?: "sky" | "orange" | "purple";
}) {
  const base =
    "ml-2 px-2.5 py-0.5 rounded-full text-[0.5rem] font-semibold tracking-wide uppercase";
  const toneCls =
    tone === "orange"
      ? "bg-orange-500/20 text-orange-200 ring-1 ring-orange-400/30"
      : tone === "purple"
      ? "bg-purple-500/20 text-purple-200 ring-1 ring-purple-400/30"
      : "bg-sky-500/20 text-sky-200 ring-1 ring-sky-400/30";
  return <span className={`${base} ${toneCls}`}>{children}</span>;
}

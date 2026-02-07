import { useEffect, useRef, useState, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getAuth, updateProfile, signOut as fbSignOut } from "firebase/auth";
import api from "../../../lib/http";
import { DoorOpen, UserPen, Pencil, KeyRound  } from "lucide-react";

import AvatarPickerModal from "./AvatarPickerModal";
import { useConfirm } from "../ConfirmModal";
import ResetPasswordModalSimple from "./ResetPassword";

import { Modal, InputField, BtnPrimary, BtnSecondary, UI } from "../QuickEdit/ModalUICmpnts";

import VolumeControl from "../../VolumeControl";

type ProfileModalProps = {
  mode?: "normal" | "advanced";
  nameClass?: string; 
};

const navLink =
  "inline-flex items-center h-14 px-3 text-sm md:text-md lg:text-sm xl:text-lg relative top-[4px] font-medium rounded-md transition-colors leading-none";
const inactive = "text-slate-200 hover:text-white no-underline";

export default function ProfileModal({ mode = "normal", nameClass }: ProfileModalProps) {
  const [open, setOpen] = useState(false);
  const [openName, setOpenName] = useState(false);
  const [openAvatar, setOpenAvatar] = useState(false);
  const [openPwReset, setopenPwReset] = useState(false);
  const [openConfirm, setOpenConfirm] = useState(false);

  const anyChildOpen = openName || openAvatar || openPwReset || openConfirm;

  const [pending, setPending] = useState(false);
  const [nameInput, setNameInput] = useState("");

  const btnRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);

  const navigate = useNavigate();
  const location = useLocation();
  
  //helper for closing edit name modal, doesn't bug when typing
  const handleCloseEditName = useCallback(() => {
  setOpenName(false);
  }, []);

  const confirm = useConfirm();

  const auth = getAuth();
  const user = auth.currentUser;
  const displayName =
    user?.displayName?.trim() || (user?.email ? user.email.split("@")[0] : "Teacher");
  const email = user?.email;
  const initial = (displayName?.[0] || email?.[0] || "T").toUpperCase();
  const photoURL = user?.photoURL || "";

  const [avatar, setAvatar] = useState<string | null>(auth.currentUser?.photoURL ?? null);


  // close on outside click
 useEffect(() => {
  // If menu isn't open, or a child modal is open, don't attach the listener
  if (!open || anyChildOpen) return;

  const handleClickOutside = (e: MouseEvent) => {
    if (
      menuRef.current &&
      !menuRef.current.contains(e.target as Node) &&
      !btnRef.current?.contains(e.target as Node)
    ) {
      setOpen(false);
    }
  };

  // attach while menu is open and no child modal is active
  document.addEventListener("mousedown", handleClickOutside);
  return () => document.removeEventListener("mousedown", handleClickOutside);
}, [open, anyChildOpen]);

  // close on route change
  useEffect(() => setOpen(false), [location.pathname]);

  const toggleMenu = useCallback(() => setOpen((v) => !v), []);

  // name save
  const handleOpenEditName = () => {
    setNameInput(displayName);
    setOpenName(true);

    // After the next two paint frames, focus the input (wins over modal's Close focus)
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        nameInputRef.current?.focus();
        nameInputRef.current?.select(); // optional: highlight current name
      });
    });
  };

  

  const saveName = async () => {
    if (!auth.currentUser) return;
    const newName = nameInput.trim();
    if (!newName) return;
    setPending(true);
    try {
      await updateProfile(auth.currentUser, { displayName: newName });
      await auth.currentUser.reload();
      try {
        await api.patch("/user/me", { name: newName });
      } catch {
        /* optional backend sync */
      }
      setOpenName(false);
    } finally {
      setPending(false);
    }
  };
    // avatar apply
  const applyAvatar = async (url: string) => {
    if (!auth.currentUser) return;
    setPending(true);
    try {
      await updateProfile(auth.currentUser, { photoURL: url });
      await auth.currentUser.reload();
      try {
        await api.patch("/user/me", { avatarUrl: url });
      } catch {
        /* optional backend sync */
      }
      setOpenAvatar(false);
    } finally {
      setPending(false);
    }
  };

  //const goChangePassword = () => navigate(`/resetpassword`);
  

  
  const signOut = async () => {
    setOpenConfirm(true)
    const ok = await confirm({
      title: "Sign Out?",       //Modal Title
      message: "You’ll be signed out and leave the dashboard.",   //Modal Message
      confirmText: "Sign Out",   
      cancelText: "Cancel",
      dangerous:  true,
    });
    if (!ok) {setOpenConfirm(false); return;}

    try {
      await fbSignOut(auth);
      navigate("/auth");
    }catch (err) {
      alert("Failed to sign out, please try again.")
    } finally {
      setOpenConfirm(false);
    }
  };
  


  return (
    <div className="relative">
      <button
        type="button"
        ref={btnRef}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={toggleMenu}
        className={`${navLink} ${inactive} bg-transparent hover:bg-transparent border-0 shadow-none ring-0 appearance-none focus:outline-none`}
      >
        {user && (
          <span
            className={`text-2xl font-bold italic text-center pr-2 ${
              nameClass ?? (mode === "normal" ? "text-sky-300" : "text-indigo-300")
            }`}
          >
            {displayName ?? user.email}
          </span>
        )}
        
        {photoURL ? (
          <img src={photoURL} alt="Avatar" className="w-8 h-8 rounded-full object-cover border border-white/40" />
        ) : (
          <span className="w-8 h-8 rounded-full bg-white/20 grid place-items-center text-white font-semibold">
            {initial}
          </span>
        )}
      </button>

      {open && (
      <div
        ref={menuRef}
        role="menu"
        aria-label="Profile menu"
        className="absolute right-0 mt-2 w-80 z-50"
      >
        <div
          className={[
            "modal-container-tw p-4"
          ].join(" ")}
        >
          {/* Header */}
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/30 border border-white/10">
            <div className="relative">
              <div className="h-12 w-12 rounded-full overflow-hidden ring-2 ring-sky-400/60 shadow">
                {photoURL ? (
                  <img src={photoURL} alt="Avatar" className="h-full w-full object-cover" />
                ) : (
                  <div className="h-full w-full grid place-items-center bg-gradient-to-br from-sky-500/30 to-indigo-500/30 text-white font-semibold">
                    {initial}
                  </div>
                )}
              </div>
              {/* subtle status dot flourish (optional) */}
              <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-slate-900/70" />
            </div>

            <div className="min-w-0">
              <p className="font-semibold text-sky-100 truncate">{displayName}</p>
              <p className="text-xs text-slate-400 truncate">{email}</p>
            </div>
          </div>

          <div className="mt-3 space-y-2">
            <div className="flex justify-center items-center h-full"><VolumeControl /></div>
            <Item
              icon={Pencil}
              label="Edit Name"
              onClick={handleOpenEditName}
            />
            <Item
              icon={UserPen}
              label="Change Avatar"
              onClick={() => setOpenAvatar(true)}
            />
            <Item
              icon={KeyRound}
              label="Change Password"
              onClick={() => setopenPwReset(true)}
            />
            <Divider />
            <Item
              icon={DoorOpen}
              label="Sign Out"
              onClick={signOut}
              danger
              disabled={pending}
            />
          </div>
        </div>
      </div>
      )}

      <Modal
        open={openName}
        onClose={handleCloseEditName}
        title="Edit display name"
        size="sm"
        loading={pending}
        footer={
          <>
            <BtnSecondary onClick={() => setOpenName(false)} disabled={pending}>
              Cancel
            </BtnSecondary>
            <BtnPrimary onClick={saveName} disabled={!nameInput.trim()} loading={pending}>
              Save
            </BtnPrimary>
          </>
        }
      >
        <InputField label="Your name">
          <input
            ref={nameInputRef}
            autoFocus
            className={UI.input}
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            maxLength={40}
            placeholder="Your name"
            disabled={pending}
          />
        </InputField>
      </Modal>
      
      {/* Avatar modal */}
      {openAvatar && (
      <AvatarPickerModal
        open={openAvatar}
        selectedUrl={avatar}
        pending={pending}
        onConfirm={async (url) => {
          await applyAvatar(url); 
          setAvatar(url);         
        }}
        onClose={() => setOpenAvatar(false)}
      />
      )}
      {openPwReset && (
        <ResetPasswordModalSimple
        isOpen={openPwReset}
        initialEmail={email!}
        onClose={(() => setopenPwReset(false))}
        onSent={() => {
          // optional: toast or keep modal open to show success
          // setOpenReset(false); // uncomment if you want to auto-close after sending
        }}
        />
      )}

    </div>
  );
}

// =============================

//--- UI Components ----

function Item({
  icon: Icon,
  label,
  onClick,
  danger = false,
  disabled = false,
}: {
  icon: React.ComponentType<React.SVGProps<SVGSVGElement>>;
  label: string;
  onClick?: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      data-menu-item="true"
      role="menuitem"
      onClick={onClick}
      disabled={disabled}
      className={[
        "group flex items-center w-full gap-3 px-4 py-3 rounded-2xl",
        "border transition shadow-sm",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400",
        danger
          ? "bg-rose-500/20 border-rose-400/20 text-rose-300 hover:bg-rose-500/15 hover:border-rose-400/30"
          : "bg-white/30 border-white/10 text-slate-100 hover:bg-white/10 hover:border-white/20",
        disabled ? "opacity-60 cursor-not-allowed" : "",
      ].join(" ")}
    >
      <Icon className={`h-5 w-5 ${danger ? "text-rose-300" : "text-sky-300"} shrink-0`} />
      <span className="text-sm font-medium">{label}</span>
    </button>
  );
}

const Divider = () => <div className="h-px my-2 bg-white/10" />;

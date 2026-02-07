import { Link } from "react-router-dom";
import { signOut } from "firebase/auth";
import { auth } from "../../lib/firebase";
import { useAuth } from "../../auth/AuthProvider";

export default function Topbar() {
  const { user, loading, authBusy, serverSessionReady } = useAuth();
  const canLogout = !!user && !authBusy && serverSessionReady;

  return (
    <header className="topbar topbar--compact">
      <div className="brand">
        <Link to="/" className="brand-link">
          <h1 className="brand-title">Guess <span>WHICH</span></h1>
        </Link>
      </div>

      <nav className="nav">
        {/* 비로그인 */}
        {!loading && !user && (
          <>
            <Link to="/signin" className="btn btn-light btn-sm">Log in</Link>
            <Link to="/signup" className="btn btn-light btn-sm">Sign Up</Link>
          </>
        )}

        {/* 로그인됨: 이름(또는 이메일) + 로그아웃 */}
        {!loading && user && (
          <div className="nav-user">
            {user.photoURL ? (
              // 아바타 이미지
              // eslint-disable-next-line jsx-a11y/alt-text
              <img src={user.photoURL} className="avatar" />
            ) : (
              // 대체(첫 글자 원형)
              <div className="avatar-fallback">
                {(user.displayName || user.email || "U").slice(0, 1).toUpperCase()}
              </div>
            )}

            <span className="nav-link nav-link--compact" style={{ fontWeight: 700 }}>
              {user.displayName ?? user.email}
            </span>
            <button
              className={
                "btn btn-light btn-sm" +
                (!canLogout ? " opacity-60 cursor-not-allowed pointer-events-none" : "")
              }
              onClick={canLogout ? () => signOut(auth) : undefined}
              disabled={!canLogout}
              title={
                !canLogout
                  ? (authBusy ? "Finishing sign-in…" : "Preparing session…")
                  : undefined
              }
            >
              {authBusy ? "Please wait…" : "Log out"}
            </button>
          </div>
        )}

      </nav>
    </header>
  );
}

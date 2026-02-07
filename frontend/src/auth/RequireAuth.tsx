import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "./AuthProvider";
import Loading from "../components/UI/Loading";

function RequireAuth() {
  const { user, loading } = useAuth();
  const loc = useLocation();

  if (loading) return <Loading />;

  if (!user) return <Navigate to="/auth" state={{ from: loc }} replace />;

  if (!user.isAnonymous && !user.emailVerified) {
    return <Navigate to="/auth" replace />;
  }

  return <Outlet />;
}

export default RequireAuth;

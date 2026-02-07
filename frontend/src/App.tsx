import { Routes, Route, Navigate } from "react-router-dom";

import RequireAuth from "./auth/RequireAuth";
import AuthCreate from "./pages/Auth/AuthCreate";
import AuthSignup from "./pages/Auth/AuthSignup";
import AuthPassword from "./pages/Auth/AuthPassword";
import LandingAuthGate from "./pages/Auth/AuthHome";

import "./index.css";

import Home from "./pages/Home";

import MusicProvider from "./audio/MusicProvider";

import Lobby from "./pages/Lobby";
import Game from "./pages/Game";

import PresencePing from "./components/auth/PresencePing";
import ClassroomView from "./pages/AdvancedDash/AdvClassroomView";
import AdvDeckEditor from "./pages/AdvancedDash/AdvDeckEditor";

import UserManual from "./pages/Manual";

export default function App() {
  return (
    <>
      {/* Mount once so it watches route changes */}
      <PresencePing />
      <MusicProvider>
        <Routes>
          
          {/* Public - Auth Handler */}
          <Route path="/auth" element={<LandingAuthGate />} />
          <Route path="/help" element={<UserManual />} />
          <Route path="/auth/create" element={<AuthCreate />} />
          <Route path="/auth/finish" element={<AuthSignup />} />
          <Route path="/auth/password" element={<AuthPassword />} />
          
          {/* Main Pages - Require Auth*/}
          <Route element={<RequireAuth />}>
            <Route path="/" element={<Home />}>
              <Route path="/classroom/:id" element={<ClassroomView />} />  {/* New */}
              <Route path="/deck/:id" element={<AdvDeckEditor />} />  {/* New */}
            </Route>
            <Route path="/game/:gameId" element={<Game />} />
            <Route path="/lobby/:id" element={<Lobby />} />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </MusicProvider>
    </>
  );
}


/*  Old- Can remove
          <Route element={<RootLayout />}>
            <Route path="/loading" element={<Loading />} />    
            <Route path="/login" element={<Login />} />       
            <Route path="/signin" element={<Signin />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/verify-email" element={<VerifyEmail />} />
            <Route path="/resetpassword" element={<Resetpassword />} />
            <Route path="/avatar" element={<Avatar />} />      
          </Route>

          

function RootLayout() {
  return (
    <>
      <Topbar />
      <Outlet />
    </>
  );
}
*/
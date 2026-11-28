import { Navigate, NavLink, Route, Routes } from "react-router";
import { useAuth } from "./auth.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Login from "./pages/Login.jsx";

// The menu. Parts B and C of step 9 add more screens here.
const SCREENS = [{ path: "/dashboard", label: "Dashboard" }];

export default function App() {
  const { token, email, logOut } = useAuth();

  // Logged out: the only screen is the login page.
  if (!token) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">₹</span>
            <span className="brand-name">Finance Manager</span>
          </div>
          <div className="topbar-user">
            <span className="muted">{email}</span>
            <button type="button" className="button ghost" onClick={logOut}>
              Log out
            </button>
          </div>
        </div>
      </header>

      <div className="layout">
        <nav className="menu" aria-label="Screens">
          {SCREENS.map((screen) => (
            <NavLink key={screen.path} to={screen.path} className="menu-link">
              {screen.label}
            </NavLink>
          ))}
        </nav>
        <main className="content">
          <Routes>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

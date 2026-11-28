import { useState } from "react";
import { useAuth } from "../auth.jsx";

export default function Login() {
  const { logIn, signUp } = useAuth();
  const [mode, setMode] = useState("login"); // "login" or "signup"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const signingUp = mode === "signup";

  async function submit(event) {
    event.preventDefault(); // stop the browser from reloading the page
    setError("");
    setBusy(true);
    try {
      if (signingUp) await signUp(email, password);
      else await logIn(email, password);
      // Success: App.jsx sees the new token and shows the dashboard.
    } catch (problem) {
      setError(problem.message);
      setBusy(false);
    }
  }

  function switchMode() {
    setMode(signingUp ? "login" : "signup");
    setError("");
  }

  return (
    <div className="login-page">
      <form className="card login-card" onSubmit={submit}>
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">₹</span>
          <span className="brand-name">Finance Manager</span>
        </div>
        <h1>{signingUp ? "Create your account" : "Log in"}</h1>

        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            autoComplete={signingUp ? "new-password" : "current-password"}
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {signingUp && <span className="hint">At least 8 characters.</span>}
        </div>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="button primary" disabled={busy}>
          {busy ? "Please wait…" : signingUp ? "Create account" : "Log in"}
        </button>
        <button type="button" className="link-button" onClick={switchMode}>
          {signingUp ? "Already have an account? Log in" : "New here? Create an account"}
        </button>
      </form>
    </div>
  );
}

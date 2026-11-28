import { createContext, useContext, useEffect, useState } from "react";
import { api, whenLoggedOut } from "./api.js";

// The login state, shared with every screen through React "context",
// so no screen has to pass the token down by hand.
const AuthContext = createContext(null);

// The token is kept in the browser's localStorage so a page reload doesn't log you out.
// Trade-off: a malicious script on the page could read it. Tokens only last 30 minutes,
// and the safer option (httpOnly cookies) needs extra protection and more code.
const STORAGE_KEY = "finance-manager-token";

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(STORAGE_KEY));
  const [email, setEmail] = useState(null);

  function logOut() {
    localStorage.removeItem(STORAGE_KEY);
    setToken(null);
    setEmail(null);
  }

  // If any request gets a 401 (expired or invalid token), log out.
  useEffect(() => whenLoggedOut(logOut), []);

  // Who is logged in? Ask the back end once we have a token.
  useEffect(() => {
    if (!token) return;
    api("/auth/me", { token })
      .then((me) => setEmail(me.email))
      .catch(() => {}); // a 401 already logged us out
  }, [token]);

  async function logIn(emailAddress, password) {
    // The login endpoint takes a form with "username" (our email) and "password".
    const form = new URLSearchParams({ username: emailAddress, password });
    const data = await api("/auth/login", { method: "POST", form });
    localStorage.setItem(STORAGE_KEY, data.access_token);
    setToken(data.access_token);
  }

  async function signUp(emailAddress, password) {
    await api("/auth/signup", { method: "POST", json: { email: emailAddress, password } });
    await logIn(emailAddress, password);
  }

  return (
    <AuthContext.Provider value={{ token, email, logIn, signUp, logOut }}>{children}</AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

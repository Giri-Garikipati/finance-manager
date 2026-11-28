import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router";
import App from "./App.jsx";
import { AuthProvider } from "./auth.jsx";
import "./styles.css";

// Start React inside <div id="root"> in index.html.
// BrowserRouter gives each screen its own address (/login, /dashboard),
// and AuthProvider shares the login state with every screen.
ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);

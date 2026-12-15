import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import LoginPage from "./pages/login/LoginPage";
import "./index.css";

const isLoginPage = /^\/login\/?$/.test(window.location.pathname);

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {isLoginPage ? <LoginPage /> : <App />}
  </React.StrictMode>,
);

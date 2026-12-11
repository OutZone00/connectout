import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./index.css";

const liveAppUrl = import.meta.env.VITE_LIVE_APP_URL?.trim() ?? "";

if (import.meta.env.MODE === "github-pages" && liveAppUrl) {
  const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");
  const route = window.location.pathname.startsWith(basePath)
    ? window.location.pathname.slice(basePath.length) || "/"
    : window.location.pathname;
  const destination = new URL(`${route}${window.location.search}${window.location.hash}`, liveAppUrl);
  window.location.replace(destination.toString());
} else {
  if (import.meta.env.MODE !== "github-pages" && "serviceWorker" in navigator && window.isSecureContext) {
    void navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
      console.error("Could not register the ConnectOut offline shell.", error);
    });
  }

  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <App />
      </BrowserRouter>
    </React.StrictMode>,
  );
}

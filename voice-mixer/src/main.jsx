import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App.jsx";
import "./index.css";
import faviconUrl from "../src-tauri/icons/128x128.png";

// Swap the inline placeholder favicon for the real brand icon (bundled by Vite,
// works in dev and in production builds). This is the browser/tab/Tauri-window
// favicon; the OS taskbar/window icon comes from `bundle.icon` in tauri.conf.json
// and only updates after `tauri build`.
const fav = document.getElementById("vm-favicon");
if (fav) fav.setAttribute("href", faviconUrl);

console.log("main.jsx loaded");

const root = document.getElementById("root");
console.log("Root element:", root);

if (!root) {
  console.error("❌ Root element not found!");
  document.body.innerHTML = "<h1 style='color:red;'>ERROR: Root element not found</h1>";
} else {
  try {
    console.log("Creating React root...");
    const reactRoot = ReactDOM.createRoot(root);
    console.log("Rendering app...");
    reactRoot.render(
      <React.StrictMode>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </React.StrictMode>
    );
    console.log("✅ React app mounted successfully");
  } catch (err) {
    console.error("❌ React render error:", err);
    root.innerHTML = `<div style="color:#F43F5E; padding:20px; font-family:monospace;">Error: ${err.message}<br><br>${err.stack}</div>`;
  }
}

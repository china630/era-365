import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./features/floor.css";
import "@era/desktop-shell/shell/shell.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Generator } from "./ui/Generator";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Generator />
  </StrictMode>,
);

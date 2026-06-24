import React from "react";
import { createRoot } from "react-dom/client";
import Lexicon from "./App.jsx";
import "./styles.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Lexicon />
  </React.StrictMode>
);

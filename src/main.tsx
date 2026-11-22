import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { handlePreloadError } from "./lib/preloadReload";
import "./index.css";

window.addEventListener("vite:preloadError", (event) => handlePreloadError(event));

createRoot(document.getElementById("root")!).render(<App />);

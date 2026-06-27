import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter } from "react-router-dom";
import { queryClient } from "./app/queryClient.ts";
import { resolveToken } from "./lib/token.ts";
import { initTheme } from "./store/uiStore.ts";
import { wsClient } from "./app/ws.ts";
import { App } from "./App.tsx";
import "./index.css";

resolveToken();
initTheme();
wsClient.start();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);

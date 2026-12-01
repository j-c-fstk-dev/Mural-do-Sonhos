import "@fontsource/barriecito/latin-400.css";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/playfair-display";
import "@fontsource-variable/caveat";
import "@fontsource-variable/fraunces";
import "@fontsource-variable/jetbrains-mono";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { AccountGate } from "./features/AccountGate";
import { accessClient, accessEnabled } from "./data/access";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {accessClient ? (
      <AccountGate client={accessClient}>
        {(openAccount) => <App openAccount={openAccount} />}
      </AccountGate>
    ) : accessEnabled ? (
      <main className="loading-screen">
        <h1>Mural dos Sonhos</h1>
        <p role="alert">A configuração de acesso está incompleta.</p>
      </main>
    ) : (
      <App />
    )}
  </StrictMode>,
);

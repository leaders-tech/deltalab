/*
This file starts the React app and wraps it with the router and auth provider.
Edit this file when app-wide providers or startup behavior changes.
Do not copy this file. Change it when the whole frontend app bootstrap changes.
*/

import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { App } from "./app/App";
import { AuthProvider } from "./app/auth";
import "katex/dist/katex.min.css";
import "./app.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
);

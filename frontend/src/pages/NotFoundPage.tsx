/*
This file shows the page for addresses that do not exist in the app.
Edit this file when the "page not found" text or its links change.
Do not copy this file. Keep one catch-all page for unknown addresses.
*/

import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <div className="auth-wrap">
      <section className="auth-card" style={{ textAlign: "center" }}>
        <h1>Страница не найдена</h1>
        <p className="lead">Такого адреса в DeltaLab нет.</p>
        <Link className="btn lg" style={{ marginTop: 24 }} to="/projects">
          К моим проектам
        </Link>
      </section>
    </div>
  );
}

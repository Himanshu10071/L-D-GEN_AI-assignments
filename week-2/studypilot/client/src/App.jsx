import React, { useState, useEffect } from "react";
import { api } from "./services/api.js";
import Dashboard from "./pages/Dashboard.jsx";
import Goals from "./pages/Goals.jsx";
import Plans from "./pages/Plans.jsx";
import Chat from "./pages/Chat.jsx";
import Interview from "./pages/Interview.jsx";
import ProjectReviews from "./pages/ProjectReviews.jsx";

const pages = ["Dashboard", "Goals", "Plans", "Assistant", "Interview", "Project reviews"];
const slug = (page) => page.toLowerCase().replaceAll(" ", "-");
const currentPage = () => pages.find((page) => slug(page) === window.location.hash.slice(1)) || "Dashboard";
export default function App() {
  const [page, setPage] = useState(currentPage),
    [goals, setGoals] = useState([]),
    [plans, setPlans] = useState([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function load() {
    const [g, p] = await Promise.all([api("/goals"), api("/plans")]);
    setGoals(g);
    setPlans(p);
  }
  useEffect(() => {
    load().catch((e) => setError(e.message));
    const onLocation = () => setPage(currentPage());
    window.addEventListener("hashchange", onLocation);
    return () => window.removeEventListener("hashchange", onLocation);
  }, []);
  function navigate(next) {
    window.location.hash = slug(next);
    setPage(next);
  }
  async function run(path, method, body) {
    if (busy) return false;
    setBusy(true);
    setError("");
    try {
      await api(path, method, body);
      await load();
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="layout">
      <aside>
        <div className="brand">
          StudyPilot <span>AI</span>
        </div>
        <small>STUDENT WORKSPACE</small>
        <nav>
          {pages.map((p) => (
            <button
              key={p}
              className={page === p ? "active" : ""}
              aria-current={page === p ? "page" : undefined}
              onClick={() => navigate(p)}
            >
              {p}
            </button>
          ))}
        </nav>
      </aside>
      <main>
        {error && (
          <div role="alert" className="error">
            {error}{" "}
            <button
              className="secondary"
              onClick={() => {
                setError("");
                load().catch((e) => setError(e.message));
              }}
            >
              Retry / refresh
            </button>
          </div>
        )}
        {busy && <p role="status">Saving…</p>}
        {page === "Dashboard" && (
          <Dashboard goals={goals} plans={plans} navigate={navigate} />
        )}
        {page === "Goals" && <Goals goals={goals} run={run} />}
        {page === "Plans" && <Plans goals={goals} plans={plans} run={run} onSaved={load} />}
        {page === "Assistant" && <Chat />}
        {page === "Interview" && <Interview />}
        {page === "Project reviews" && <ProjectReviews />}
      </main>
    </div>
  );
}

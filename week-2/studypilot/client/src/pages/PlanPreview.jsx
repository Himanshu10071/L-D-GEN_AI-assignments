import React, { useState } from "react";
import { api } from "../services/api.js";
import { useAction } from "../services/useAction.js";

export default function PlanPreview({ goals, onSaved }) {
  const [goalId, setGoal] = useState("");
  const [preview, setPreview] = useState(null);
  const [saved, setSaved] = useState(false);
  const { busy, error, act } = useAction();

  async function generate() {
    setSaved(false);
    setPreview(null);
    await act(async () => setPreview(await api("/plans/preview", "POST", { goalId })));
  }

  async function confirm() {
    await act(async () => {
      const { goalId, goalVersion, generatedPlan } = preview;
      await api("/plans/confirm", "POST", { goalId, goalVersion, generatedPlan });
      setPreview(null);
      setSaved(true);
      await onSaved();
    });
  }

  return <section className="panel">
    <h2>Plan a study goal with AI</h2>
    <label>Study goal
      <select value={goalId} disabled={busy} onChange={(event) => {
        setGoal(event.target.value);
        setPreview(null);
        setSaved(false);
      }}>
        <option value="">Select a goal</option>
        {goals.map((goal) => <option key={goal._id} value={goal._id}>{goal.subject}</option>)}
      </select>
    </label>
    <button type="button" disabled={!goalId || busy} onClick={generate}>{preview ? "Regenerate preview" : "Generate preview"}</button>
    {busy && <p role="status">Working…</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {saved && <p role="status">Study plan saved.</p>}
    {preview && <>
      <p>{preview.days} calendar days · {preview.availableHours} available study hours</p>
      <label>Editable plan preview
        <textarea rows={12} value={preview.generatedPlan} maxLength={50_000} disabled={busy}
          onChange={(event) => setPreview({ ...preview, generatedPlan: event.target.value })} />
      </label>
      <button type="button" disabled={busy || !preview.generatedPlan.trim()} onClick={confirm}>Confirm and save plan</button>
    </>}
  </section>;
}

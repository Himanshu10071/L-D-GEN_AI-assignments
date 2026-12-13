import React, { useEffect, useState } from "react";
import { api } from "../services/api.js";
import { useAction } from "../services/useAction.js";

const defaultCriteria = `Functionality | Covers the requested workflows.
Validation | Rejects invalid requests.
Error handling | Returns clear errors for expected failures.
Code organization | Keeps routes and business logic readable.`;

export default function ProjectReviews() {
  const [rubrics, setRubrics] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [selected, setSelected] = useState("");
  const [reviews, setReviews] = useState([]);
  const [loadError, setLoadError] = useState("");
  const { busy, error, act } = useAction();
  const activeSubmission = submissions.find((entry) => entry._id === selected);

  useEffect(() => {
    let active = true;
    Promise.all([api("/rubrics"), api("/submissions")]).then(([loadedRubrics, loadedSubmissions]) => {
      if (!active) return;
      setRubrics(loadedRubrics);
      setSubmissions(loadedSubmissions);
      setSelected(loadedSubmissions[0]?._id || "");
    }).catch((failure) => { if (active) setLoadError(failure.message); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!selected) return;
    let active = true;
    api(`/submissions/${selected}/reviews`).then((items) => {
      if (active) setReviews(items);
    }).catch((failure) => { if (active) setLoadError(failure.message); });
    return () => { active = false; };
  }, [selected]);

  function selectSubmission(id) {
    setSelected(id);
    setReviews([]);
    setLoadError("");
  }

  async function saveRubric(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const { title, assignmentInstructions, criteria } = Object.fromEntries(new FormData(form));
    const entries = criteria.split("\n").filter((line) => line.trim()).map((line) => {
      const [name, ...description] = line.split("|");
      return { name, description: description.join("|") };
    });
    await act(async () => {
      const saved = await api("/rubrics", "POST", { title, assignmentInstructions, criteria: entries });
      setRubrics((items) => [saved, ...items]);
      form.reset();
    });
  }

  async function saveSubmission(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form));
    await act(async () => {
      const saved = await api("/submissions", "POST", body);
      setSubmissions((items) => [saved, ...items]);
      selectSubmission(saved._id);
      form.reset();
    });
  }

  function draftReview() {
    return act(async () => {
      const draft = await api(`/submissions/${selected}/reviews`, "POST");
      setReviews((items) => [draft, ...items.filter((item) => item._id !== draft._id)]);
    });
  }

  function approve(id, finalFeedback) {
    return act(async () => {
      const approved = await api(`/reviews/${id}/approve`, "PATCH", { finalFeedback });
      setReviews((items) => items.map((item) => item._id === id ? approved : item));
      setSubmissions((items) => items.map((item) => item._id === approved.submissionId ? { ...item, status: "reviewed" } : item));
    });
  }

  return <>
    <h1>Project reviews</h1>
    {(error || loadError) && <p className="error" role="alert">{error || loadError}</p>}
    {busy && <p role="status">Working…</p>}
    <div className="formgrid workspace-grid">
      <section className="panel">
        <h2>Create a rubric</h2>
        <form onSubmit={saveRubric}>
          <label>Rubric title<input name="title" required maxLength={120} /></label>
          <label>Assignment instructions<textarea name="assignmentInstructions" required maxLength={10_000} /></label>
          <label>Criteria (one per line, name | description)<textarea name="criteria" required defaultValue={defaultCriteria} /></label>
          <button disabled={busy}>Save rubric</button>
        </form>
      </section>
      <section className="panel">
        <h2>Add a synthetic submission</h2>
        <form onSubmit={saveSubmission}>
          <label>Rubric<select name="rubricId" required>
            <option value="">Select a rubric</option>
            {rubrics.map((item) => <option value={item._id} key={item._id}>{item.title}</option>)}
          </select></label>
          <label>Project name<input name="projectName" required maxLength={120} /></label>
          <label>Submission summary<textarea name="summary" required maxLength={10_000} /></label>
          <label>Code excerpt (optional)<textarea name="codeExcerpt" maxLength={25_000} /></label>
          <button disabled={busy || !rubrics.length}>Save submission</button>
        </form>
      </section>
    </div>
    <section className="panel">
      <h2>Review a submission</h2>
      <label>Submission<select value={selected} disabled={busy} onChange={(event) => selectSubmission(event.target.value)}>
        <option value="">Select a submission</option>
        {submissions.map((item) => <option value={item._id} key={item._id}>{item.projectName} · {item.status}</option>)}
      </select></label>
      {activeSubmission && <p className="notes">{activeSubmission.summary}</p>}
      <button type="button" disabled={!selected || busy} onClick={draftReview}>Generate review draft</button>
    </section>
    {reviews.map((review) => <ReviewCard key={review._id} review={review} busy={busy} onApprove={approve} />)}
  </>;
}

function ReviewCard({ review, busy, onApprove }) {
  const [finalFeedback, setFinal] = useState(review.draftFeedback);
  return <section className="panel">
    <h2>{review.status === "approved" ? "Approved review" : "Draft review"}</h2>
    <details open={review.status === "draft"}>
      <summary>AI draft feedback</summary>
      <p className="notes">{review.draftFeedback}</p>
    </details>
    {review.status === "approved"
      ? <p className="notes">{review.finalFeedback}</p>
      : <form onSubmit={(event) => {
        event.preventDefault();
        onApprove(review._id, finalFeedback);
      }}>
        <label>Instructor-approved feedback<textarea rows={10} required maxLength={50_000} disabled={busy}
          value={finalFeedback} onChange={(event) => setFinal(event.target.value)} /></label>
        <button disabled={busy || !finalFeedback.trim()}>Approve feedback</button>
      </form>}
  </section>;
}

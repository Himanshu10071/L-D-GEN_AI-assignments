import React, { useEffect, useState } from "react";
import { api } from "../services/api.js";
import { useAction } from "../services/useAction.js";

export default function Interview() {
  const [profiles, setProfiles] = useState([]);
  const [profileId, setProfile] = useState("");
  const [questions, setQuestions] = useState("");
  const [reviews, setReviews] = useState([]);
  const [loadError, setLoadError] = useState("");
  const { busy, error, act } = useAction();

  useEffect(() => {
    let active = true;
    api("/profiles").then((saved) => {
      if (active) {
        setProfiles(saved);
        setProfile(saved[0]?._id || "");
      }
    }).catch((failure) => { if (active) setLoadError(failure.message); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!profileId) return;
    let active = true;
    api(`/profiles/${profileId}/reviews`).then((saved) => {
      if (active) setReviews(saved);
    }).catch((failure) => { if (active) setLoadError(failure.message); });
    return () => { active = false; };
  }, [profileId]);

  async function createProfile(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const { role, experienceLevel, topics } = Object.fromEntries(new FormData(form));
    await act(async () => {
      const saved = await api("/profiles", "POST", {
        role, experienceLevel, topics: topics.split(",").map((topic) => topic.trim()).filter(Boolean),
      });
      setProfiles((records) => [saved, ...records]);
      selectProfile(saved._id);
      form.reset();
    });
  }

  function selectProfile(id) {
    setProfile(id);
    setQuestions("");
    setReviews([]);
    setLoadError("");
  }

  async function generateQuestions(event) {
    event.preventDefault();
    const questionCount = Number(new FormData(event.currentTarget).get("questionCount"));
    await act(async () => {
      const result = await api("/practice/generate", "POST", { profileId, questionCount });
      setQuestions(result.questionsText);
    });
  }

  async function reviewAnswer(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const { question, answer } = Object.fromEntries(new FormData(form));
    await act(async () => {
      const result = await api("/practice/review", "POST", { profileId, question, answer });
      setReviews((history) => [result, ...history.filter((item) => item._id !== result._id)]);
      form.reset();
    });
  }

  return <>
    <h1>Interview practice</h1>
    {(loadError || error) && <p role="alert" className="error">{error || loadError}</p>}
    {busy && <p role="status">Working…</p>}
    <section className="panel">
      <h2>Create a practice profile</h2>
      <form onSubmit={createProfile}>
        <div className="formgrid">
          <label>Target role<input name="role" required maxLength={120} /></label>
          <label>Experience level
            <select name="experienceLevel"><option>Beginner</option><option>Intermediate</option><option>Advanced</option></select>
          </label>
          <label>Topics (comma-separated)<input name="topics" required maxLength={1000} /></label>
        </div>
        <button disabled={busy}>Save profile</button>
      </form>
    </section>
    <section className="panel">
      <h2>Practice session</h2>
      <label>Interview profile
        <select value={profileId} disabled={busy} onChange={(event) => selectProfile(event.target.value)}>
          <option value="">Select a profile</option>
          {profiles.map((profile) => <option key={profile._id} value={profile._id}>{profile.role} · {profile.experienceLevel}</option>)}
        </select>
      </label>
      <form onSubmit={generateQuestions}>
        <label>Number of questions<input name="questionCount" type="number" defaultValue={5} min={1} max={10} required /></label>
        <button disabled={!profileId || busy}>Generate questions</button>
      </form>
      {questions && <div className="notes workspace-output">{questions}</div>}
      <form onSubmit={reviewAnswer}>
        <label>Interview question<input name="question" required maxLength={2000} /></label>
        <label>Your answer<textarea name="answer" required maxLength={10_000} /></label>
        <button disabled={!profileId || busy}>Review answer</button>
      </form>
    </section>
    <section className="panel">
      <h2>Feedback history</h2>
      {!reviews.length && <p>No reviewed answers for this profile yet.</p>}
      {reviews.map((review) => <details key={review._id} open>
        <summary>{review.question}</summary>
        <p className="notes">{review.feedback}</p>
      </details>)}
    </section>
  </>;
}

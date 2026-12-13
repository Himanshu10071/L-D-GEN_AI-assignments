import React, { useState } from "react";
import { api } from "../services/api.js";

export default function Chat() {
  const [conversationId, setConversationId] = useState(
    () => crypto.randomUUID()
  );

  const [prompt, setPrompt] = useState("");
  const [messages, setMessages] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(e) {
    e.preventDefault();

    if (!prompt.trim() || busy) return;

    const text = prompt.trim();

    setPrompt("");
    setBusy(true);
    setError("");

    setMessages((m) => [
      ...m,
      { role: "You", text },
    ]);

    try {
      const data = await api("/ai/chat", "POST", {
        conversationId,
        prompt: text,
      });

      setMessages((m) => [
        ...m,
        { role: "Assistant", text: data.response },
      ]);

    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function startNewChat() {
    if (busy) return;

    setConversationId(crypto.randomUUID());
    setMessages([]);
    setPrompt("");
    setError("");
  }

  return (
    <>
      <h1>AI study assistant</h1>

      <p>
        Your assistant uses earlier messages within the current
        conversation while the server is running.
      </p>

      <button type="button" onClick={startNewChat} disabled={busy}>
        + New Chat
      </button>

      <p>Conversation ID: {conversationId}</p>

      <section className="panel chat">
        <div className="messages">
          {messages.length ? (
            messages.map((m, i) => (
              <div className="bubble" key={i}>
                <strong>{m.role}</strong>
                <p>{m.text}</p>
              </div>
            ))
          ) : (
            <p>Ask a study question to get started.</p>
          )}
        </div>

        {error && (
          <p role="alert" className="error">{error}</p>
        )}

        <form onSubmit={send}>
          <label>
            Your question
            <textarea
              required
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
            />
          </label>

          <button disabled={busy || !prompt.trim()}>
            {busy ? "Sending..." : "Send"}
          </button>
        </form>
      </section>
    </>
  );
}

import { useEffect, useRef, useState } from "react";
import { request } from "./api.js";

const modes = { map: "In-memory chat", mongo: "Saved chats", stateless: "Stateless demo", array: "Shared array demo" };
const newChat = () => ({ id: crypto.randomUUID(), title: "New conversation", messages: [] });

export function Tutor() {
  const [chats, setChats] = useState(() => [newChat()]);
  const [selected, setSelected] = useState(null);
  const [mode, setMode] = useState(null);
  const [prompt, setPrompt] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const end = useRef(null);
  const active = chats.find(({ id }) => id === selected) ?? chats[0];

  useEffect(() => {
    let active = true;
    async function load() {
      const { mode } = await request("/api/tutor/config");
      if (!active) return;
      if (mode === "mongo") {
        const stored = await request("/api/conversations");
        if (!active) return;
        setChats((previous) => [...previous, ...stored]);
      }
      if (active) setMode(mode);
    }
    load().catch((failure) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, []);

  useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [active.messages, pending]);

  async function operate(action) {
    if (pending) return;
    setError("");
    setPending(true);
    try {
      await action();
    } catch (failure) {
      setError(failure.message);
    } finally {
      setPending(false);
    }
  }

  function startChat() {
    const chat = newChat();
    setChats((items) => [chat, ...items]);
    setSelected(chat.id);
    setPrompt("");
    setError("");
  }

  function switchChat(chat) {
    if (chat.id === active.id) return;
    return operate(async () => {
      if (!chat.messages) {
        const { messages } = await request(`/api/conversations/${chat.id}/messages`);
        setChats((items) => items.map((record) => record.id === chat.id ? { ...record, messages } : record));
      }
      setSelected(chat.id);
      setPrompt("");
    });
  }

  function send(event) {
    event.preventDefault();
    const content = prompt.trim();
    if (!content || !mode) return;
    const origin = active.id;
    return operate(async () => {
      const data = await request("/api/tutor/chat", "POST", { conversationId: origin, prompt: content });
      if (data.conversationId !== origin) throw new Error("The reply has an unexpected conversation ID.");
      setChats((items) => items.map((chat) => chat.id === origin ? {
        ...chat,
        title: chat.messages.length ? chat.title : content.slice(0, 100),
        messages: [...chat.messages, { role: "user", content }, { role: "assistant", content: data.response }],
      } : chat));
      setPrompt("");
    });
  }

  function clearChat() {
    const id = active.id;
    return operate(async () => {
      await request(`/api/tutor/conversations/${id}`, "DELETE");
      setChats((items) => items.map((chat) => chat.id === id ? { id, title: "New conversation", messages: [] } : chat));
      setPrompt("");
    });
  }

  return <div className="workspace">
    <a className="skip" href="#conversation">Skip to conversation</a>
    <aside>
      <div className="brand">StudyPilot</div>
      <p className="mode">{mode ? modes[mode] : "Connecting…"}</p>
      <button className="new-chat" type="button" disabled={pending || !mode} onClick={startChat}>New chat</button>
      <nav aria-label="Conversations">
        {chats.map((chat) => <button key={chat.id} type="button" disabled={pending}
          aria-current={chat.id === active.id ? "true" : undefined} onClick={() => switchChat(chat)}>{chat.title}</button>)}
      </nav>
    </aside>
    <main id="conversation">
      <header>
        <div><h1>Coding tutor</h1><p>{active.title}</p></div>
        <button type="button" className="clear" disabled={pending || !active.messages?.length} onClick={clearChat}>Clear chat</button>
      </header>
      <div className="transcript" aria-label="Chat messages" aria-live="polite">
        {active.messages?.length ? active.messages.map(({ role, content }, index) =>
          <article key={index} className={role}><strong>{role === "user" ? "You" : "Tutor"}</strong><p>{content}</p></article>)
          : <p className="empty">Ask a coding question to start this conversation.</p>}
        {pending && <p role="status">Working…</p>}
        <div ref={end} />
      </div>
      <form onSubmit={send}>
        {error && <p className="error" role="alert">{error}</p>}
        <label htmlFor="prompt">Your question</label>
        <textarea id="prompt" value={prompt} disabled={pending || !mode} maxLength={12000}
          onChange={(event) => setPrompt(event.target.value)} rows={3} />
        <button type="submit" disabled={pending || !prompt.trim() || !mode}>Send message</button>
      </form>
    </main>
  </div>;
}

const $ = s => document.querySelector(s);
const input = $("#messageInput");
const form = $("#chatForm");
const messages = $("#messages");
const welcome = $("#welcome");
const history = $("#history");
const send = $("#sendBtn");
const API_BASE = "https://astra-ai-api.onrender.com";
const MAX_CHAT_MESSAGES = 100;
const RECENT_CONTEXT_MESSAGES = 10;
const STORAGE_KEY = "astra-ai-chats-v1";
let chats = [];
let activeId = null;
let busy = false;

const makeId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function activeChat() { return chats.find(c => c.id === activeId); }

function persistChats() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ chats, activeId })); } catch (error) { console.warn("ASTRA: não foi possível salvar o histórico neste dispositivo.", error); }
}

function loadChats() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved && Array.isArray(saved.chats)) {
      chats = saved.chats.filter(c => c && typeof c.id === "string" && Array.isArray(c.messages)).slice(-50).map(c => ({
        id: c.id,
        title: String(c.title || "Conversa").slice(0, 80),
        messages: c.messages.filter(m => m && ["user", "assistant"].includes(m.role)).slice(-MAX_CHAT_MESSAGES).map(m => ({ role: m.role, text: String(m.text || "").slice(0, 12000) })),
        summary: String(c.summary || "").slice(0, 7000),
        summarizedCount: Math.max(0, Math.min(Number(c.summarizedCount) || 0, c.messages.length))
      }));
      activeId = chats.some(c => c.id === saved.activeId) ? saved.activeId : (chats.at(-1)?.id || null);
    }
  } catch (error) {
    console.warn("ASTRA: histórico local inválido; iniciando uma conversa nova.", error);
    chats = [];
    activeId = null;
  }
  if (!activeChat()) newChat();
  else { renderChat(); renderHistory(); }
}

function renderHistory() {
  history.innerHTML = "";
  chats.slice().reverse().forEach(c => {
    const b = document.createElement("button");
    b.className = "history-item" + (c.id === activeId ? " active" : "");
    b.textContent = c.title;
    b.onclick = () => { activeId = c.id; renderChat(); renderHistory(); closeMenu(); };
    history.append(b);
  });
  persistChats();
}

function addMessage(role, text) {
  const c = activeChat();
  if (!c) return;
  c.messages.push({ role, text });
  if (c.messages.length > MAX_CHAT_MESSAGES) {
    const removed = c.messages.length - MAX_CHAT_MESSAGES;
    c.messages.splice(0, removed);
    c.summarizedCount = Math.max(0, (c.summarizedCount || 0) - removed);
  }
  if (c.messages.filter(m => m.role === "user").length === 1) {
    c.title = text.slice(0, 34) + (text.length > 34 ? "…" : "");
  }
  renderChat();
  renderHistory();
}

function renderChat() {
  const c = activeChat();
  messages.innerHTML = "";
  welcome.hidden = !!(c && c.messages.length);
  if (!c) return;
  c.messages.forEach(m => {
    const row = document.createElement("article");
    row.className = "message " + m.role;
    if (m.role === "assistant") {
      const av = document.createElement("div");
      av.className = "message-avatar";
      av.textContent = "✳";
      row.append(av);
    }
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    bubble.textContent = m.text;
    row.append(bubble);
    messages.append(row);
  });
  $("#chatArea").scrollTop = $("#chatArea").scrollHeight;
}

function newChat() {
  const c = { id: makeId(), title: "Nova conversa", messages: [], summary: "", summarizedCount: 0 };
  chats.push(c);
  activeId = c.id;
  renderChat();
  renderHistory();
  input.focus();
  closeMenu();
}

function closeMenu() {
  $("#sidebar").classList.remove("open");
  $("#scrim").classList.remove("show");
}
function openMenu() {
  $("#sidebar").classList.add("open");
  $("#scrim").classList.add("show");
}

async function readStream(response, onToken) {
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || data.message || "O servidor não conseguiu responder.");
  }
  if (!response.body) throw new Error("O navegador não recebeu o fluxo de resposta.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let answer = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() || "";
    for (const event of events) {
      const line = event.split("\n").find(x => x.startsWith("data:"));
      if (!line) continue;
      let data;
      try { data = JSON.parse(line.slice(5).trim()); } catch { continue; }
      if (data.error) throw new Error(data.error);
      if (data.token) {
        answer += data.token;
        if (onToken) onToken(answer);
      }
    }
  }
  return answer.trim();
}

async function summarizeOlderContext(chat) {
  const recentLimit = chat.summary ? RECENT_CONTEXT_MESSAGES - 1 : RECENT_CONTEXT_MESSAGES;
  const olderEnd = chat.messages.length - recentLimit - 1;
  const start = chat.summarizedCount || 0;
  const pendingCount = olderEnd - start;
  if (pendingCount <= 0) return;
  const end = Math.min(olderEnd, start + 9);
  const batch = chat.messages.slice(start, end);
  if (!batch.length) return;

  const response = await fetch(API_BASE + "/api/summarize", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ summary: chat.summary || "", history: batch })
  });
  const updatedSummary = await readStream(response);
  if (updatedSummary) {
    chat.summary = updatedSummary.slice(0, 7000);
    chat.summarizedCount = end;
  }
}

async function askServer(text, chat, onToken) {
  const previous = chat.messages.slice(0, -1).slice(chat.summary ? -9 : -10);
  const response = await fetch(API_BASE + "/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message: text, history: previous, summary: chat.summary || "" })
  });
  const answer = await readStream(response, onToken);
  return answer || "Não recebi uma resposta do servidor.";
}

async function submit(text) {
  text = text.trim();
  if (!text || busy) return;
  if (!activeChat()) newChat();
  const chat = activeChat();
  addMessage("user", text);
  input.value = "";
  resize();
  busy = true;
  send.disabled = true;

  const typing = document.createElement("div");
  typing.className = "typing";
  typing.textContent = "ASTRA está pensando…";
  messages.append(typing);
  $("#chatArea").scrollTop = $("#chatArea").scrollHeight;

  try {
    try {
      await summarizeOlderContext(chat);
    } catch (summaryError) {
      console.warn("ASTRA: não foi possível atualizar o resumo de contexto.", summaryError);
    }

    const row = document.createElement("article");
    row.className = "message assistant";
    const av = document.createElement("div");
    av.className = "message-avatar";
    av.textContent = "✳";
    const bubble = document.createElement("div");
    bubble.className = "bubble";
    row.append(av, bubble);
    typing.remove();
    messages.append(row);

    const answer = await askServer(text, chat, partial => {
      bubble.textContent = partial;
      $("#chatArea").scrollTop = $("#chatArea").scrollHeight;
    });
    chat.messages.push({ role: "assistant", text: answer });
    renderChat();
    renderHistory();
  } catch (e) {
    typing.remove();
    addMessage("assistant", "Não consegui responder: " + e.message);
  } finally {
    busy = false;
    send.disabled = false;
    input.focus();
  }
}

function resize() {
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 180) + "px";
}

form.addEventListener("submit", e => { e.preventDefault(); submit(input.value); });
input.addEventListener("input", resize);
input.addEventListener("keydown", e => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    form.requestSubmit();
  }
});
$("#newChat").onclick = newChat;
$("#openSidebar").onclick = openMenu;
$("#closeSidebar").onclick = closeMenu;
$("#scrim").onclick = closeMenu;
document.querySelectorAll(".suggestion").forEach(b => b.onclick = () => submit(b.dataset.prompt));
$("#shareBtn").onclick = async () => {
  try {
    await navigator.clipboard.writeText(location.href);
    $("#shareBtn").textContent = "Link copiado ✓";
    setTimeout(() => $("#shareBtn").textContent = "Compartilhar ↗", 1800);
  } catch {
    $("#shareBtn").textContent = "Copie o endereço do site";
  }
};
$("#settingsBtn").onclick = () => alert("O provedor de IA é configurado pelo responsável no painel do Render. Nunca compartilhe chaves secretas.");
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
}
loadChats();

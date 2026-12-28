const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = Number(process.env.PORT || 10000);
const PUBLIC_DIR = path.join(__dirname, "public");
const MAX_BODY = 64 * 1024;
const DEFAULT_ORIGIN = "https://astra-ai-hwam.onrender.com";
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json; charset=utf-8"
};
const requests = new Map();

function send(res, status, body, type = "application/json; charset=utf-8", req = null) {
  const origin = req?.headers?.origin || "";
  const allowedOrigin = process.env.ASTRA_FRONTEND_ORIGIN || DEFAULT_ORIGIN;
  const cors = origin === allowedOrigin
    ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin" }
    : {};
  res.writeHead(status, {
    "Content-Type": type,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "no-store",
    ...cors
  });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
}
function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", chunk => {
      raw += chunk;
      if (raw.length > MAX_BODY) {
        reject(new Error("A solicitação é muito grande."));
        req.destroy();
      }
    });
    req.on("end", () => {
      try { resolve(JSON.parse(raw || "{}")); }
      catch { reject(new Error("Formato de mensagem inválido.")); }
    });
    req.on("error", reject);
  });
}
function rateLimit(req, bucket = "chat", limit = 30) {
  const ip = req.headers["x-forwarded-for"]?.split(",")[0]?.trim() || req.socket.remoteAddress || "unknown";
  const key = bucket + ":" + ip;
  const now = Date.now();
  const entry = requests.get(key) || { start: now, count: 0 };
  if (now - entry.start > 10 * 60 * 1000) {
    entry.start = now;
    entry.count = 0;
  }
  entry.count++;
  requests.set(key, entry);
  if (requests.size > 5000) requests.clear();
  return entry.count <= limit;
}
function providerReady() {
  return Boolean(process.env.AI_API_KEY && process.env.AI_MODEL && process.env.AI_BASE_URL);
}
async function streamModel(messages, res, req) {
  const base = process.env.AI_BASE_URL.replace(/\/+$/, "");
  const endpoint = base.endsWith("/chat/completions") ? base : base + "/chat/completions";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);
  const origin = req.headers.origin || "";
  const allowedOrigin = process.env.ASTRA_FRONTEND_ORIGIN || DEFAULT_ORIGIN;
  const cors = origin === allowedOrigin
    ? { "Access-Control-Allow-Origin": origin, "Vary": "Origin" }
    : {};
  try {
    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + process.env.AI_API_KEY
      },
      body: JSON.stringify({
        model: process.env.AI_MODEL,
        messages,
        temperature: 0.7,
        stream: true
      }),
      signal: controller.signal
    });
    if (!upstream.ok) {
      const data = await upstream.json().catch(() => ({}));
      throw new Error(data.error?.message || data.message || "HTTP " + upstream.status);
    }
    if (!upstream.body) throw new Error("O provedor não oferece resposta em streaming.");
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
      ...cors
    });
    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const item = JSON.parse(payload);
          const token = item.choices?.[0]?.delta?.content;
          if (typeof token === "string" && token) {
            res.write("data: " + JSON.stringify({ token }) + "\n\n");
          }
        } catch {}
      }
    }
    res.write("data: " + JSON.stringify({ done: true }) + "\n\n");
    res.end();
  } catch (error) {
    const message = error.name === "AbortError"
      ? "O provedor demorou demais para responder. Tente novamente."
      : error.message || "Erro ao consultar o provedor de IA.";
    if (res.headersSent) {
      res.write("data: " + JSON.stringify({ error: message }) + "\n\n");
      res.end();
    } else {
      send(res, error.name === "AbortError" ? 504 : 502, { error: message }, "application/json; charset=utf-8", req);
    }
  } finally {
    clearTimeout(timeout);
  }
}
function serveFile(res, pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); }
  catch { return send(res, 400, "Endereço inválido.", "text/plain; charset=utf-8"); }
  const relative = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  const file = path.resolve(PUBLIC_DIR, relative);
  if (file !== PUBLIC_DIR && !file.startsWith(PUBLIC_DIR + path.sep)) {
    return send(res, 403, "Acesso negado.", "text/plain; charset=utf-8");
  }
  fs.readFile(file, (error, content) => {
    if (error) return send(res, 404, "Não encontrado.", "text/plain; charset=utf-8");
    send(res, 200, content, MIME[path.extname(file)] || "application/octet-stream");
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const allowedOrigin = process.env.ASTRA_FRONTEND_ORIGIN || DEFAULT_ORIGIN;

  if (req.method === "OPTIONS") {
    const origin = req.headers.origin || "";
    if (origin !== allowedOrigin) return send(res, 403, { error: "Origem não permitida." });
    res.writeHead(204, {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Vary": "Origin"
    });
    return res.end();
  }

  if (req.method === "GET" && url.pathname === "/api/status") {
    return send(res, 200, {
      app: "ASTRA AI",
      server: "online",
      aiConfigured: providerReady(),
      provider: process.env.AI_PROVIDER_NAME || "API compatível"
    }, "application/json; charset=utf-8", req);
  }


  if (req.method === "POST" && url.pathname === "/api/summarize") {
    if (!rateLimit(req, "summary", 30)) {
      return send(res, 429, { error: "Muitas atualizações de contexto. Aguarde um pouco." }, "application/json; charset=utf-8", req);
    }
    try {
      const body = await readJson(req);
      if (!providerReady()) {
        return send(res, 503, { error: "O provedor de IA ainda não está configurado no servidor." }, "application/json; charset=utf-8", req);
      }
      const previousSummary = String(body.summary || "").slice(0, 7000);
      const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
      const messages = [
        {
          role: "system",
          content: "Você mantém a memória de contexto de uma conversa. Atualize o resumo anterior usando as mensagens novas. Preserve fatos concretos, nomes, preferências, objetivos, decisões, restrições, números importantes e perguntas ainda não resolvidas. Remova repetições e detalhes sem utilidade futura. Não invente nada. Escreva um resumo compacto em português brasileiro, em terceira pessoa, com até 1800 caracteres. Retorne somente o resumo."
        },
        ...(previousSummary ? [{ role: "system", content: "Resumo anterior confirmado:\n" + previousSummary }] : []),
        ...history
          .filter(item => item && ["user", "assistant"].includes(item.role))
          .map(item => ({
            role: item.role,
            content: String(item.text || item.content || "").slice(0, 5000)
          }))
          .filter(item => item.content.trim()),
        { role: "user", content: "Atualize a memória compacta com as mensagens acima. Não responda à conversa; produza somente o resumo atualizado." }
      ];
      if (messages.length > 11) messages.splice(2, messages.length - 11);
      return await streamModel(messages, res, req);
    } catch (error) {
      return send(res, 502, { error: error.message || "Não foi possível atualizar o contexto." }, "application/json; charset=utf-8", req);
    }
  }

  if (req.method === "POST" && url.pathname === "/api/chat") {
    if (!rateLimit(req)) {
      return send(res, 429, { error: "Muitas mensagens em pouco tempo. Aguarde alguns minutos." }, "application/json; charset=utf-8", req);
    }
    try {
      const body = await readJson(req);
      const message = String(body.message || "").trim();
      if (!message) {
        return send(res, 400, { error: "Escreva uma mensagem." }, "application/json; charset=utf-8", req);
      }
      if (message.length > 12000) {
        return send(res, 413, { error: "A mensagem passou do limite de 12.000 caracteres." }, "application/json; charset=utf-8", req);
      }
      if (!providerReady()) {
        return send(res, 503, {
          error: "O servidor está online, mas falta configurar o provedor de IA no Render (AI_BASE_URL, AI_MODEL e AI_API_KEY)."
        }, "application/json; charset=utf-8", req);
      }
      const summary = String(body.summary || "").slice(0, 7000);
      const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
      const context = [
        summary ? "Resumo anterior da conversa:\n" + summary : "",
        ...history
          .filter(item => item && ["user", "assistant"].includes(item.role))
          .map(item => (item.role === "user" ? "Usuário: " : "ASTRA: ") + String(item.text || item.content || "").slice(0, 3000))
          .filter(item => item.trim())
      ].filter(Boolean).join("\n\n");
      const userContent = context
        ? "Contexto anterior (use apenas como referência):\n" + context + "\n\nMensagem atual do usuário:\n" + message
        : message;
      const messages = [
        {
          role: "system",
          content: "Você é ASTRA AI, um assistente útil, claro, honesto e cuidadoso. Responda em português brasileiro quando a pessoa escrever em português. Não invente fatos; quando não souber, diga isso. Organize respostas complexas com títulos e listas."
        },
        { role: "user", content: userContent }
      ];
      return await streamModel(messages, res, req);
    } catch (error) {
      const timedOut = error.name === "AbortError";
      return send(res, timedOut ? 504 : 502, {
        error: timedOut
          ? "O provedor demorou demais para responder. Tente novamente."
          : error.message || "Erro ao consultar o provedor de IA."
      }, "application/json; charset=utf-8", req);
    }
  }

  if (req.method !== "GET" && req.method !== "HEAD") {
    return send(res, 405, { error: "Método não permitido." });
  }
  serveFile(res, url.pathname);
});

server.listen(PORT, "0.0.0.0", () => {
  console.log("ASTRA AI API iniciado na porta " + PORT);
});

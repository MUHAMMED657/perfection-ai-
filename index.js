const conversation = document.getElementById("conversation");
const welcomeMarkup = conversation.innerHTML;
const chatList = document.getElementById("chatList");
const composer = document.getElementById("composer");
const messageInput = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");
const newChatButton = document.getElementById("newChat");
document.getElementById("newChatShortcut").textContent =
  /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ K" : "Ctrl K";
const sidebar = document.getElementById("sidebar");
const menuButton = document.getElementById("menuButton");
const modeButton = document.querySelector(".mode-button");
const modelStatus = document.getElementById("modelStatus");
const modelSelect = document.getElementById("modelSelect");
const settingsDialog = document.getElementById("settingsDialog");
const setupStatus = document.getElementById("setupStatus");
const shareButton = document.getElementById("shareConversation");
let availableModels = [];
let selectedModel = "";
let threads = [];
let activeThreadId = "";
const threadStorageKey = "perfection-ai-threads";
try {
  selectedModel = localStorage.getItem("perfection-ai-user-model") || "";
} catch (_) {}

const conversationHistory = [];

function escapeHtml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function formatMessage(text) {
  return escapeHtml(text)
    .replace(/^#{1,3}\s+(.+)$/gm, (_, heading) =>
      `<strong>${heading.replace(/\*\*(.+?)\*\*/g, "$1")}</strong>`
    )
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/^[-*] /gm, "• ")
    .replace(/\n/g, "<br>");
}

function createMessageElement(text, role) {
  const message = document.createElement("div");
  message.className = `message ${role}`;

  if (role === "ai") {
    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = "P";
    message.appendChild(avatar);
  }

  const bubble = document.createElement("div");
  bubble.className = "message-bubble";
  bubble.innerHTML = formatMessage(text);
  message.appendChild(bubble);
  return message;
}

function saveConversationHistory() {
  const activeThread = threads.find((thread) => thread.id === activeThreadId);
  if (!activeThread) return;

  const firstUserMessage = conversationHistory.find((message) => message.role === "user");
  if (firstUserMessage && activeThread.messages.every((message) => message.role !== "user")) {
    activeThread.title = firstUserMessage.text.slice(0, 42);
  }
  activeThread.messages = conversationHistory.slice(-100);
  activeThread.updatedAt = Date.now();
  threads.sort((first, second) => second.updatedAt - first.updatedAt);
  threads = threads.slice(0, 30);
  persistThreads();
  renderChatList();
}

function persistThreads() {
  try {
    localStorage.setItem(threadStorageKey, JSON.stringify({ threads, activeThreadId }));
  } catch (_) {}
}

function formatThreadTime(timestamp) {
  const elapsed = Math.max(0, Date.now() - timestamp);
  if (elapsed < 60 * 60 * 1000) return "Now";
  if (elapsed < 24 * 60 * 60 * 1000) return `${Math.floor(elapsed / (60 * 60 * 1000))}h`;
  if (elapsed < 7 * 24 * 60 * 60 * 1000) return `${Math.floor(elapsed / (24 * 60 * 60 * 1000))}d`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function renderChatList() {
  chatList.replaceChildren();
  if (!threads.length) {
    const emptyState = document.createElement("p");
    emptyState.className = "history-empty";
    emptyState.textContent = "No conversations yet";
    chatList.appendChild(emptyState);
    return;
  }

  threads.forEach((thread) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `chat-item${thread.id === activeThreadId ? " active" : ""}`;
    button.dataset.threadId = thread.id;

    if (thread.id === activeThreadId) {
      const dot = document.createElement("span");
      dot.className = "status-dot";
      button.appendChild(dot);
    }

    const title = document.createElement("span");
    title.className = "chat-title";
    title.textContent = thread.title || "New conversation";
    button.appendChild(title);

    const time = document.createElement("span");
    time.className = "chat-time";
    time.textContent = formatThreadTime(thread.updatedAt);
    button.appendChild(time);
    chatList.appendChild(button);
  });
}

function startConversation() {
  activeThreadId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  threads.unshift({
    id: activeThreadId,
    title: "New conversation",
    updatedAt: Date.now(),
    messages: []
  });
}

function openConversation(threadId) {
  const thread = threads.find((item) => item.id === threadId);
  if (!thread) return;

  activeThreadId = thread.id;
  conversationHistory.splice(0, conversationHistory.length, ...thread.messages);
  conversation.hidden = false;
  gameView.hidden = true;
  composerWrap.hidden = false;
  conversation.className = "conversation";
  conversation.innerHTML = "";

  if (conversationHistory.length) {
    conversation.classList.add("chat-active");
    conversationHistory.forEach(({ text, role }) => {
      conversation.appendChild(createMessageElement(text, role));
    });
  } else {
    conversation.innerHTML = welcomeMarkup;
  }

  persistThreads();
  renderChatList();
  sidebar.classList.remove("open");
  conversation.scrollTop = conversation.scrollHeight;
}

function loadSavedThreads() {
  try {
    const saved = JSON.parse(localStorage.getItem(threadStorageKey) || "null");
    if (saved && Array.isArray(saved.threads)) {
      threads = saved.threads
        .filter((thread) =>
          thread &&
          typeof thread.id === "string" &&
          Array.isArray(thread.messages)
        )
        .map((thread) => ({
          id: thread.id,
          title: typeof thread.title === "string" ? thread.title : "New conversation",
          updatedAt: Number.isFinite(thread.updatedAt) ? thread.updatedAt : Date.now(),
          messages: thread.messages.filter((message) =>
            message &&
            typeof message.text === "string" &&
            (message.role === "user" || message.role === "ai")
          ).slice(-100)
        }))
        .slice(0, 30);
      activeThreadId = typeof saved.activeThreadId === "string" ? saved.activeThreadId : "";
    } else {
      const legacyMessages = JSON.parse(localStorage.getItem("perfection-ai-history") || "[]");
      const messages = Array.isArray(legacyMessages)
        ? legacyMessages.filter((message) =>
          message &&
          typeof message.text === "string" &&
          (message.role === "user" || message.role === "ai")
        ).slice(-100)
        : [];
      if (messages.length) {
        const firstUserMessage = messages.find((message) => message.role === "user");
        activeThreadId = `migrated-${Date.now()}`;
        threads = [{
          id: activeThreadId,
          title: firstUserMessage ? firstUserMessage.text.slice(0, 42) : "Previous conversation",
          updatedAt: Date.now(),
          messages
        }];
        persistThreads();
      }
    }
  } catch (_) {
    threads = [];
    activeThreadId = "";
  }

  renderChatList();
  if (threads.some((thread) => thread.id === activeThreadId)) {
    openConversation(activeThreadId);
  }
}

function addMessage(text, role) {
  const message = createMessageElement(text, role);
  conversation.appendChild(message);
  conversationHistory.push({ text, role });
  saveConversationHistory();
  conversation.scrollTop = conversation.scrollHeight;
}

function showTyping() {
  const message = document.createElement("div");
  message.className = "message ai";
  message.id = "typingMessage";
  message.innerHTML = `
    <div class="message-avatar">P</div>
    <div class="message-bubble"><div class="typing"><span></span><span></span><span></span></div></div>
  `;
  conversation.appendChild(message);
  conversation.scrollTop = conversation.scrollHeight;
}

function submitPrompt(prompt) {
  const text = prompt.trim();
  if (!text || sendButton.disabled) return;

  sendButton.disabled = true;
  newChatButton.disabled = true;
  if (!activeThreadId) startConversation();
  conversation.classList.add("chat-active");
  addMessage(text, "user");
  messageInput.value = "";
  messageInput.style.height = "38px";
  showTyping();

  askAssistant(text);
}

async function askAssistant(prompt) {
  let assistantDraft = null;
  let assistantText = "";
  try {
    const model = modelSelect.value || selectedModel;
    if (!model) {
      throw new Error("No local model is installed. Open Settings for the setup steps.");
    }

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content: modeButton.classList.contains("active")
              ? "You are Perfection AI, a helpful general-purpose assistant. Think carefully and check factual claims before answering. Answer naturally in the user's language. Explain simply for children when asked. Be concise, accurate, and honest about uncertainty. Do not reveal private reasoning, invent facts, contradict yourself, overuse emojis, or ask unnecessary follow-up questions."
              : "You are Perfection AI, a helpful general-purpose assistant. Answer naturally in the user's language. Explain simply for children when asked. Be concise, accurate, and honest about uncertainty. Do not invent facts, contradict yourself, overuse emojis, or ask unnecessary follow-up questions."
          },
          ...conversationHistory.slice(-8).map((item) => ({
            role: item.role === "ai" ? "assistant" : "user",
            content: item.text
          }))
        ]
      })
    });

    if (!response.ok) {
      const data = await response.json();
      throw new Error(data.error || "The local AI request failed.");
    }

    if (!response.body) {
      throw new Error("Streaming responses are not supported by this browser.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pending = "";

    function handleChunk(line) {
      if (!line.trim()) return;
      const chunk = JSON.parse(line);
      if (chunk.error) throw new Error(chunk.error);
      const content = chunk.message?.content;
      if (!content) return;

      assistantText += content;
      if (!assistantDraft) {
        const typing = document.getElementById("typingMessage");
        if (typing) typing.remove();
        assistantDraft = createMessageElement("", "ai");
        conversation.appendChild(assistantDraft);
      }

      assistantDraft.querySelector(".message-bubble").innerHTML = formatMessage(assistantText);
      conversation.scrollTop = conversation.scrollHeight;
    }

    while (true) {
      const { done, value } = await reader.read();
      pending += decoder.decode(value || new Uint8Array(), { stream: !done });
      const lines = pending.split(/\r?\n/);
      pending = lines.pop() || "";
      lines.forEach(handleChunk);
      if (done) break;
    }
    if (pending.trim()) handleChunk(pending);

    if (!assistantDraft || !assistantText.trim()) {
      throw new Error("The model returned an empty answer. Try again.");
    }
    conversationHistory.push({ text: assistantText.trim(), role: "ai" });
    saveConversationHistory();
  } catch (error) {
    const typing = document.getElementById("typingMessage");
    if (typing) typing.remove();
    if (assistantDraft) assistantDraft.remove();
    addMessage(error.message || "Could not connect to your local AI. Check Settings and try again.", "ai");
  } finally {
    sendButton.disabled = false;
    newChatButton.disabled = false;
  }
}

async function refreshModels() {
  modelStatus.textContent = "Checking local AI…";
  setupStatus.textContent = "Checking connection…";
  modelSelect.innerHTML = '<option value="">Checking Ollama…</option>';

  try {
    const response = await fetch("/api/status", { cache: "no-store" });
    const data = await response.json();
    availableModels = data.models || [];
    modelSelect.innerHTML = "";

    if (!data.ollama) {
      modelStatus.textContent = "Ollama not running";
      setupStatus.textContent = "Start Ollama, then check again.";
      modelSelect.add(new Option("Ollama is not running", ""));
      return;
    }

    if (!availableModels.length) {
      modelStatus.textContent = "Install a local model";
      setupStatus.textContent = "Ollama is running, but no model is installed.";
      modelSelect.add(new Option("No models installed", ""));
      return;
    }

    availableModels.forEach(({ name }) => {
      modelSelect.add(new Option(name, name));
    });
    if (!availableModels.some(({ name }) => name === selectedModel)) {
      selectedModel = availableModels.find(({ name }) => name === "qwen3:1.7b")?.name ||
        availableModels.find(({ name }) => name === "qwen3:4b")?.name ||
        availableModels[0].name;
    }
    modelSelect.value = selectedModel;
    modelStatus.textContent = `Ready · ${selectedModel}`;
    setupStatus.textContent = "Connected. Your prompts stay on this computer.";
  } catch (_) {
    modelStatus.textContent = location.protocol === "file:" ? "Start start.bat first" : "App server unavailable";
    setupStatus.textContent = location.protocol === "file:"
      ? "Close this file tab, then launch the app with start.bat."
      : "Restart start.bat, then check again.";
    modelSelect.innerHTML = "";
    modelSelect.add(new Option("Start the app server first", ""));
  }
}

composer.addEventListener("submit", (event) => {
  event.preventDefault();
  submitPrompt(messageInput.value);
});

messageInput.addEventListener("input", () => {
  messageInput.style.height = "38px";
  messageInput.style.height = `${Math.min(messageInput.scrollHeight, 120)}px`;
});

messageInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    submitPrompt(messageInput.value);
  }
});

conversation.addEventListener("click", (event) => {
  const suggestion = event.target.closest(".suggestion");
  if (suggestion) submitPrompt(suggestion.dataset.prompt);
});

chatList.addEventListener("click", (event) => {
  const item = event.target.closest("[data-thread-id]");
  if (item && !sendButton.disabled) openConversation(item.dataset.threadId);
});

newChatButton.addEventListener("click", () => {
  if (sendButton.disabled) return;
  conversationHistory.length = 0;
  activeThreadId = "";
  persistThreads();
  renderChatList();
  conversation.className = "conversation";
  conversation.innerHTML = welcomeMarkup;
  closeGameView();
  sidebar.classList.remove("open");
  messageInput.focus();
});

shareButton.addEventListener("click", async () => {
  const transcript = conversationHistory
    .map(({ role, text }) => `${role === "user" ? "You" : "Perfection AI"}: ${text}`)
    .join("\n\n");
  if (!transcript) return;

  try {
    if (navigator.share) {
      await navigator.share({ title: "Perfection AI conversation", text: transcript });
    } else {
      await navigator.clipboard.writeText(transcript);
      shareButton.setAttribute("aria-label", "Conversation copied");
      window.setTimeout(() => shareButton.setAttribute("aria-label", "Share conversation"), 1800);
    }
  } catch (error) {
    if (error.name !== "AbortError") {
      shareButton.setAttribute("aria-label", "Could not share conversation");
      window.setTimeout(() => shareButton.setAttribute("aria-label", "Share conversation"), 2500);
    }
  }
});

document.getElementById("settingsButton").addEventListener("click", () => {
  settingsDialog.showModal();
  refreshModels();
});
document.getElementById("profileButton").addEventListener("click", () => {
  document.getElementById("settingsButton").click();
});
document.getElementById("refreshModels").addEventListener("click", refreshModels);
modelSelect.addEventListener("change", () => {
  selectedModel = modelSelect.value;
  try {
    localStorage.setItem("perfection-ai-user-model", selectedModel);
  } catch (_) {}
  modelStatus.textContent = selectedModel ? `Ready · ${selectedModel}` : "Install a local model";
});

menuButton.addEventListener("click", () => sidebar.classList.toggle("open"));
modeButton.addEventListener("click", () => modeButton.classList.toggle("active"));

document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    newChatButton.click();
  }
});

const gameView = document.getElementById("gameView");
const gamesTab = document.getElementById("gamesTab");
const closeGames = document.getElementById("closeGames");
const composerWrap = document.querySelector(".composer-wrap");

function openGames() {
  conversation.hidden = true;
  gameView.hidden = false;
  composerWrap.hidden = true;
  sidebar.classList.remove("open");
}

function closeGameView() {
  gameView.hidden = true;
  conversation.hidden = false;
  composerWrap.hidden = false;
}

gamesTab.addEventListener("click", openGames);
closeGames.addEventListener("click", closeGameView);

const breathOrb = document.getElementById("breathOrb");
const breathText = document.getElementById("breathText");
const breathButton = document.getElementById("breathButton");
const breathStatus = document.getElementById("breathStatus");
let breathing = false;
let breathTimer;

breathButton.addEventListener("click", () => {
  breathing = !breathing;
  if (!breathing) {
    window.clearInterval(breathTimer);
    breathOrb.classList.remove("active");
    breathText.textContent = "Begin";
    breathStatus.textContent = "Ready";
    breathButton.textContent = "Start breathing";
    return;
  }

  breathOrb.classList.add("active");
  breathStatus.textContent = "In progress";
  breathButton.textContent = "Pause";
  let inhale = true;

  function updateBreath() {
    breathText.textContent = inhale ? "Breathe in" : "Breathe out";
    inhale = !inhale;
  }

  updateBreath();
  breathTimer = window.setInterval(updateBreath, 4000);
});

const tileGrid = document.getElementById("tileGrid");
const tileStatus = document.getElementById("tileStatus");
const shuffleTiles = document.getElementById("shuffleTiles");

function makeTiles() {
  tileGrid.innerHTML = "";
  for (let index = 0; index < 16; index++) {
    const tile = document.createElement("button");
    tile.className = "tile";
    tile.type = "button";
    tile.setAttribute("aria-label", "Color tile");
    tile.addEventListener("click", () => {
      tile.classList.toggle("active");
      const activeCount = tileGrid.querySelectorAll(".tile.active").length;
      if (activeCount === 16) tileStatus.textContent = "Perfect flow!";
      else tileStatus.textContent = `${activeCount} / 16 connected`;
    });
    tileGrid.appendChild(tile);
  }
  tileStatus.textContent = "Match the colors";
}

function shuffleTileColors() {
  makeTiles();
  tileGrid.querySelectorAll(".tile").forEach((tile) => {
    if (Math.random() > 0.55) tile.classList.add("active");
  });
  const activeCount = tileGrid.querySelectorAll(".tile.active").length;
  tileStatus.textContent = activeCount === 16 ? "Perfect flow!" : `${activeCount} / 16 connected`;
}

shuffleTiles.addEventListener("click", shuffleTileColors);
makeTiles();
refreshModels();
loadSavedThreads();
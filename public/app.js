const $=s=>document.querySelector(s);
const input=$("#messageInput"),form=$("#chatForm"),messages=$("#messages"),welcome=$("#welcome"),history=$("#history"),send=$("#sendBtn");
let chats=[],activeId=null,busy=false;
const makeId=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
function activeChat(){return chats.find(c=>c.id===activeId)}
function renderHistory(){history.innerHTML="";chats.slice().reverse().forEach(c=>{const b=document.createElement("button");b.className="history-item"+(c.id===activeId?" active":"");b.textContent=c.title;b.onclick=()=>{activeId=c.id;renderChat();renderHistory();closeMenu()};history.append(b)})}
function addMessage(role,text){const c=activeChat();if(!c)return;c.messages.push({role,text});if(c.messages.length===1)c.title=text.slice(0,34)+(text.length>34?"…":"");renderChat();renderHistory()}
function renderChat(){const c=activeChat();messages.innerHTML="";welcome.hidden=!!(c&&c.messages.length);if(!c)return;c.messages.forEach(m=>{const row=document.createElement("article");row.className="message "+m.role; if(m.role==="assistant"){const av=document.createElement("div");av.className="message-avatar";av.textContent="✳";row.append(av)}const bubble=document.createElement("div");bubble.className="bubble";bubble.textContent=m.text;row.append(bubble);messages.append(row)});$("#chatArea").scrollTop=$("#chatArea").scrollHeight}
function newChat(){const c={id:makeId(),title:"Nova conversa",messages:[]};chats.push(c);activeId=c.id;renderChat();renderHistory();input.focus();closeMenu()}
function closeMenu(){$("#sidebar").classList.remove("open");$("#scrim").classList.remove("show")}
function openMenu(){$("#sidebar").classList.add("open");$("#scrim").classList.add("show")}
async function askServer(text){const r=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:text})});const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.error||data.message||"A API ainda não está configurada.");return data.reply||data.message||data.response||"Não recebi uma resposta do servidor."}
function fallback(text){return "A interface da ASTRA está funcionando, mas o mecanismo de IA ainda não respondeu.\n\nPara ativar respostas reais, configure no servidor um provedor de IA e, se o projeto exigir, o login. Não coloque chaves secretas no navegador ou no repositório.\n\nSua mensagem foi: "+text}
async function submit(text){text=text.trim();if(!text||busy)return;if(!activeChat())newChat();addMessage("user",text);input.value="";resize();busy=true;send.disabled=true;const typing=document.createElement("div");typing.className="typing";typing.textContent="ASTRA está pensando…";messages.append(typing);$("#chatArea").scrollTop=$("#chatArea").scrollHeight;try{let answer=await askServer(text);typing.remove();addMessage("assistant",answer)}catch(e){typing.remove();addMessage("assistant",fallback(text)+"\n\nDetalhe técnico: "+e.message)}finally{busy=false;send.disabled=false;input.focus()}}
function resize(){input.style.height="auto";input.style.height=Math.min(input.scrollHeight,180)+"px"}
form.addEventListener("submit",e=>{e.preventDefault();submit(input.value)});input.addEventListener("input",resize);input.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();form.requestSubmit()}});
$("#newChat").onclick=newChat;$("#openSidebar").onclick=openMenu;$("#closeSidebar").onclick=closeMenu;$("#scrim").onclick=closeMenu;
document.querySelectorAll(".suggestion").forEach(b=>b.onclick=()=>submit(b.dataset.prompt));
$("#shareBtn").onclick=async()=>{try{await navigator.clipboard.writeText(location.href);$("#shareBtn").textContent="Link copiado ✓";setTimeout(()=>$("#shareBtn").textContent="Compartilhar ↗",1800)}catch{$("#shareBtn").textContent="Copie o endereço do site"}};
$("#settingsBtn").onclick=()=>alert("Configurações de conta e provedor de IA são definidas no servidor. Nunca compartilhe suas chaves secretas.");
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(()=>{}));
newChat();
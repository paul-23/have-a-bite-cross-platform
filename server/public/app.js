const socket = io();
const $ = id => document.getElementById(id);
let myId = null, roomCode = null, state = null, privateState = { hand: [] };
let categoryMeta = [{"id": "absurdo", "name": "Absurdo", "emoji": "🌀"}, {"id": "negro", "name": "Humor negro", "emoji": "🖤"}, {"id": "fiesta", "name": "Fiesta", "emoji": "🍻"}, {"id": "picante", "name": "Picante", "emoji": "🌶️"}, {"id": "cotidiano", "name": "Vida cotidiana", "emoji": "☕"}];
let pending = false, settingsKey = "", animationKey = "";
let settingsDraft=null, settingsTimer=null, settingsFlight=false, settingsAwait=null;
const inviteCode = (new URL(location.href).searchParams.get("room") || "").toUpperCase();
const validInvite = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(inviteCode);
function inviteMode(){
  if(!validInvite)return;
  $("room-code").value=inviteCode;
  $("join-code-field").classList.add("hidden");
  $("invite-info").classList.remove("hidden");
  $("invite-info").textContent=`Invitación a la sala ${inviteCode}. Solo falta tu nombre.`;
  $("create-form").classList.add("hidden");
  $("join-form").parentElement.classList.add("invite-grid");
  $("join-name").focus();
}
function syncStepper(input){
  const value=Number(input.value);
  document.querySelectorAll(`[data-target="${input.id}"]`).forEach(b=>b.disabled=Number(b.dataset.step)<0?value<=1:value>=20);
}
document.querySelectorAll("[data-step]").forEach(b=>b.addEventListener("click",()=>{const input=$(b.dataset.target);input.value=Math.max(1,Math.min(20,(Number(input.value)||5)+Number(b.dataset.step)));syncStepper(input);input.dispatchEvent(new Event("change",{bubbles:true}));}));
["target-score","lobby-target"].forEach(id=>{const el=$(id);el.addEventListener("input",()=>syncStepper(el));syncStepper(el);});
function countChars(){
  const field=$("custom-text"), kind=$("custom-kind").value, formatted=formatCard(kind,field.value), n=formatted.length;
  $("char-count").textContent=`${n} / 180`;
  $("char-count").classList.toggle("at-limit",n>=180);
  $("custom-preview").classList.toggle("black-preview",kind==="black");
  $("custom-preview-text").textContent=formatted|| (kind==="black"?"Mi peor idea fue ________.":"Una respuesta inesperada.");
  $("custom-hint").textContent=kind==="black"?"Escribe hasta dos huecos con guiones bajos. Si no escribes ninguno, se añade uno salvo si la consigna termina en ?.":"La respuesta se guarda tal como la escribas.";
  field.setCustomValidity(n>180?"La carta final supera los 180 caracteres.":
    kind==="black"&&(formatted.match(/________/g)?.length||0)>2?"Una consigna admite hasta dos huecos.":"");
}
$("custom-text").addEventListener("input",countChars);
$("custom-kind").addEventListener("change",countChars);
countChars();
inviteMode();
function completePhrase(el, prompt, answers){
  el.replaceChildren();
  const values = Array.isArray(answers) ? answers : answers ? [answers] : [];
  const parts = prompt.split("________");
  parts.forEach((part, index) => {
    el.append(document.createTextNode(part));
    if(index >= parts.length - 1) return;
    if(!values[index]) {
      el.append(document.createTextNode("________"));
      return;
    }
    const strong = document.createElement("strong");
    strong.className = "answer-highlight";
    strong.textContent = values[index].replace(/\.$/, "");
    el.append(strong);
  });
  if(parts.length === 1 && values[0]){
    const strong = document.createElement("strong");
    strong.className = "answer-highlight";
    strong.textContent = values[0];
    el.append(document.createTextNode(" "), strong);
  }
}
async function copyText(value){
  if(navigator.clipboard && window.isSecureContext){try{await navigator.clipboard.writeText(value);return true;}catch{}}
  const field=document.createElement("textarea");field.value=value;field.style.position="fixed";field.style.opacity="0";document.body.append(field);field.select();let ok=false;try{ok=document.execCommand("copy");}catch{}field.remove();return ok;
}
$("share-room").addEventListener("click",async()=>{if(!roomCode)return;const url=new URL(location.href);url.search="";url.hash="";url.searchParams.set("room",roomCode);if(navigator.share){try{await navigator.share({title:"HDP Online",text:"Únete a mi partida",url:url.href});return;}catch(e){if(e.name==="AbortError")return;}}if(await copyText(url.href))toast("Enlace de invitación copiado.");else window.prompt("Copia el enlace de invitación:",url.href);});

socket.on("connect", () => {
  const saved = sessionStorage.getItem("hdp-session");
  if(saved){try{const d=JSON.parse(saved); socket.timeout(5000).emit("resumeRoom",d,(err,result)=>{if(err)return toast("No se pudo recuperar la sesión. Recarga para reintentar.");if(!result?.ok){resetHome();toast(result?.error||"Sesión caducada.");}else showGame(result.code,result.token);});}catch{resetHome();}}
});
socket.on("disconnect",()=>{pending=false;clearTimeout(settingsTimer);settingsDraft=null;settingsAwait=null;settingsFlight=false;settingsKey="";toast("Conexión perdida. Reconectando…");});
socket.on("roomClosed",d=>{resetHome();toast(d.message);});
socket.on("notice", n => toast(n.message));
socket.on("state", s => { state = s; myId=s.myId; privateState=s.private; if(settingsAwait&&sameSettings(s.settings,settingsAwait)){settingsAwait=null;settingsStatus(settingsDraft?"Sincronizando…":"✓ Cambios sincronizados");} render();if(settingsDraft&&!settingsFlight&&!settingsAwait)flushSettings(); });

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.remove("hidden");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.add("hidden"), 3000);
}
function showGame(code, token) {
  sessionStorage.setItem("hdp-session",JSON.stringify({code,token}));
  roomCode = code;
  $("home").classList.add("hidden");
  $("game").classList.remove("hidden");
  $("room-code-display").textContent = code;
}
function resetHome(){const url=new URL(location.href);url.searchParams.delete("room");history.replaceState(null,"",url);$("create-form").classList.remove("hidden");$("join-form").parentElement.classList.remove("invite-grid");$("join-code-field").classList.remove("hidden");$("invite-info").classList.add("hidden");sessionStorage.removeItem("hdp-session");state=null;roomCode=null;pending=false;settingsKey="";animationKey="";clearTimeout(settingsTimer);settingsDraft=null;settingsAwait=null;settingsFlight=false;$("game").classList.add("hidden");$("home").classList.remove("hidden");}
function emitAck(event,data,done){
  if(pending)return;
  if((settingsDraft||settingsFlight||settingsAwait)&&event==="startGame"){toast("Espera a que se sincronicen las reglas.");return;}
  if(!socket.connected){toast("Sin conexión. Inténtalo de nuevo cuando se restablezca.");return;}
  pending=true;
  socket.timeout(5000).emit(event,data,(err,result)=>{
    pending=false;
    if(err||!result?.ok)toast(result?.error||"No se ha podido completar la acción.");
    else if(done)done(result);
    if(state)render();
  });
}
$("create-form").addEventListener("submit", e => {
  e.preventDefault();
  emitAck("createRoom", {
    name: $("create-name").value,
    targetScore: Number($("target-score").value),
    categories: selectedCategories("create-categories")
  }, result => {
    if (!result.ok) return toast(result.error);
    showGame(result.code,result.token);
  });
});
$("join-form").addEventListener("submit", e => {
  e.preventDefault();
  emitAck("joinRoom", {
    name: $("join-name").value,
    code: $("room-code").value
  }, result => {
    if (!result.ok) return toast(result.error);
    showGame(result.code,result.token);
  });
});
$("room-code").addEventListener("input", e => e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
$("copy-code").addEventListener("click", async () => {
  if(await copyText(roomCode))toast("Código copiado.");else window.prompt("Copia el código:",roomCode);
});
$("start-game").addEventListener("click", () => emitAck("startGame", {}));
$("next-round").addEventListener("click", () => emitAck("nextRound", {}));
$("restart-game").onclick=()=>emitAck("restartGame",{});
$("leave-room").onclick=$("back-home").onclick=()=>emitAck("leaveRoom",{},resetHome);
function sameSettings(a,b){return !!a&&!!b&&a.targetScore===b.targetScore&&a.categories.length===b.categories.length&&a.categories.every(c=>b.categories.includes(c));}
function settingsStatus(text){$("settings-status").textContent=text;}
function queueSettings(){
  if(!state||state.phase!=="lobby"||state.hostId!==myId)return;
  const categories=selectedCategories("categories"), targetScore=Number($("lobby-target").value);
  if(!categories.length){renderCategories("categories",(settingsDraft||settingsAwait||state.settings).categories);toast("Activa al menos una categoría.");return;}
  if(!Number.isInteger(targetScore)||targetScore<1||targetScore>20)return;
  settingsDraft={categories,targetScore};settingsStatus("Sincronizando…");$("start-game").disabled=true;
  clearTimeout(settingsTimer);settingsTimer=setTimeout(flushSettings,180);
}
function flushSettings(){
  if(settingsFlight||settingsAwait||!settingsDraft||!socket.connected||state?.phase!=="lobby")return;
  if(sameSettings(settingsDraft,state.settings)){settingsDraft=null;settingsStatus("✓ Cambios sincronizados");render();return;}
  const sent=settingsDraft,code=state.code;settingsDraft=null;settingsFlight=true;
  socket.timeout(5000).emit("configureRoom",sent,(err,result)=>{
    if(state?.code!==code)return;
    settingsFlight=false;
    if(err||!result?.ok){settingsDraft=null;settingsAwait=null;settingsKey="";settingsStatus("No se pudieron sincronizar los cambios");toast(result?.error||"No se pudieron sincronizar las reglas.");render();return;}
    settingsAwait=sent;
    if(sameSettings(state.settings,sent)){settingsAwait=null;settingsStatus("✓ Cambios sincronizados");render();flushSettings();}
  });
}
$("settings-form").onsubmit=e=>{e.preventDefault();queueSettings();};
$("categories").addEventListener("change",queueSettings);
$("lobby-target").addEventListener("change",()=>{const el=$("lobby-target");el.value=Math.max(1,Math.min(20,Math.round(Number(el.value)||5)));syncStepper(el);queueSettings();});
$("custom-form").onsubmit=e=>{e.preventDefault();emitAck("addCustomCard",{kind:$("custom-kind").value,text:$("custom-text").value,category:$("custom-category").value},()=>{$("custom-text").value="";countChars();});};
function renderSettings(){const host=state.hostId===myId;$("settings").classList.toggle("hidden",!host);$("deck-info").textContent=`${state.capacity} blancas · ${state.blackCapacity} negras · objetivo: ${state.settings.targetScore} puntos · ${state.custom.length} personalizadas`;const key=JSON.stringify([state.settings,state.custom,host]);if(key===settingsKey)return;settingsKey=key;const displayed=settingsDraft||settingsAwait||state.settings;if(!settingsFlight||settingsDraft){$("lobby-target").value=displayed.targetScore;syncStepper($("lobby-target"));categoryMeta=state.availableCategories;renderCategories("categories",displayed.categories);}const select=$("custom-category"),previous=select.value;select.replaceChildren(...categoryMeta.map(c=>new Option(`${c.emoji} ${c.name}`,c.id)));if(categoryMeta.some(c=>c.id===previous))select.value=previous;$("custom-list").replaceChildren(...state.custom.map((c,i)=>{const el=document.createElement("div");el.className="custom-row";const text=document.createElement("span");text.textContent=categoryLabel(c.category)+" · "+(c.kind==="black"?"Negra: ":"Blanca: ")+c.text;const b=document.createElement("button");b.type="button";b.textContent="Eliminar";b.onclick=()=>emitAck("removeCustomCard",{index:i});el.append(text,b);return el;}));}


function render() {
  if (!state) return;
  $("room-code-display").textContent = state.code;
  $("round-label").textContent = state.phase === "lobby" ? "SALA DE ESPERA" :
    state.phase === "finished" ? "PARTIDA FINALIZADA" : `RONDA ${state.round}`;
  $("lobby").classList.toggle("hidden", state.phase !== "lobby");
  $("round-area").classList.toggle("hidden", state.phase === "lobby");
  if (state.phase === "lobby") {
    currentHand = "";
    renderSettings();
    $("start-game").disabled=!!(settingsDraft||settingsFlight||settingsAwait)||state.players.length<3||state.players.some(p=>!p.online)||state.capacity<state.players.length*10||!state.blackCapacity;
    $("lobby-players").innerHTML = state.players.map(p =>
      `<span class="player-chip">${escapeHtml(p.name)}${p.isHost ? " <small>HOST</small>" : ""}${p.online?"":" <small>RECONECTANDO</small>"}</span>`
    ).join("");
    $("start-game").classList.toggle("hidden", state.hostId !== myId);
    $("host-note").textContent = state.hostId === myId ? "Cuando estén todos, inicia la partida." : "Esperando a que quien creó la sala inicie la partida.";
    return;
  }

  $("score-strip").innerHTML = state.players
    .slice().sort((a,b) => b.score-a.score)
    .map(p => `<div class="score-chip">${escapeHtml(p.name)}${p.online?"":" · offline"}<strong>${p.score}</strong></div>`).join("");
  $("black-category").textContent=categoryLabel(state.blackCard?.category);
  completePhrase($("black-text"),state.blackCard?.text || "Sin carta de consigna",["submit","vote"].includes(state.phase)?privateState.submittedTexts || privateState.submittedText:null);
  const key=state.code+":"+state.round+":"+state.phase;
  const animate=key!==animationKey; animationKey=key;
  ["submit-area","waiting-area","vote-area","results-area","finished-area"].forEach(id => $(id).classList.add("hidden"));

  if (state.phase === "submit") {
    if (privateState.hasSubmitted) {
      $("waiting-area").classList.remove("hidden");
      $("waiting-count").textContent = `${state.submittedCount} / ${state.totalPlayers}`;
    } else {
      $("submit-area").classList.remove("hidden");
      $("submit-counter").textContent = `${state.submittedCount} / ${state.totalPlayers}`;
      renderHand();
    }
  } else if (state.phase === "vote") {
    $("vote-area").classList.remove("hidden");
    $("vote-counter").textContent = `${state.voteCount || 0} / ${state.totalPlayers}`;
    renderEntries(false,animate);
    $("vote-status").textContent = privateState.hasVoted ? "Tu voto está registrado. Esperando al resto…" : "";
  } else if (state.phase === "results") {
    $("results-area").classList.remove("hidden");
    $("result-title").textContent = "La democracia ha hablado.";
    renderEntries(true,animate);
    $("winner-line").textContent = state.winnerNames.length
      ? `🏆 Punto${state.winnerNames.length > 1 ? "s" : ""} para: ${state.winnerNames.join(", ")}`
      : "Esta ronda se ha quedado sin votos.";
    $("next-round").classList.toggle("hidden", state.hostId !== myId);
    $("next-note").textContent = state.hostId === myId ? "Inicia la siguiente ronda cuando queráis." : "Esperando a que el anfitrión avance a la siguiente ronda.";
  } else if (state.phase === "finished") {
    $("finished-area").classList.remove("hidden");
    $("final-message").textContent=state.message||"Ganador(es): "+state.players.filter(p=>p.score===Math.max(...state.players.map(x=>x.score))).map(p=>p.name).join(", ");
    $("restart-game").classList.toggle("hidden",state.hostId!==myId);
    if(state.entries.length){$("results-area").classList.remove("hidden");renderEntries(true,animate);$("winner-line").textContent=state.winnerNames.join(", ");$("next-round").classList.add("hidden");$("next-note").textContent="";}
    const sorted = state.players.slice().sort((a,b) => b.score-a.score);
    $("final-scores").innerHTML = sorted.map((p,i) =>
      `<div class="final-row"><span>${p.score===sorted[0].score ? "🏆 " : ""}${escapeHtml(p.name)}</span><strong>${p.score} puntos</strong></div>`
    ).join("");
  }
}

let currentHand = "";
let selectedCards = [];
let exchangeMode = false;

$("exchange-mode").onclick = () => {
  exchangeMode = !exchangeMode;
  selectedCards = [];
  renderHand();
};
$("confirm-hand").onclick = () => {
  const event = exchangeMode ? "exchangeCards" : "submitCard";
  emitAck(event, { cardId: selectedCards[0], cardIds: selectedCards, round: state.round }, () => {
    selectedCards = [];
    exchangeMode = false;
  });
};

function renderHand() {
  const key = state.code + ":" + state.round;
  if (key !== currentHand) {
    currentHand = key;
    selectedCards = [];
    exchangeMode = false;
  }
  selectedCards = selectedCards.filter(id => privateState.hand.some(card => card.id === id));
  const picks = state.blackCard?.picks || 1;
  const available = privateState.exchangeAvailable || 0;
  if (!available && exchangeMode) {
    exchangeMode = false;
    selectedCards = [];
  }
  const max = exchangeMode ? available : picks;
  const hand = $("hand");
  const focusCard = document.activeElement?.dataset.card;
  hand.replaceChildren();
  for (const card of privateState.hand) {
    const button = document.createElement("button");
    const index = selectedCards.indexOf(card.id);
    button.className = "white-card" + (index >= 0 ? " selected" : "");
    button.type = "button";
    button.dataset.card = card.id;
    button.setAttribute("aria-pressed", String(index >= 0));
    button.innerHTML = `<span class="card-num">${escapeHtml(categoryLabel(card.category))}</span><span>${escapeHtml(card.text)}</span>`;
    if (index >= 0 && !exchangeMode && picks === 2) {
      const order = document.createElement("span");
      order.className = "card-order";
      order.textContent = index + 1;
      order.setAttribute("aria-label", "Hueco " + (index + 1));
      button.prepend(order);
    }
    button.onclick = () => {
      if (pending) return;
      if (index >= 0) selectedCards.splice(index, 1);
      else if (max === 1) selectedCards = [card.id];
      else if (selectedCards.length < max) selectedCards.push(card.id);
      renderHand();
    };
    hand.append(button);
    if (card.id === focusCard) button.focus({ preventScroll: true });
  }
  $("exchange-mode").textContent = exchangeMode ? "Volver a jugar" : "Cambiar cartas (" + available + ")";
  $("exchange-mode").hidden = !available;
  $("confirm-hand").disabled = exchangeMode ? !selectedCards.length : selectedCards.length !== picks;
  $("confirm-hand").textContent = exchangeMode ? "Cambiar selección" : "Enviar respuesta";
  $("hand-hint").textContent = exchangeMode
    ? "Selecciona hasta " + available + (available === 1 ? " carta para cambiar." : " cartas para cambiar.")
    : picks === 2 ? "Selecciona dos cartas en el orden de los huecos de la consigna." : "Selecciona una carta para completar la consigna.";
  const preview = exchangeMode ? [] : selectedCards.map(id => privateState.hand.find(card => card.id === id).text);
  completePhrase($("black-text"), state.blackCard?.text || "", preview);
}
function renderEntries(results,animate) {
  const target = results ? $("result-entries") : $("entries");
  target.innerHTML = "";
  state.entries.forEach((entry, i) => {
    const own = privateState.ownEntryId === entry.id;
    const voteInfo = state.votes?.find(v => v.entryId === entry.id);
    const card = document.createElement("div");
    card.className = "entry-card" + (own && !results ? " disabled" : "")+(entry.winner?" chosen":"")+(animate?" reveal":"");
    card.style.animationDelay=`${i*35}ms`;
    const p = document.createElement("p");
    completePhrase(p,state.blackCard?.text || "",entry.texts || entry.text);
    const label=document.createElement("span");label.className="mini-cat";label.textContent=categoryLabel(entry.category);card.append(label,p);
    if (results) {
      const count = document.createElement("div");
      count.className = "vote-count";
      count.textContent = `${entry.author || ""} · ${voteInfo?.count || 0} voto(s)${entry.winner?" · GANADORA":""}`;
      card.appendChild(count);
    } else {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = own ? "TU RESPUESTA" : privateState.hasVoted ? "VOTO REGISTRADO" : "VOTAR ESTA";
      button.disabled = own || privateState.hasVoted;
      button.addEventListener("click", () => emitAck("vote", { entryId: entry.id,round:state.round }));
      card.appendChild(button);
    }
    target.appendChild(card);
  });
}
function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  })[c]);
}

function categoryLabel(id){const c=categoryMeta.find(c=>c.id===id);return c?`${c.emoji} ${c.name}`:"";}
function selectedCategories(id){return [...$(id).querySelectorAll("input:checked")].map(c=>c.value);}
function renderCategories(id,selected){$(id).replaceChildren(...categoryMeta.map(c=>{const label=document.createElement("label");label.className="category-tile";const input=document.createElement("input");input.type="checkbox";input.value=c.id;input.checked=selected.includes(c.id);const icon=document.createElement("span");icon.className="category-icon";icon.textContent=c.emoji;const name=document.createElement("span");name.textContent=c.name;label.append(input,icon,name);return label;}));}
renderCategories("create-categories",categoryMeta.map(c=>c.id));

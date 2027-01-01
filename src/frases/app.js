const tr = window.habLocale.t;
const socket = window.mobile.connect();
const $ = id => document.getElementById(id);
let myId = null, roomCode = null, state = null, privateState = { hand: [] };
let categoryMeta = [{"id": "absurdo", "name": tr("Absurdo")}, {"id": "negro", "name": tr("Humor negro")}, {"id": "fiesta", "name": tr("Fiesta")}, {"id": "picante", "name": tr("Picante")}, {"id": "cotidiano", "name": tr("Vida cotidiana")}];
let pending = false, settingsKey = "", animationKey = "";
let settingsDraft=null, settingsTimer=null, settingsFlight=false, settingsAwait=null;
const inviteCode = (new URL(location.href).searchParams.get("room") || "").toUpperCase();
const validInvite = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(inviteCode);
function inviteMode(){
  if(!validInvite)return;
  $("room-code").value=inviteCode;
  $("join-code-field").classList.add("hidden");
  $("invite-info").classList.remove("hidden");
  $("invite-info").textContent=`${tr("Invitación a la sala ")}${inviteCode}${tr(". Solo falta tu nombre.")}`;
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
  $("custom-preview-text").textContent=formatted|| (kind==="black"?tr("Mi peor idea fue ________."):tr("Una respuesta inesperada."));
  $("custom-hint").textContent=kind==="black"?tr("Escribe hasta dos huecos con guiones bajos. Si no escribes ninguno, se añade uno salvo si la consigna termina en ?."):tr("La respuesta se guarda tal como la escribas.");
  field.setCustomValidity(n>180?tr("La carta final supera los 180 caracteres."):
    kind==="black"&&(formatted.match(/________/g)?.length||0)>2?tr("Una consigna admite hasta dos huecos."):"");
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
$("share-room").addEventListener("click",()=>window.mobile.shareRoom(roomCode));

window.mobile.bindResume(socket, "resumeRoom", result => showGame(result.code, result.token), resetHome, toast);
socket.on("disconnect",reason=>{pending=false;clearTimeout(settingsTimer);settingsDraft=null;settingsAwait=null;settingsFlight=false;settingsKey="";if(state && reason!=="io client disconnect")window.mobile.whenDown(socket, () => toast(tr("Conexión perdida. Reconectando…")));});
socket.on("roomClosed",d=>{resetHome();toast(d.message);});
socket.on("notice", n => toast(n.message));
socket.on("state", s => { state = s; myId=s.myId; privateState=s.private; if(settingsAwait&&sameSettings(s.settings,settingsAwait)){settingsAwait=null;settingsStatus(settingsDraft?tr("Sincronizando…"):tr("✓ Cambios sincronizados"));} render();if(settingsDraft&&!settingsFlight&&!settingsAwait)flushSettings(); });

function toast(message) {
  const el = $("toast");
  el.textContent = message;
  el.classList.remove("hidden");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.add("hidden"), 3000);
}
function showGame(code, token) {
  window.mobile.saveRoom({code,token});
  roomCode = code;
  $("home").classList.add("hidden");
  $("game").classList.remove("hidden");
  $("room-code-display").textContent = code;
}
function resetHome(){const url=new URL(location.href);url.searchParams.delete("room");history.replaceState(null,"",url);$("create-form").classList.remove("hidden");$("join-form").parentElement.classList.remove("invite-grid");$("join-code-field").classList.remove("hidden");$("invite-info").classList.add("hidden");window.mobile.saveRoom(null);state=null;roomCode=null;pending=false;settingsKey="";animationKey="";clearTimeout(settingsTimer);settingsDraft=null;settingsAwait=null;settingsFlight=false;$("game").classList.add("hidden");$("home").classList.remove("hidden");}
function emitAck(event,data,done){
  if(pending)return;
  if((settingsDraft||settingsFlight||settingsAwait)&&event==="startGame"){toast(tr("Espera a que se sincronicen las reglas."));return;}
  if(!socket.connected){toast(tr("Sin conexión. Inténtalo de nuevo cuando se restablezca."));return;}
  pending=true;
  socket.timeout(5000).emit(event,data,(err,result)=>{
    pending=false;
    if(err||!result?.ok)toast(result?.error||tr("No se ha podido completar la acción."));
    else if(done)done(result);
    if(state)render();
  });
}
$("create-form").addEventListener("submit", e => {
  e.preventDefault();
  window.mobile.enterRoom(socket, "createRoom", {
    name: $("create-name").value,
    targetScore: Number($("target-score").value),
    categories: selectedCategories("create-categories")
  }, result => {
    showGame(result.code,result.token);
  }, toast);
});
$("join-form").addEventListener("submit", e => {
  e.preventDefault();
  window.mobile.enterRoom(socket, "joinRoom", {
    name: $("join-name").value,
    code: window.mobile.parseInvite($("room-code").value) || $("room-code").value.trim().toUpperCase()
  }, result => {
    showGame(result.code,result.token);
  }, toast);
});
$("start-game").addEventListener("click", () => emitAck("startGame", {}));
$("next-round").addEventListener("click", () => emitAck("nextRound", {}));
$("restart-game").onclick=()=>emitAck("restartGame",{});
$("leave-room").onclick=$("back-home").onclick=async()=>{if(await window.mobile.confirmExit(false))emitAck("leaveRoom",{},resetHome);};
function sameSettings(a,b){return !!a&&!!b&&a.targetScore===b.targetScore&&a.categories.length===b.categories.length&&a.categories.every(c=>b.categories.includes(c));}
function settingsStatus(text){$("settings-status").textContent=text;}
function queueSettings(){
  if(!state||state.phase!=="lobby"||state.hostId!==myId)return;
  const categories=selectedCategories("categories"), targetScore=Number($("lobby-target").value);
  if(!categories.length){renderCategories("categories",(settingsDraft||settingsAwait||state.settings).categories);toast(tr("Activa al menos una categoría."));return;}
  if(!Number.isInteger(targetScore)||targetScore<1||targetScore>20)return;
  settingsDraft={categories,targetScore};settingsStatus(tr("Sincronizando…"));$("start-game").disabled=true;
  clearTimeout(settingsTimer);settingsTimer=setTimeout(flushSettings,180);
}
function flushSettings(){
  if(settingsFlight||settingsAwait||!settingsDraft||!socket.connected||state?.phase!=="lobby")return;
  if(sameSettings(settingsDraft,state.settings)){settingsDraft=null;settingsStatus(tr("✓ Cambios sincronizados"));render();return;}
  const sent=settingsDraft,code=state.code;settingsDraft=null;settingsFlight=true;
  socket.timeout(5000).emit("configureRoom",sent,(err,result)=>{
    if(state?.code!==code)return;
    settingsFlight=false;
    if(err||!result?.ok){settingsDraft=null;settingsAwait=null;settingsKey="";settingsStatus(tr("No se pudieron sincronizar los cambios"));toast(result?.error||tr("No se pudieron sincronizar las reglas."));render();return;}
    settingsAwait=sent;
    if(sameSettings(state.settings,sent)){settingsAwait=null;settingsStatus(tr("✓ Cambios sincronizados"));render();flushSettings();}
  });
}
$("settings-form").onsubmit=e=>{e.preventDefault();queueSettings();};
$("categories").addEventListener("change",queueSettings);
$("lobby-target").addEventListener("change",()=>{const el=$("lobby-target");el.value=Math.max(1,Math.min(20,Math.round(Number(el.value)||5)));syncStepper(el);queueSettings();});
$("custom-form").onsubmit=e=>{e.preventDefault();emitAck("addCustomCard",{kind:$("custom-kind").value,text:$("custom-text").value,category:$("custom-category").value},()=>{$("custom-text").value="";countChars();});};
function renderSettings(){const host=state.hostId===myId;$("settings").classList.toggle("hidden",!host);$("deck-info").textContent=`${state.capacity}${tr(" blancas · ")}${state.blackCapacity}${tr(" negras · objetivo: ")}${state.settings.targetScore}${tr(" puntos · ")}${state.custom.length}${tr(" personalizadas")}`;const key=JSON.stringify([state.settings,state.custom,host]);if(key===settingsKey)return;settingsKey=key;const displayed=settingsDraft||settingsAwait||state.settings;if(!settingsFlight||settingsDraft){$("lobby-target").value=displayed.targetScore;syncStepper($("lobby-target"));categoryMeta=state.availableCategories;renderCategories("categories",displayed.categories);}const select=$("custom-category"),previous=select.value;select.replaceChildren(...categoryMeta.map(c=>new Option(c.name,c.id)));if(categoryMeta.some(c=>c.id===previous))select.value=previous;$("custom-list").replaceChildren(...state.custom.map((c,i)=>{const el=document.createElement("div");el.className="custom-row";const text=document.createElement("span");text.textContent=categoryLabel(c.category)+" · "+(c.kind==="black"?tr("Negra: "):tr("Blanca: "))+c.text;const b=document.createElement("button");b.type="button";b.textContent=tr("Eliminar");b.onclick=()=>emitAck("removeCustomCard",{index:i});el.append(text,b);return el;}));}


function render() {
  if (!state) return;
  $("room-code-display").textContent = state.code;
  $("round-label").textContent = state.phase === "lobby" ? tr("SALA DE ESPERA") :
    state.phase === "finished" ? tr("PARTIDA FINALIZADA") : `${tr("RONDA ")}${state.round}`;
  $("lobby").classList.toggle("hidden", state.phase !== "lobby");
  $("round-area").classList.toggle("hidden", state.phase === "lobby");
  if (state.phase === "lobby") {
    currentHand = "";
    renderSettings();
    $("start-game").disabled=!!(settingsDraft||settingsFlight||settingsAwait)||state.players.length<3||state.players.some(p=>!p.online)||state.capacity<state.players.length*10||!state.blackCapacity;
    $("lobby-players").replaceChildren(...state.players.map(p => {
      const chip = document.createElement('span');
      chip.className = 'player-chip';
      if (p.profile) chip.append(window.mobile.avatar(p.profile));
      chip.append(!p.profile && p.avatar ? p.avatar + ' ' + p.name : p.name);
      for (const label of [p.isHost && tr("HOST"), !p.online && tr("RECONECTANDO")]) {
        if (!label) continue;
        const tag = document.createElement('small');
        tag.textContent = label;
        chip.append(tag);
      }
      return chip;
    }));
    $("start-game").classList.toggle("hidden", state.hostId !== myId);
    $("host-note").textContent = state.hostId === myId ? tr("Cuando estén todos, inicia la partida.") : tr("Esperando a que quien creó la sala inicie la partida.");
    return;
  }

  $("score-strip").innerHTML = state.players
    .slice().sort((a,b) => b.score-a.score)
    .map(p => `<div class="score-chip">${escapeHtml(p.avatar?p.avatar+' '+p.name:p.name)}${p.online?"":tr(" · offline")}<strong>${p.score}</strong></div>`).join("");
  $("black-category").replaceChildren(...categoryTag(state.blackCard?.category));
  completePhrase($("black-text"),state.blackCard?.text || tr("Sin carta de consigna"),["submit","vote"].includes(state.phase)?privateState.submittedTexts || privateState.submittedText:null);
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
    $("vote-status").textContent = privateState.hasVoted ? tr("Tu voto está registrado. Esperando al resto…") : "";
  } else if (state.phase === "results") {
    $("results-area").classList.remove("hidden");
    $("result-title").textContent = tr("La democracia ha hablado.");
    renderEntries(true,animate);
    $("winner-line").textContent = state.winnerNames.length
      ? (state.winnerNames.length > 1 ? tr("Puntos para: ") : tr("Punto para: ")) + state.winnerNames.join(", ")
      : tr("Esta ronda se ha quedado sin votos.");
    $("next-round").classList.toggle("hidden", state.hostId !== myId);
    $("next-note").textContent = state.hostId === myId ? tr("Inicia la siguiente ronda cuando queráis.") : tr("Esperando a que el anfitrión avance a la siguiente ronda.");
  } else if (state.phase === "finished") {
    $("finished-area").classList.remove("hidden");
    $("final-message").textContent=state.matchClosed?tr("Partida cerrada antes de terminar."):state.message||tr("Ganador(es): ")+state.players.filter(p=>p.score===Math.max(...state.players.map(x=>x.score))).map(p=>p.name).join(", ");
    $("restart-game").classList.toggle("hidden",state.hostId!==myId);
    if(state.entries.length){$("results-area").classList.remove("hidden");renderEntries(true,animate);$("winner-line").textContent=state.winnerNames.join(", ");$("next-round").classList.add("hidden");$("next-note").textContent="";}
    const sorted = state.players.slice().sort((a,b) => b.score-a.score);
    $("final-scores").innerHTML = sorted.map((p,i) =>
      `<div class="final-row"><span>${!state.matchClosed && p.score===sorted[0].score ? "★ " : ""}${escapeHtml(p.avatar?p.avatar+' '+p.name:p.name)}</span><strong>${p.score}${tr(" puntos")}</strong></div>`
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
    button.innerHTML = `<span class="card-num"></span><span>${escapeHtml(card.text)}</span>`;
    button.firstChild.append(...categoryTag(card.category));
    if (index >= 0 && !exchangeMode && picks === 2) {
      const order = document.createElement("span");
      order.className = "card-order";
      order.textContent = index + 1;
      order.setAttribute("aria-label", tr("Hueco ") + (index + 1));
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
  $("exchange-mode").textContent = exchangeMode ? tr("Volver a jugar") : tr("Cambiar cartas (") + available + ")";
  $("exchange-mode").hidden = !available;
  $("confirm-hand").disabled = exchangeMode ? !selectedCards.length : selectedCards.length !== picks;
  $("confirm-hand").textContent = exchangeMode ? tr("Cambiar selección") : tr("Enviar respuesta");
  $("hand-hint").textContent = exchangeMode
    ? tr("Selecciona hasta ") + available + (available === 1 ? tr(" carta para cambiar.") : tr(" cartas para cambiar."))
    : picks === 2 ? tr("Selecciona dos cartas en el orden de los huecos de la consigna.") : tr("Selecciona una carta para completar la consigna.");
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
    const label=document.createElement("span");label.className="mini-cat";label.append(...categoryTag(entry.category));card.append(label,p);
    if (results) {
      const count = document.createElement("div");
      count.className = "vote-count";
      count.textContent = `${entry.author || ""} · ${voteInfo?.count || 0}${tr(" voto(s)")}${entry.winner?tr(" · GANADORA"):""}`;
      card.appendChild(count);
    } else {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = own ? tr("TU RESPUESTA") : privateState.hasVoted ? tr("VOTO REGISTRADO") : tr("VOTAR ESTA");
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

function categoryLabel(id){if(id==="*")return tr("Clásica");const c=categoryMeta.find(c=>c.id===id);return c?c.name:"";}
const categoryIcons={absurdo:"swirl",negro:"heart",fiesta:"party",picante:"chili",cotidiano:"coffee","*":"star"};
function categoryTag(id){const name=categoryLabel(id);return name?[...(categoryIcons[id]?[window.mobile.icon(categoryIcons[id])]:[]),name]:[];}
function selectedCategories(id){return [...$(id).querySelectorAll("input:checked")].map(c=>c.value);}
function renderCategories(id,selected){$(id).replaceChildren(...categoryMeta.map(c=>{const label=document.createElement("label");label.className="category-tile";const input=document.createElement("input");input.type="checkbox";input.value=c.id;input.checked=selected.includes(c.id);const icon=categoryIcons[c.id]?window.mobile.icon(categoryIcons[c.id],"category-icon"):"";const name=document.createElement("span");name.textContent=c.name;label.append(input,icon,name);return label;}));}
renderCategories("create-categories",categoryMeta.map(c=>c.id));
window.mobile.dressSelect($("custom-kind"),tr("Añadir carta personalizada"));
window.mobile.dressSelect($("custom-category"),tr("Categoría"));

window.returnToLobby=()=>window.mobile.leaveToLobby(socket,roomCode||window.mobile.savedRoom(),"leaveRoom",()=>window.mobile.saveRoom(null));
$("portal-back").addEventListener("click",e=>{e.preventDefault();window.returnToLobby();});
$("return-lobby").addEventListener("click",window.returnToLobby);
window.mobile.bindGame(socket,window.returnToLobby);

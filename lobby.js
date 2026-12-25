const $ = id => document.getElementById(id);
const say = t => document.querySelectorAll(".msg").forEach(m => m.textContent = t);
let db, uid, code, slot, roomRef, players = {}, host;

const ready = (async () => {
  firebase.initializeApp(firebaseConfig);
  db = firebase.database();
  uid = (await firebase.auth().signInAnonymously()).user.uid;
})();
ready.catch(e => say("Keine Verbindung zu Firebase. Prüfe config.js. (" + e.message + ")"));

async function enter(num, create) {
  say("Verbinde …");
  try {
    await ready;
    const name = (load("lolo-nick") || "").trim().slice(0, 16);
    if (!name) return say("Gib zuerst einen Nickname ein.");
    if (create) {
      let ok = false;
      for (let i = 0; i < 5 && !ok; i++) {
        num = String(Math.floor(1000 + Math.random() * 9000));
        const res = await db.ref(`rooms/${num}/host`).transaction(h => h === null ? uid : undefined);
        ok = res.committed;
      }
      if (!ok) return say("Kein freier Code gefunden. Versuch es noch einmal.");
    }
    const snap = (await db.ref("rooms/" + num).get()).val();
    if (!snap || !snap.host) return say("Diesen Raum gibt es nicht.");
    const taken = snap.players || {};
    const mine = [0,1,2,3,4,5,6,7].find(i => taken[i]?.uid === uid);
    const free = [0,1,2,3,4,5,6,7].filter(i => !taken[i]);
    const me = { uid, name, avatar: load("lolo-avatar") || AVATARS[0], online: true };
    let joined = false;
    for (const i of mine !== undefined ? [mine] : free) {
      try { await db.ref(`rooms/${num}/players/${i}`).set(me); slot = i; joined = true; break; }
      catch {} // Platz wurde gerade belegt
    }
    if (!joined) return say("Der Raum ist voll (8 Spieler).");
    code = num;
    try { sessionStorage.setItem("lolo-room", code) } catch {}
    location.hash = "lobby";
    listen();
    say("");
  } catch (e) { say("Das hat nicht geklappt: " + e.message); }
}

function listen() {
  roomRef = db.ref("rooms/" + code);
  roomRef.on("value", s => {
    const room = s.val() || {};
    host = room.host; players = room.players || {}; draw(); onRoom(room);
  });
  db.ref(".info/connected").on("value", s => {
    if (!s.val() || !code) return;
    const online = db.ref(`rooms/${code}/players/${slot}/online`);
    online.onDisconnect().set(false).then(() => online.set(true));
  });
}

function draw() {
  const all = Object.values(players);
  $("roomCode").textContent = "LOLO-" + code;
  $("count").textContent = all.length + " von 8 Spielern";
  $("list").replaceChildren(...all.map(p => {
    const li = document.createElement("li");
    li.textContent = `${p.avatar} ${p.name}` + (p.uid === host ? " (Host)" : "") + (p.uid === uid ? " (du)" : "") + (p.online ? "" : " – getrennt");
    li.style.cssText = "background:var(--card);border-radius:12px;padding:12px 16px;color:var(--text)";
    return li;
  }));
  const n = all.filter(p => p.online).length;
  $("start").hidden = host !== uid;
  $("start").disabled = n < 2;
  $("start").textContent = n < 2 ? "Warte auf 1 weiteren Spieler" : "Spiel starten";
}

$("doCreate").onclick = () => enter(null, true);
$("doJoin").onclick = () => {
  const num = $("code").value.replace(/\D/g, "");
  num.length === 4 ? enter(num) : say("Der Code hat 4 Ziffern.");
};
$("share").onclick = async () => {
  const url = location.origin + location.pathname + "?r=" + code + "#join";
  try {
    if (navigator.share) await navigator.share({ title: "LOLO – Internet Court", url });
    else { await navigator.clipboard.writeText(url); say("Link kopiert."); }
  } catch {}
};
$("leave").onclick = async () => {
  roomRef.off(); db.ref(".info/connected").off();
  const me = db.ref(`rooms/${code}/players/${slot}`);
  await me.onDisconnect().cancel(); await me.remove();
  code = null;
  try { sessionStorage.removeItem("lolo-room") } catch {}
  location.hash = "home";
};

const invite = new URLSearchParams(location.search).get("r");
if (invite) $("code").value = "LOLO-" + invite.replace(/\D/g, "").slice(0, 4);

// Nach dem Neuladen zurück in den Raum
let last; try { last = sessionStorage.getItem("lolo-room") } catch {}
if (last) enter(last);
else if (["#lobby", "#game"].includes(location.hash)) location.hash = "home";

const CASES = [
  "Der Angeklagte hat die Gruppenbestellung aufgegeben und behauptet, er hätte nichts bestellt.",
  "Der Angeklagte hat die letzte Pizza gegessen und die Verpackung zurück in den Kühlschrank gelegt.",
  "Der Angeklagte hat eine Nachricht gelesen und seit drei Tagen nicht geantwortet.",
  "Der Angeklagte hat behauptet, fünf Minuten entfernt zu sein, obwohl er noch zu Hause war.",
  "Der Angeklagte hat eine sieben Minuten lange Sprachnachricht in den Gruppenchat geschickt.",
  "Der Angeklagte hat einen Film vorgeschlagen und ist nach zehn Minuten eingeschlafen."
];
// Reihenfolge = welche Rollen zuerst an echte Spieler gehen
const ROLES = ["Angeklagter","Staatsanwalt","Verteidiger","Zeuge 1","Richter","Zeuge 2","Geschworener 1","Geschworener 2"];
const PHASES = [
  ["Der Fall", "Richter", 30], ["Anklage", "Staatsanwalt", 60], ["Aussage", "Angeklagter", 60],
  ["Erster Zeuge", "Zeuge 1", 45], ["Zweiter Zeuge", "Zeuge 2", 45],
  ["Verteidigung", "Verteidiger", 45], ["Beratung", "Richter", 60]
];
const BOT = {
  "Richter": ["Ruhe im Saal! Ich habe noch nicht gefrühstückt.", "Das Gericht hört zu. Meistens."],
  "Staatsanwalt": ["Ich habe Beweise! Ich habe sie nur zu Hause vergessen.", "Schaut euch dieses Gesicht an. Schuldiger geht es nicht."],
  "Verteidiger": ["Mein Mandant ist unschuldig. Er hat es mir zweimal gesagt.", "Wer von uns hat so etwas noch nie getan?"],
  "Zeuge 1": ["Ich habe alles gesehen, durch ein Schlüsselloch, mit geschlossenen Augen.", "Er hat verdächtig laut geschwiegen."],
  "Zeuge 2": ["Mein Goldfisch kann das bestätigen.", "Ich war nicht dabei, bin mir aber sehr sicher."]
};
const HINTS = ["Du hast den Angeklagten mit Krümeln am Pulli gesehen.", "Der Angeklagte hat dich um ein Alibi gebeten.", "Du hast um 3 Uhr nachts ein verdächtiges Lachen gehört."];
const pick = a => a[Math.floor(Math.random() * a.length)];

let game = null, offset = 0, shownRole = "";

async function onRoom(room) {
  const g = room.game || null;
  if (!g) {
    if (game) location.hash = "lobby";
    game = null; shownRole = ""; return;
  }
  game = g;
  location.hash = "game";
  const [title, role] = PHASES[g.phase];
  $("phase").textContent = title;
  $("caseText").textContent = g.text;
  $("speaker").textContent = `${role}: ${g.speaker}`;
  $("botLine").textContent = g.bot ? `„${g.bot}“` : "";
  $("next").hidden = host !== uid;
  $("next").textContent = g.phase === PHASES.length - 1 ? "Zurück zur Lobby" : "Nächste Phase";
  if (shownRole !== g.id) {
    const mine = (await db.ref(`secrets/${code}/${uid}`).get()).val();
    const ok = mine && mine.id === g.id;
    $("role").textContent = "Deine Rolle: " + (ok ? mine.role : "Zuschauer");
    $("hint").textContent = (ok && mine.hint) || `Angeklagt ist ${g.accused}.`;
    shownRole = g.id;
  }
}

async function phaseData(phase, roles) {
  const [, role, sec] = PHASES[phase];
  const person = Object.values(players).find(p => roles[p.uid]?.role === role);
  return {
    phase, speaker: person ? person.name : "Bot 🤖",
    bot: person ? "" : pick(BOT[role]),
    end: Date.now() + offset + sec * 1000
  };
}

$("start").onclick = async () => {
  try {
    const humans = Object.values(players).filter(p => p.online);
    if (humans.length < 2) return;
    let last; try { last = sessionStorage.getItem("lolo-accused") } catch {}
    const accused = pick(humans.filter(p => p.uid !== last));
    const rest = humans.filter(p => p !== accused).sort(() => Math.random() - .5);
    const id = String(Date.now()), roles = {};
    [accused, ...rest].forEach((p, i) => {
      roles[p.uid] = { id, role: ROLES[i], hint: ROLES[i].startsWith("Zeuge") ? pick(HINTS) : "" };
    });
    try { sessionStorage.setItem("lolo-accused", accused.uid) } catch {}
    await db.ref("secrets/" + code).set(roles);
    await db.ref(`rooms/${code}/game`).set({ id, text: pick(CASES), accused: accused.name, ...(await phaseData(0, roles)) });
    say("");
  } catch (e) { say("Start fehlgeschlagen: " + e.message); }
};

$("next").onclick = async () => {
  const ref = db.ref(`rooms/${code}/game`);
  $("next").disabled = true;
  try {
    if (game.phase === PHASES.length - 1) await ref.remove();
    else {
      const roles = (await db.ref("secrets/" + code).get()).val() || {};
      await ref.update(await phaseData(game.phase + 1, roles));
    }
  } catch (e) { say("Fehler: " + e.message); }
  $("next").disabled = false;
};

ready.then(() => db.ref(".info/serverTimeOffset").on("value", s => offset = s.val() || 0));
setInterval(() => {
  if (!game) return;
  const s = Math.max(0, Math.ceil((game.end - Date.now() - offset) / 1000));
  $("timer").textContent = s ? s + " s" : "Zeit ist um!";
}, 500);

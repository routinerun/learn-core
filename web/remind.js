/* Reminders in this browser, for a reader with no Routine Run: Android, a computer.
   The page works out the days to remind on from what it keeps, and the Routine Run relay (api.routinerun.com) sends the push then.
   Safari in an iPhone tab has no push, so the button does not show there; a site added to the Home Screen has it.
   Nothing goes to the relay before the reader presses the button. Off unless D.section.reminders is true.
   The page places <div id="remind" class="remind" hidden></div> and calls drawRemind(); the build puts web/sw.js next to the page
   (learncore.worker). Sec.name(group), if the section has it, names an item in the reminder. */
const REMIND_RELAY = "https://api.routinerun.com", REMIND_WORKER = "./sw.js", REMIND_AT = 10;   // one reminder a day at most, at 10:00 local time
const RM = { on: false, busy: false, said: "", gone: false, timer: 0 };
function canRemind() {
  return !!D.section.reminders && isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && Notification.permission !== "denied";
}

// The whole list, every time: one reminder for every day of the next 30 on which something comes due. It says all that is due by then.
function remindList() {
  const known = knownNow(), day = today(), due = oldest(known).filter(exists).map((id) => [id, Math.max(known[id].due, day)]);
  const days = [...new Set(due.map(([, at]) => at))].filter((at) => at <= day + 30 && !(at === day && new Date().getHours() >= REMIND_AT));
  const nameOf = (g) => Sec.name?.(g) ?? "";
  return days.slice(0, 30).map((at) => {
    const ids = due.filter(([, d]) => d <= at).map(([id]) => id), groups = [...new Set(ids.map(Sec.group))].filter(nameOf);
    const one = groups.length === 1 && ids.every((id) => Sec.group(id) === groups[0]) ? groups[0] : "";
    const date = new Date(at * 864e5), stamp = date.toISOString().slice(0, 10);
    return {
      at: new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), REMIND_AT).getTime(),
      title: one ? txt("remind.one", { name: nameOf(one) }) : txt("check.due", { n: ids.length }),
      body: groups.length && !one ? groups.slice(0, 3).map(nameOf).join(", ") + (groups.length > 3 ? ", …" : "") : txt("remind.quick"),
      url: `${location.origin}${location.pathname}?lang=${U.lang}#check`,
      tag: "day-" + stamp,
    };
  });
}

async function remindSubscription() {
  const registration = await navigator.serviceWorker.getRegistration(REMIND_WORKER);
  return registration && registration.pushManager.getSubscription();
}
async function remindSend(sub, list) {
  try {
    // text/plain, so the browser sends it without a preflight
    const r = await fetch(REMIND_RELAY + "/v1/push/reminders", { method: "POST", headers: { "content-type": "text/plain" }, body: JSON.stringify({ remindSubscription: sub.toJSON(), reminders: list.slice(0, 30) }) });
    return r.ok;
  } catch { return false; }
}
const remindKey = (key) => Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (key.length % 4)) % 4)), (c) => c.charCodeAt(0));

async function remindOn() {
  // The first thing after the press: a browser asks for permission only in answer to one.
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return Object.assign(RM, { busy: false, said: permission === "denied" ? txt("remind.denied") : "", gone: permission === "denied" });
  const key = await fetch(REMIND_RELAY + "/v1/push/key").then((r) => (r.ok ? r.json() : null), () => null);
  if (!key?.key) return Object.assign(RM, { busy: false, said: txt("remind.off"), gone: true });
  try {
    const registration = await navigator.serviceWorker.register(REMIND_WORKER);
    await navigator.serviceWorker.ready;
    const sub = (await registration.pushManager.getSubscription()) || (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: remindKey(key.key) }));
    const sent = await remindSend(sub, remindList());
    return Object.assign(RM, { busy: false, on: sent, said: sent ? "" : txt("remind.failed") });
  } catch { return Object.assign(RM, { busy: false, said: txt("remind.failed") }); }
}
async function remindOff() {
  const sub = await remindSubscription().catch(() => null);
  if (sub) { await remindSend(sub, []); await sub.unsubscribe().catch(() => {}); }
  Object.assign(RM, { busy: false, on: false, said: "" });
}
// After every change of what is known. A visit sends the list too, once the page knows reminders are on.
function remindLater() {
  if (!RM.on) return;
  clearTimeout(RM.timer);
  RM.timer = setTimeout(async () => { const sub = await remindSubscription().catch(() => null); if (sub) remindSend(sub, remindList()); }, 4000);
}

function drawRemind() {
  const box = $("remind");
  if (!box) return;
  box.hidden = !canRemind() && !RM.said;
  box.innerHTML = RM.on ? `<p class="small">${esc(txt("remind.is"))} · <button class="linkish" data-remind="off"${RM.busy ? " disabled" : ""}>${esc(txt("remind.stop"))}</button></p>`
    : `${canRemind() && !RM.gone ? `<p class="tools"><button class="btn" data-remind="on"${RM.busy ? " disabled" : ""}>${esc(txt("remind.on"))}</button></p><p class="small soft">${esc(txt("remind.note"))}</p>` : ""}${RM.said ? `<p class="small" role="status">${esc(RM.said)}</p>` : ""}`;
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-remind]");
  if (!b || RM.busy) return;
  RM.busy = true;
  const turn = b.dataset.remind === "on" ? remindOn() : remindOff();
  drawRemind();
  await turn;
  drawRemind();
});
// Is it on? The browser knows that by itself: nothing is asked of the relay.
if (canRemind() && Notification.permission === "granted") remindSubscription().then((sub) => { if (sub) { RM.on = true; drawRemind(); remindLater(); } }, () => {});

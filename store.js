// The shared ad pool and the purchase log (Firestore). Access rules are in firestore.rules.
// Exposes window.store = { publishAd(title, text, html), boostAd(id), saveSession(id, data), saveReceipt(code, data) }.
// Never send card details, full names or addresses here.
import { getFirestore, collection, doc, addDoc, setDoc, updateDoc, increment, getDoc, getDocs, query, orderBy, limit, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore-lite.js";
import { app } from "./firebase-app.js";

if (app) {
  const db = getFirestore(app);
  const started = new Set(); // sessions that already have their document
  let queue = Promise.resolve(); // writes go one by one, so a create always lands before its updates

  window.store = {
    publishAd(title, text, html) {
      return addDoc(collection(db, "ads"), { title, text, ...(html && { html }), created: serverTimestamp() });
    },
    // One paid boost: +1% on top of what is left of the earlier ones, and the week starts again.
    // The clock is read 10 minutes ahead, so a slightly slow clock never asks for more than the rules allow.
    async boostAd(id) {
      const ref = doc(db, "ads", id), a = (await getDoc(ref)).data();
      if (!a) throw new Error("ad not found");
      const boost = window.boostNow(a.boost, a.boostedAt?.toMillis(), Date.now() + 600000) + 1;
      await updateDoc(ref, { boost, paid: increment(1), boostedAt: serverTimestamp() });
      return { boost, paid: (a.paid || 0) + 1, at: Date.now() };
    },
    // What verify.html shows for a receipt. Created once, never changed.
    saveReceipt(code, data) {
      return setDoc(doc(db, "receipts", code), { ...data, issued: serverTimestamp() });
    },
    // resumed: the session was restored from a cookie, so its document probably exists already.
    saveSession(id, data, resumed) {
      queue = queue.then(async () => {
        const write = create => {
          const fields = { ...data, updated: serverTimestamp() };
          if (create) fields.started = serverTimestamp();
          return setDoc(doc(db, "sessions", id), fields, { merge: true });
        };
        const known = started.has(id);
        try { await write(!known && !resumed); }
        catch (e) { if (known || !resumed) throw e; await write(true); }
        started.add(id);
      }).catch(e => console.warn("Could not save session:", (e && e.message) || e));
    }
  };

  // Everyone's ads join the built-in ones, for the Free plan and the support chat.
  getDocs(query(collection(db, "ads"), orderBy("created", "desc"), limit(100)))
    .then(snap => snap.forEach(d => { const a = d.data(); window.ADS.push([String(a.title), String(a.text), window.boostNow(a.boost, a.boostedAt?.toMillis()), d.id, String(a.html || "")]); }))
    .catch(e => console.warn("Could not load the ad pool:", (e && e.message) || e));
}

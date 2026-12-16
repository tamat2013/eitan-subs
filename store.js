// The shared ad pool and the purchase log (Firestore). Access rules are in firestore.rules.
// Exposes window.store = { publishAd(title, text), saveSession(id, data) }.
// Never send card details, full names or addresses here.
import { getFirestore, collection, doc, addDoc, setDoc, getDocs, query, orderBy, limit, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore-lite.js";
import { app } from "./firebase-app.js";

if (app) {
  const db = getFirestore(app);
  const started = new Set(); // sessions that already have their document
  let queue = Promise.resolve(); // writes go one by one, so a create always lands before its updates

  window.store = {
    publishAd(title, text) {
      return addDoc(collection(db, "ads"), { title, text, created: serverTimestamp() });
    },
    saveSession(id, data) {
      queue = queue.then(async () => {
        const fields = { ...data, updated: serverTimestamp() };
        if (!started.has(id)) fields.started = serverTimestamp();
        await setDoc(doc(db, "sessions", id), fields, { merge: true });
        started.add(id);
      }).catch(e => console.warn("Could not save session:", (e && e.message) || e));
    }
  };

  // Everyone's ads join the built-in ones, for the Free plan and the support chat.
  getDocs(query(collection(db, "ads"), orderBy("created", "desc"), limit(100)))
    .then(snap => snap.forEach(d => { const a = d.data(); window.ADS.push([String(a.title), String(a.text)]); }))
    .catch(e => console.warn("Could not load the ad pool:", (e && e.message) || e));
}

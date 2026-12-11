// Firebase web config. Fill it from: Firebase console > Project settings > Your apps > Web app.
// These values are not secrets. Protect the API with App Check and API restrictions.
export const firebaseConfig = {
  apiKey: "AIzaSyDD6PMTpivZE64QmCJHhUJqXyXy8weJCAM",
  authDomain: "eitan-subs.firebaseapp.com",
  projectId: "eitan-subs",
  storageBucket: "eitan-subs.firebasestorage.app",
  messagingSenderId: "120911339567",
  appId: "1:120911339567:web:c16cdb16b3aad8f436e6da",
  measurementId: "G-HM6LDQ7KD2" // G-XXXXXXX, needed for Google Analytics
};
// Support chat server prompt templates to try, best first (each one uses a different model).
// If one is busy, the chat falls back to the next one. The ids and models are set in support/push-template.js.
export const AI_TEMPLATES = ["support-hydrogen-v1", "support-flash-v1", "support-lite-v1"];
// reCAPTCHA Enterprise site key for App Check (allowed on tamat2013.github.io, localhost, 127.0.0.1)
export const RECAPTCHA_SITE_KEY = "6Lc4BEUuAAAAACUZf1XTDKeUFKTdljLHsEdSLzdU";

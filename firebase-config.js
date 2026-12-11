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
// Models to try, best first. If one is busy or missing, the chat falls back to the next one.
export const AI_MODELS = ["gemini-4-hydrogen", "gemini-3.8-flash", "gemini-3.5-flash-lite"];
// reCAPTCHA Enterprise site key for App Check (allowed on tamat2013.github.io, localhost, 127.0.0.1)
export const RECAPTCHA_SITE_KEY = "6Lc4BEUuAAAAACUZf1XTDKeUFKTdljLHsEdSLzdU";

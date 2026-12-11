// Support chat powered by Firebase AI Logic (Gemini Developer API) with server prompt templates.
// The prompt, model and limits live on the server (support/template.prompt, uploaded by support/push-template.js).
// The browser only sends the new message and a short history, and the server checks their size.
// Exposes window.askSupportAI(history) -> Promise<string>. Rejects if Firebase is not configured.
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getAI, getTemplateGenerativeModel, GoogleAIBackend } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-ai.js";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app-check.js";
import { getAnalytics, logEvent, isSupported } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-analytics.js";
import { firebaseConfig, AI_TEMPLATES, RECAPTCHA_SITE_KEY } from "./firebase-config.js";

// Same limits as the template's input schema. Longer input is cut here, so the server never rejects it.
const MAX_MESSAGE = 500, MAX_PAST = 10, MAX_PAST_TEXT = 1000;

// One Firebase app for the page. App Check (reCAPTCHA Enterprise) proves requests come from this site.
const app = firebaseConfig.apiKey ? initializeApp(firebaseConfig) : null;
if (app && RECAPTCHA_SITE_KEY) {
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true });
}
// Limited-use App Check tokens: a fresh token for every request, so a copied token cannot be reused.
const model = app ? getTemplateGenerativeModel(getAI(app, { backend: new GoogleAIBackend(), useLimitedUseAppCheckTokens: true })) : null;

const HEDGE_MS = 5000;      // no answer yet after this long: also ask the next template, keep the first one running
const COOLDOWN_MS = 60000;  // a busy template is skipped for this long
const busyUntil = new Map(); // template id -> time it may be tried first again
const status = e => { const m = /\[(\d{3})/.exec((e && e.message) || ""); return m ? +m[1] : 0; };
// Busy or temporary errors (including a used-up daily quota): the template is put on cooldown.
const isBusy = e => [429, 500, 503].includes(status(e)) || /overloaded|unavailable|try again|quota/i.test((e && e.message) || "");

const cut = (s, n) => String(s || "").slice(0, n);

// history: [{role:'user'|'model', parts:[{text}]}], last item is the new user message.
// Tries AI_TEMPLATES best first, starting right away (the ad runs meanwhile).
// A template that fails hands over to the next one at once. A slow one gets company:
// after HEDGE_MS the next template is asked too, and the first good answer wins.
window.askSupportAI = function (history) {
  if (!model) return Promise.reject(new Error("not-configured"));
  const message = cut(history[history.length - 1].parts[0].text, MAX_MESSAGE);
  const past = history.slice(0, -1).slice(-MAX_PAST)
    .map(h => ({ from: h.role === "model" ? "support" : "user", text: cut(h.parts[0].text, MAX_PAST_TEXT) }));
  const inputs = past.length ? { message, past } : { message };
  const now = Date.now();
  const fresh = AI_TEMPLATES.filter(n => !(busyUntil.get(n) > now));
  const order = fresh.concat(AI_TEMPLATES.filter(n => !fresh.includes(n))); // busy ones last, still tried

  return new Promise((resolve, reject) => {
    let next = 0, running = 0, finished = false, lastErr, timer;
    const launch = () => {
      clearTimeout(timer);
      if (finished || next >= order.length) {
        if (!finished && running === 0) { finished = true; reject(lastErr || new Error("no template available")); }
        return;
      }
      const templateId = order[next++];
      running++;
      timer = setTimeout(launch, HEDGE_MS);
      Promise.resolve()
        .then(() => model.generateContent({ templateId, templateVariables: inputs }))
        .then(res => {
          const text = res.response.text().trim();
          if (!text) throw new Error("empty answer");
          running--;
          if (!finished) { finished = true; clearTimeout(timer); console.info("Support AI: answered by " + templateId); resolve(text); }
        })
        .catch(e => {
          running--;
          lastErr = e;
          console.warn("Support AI: " + templateId + " failed:", (e && e.message) || e);
          if (isBusy(e)) busyUntil.set(templateId, Date.now() + COOLDOWN_MS);
          if (!finished) launch();
        });
    };
    launch();
  });
};

// Analytics: which plans people "buy". Only plan id, name, price. No card or personal data.
(async () => {
  if (!app || !firebaseConfig.measurementId) return;
  try {
    if (!(await isSupported())) return;
    const an = getAnalytics(app);
    window.track = (name, params) => logEvent(an, name, params);
  } catch (e) {}
})();

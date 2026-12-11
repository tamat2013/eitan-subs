// Support chat powered by Firebase AI Logic (Gemini Developer API).
// Exposes window.askSupportAI(history, plansData) -> Promise<string>. Rejects if Firebase is not configured.
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.5.0/firebase-app.js";
import { getAI, getGenerativeModel, GoogleAIBackend } from "https://www.gstatic.com/firebasejs/12.5.0/firebase-ai.js";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "https://www.gstatic.com/firebasejs/12.5.0/firebase-app-check.js";
import { getAnalytics, logEvent, isSupported } from "https://www.gstatic.com/firebasejs/12.5.0/firebase-analytics.js";
import { firebaseConfig, AI_MODEL, RECAPTCHA_SITE_KEY } from "./firebase-config.js";

// One Firebase app for the page. App Check (reCAPTCHA Enterprise) proves requests come from this site.
const app = firebaseConfig.apiKey ? initializeApp(firebaseConfig) : null;
if (app && RECAPTCHA_SITE_KEY) {
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true });
}

let model = null;
let modelPlans = null;

function rules(plans) {
  return [
    "You are the support assistant of a funny subscription website where you pay per second or per minute.",
    "The site is a joke that looks serious. Stay dry, polite and short. Use 1 to 3 short sentences. Answer in English.",
    "Rules of the site: every plan has ads. Each paid unit of time is paid separately, never all at once.",
    "Demo only: there is no real charge and no real card is collected.",
    "Use only the plans data below for prices and features. If you do not know, say so. Never invent prices, reviews or user numbers.",
    "Never ask for a credit card or personal details.",
    "Plans data (JSON): " + JSON.stringify(plans)
  ].join("\n");
}

function getModel(plans) {
  if (!app) throw new Error("not-configured");
  if (!model || modelPlans !== plans) {
    const ai = getAI(app, { backend: new GoogleAIBackend() });
    model = getGenerativeModel(ai, {
      model: AI_MODEL,
      systemInstruction: rules(plans),
      generationConfig: { maxOutputTokens: 300, temperature: 0.7 }
    });
    modelPlans = plans;
  }
  return model;
}

// history: [{role:'user'|'model', parts:[{text}]}], last item is the new user message
window.askSupportAI = async function (history, plans) {
  const m = getModel(plans);
  const last = history[history.length - 1].parts[0].text;
  const chat = m.startChat({ history: history.slice(0, -1) });
  const res = await chat.sendMessage(last);
  return res.response.text();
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

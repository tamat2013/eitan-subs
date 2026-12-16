// Uploads the Support chat prompt to Firebase AI Logic as server prompt templates.
// The prompt lives on the server, so the browser can only send a short message, never its own prompt.
// The visible texts of index.html are added to the prompt, so Support knows the site's features.
// Runs by itself on every push to main (.githooks/pre-push). To run it by hand:
//   node support/push-template.js          (needs: firebase login, with access to the project)
//   node support/push-template.js --dry    (only prints the template)
const fs = require("fs"), path = require("path"), os = require("os");

const PROJECT = "eitan-subs";
// Template id -> model. Best first. Keep the ids in sync with AI_TEMPLATES in firebase-config.js.
const TEMPLATES = {
  "support-hydrogen-v1": "gemini-4-hydrogen",
  "support-flash-v1": "gemini-3.8-flash",
  "support-lite-v1": "gemini-3.5-flash-lite"
};

const root = path.join(__dirname, "..");
const data = JSON.parse(fs.readFileSync(path.join(root, "plans.json"), "utf8"));
const plans = JSON.stringify({ plans: data.plans, compareRows: data.compareRows }, null, 1); // indented, so no "}}"
if (plans.includes("{{") || plans.includes("}}")) throw new Error("plans.json must not contain {{ or }} (template syntax)");
// Everything a visitor can read: the static HTML, and the UI texts written inside the script (checkout, canceling...).
function siteText() {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const clean = s => s.replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<\/(p|h\d|summary|label|button|a|div|li|th)>/g, "\n")
    .replace(/<[^>]*>/g, " ").replace(/&larr;|&times;|&copy;/g, "").replace(/[ \t]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
  const page = clean(html.replace(/<(style|script)[\s\S]*?<\/\1>/g, "").replace(/<head>[\s\S]*?<\/head>/, ""));
  const ui = new Set();
  for (const [, js] of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) {
    const code = js.split("\n").filter(l => !/^\s*(\/\/|const (ADS|DEBUG)\b)/.test(l)).join("\n");
    for (const m of code.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) {
      for (const t of clean(m[1].replace(/\\'/g, "'")).split("\n"))
        if (/^[A-Z][A-Za-z]/.test(t) && /[a-z]/.test(t) && !/[{};=]|Arial/.test(t)) ui.add(t);
    }
  }
  return ("## Page\n" + page + "\n\n## Texts from checkout, the active plan screen, canceling and receipts\n" + [...ui].join("\n"))
    .replace(/\{(?=\{)/g, "{ ").replace(/\}(?=\})/g, "} "); // no template syntax
}
const site = siteText();
const source = fs.readFileSync(path.join(root, "support", "template.prompt"), "utf8");
const build = model => source.replace("%%MODEL%%", model).replace("%%PLANS_JSON%%", () => plans).replace("%%SITE_TEXT%%", () => site);

async function token() {
  const lib = path.join(process.env.APPDATA || path.join(os.homedir(), ".npm-global", "lib"), "npm", "node_modules", "firebase-tools", "lib", "auth.js");
  const cfg = require(path.join(os.homedir(), ".config", "configstore", "firebase-tools.json"));
  const t = await require(lib).getAccessToken(cfg.tokens.refresh_token, ["https://www.googleapis.com/auth/cloud-platform"]);
  return t.access_token || t;
}

(async () => {
  if (process.argv.includes("--dry")) { console.log(build(Object.values(TEMPLATES)[0])); return; }
  const tok = await token();
  for (const [id, model] of Object.entries(TEMPLATES)) {
    const name = `projects/${PROJECT}/locations/global/templates/${id}`;
    const r = await fetch(`https://firebasevertexai.googleapis.com/v1beta/${name}?allowMissing=true&updateMask=templateString,displayName`, {
      method: "PATCH",
      headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json", "x-goog-user-project": PROJECT },
      body: JSON.stringify({ name, displayName: "Support chat (" + model + ")", templateString: build(model) })
    });
    const body = await r.text();
    if (!r.ok) { console.error(id + ": HTTP " + r.status + "\n" + body); process.exitCode = 1; continue; }
    console.log(id + ": uploaded (" + JSON.parse(body).model + ")");
  }
})().catch(e => { console.error(e.message || e); process.exitCode = 1; });

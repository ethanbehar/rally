// After `expo export` on Expo 58: the exported pages come out without the <script> tags that start the app (the
// bundles are written, nothing loads them), so the site showed the server-drawn page and never woke up. This adds the
// shared bundle and the entry bundle to every exported page, the way earlier Expo versions did themselves.
const fs = require("fs"), path = require("path");
const dist = path.join(__dirname, "..", "dist"), js = path.join(dist, "_expo", "static", "js", "web");
const files = fs.readdirSync(js);
const pick = (p) => files.filter((f) => f.startsWith(p) && f.endsWith(".js")).sort((a, b) => fs.statSync(path.join(js, b)).size - fs.statSync(path.join(js, a)).size)[0];
const runtime = pick("__expo-metro-runtime-"), common = pick("__common-"), entry = pick("entry-");
if (!entry) { console.error("inject-entry: no entry bundle found"); process.exit(1); }
// order matters: the module loader, then the shared modules, then the app's entry
const tags = [runtime, common, entry].filter(Boolean).map((f) => `<script src="/_expo/static/js/web/${f}" defer></script>`).join("");
let n = 0;
(function walk(dir) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name);
    if (f.isDirectory()) { if (f.name !== "_expo") walk(p); continue; }
    if (!f.name.endsWith(".html")) continue;
    const html = fs.readFileSync(p, "utf8");
    if (html.includes(`/_expo/static/js/web/${entry}`) || !html.includes("</body>")) continue;
    fs.writeFileSync(p, html.replace("</body>", tags + "</body>")); n++;
  }
})(dist);
console.log(`inject-entry: added the start-up scripts to ${n} pages`);

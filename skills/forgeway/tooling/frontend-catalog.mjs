import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import { resolve, dirname, relative, isAbsolute, sep } from "node:path";

export function requireInput(test, message) {
  if (!test) throw Object.assign(new Error(message), { code: "FRONTEND_INPUT_INVALID" });
}
export function git(cwd, ...args) {
  return execFileSync("git", ["--no-optional-locks", ...args], {
    cwd, encoding: "utf8", maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"]
  });
}
function repository(dir) {
  return realpathSync(git(dir, "rev-parse", "--show-toplevel").trim());
}
const profileName = "forgeway.frontend.json";
const validName = s => typeof s === "string" && /^[a-z][\w-]*$/i.test(s);
const nativeFiles = files => Array.isArray(files) && files.length && files.every(f =>
  typeof f === "string" && /^[\w./-]+\.test\.(?:[mc]?js|ts)$/.test(f) && !isAbsolute(f) &&
  !f.split("/").some(x => ["", ".", "..", "node_modules"].includes(x)));
export const inside = (root, path) => path === root || path.startsWith(root + sep);
export const group = id => id.split("-")[0];

function commonCases() {
  const text = readFileSync(new URL("../standards/frontend-cases.md", import.meta.url), "utf8");
  return text.split("\n").filter(line => line.startsWith("|") && !/^\| (ID |---)/.test(line)).map(line => {
    const cols = line.split("|").map(s => s.trim());
    const [, id, scope, title, steps, expect, evidence] = cols;
    requireInput(cols.length === 8 && !cols[7] && ["通用", "能力"].includes(scope), "Invalid row: " + id);
    return { id, optional: scope === "能力", title, steps, expect, evidence };
  });
}
function validateCases(rows) {
  const ids = new Set();
  for (const { id, title, steps, expect, evidence } of rows) {
    requireInput(/^[A-Z]+-\d{2}$/.test(id) && !ids.has(id) &&
      [title, steps, expect, evidence].every(x => typeof x === "string" && x.trim()) &&
      /^[源测图录态网机包读性]+$/.test(evidence), "Invalid or duplicate case: " + id);
    ids.add(id);
  }
  return ids;
}

export function localProfiles(dir) {
  return [".", "tests", "tests/frontend", "docs/tests/frontend", "docs/testing", "apps/web/tests"]
    .map(sub => resolve(dir, sub, profileName)).filter(file => existsSync(file));
}

function findProfile(cwd, explicit) {
  const top = repository(cwd);
  if (explicit) {
    const file = resolve(cwd, explicit);
    requireInput(inside(top, file) && file.endsWith(sep + profileName), "Expected a project " + profileName);
    return file;
  }
  for (let dir = cwd; inside(top, dir); dir = dirname(dir)) {
    const candidates = localProfiles(dir);
    requireInput(candidates.length <= 1, "Multiple frontend profiles, choose --profile");
    if (candidates.length) return candidates[0];
    if (dir === top) break;
  }
  // An independent documentation repository can own the tests of a nested application.
  const entries = git(top, "ls-files", "-z", "--", "*/AGENTS.md").split("\0")
    .filter(file => /^[^/]+\/AGENTS\.md$/.test(file))
    .map(file => resolve(top, dirname(file), "docs/tests/frontend", profileName))
    .filter(file => existsSync(file));
  requireInput(entries.length <= 1, "Multiple frontend profiles, choose --profile");
  return entries[0];
}

export function catalog(cwd, explicit) {
  const file = findProfile(cwd, explicit);
  const dir = file ? dirname(file) : repository(cwd);
  if (file) requireInput(realpathSync(file) === file, "Profile must be a local regular file");
  const data = file ? JSON.parse(readFileSync(file, "utf8")) : { apps: { generic: {} } };
  const root = resolve(dir, data.sourceRoot ?? ".");
  const top = repository(root);
  requireInput(inside(root, dir) && inside(top, cwd) &&
    inside(top, dir) && Object.keys(data.apps).length, "Invalid frontend source root or apps");
  if (data.sourceRootEnv) requireInput(/^[A-Z][A-Z0-9_]*_SOURCE_ROOT$/.test(data.sourceRootEnv), "Invalid source binding");
  const common = commonCases();
  const optional = new Set(common.filter(c => c.optional).map(c => c.id));
  const apps = Object.entries(data.apps).map(([app, entry]) => {
    const { include = [], cases = [], notes = {}, paths = [], checks = [], requiredChecks = {}, always = [] } = entry;
    requireInput(validName(app) && Array.isArray(include) && Array.isArray(cases) && Array.isArray(checks) &&
      Array.isArray(paths) && paths.every(p => typeof p === "string" && p.endsWith("/") && !p.includes("..")) &&
      new Set(include).size === include.length && include.every(id => optional.has(id)), "Invalid profile: " + app);
    validateCases([...common, ...cases]);
    const rows = [...common.filter(c => !file || !c.optional || include.includes(c.id)), ...cases];
    const ids = validateCases(rows);
    const groups = new Set(rows.map(c => group(c.id)));
    requireInput(Array.isArray(always) && always.every(g => groups.has(g)), "Unknown required group: " + app);
    for (const [id, note] of Object.entries(notes)) {
      requireInput(ids.has(id) && typeof note === "string" && note.trim(), "Unknown or empty case note: " + id);
    }
    requireInput(requiredChecks && typeof requiredChecks === "object" && !Array.isArray(requiredChecks) &&
      Object.values(requiredChecks).every(nativeFiles), "Invalid required checks: " + app);
    for (const check of checks) {
      requireInput(Array.isArray(check.groups) && check.groups.length && check.groups.every(g => groups.has(g)) &&
        nativeFiles(check.files) && (check.browser === undefined || typeof check.browser === "boolean"), "Invalid native check: " + app);
    }
    return { app, paths, checks, requiredChecks, always, rows: rows.map(({ id, title, steps, expect, evidence }) =>
      ({ app, id, title, steps, expect, evidence, note: notes[id] })) };
  });
  const testRepo = repository(dir);
  const roots = [root];
  if (testRepo !== top) roots.push(testRepo);
  if (data.browserSetup !== undefined)
    requireInput(/^scripts\/[\w-]+\.mjs$/.test(data.browserSetup), "Expected local browser setup");
  return { file, root, top, dir, roots, apps, runFromRoot: data.runFromRoot === true,
    sourceRootEnv: data.sourceRootEnv, browserSetup: data.browserSetup };
}

const topics = {
  COMP: /component|controls?|widgets?|design|theme|tokens?|ui[-/]|组件/i,
  FORM: /(?<!trans)form|input|field|label|select|dialog|modal|textarea|radio|switch|picker|表单|标签/i,
  SPACE: /card|layout|grid|button|header|spacing|margin|padding|gap\b|flex|间距/i,
  CAR: /carousel|swiper|banner|poster|autoplay|touchmove|pointerdown|轮播|海报/i,
  AUTH: /auth|session|login|logout|token|401|request|axios|http|\/api\/|^api\/|permission|认证|退出/i,
  NAV: /route|history|navigation|redirect|session|login|logout|401|pages\.json|version|tabs?|路由|页签/i,
  KA: /keep.?alive|cache|activat|scroll|pageshow|visibility|route|popstate|缓存|保活/i,
  IOS: /ios|iphone|safari|webkit|webview|pageshow|popstate|白屏/i,
  STATE: /state|store|loading|fetch|async|promise|submit|upload|query|dialog|modal|异步/i,
  START: /\bbootstrap\b|initApp|initializeApp|应用初始化/i,
  BIZ: /views?\/|pages?\/|business|dashboard|report|home|catalog|detail|service|\/api\/|业务/i
};
// Extensions are matched at the end of the file path only, so a name that merely starts with one keeps the full-scope fallback.
const extensions = {
  // Markup and stylesheet sources affect UI ownership even when a route or
  // style keyword already makes the rest of the scope look known.
  COMP: /\.(?:s?css|sass|less|wxss|[nu]?vue|[cm]?[jt]sx|wxml|html?|svelte|astro)$/i,
  SPACE: /\.s?css$/i,
  START: /(?:^|\/)(?:App\.(?:vue|uvue)|bootstrap\.[cm]?[jt]sx?)$/i
};
// Conventional copy resources are a direct lead for the copy review, not a
// reason to run every COMP suite. Other modules still need consumer tracing;
// a string or one keyword cannot distinguish visible copy from diagnostics.
function copyResource(file) {
  return !/(?:^|\/)(?:backend|server|api|tests?|__tests__|fixtures|mocks|__mocks__)(?:\/|$)/i.test(file) &&
    /\.(?:[cm]?[jt]s|json|ya?ml|po|ftl|properties)$/i.test(file) &&
    /(?:^|\/)(?:locales?|i18n|translations?|messages)(?:\/|[.-])/i.test(file);
}

export function affected(paths, always) {
  const groups = new Set(["BASE", "FG", "CLOSE", "QUALITY", ...always]);
  const cases = new Set();
  const matches = new Set();
  for (const [file, lines] of paths) {
    const copy = copyResource(file);
    if (copy) cases.add("COMP-15");
    const text = file + "\n" + lines;
    const hits = Object.keys(topics).filter(k => topics[k].test(text) || extensions[k]?.test(file));
    if ((!hits.length && !copy) || /(?:^|\/)(?:package(?:-lock)?\.json|pnpm-lock\.yaml|vite\.config\.\w+|forgeway\.frontend\.json)$/.test(file))
      return null; // Unknown effects expand scope. Never silently discard a changed file.
    for (const k of hits) matches.add(k);
  }
  if (matches.has("FORM")) matches.add("COMP");
  if (matches.has("CAR")) for (const k of ["COMP", "KA"]) matches.add(k);
  if (matches.has("COMP")) matches.add("SPACE");
  if (matches.has("FORM") || matches.has("AUTH")) matches.add("STATE");
  if (matches.has("AUTH")) matches.add("NAV");
  if (matches.has("NAV") || matches.has("KA") || matches.has("IOS"))
    for (const k of ["KA", "IOS", "NAV"]) matches.add(k);
  for (const k of matches) groups.add(k);
  return { groups, cases };
}

// Explicit targets may be planned additions or deleted files. Resolve their
// prefixes structurally, without requiring a checkout of either version.
function sourcePath({ root, top }, input) {
  requireInput(input.trim() && !input.includes("\0"), "Expected a source file");
  // A repository prefix (e.g. apps/) must resolve into this source tree.
  const prefix = relative(top, root).split(sep)[0];
  const first = input.split(sep).find(part => part && part !== ".");
  const file = resolve(first === prefix ? top : root, input);
  requireInput(inside(root, file) && file !== root, "File outside the frontend source root: " + input);
  return relative(root, file);
}

// The source baseline changes the scope of the entire request. Only the
// source repository resolves it; separate test repositories keep local diffs.
export const filesOnly = options => options.file && !options.changed && !options.base;

export function changes(workspace, options) {
  const paths = new Map();
  const revisions = [];
  for (const dir of workspace.roots) {
    const run = (...args) => git(dir, ...args).trim();
    const revision = spawnSync("git", ["rev-parse", "--verify", "--quiet", "HEAD"], { cwd: dir, encoding: "utf8" });
    requireInput([0, 1].includes(revision.status), "Cannot determine source revision");
    const head = revision.stdout.trim() || null;
    requireInput(dir !== workspace.root || head || !options.base, "A baseline requires a committed source");
    const base = dir === workspace.root && options.base
      ? run("merge-base", head, run("rev-parse", "--verify", "--end-of-options", options.base + "^{commit}"))
      : undefined;
    revisions.push({ path: relative(workspace.root, dir) || ".", head, base });
    if (options.all || options.group || options.id || filesOnly(options)) continue;
    // Nested clients also inherit instructions above their source root. Keep
    // sibling applications out of the diff, including server-only changes.
    const top = dir === workspace.root ? workspace.top : dir;
    const scope = dir === top ? ["."] : [":(literal)" + relative(top, dir)];
    for (let path = dir; path !== top && inside(top, path);) {
      path = dirname(path);
      for (const name of ["AGENTS.md", "AGENTS.override.md"])
        scope.push(":(literal)" + relative(top, resolve(path, name)));
    }
    const ranges = [[], ["--cached"], ...(base ? [[base, head]] : [])];
    for (const range of ranges) {
      const args = ["diff", "--relative", "--no-ext-diff", "--no-textconv", "--no-renames", ...range];
      const files = git(top, ...args, "--name-only", "-z", "--", ...scope).split("\0").filter(Boolean);
      for (const f of files) {
        const name = relative(workspace.root, resolve(top, f));
        const patch = git(top, ...args, "-U0", "--", ":(literal)" + f);
        const changed = patch.split("\n").filter(l => /^[+-][^+-]/.test(l)).join("\n");
        paths.set(name, (paths.get(name) ?? "") + "\n" + changed);
      }
    }
    const added = git(top, "ls-files", "--others", "--exclude-standard", "-z", "--", ...scope).split("\0").filter(Boolean);
    for (const f of added) {
      const file = resolve(top, f);
      const name = relative(workspace.root, file);
      const readable = (extensions.COMP.test(f) || /\.(?:[cm]?[jt]sx?|[su]?vue|uts)$/i.test(f)) &&
        realpathSync(file) === file && statSync(file).isFile() && statSync(file).size < 512 * 1024;
      paths.set(name, readable ? readFileSync(file, "utf8") : "");
    }
  }
  for (const f of options.file ?? []) {
    const key = sourcePath(workspace, f);
    if (!paths.has(key)) paths.set(key, "");
  }
  return { paths, revisions };
}

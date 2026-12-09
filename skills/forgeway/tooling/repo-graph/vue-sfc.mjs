// A single-word kebab spelling is linked only when it is not a native or built-in tag.
export const nativeTemplateTags = new Set([
  "html", "head", "body", "title", "base", "link", "meta", "style", "script", "noscript",
  "template", "slot", "component", "transition", "transition-group", "keep-alive", "teleport", "suspense",
  "a", "abbr", "address", "area", "article", "aside", "audio", "b", "bdi", "bdo", "blockquote", "br",
  "button", "canvas", "caption", "cite", "code", "col", "colgroup", "data", "datalist", "dd", "del",
  "details", "dfn", "dialog", "div", "dl", "dt", "em", "embed", "fieldset", "figcaption", "figure",
  "footer", "form", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hgroup", "hr", "i", "iframe", "img",
  "input", "ins", "kbd", "label", "legend", "li", "main", "map", "mark", "menu", "meter", "nav", "object",
  "ol", "optgroup", "option", "output", "p", "picture", "pre", "progress", "q", "rp", "rt", "ruby",
  "s", "samp", "search", "section", "select", "small", "source", "span", "strong", "sub", "summary",
  "sup", "table", "tbody", "td", "textarea", "tfoot", "th", "thead", "time", "tr", "track", "u", "ul",
  "var", "video", "wbr",
  "svg", "g", "defs", "symbol", "use", "switch", "foreign-object", "path", "rect", "circle", "ellipse",
  "line", "polyline", "polygon", "text", "tspan", "text-path", "marker", "pattern", "mask", "clip-path",
  "filter", "linear-gradient", "radial-gradient", "stop", "image", "animate", "animate-motion",
  "animate-transform", "set", "desc", "metadata", "view", "cursor", "fe-blend", "fe-color-matrix",
  "fe-component-transfer", "fe-composite", "fe-convolve-matrix", "fe-diffuse-lighting", "fe-displacement-map",
  "fe-distant-light", "fe-drop-shadow", "fe-flood", "fe-funca", "fe-gaussian-blur",
  "fe-image", "fe-merge", "fe-morphology", "fe-offset", "fe-point-light", "fe-specular-lighting",
  "fe-spot-light", "fe-tile", "fe-turbulence", "hatch", "solidcolor", "mesh", "meshpatch", "meshrow"
]);

const scriptLanguages = new Set(["js", "jsx", "ts", "tsx"]);

function attribute(attributes, name) {
  for (const [, key, double, single, bare] of attributes.matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
    if (key.toLowerCase() === name) return double ?? single ?? bare;
  }
}

// Read the SFC's top-level blocks without evaluating scripts or interpolations.
export function extractVueSfc(contents) {
  const scripts = [];
  const scriptSources = [];
  const templateTags = new Set();
  const tags = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-z][\w:-]*)(?=[\s/>])((?:[^<>"']|"[^"]*"|'[^']*')*)>/gi;
  let templateDepth = 0;
  let match;
  while ((match = tags.exec(contents))) {
    const [, closing, tag, attributes] = match;
    if (!tag) continue;
    const name = tag.toLowerCase();
    const selfClosing = attributes.trimEnd().endsWith("/");
    if (templateDepth && name === "template") {
      templateDepth += closing ? -1 : selfClosing ? 0 : 1;
      continue;
    }
    if (closing) continue;
    if (!templateDepth && name === "template" && !selfClosing && !attribute(attributes, "src") &&
        (attribute(attributes, "lang") ?? "html").toLowerCase() === "html") {
      templateDepth = 1;
      continue;
    }
    if (templateDepth && name !== "script" && name !== "style") {
      templateTags.add(tag);
      continue;
    }
    const endTag = new RegExp(`</${name}\\s*>`, "gi");
    endTag.lastIndex = tags.lastIndex;
    const end = selfClosing ? null : endTag.exec(contents);
    if (name === "script" && !templateDepth && scriptLanguages.has((attribute(attributes, "lang") ?? "js").toLowerCase())) {
      const source = attribute(attributes, "src");
      if (source) scriptSources.push(source);
      else if (end) scripts.push(contents.slice(tags.lastIndex, end.index));
    }
    if (end) tags.lastIndex = endTag.lastIndex;
  }
  return { scripts, scriptSources, templateTags };
}

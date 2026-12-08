import { y as ordinaryButtonActionsFor, O as safeScopedBuilderCss, Q as BUILDER_ALLOWED_TAGS, T as BUILDER_SURVEY_INPUT_TAGS, U as BUILDER_ALLOWED_ATTRIBUTES, r as builderImageUrlIsSafe, q as builderLinkUrlIsSafe, V as builderInputTypeIsSafe, W as ORDINARY_ACTION_ID_PATTERN, X as ordinaryButtonActionErrors } from "./module-DBhGRod1.js";
const SOURCE_EDITABILITY = {
  version: 1,
  maxDepth: 8,
  maxNodes: 120,
  containers: ["div", "section", "header"],
  components: ["h1", "h2", "h3", "h4", "p", "span", "label", "a", "ul", "ol", "button", "img", "hr", "br"],
  inline: ["span", "strong", "em", "u", "a", "br", "ul", "ol", "li"]
};
const idPattern = /^[A-Za-z][A-Za-z0-9_-]{2,63}$/;
const layouts = new Set(SOURCE_EDITABILITY.containers);
const components = new Set(SOURCE_EDITABILITY.components);
const inline = new Set(SOURCE_EDITABILITY.inline);
function themeSlot(element) {
  return element.tag === "span" && /^(?:heading|body|image|primary|secondary)$/.test(element.attrs["data-movcues-theme-slot"] ?? "");
}
function sourceComponentKind(element) {
  const a = element.attrs, role = a["data-movcues-checklist-role"];
  if (a["data-movcues-block-id"] && element.children.some((child) => child.attrs["data-movcues-checklist-role"] || child.attrs["data-movcues-survey-controls"])) return "protected";
  if (a["data-movcues-question-id"] || "data-movcues-survey-controls" in a || a["data-movcues-checklist-item-id"] || role && !["root", "items"].includes(role)) return "protected";
  if (themeSlot(element)) return "layout";
  if (a["data-movcues-block-id"] || !layouts.has(element.tag)) return "component";
  return "layout";
}
function sourceEditabilityErrors(root2, previous, questions) {
  var _a;
  const errors = [], ids = /* @__PURE__ */ new Set();
  let count = 0;
  const visit = (element, depth, parent) => {
    if (++count > SOURCE_EDITABILITY.maxNodes || depth > SOURCE_EDITABILITY.maxDepth) {
      errors.push("Editable source exceeds 120 components or 8 layout levels.");
      return;
    }
    const kind = sourceComponentKind(element), a = element.attrs;
    for (const key of ["data-movcues-node-id", "data-movcues-block-id"]) {
      if (!(key in a)) continue;
      if (!idPattern.test(a[key]) || ids.has(a[key])) errors.push(`Invalid or duplicate visual ID: ${a[key] || "(empty)"}.`);
      ids.add(a[key]);
    }
    const required = kind === "layout" ? "data-movcues-node-id" : "data-movcues-block-id";
    if (!a[required]) errors.push(`${element.tag} needs ${required} for live editing.`);
    if (kind !== "layout" && !a["data-movcues-node-id"] && !((parent == null ? void 0 : parent.attrs["data-movcues-node-id"]) && parent.children.length === 1 && sourceComponentKind(parent) === "layout")) errors.push(`Component ${a[required] ?? element.tag} needs a node ID or a dedicated layout wrapper.`);
    if (kind === "layout") {
      if (!layouts.has(element.tag) && !themeSlot(element) || element.text.trim()) errors.push(`Layout ${a[required] ?? element.tag} has ambiguous mixed text; wrap text in a component.`);
      element.children.forEach((child) => visit(child, depth + 1, element));
    } else if (kind === "component") {
      if (!components.has(element.tag) && !layouts.has(element.tag)) errors.push(`Unsupported editable component: ${element.tag}.`);
      const checkInline = (child) => {
        if (!inline.has(child.tag) || child.attrs["data-movcues-node-id"] || child.attrs["data-movcues-block-id"] || child.attrs["data-movcues-action-id"]) errors.push(`Component ${a[required]} contains a nested component; use a layout container.`);
        child.children.forEach(checkInline);
      };
      element.children.forEach(checkInline);
    }
  };
  if (!root2.attrs["data-movcues-node-id"] || sourceComponentKind(root2) !== "layout") errors.push("The widget root needs a layout node ID, without a block ID.");
  visit(root2, 0);
  if ((previous == null ? void 0 : previous.attrs["data-movcues-node-id"]) && root2.attrs["data-movcues-node-id"] !== previous.attrs["data-movcues-node-id"]) errors.push("The surviving widget root must preserve its node ID.");
  const all = (element) => {
    const result2 = [], pending = [element];
    while (pending.length) {
      const next = pending.pop();
      result2.push(next);
      pending.push(...next.children.slice().reverse());
    }
    return result2;
  };
  const visual = all(root2).flatMap((element) => [element.attrs["data-movcues-node-id"], element.attrs["data-movcues-block-id"]].filter(Boolean));
  const functionalIds = all(root2).flatMap((element) => [element.attrs["data-movcues-action-id"], element.attrs["data-movcues-question-id"], element.attrs["data-movcues-checklist-item-id"]].filter(Boolean));
  if (visual.some((id) => !idPattern.test(id) || functionalIds.includes(id))) errors.push("Visual IDs must be valid and distinct from functional action/question/task IDs.");
  for (const element of all(root2)) {
    const a = element.attrs, widgetType = root2.attrs["data-movcues-widget-type"];
    if (Object.keys(a).some((key) => key.startsWith("data-movcues-checklist")) && widgetType !== "checklist") errors.push("Checklist markers are only valid in a Checklist.");
    if (Object.keys(a).some((key) => key.startsWith("data-movcues-question") || key.startsWith("data-movcues-survey") || key === "data-movcues-option-id") && widgetType !== "survey") errors.push("Survey markers are only valid in a Survey.");
    if (a["data-movcues-checklist-role"] && !["root", "title", "description", "items", "item", "progress", "launcher-label", "remaining-count", "completion-title", "completion-description", "completion-acknowledge", "collapse", "dismiss"].includes(a["data-movcues-checklist-role"])) errors.push("Unknown protected Checklist role.");
  }
  if (new Set(visual).size !== visual.length) errors.push("Source contains duplicate visual IDs, including protected components.");
  if (questions) {
    const elements = all(root2), groups = elements.filter((element) => element.attrs["data-movcues-question-id"]);
    if (groups.length !== questions.length) errors.push("Survey questions must match the canonical question identities exactly.");
    for (const question of questions) {
      const group = groups.find((element) => element.attrs["data-movcues-question-id"] === question.id);
      if (!group) continue;
      const descendants = all(group);
      if (question.type === "short_text" || question.type === "long_text") {
        const inputs = descendants.filter((element) => "data-movcues-question-input" in element.attrs);
        if (inputs.length !== 1 || inputs[0].tag !== (question.type === "short_text" ? "input" : "textarea") || inputs[0].attrs.maxlength !== String(question.maxLength ?? 1e4) || Boolean(inputs[0].attrs["aria-required"] === "true") !== Boolean(question.required)) errors.push(`Question ${question.id} must preserve its canonical text input, limit and required state.`);
      } else {
        const expected = question.type === "nps" ? Array.from({ length: 11 }, (_, index) => String(index)) : question.type === "rating" && question.min !== void 0 && question.max !== void 0 ? Array.from({ length: question.max - question.min + 1 }, (_, index) => String(index + question.min)) : (_a = question.options) == null ? void 0 : _a.map((option) => option.id);
        const options = descendants.filter((element) => element.attrs["data-movcues-option-id"]);
        if (expected && (options.length !== expected.length || expected.some((id) => options.filter((option) => option.tag === "button" && option.attrs["data-movcues-option-id"] === id).length !== 1))) errors.push(`Question ${question.id} must preserve its canonical answer options.`);
      }
    }
    for (const option of elements.filter((element) => element.attrs["data-movcues-option-id"])) if (!groups.some((group) => all(group).includes(option))) errors.push("Survey options must remain inside a canonical question.");
  }
  if (previous) {
    const next = all(root2), before = all(previous);
    const functionalKeys = ["data-movcues-question-id", "data-movcues-question-type", "data-movcues-question-input", "data-movcues-option-id", "data-movcues-survey-action", "data-movcues-survey-controls", "data-movcues-checklist-item-id", "data-movcues-checklist-role", "data-movcues-checklist-item-role", "data-movcues-checklist-view", "type", "maxlength"];
    const signature = (element) => ({ tag: element.tag, attrs: Object.fromEntries(functionalKeys.filter((key) => key in element.attrs).map((key) => [key, element.attrs[key]])), children: element.children.map(signature) });
    for (const element of before) {
      const a = element.attrs;
      const marker = ["data-movcues-question-id", "data-movcues-checklist-item-id", "data-movcues-survey-controls"].find((key) => key in a);
      if (marker) {
        const matches2 = next.filter((value) => value.attrs[marker] === a[marker]);
        if (matches2.length !== 1 || JSON.stringify(signature(matches2[0])) !== JSON.stringify(signature(element))) errors.push(`Protected ${marker} ${a[marker]} changed its functional structure.`);
      }
      const identity = a.id ? "id" : a["data-movcues-content"] ? "data-movcues-content" : marker;
      if (!identity) continue;
      const matches = next.filter((value) => value.attrs[identity] === a[identity]);
      if (matches.length !== 1) continue;
      for (const key of ["data-movcues-node-id", "data-movcues-block-id"]) if (a[key] && matches[0].attrs[key] !== a[key]) errors.push(`Surviving ${identity} ${a[identity]} must preserve ${key}=${a[key]}.`);
    }
  }
  return [...new Set(errors)];
}
function getDefaultExportFromCjs(x2) {
  return x2 && x2.__esModule && Object.prototype.hasOwnProperty.call(x2, "default") ? x2["default"] : x2;
}
function getAugmentedNamespace(n) {
  if (n.__esModule) return n;
  var f = n.default;
  if (typeof f == "function") {
    var a = function a2() {
      if (this instanceof a2) {
        return Reflect.construct(f, arguments, this.constructor);
      }
      return f.apply(this, arguments);
    };
    a.prototype = f.prototype;
  } else a = {};
  Object.defineProperty(a, "__esModule", { value: true });
  Object.keys(n).forEach(function(k) {
    var d = Object.getOwnPropertyDescriptor(n, k);
    Object.defineProperty(a, k, d.get ? d : {
      enumerable: true,
      get: function() {
        return n[k];
      }
    });
  });
  return a;
}
var picocolors_browser = { exports: {} };
var x = String;
var create = function() {
  return { isColorSupported: false, reset: x, bold: x, dim: x, italic: x, underline: x, inverse: x, hidden: x, strikethrough: x, black: x, red: x, green: x, yellow: x, blue: x, magenta: x, cyan: x, white: x, gray: x, bgBlack: x, bgRed: x, bgGreen: x, bgYellow: x, bgBlue: x, bgMagenta: x, bgCyan: x, bgWhite: x, blackBright: x, redBright: x, greenBright: x, yellowBright: x, blueBright: x, magentaBright: x, cyanBright: x, whiteBright: x, bgBlackBright: x, bgRedBright: x, bgGreenBright: x, bgYellowBright: x, bgBlueBright: x, bgMagentaBright: x, bgCyanBright: x, bgWhiteBright: x };
};
picocolors_browser.exports = create();
picocolors_browser.exports.createColors = create;
var picocolors_browserExports = picocolors_browser.exports;
const __viteBrowserExternal = {};
const __viteBrowserExternal$1 = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  default: __viteBrowserExternal
}, Symbol.toStringTag, { value: "Module" }));
const require$$2 = /* @__PURE__ */ getAugmentedNamespace(__viteBrowserExternal$1);
let pico = picocolors_browserExports;
let terminalHighlight$1 = require$$2;
let CssSyntaxError$3 = class CssSyntaxError extends Error {
  constructor(message, line, column, source, file, plugin2) {
    super(message);
    this.name = "CssSyntaxError";
    this.reason = message;
    if (file) {
      this.file = file;
    }
    if (source) {
      this.source = source;
    }
    if (plugin2) {
      this.plugin = plugin2;
    }
    if (typeof line !== "undefined" && typeof column !== "undefined") {
      if (typeof line === "number") {
        this.line = line;
        this.column = column;
      } else {
        this.line = line.line;
        this.column = line.column;
        this.endLine = column.line;
        this.endColumn = column.column;
      }
    }
    this.setMessage();
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, CssSyntaxError);
    }
  }
  setMessage() {
    this.message = this.plugin ? this.plugin + ": " : "";
    this.message += this.file ? this.file : "<css input>";
    if (typeof this.line !== "undefined") {
      this.message += ":" + this.line + ":" + this.column;
    }
    this.message += ": " + this.reason;
  }
  showSourceCode(color) {
    if (!this.source) return "";
    let css = this.source;
    if (color == null) color = pico.isColorSupported;
    let aside = (text) => text;
    let mark = (text) => text;
    let highlight = (text) => text;
    if (color) {
      let { bold, gray, red } = pico.createColors(true);
      mark = (text) => bold(red(text));
      aside = (text) => gray(text);
      if (terminalHighlight$1) {
        highlight = (text) => terminalHighlight$1(text);
      }
    }
    let lines = css.split(/\r?\n/);
    let start = Math.max(this.line - 3, 0);
    let end = Math.min(this.line + 2, lines.length);
    let maxWidth = String(end).length;
    return lines.slice(start, end).map((line, index) => {
      let number = start + 1 + index;
      let gutter = " " + (" " + number).slice(-maxWidth) + " | ";
      if (number === this.line) {
        if (line.length > 160) {
          let padding = 20;
          let endColumn = typeof this.endColumn === "number" ? this.endColumn : this.column;
          let subLineStart = Math.max(0, this.column - padding);
          let subLineEnd = Math.max(this.column + padding, endColumn + padding);
          let subLine = line.slice(subLineStart, subLineEnd);
          let spacing2 = aside(gutter.replace(/\d/g, " ")) + line.slice(0, Math.min(this.column - 1, padding - 1)).replace(/[^\t]/g, " ");
          return mark(">") + aside(gutter) + highlight(subLine) + "\n " + spacing2 + mark("^");
        }
        let spacing = aside(gutter.replace(/\d/g, " ")) + line.slice(0, this.column - 1).replace(/[^\t]/g, " ");
        return mark(">") + aside(gutter) + highlight(line) + "\n " + spacing + mark("^");
      }
      return " " + aside(gutter) + highlight(line);
    }).join("\n");
  }
  toString() {
    let code = this.showSourceCode();
    if (code) {
      code = "\n\n" + code + "\n";
    }
    return this.name + ": " + this.message + code;
  }
};
var cssSyntaxError = CssSyntaxError$3;
CssSyntaxError$3.default = CssSyntaxError$3;
const AT_NAME_END = /[\t\n\f\r "#'()/;[\\\]{}]/;
const DEFAULT_RAW = {
  after: "\n",
  beforeClose: "\n",
  beforeComment: "\n",
  beforeDecl: "\n",
  beforeOpen: " ",
  beforeRule: "\n",
  colon: ": ",
  commentLeft: " ",
  commentRight: " ",
  emptyBody: "",
  indent: "    ",
  semicolon: false
};
function capitalize(str) {
  return str[0].toUpperCase() + str.slice(1);
}
function atruleStart(str, node2) {
  let name = "@" + node2.name;
  let params = node2.params ? str.rawValue(node2, "params") : "";
  let afterName = node2.raws.afterName;
  if (typeof afterName === "undefined") {
    afterName = params ? " " : "";
  } else if (afterName === "" && params && !AT_NAME_END.test(params[0])) {
    afterName = " ";
  }
  return name + afterName + params;
}
function isCustomProperty(node2) {
  if (!node2.prop.startsWith("--")) return false;
  let before = node2.raws.before;
  return typeof before === "undefined" || !/[^\s;]$/.test(before);
}
function pushBody(str, stack, node2) {
  let nodes = node2.nodes;
  let last = nodes.length - 1;
  while (last > 0) {
    if (nodes[last].type !== "comment") break;
    last -= 1;
  }
  let semicolon = str.raw(node2, "semicolon");
  let isDocument = node2.type === "document";
  for (let i = nodes.length - 1; i >= 0; i--) {
    let child = nodes[i];
    let childSemicolon = last !== i || semicolon;
    if (!childSemicolon && i < nodes.length - 1 && (child.type === "atrule" && !child.nodes || child.type === "decl" && isCustomProperty(child))) {
      childSemicolon = true;
    }
    stack.push({
      document: isDocument,
      node: child,
      semicolon: childSemicolon
    });
  }
}
function pushBlock(str, stack, node2, start) {
  let between = str.raw(node2, "between", "beforeOpen");
  str.builder(start + between + "{", node2, "start");
  let hasNodes = node2.nodes && node2.nodes.length;
  let close = () => {
    let after = hasNodes ? str.raw(node2, "after") : str.raw(node2, "after", "emptyBody");
    if (after) str.builder(after);
    str.builder("}", node2, "end");
    if (node2.type === "rule" && node2.raws.ownSemicolon) {
      str.builder(node2.raws.ownSemicolon, node2, "end");
    }
  };
  if (hasNodes) {
    stack.push(close);
    pushBody(str, stack, node2);
  } else {
    close();
  }
}
let Stringifier$2 = class Stringifier {
  constructor(builder) {
    this.builder = builder;
  }
  atrule(node2, semicolon) {
    let start = atruleStart(this, node2);
    if (node2.nodes) {
      this.block(node2, start);
    } else {
      let end = (node2.raws.between || "") + (semicolon ? ";" : "");
      this.builder(start + end, node2);
    }
  }
  beforeAfter(node2, detect) {
    let value;
    if (node2.type === "decl") {
      value = this.raw(node2, null, "beforeDecl");
    } else if (node2.type === "comment") {
      value = this.raw(node2, null, "beforeComment");
    } else if (detect === "before") {
      value = this.raw(node2, null, "beforeRule");
    } else {
      value = this.raw(node2, null, "beforeClose");
    }
    let buf = node2.parent;
    let depth = 0;
    while (buf && buf.type !== "root") {
      depth += 1;
      buf = buf.parent;
    }
    if (value.includes("\n")) {
      let indent = this.raw(node2, null, "indent");
      if (indent.length) {
        for (let step = 0; step < depth; step++) value += indent;
      }
    }
    return value;
  }
  block(node2, start) {
    let between = this.raw(node2, "between", "beforeOpen");
    this.builder(start + between + "{", node2, "start");
    let after;
    if (node2.nodes && node2.nodes.length) {
      this.body(node2);
      after = this.raw(node2, "after");
    } else {
      after = this.raw(node2, "after", "emptyBody");
    }
    if (after) this.builder(after);
    this.builder("}", node2, "end");
  }
  body(node2) {
    let proto = Stringifier.prototype;
    let expandable = ["atrule", "block", "body", "rule", "stringify"].every(
      (method) => this[method] === proto[method]
    );
    let stack = [];
    pushBody(this, stack, node2);
    while (stack.length > 0) {
      let entry = stack.pop();
      if (typeof entry === "function") {
        entry();
        continue;
      }
      let child = entry.node;
      let before = this.raw(child, "before");
      if (before) {
        this.builder(before);
      }
      if (expandable && child.type === "rule") {
        pushBlock(this, stack, child, this.rawValue(child, "selector"));
      } else if (expandable && child.type === "atrule" && child.nodes) {
        pushBlock(this, stack, child, atruleStart(this, child));
      } else {
        this.stringify(child, entry.semicolon);
      }
    }
  }
  comment(node2) {
    let left = this.raw(node2, "left", "commentLeft");
    let right = this.raw(node2, "right", "commentRight");
    this.builder("/*" + left + node2.text + right + "*/", node2);
  }
  decl(node2, semicolon) {
    let raws = node2.raws;
    let between = this.raw(node2, "between", "colon");
    let string = node2.prop + between + this.rawValue(node2, "value");
    if (node2.important) {
      string += raws.important || " !important";
    }
    if (semicolon) string += ";";
    this.builder(string, node2);
  }
  document(node2) {
    this.body(node2);
  }
  raw(node2, own, detect) {
    let value;
    if (!detect) detect = own;
    if (own) {
      value = node2.raws[own];
      if (typeof value !== "undefined") return value;
    }
    let parent = node2.parent;
    if (detect === "before") {
      if (!parent || parent.type === "root" && parent.first === node2) {
        return "";
      }
      if (parent && parent.type === "document") {
        return "";
      }
    }
    if (!parent) return DEFAULT_RAW[detect];
    let root2 = node2.root();
    let cache = root2.rawCache || (root2.rawCache = {});
    if (typeof cache[detect] !== "undefined") {
      return cache[detect];
    }
    if (detect === "before" || detect === "after") {
      return this.beforeAfter(node2, detect);
    } else {
      let method = "raw" + capitalize(detect);
      if (this[method]) {
        value = this[method](root2, node2);
      } else {
        root2.walk((i) => {
          value = i.raws[own];
          if (typeof value !== "undefined") return false;
        });
      }
    }
    if (typeof value === "undefined") value = DEFAULT_RAW[detect];
    cache[detect] = value;
    return value;
  }
  rawBeforeClose(root2) {
    let value;
    root2.walk((i) => {
      if (i.nodes && i.nodes.length > 0) {
        if (typeof i.raws.after !== "undefined") {
          value = i.raws.after;
          if (value.includes("\n")) {
            value = value.replace(/[^\n]+$/, "");
          }
          return false;
        }
      }
    });
    if (value) value = value.replace(/\S/g, "");
    return value;
  }
  rawBeforeComment(root2, node2) {
    let value;
    root2.walkComments((i) => {
      if (typeof i.raws.before !== "undefined") {
        value = i.raws.before;
        if (value.includes("\n")) {
          value = value.replace(/[^\n]+$/, "");
        }
        return false;
      }
    });
    if (typeof value === "undefined") {
      value = this.raw(node2, null, "beforeDecl");
    } else if (value) {
      value = value.replace(/\S/g, "");
    }
    return value;
  }
  rawBeforeDecl(root2, node2) {
    let value;
    root2.walkDecls((i) => {
      if (typeof i.raws.before !== "undefined") {
        value = i.raws.before;
        if (value.includes("\n")) {
          value = value.replace(/[^\n]+$/, "");
        }
        return false;
      }
    });
    if (typeof value === "undefined") {
      value = this.raw(node2, null, "beforeRule");
    } else if (value) {
      value = value.replace(/\S/g, "");
    }
    return value;
  }
  rawBeforeOpen(root2) {
    let value;
    root2.walk((i) => {
      if (i.type !== "decl") {
        value = i.raws.between;
        if (typeof value !== "undefined") return false;
      }
    });
    return value;
  }
  rawBeforeRule(root2) {
    let value;
    root2.walk((i) => {
      if (i.nodes && (i.parent !== root2 || root2.first !== i)) {
        if (typeof i.raws.before !== "undefined") {
          value = i.raws.before;
          if (value.includes("\n")) {
            value = value.replace(/[^\n]+$/, "");
          }
          return false;
        }
      }
    });
    if (value) value = value.replace(/\S/g, "");
    return value;
  }
  rawColon(root2) {
    let value;
    root2.walkDecls((i) => {
      if (typeof i.raws.between !== "undefined") {
        value = i.raws.between.replace(/[^\s:]/g, "");
        return false;
      }
    });
    return value;
  }
  rawEmptyBody(root2) {
    let value;
    root2.walk((i) => {
      if (i.nodes && i.nodes.length === 0) {
        value = i.raws.after;
        if (typeof value !== "undefined") return false;
      }
    });
    return value;
  }
  rawIndent(root2) {
    if (root2.raws.indent) return root2.raws.indent;
    let value;
    root2.walk((i) => {
      let p = i.parent;
      if (p && p !== root2 && p.parent && p.parent === root2) {
        if (typeof i.raws.before !== "undefined") {
          let parts = i.raws.before.split("\n");
          value = parts[parts.length - 1];
          value = value.replace(/\S/g, "");
          return false;
        }
      }
    });
    return value;
  }
  rawSemicolon(root2) {
    let value;
    root2.walk((i) => {
      if (i.nodes && i.nodes.length && i.last.type === "decl") {
        value = i.raws.semicolon;
        if (typeof value !== "undefined") return false;
      }
    });
    return value;
  }
  rawValue(node2, prop) {
    let value = node2[prop];
    let raw = node2.raws[prop];
    if (raw && raw.value === value) {
      return raw.raw;
    }
    return value;
  }
  root(node2) {
    let inDocument = node2.parent && node2.parent.type === "document";
    if (!inDocument && node2.source && node2.source.input.hasBOM) {
      this.builder("\uFEFF", node2, "start");
    }
    this.body(node2);
    if (node2.raws.after) {
      this.builder(node2.raws.after);
    }
  }
  rule(node2) {
    this.block(node2, this.rawValue(node2, "selector"));
    if (node2.raws.ownSemicolon) {
      this.builder(node2.raws.ownSemicolon, node2, "end");
    }
  }
  stringify(node2, semicolon) {
    if (!this[node2.type]) {
      throw new Error(
        "Unknown AST node type " + node2.type + ". Maybe you need to change PostCSS stringifier."
      );
    }
    this[node2.type](node2, semicolon);
  }
};
var stringifier = Stringifier$2;
Stringifier$2.default = Stringifier$2;
let Stringifier$1 = stringifier;
const STYLE_TAG = /(<)(\/?style\b)/gi;
const COMMENT_OPEN = /(<)(!--)/g;
function escapeHTMLInCSS(str) {
  if (!str.includes("<")) return str;
  return str.replace(STYLE_TAG, "\\3c $2").replace(COMMENT_OPEN, "\\3c $2");
}
function cutEscaped(chunks, css, escaped) {
  let parts = [];
  let at = 0;
  let into = 0;
  for (let i = 0; i < chunks.length; i += 3) {
    let from = into;
    let end = at + chunks[i].length;
    while (at < end) {
      if (css[at] === escaped[into]) {
        at += 1;
        into += 1;
      } else {
        at += 1;
        into += 4;
      }
    }
    parts.push(escaped.slice(from, into));
  }
  return parts;
}
class SafeStringifier extends Stringifier$1 {
  escapeHTML(print) {
    let builder = this.builder;
    let chunks, css;
    this.builder = (str, child, type) => {
      if (chunks) {
        css += str;
        chunks.push(str, child, type);
      } else if (str.includes("<")) {
        css = str;
        chunks = [str, child, type];
      } else {
        builder(str, child, type);
      }
    };
    print();
    this.builder = builder;
    if (!chunks) return;
    let escaped = escapeHTMLInCSS(css);
    if (escaped === css) {
      for (let i = 0; i < chunks.length; i += 3) {
        builder(chunks[i], chunks[i + 1], chunks[i + 2]);
      }
    } else {
      let parts = cutEscaped(chunks, css, escaped);
      for (let i = 0; i < chunks.length; i += 3) {
        builder(parts[i / 3], chunks[i + 1], chunks[i + 2]);
      }
    }
  }
  root(node2) {
    if (node2.parent && node2.parent.type === "document") {
      this.escapeHTML(() => this.body(node2));
      if (node2.raws.after) this.builder(node2.raws.after);
    } else {
      this.escapeHTML(() => super.root(node2));
    }
  }
}
function stringify$4(node2, builder) {
  let str = new SafeStringifier(builder);
  if (node2.type === "root" || node2.type === "document") {
    str.stringify(node2);
  } else {
    str.escapeHTML(() => str.stringify(node2));
  }
}
var stringify_1 = stringify$4;
stringify$4.default = stringify$4;
var symbols = {};
symbols.isClean = Symbol("isClean");
symbols.my = Symbol("my");
let CssSyntaxError$2 = cssSyntaxError;
let Stringifier2 = stringifier;
let stringify$3 = stringify_1;
let { isClean: isClean$2, my: my$3 } = symbols;
function cloneNode(obj, parent) {
  let cloned = new obj.constructor();
  let stack = [[obj, cloned, parent]];
  while (stack.length > 0) {
    let [source, target, targetParent] = stack.pop();
    for (let i in source) {
      if (!Object.prototype.hasOwnProperty.call(source, i)) {
        continue;
      }
      if (i === "proxyCache") continue;
      let value = source[i];
      let type = typeof value;
      if (i === "parent" && type === "object") {
        if (targetParent) target[i] = targetParent;
      } else if (i === "source") {
        target[i] = value;
      } else if (Array.isArray(value)) {
        let children = [];
        target[i] = children;
        for (let j of value) {
          let childClone = new j.constructor();
          children.push(childClone);
          stack.push([j, childClone, target]);
        }
      } else {
        if (type === "object" && value !== null) {
          let valueClone = new value.constructor();
          stack.push([value, valueClone, void 0]);
          value = valueClone;
        }
        target[i] = value;
      }
    }
  }
  return cloned;
}
function sourceOffset(inputCSS, position) {
  if (position && typeof position.offset !== "undefined") {
    return position.offset;
  }
  let column = 1;
  let line = 1;
  let offset = 0;
  for (let i = 0; i < inputCSS.length; i++) {
    if (line === position.line && column === position.column) {
      offset = i;
      break;
    }
    if (inputCSS[i] === "\n") {
      column = 1;
      line += 1;
    } else {
      column += 1;
    }
  }
  return offset;
}
let Node$5 = class Node2 {
  get proxyOf() {
    return this;
  }
  constructor(defaults = {}) {
    this.raws = {};
    this[isClean$2] = false;
    this[my$3] = true;
    for (let name of Object.keys(defaults)) {
      if (name === "__proto__") continue;
      if (name === "nodes") {
        this.nodes = [];
        for (let node2 of defaults[name]) {
          if (typeof node2.clone === "function" && node2.parent) {
            this.append(node2.clone());
          } else {
            this.append(node2);
          }
        }
      } else {
        this[name] = defaults[name];
      }
    }
  }
  addToError(error) {
    error.postcssNode = this;
    if (error.stack && this.source && /\n\s{4}at /.test(error.stack)) {
      let s = this.source;
      error.stack = error.stack.replace(
        /\n\s{4}at /,
        `$&${s.input.from}:${s.start.line}:${s.start.column}$&`
      );
    }
    return error;
  }
  after(add) {
    this.parent.insertAfter(this, add);
    return this;
  }
  assign(overrides = {}) {
    for (let name in overrides) {
      this[name] = overrides[name];
    }
    return this;
  }
  before(add) {
    this.parent.insertBefore(this, add);
    return this;
  }
  cleanRaws(keepBetween) {
    delete this.raws.before;
    delete this.raws.after;
    if (!keepBetween) delete this.raws.between;
  }
  clone(overrides = {}) {
    let cloned = cloneNode(this);
    for (let name in overrides) {
      cloned[name] = overrides[name];
    }
    return cloned;
  }
  cloneAfter(overrides = {}) {
    let cloned = this.clone(overrides);
    this.parent.insertAfter(this, cloned);
    return cloned;
  }
  cloneBefore(overrides = {}) {
    let cloned = this.clone(overrides);
    this.parent.insertBefore(this, cloned);
    return cloned;
  }
  error(message, opts = {}) {
    if (this.source) {
      let { end, start } = this.rangeBy(opts);
      return this.source.input.error(
        message,
        { column: start.column, line: start.line },
        { column: end.column, line: end.line },
        opts
      );
    }
    return new CssSyntaxError$2(message);
  }
  getProxyProcessor() {
    return {
      get(node2, prop) {
        if (prop === "proxyOf") {
          return node2;
        } else if (prop === "root") {
          return () => node2.root().toProxy();
        } else {
          return node2[prop];
        }
      },
      set(node2, prop, value) {
        if (node2[prop] === value) return true;
        node2[prop] = value;
        if (prop === "prop" || prop === "value" || prop === "name" || prop === "params" || prop === "important" || /* c8 ignore next */
        prop === "text") {
          node2.markDirty();
        }
        return true;
      }
    };
  }
  /* c8 ignore next 3 */
  markClean() {
    this[isClean$2] = true;
  }
  markDirty() {
    if (this[isClean$2]) {
      this[isClean$2] = false;
      let next = this;
      while (next = next.parent) {
        next[isClean$2] = false;
      }
    }
  }
  next() {
    if (!this.parent) return void 0;
    let index = this.parent.index(this);
    return this.parent.nodes[index + 1];
  }
  positionBy(opts = {}) {
    let inputString = "document" in this.source.input ? this.source.input.document : this.source.input.css;
    let pos = {
      column: this.source.start.column,
      line: this.source.start.line,
      offset: sourceOffset(inputString, this.source.start)
    };
    if (opts.index) {
      pos = this.positionInside(opts.index);
    } else if (opts.word) {
      let stringRepresentation = inputString.slice(
        sourceOffset(inputString, this.source.start),
        this.rangeBy().end.offset
      );
      let index = stringRepresentation.indexOf(opts.word);
      if (index !== -1) pos = this.positionInside(index);
    }
    return pos;
  }
  positionInside(index) {
    let column = this.source.start.column;
    let line = this.source.start.line;
    let inputString = "document" in this.source.input ? this.source.input.document : this.source.input.css;
    let offset = sourceOffset(inputString, this.source.start);
    let end = offset + index;
    for (let i = offset; i < end; i++) {
      if (inputString[i] === "\n") {
        column = 1;
        line += 1;
      } else {
        column += 1;
      }
    }
    return { column, line, offset: end };
  }
  prev() {
    if (!this.parent) return void 0;
    let index = this.parent.index(this);
    return this.parent.nodes[index - 1];
  }
  rangeBy(opts = {}) {
    let inputString = "document" in this.source.input ? this.source.input.document : this.source.input.css;
    let start = {
      column: this.source.start.column,
      line: this.source.start.line,
      offset: sourceOffset(inputString, this.source.start)
    };
    let end = this.source.end ? {
      column: this.source.end.column + 1,
      line: this.source.end.line,
      offset: typeof this.source.end.offset === "number" ? (
        // `source.end.offset` is exclusive, so we don't need to add 1
        this.source.end.offset
      ) : (
        // Since line/column in this.source.end is inclusive,
        // the `sourceOffset(... , this.source.end)` returns an inclusive offset.
        // So, we add 1 to convert it to exclusive.
        sourceOffset(inputString, this.source.end) + 1
      )
    } : {
      column: start.column + 1,
      line: start.line,
      offset: start.offset + 1
    };
    if (opts.word) {
      let stringRepresentation = inputString.slice(
        sourceOffset(inputString, this.source.start),
        end.offset
      );
      let index = stringRepresentation.indexOf(opts.word);
      if (index !== -1) {
        start = this.positionInside(index);
        end = this.positionInside(index + opts.word.length);
      }
    } else {
      if (opts.start) {
        start = {
          column: opts.start.column,
          line: opts.start.line,
          offset: sourceOffset(inputString, opts.start)
        };
      } else if (typeof opts.index === "number") {
        start = this.positionInside(opts.index);
      }
      if (opts.end) {
        end = {
          column: opts.end.column,
          line: opts.end.line,
          offset: sourceOffset(inputString, opts.end)
        };
      } else if (typeof opts.endIndex === "number") {
        end = this.positionInside(opts.endIndex);
      } else if (typeof opts.index === "number") {
        end = this.positionInside(opts.index + 1);
      }
    }
    if (end.line < start.line || end.line === start.line && end.column <= start.column) {
      end = {
        column: start.column + 1,
        line: start.line,
        offset: start.offset + 1
      };
    }
    return { end, start };
  }
  raw(prop, defaultType) {
    let str = new Stringifier2();
    return str.raw(this, prop, defaultType);
  }
  remove() {
    if (this.parent) {
      this.parent.removeChild(this);
    }
    this.parent = void 0;
    return this;
  }
  replaceWith(...nodes) {
    if (this.parent) {
      let bookmark = this;
      let foundSelf = false;
      for (let node2 of nodes) {
        if (node2 === this) {
          foundSelf = true;
        } else if (foundSelf) {
          this.parent.insertAfter(bookmark, node2);
          bookmark = node2;
        } else {
          this.parent.insertBefore(bookmark, node2);
        }
      }
      if (!foundSelf) {
        this.remove();
      }
    }
    return this;
  }
  root() {
    let result2 = this;
    while (result2.parent && result2.parent.type !== "document") {
      result2 = result2.parent;
    }
    return result2;
  }
  toJSON(_, inputs) {
    let emitInputs = inputs == null;
    inputs = inputs || /* @__PURE__ */ new Map();
    let holderOfRoot = [];
    let queue = [[this, holderOfRoot, 0]];
    for (let step = 0; step < queue.length; step++) {
      let [node2, holder, key] = queue[step];
      let fixed2 = {};
      holder[key] = fixed2;
      for (let name in node2) {
        if (!Object.prototype.hasOwnProperty.call(node2, name)) {
          continue;
        }
        if (name === "parent" || name === "proxyCache") continue;
        let value = node2[name];
        if (Array.isArray(value)) {
          let fixedArray = [];
          fixed2[name] = fixedArray;
          for (let i = 0; i < value.length; i++) {
            let item = value[i];
            if (typeof item === "object" && item.toJSON) {
              if (item.toJSON === Node2.prototype.toJSON) {
                queue.push([item, fixedArray, i]);
              } else {
                fixedArray[i] = item.toJSON(null, inputs);
              }
            } else {
              fixedArray[i] = item;
            }
          }
        } else if (typeof value === "object" && value.toJSON) {
          if (value.toJSON === Node2.prototype.toJSON) {
            queue.push([value, fixed2, name]);
          } else {
            fixed2[name] = value.toJSON(null, inputs);
          }
        } else if (name === "source") {
          if (value == null) continue;
          let inputId = inputs.get(value.input);
          if (inputId == null) {
            inputId = inputs.size;
            inputs.set(value.input, inputId);
          }
          fixed2[name] = {
            end: value.end,
            inputId,
            start: value.start
          };
        } else {
          fixed2[name] = value;
        }
      }
    }
    let fixed = holderOfRoot[0];
    if (emitInputs) {
      fixed.inputs = [...inputs.keys()].map((input2) => input2.toJSON());
    }
    return fixed;
  }
  toProxy() {
    if (!this.proxyCache) {
      this.proxyCache = new Proxy(this, this.getProxyProcessor());
    }
    return this.proxyCache;
  }
  toString(stringifier2 = stringify$3) {
    if (stringifier2.stringify) stringifier2 = stringifier2.stringify;
    let result2 = "";
    stringifier2(this, (i) => {
      result2 += i;
    });
    return result2;
  }
  warn(result2, text, opts = {}) {
    let data = { node: this };
    for (let i in opts) data[i] = opts[i];
    return result2.warn(text, data);
  }
};
var node = Node$5;
Node$5.default = Node$5;
let Node$4 = node;
let Comment$4 = class Comment extends Node$4 {
  constructor(defaults) {
    super(defaults);
    this.type = "comment";
  }
};
var comment = Comment$4;
Comment$4.default = Comment$4;
let Node$3 = node;
let Declaration$4 = class Declaration extends Node$3 {
  get variable() {
    return this.prop.startsWith("--") || this.prop[0] === "$";
  }
  constructor(defaults) {
    if (defaults && typeof defaults.value !== "undefined" && typeof defaults.value !== "string") {
      defaults = { ...defaults, value: String(defaults.value) };
    }
    super(defaults);
    this.type = "decl";
  }
};
var declaration = Declaration$4;
Declaration$4.default = Declaration$4;
let Comment$3 = comment;
let Declaration$3 = declaration;
let Node$2 = node;
let { isClean: isClean$1, my: my$2 } = symbols;
let AtRule$4, parse$5, Root$6, Rule$4;
function cleanSource(nodes) {
  let stack = nodes.slice();
  while (stack.length > 0) {
    let node2 = stack.pop();
    delete node2.source;
    if (node2.nodes) {
      node2.nodes = node2.nodes.slice();
      for (let i of node2.nodes) stack.push(i);
    }
  }
  return nodes.slice();
}
function markTreeDirty(node2) {
  let stack = [node2];
  while (stack.length > 0) {
    let next = stack.pop();
    next[isClean$1] = false;
    if (next.proxyOf.nodes) {
      for (let i of next.proxyOf.nodes) stack.push(i);
    }
  }
}
let Container$8 = class Container extends Node$2 {
  get first() {
    if (!this.proxyOf.nodes) return void 0;
    return this.proxyOf.nodes[0];
  }
  get last() {
    if (!this.proxyOf.nodes) return void 0;
    return this.proxyOf.nodes[this.proxyOf.nodes.length - 1];
  }
  append(...children) {
    for (let child of children) {
      let nodes = this.normalize(child, this.last);
      for (let node2 of nodes) this.proxyOf.nodes.push(node2);
    }
    this.markDirty();
    return this;
  }
  cleanRaws(keepBetween) {
    let stack = [this];
    while (stack.length > 0) {
      let node2 = stack.pop();
      if (node2 !== this && node2.cleanRaws !== Container.prototype.cleanRaws) {
        node2.cleanRaws(keepBetween);
        continue;
      }
      Node$2.prototype.cleanRaws.call(node2, keepBetween);
      if (node2.nodes) {
        for (let child of node2.nodes) stack.push(child);
      }
    }
  }
  each(callback) {
    if (!this.proxyOf.nodes) return void 0;
    let iterator = this.getIterator();
    let index, result2;
    while (this.indexes[iterator] < this.proxyOf.nodes.length) {
      index = this.indexes[iterator];
      result2 = callback(this.proxyOf.nodes[index], index);
      if (result2 === false) break;
      this.indexes[iterator] += 1;
    }
    delete this.indexes[iterator];
    return result2;
  }
  every(condition) {
    return this.nodes.every(condition);
  }
  getIterator() {
    if (!this.lastEach) this.lastEach = 0;
    if (!this.indexes) this.indexes = {};
    this.lastEach += 1;
    let iterator = this.lastEach;
    this.indexes[iterator] = 0;
    return iterator;
  }
  getProxyProcessor() {
    return {
      get(node2, prop) {
        if (prop === "proxyOf") {
          return node2;
        } else if (!node2[prop]) {
          return node2[prop];
        } else if (prop === "each" || typeof prop === "string" && prop.startsWith("walk")) {
          return (...args) => {
            return node2[prop](
              ...args.map((i) => {
                if (typeof i === "function") {
                  return (child, index) => i(child.toProxy(), index);
                } else {
                  return i;
                }
              })
            );
          };
        } else if (prop === "every" || prop === "some") {
          return (cb) => {
            return node2[prop](
              (child, ...other) => cb(child.toProxy(), ...other)
            );
          };
        } else if (prop === "root") {
          return () => node2.root().toProxy();
        } else if (prop === "nodes") {
          return node2.nodes.map((i) => i.toProxy());
        } else if (prop === "first" || prop === "last") {
          return node2[prop].toProxy();
        } else {
          return node2[prop];
        }
      },
      set(node2, prop, value) {
        if (node2[prop] === value) return true;
        node2[prop] = value;
        if (prop === "name" || prop === "params" || prop === "selector") {
          node2.markDirty();
        }
        return true;
      }
    };
  }
  index(child) {
    if (typeof child === "number") return child;
    if (child.proxyOf) child = child.proxyOf;
    return this.proxyOf.nodes.indexOf(child);
  }
  insertAfter(exist, add) {
    let existIndex = this.index(exist);
    let nodes = this.normalize(add, this.proxyOf.nodes[existIndex]).reverse();
    existIndex = this.index(exist);
    for (let node2 of nodes) this.proxyOf.nodes.splice(existIndex + 1, 0, node2);
    let index;
    for (let id in this.indexes) {
      index = this.indexes[id];
      if (existIndex < index) {
        this.indexes[id] = index + nodes.length;
      }
    }
    this.markDirty();
    return this;
  }
  insertBefore(exist, add) {
    let existIndex = this.index(exist);
    let type = existIndex === 0 ? "prepend" : false;
    let nodes = this.normalize(
      add,
      this.proxyOf.nodes[existIndex],
      type
    ).reverse();
    existIndex = this.index(exist);
    for (let node2 of nodes) this.proxyOf.nodes.splice(existIndex, 0, node2);
    let index;
    for (let id in this.indexes) {
      index = this.indexes[id];
      if (existIndex <= index) {
        this.indexes[id] = index + nodes.length;
      }
    }
    this.markDirty();
    return this;
  }
  normalize(nodes, sample) {
    if (typeof nodes === "string") {
      nodes = cleanSource(parse$5(nodes).nodes);
    } else if (typeof nodes === "undefined") {
      nodes = [];
    } else if (Array.isArray(nodes)) {
      nodes = nodes.slice(0);
      for (let i of nodes) {
        if (i.parent) i.parent.removeChild(i, "ignore");
      }
    } else if (nodes.type === "root" && this.type !== "document") {
      nodes = nodes.nodes.slice(0);
      for (let i of nodes) {
        if (i.parent) i.parent.removeChild(i, "ignore");
      }
    } else if (nodes.type) {
      nodes = [nodes];
    } else if (nodes.prop) {
      if (typeof nodes.value === "undefined") {
        throw new Error("Value field is missed in node creation");
      } else if (typeof nodes.value !== "string") {
        nodes.value = String(nodes.value);
      }
      nodes = [new Declaration$3(nodes)];
    } else if (nodes.selector || nodes.selectors) {
      nodes = [new Rule$4(nodes)];
    } else if (nodes.name) {
      nodes = [new AtRule$4(nodes)];
    } else if (nodes.text) {
      nodes = [new Comment$3(nodes)];
    } else {
      throw new Error("Unknown node type in node creation");
    }
    let processed = nodes.map((i) => {
      if (!i[my$2]) Container.rebuild(i);
      i = i.proxyOf;
      if (i.parent) i.parent.removeChild(i);
      if (i[isClean$1]) markTreeDirty(i);
      if (!i.raws) i.raws = {};
      if (typeof i.raws.before === "undefined") {
        if (sample && typeof sample.raws.before !== "undefined") {
          i.raws.before = sample.raws.before.replace(/\S/g, "");
        }
      }
      i.parent = this.proxyOf;
      return i;
    });
    return processed;
  }
  prepend(...children) {
    children = children.reverse();
    for (let child of children) {
      let nodes = this.normalize(child, this.first, "prepend").reverse();
      for (let node2 of nodes) this.proxyOf.nodes.unshift(node2);
      for (let id in this.indexes) {
        this.indexes[id] = this.indexes[id] + nodes.length;
      }
    }
    this.markDirty();
    return this;
  }
  push(child) {
    child.parent = this;
    this.proxyOf.nodes.push(child);
    return this;
  }
  removeAll() {
    for (let node2 of this.proxyOf.nodes) node2.parent = void 0;
    this.proxyOf.nodes = [];
    this.markDirty();
    return this;
  }
  removeChild(child) {
    child = this.index(child);
    this.proxyOf.nodes[child].parent = void 0;
    this.proxyOf.nodes.splice(child, 1);
    let index;
    for (let id in this.indexes) {
      index = this.indexes[id];
      if (index >= child) {
        this.indexes[id] = index - 1;
      }
    }
    this.markDirty();
    return this;
  }
  replaceValues(pattern, opts, callback) {
    if (!callback) {
      callback = opts;
      opts = {};
    }
    this.walkDecls((decl) => {
      if (opts.props && !opts.props.includes(decl.prop)) return;
      if (opts.fast && !decl.value.includes(opts.fast)) return;
      decl.value = decl.value.replace(pattern, callback);
    });
    this.markDirty();
    return this;
  }
  some(condition) {
    return this.nodes.some(condition);
  }
  walk(callback) {
    if (!this.proxyOf.nodes) return void 0;
    let stack = [{ iterator: this.getIterator(), node: this.proxyOf }];
    while (stack.length > 0) {
      let { iterator, node: node2 } = stack[stack.length - 1];
      let index = node2.indexes[iterator];
      if (index >= node2.proxyOf.nodes.length) {
        delete node2.indexes[iterator];
        stack.pop();
        let parent = stack[stack.length - 1];
        if (parent) parent.node.indexes[parent.iterator] += 1;
        continue;
      }
      let child = node2.proxyOf.nodes[index];
      let result2;
      try {
        result2 = callback(child, index);
      } catch (e) {
        throw child.addToError(e);
      }
      if (result2 === false) {
        for (let opened of stack) {
          delete opened.node.indexes[opened.iterator];
        }
        return false;
      }
      if (child.walk && child.proxyOf.nodes) {
        stack.push({ iterator: child.getIterator(), node: child });
      } else {
        node2.indexes[iterator] += 1;
      }
    }
    return void 0;
  }
  walkAtRules(name, callback) {
    if (!callback) {
      callback = name;
      return this.walk((child, i) => {
        if (child.type === "atrule") {
          return callback(child, i);
        }
      });
    }
    if (name instanceof RegExp) {
      return this.walk((child, i) => {
        if (child.type === "atrule" && name.test(child.name)) {
          return callback(child, i);
        }
      });
    }
    return this.walk((child, i) => {
      if (child.type === "atrule" && child.name === name) {
        return callback(child, i);
      }
    });
  }
  walkComments(callback) {
    return this.walk((child, i) => {
      if (child.type === "comment") {
        return callback(child, i);
      }
    });
  }
  walkDecls(prop, callback) {
    if (!callback) {
      callback = prop;
      return this.walk((child, i) => {
        if (child.type === "decl") {
          return callback(child, i);
        }
      });
    }
    if (prop instanceof RegExp) {
      return this.walk((child, i) => {
        if (child.type === "decl" && prop.test(child.prop)) {
          return callback(child, i);
        }
      });
    }
    return this.walk((child, i) => {
      if (child.type === "decl" && child.prop === prop) {
        return callback(child, i);
      }
    });
  }
  walkRules(selector, callback) {
    if (!callback) {
      callback = selector;
      return this.walk((child, i) => {
        if (child.type === "rule") {
          return callback(child, i);
        }
      });
    }
    if (selector instanceof RegExp) {
      return this.walk((child, i) => {
        if (child.type === "rule" && selector.test(child.selector)) {
          return callback(child, i);
        }
      });
    }
    return this.walk((child, i) => {
      if (child.type === "rule" && child.selector === selector) {
        return callback(child, i);
      }
    });
  }
};
Container$8.registerParse = (dependant) => {
  parse$5 = dependant;
};
Container$8.registerRule = (dependant) => {
  Rule$4 = dependant;
};
Container$8.registerAtRule = (dependant) => {
  AtRule$4 = dependant;
};
Container$8.registerRoot = (dependant) => {
  Root$6 = dependant;
};
var container = Container$8;
Container$8.default = Container$8;
Container$8.rebuild = (node2) => {
  let stack = [node2];
  while (stack.length > 0) {
    let next = stack.pop();
    if (next.type === "atrule") {
      Object.setPrototypeOf(next, AtRule$4.prototype);
    } else if (next.type === "rule") {
      Object.setPrototypeOf(next, Rule$4.prototype);
    } else if (next.type === "decl") {
      Object.setPrototypeOf(next, Declaration$3.prototype);
    } else if (next.type === "comment") {
      Object.setPrototypeOf(next, Comment$3.prototype);
    } else if (next.type === "root") {
      Object.setPrototypeOf(next, Root$6.prototype);
    }
    next[my$2] = true;
    if (next.nodes) {
      for (let child of next.nodes) stack.push(child);
    }
  }
};
let Container$7 = container;
let AtRule$3 = class AtRule extends Container$7 {
  constructor(defaults) {
    super(defaults);
    this.type = "atrule";
  }
  append(...children) {
    if (!this.proxyOf.nodes) this.nodes = [];
    return super.append(...children);
  }
  prepend(...children) {
    if (!this.proxyOf.nodes) this.nodes = [];
    return super.prepend(...children);
  }
};
var atRule = AtRule$3;
AtRule$3.default = AtRule$3;
Container$7.registerAtRule(AtRule$3);
let Container$6 = container;
let LazyResult$4, Processor$3;
let Document$3 = class Document extends Container$6 {
  constructor(defaults) {
    super({ type: "document", ...defaults });
    if (!this.nodes) {
      this.nodes = [];
    }
  }
  toResult(opts = {}) {
    let lazy = new LazyResult$4(new Processor$3(), this, opts);
    return lazy.stringify();
  }
};
Document$3.registerLazyResult = (dependant) => {
  LazyResult$4 = dependant;
};
Document$3.registerProcessor = (dependant) => {
  Processor$3 = dependant;
};
var document$1 = Document$3;
Document$3.default = Document$3;
let urlAlphabet = "useandom-26T198340PX75pxJACKVERYMINDBUSHWOLF_GQZbfghjklqvwyzrict";
let nanoid$1 = (size = 21) => {
  let id = "";
  let i = size | 0;
  while (i-- > 0) {
    id += urlAlphabet[Math.random() * 64 | 0];
  }
  return id;
};
var nonSecure = { nanoid: nanoid$1 };
let { existsSync, readFileSync, realpathSync } = require$$2;
let { dirname: dirname$1, isAbsolute: isAbsolute$1, join, relative: relative$1, sep: sep$1 } = require$$2;
let { SourceMapConsumer: SourceMapConsumer$2, SourceMapGenerator: SourceMapGenerator$2 } = require$$2;
function realPath(path) {
  try {
    return realpathSync(path);
  } catch {
    return path;
  }
}
function fromBase64(str) {
  if (Buffer) {
    return Buffer.from(str, "base64").toString();
  } else {
    return window.atob(str);
  }
}
let PreviousMap$2 = class PreviousMap {
  constructor(css, opts) {
    if (opts.map === false) return;
    if (opts.unsafeMap) this.unsafeMap = true;
    this.loadAnnotation(css);
    this.inline = this.startWith(this.annotation, "data:");
    let prev = opts.map ? opts.map.prev : void 0;
    let text = this.loadMap(opts.from, prev);
    if (!this.mapFile && opts.from) {
      this.mapFile = opts.from;
    }
    if (this.mapFile) this.root = dirname$1(this.mapFile);
    if (text) this.text = text;
  }
  consumer() {
    if (!this.consumerCache) {
      this.consumerCache = new SourceMapConsumer$2(this.json || this.text);
    }
    return this.consumerCache;
  }
  decodeInline(text) {
    let baseCharsetUri = /^data:application\/json;charset=utf-?8;base64,/;
    let baseUri = /^data:application\/json;base64,/;
    let charsetUri = /^data:application\/json;charset=utf-?8,/;
    let uri = /^data:application\/json,/;
    let uriMatch = text.match(charsetUri) || text.match(uri);
    if (uriMatch) {
      return decodeURIComponent(text.substr(uriMatch[0].length));
    }
    let baseUriMatch = text.match(baseCharsetUri) || text.match(baseUri);
    if (baseUriMatch) {
      return fromBase64(text.substr(baseUriMatch[0].length));
    }
    let encoding = text.slice("data:application/json;".length);
    encoding = encoding.slice(0, encoding.indexOf(","));
    throw new Error("Unsupported source map encoding " + encoding);
  }
  getAnnotationURL(sourceMapString) {
    return sourceMapString.replace(/^\/\*\s*# sourceMappingURL=/, "").trim();
  }
  isMap(map) {
    if (typeof map !== "object") return false;
    return typeof map.mappings === "string" || typeof map._mappings === "string" || Array.isArray(map.sections);
  }
  loadAnnotation(css) {
    let comments = css.match(/\/\*\s*# sourceMappingURL=/g);
    if (!comments) return;
    let start = css.lastIndexOf(comments.pop());
    let end = css.indexOf("*/", start);
    if (start > -1 && end > -1) {
      this.annotation = this.getAnnotationURL(css.substring(start, end));
    }
  }
  loadFile(path, cssFile, trusted) {
    if (!trusted && !this.unsafeMap) {
      if (!/\.map$/i.test(path)) return void 0;
      if (!cssFile) return void 0;
      let rel = relative$1(realPath(dirname$1(cssFile)), realPath(path));
      if (rel === ".." || rel.startsWith(".." + sep$1) || isAbsolute$1(rel)) {
        return void 0;
      }
    }
    this.root = dirname$1(path);
    if (existsSync(path)) {
      this.mapFile = path;
      return readFileSync(path, "utf-8").toString().trim();
    }
  }
  loadMap(file, prev) {
    if (prev === false) return false;
    if (prev) {
      if (typeof prev === "string") {
        return prev;
      } else if (typeof prev === "function") {
        let prevPath = prev(file);
        if (prevPath) {
          let map = this.loadFile(prevPath, file, true);
          if (!map) {
            throw new Error(
              "Unable to load previous source map: " + prevPath.toString()
            );
          }
          return map;
        }
      } else if (prev instanceof SourceMapConsumer$2) {
        return SourceMapGenerator$2.fromSourceMap(prev).toString();
      } else if (prev instanceof SourceMapGenerator$2) {
        return prev.toString();
      } else if (this.isMap(prev)) {
        return JSON.stringify(prev);
      } else {
        throw new Error(
          "Unsupported previous source map format: " + prev.toString()
        );
      }
    } else if (this.inline) {
      return this.decodeInline(this.annotation);
    } else if (this.annotation) {
      let map = this.annotation;
      if (file) map = join(dirname$1(file), map);
      let unknown = this.loadFile(map, file, false);
      if (unknown) {
        try {
          this.json = JSON.parse(unknown.replace(/^\)]}'[^\n]*\n/, ""));
        } catch {
          return void 0;
        }
      }
      return unknown;
    }
  }
  startWith(string, start) {
    if (!string) return false;
    return string.substr(0, start.length) === start;
  }
  withContent() {
    return !!(this.consumer().sourcesContent && this.consumer().sourcesContent.length > 0);
  }
};
var previousMap = PreviousMap$2;
PreviousMap$2.default = PreviousMap$2;
let { nanoid } = nonSecure;
let { isAbsolute, resolve: resolve$1 } = require$$2;
let { SourceMapConsumer: SourceMapConsumer$1, SourceMapGenerator: SourceMapGenerator$1 } = require$$2;
let { fileURLToPath, pathToFileURL: pathToFileURL$1 } = require$$2;
let CssSyntaxError$1 = cssSyntaxError;
let PreviousMap$1 = previousMap;
let terminalHighlight = require$$2;
let lineToIndexCache = Symbol("lineToIndexCache");
let sourceMapAvailable$1 = Boolean(SourceMapConsumer$1 && SourceMapGenerator$1);
let pathAvailable$1 = Boolean(resolve$1 && isAbsolute);
function getLineToIndex(input2) {
  if (input2[lineToIndexCache]) return input2[lineToIndexCache];
  let lines = input2.css.split("\n");
  let lineToIndex = new Array(lines.length);
  let prevIndex = 0;
  for (let i = 0, l = lines.length; i < l; i++) {
    lineToIndex[i] = prevIndex;
    prevIndex += lines[i].length + 1;
  }
  input2[lineToIndexCache] = lineToIndex;
  return lineToIndex;
}
let Input$4 = class Input {
  get from() {
    return this.file || this.id;
  }
  constructor(css, opts = {}) {
    if (css === null || typeof css === "undefined" || typeof css === "object" && !css.toString) {
      throw new Error(`PostCSS received ${css} instead of CSS string`);
    }
    this.css = css.toString();
    if (this.css[0] === "\uFEFF" || this.css[0] === "￾") {
      this.hasBOM = true;
      this.css = this.css.slice(1);
    } else {
      this.hasBOM = false;
    }
    this.document = this.css;
    if (opts.document) this.document = opts.document.toString();
    if (opts.from) {
      if (!pathAvailable$1 || /^\w+:\/\//.test(opts.from) || isAbsolute(opts.from)) {
        this.file = opts.from;
      } else {
        this.file = resolve$1(opts.from);
      }
    }
    if (pathAvailable$1 && sourceMapAvailable$1) {
      let map = new PreviousMap$1(this.css, opts);
      if (map.text) {
        this.map = map;
        let file = map.consumer().file;
        if (!this.file && file) this.file = this.mapResolve(file);
      }
    }
    if (!this.file) {
      this.id = "<input css " + nanoid(6) + ">";
    }
    if (this.map) this.map.file = this.from;
  }
  error(message, line, column, opts = {}) {
    let endColumn, endLine, endOffset, offset, result2;
    if (line && typeof line === "object") {
      let start = line;
      let end = column;
      if (typeof start.offset === "number") {
        offset = start.offset;
        let pos = this.fromOffset(offset);
        line = pos.line;
        column = pos.col;
      } else {
        line = start.line;
        column = start.column;
        offset = this.fromLineAndColumn(line, column);
      }
      if (typeof end.offset === "number") {
        endOffset = end.offset;
        let pos = this.fromOffset(endOffset);
        endLine = pos.line;
        endColumn = pos.col;
      } else {
        endLine = end.line;
        endColumn = end.column;
        endOffset = this.fromLineAndColumn(end.line, end.column);
      }
    } else if (!column) {
      offset = line;
      let pos = this.fromOffset(offset);
      line = pos.line;
      column = pos.col;
    } else {
      offset = this.fromLineAndColumn(line, column);
    }
    let origin = this.origin(line, column, endLine, endColumn);
    if (origin) {
      result2 = new CssSyntaxError$1(
        message,
        origin.endLine === void 0 ? origin.line : { column: origin.column, line: origin.line },
        origin.endLine === void 0 ? origin.column : { column: origin.endColumn, line: origin.endLine },
        origin.source,
        origin.file,
        opts.plugin
      );
    } else {
      result2 = new CssSyntaxError$1(
        message,
        endLine === void 0 ? line : { column, line },
        endLine === void 0 ? column : { column: endColumn, line: endLine },
        this.css,
        this.file,
        opts.plugin
      );
    }
    result2.input = {
      column,
      endColumn,
      endLine,
      endOffset,
      line,
      offset,
      source: this.css
    };
    if (this.file) {
      if (pathToFileURL$1) {
        result2.input.url = pathToFileURL$1(this.file).toString();
      }
      result2.input.file = this.file;
    }
    return result2;
  }
  fromLineAndColumn(line, column) {
    let lineToIndex = getLineToIndex(this);
    let index = lineToIndex[line - 1];
    return index + column - 1;
  }
  fromOffset(offset) {
    let lineToIndex = getLineToIndex(this);
    let lastLine = lineToIndex[lineToIndex.length - 1];
    let min = 0;
    if (offset >= lastLine) {
      min = lineToIndex.length - 1;
    } else {
      let max = lineToIndex.length - 2;
      let mid;
      while (min < max) {
        mid = min + (max - min >> 1);
        if (offset < lineToIndex[mid]) {
          max = mid - 1;
        } else if (offset >= lineToIndex[mid + 1]) {
          min = mid + 1;
        } else {
          min = mid;
          break;
        }
      }
    }
    return {
      col: offset - lineToIndex[min] + 1,
      line: min + 1
    };
  }
  mapResolve(file) {
    if (/^\w+:\/\//.test(file)) {
      return file;
    }
    return resolve$1(this.map.consumer().sourceRoot || this.map.root || ".", file);
  }
  origin(line, column, endLine, endColumn) {
    if (!this.map) return false;
    let consumer = this.map.consumer();
    let from = consumer.originalPositionFor({ column: column - 1, line });
    if (!from.source) return false;
    let to;
    if (typeof endLine === "number") {
      let toPosition = consumer.originalPositionFor({
        column: endColumn - 1,
        line: endLine
      });
      if (toPosition.source) to = toPosition;
    }
    let fromUrl;
    if (isAbsolute(from.source)) {
      fromUrl = pathToFileURL$1(from.source);
    } else {
      fromUrl = new URL(
        from.source,
        pathToFileURL$1(this.map.mapFile || resolve$1(".") + "/")
      );
    }
    let result2 = {
      column: from.column + 1,
      endColumn: to && to.column + 1,
      endLine: to && to.line,
      line: from.line,
      url: fromUrl.toString()
    };
    if (fromUrl.protocol === "file:") {
      if (fileURLToPath) {
        result2.file = fileURLToPath(fromUrl);
      } else {
        throw new Error(`file: protocol is not available in this PostCSS build`);
      }
    }
    let source = consumer.sourceContentFor(from.source);
    if (source) result2.source = source;
    return result2;
  }
  toJSON() {
    let json = {};
    for (let name of ["hasBOM", "css", "file", "id"]) {
      if (this[name] != null) {
        json[name] = this[name];
      }
    }
    if (this.map) {
      json.map = { ...this.map };
      if (json.map.consumerCache) {
        json.map.consumerCache = void 0;
      }
    }
    return json;
  }
};
var input = Input$4;
Input$4.default = Input$4;
if (terminalHighlight && terminalHighlight.registerInput) {
  terminalHighlight.registerInput(Input$4);
}
let Container$5 = container;
let LazyResult$3, Processor$2;
let Root$5 = class Root extends Container$5 {
  constructor(defaults) {
    super(defaults);
    this.type = "root";
    if (!this.nodes) this.nodes = [];
  }
  normalize(child, sample, type) {
    let keepBefore = /* @__PURE__ */ new Set();
    for (let node2 of Array.isArray(child) ? child : [child]) {
      if (node2 && typeof node2 === "object" && !node2.parent && node2.raws && typeof node2.raws.before !== "undefined") {
        keepBefore.add(node2.raws);
      }
    }
    let nodes = super.normalize(child);
    if (sample) {
      if (type === "prepend") {
        if (this.nodes.length > 1) {
          sample.raws.before = this.nodes[1].raws.before;
        } else {
          delete sample.raws.before;
        }
      } else if (this.first !== sample) {
        for (let node2 of nodes) {
          if (!keepBefore.has(node2.raws)) {
            node2.raws.before = sample.raws.before;
          }
        }
      }
    }
    return nodes;
  }
  removeChild(child, ignore) {
    let index = this.index(child);
    if (!ignore && index === 0 && this.nodes.length > 1) {
      this.nodes[1].raws.before = this.nodes[index].raws.before;
    }
    return super.removeChild(child);
  }
  toResult(opts = {}) {
    let lazy = new LazyResult$3(new Processor$2(), this, opts);
    return lazy.stringify();
  }
};
Root$5.registerLazyResult = (dependant) => {
  LazyResult$3 = dependant;
};
Root$5.registerProcessor = (dependant) => {
  Processor$2 = dependant;
};
var root = Root$5;
Root$5.default = Root$5;
Container$5.registerRoot(Root$5);
let list$2 = {
  comma(string) {
    return list$2.split(string, [","], true);
  },
  space(string) {
    let spaces = [" ", "\n", "	"];
    return list$2.split(string, spaces);
  },
  split(string, separators, last) {
    if (typeof string !== "string") return [];
    let array = [];
    let current = "";
    let split = false;
    let func = 0;
    let inQuote = false;
    let prevQuote = "";
    let escape2 = false;
    let inComment = false;
    for (let i = 0; i < string.length; i++) {
      let letter = string[i];
      if (inComment) {
        current += letter;
        if (letter === "*" && string[i + 1] === "/") {
          current += "/";
          i += 1;
          inComment = false;
        }
        continue;
      }
      if (escape2) {
        escape2 = false;
      } else if (letter === "\\") {
        escape2 = true;
      } else if (inQuote) {
        if (letter === prevQuote) {
          inQuote = false;
        }
      } else if (letter === '"' || letter === "'") {
        inQuote = true;
        prevQuote = letter;
      } else if (letter === "/" && string[i + 1] === "*") {
        current += "/*";
        i += 1;
        inComment = true;
        continue;
      } else if (letter === "(") {
        func += 1;
      } else if (letter === ")") {
        if (func > 0) func -= 1;
      } else if (func === 0) {
        if (separators.includes(letter)) split = true;
      }
      if (split) {
        let value2 = current.trim();
        if (last || value2 !== "") array.push(value2);
        current = "";
        split = false;
      } else {
        current += letter;
      }
    }
    let value = current.trim();
    if (last || value !== "") array.push(value);
    return array;
  }
};
var list_1 = list$2;
list$2.default = list$2;
let Container$4 = container;
let list$1 = list_1;
let Rule$3 = class Rule extends Container$4 {
  get selectors() {
    return list$1.comma(this.selector);
  }
  set selectors(values) {
    let match = this.selector ? this.selector.match(/,\s*/) : null;
    let sep2 = match ? match[0] : "," + this.raw("between", "beforeOpen");
    this.selector = values.join(sep2);
  }
  constructor(defaults) {
    super(defaults);
    this.type = "rule";
    if (!this.nodes) this.nodes = [];
  }
};
var rule = Rule$3;
Rule$3.default = Rule$3;
Container$4.registerRule(Rule$3);
let AtRule$2 = atRule;
let Comment$2 = comment;
let Declaration$2 = declaration;
let Input$3 = input;
let PreviousMap2 = previousMap;
let Root$4 = root;
let Rule$2 = rule;
function hydrateInputs(json, inputs) {
  if (!json.inputs) return inputs;
  return json.inputs.map((input2) => {
    let inputHydrated = { ...input2, __proto__: Input$3.prototype };
    if (inputHydrated.map) {
      inputHydrated.map = {
        ...inputHydrated.map,
        __proto__: PreviousMap2.prototype
      };
    }
    return inputHydrated;
  });
}
function constructNode(json, inputs, children) {
  let defaults = { ...json };
  delete defaults.inputs;
  delete defaults.nodes;
  if (defaults.source) {
    let { inputId, ...source } = defaults.source;
    defaults.source = source;
    if (inputId != null) {
      defaults.source.input = inputs[inputId];
    }
  }
  let node2;
  if (defaults.type === "root") {
    node2 = new Root$4(defaults);
  } else if (defaults.type === "decl") {
    node2 = new Declaration$2(defaults);
  } else if (defaults.type === "rule") {
    node2 = new Rule$2(defaults);
  } else if (defaults.type === "comment") {
    node2 = new Comment$2(defaults);
  } else if (defaults.type === "atrule") {
    node2 = new AtRule$2(defaults);
  } else {
    throw new Error("Unknown node type: " + json.type);
  }
  if (children) {
    node2.nodes = children;
    for (let child of children) child.parent = node2;
  }
  return node2;
}
function fromJSON$1(json, inputs) {
  if (Array.isArray(json)) return json.map((n) => fromJSON$1(n));
  let result2;
  let stack = [
    { childIndex: 0, children: [], inputs: hydrateInputs(json, inputs), json }
  ];
  while (stack.length > 0) {
    let frame = stack[stack.length - 1];
    let jsonNodes = frame.json.nodes;
    if (jsonNodes && frame.childIndex < jsonNodes.length) {
      let childJson = jsonNodes[frame.childIndex];
      frame.childIndex += 1;
      stack.push({
        childIndex: 0,
        children: [],
        inputs: hydrateInputs(childJson, frame.inputs),
        json: childJson
      });
      continue;
    }
    stack.pop();
    let node2 = constructNode(
      frame.json,
      frame.inputs,
      jsonNodes ? frame.children : void 0
    );
    if (stack.length > 0) {
      stack[stack.length - 1].children.push(node2);
    } else {
      result2 = node2;
    }
  }
  return result2;
}
var fromJSON_1 = fromJSON$1;
fromJSON$1.default = fromJSON$1;
let { dirname, relative, resolve, sep } = require$$2;
let { SourceMapConsumer, SourceMapGenerator } = require$$2;
let { pathToFileURL } = require$$2;
let Input$2 = input;
let sourceMapAvailable = Boolean(SourceMapConsumer && SourceMapGenerator);
let pathAvailable = Boolean(dirname && resolve && relative && sep);
let MapGenerator$2 = class MapGenerator {
  constructor(stringify2, root2, opts, cssString) {
    this.stringify = stringify2;
    this.mapOpts = opts.map || {};
    this.root = root2;
    this.opts = opts;
    this.css = cssString;
    this.originalCSS = cssString;
    this.usesFileUrls = !this.mapOpts.from && this.mapOpts.absolute;
    this.memoizedFileURLs = /* @__PURE__ */ new Map();
    this.memoizedPaths = /* @__PURE__ */ new Map();
    this.memoizedURLs = /* @__PURE__ */ new Map();
  }
  addAnnotation() {
    let content;
    if (this.isInline()) {
      content = "data:application/json;base64," + this.toBase64(this.map.toString());
    } else if (typeof this.mapOpts.annotation === "string") {
      content = this.mapOpts.annotation;
    } else if (typeof this.mapOpts.annotation === "function") {
      content = this.mapOpts.annotation(this.opts.to, this.root);
    } else {
      content = this.outputFile() + ".map";
    }
    let eol = "\n";
    if (this.css.includes("\r\n")) eol = "\r\n";
    this.css += eol + "/*# sourceMappingURL=" + content + " */";
  }
  applyPrevMaps() {
    for (let prev of this.previous()) {
      let from = this.toUrl(this.path(prev.file));
      let root2 = prev.root || dirname(prev.file);
      let map;
      if (this.mapOpts.sourcesContent === false) {
        map = new SourceMapConsumer(prev.text);
        if (map.sourcesContent) {
          map.sourcesContent = null;
        }
      } else {
        map = prev.consumer();
      }
      this.map.applySourceMap(map, from, this.toUrl(this.path(root2)));
    }
  }
  clearAnnotation() {
    if (this.mapOpts.annotation === false) return;
    if (this.root) {
      let node2;
      for (let i = this.root.nodes.length - 1; i >= 0; i--) {
        node2 = this.root.nodes[i];
        if (node2.type !== "comment") continue;
        if (node2.text.startsWith("# sourceMappingURL=")) {
          this.root.removeChild(i);
        }
      }
    } else if (this.css) {
      let annotation = "/*# sourceMappingURL=";
      let css = "";
      let cursor = 0;
      let startIndex;
      while ((startIndex = this.css.indexOf(annotation, cursor)) !== -1) {
        let endIndex = this.css.indexOf("*/", startIndex + annotation.length);
        if (endIndex === -1) break;
        if (endIndex + 2 === this.css.length || /[\t\n\f\r ]/.test(this.css[endIndex + 2])) {
          while (startIndex > cursor && (this.css[startIndex - 1] === "\n" || this.css[startIndex - 1] === "\r")) {
            startIndex--;
          }
        }
        css += this.css.slice(cursor, startIndex);
        cursor = endIndex + 2;
      }
      if (cursor > 0) this.css = css + this.css.slice(cursor);
    }
  }
  generate() {
    this.clearAnnotation();
    if (pathAvailable && sourceMapAvailable && this.isMap()) {
      return this.generateMap();
    } else {
      let result2 = "";
      this.stringify(this.root, (i) => {
        result2 += i;
      });
      return [result2];
    }
  }
  generateMap() {
    if (this.root) {
      this.generateString();
    } else if (this.previous().length === 1) {
      let prev = this.previous()[0].consumer();
      prev.file = this.outputFile();
      this.map = SourceMapGenerator.fromSourceMap(prev, {
        ignoreInvalidMapping: true
      });
    } else {
      this.map = new SourceMapGenerator({
        file: this.outputFile(),
        ignoreInvalidMapping: true
      });
      this.map.addMapping({
        generated: { column: 0, line: 1 },
        original: { column: 0, line: 1 },
        source: this.opts.from ? this.toUrl(this.path(this.opts.from)) : "<no source>"
      });
    }
    if (this.isSourcesContent()) this.setSourcesContent();
    if (this.root && this.previous().length > 0) this.applyPrevMaps();
    if (this.isAnnotation()) this.addAnnotation();
    if (this.isInline()) {
      return [this.css];
    } else {
      return [this.css, this.map];
    }
  }
  generateString() {
    this.css = "";
    this.map = new SourceMapGenerator({
      file: this.outputFile(),
      ignoreInvalidMapping: true
    });
    let line = 1;
    let column = 1;
    let noSource = "<no source>";
    let mapping = {
      generated: { column: 0, line: 0 },
      original: { column: 0, line: 0 },
      source: ""
    };
    let last, lines;
    this.stringify(this.root, (str, node2, type) => {
      this.css += str;
      if (node2 && type !== "end") {
        mapping.generated.line = line;
        mapping.generated.column = column - 1;
        if (node2.source && node2.source.start) {
          mapping.source = this.sourcePath(node2);
          mapping.original.line = node2.source.start.line;
          mapping.original.column = node2.source.start.column - 1;
          this.map.addMapping(mapping);
        } else {
          mapping.source = noSource;
          mapping.original.line = 1;
          mapping.original.column = 0;
          this.map.addMapping(mapping);
        }
      }
      lines = str.match(/\n/g);
      if (lines) {
        line += lines.length;
        last = str.lastIndexOf("\n");
        column = str.length - last;
      } else {
        column += str.length;
      }
      if (node2 && type !== "start") {
        let p = node2.parent || { raws: {} };
        let childless = node2.type === "decl" || node2.type === "atrule" && !node2.nodes;
        if (!childless || node2 !== p.last || p.raws.semicolon) {
          if (node2.source && node2.source.end) {
            mapping.source = this.sourcePath(node2);
            mapping.original.line = node2.source.end.line;
            mapping.original.column = node2.source.end.column - 1;
            mapping.generated.line = line;
            mapping.generated.column = column - 2;
            this.map.addMapping(mapping);
          } else {
            mapping.source = noSource;
            mapping.original.line = 1;
            mapping.original.column = 0;
            mapping.generated.line = line;
            mapping.generated.column = column - 1;
            this.map.addMapping(mapping);
          }
        }
      }
    });
  }
  isAnnotation() {
    if (this.isInline()) {
      return true;
    }
    if (typeof this.mapOpts.annotation !== "undefined") {
      return this.mapOpts.annotation;
    }
    if (this.previous().length) {
      return this.previous().some((i) => i.annotation);
    }
    return true;
  }
  isInline() {
    if (typeof this.mapOpts.inline !== "undefined") {
      return this.mapOpts.inline;
    }
    let annotation = this.mapOpts.annotation;
    if (typeof annotation !== "undefined" && annotation !== true) {
      return false;
    }
    if (this.previous().length) {
      return this.previous().some((i) => i.inline);
    }
    return true;
  }
  isMap() {
    if (typeof this.opts.map !== "undefined") {
      return !!this.opts.map;
    }
    return this.previous().length > 0;
  }
  isSourcesContent() {
    if (typeof this.mapOpts.sourcesContent !== "undefined") {
      return this.mapOpts.sourcesContent;
    }
    if (this.previous().length) {
      return this.previous().some((i) => i.withContent());
    }
    return true;
  }
  outputFile() {
    if (this.opts.to) {
      return this.path(this.opts.to);
    } else if (this.opts.from) {
      return this.path(this.opts.from);
    } else {
      return "to.css";
    }
  }
  path(file) {
    if (this.mapOpts.absolute) return file;
    if (file.charCodeAt(0) === 60) return file;
    if (/^\w+:\/\//.test(file)) return file;
    let cached = this.memoizedPaths.get(file);
    if (cached) return cached;
    let from = this.opts.to ? dirname(this.opts.to) : ".";
    if (typeof this.mapOpts.annotation === "string") {
      from = dirname(resolve(from, this.mapOpts.annotation));
    }
    let path = relative(from, file);
    this.memoizedPaths.set(file, path);
    return path;
  }
  previous() {
    if (!this.previousMaps) {
      this.previousMaps = [];
      if (this.root) {
        this.root.walk((node2) => {
          if (node2.source && node2.source.input.map) {
            let map = node2.source.input.map;
            if (!this.previousMaps.includes(map)) {
              this.previousMaps.push(map);
            }
          }
        });
      } else {
        let input2 = new Input$2(this.originalCSS, this.opts);
        if (input2.map) this.previousMaps.push(input2.map);
      }
    }
    return this.previousMaps;
  }
  setSourcesContent() {
    let already = {};
    if (this.root) {
      this.root.walk((node2) => {
        if (node2.source) {
          let from = node2.source.input.from;
          if (from && !already[from]) {
            already[from] = true;
            let fromUrl = this.usesFileUrls ? this.toFileUrl(from) : this.toUrl(this.path(from));
            this.map.setSourceContent(fromUrl, node2.source.input.css);
          }
        }
      });
    } else if (this.css) {
      let from = this.opts.from ? this.toUrl(this.path(this.opts.from)) : "<no source>";
      this.map.setSourceContent(from, this.css);
    }
  }
  sourcePath(node2) {
    if (this.mapOpts.from) {
      return this.toUrl(this.mapOpts.from);
    } else if (this.usesFileUrls) {
      return this.toFileUrl(node2.source.input.from);
    } else {
      return this.toUrl(this.path(node2.source.input.from));
    }
  }
  toBase64(str) {
    if (Buffer) {
      return Buffer.from(str).toString("base64");
    } else {
      return window.btoa(unescape(encodeURIComponent(str)));
    }
  }
  toFileUrl(path) {
    let cached = this.memoizedFileURLs.get(path);
    if (cached) return cached;
    if (pathToFileURL) {
      let fileURL = pathToFileURL(path).toString();
      this.memoizedFileURLs.set(path, fileURL);
      return fileURL;
    } else {
      throw new Error(
        "`map.absolute` option is not available in this PostCSS build"
      );
    }
  }
  toUrl(path) {
    let cached = this.memoizedURLs.get(path);
    if (cached) return cached;
    if (sep === "\\") {
      path = path.replace(/\\/g, "/");
    }
    let url = encodeURI(path).replace(/[#?]/g, encodeURIComponent);
    this.memoizedURLs.set(path, url);
    return url;
  }
};
var mapGenerator = MapGenerator$2;
const SINGLE_QUOTE = "'".charCodeAt(0);
const DOUBLE_QUOTE = '"'.charCodeAt(0);
const BACKSLASH = "\\".charCodeAt(0);
const SLASH = "/".charCodeAt(0);
const NEWLINE = "\n".charCodeAt(0);
const SPACE = " ".charCodeAt(0);
const FEED = "\f".charCodeAt(0);
const TAB = "	".charCodeAt(0);
const CR = "\r".charCodeAt(0);
const OPEN_SQUARE = "[".charCodeAt(0);
const CLOSE_SQUARE = "]".charCodeAt(0);
const OPEN_PARENTHESES = "(".charCodeAt(0);
const CLOSE_PARENTHESES = ")".charCodeAt(0);
const OPEN_CURLY = "{".charCodeAt(0);
const CLOSE_CURLY = "}".charCodeAt(0);
const SEMICOLON = ";".charCodeAt(0);
const ASTERISK = "*".charCodeAt(0);
const COLON = ":".charCodeAt(0);
const AT = "@".charCodeAt(0);
const RE_AT_END = /[\t\n\f\r "#'()/;[\\\]{}]/g;
const RE_WORD_END = /[\t\n\f\r !"#'():;@[\\\]{}]|\/(?=\*)/g;
const RE_BAD_BRACKET = /.[\r\n"'(/\\]/;
const RE_HEX_ESCAPE = /[\da-f]/i;
const RE_URL_NAME = /(^|[\t\n\f\r "'(),/:;[\]{}])url$/i;
const RE_QUOTED = /[\t\n\f\r ]*["']/y;
var tokenize = function tokenizer(input2, options = {}) {
  let css = input2.css.valueOf();
  let ignore = options.ignoreErrors;
  let code, content, escape2, next, quote;
  let currentToken, escaped, escapePos;
  let length = css.length;
  let pos = 0;
  let returned = [];
  let lastBadParen = -1;
  function position() {
    return pos;
  }
  function unclosed(what) {
    throw input2.error("Unclosed " + what, pos);
  }
  function endOfFile() {
    return returned.length === 0 && pos >= length;
  }
  function nextToken(opts) {
    if (returned.length) return returned.pop();
    if (pos >= length) return;
    let ignoreUnclosed = opts ? opts.ignoreUnclosed : false;
    code = css.charCodeAt(pos);
    switch (code) {
      case NEWLINE:
      case SPACE:
      case TAB:
      case CR:
      case FEED: {
        next = pos;
        do {
          next += 1;
          code = css.charCodeAt(next);
        } while (code === SPACE || code === NEWLINE || code === TAB || code === CR || code === FEED);
        currentToken = ["space", css.slice(pos, next)];
        pos = next - 1;
        break;
      }
      case OPEN_SQUARE:
      case CLOSE_SQUARE:
      case OPEN_CURLY:
      case CLOSE_CURLY:
      case COLON:
      case SEMICOLON:
      case CLOSE_PARENTHESES: {
        let controlChar = String.fromCharCode(code);
        currentToken = [controlChar, controlChar, pos];
        break;
      }
      case OPEN_PARENTHESES: {
        RE_QUOTED.lastIndex = pos + 1;
        if (RE_URL_NAME.test(css.substring(pos - 4, pos)) && !RE_QUOTED.test(css)) {
          next = pos;
          do {
            escaped = false;
            next = css.indexOf(")", next + 1);
            if (next === -1) {
              if (ignore || ignoreUnclosed) {
                next = pos;
                break;
              } else {
                unclosed("bracket");
              }
            }
            escapePos = next;
            while (css.charCodeAt(escapePos - 1) === BACKSLASH) {
              escapePos -= 1;
              escaped = !escaped;
            }
          } while (escaped);
          currentToken = ["brackets", css.slice(pos, next + 1), pos, next];
          pos = next;
        } else if (pos <= lastBadParen) {
          currentToken = ["(", "(", pos];
        } else {
          next = css.indexOf(")", pos + 1);
          content = css.slice(pos, next + 1);
          if (next === -1 || RE_BAD_BRACKET.test(content)) {
            lastBadParen = next === -1 ? length : next;
            currentToken = ["(", "(", pos];
          } else {
            currentToken = ["brackets", content, pos, next];
            pos = next;
          }
        }
        break;
      }
      case SINGLE_QUOTE:
      case DOUBLE_QUOTE: {
        quote = code === SINGLE_QUOTE ? "'" : '"';
        next = pos;
        do {
          escaped = false;
          next = css.indexOf(quote, next + 1);
          if (next === -1) {
            if (ignore || ignoreUnclosed) {
              next = pos + 1;
              break;
            } else {
              unclosed("string");
            }
          }
          escapePos = next;
          while (css.charCodeAt(escapePos - 1) === BACKSLASH) {
            escapePos -= 1;
            escaped = !escaped;
          }
        } while (escaped);
        currentToken = ["string", css.slice(pos, next + 1), pos, next];
        pos = next;
        break;
      }
      case AT: {
        RE_AT_END.lastIndex = pos + 1;
        RE_AT_END.test(css);
        if (RE_AT_END.lastIndex === 0) {
          next = css.length - 1;
        } else {
          next = RE_AT_END.lastIndex - 2;
        }
        currentToken = ["at-word", css.slice(pos, next + 1), pos, next];
        pos = next;
        break;
      }
      case BACKSLASH: {
        next = pos;
        escape2 = true;
        while (css.charCodeAt(next + 1) === BACKSLASH) {
          next += 1;
          escape2 = !escape2;
        }
        code = css.charCodeAt(next + 1);
        if (escape2 && code !== SLASH && code !== SPACE && code !== NEWLINE && code !== TAB && code !== CR && code !== FEED) {
          next += 1;
          if (RE_HEX_ESCAPE.test(css.charAt(next))) {
            while (RE_HEX_ESCAPE.test(css.charAt(next + 1))) {
              next += 1;
            }
            if (css.charCodeAt(next + 1) === SPACE) {
              next += 1;
            }
          }
        }
        currentToken = ["word", css.slice(pos, next + 1), pos, next];
        pos = next;
        break;
      }
      default: {
        if (code === SLASH && css.charCodeAt(pos + 1) === ASTERISK) {
          next = css.indexOf("*/", pos + 2) + 1;
          if (next === 0) {
            if (ignore || ignoreUnclosed) {
              next = css.length;
            } else {
              unclosed("comment");
            }
          }
          currentToken = ["comment", css.slice(pos, next + 1), pos, next];
          pos = next;
        } else {
          RE_WORD_END.lastIndex = pos + 1;
          RE_WORD_END.test(css);
          if (RE_WORD_END.lastIndex === 0) {
            next = css.length - 1;
          } else {
            next = RE_WORD_END.lastIndex - 2;
          }
          currentToken = ["word", css.slice(pos, next + 1), pos, next];
          pos = next;
        }
        break;
      }
    }
    pos++;
    return currentToken;
  }
  function back(token) {
    returned.push(token);
  }
  return {
    back,
    endOfFile,
    nextToken,
    position
  };
};
let AtRule$1 = atRule;
let Comment$1 = comment;
let Declaration$1 = declaration;
let Root$3 = root;
let Rule$1 = rule;
let tokenizer2 = tokenize;
const SAFE_COMMENT_NEIGHBOR = {
  empty: true,
  space: true
};
function findLastWithPosition(tokens) {
  for (let i = tokens.length - 1; i >= 0; i--) {
    let token = tokens[i];
    let pos = token[3] || token[2];
    if (pos) return pos;
  }
}
function tokensToString(tokens, from, to) {
  let result2 = "";
  for (let i = from; i < to; i++) result2 += tokens[i][1];
  return result2;
}
let Parser$1 = class Parser {
  constructor(input2) {
    this.input = input2;
    this.root = new Root$3();
    this.current = this.root;
    this.spaces = "";
    this.semicolon = false;
    this.createTokenizer();
    this.root.source = { input: input2, start: { column: 1, line: 1, offset: 0 } };
  }
  atrule(token) {
    let node2 = new AtRule$1();
    node2.name = token[1].slice(1);
    if (node2.name === "") {
      this.unnamedAtrule(node2, token);
    }
    this.init(node2, token[2]);
    let type;
    let prev;
    let shift;
    let last = false;
    let open = false;
    let params = [];
    let brackets = [];
    while (!this.tokenizer.endOfFile()) {
      token = this.tokenizer.nextToken();
      type = token[0];
      if (type === "(" || type === "[") {
        brackets.push(type === "(" ? ")" : "]");
      } else if (type === "{" && brackets.length > 0) {
        brackets.push("}");
      } else if (type === brackets[brackets.length - 1]) {
        brackets.pop();
      }
      if (brackets.length === 0) {
        if (type === ";") {
          node2.source.end = this.getPosition(token[2]);
          node2.source.end.offset++;
          this.semicolon = true;
          break;
        } else if (type === "{") {
          open = true;
          break;
        } else if (type === "}") {
          if (params.length > 0) {
            shift = params.length - 1;
            prev = params[shift];
            while (prev && prev[0] === "space") {
              prev = params[--shift];
            }
            if (prev) {
              node2.source.end = this.getPosition(prev[3] || prev[2]);
              node2.source.end.offset++;
            }
          }
          this.end(token);
          break;
        } else {
          params.push(token);
        }
      } else {
        params.push(token);
      }
      if (this.tokenizer.endOfFile()) {
        last = true;
        break;
      }
    }
    node2.raws.between = this.spacesAndCommentsFromEnd(params);
    if (params.length) {
      node2.raws.afterName = this.spacesAndCommentsFromStart(params);
      this.raw(node2, "params", params);
      if (last) {
        token = params[params.length - 1];
        node2.source.end = this.getPosition(token[3] || token[2]);
        node2.source.end.offset++;
        this.spaces = node2.raws.between;
        node2.raws.between = "";
      }
    } else {
      node2.raws.afterName = "";
      node2.params = "";
    }
    if (open) {
      node2.nodes = [];
      this.current = node2;
    }
  }
  checkMissedSemicolon(tokens) {
    let colon = this.colon(tokens);
    if (colon === false) return;
    let founded = 0;
    let token;
    for (let j = colon - 1; j >= 0; j--) {
      token = tokens[j];
      if (token[0] !== "space") {
        founded += 1;
        if (founded === 2) break;
      }
    }
    throw this.input.error(
      "Missed semicolon",
      token[0] === "word" ? token[3] + 1 : token[2]
    );
  }
  colon(tokens) {
    let brackets = 0;
    let prev, token, type;
    for (let [i, element] of tokens.entries()) {
      token = element;
      type = token[0];
      if (type === "(") {
        brackets += 1;
      }
      if (type === ")") {
        brackets -= 1;
      }
      if (brackets === 0 && type === ":") {
        if (!prev) {
          this.doubleColon(token);
        } else if (prev[0] === "word" && prev[1] === "progid") {
          continue;
        } else {
          return i;
        }
      }
      prev = token;
    }
    return false;
  }
  comment(token) {
    let node2 = new Comment$1();
    this.init(node2, token[2]);
    node2.source.end = this.getPosition(token[3] || token[2]);
    node2.source.end.offset++;
    let text = token[1].slice(2, -2);
    if (!text.trim()) {
      node2.text = "";
      node2.raws.left = text;
      node2.raws.right = "";
    } else {
      let match = text.match(/^(\s*)([^]*\S)(\s*)$/);
      node2.text = match[2];
      node2.raws.left = match[1];
      node2.raws.right = match[3];
    }
  }
  createTokenizer() {
    this.tokenizer = tokenizer2(this.input);
  }
  decl(tokens, customProperty) {
    let node2 = new Declaration$1();
    this.init(node2, tokens[0][2]);
    let last = tokens[tokens.length - 1];
    if (last[0] === ";") {
      this.semicolon = true;
      tokens.pop();
    }
    node2.source.end = this.getPosition(
      last[3] || last[2] || findLastWithPosition(tokens)
    );
    node2.source.end.offset++;
    let start = 0;
    while (tokens[start][0] !== "word") {
      if (start === tokens.length - 1) this.unknownWord([tokens[start]]);
      start++;
    }
    node2.raws.before += tokensToString(tokens, 0, start);
    node2.source.start = this.getPosition(tokens[start][2]);
    let propStart = start;
    while (start < tokens.length) {
      let type = tokens[start][0];
      if (type === ":" || type === "space" || type === "comment") {
        break;
      }
      start++;
    }
    node2.prop = tokensToString(tokens, propStart, start);
    let betweenStart = start;
    let token;
    while (start < tokens.length) {
      token = tokens[start];
      start++;
      if (token[0] === ":") break;
      if (token[0] === "word" && /\w/.test(token[1])) {
        this.unknownWord([token]);
      }
    }
    node2.raws.between = tokensToString(tokens, betweenStart, start);
    if (node2.prop[0] === "_" || node2.prop[0] === "*") {
      node2.raws.before += node2.prop[0];
      node2.prop = node2.prop.slice(1);
    }
    let firstSpacesStart = start;
    while (start < tokens.length) {
      let next = tokens[start][0];
      if (next !== "space" && next !== "comment") break;
      start++;
    }
    let firstSpaces = tokens.slice(firstSpacesStart, start);
    tokens = tokens.slice(start);
    this.precheckMissedSemicolon(tokens);
    for (let i = tokens.length - 1; i >= 0; i--) {
      token = tokens[i];
      if (token[1].toLowerCase() === "!important") {
        node2.important = true;
        let string = this.stringFrom(tokens, i);
        string = this.spacesFromEnd(tokens) + string;
        if (string !== " !important") node2.raws.important = string;
        break;
      } else if (token[1].toLowerCase() === "important") {
        let cache = tokens.slice(0);
        let str = "";
        for (let j = i; j > 0; j--) {
          let type = cache[j][0];
          if (str.trim().startsWith("!") && type !== "space") {
            break;
          }
          str = cache.pop()[1] + str;
        }
        if (str.trim().startsWith("!")) {
          node2.important = true;
          node2.raws.important = str;
          tokens = cache;
        }
      }
      if (token[0] !== "space" && token[0] !== "comment") {
        break;
      }
    }
    let hasWord = tokens.some((i) => i[0] !== "space" && i[0] !== "comment");
    if (hasWord) {
      node2.raws.between += firstSpaces.map((i) => i[1]).join("");
      firstSpaces = [];
    }
    this.raw(node2, "value", firstSpaces.concat(tokens), customProperty);
    if (node2.value.includes(":") && !customProperty) {
      this.checkMissedSemicolon(tokens);
    }
  }
  doubleColon(token) {
    throw this.input.error(
      "Double colon",
      { offset: token[2] },
      { offset: token[2] + token[1].length }
    );
  }
  emptyRule(token) {
    let node2 = new Rule$1();
    this.init(node2, token[2]);
    node2.selector = "";
    node2.raws.between = "";
    this.current = node2;
  }
  end(token) {
    if (this.current.nodes && this.current.nodes.length) {
      this.current.raws.semicolon = this.semicolon;
    }
    this.semicolon = false;
    this.current.raws.after = (this.current.raws.after || "") + this.spaces;
    this.spaces = "";
    if (this.current.parent) {
      this.current.source.end = this.getPosition(token[2]);
      this.current.source.end.offset++;
      this.current = this.current.parent;
    } else {
      this.unexpectedClose(token);
    }
  }
  endFile() {
    if (this.current.parent) this.unclosedBlock();
    if (this.current.nodes && this.current.nodes.length) {
      this.current.raws.semicolon = this.semicolon;
    }
    this.current.raws.after = (this.current.raws.after || "") + this.spaces;
    this.root.source.end = this.getPosition(this.tokenizer.position());
  }
  freeSemicolon(token) {
    this.spaces += token[1];
    if (this.current.nodes) {
      let prev = this.current.nodes[this.current.nodes.length - 1];
      if (prev && prev.type === "rule" && !prev.raws.ownSemicolon) {
        prev.raws.ownSemicolon = this.spaces;
        this.spaces = "";
        prev.source.end = this.getPosition(token[2]);
        prev.source.end.offset++;
      }
    }
  }
  // Helpers
  getPosition(offset) {
    let pos = this.input.fromOffset(offset);
    return {
      column: pos.col,
      line: pos.line,
      offset
    };
  }
  init(node2, offset) {
    this.current.push(node2);
    node2.source = {
      input: this.input,
      start: this.getPosition(offset)
    };
    node2.raws.before = this.spaces;
    this.spaces = "";
    if (node2.type !== "comment") this.semicolon = false;
  }
  other(start) {
    let end = false;
    let type = null;
    let colon = false;
    let bracket = null;
    let brackets = [];
    let customProperty = start[1].startsWith("--");
    let tokens = [];
    let token = start;
    while (token) {
      type = token[0];
      tokens.push(token);
      if (type === "(" || type === "[") {
        if (!bracket) bracket = token;
        brackets.push(type === "(" ? ")" : "]");
      } else if (customProperty && colon && type === "{") {
        if (!bracket) bracket = token;
        brackets.push("}");
      } else if (brackets.length === 0) {
        if (type === ";") {
          if (colon) {
            this.decl(tokens, customProperty);
            return;
          } else {
            break;
          }
        } else if (type === "{") {
          this.rule(tokens);
          return;
        } else if (type === "}") {
          this.tokenizer.back(tokens.pop());
          end = true;
          break;
        } else if (type === ":") {
          colon = true;
        }
      } else if (type === brackets[brackets.length - 1]) {
        brackets.pop();
        if (brackets.length === 0) bracket = null;
      }
      token = this.tokenizer.nextToken();
    }
    if (this.tokenizer.endOfFile()) end = true;
    if (brackets.length > 0) this.unclosedBracket(bracket);
    if (end && colon) {
      if (!customProperty) {
        while (tokens.length) {
          token = tokens[tokens.length - 1][0];
          if (token !== "space" && token !== "comment") break;
          this.tokenizer.back(tokens.pop());
        }
      }
      this.decl(tokens, customProperty);
    } else {
      this.unknownWord(tokens);
    }
  }
  parse() {
    let token;
    while (!this.tokenizer.endOfFile()) {
      token = this.tokenizer.nextToken();
      switch (token[0]) {
        case "space":
          this.spaces += token[1];
          break;
        case ";":
          this.freeSemicolon(token);
          break;
        case "}":
          this.end(token);
          break;
        case "comment":
          this.comment(token);
          break;
        case "at-word":
          this.atrule(token);
          break;
        case "{":
          this.emptyRule(token);
          break;
        default:
          this.other(token);
          break;
      }
    }
    this.endFile();
  }
  precheckMissedSemicolon() {
  }
  raw(node2, prop, tokens, customProperty) {
    let token, type;
    let length = tokens.length;
    let value = "";
    let last = "";
    let clean = true;
    let next, prev;
    for (let i = 0; i < length; i += 1) {
      token = tokens[i];
      type = token[0];
      if (type === "space" && i === length - 1 && !customProperty) {
        clean = false;
      } else if (type === "comment") {
        prev = tokens[i - 1] ? tokens[i - 1][0] : "empty";
        next = tokens[i + 1] ? tokens[i + 1][0] : "empty";
        if (!SAFE_COMMENT_NEIGHBOR[prev] && !SAFE_COMMENT_NEIGHBOR[next]) {
          if (last === ",") {
            clean = false;
          } else {
            value += token[1];
            last = token[1].slice(-1);
          }
        } else {
          clean = false;
        }
      } else {
        value += token[1];
        last = token[1].slice(-1);
      }
    }
    if (!clean) {
      let raw = tokens.reduce((all, i) => all + i[1], "");
      node2.raws[prop] = { raw, value };
    }
    node2[prop] = value;
  }
  rule(tokens) {
    tokens.pop();
    let node2 = new Rule$1();
    this.init(node2, tokens[0][2]);
    node2.raws.between = this.spacesAndCommentsFromEnd(tokens);
    this.raw(node2, "selector", tokens);
    this.current = node2;
  }
  spacesAndCommentsFromEnd(tokens) {
    let lastTokenType;
    let spaces = "";
    while (tokens.length) {
      lastTokenType = tokens[tokens.length - 1][0];
      if (lastTokenType !== "space" && lastTokenType !== "comment") break;
      spaces = tokens.pop()[1] + spaces;
    }
    return spaces;
  }
  // Errors
  spacesAndCommentsFromStart(tokens) {
    let next;
    let spaces = "";
    while (tokens.length) {
      next = tokens[0][0];
      if (next !== "space" && next !== "comment") break;
      spaces += tokens.shift()[1];
    }
    return spaces;
  }
  spacesFromEnd(tokens) {
    let lastTokenType;
    let spaces = "";
    while (tokens.length) {
      lastTokenType = tokens[tokens.length - 1][0];
      if (lastTokenType !== "space") break;
      spaces = tokens.pop()[1] + spaces;
    }
    return spaces;
  }
  stringFrom(tokens, from) {
    let result2 = "";
    for (let i = from; i < tokens.length; i++) {
      result2 += tokens[i][1];
    }
    tokens.splice(from, tokens.length - from);
    return result2;
  }
  unclosedBlock() {
    let pos = this.current.source.start;
    throw this.input.error("Unclosed block", pos.line, pos.column);
  }
  unclosedBracket(bracket) {
    throw this.input.error(
      "Unclosed bracket",
      { offset: bracket[2] },
      { offset: bracket[2] + 1 }
    );
  }
  unexpectedClose(token) {
    throw this.input.error(
      "Unexpected }",
      { offset: token[2] },
      { offset: token[2] + 1 }
    );
  }
  unknownWord(tokens) {
    throw this.input.error(
      "Unknown word " + tokens[0][1],
      { offset: tokens[0][2] },
      { offset: tokens[0][2] + tokens[0][1].length }
    );
  }
  unnamedAtrule(node2, token) {
    throw this.input.error(
      "At-rule without name",
      { offset: token[2] },
      { offset: token[2] + token[1].length }
    );
  }
};
var parser = Parser$1;
let Container$3 = container;
let Input$1 = input;
let Parser2 = parser;
function parse$4(css, opts) {
  let input2 = new Input$1(css, opts);
  let parser2 = new Parser2(input2);
  try {
    parser2.parse();
  } catch (e) {
    if (process.env.NODE_ENV !== "production") {
      if (e.name === "CssSyntaxError" && opts && opts.from) {
        if (/\.scss$/i.test(opts.from)) {
          e.message += "\nYou tried to parse SCSS with the standard CSS parser; try again with the postcss-scss parser";
        } else if (/\.sass/i.test(opts.from)) {
          e.message += "\nYou tried to parse Sass with the standard CSS parser; try again with the postcss-sass parser";
        } else if (/\.less$/i.test(opts.from)) {
          e.message += "\nYou tried to parse Less with the standard CSS parser; try again with the postcss-less parser";
        }
      }
    }
    throw e;
  }
  return parser2.root;
}
var parse_1 = parse$4;
parse$4.default = parse$4;
Container$3.registerParse(parse$4);
let Container$2 = container;
let { my: my$1 } = symbols;
let Warning$2 = class Warning {
  constructor(text, opts = {}) {
    this.type = "warning";
    this.text = text;
    if (opts.node && opts.node.source) {
      if (!opts.node[my$1]) {
        Container$2.rebuild(opts.node);
      }
      let range = opts.node.rangeBy(opts);
      this.line = range.start.line;
      this.column = range.start.column;
      this.endLine = range.end.line;
      this.endColumn = range.end.column;
    }
    for (let opt in opts) this[opt] = opts[opt];
  }
  toString() {
    if (this.node) {
      return this.node.error(this.text, {
        index: this.index,
        plugin: this.plugin,
        start: this.start,
        word: this.word
      }).message;
    }
    if (this.plugin) {
      return this.plugin + ": " + this.text;
    }
    return this.text;
  }
};
var warning = Warning$2;
Warning$2.default = Warning$2;
let Warning$1 = warning;
let Result$3 = class Result {
  get content() {
    return this.css;
  }
  constructor(processor2, root2, opts) {
    this.processor = processor2;
    this.messages = [];
    this.root = root2;
    this.opts = opts;
    this.css = "";
    this.map = void 0;
  }
  toString() {
    return this.css;
  }
  warn(text, opts = {}) {
    if (!opts.plugin) {
      if (this.lastPlugin && this.lastPlugin.postcssPlugin) {
        opts.plugin = this.lastPlugin.postcssPlugin;
      }
    }
    let warning2 = new Warning$1(text, opts);
    this.messages.push(warning2);
    return warning2;
  }
  warnings() {
    return this.messages.filter((i) => i.type === "warning");
  }
};
var result = Result$3;
Result$3.default = Result$3;
let printed = {};
var warnOnce$2 = function warnOnce(message) {
  if (printed[message]) return;
  printed[message] = true;
  if (typeof console !== "undefined" && console.warn) {
    console.warn(message);
  }
};
let Container$1 = container;
let Document$2 = document$1;
let MapGenerator$1 = mapGenerator;
let parse$3 = parse_1;
let Result$2 = result;
let Root$2 = root;
let stringify$2 = stringify_1;
let { isClean, my } = symbols;
let warnOnce$1 = warnOnce$2;
const TYPE_TO_CLASS_NAME = {
  atrule: "AtRule",
  comment: "Comment",
  decl: "Declaration",
  document: "Document",
  root: "Root",
  rule: "Rule"
};
const PLUGIN_PROPS = {
  AtRule: true,
  AtRuleExit: true,
  Comment: true,
  CommentExit: true,
  Declaration: true,
  DeclarationExit: true,
  Document: true,
  DocumentExit: true,
  Once: true,
  OnceExit: true,
  postcssPlugin: true,
  prepare: true,
  Root: true,
  RootExit: true,
  Rule: true,
  RuleExit: true
};
const NOT_VISITORS = {
  Once: true,
  postcssPlugin: true,
  prepare: true
};
const CHILDREN = 0;
function isPromise(obj) {
  return typeof obj === "object" && typeof obj.then === "function";
}
function getEvents(node2) {
  let key = false;
  let type = TYPE_TO_CLASS_NAME[node2.type];
  if (node2.type === "decl") {
    key = node2.prop.toLowerCase();
  } else if (node2.type === "atrule") {
    key = node2.name.toLowerCase();
  }
  if (key && node2.append) {
    return [
      type,
      type + "-" + key,
      CHILDREN,
      type + "Exit",
      type + "Exit-" + key
    ];
  } else if (key) {
    return [type, type + "-" + key, type + "Exit", type + "Exit-" + key];
  } else if (node2.append) {
    return [type, CHILDREN, type + "Exit"];
  } else {
    return [type, type + "Exit"];
  }
}
function toStack(node2) {
  let events;
  if (node2.type === "document") {
    events = ["Document", CHILDREN, "DocumentExit"];
  } else if (node2.type === "root") {
    events = ["Root", CHILDREN, "RootExit"];
  } else {
    events = getEvents(node2);
  }
  return {
    eventIndex: 0,
    events,
    iterator: 0,
    node: node2,
    visitorIndex: 0,
    visitors: []
  };
}
function cleanMarks(node2) {
  let stack = [node2];
  while (stack.length > 0) {
    let next = stack.pop();
    next[isClean] = false;
    if (next.nodes) {
      for (let i of next.nodes) stack.push(i);
    }
  }
  return node2;
}
let postcss$2 = {};
let LazyResult$2 = class LazyResult {
  get content() {
    return this.stringify().content;
  }
  get css() {
    return this.stringify().css;
  }
  get map() {
    return this.stringify().map;
  }
  get messages() {
    return this.sync().messages;
  }
  get opts() {
    return this.result.opts;
  }
  get processor() {
    return this.result.processor;
  }
  get root() {
    return this.sync().root;
  }
  get [Symbol.toStringTag]() {
    return "LazyResult";
  }
  constructor(processor2, css, opts) {
    this.stringified = false;
    this.processed = false;
    let root2;
    if (typeof css === "object" && css !== null && (css.type === "root" || css.type === "document")) {
      root2 = cleanMarks(css);
    } else if (css instanceof LazyResult || css instanceof Result$2) {
      root2 = cleanMarks(css.root);
      if (css.map) {
        if (typeof opts.map === "undefined") opts.map = {};
        if (!opts.map.inline) opts.map.inline = false;
        opts.map.prev = css.map;
      }
    } else {
      let parser2 = parse$3;
      if (opts.syntax) parser2 = opts.syntax.parse;
      if (opts.parser) parser2 = opts.parser;
      if (parser2.parse) parser2 = parser2.parse;
      try {
        root2 = parser2(css, opts);
      } catch (error) {
        this.processed = true;
        this.error = error;
      }
      if (root2 && !root2[my]) {
        Container$1.rebuild(root2);
      }
    }
    this.result = new Result$2(processor2, root2, opts);
    this.helpers = { ...postcss$2, postcss: postcss$2, result: this.result };
    this.plugins = this.processor.plugins.map((plugin2) => {
      if (typeof plugin2 === "object" && plugin2.prepare) {
        return { ...plugin2, ...plugin2.prepare(this.result) };
      } else {
        return plugin2;
      }
    });
  }
  async() {
    if (this.error) return Promise.reject(this.error);
    if (this.processed) return Promise.resolve(this.result);
    if (!this.processing) {
      this.processing = this.runAsync();
    }
    return this.processing;
  }
  catch(onRejected) {
    return this.async().catch(onRejected);
  }
  finally(onFinally) {
    return this.async().finally(onFinally);
  }
  getAsyncError() {
    throw new Error("Use process(css).then(cb) to work with async plugins");
  }
  handleError(error, node2) {
    let plugin2 = this.result.lastPlugin;
    try {
      if (node2) node2.addToError(error);
      this.error = error;
      if (error.name === "CssSyntaxError" && !error.plugin) {
        error.plugin = plugin2.postcssPlugin;
        error.setMessage();
      } else if (plugin2.postcssVersion) {
        if (process.env.NODE_ENV !== "production") {
          let pluginName = plugin2.postcssPlugin;
          let pluginVer = plugin2.postcssVersion;
          let runtimeVer = this.result.processor.version;
          let a = pluginVer.split(".");
          let b = runtimeVer.split(".");
          if (a[0] !== b[0] || parseInt(a[1]) > parseInt(b[1])) {
            console.error(
              "Unknown error from PostCSS plugin. Your current PostCSS version is " + runtimeVer + ", but " + pluginName + " uses " + pluginVer + ". Perhaps this is the source of the error below."
            );
          }
        }
      }
    } catch (err) {
      if (console && console.error) console.error(err);
    }
    return error;
  }
  prepareVisitors() {
    this.listeners = {};
    let add = (plugin2, type, cb) => {
      if (!this.listeners[type]) this.listeners[type] = [];
      this.listeners[type].push([plugin2, cb]);
    };
    for (let plugin2 of this.plugins) {
      if (typeof plugin2 === "object") {
        for (let event in plugin2) {
          if (!PLUGIN_PROPS[event] && /^[A-Z]/.test(event)) {
            throw new Error(
              `Unknown event ${event} in ${plugin2.postcssPlugin}. Try to update PostCSS (${this.processor.version} now).`
            );
          }
          if (!NOT_VISITORS[event]) {
            if (typeof plugin2[event] === "object") {
              for (let filter in plugin2[event]) {
                if (filter === "*") {
                  add(plugin2, event, plugin2[event][filter]);
                } else {
                  add(
                    plugin2,
                    event + "-" + filter.toLowerCase(),
                    plugin2[event][filter]
                  );
                }
              }
            } else if (typeof plugin2[event] === "function") {
              add(plugin2, event, plugin2[event]);
            }
          }
        }
      }
    }
    this.hasListener = Object.keys(this.listeners).length > 0;
  }
  async runAsync() {
    this.plugin = 0;
    for (let i = 0; i < this.plugins.length; i++) {
      let plugin2 = this.plugins[i];
      let promise = this.runOnRoot(plugin2);
      if (isPromise(promise)) {
        try {
          await promise;
        } catch (error) {
          throw this.handleError(error);
        }
      }
    }
    this.prepareVisitors();
    if (this.hasListener) {
      let root2 = this.result.root;
      while (!root2[isClean]) {
        root2[isClean] = true;
        let stack = [toStack(root2)];
        while (stack.length > 0) {
          let promise = this.visitTick(stack);
          if (isPromise(promise)) {
            try {
              await promise;
            } catch (e) {
              let node2 = stack[stack.length - 1].node;
              throw this.handleError(e, node2);
            }
          }
        }
      }
      if (this.listeners.OnceExit) {
        for (let [plugin2, visitor] of this.listeners.OnceExit) {
          this.result.lastPlugin = plugin2;
          try {
            if (root2.type === "document") {
              let roots = root2.nodes.map(
                (subRoot) => visitor(subRoot, this.helpers)
              );
              await Promise.all(roots);
            } else {
              await visitor(root2, this.helpers);
            }
          } catch (e) {
            throw this.handleError(e);
          }
        }
      }
    }
    this.processed = true;
    return this.stringify();
  }
  runOnRoot(plugin2) {
    this.result.lastPlugin = plugin2;
    try {
      if (typeof plugin2 === "object" && plugin2.Once) {
        if (this.result.root.type === "document") {
          let roots = this.result.root.nodes.map(
            (root2) => plugin2.Once(root2, this.helpers)
          );
          if (isPromise(roots[0])) {
            return Promise.all(roots);
          }
          return roots;
        }
        return plugin2.Once(this.result.root, this.helpers);
      } else if (typeof plugin2 === "function") {
        return plugin2(this.result.root, this.result);
      }
    } catch (error) {
      throw this.handleError(error);
    }
  }
  stringify() {
    if (this.error) throw this.error;
    if (this.stringified) return this.result;
    this.stringified = true;
    this.sync();
    let opts = this.result.opts;
    let str = stringify$2;
    if (opts.syntax) str = opts.syntax.stringify;
    if (opts.stringifier) str = opts.stringifier;
    if (str.stringify) str = str.stringify;
    let rootSource = this.result.root.source;
    if (opts.map === void 0 && !(rootSource && rootSource.input && rootSource.input.map)) {
      let result2 = "";
      str(this.result.root, (i) => {
        result2 += i;
      });
      this.result.css = result2;
      return this.result;
    }
    let map = new MapGenerator$1(str, this.result.root, this.result.opts);
    let data = map.generate();
    this.result.css = data[0];
    this.result.map = data[1];
    return this.result;
  }
  sync() {
    if (this.error) throw this.error;
    if (this.processed) return this.result;
    this.processed = true;
    if (this.processing) {
      throw this.getAsyncError();
    }
    for (let plugin2 of this.plugins) {
      let promise = this.runOnRoot(plugin2);
      if (isPromise(promise)) {
        throw this.getAsyncError();
      }
    }
    this.prepareVisitors();
    if (this.hasListener) {
      let root2 = this.result.root;
      while (!root2[isClean]) {
        root2[isClean] = true;
        this.walkSync(root2);
      }
      if (this.listeners.OnceExit) {
        if (root2.type === "document") {
          for (let subRoot of root2.nodes) {
            this.visitSync(this.listeners.OnceExit, subRoot);
          }
        } else {
          this.visitSync(this.listeners.OnceExit, root2);
        }
      }
    }
    return this.result;
  }
  then(onFulfilled, onRejected) {
    if (process.env.NODE_ENV !== "production") {
      if (!("from" in this.opts)) {
        warnOnce$1(
          "Without `from` option PostCSS could generate wrong source map and will not find Browserslist config. Set it to CSS file path or to `undefined` to prevent this warning."
        );
      }
    }
    return this.async().then(onFulfilled, onRejected);
  }
  toString() {
    return this.css;
  }
  visitSync(visitors, node2) {
    for (let [plugin2, visitor] of visitors) {
      this.result.lastPlugin = plugin2;
      let promise;
      try {
        promise = visitor(node2, this.helpers);
      } catch (e) {
        throw this.handleError(e, node2.proxyOf);
      }
      if (node2.type !== "root" && node2.type !== "document" && !node2.parent) {
        return true;
      }
      if (isPromise(promise)) {
        throw this.getAsyncError();
      }
    }
  }
  visitTick(stack) {
    let visit = stack[stack.length - 1];
    let { node: node2, visitors } = visit;
    if (node2.type !== "root" && node2.type !== "document" && !node2.parent) {
      stack.pop();
      return;
    }
    if (visitors.length > 0 && visit.visitorIndex < visitors.length) {
      let [plugin2, visitor] = visitors[visit.visitorIndex];
      visit.visitorIndex += 1;
      if (visit.visitorIndex === visitors.length) {
        visit.visitors = [];
        visit.visitorIndex = 0;
      }
      this.result.lastPlugin = plugin2;
      try {
        return visitor(node2.toProxy(), this.helpers);
      } catch (e) {
        throw this.handleError(e, node2);
      }
    }
    if (visit.iterator !== 0) {
      let iterator = visit.iterator;
      if (visit.descending) {
        visit.descending = false;
        node2.indexes[iterator] += 1;
      }
      let child;
      while (child = node2.nodes[node2.indexes[iterator]]) {
        if (!child[isClean]) {
          child[isClean] = true;
          visit.descending = true;
          stack.push(toStack(child));
          return;
        }
        node2.indexes[iterator] += 1;
      }
      visit.iterator = 0;
      delete node2.indexes[iterator];
    }
    let events = visit.events;
    while (visit.eventIndex < events.length) {
      let event = events[visit.eventIndex];
      visit.eventIndex += 1;
      if (event === CHILDREN) {
        if (node2.nodes && node2.nodes.length) {
          node2[isClean] = true;
          visit.iterator = node2.getIterator();
        }
        return;
      } else if (this.listeners[event]) {
        visit.visitors = this.listeners[event];
        return;
      }
    }
    stack.pop();
  }
  walkSync(node2) {
    node2[isClean] = true;
    let stack = [{ eventIndex: 0, events: getEvents(node2), iterator: 0, node: node2 }];
    while (stack.length > 0) {
      let visit = stack[stack.length - 1];
      let visitNode = visit.node;
      if (visit.iterator !== 0) {
        let iterator = visit.iterator;
        if (visit.descending) {
          visit.descending = false;
          visitNode.indexes[iterator] += 1;
        }
        let child;
        let descended = false;
        while (child = visitNode.nodes[visitNode.indexes[iterator]]) {
          if (!child[isClean]) {
            child[isClean] = true;
            visit.descending = true;
            stack.push({
              eventIndex: 0,
              events: getEvents(child),
              iterator: 0,
              node: child
            });
            descended = true;
            break;
          }
          visitNode.indexes[iterator] += 1;
        }
        if (descended) continue;
        visit.iterator = 0;
        delete visitNode.indexes[iterator];
      }
      if (visit.eventIndex < visit.events.length) {
        let event = visit.events[visit.eventIndex];
        visit.eventIndex += 1;
        if (event === CHILDREN) {
          if (visitNode.nodes && visitNode.nodes.length) {
            visit.iterator = visitNode.getIterator();
          }
        } else {
          let visitors = this.listeners[event];
          if (visitors) {
            if (this.visitSync(visitors, visitNode.toProxy())) stack.pop();
          }
        }
        continue;
      }
      stack.pop();
    }
  }
  warnings() {
    return this.sync().warnings();
  }
};
LazyResult$2.registerPostcss = (dependant) => {
  postcss$2 = dependant;
};
var lazyResult = LazyResult$2;
LazyResult$2.default = LazyResult$2;
Root$2.registerLazyResult(LazyResult$2);
Document$2.registerLazyResult(LazyResult$2);
let MapGenerator2 = mapGenerator;
let parse$2 = parse_1;
let Result$1 = result;
let stringify$1 = stringify_1;
let warnOnce2 = warnOnce$2;
let NoWorkResult$1 = class NoWorkResult {
  get content() {
    return this.result.css;
  }
  get css() {
    return this.result.css;
  }
  get map() {
    return this.result.map;
  }
  get messages() {
    return [];
  }
  get opts() {
    return this.result.opts;
  }
  get processor() {
    return this.result.processor;
  }
  get root() {
    if (this._root) {
      return this._root;
    }
    let root2;
    let parser2 = parse$2;
    try {
      root2 = parser2(this._css, this._opts);
    } catch (error) {
      this.error = error;
    }
    if (this.error) {
      throw this.error;
    } else {
      this._root = root2;
      return root2;
    }
  }
  get [Symbol.toStringTag]() {
    return "NoWorkResult";
  }
  constructor(processor2, css, opts) {
    css = css.toString();
    this.stringified = false;
    this._processor = processor2;
    this._css = css;
    this._opts = opts;
    this._map = void 0;
    let str = stringify$1;
    this.result = new Result$1(this._processor, void 0, this._opts);
    this.result.css = css;
    let self = this;
    Object.defineProperty(this.result, "root", {
      get() {
        return self.root;
      }
    });
    let map = new MapGenerator2(str, void 0, this._opts, css);
    if (map.isMap()) {
      let [generatedCSS, generatedMap] = map.generate();
      if (generatedCSS) {
        this.result.css = generatedCSS;
      }
      if (generatedMap) {
        this.result.map = generatedMap;
      }
    } else {
      map.clearAnnotation();
      this.result.css = map.css;
    }
  }
  async() {
    if (this.error) return Promise.reject(this.error);
    return Promise.resolve(this.result);
  }
  catch(onRejected) {
    return this.async().catch(onRejected);
  }
  finally(onFinally) {
    return this.async().finally(onFinally);
  }
  sync() {
    if (this.error) throw this.error;
    return this.result;
  }
  then(onFulfilled, onRejected) {
    if (process.env.NODE_ENV !== "production") {
      if (!("from" in this._opts)) {
        warnOnce2(
          "Without `from` option PostCSS could generate wrong source map and will not find Browserslist config. Set it to CSS file path or to `undefined` to prevent this warning."
        );
      }
    }
    return this.async().then(onFulfilled, onRejected);
  }
  toString() {
    return this._css;
  }
  warnings() {
    return [];
  }
};
var noWorkResult = NoWorkResult$1;
NoWorkResult$1.default = NoWorkResult$1;
let Document$1 = document$1;
let LazyResult$1 = lazyResult;
let NoWorkResult2 = noWorkResult;
let Root$1 = root;
let Processor$1 = class Processor {
  constructor(plugins = []) {
    this.version = "8.5.33";
    this.plugins = this.normalize(plugins);
  }
  normalize(plugins) {
    let normalized = [];
    for (let i of plugins) {
      if (i.postcss === true) {
        i = i();
      } else if (i.postcss) {
        i = i.postcss;
      }
      if (typeof i === "object" && Array.isArray(i.plugins)) {
        normalized = normalized.concat(i.plugins);
      } else if (typeof i === "object" && i.postcssPlugin) {
        normalized.push(i);
      } else if (typeof i === "function") {
        normalized.push(i);
      } else if (typeof i === "object" && (i.parse || i.stringify)) {
        if (process.env.NODE_ENV !== "production") {
          throw new Error(
            "PostCSS syntaxes cannot be used as plugins. Instead, please use one of the syntax/parser/stringifier options as outlined in your PostCSS runner documentation."
          );
        }
      } else {
        throw new Error(i + " is not a PostCSS plugin");
      }
    }
    return normalized;
  }
  process(css, opts = {}) {
    if (!this.plugins.length && !opts.parser && !opts.stringifier && !opts.syntax) {
      return new NoWorkResult2(this, css, opts);
    } else {
      return new LazyResult$1(this, css, opts);
    }
  }
  use(plugin2) {
    this.plugins = this.plugins.concat(this.normalize([plugin2]));
    return this;
  }
};
var processor = Processor$1;
Processor$1.default = Processor$1;
Root$1.registerProcessor(Processor$1);
Document$1.registerProcessor(Processor$1);
let AtRule2 = atRule;
let Comment2 = comment;
let Container2 = container;
let CssSyntaxError2 = cssSyntaxError;
let Declaration2 = declaration;
let Document2 = document$1;
let fromJSON = fromJSON_1;
let Input2 = input;
let LazyResult2 = lazyResult;
let list = list_1;
let Node$1 = node;
let parse$1 = parse_1;
let Processor2 = processor;
let Result2 = result;
let Root2 = root;
let Rule2 = rule;
let stringify = stringify_1;
let Warning2 = warning;
function postcss(...plugins) {
  if (plugins.length === 1 && Array.isArray(plugins[0])) {
    plugins = plugins[0];
  }
  return new Processor2(plugins);
}
postcss.plugin = function plugin(name, initializer) {
  let warningPrinted = false;
  function creator(...args) {
    if (console && console.warn && !warningPrinted) {
      warningPrinted = true;
      console.warn(
        name + ": postcss.plugin was deprecated. Migration guide:\nhttps://evilmartians.com/chronicles/postcss-8-plugin-migration"
      );
      if (process.env.LANG && process.env.LANG.startsWith("zh")) {
        console.warn(
          name + ": 里面 postcss.plugin 被弃用. 迁移指南:\nhttps://www.w3ctech.com/topic/2226"
        );
      }
    }
    let transformer = initializer(...args);
    transformer.postcssPlugin = name;
    transformer.postcssVersion = new Processor2().version;
    return transformer;
  }
  let cache;
  Object.defineProperty(creator, "postcss", {
    get() {
      if (!cache) cache = creator();
      return cache;
    }
  });
  creator.process = function(css, processOpts, pluginOpts) {
    return postcss([creator(pluginOpts)]).process(css, processOpts);
  };
  return creator;
};
postcss.stringify = stringify;
postcss.parse = parse$1;
postcss.fromJSON = fromJSON;
postcss.list = list;
postcss.comment = (defaults) => new Comment2(defaults);
postcss.atRule = (defaults) => new AtRule2(defaults);
postcss.decl = (defaults) => new Declaration2(defaults);
postcss.rule = (defaults) => new Rule2(defaults);
postcss.root = (defaults) => new Root2(defaults);
postcss.document = (defaults) => new Document2(defaults);
postcss.CssSyntaxError = CssSyntaxError2;
postcss.Declaration = Declaration2;
postcss.Container = Container2;
postcss.Processor = Processor2;
postcss.Document = Document2;
postcss.Comment = Comment2;
postcss.Warning = Warning2;
postcss.AtRule = AtRule2;
postcss.Result = Result2;
postcss.Input = Input2;
postcss.Rule = Rule2;
postcss.Root = Root2;
postcss.Node = Node$1;
LazyResult2.registerPostcss(postcss);
var postcss_1 = postcss;
postcss.default = postcss;
const postcss$1 = /* @__PURE__ */ getDefaultExportFromCjs(postcss_1);
postcss$1.stringify;
postcss$1.fromJSON;
postcss$1.plugin;
postcss$1.parse;
postcss$1.list;
postcss$1.document;
postcss$1.comment;
postcss$1.atRule;
postcss$1.rule;
postcss$1.decl;
postcss$1.root;
postcss$1.CssSyntaxError;
postcss$1.Declaration;
postcss$1.Container;
postcss$1.Processor;
postcss$1.Document;
postcss$1.Comment;
postcss$1.Warning;
postcss$1.AtRule;
postcss$1.Result;
postcss$1.Input;
postcss$1.Rule;
postcss$1.Root;
postcss$1.Node;
const decorativePseudo = /::(?:before|after)\s*$/;
function sourceEditingCssErrors(css) {
  let root2;
  try {
    root2 = postcss$1.parse(css);
  } catch {
    return ["Source CSS is not valid CSS."];
  }
  const errors = [];
  root2.walkAtRules((rule2) => {
    if (rule2.name.toLowerCase() !== "media") errors.push(`CSS @${rule2.name} is not supported.`);
  });
  root2.walkRules((rule2) => {
    var _a;
    if (((_a = rule2.parent) == null ? void 0 : _a.type) === "rule") errors.push("Nested CSS rules are not supported by live editing.");
    for (const selector of rule2.selectors) {
      if (!/^\.movcues-widget(?:\b|[.#:[>+~\s])/.test(selector.trim())) errors.push(`Unscoped selector: ${selector}`);
      if (selector.replace(decorativePseudo, "").includes("::") || /#[A-Za-z_-]/.test(selector) || selector.length > 512) errors.push(`Editable selectors must use classes/attributes, without IDs or unsupported pseudo-elements: ${selector}`);
    }
  });
  root2.walkDecls((decl) => {
    var _a;
    const property = decl.prop.toLowerCase(), value = decl.value.trim().toLowerCase();
    if (/^(?:animation|transition)(?:-|$)/.test(property) || ["behavior", "-moz-binding"].includes(property) || /expression\s*\(|javascript\s*:|url\s*\(/i.test(value)) errors.push(`Unsafe or unsupported CSS declaration: ${property}`);
    const emptyDecoration = ((_a = decl.parent) == null ? void 0 : _a.type) === "rule" && decl.parent.selectors.every((selector) => decorativePseudo.test(selector)) && /^(?:""|'')$/.test(value);
    if (property === "position" && /^(absolute|fixed)$/.test(value) || property === "order" && value !== "0" || property === "flex-direction" && value.includes("reverse") || property === "grid-auto-flow" && value.includes("dense") || property === "content" && !["normal", "none"].includes(value) && !emptyDecoration) errors.push(`Visual ordering/layout is not supported for live editing: ${property}: ${value}`);
  });
  return [...new Set(errors)];
}
class SourceStyles {
  constructor(css, widget) {
    this.widget = widget;
    this.root = postcss$1.parse(css);
  }
  toString() {
    return this.root.toString();
  }
  append(node2) {
    this.root.append(node2);
  }
  responsiveStack(element, enabled) {
    var _a;
    if (!enabled) {
      element.removeAttribute("data-movcues-responsive-stack");
      return;
    }
    element.dataset.movcuesResponsiveStack = "true";
    const identity = element.dataset.movcuesNodeId ? `data-movcues-node-id="${element.dataset.movcuesNodeId}"` : `data-movcues-block-id="${element.dataset.movcuesBlockId}"`;
    const marker = `[${identity}][data-movcues-responsive-stack="true"]`;
    const selector = element === this.widget ? `.movcues-widget${marker}` : `.movcues-widget ${marker}`;
    let media = this.root.nodes.find((node2) => node2.type === "atrule" && node2.name === "media" && node2.params === "(max-width:480px)");
    if (!media) {
      media = postcss$1.atRule({ name: "media", params: "(max-width:480px)" });
      this.root.append(media);
    }
    if ((_a = media.nodes) == null ? void 0 : _a.some((node2) => node2.type === "rule" && node2.selector === selector)) return;
    const rule2 = postcss$1.rule({ selector });
    rule2.append(postcss$1.decl({ prop: "display", value: "flex", important: true }), postcss$1.decl({ prop: "flex-direction", value: "column", important: true }));
    media.append(rule2);
  }
  removeIdentities(ids) {
    if (!ids.length) return;
    this.root.walkRules((rule2) => {
      const selectors = rule2.selectors.filter((selector) => !ids.some((id) => ["node", "block"].some((key) => {
        const marker = `[data-movcues-${key}-id="${id}"]`, count = selector.split(marker).length - 1;
        return count > 0 && (selector === `.movcues-widget ${marker.repeat(count)}` || selector === `.movcues-widget${marker.repeat(count)}`);
      })));
      if (!selectors.length) rule2.remove();
      else if (selectors.length !== rule2.selectors.length) rule2.selectors = selectors;
    });
  }
  active(rule2) {
    let parent = rule2.parent;
    while (parent && parent.type !== "root") {
      if (parent.type === "atrule" && parent.name === "media" && typeof matchMedia === "function" && !matchMedia(parent.params).matches) return false;
      if (parent.type === "atrule" && parent.name === "media" && typeof matchMedia !== "function") return false;
      parent = parent.parent;
    }
    return true;
  }
  matches(rule2, element) {
    try {
      return rule2.selectors.some((selector) => element.matches(selector));
    } catch {
      throw new Error(`Cannot safely inspect CSS selector: ${rule2.selector}`);
    }
  }
  value(element, property) {
    let value;
    this.root.walkRules((rule2) => {
      if (!this.active(rule2) || !this.matches(rule2, element)) return;
      const declaration2 = document.createElement("span").style;
      rule2.walkDecls((decl) => declaration2.setProperty(decl.prop, decl.value, decl.important ? "important" : ""));
      value = declaration2.getPropertyValue(property) || value;
    });
    if (!value && element.parentElement && ["color", "font-size", "font-weight", "line-height", "text-align"].includes(property)) return this.value(element.parentElement, property);
    return value;
  }
  set(element, property, value) {
    var _a;
    const rules = [];
    this.root.walkRules((rule2) => {
      if (this.matches(rule2, element)) rules.push(rule2);
    });
    const declares = (rule2) => rule2.nodes.some((node2) => node2.type === "decl" && (node2.prop === property || isShorthandFor(node2.prop, property)));
    const active = rules.filter((rule2) => this.active(rule2));
    const responsive = active.filter((rule2) => {
      var _a2;
      return ((_a2 = rule2.parent) == null ? void 0 : _a2.type) === "atrule" && declares(rule2);
    });
    const scope = ((_a = responsive[responsive.length - 1]) == null ? void 0 : _a.parent) ?? this.root;
    const scoped = active.filter((rule2) => rule2.parent === scope);
    const key = element.dataset.movcuesBlockId ? "data-movcues-block-id" : "data-movcues-node-id", id = element.getAttribute(key);
    const marker = `[${key}="${id}"]`;
    const all = [this.widget, ...Array.from(this.widget.querySelectorAll("*"))];
    const isolated = scoped.filter((rule2) => all.filter((candidate) => this.matches(rule2, candidate)).length === 1);
    const declaring = active.filter(declares);
    let target = declaring.length === 1 && isolated.includes(declaring[0]) ? declaring[0] : declaring.length === 0 ? isolated[isolated.length - 1] : void 0;
    if (!target) {
      const isDedicated = (rule2) => {
        const count = rule2.selector.split(marker).length - 1;
        return count > 0 && rule2.selector === (element === this.widget ? ".movcues-widget" : ".movcues-widget ") + marker.repeat(count);
      };
      target = scoped.find(isDedicated);
      const specificityBound = Math.max(1, ...active.filter((rule2) => rule2 !== target).map((rule2) => (rule2.selector.match(/[.[:]/g) ?? []).length + 1));
      const selector = (element === this.widget ? ".movcues-widget" : ".movcues-widget ") + marker.repeat(specificityBound);
      if (target) target.selector = selector;
      else {
        target = postcss$1.rule({ selector });
        scope.append(target);
      }
    }
    let declaration2;
    target.walkDecls(property, (decl) => {
      declaration2 = decl;
    });
    const important = active.some((rule2) => rule2.nodes.some((node2) => node2.type === "decl" && node2.important && (node2.prop === property || isShorthandFor(node2.prop, property))));
    if (declaration2) {
      declaration2.value = value;
      declaration2.important || (declaration2.important = important);
    } else target.append(postcss$1.decl({ prop: property, value, important }));
  }
}
function isShorthandFor(shorthand, property) {
  return shorthand === "font" && (property.startsWith("font-") || property === "line-height") || ["padding", "margin", "border", "background", "flex"].some((group) => shorthand === group && property.startsWith(`${group}-`));
}
function remapSourceSelector(selector, attribute, ids) {
  for (const [before, after] of ids) for (const quote of ['"', "'", ""]) selector = selector.split(`[${attribute}=${quote}${before}${quote}]`).join(`[${attribute}=${quote}${after}${quote}]`);
  return selector;
}
function parse(html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  return template;
}
function validateSourceMarkup(operation, options) {
  var _a, _b;
  const errors = [];
  if (operation.widthPx !== void 0 && (options.widgetType !== "modal" || !Number.isInteger(operation.widthPx) || operation.widthPx < 320 || operation.widthPx > 960)) errors.push("Modal width must be a whole number from 320 to 960px.");
  if (operation.html.length > 1e5 || operation.css.length > 1e5) errors.push("Source proposal is too large.");
  if (safeScopedBuilderCss(operation.css) === null) errors.push("Source CSS is unsafe or contains an unscoped selector.");
  const template = parse(operation.html), elements = Array.from(template.content.querySelectorAll("*"));
  for (const element of elements) {
    if (!BUILDER_ALLOWED_TAGS.has(element.tagName) && !(options.survey && BUILDER_SURVEY_INPUT_TAGS.has(element.tagName))) errors.push(`Unsupported element: ${element.tagName.toLowerCase()}`);
    for (const attribute of Array.from(element.attributes)) if (!BUILDER_ALLOWED_ATTRIBUTES.has(attribute.name) || /^on/i.test(attribute.name)) errors.push(`Unsupported attribute: ${attribute.name}`);
    if (element instanceof HTMLImageElement && !builderImageUrlIsSafe(element.getAttribute("src") ?? "")) errors.push("Unsafe image URL.");
    if (element instanceof HTMLAnchorElement && !builderLinkUrlIsSafe(element.getAttribute("href") ?? "")) errors.push("Unsafe link URL.");
    if (element instanceof HTMLInputElement && !builderInputTypeIsSafe(element.type)) errors.push("Unsafe input type.");
  }
  const roots = elements.filter((element) => element.classList.contains("movcues-widget"));
  if (roots.length !== 1) errors.push("Source HTML must contain exactly one .movcues-widget root.");
  const topLevelElements = Array.from(template.content.children);
  if (topLevelElements.length !== 1 || topLevelElements[0] !== roots[0] || Array.from(template.content.childNodes).some((node2) => {
    var _a2;
    return node2.nodeType === Node.TEXT_NODE && ((_a2 = node2.textContent) == null ? void 0 : _a2.trim());
  })) errors.push("The .movcues-widget root must be the sole top-level element.");
  if (((_a = roots[0]) == null ? void 0 : _a.dataset.movcuesWidgetType) !== options.widgetType) errors.push("The widget root type cannot be changed.");
  if (roots[0] && !roots[0].dataset.movcuesDocumentVersion) errors.push("The widget root document version must be preserved.");
  const ids = elements.map((element) => element.id).filter(Boolean);
  if (new Set(ids).size !== ids.length) errors.push("Source HTML contains duplicate IDs.");
  const buttons = elements.filter((element) => element instanceof HTMLButtonElement && !element.dataset.movcuesSurveyAction && !element.dataset.movcuesOptionId && !element.dataset.movcuesChecklistRole && !element.dataset.movcuesChecklistItemRole);
  const actionIds = buttons.map((button) => button.dataset.movcuesActionId ?? "");
  if (actionIds.some((value) => !ORDINARY_ACTION_ID_PATTERN.test(value)) || new Set(actionIds).size !== actionIds.length) errors.push("Every ordinary button needs one unique valid action ID.");
  const bindings = Object.keys(operation.actionBindings);
  if (bindings.length !== actionIds.length || actionIds.some((value) => !(value in operation.actionBindings))) errors.push("Button actions and action bindings must match exactly.");
  if (buttons.some((button) => isRuntimeOwnedCloseControl(button, operation.actionBindings[button.dataset.movcuesActionId ?? ""]))) errors.push("Do not include an icon-only close button in authored HTML; the runtime supplies the dismiss control.");
  for (const action of Object.values(operation.actionBindings)) errors.push(...ordinaryButtonActionErrors(action, options.guide ? "guide" : "widget"));
  if (options.survey) {
    for (const question of options.survey.questions) {
      const matches = elements.filter((element) => element.dataset.movcuesQuestionId === question.id);
      if (matches.length !== 1 || matches[0].dataset.movcuesQuestionType !== question.type) errors.push(`Survey question ${question.id} was changed or removed.`);
    }
    if (elements.filter((element) => element.hasAttribute("data-movcues-survey-controls")).length !== 1 || elements.filter((element) => element.dataset.movcuesSurveyAction === "submit").length !== 1) errors.push("Survey controls and submission must be preserved.");
  }
  if (options.checklist) {
    const taskElements = elements.filter((element) => element.hasAttribute("data-movcues-checklist-item-id") || element.dataset.movcuesChecklistRole === "item");
    const taskIds = taskElements.map((element) => element.dataset.movcuesChecklistItemId ?? "");
    if (taskElements.some((element) => element.tagName !== "BUTTON" || element.dataset.movcuesChecklistRole !== "item")) errors.push("Checklist task components must use canonical button/item semantics.");
    if (taskIds.length !== options.checklist.items.length || taskIds.some((id) => !options.checklist.items.some((item) => item.id === id))) errors.push("Checklist source task identities must match the canonical items exactly.");
    for (const role of ["root", "title", "items", "progress", "launcher-label", "remaining-count", "completion-title", "completion-description", "completion-acknowledge"]) if (elements.filter((element) => element.dataset.movcuesChecklistRole === role).length !== 1) errors.push(`Checklist role ${role} must be preserved.`);
    for (const item of options.checklist.items) if (elements.filter((element) => element.dataset.movcuesChecklistItemId === item.id).length !== 1) errors.push(`Checklist item ${item.id} must be preserved.`);
  }
  if (options.editable && roots[0]) errors.push(...sourceEditabilityErrors(sourceElement(roots[0]), options.previousHtml && parse(options.previousHtml).content.firstElementChild ? sourceElement(parse(options.previousHtml).content.firstElementChild) : void 0, (_b = options.survey) == null ? void 0 : _b.questions), ...sourceEditingCssErrors(operation.css));
  return [...new Set(errors)];
}
function applySourceMarkup(builder, content, operation, options) {
  const errors = validateSourceMarkup(operation, { ...options, editable: true, previousHtml: options.previousHtml ?? builder.html });
  if (errors.length) throw new Error(errors.join(" "));
  const previous = builder.projectData.movcues && typeof builder.projectData.movcues === "object" ? builder.projectData.movcues : {};
  builder.html = operation.html;
  builder.css = operation.css;
  builder.projectData = { ...builder.projectData, movcues: { ...previous, authoringSurface: "source", sourceVersion: 1, sourceEditabilityVersion: SOURCE_EDITABILITY.version, actionBindings: structuredClone(operation.actionBindings) } };
  const template = parse(operation.html), heading = template.content.querySelector('[data-movcues-content="heading"]'), body = template.content.querySelector('[data-movcues-content="body"]');
  if (heading) content.heading = (heading.textContent ?? "").trim().slice(0, 500);
  if (body) content.body = (body.textContent ?? "").trim().slice(0, 1e4);
}
function sourceContext(builder, guide) {
  const movcues = builder.projectData.movcues && typeof builder.projectData.movcues === "object" ? builder.projectData.movcues : {};
  return { html: builder.html, css: builder.css, authoringSurface: movcues.authoringSurface === "source" ? "source" : "onsite", actionBindings: structuredClone(movcues.actionBindings ?? {}), supportedActions: ordinaryButtonActionsFor(guide ? "guide" : "widget").map((action) => action.type) };
}
function isRuntimeOwnedCloseControl(button, binding) {
  const icon = (button.textContent ?? "").replace(/\s+/g, "");
  if (!/^(?:x|\u00d7|\u2715|\u2716)$/i.test(icon)) return false;
  const accessibleName = `${button.getAttribute("aria-label") ?? ""} ${button.title}`;
  return (binding == null ? void 0 : binding.type) === "dismiss" || /\b(?:close|dismiss)\b/i.test(accessibleName);
}
function aiDocumentContext(value) {
  const clone = structuredClone(value);
  const visit = (node2) => {
    if (Array.isArray(node2)) {
      node2.forEach(visit);
      return;
    }
    if (!node2 || typeof node2 !== "object") return;
    for (const [key, item] of Object.entries(node2)) {
      if (key === "src" && typeof item === "string" && /^data:image\//i.test(item)) {
        node2[key] = `[inline image data omitted from structured context; ${item.length} characters; preserve the image from source HTML]`;
      } else visit(item);
    }
  };
  visit(clone);
  return clone;
}
function isSourceAuthored(builder) {
  const movcues = builder == null ? void 0 : builder.projectData.movcues;
  return Boolean(movcues && typeof movcues === "object" && movcues.authoringSurface === "source");
}
function sourceElement(element) {
  return { tag: element.tagName.toLowerCase(), attrs: Object.fromEntries(Array.from(element.attributes, (attr) => [attr.name, attr.value])), text: Array.from(element.childNodes).filter((node2) => node2.nodeType === Node.TEXT_NODE).map((node2) => node2.textContent ?? "").join(""), children: Array.from(element.children, sourceElement) };
}
const checklistCopy = (value) => ({ title: value.title, description: value.description ?? "", "launcher-label": value.title, "remaining-count": "", "completion-title": value.completionMessage.title, "completion-description": value.completionMessage.description ?? "" });
const escapeChecklist = (value) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const CHECKLIST_CELL_CSS = '.movcues-widget--checklist{width:360px;max-width:calc(100vw - 32px);max-height:calc(100dvh - 32px);overflow:auto;background:var(--movcues-bg,#fff);color:var(--movcues-fg,#111827);border:1px solid var(--movcues-border,#e2e8f0);border-radius:var(--movcues-theme-radius,12px);box-shadow:var(--movcues-theme-shadow,0 12px 40px #0f172a24);font:14px/1.4 var(--movcues-font-body,ui-sans-serif,system-ui)}.movcues-widget [data-movcues-checklist-view]:not(.is-active){display:none!important}.movcues-widget--checklist:has([data-movcues-checklist-view="launcher"].is-active){width:220px}.movcues-widget .movcues-checklist__item{display:flex;align-items:flex-start;gap:10px;width:100%;padding:10px;border:1px solid var(--movcues-border,#e2e8f0);border-radius:var(--movcues-button-radius,8px);background:var(--movcues-surface,#f8fafc);color:inherit;text-align:left;cursor:pointer;font:inherit}.movcues-widget .movcues-checklist__copy{display:grid;gap:3px}.movcues-widget [data-movcues-checklist-item-role="title"]{font-weight:600}.movcues-widget [data-movcues-checklist-item-role="description"]{font-size:.9em;color:var(--movcues-muted,#64748b)}.movcues-widget [data-movcues-checklist-item-role="state"]{display:grid;place-items:center;flex:none;width:22px;height:22px;border:1px solid #94a3b8;border-radius:50%;color:transparent}.movcues-widget [data-state="completed"] [data-movcues-checklist-item-role="state"]{background:#16a34a;border-color:#16a34a;color:#fff}.movcues-widget [data-state="locked"]{opacity:.5;cursor:not-allowed}.movcues-widget .movcues-checklist-progress-track{height:4px;border-radius:4px;background:#e2e8f0;overflow:hidden}.movcues-widget .movcues-checklist-progress-fill{display:block;height:100%;width:var(--movcues-checklist-progress,0%);background:var(--movcues-primary,#2563eb)}.movcues-widget .movcues-checklist-control{border:1px solid var(--movcues-border,#cbd5e1);border-radius:var(--movcues-button-radius,6px);padding:6px 10px;background:var(--movcues-surface,#fff);color:inherit;cursor:pointer;font:inherit}.movcues-widget [data-movcues-checklist-role="completion-acknowledge"]{background:var(--movcues-primary,#2563eb);border-color:var(--movcues-primary,#2563eb);color:var(--movcues-primary-fg,#fff)}.movcues-widget [data-movcues-checklist-view="launcher"]{cursor:pointer}.movcues-widget [hidden]{display:none!important}';
const QUESTION_TYPES = ["single_choice", "multiple_choice", "short_text", "long_text", "rating", "nps"];
function surveyQuestionMarkup(question, blockId) {
  const label = escape(question.label);
  let controls;
  if (question.type === "short_text" || question.type === "long_text") {
    const attrs = `class="movcues-survey-input" data-movcues-question-input aria-label="${label}" placeholder="${escape(question.placeholder ?? "")}" maxlength="${question.maxLength ?? 1e4}"${question.required ? ' aria-required="true"' : ""}`;
    controls = question.type === "short_text" ? `<input type="text" ${attrs}>` : `<textarea ${attrs}></textarea>`;
  } else {
    const options = question.type === "rating" || question.type === "nps" ? Array.from({ length: question.type === "nps" ? 11 : question.max - question.min + 1 }, (_, index) => {
      const value = String(index + (question.type === "nps" ? 0 : question.min));
      return { id: value, label: value };
    }) : question.options;
    controls = `<div class="movcues-survey-options">${options.map((option) => `<button type="button" class="movcues-survey-option" data-movcues-option-id="${escape(option.id)}" aria-pressed="false">${escape(option.label)}</button>`).join("")}</div>`;
  }
  return `<div class="movcues-block movcues-survey-question" data-movcues-block-id="${escape(blockId)}" data-movcues-question-id="${escape(question.id)}" data-movcues-question-type="${question.type}"><p class="movcues-survey-question__label">${label}${question.required ? " *" : ""}</p>${controls}</div>`;
}
function surveyControlsMarkup(blockId, label) {
  return `<div class="movcues-block movcues-survey-footer" data-movcues-block-id="${escape(blockId)}" data-movcues-survey-controls="onsite"><div data-movcues-survey-progress><span>Progress</span><span data-movcues-survey-progress-bar></span></div><p class="movcues-survey-validation" role="alert"></p><div class="movcues-survey-actions"><button type="button" data-movcues-survey-action="back">Back</button><button type="button" data-movcues-survey-action="next">Next</button><button type="button" data-movcues-survey-action="submit">${escape(label)}</button></div></div>`;
}
const SURVEY_CELL_CSS = ".movcues-widget .movcues-survey-question__label{margin:0 0 8px;font-weight:600}.movcues-widget .movcues-survey-options{display:flex;flex-wrap:wrap;gap:6px}.movcues-widget .movcues-survey-option,.movcues-widget [data-movcues-survey-action]{min-height:36px;border:1px solid #cbd5e1;border-radius:6px;background:#fff;color:inherit;padding:8px 12px;font:inherit;cursor:pointer}.movcues-widget .movcues-survey-option.is-selected{border-color:var(--movcues-primary);background:color-mix(in srgb,var(--movcues-primary) 12%,white)}.movcues-widget .movcues-survey-input{box-sizing:border-box;width:100%;min-width:0;min-height:36px;border:1px solid #cbd5e1;border-radius:6px;padding:8px;font:inherit}.movcues-widget textarea.movcues-survey-input{min-height:84px;resize:vertical}.movcues-widget .movcues-survey-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px}.movcues-widget .movcues-survey-footer{width:100%}.movcues-widget [data-movcues-survey-progress]{font-size:12px;margin-bottom:8px}.movcues-widget [data-movcues-survey-progress-bar]{display:block;height:3px;background:var(--movcues-primary);margin-top:5px}.movcues-widget .movcues-survey-validation{color:#b91c1c;font-size:12px}.movcues-widget .movcues-survey-question.has-error{outline:2px solid #dc2626;outline-offset:4px}";
function surveyQuestionErrors(questions) {
  var _a, _b, _c;
  if (!Array.isArray(questions) || questions.length > 20) return ["A Survey step supports at most 20 questions."];
  const errors = [], ids = /* @__PURE__ */ new Set();
  for (const question of questions) {
    if (!question || !QUESTION_TYPES.includes(question.type)) {
      errors.push("Unsupported Survey question type.");
      continue;
    }
    if (!question.id || question.id.length > 64 || ids.has(question.id)) errors.push("Question IDs must be unique and contain 1–64 characters.");
    ids.add(question.id);
    if (!((_a = question.label) == null ? void 0 : _a.trim()) || question.label.length > 500) errors.push("Question labels must contain 1–500 characters.");
    if (question.required !== void 0 && typeof question.required !== "boolean") errors.push("Required must be a boolean.");
    if (question.type === "single_choice" || question.type === "multiple_choice") {
      if (!Array.isArray(question.options) || !question.options.length || question.options.length > 20) errors.push("Choice questions need 1–20 options.");
      else {
        const optionIds = /* @__PURE__ */ new Set();
        for (const option of question.options) {
          if (!option.id || option.id.length > 64 || optionIds.has(option.id) || !((_b = option.label) == null ? void 0 : _b.trim()) || option.label.length > 200) errors.push("Options need unique IDs and nonempty labels (up to 200 characters).");
          optionIds.add(option.id);
        }
      }
    } else if (question.type === "rating" && (!Number.isInteger(question.min) || !Number.isInteger(question.max) || question.min < 0 || question.max > 100 || question.max <= question.min || question.max - question.min > 20)) errors.push("Rating needs an ascending range of at most 21 values between 0 and 100.");
    else if ((question.type === "short_text" || question.type === "long_text") && (question.maxLength !== void 0 && (!Number.isInteger(question.maxLength) || question.maxLength < 1 || question.maxLength > 1e4) || (((_c = question.placeholder) == null ? void 0 : _c.length) ?? 0) > 500)) errors.push("Text limit must be 1–10,000 and placeholder at most 500 characters.");
  }
  return errors;
}
function escape(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
const ONSITE_LIMITS = {
  maxDepth: 8,
  maxNodes: 120,
  maxRichText: 1e4,
  maxImageUrl: 2e3,
  maxInlineImage: 65536,
  maxSerializedBytes: 25e4,
  minFixedSize: 24,
  maxFixedSize: 1200
};
const ID_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{2,63}$/;
const COLOR_PATTERN = /^(#[0-9a-f]{3,8}|(?:rgb|hsl)a?\([0-9.,%\s-]+\)|[a-z]{1,20})$/i;
const SAFE_INLINE_TAGS = /* @__PURE__ */ new Set(["BR", "STRONG", "EM", "U", "A", "UL", "OL", "LI"]);
const ICONS = { check: "✓", star: "★", info: "ℹ", warning: "⚠", sparkles: "✦", arrow: "→", heart: "♥", rocket: "🚀" };
let idSequence = 0;
function onsiteId(prefix = "cell") {
  idSequence = (idSequence + 1) % 65535;
  const random = typeof crypto !== "undefined" && "getRandomValues" in crypto ? Array.from(crypto.getRandomValues(new Uint32Array(2))).map((value) => value.toString(36)).join("") : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${random}${idSequence.toString(36)}`.slice(0, 64);
}
function emptyCell(block) {
  return { type: "cell", id: onsiteId("cell"), direction: "column", sizing: { mode: "flexible", weight: 1 }, align: "stretch", justify: "start", gap: 12, padding: { top: 0, right: 0, bottom: 0, left: 0 }, ...block ? { block } : {} };
}
function createBlock(type, guide = false) {
  const id = onsiteId("block");
  if (type.startsWith("checklist_")) throw new Error("Insert a structured Checklist component.");
  if (type === "question") throw new Error("Insert a canonical Survey question first.");
  if (type === "survey_controls") return { id, type };
  if (type === "heading") return { id, type, html: "A clear heading", level: 2, fontSize: 24, weight: 600, lineHeight: 1.25 };
  if (type === "text") return { id, type, html: "Add supporting text for your visitors.", fontSize: 15, weight: 400, lineHeight: 1.5 };
  if (type === "button") return { id, type, label: guide ? "Next" : "Got it", action: { id: onsiteId("action"), type: guide ? "next_step" : "dismiss" }, variant: "primary", radius: 8, paddingX: 16, paddingY: 9, width: "hug", align: "right" };
  if (type === "image") return { id, type, src: "", alt: "", fit: "cover", width: 100, radius: 8, align: "center" };
  if (type === "divider") return { id, type, orientation: "horizontal", thickness: 1, color: "#dbe2ea" };
  if (type === "spacer") return { id, type, size: 24 };
  return { id, type: "icon", icon: "sparkles", size: 28, color: "#2563eb", align: "center" };
}
function createOnsiteDocument(guide = false) {
  const heading = emptyCell(createBlock("heading", guide));
  const text = emptyCell(createBlock("text", guide));
  const button = emptyCell(createBlock("button", guide));
  return { schemaVersion: 2, id: onsiteId("document"), root: { ...emptyCell(), direction: "column", gap: 12, padding: { top: 20, right: 20, bottom: 20, left: 20 }, children: [heading, text, button] } };
}
function createOnsiteSurveyDocument(questions, content) {
  const document2 = createOnsiteDocument();
  document2.schemaVersion = 3;
  const heading = document2.root.children[0].block;
  if (heading.type === "heading" && content) heading.html = escapeText(content.heading);
  const body = document2.root.children[1].block;
  if (body.type === "text" && content) body.html = escapeText(content.body);
  document2.root.children = [...document2.root.children.slice(0, 2), ...questions.map((question) => emptyCell({ id: onsiteId("block"), type: "question", questionId: question.id, fontSize: 14 })), emptyCell(createBlock("survey_controls"))];
  document2.root.children.forEach((cell) => {
    cell.sizing = { mode: "hug" };
  });
  return document2;
}
function validateOnsiteSurveyDocument(document2, context) {
  const errors = surveyQuestionErrors(context.questions), counts = /* @__PURE__ */ new Map();
  const known = new Set(context.questions.map((question) => question.id));
  const blocks = listBlocks(document2.root);
  for (const block of blocks) if (block.type === "question") {
    counts.set(block.questionId, (counts.get(block.questionId) ?? 0) + 1);
    if (!known.has(block.questionId)) errors.push(`Orphaned question reference: ${block.questionId}.`);
  }
  for (const question of context.questions) if (counts.get(question.id) !== 1) errors.push(`Question ${question.id} must be referenced exactly once.`);
  if (blocks.filter((block) => block.type === "survey_controls").length !== 1) errors.push("Survey cells need exactly one navigation/progress block.");
  return errors;
}
function duplicateSurveyCell(document2, questions, id) {
  const candidate = cloneOnsite(document2), nextQuestions = cloneOnsite(questions);
  const cellId = duplicateCell(candidate, id);
  if (!cellId) return null;
  for (const block of listBlocks(findCell(candidate, cellId))) if (block.type === "question") {
    const source = questions.find((question) => question.id === block.questionId);
    if (!source) return null;
    const copy = cloneOnsite(source);
    copy.id = onsiteId("question");
    if (copy.type === "single_choice" || copy.type === "multiple_choice") copy.options.forEach((option) => {
      option.id = onsiteId("option");
    });
    block.questionId = copy.id;
    nextQuestions.push(copy);
  }
  if (!validateOnsiteDocument(candidate).valid || validateOnsiteSurveyDocument(candidate, { questions: nextQuestions }).length) return null;
  return { document: candidate, questions: nextQuestions, cellId };
}
function validateOnsiteChecklistDocument(document2, context) {
  const errors = [];
  const views = document2.root.children ?? [];
  if (document2.schemaVersion !== 4 || document2.root.checklistRole || document2.root.block || views.length !== 3 || !["expanded", "launcher", "completion"].every((role) => views.filter((cell) => cell.checklistRole === role).length === 1)) errors.push("Checklist document needs exactly one Expanded, Collapsed and Completed view.");
  const expected = { title: "expanded", description: "expanded", progress: "expanded", collapse: "expanded", dismiss: "expanded", "launcher-label": "launcher", "remaining-count": "launcher", "completion-title": "completion", "completion-description": "completion", "completion-acknowledge": "completion" };
  const counts = /* @__PURE__ */ new Map(), itemCounts = /* @__PURE__ */ new Map(), ids = /* @__PURE__ */ new Set();
  let containers = 0;
  if (!context.items.length || context.items.length > 20) errors.push("A Checklist needs 1–20 tasks.");
  for (const item of context.items) {
    if (ids.has(item.id)) errors.push("Checklist item IDs must be unique.");
    ids.add(item.id);
    if (!item.title.trim()) errors.push("Task title cannot be empty.");
  }
  const visit = (cell, view, inItems = false) => {
    var _a;
    if (cell.checklistRole === "items") {
      containers++;
      if (view !== "expanded" || inItems) errors.push("Task container belongs in the Expanded view.");
      inItems = true;
    }
    if (cell.checklistRole && cell.checklistRole !== "items" && cell !== views.find((value) => value.id === cell.id)) errors.push("Checklist views cannot be nested.");
    const block = cell.block;
    if ((block == null ? void 0 : block.type) === "checklist_task") {
      itemCounts.set(block.itemId, (itemCounts.get(block.itemId) ?? 0) + 1);
      if (!ids.has(block.itemId) || !inItems || view !== "expanded") errors.push("Orphaned task reference or task outside the Expanded task container.");
    } else if ((block == null ? void 0 : block.type) === "checklist_text" || (block == null ? void 0 : block.type) === "checklist_control" || (block == null ? void 0 : block.type) === "checklist_progress") {
      const role = block.type === "checklist_progress" ? "progress" : block.role;
      counts.set(role, (counts.get(role) ?? 0) + 1);
      if (expected[role] !== view || inItems) errors.push("Checklist structural component is in the wrong view.");
    } else if (block && ["question", "survey_controls", "button"].includes(block.type)) errors.push("Use Checklist controls and tasks in a Checklist document.");
    (_a = cell.children) == null ? void 0 : _a.forEach((child) => visit(child, view, inItems));
  };
  views.forEach((view) => visit(view, view.checklistRole ?? ""));
  if (containers !== 1) errors.push("Checklist needs exactly one task container.");
  for (const role of Object.keys(expected)) if (counts.get(role) !== 1) errors.push(`Checklist role ${role} must appear exactly once.`);
  for (const item of context.items) if (itemCounts.get(item.id) !== 1) errors.push(`Task ${item.id} must be referenced exactly once.`);
  const order = listBlocks(document2.root).filter((block) => block.type === "checklist_task").map((block) => block.itemId);
  if (JSON.stringify(order) !== JSON.stringify(context.items.map((item) => item.id))) errors.push("Task layout order must match the canonical item order.");
  return errors;
}
function duplicateChecklistCell(document2, context, cellId) {
  const candidate = cloneOnsite(document2), items = cloneOnsite(context.items), id = duplicateCell(candidate, cellId);
  if (!id) return null;
  for (const block of listBlocks(findCell(candidate, id))) if (block.type === "checklist_task") {
    const source = items.find((item) => item.id === block.itemId);
    if (!source) return null;
    const copy = { ...cloneOnsite(source), id: onsiteId("item") };
    block.itemId = copy.id;
    items.push(copy);
  }
  const ordered = listBlocks(candidate.root).filter((block) => block.type === "checklist_task").map((block) => items.find((item) => item.id === block.itemId));
  if (validateOnsiteChecklistDocument(candidate, { ...context, items: ordered }).length || !validateOnsiteDocument(candidate).valid) return null;
  return { document: candidate, items: ordered, cellId: id };
}
function onsiteDocumentFromBuilder(builder) {
  var _a;
  const movcues = (_a = builder == null ? void 0 : builder.projectData) == null ? void 0 : _a.movcues;
  if (!movcues || typeof movcues !== "object") return null;
  const document2 = movcues.onsiteDocument;
  return isOnsiteDocument(document2) ? document2 : null;
}
function applyOnsiteDocument(builder, document2, widgetType, survey, checklist) {
  const compiled = compileOnsiteDocument(document2, widgetType, survey, checklist);
  builder.version = 1;
  builder.projectData = { ...builder.projectData, movcues: { ...asRecord(builder.projectData.movcues), authoringSurface: "onsite", schemaVersion: document2.schemaVersion, onsiteDocument: document2, actionBindings: compiled.actionBindings } };
  builder.html = compiled.html;
  builder.css = compiled.css;
  return compiled;
}
function compileOnsiteDocument(document2, widgetType, survey, checklist) {
  var _a;
  const validation = validateOnsiteDocument(document2);
  if (!validation.valid) throw new Error(validation.errors.join(" "));
  if (document2.schemaVersion === 4) {
    if (widgetType !== "checklist" || !checklist || survey) throw new Error("Version 4 requires a Checklist context.");
    const errors = validateOnsiteChecklistDocument(document2, checklist);
    if (errors.length) throw new Error(errors.join(" "));
  } else if (checklist) throw new Error("Checklist cells require document version 4.");
  if (document2.schemaVersion === 3) {
    if (widgetType !== "survey" || !survey) throw new Error("Version 3 requires a Survey question context.");
    const errors = validateOnsiteSurveyDocument(document2, survey);
    if (errors.length) throw new Error(errors.join(" "));
  } else if (survey) throw new Error("Survey cells require document version 3.");
  const css = [
    ".movcues-widget{box-sizing:border-box;width:100%;max-width:100%;min-width:0;overflow-wrap:anywhere;padding:var(--movcues-theme-spacing,0);background:var(--movcues-bg);color:var(--movcues-fg);border-color:var(--movcues-border,transparent);border-radius:var(--movcues-theme-radius,inherit);font-family:var(--movcues-font-body,ui-sans-serif,system-ui,sans-serif);font-size:var(--movcues-font-body-size,15px);box-shadow:var(--movcues-theme-shadow,none)}",
    ".movcues-widget *{box-sizing:border-box}",
    ".movcues-widget .movcues-cell{display:flex;min-width:0;max-width:100%}",
    ".movcues-widget .movcues-block{min-width:0;max-width:100%;margin:0}",
    ".movcues-widget .movcues-block img{display:block;max-width:100%}",
    ".movcues-widget .movcues-heading{font-family:var(--movcues-font-heading,var(--movcues-font-body));font-size:var(--movcues-font-heading-size,inherit)}",
    ".movcues-widget .movcues-button{min-height:40px;border:0;border-radius:var(--movcues-button-radius,8px);font:600 14px/1.2 var(--movcues-font-body,ui-sans-serif,system-ui,sans-serif);cursor:pointer}",
    ".movcues-widget .movcues-button--primary{min-height:var(--movcues-primary-height,40px);background:var(--movcues-primary-bg,var(--movcues-primary));color:var(--movcues-primary-fg,#fff)}",
    ".movcues-widget .movcues-button--secondary{min-height:var(--movcues-secondary-height,40px);background:var(--movcues-secondary-bg,transparent);color:var(--movcues-secondary-fg,inherit)}",
    ".movcues-widget .movcues-button--outline{min-height:var(--movcues-secondary-height,40px);background:var(--movcues-secondary-bg,transparent);color:var(--movcues-secondary-fg,inherit);border:1px solid currentColor}",
    ".movcues-widget .movcues-block--full{width:100%}"
  ];
  if (document2.schemaVersion === 3) css.push(SURVEY_CELL_CSS);
  if (document2.schemaVersion === 4) css.push(CHECKLIST_CELL_CSS);
  const html = renderCell(document2.root, css, 0, survey, checklist);
  css.push('@media(max-width:480px){.movcues-widget [data-movcues-responsive-stack="true"]{flex-direction:column!important}.movcues-widget [data-movcues-sizing="fixed"]{max-width:100%!important}.movcues-widget .movcues-button{min-height:40px}.movcues-widget img{height:auto!important}}');
  const blocks = listBlocks(document2.root);
  const firstHeading = blocks.find((block) => block.type === "heading");
  const text = blocks.filter((block) => block.type === "text").map((block) => richTextToPlain(block.html)).join("\n").slice(0, 2e3);
  const actions = blocks.filter((block) => block.type === "button");
  const actionBindings = Object.fromEntries(actions.map((block) => [block.action.id, block.action]));
  const legacy = actions.slice(0, 2).map((block) => ({ label: block.label, type: block.action.type === "previous_step" ? "dismiss" : block.action.type, ..."url" in block.action ? { url: block.action.url } : {}, ..."eventName" in block.action ? { eventName: block.action.eventName } : {} }));
  const content = {
    heading: checklist ? checklist.title : firstHeading ? richTextToPlain(firstHeading.html).slice(0, 160) : "",
    body: checklist ? checklist.description ?? "" : text,
    ...legacy[0] ? { primaryAction: legacy[0] } : {},
    ...((_a = legacy[1]) == null ? void 0 : _a.type) === "dismiss" ? { secondaryAction: { label: legacy[1].label, type: "dismiss" } } : {}
  };
  const presentationClass = document2.checklistPresentation === "minimal" ? " movcues-checklist--minimal-layout" : "";
  return { html: `<section class="movcues-widget movcues-widget--${escapeAttribute(widgetType)}${presentationClass}" data-movcues-widget-type="${escapeAttribute(widgetType)}" data-movcues-document-version="${document2.schemaVersion}"${checklist ? ' data-movcues-checklist-role="root"' : ""}>${html}</section>`, css: css.join(""), content, actionBindings };
}
function renderCell(cell, css, depth, survey, checklist) {
  var _a;
  const selector = `.movcues-widget [data-movcues-node-id="${cell.id}"]`;
  const sizing = cell.sizing.mode === "flexible" ? `flex:${round(cell.sizing.weight)} 1 0` : cell.sizing.mode === "hug" ? "flex:0 0 auto" : `flex:0 1 ${cell.sizing.value}px`;
  const style = cell.style ?? {};
  css.push(`${selector}{${sizing};flex-direction:${cell.direction};align-items:${cell.align};justify-content:${cell.justify};gap:${cell.gap}px;padding:${cell.padding.top}px ${cell.padding.right}px ${cell.padding.bottom}px ${cell.padding.left}px;${style.background ? `background:${style.background};` : ""}${style.borderWidth ? `border:${style.borderWidth}px solid ${style.borderColor ?? "#dbe2ea"};` : ""}${style.borderRadius ? `border-radius:${style.borderRadius}px;` : ""}}`);
  if (cell.checklistWidth !== void 0) css.push(`.movcues-widget--checklist:has([data-movcues-node-id="${cell.id}"].is-active){width:${cell.checklistWidth === 360 ? "var(--movcues-theme-width,360px)" : `${cell.checklistWidth}px`}}`);
  const children = ((_a = cell.children) == null ? void 0 : _a.map((child) => renderCell(child, css, depth + 1, survey, checklist)).join("")) ?? (cell.block ? renderBlock(cell.block, css, survey, checklist) : "");
  return `<div class="movcues-cell" data-movcues-node-id="${cell.id}"${cell.checklistRole ? cell.checklistRole === "items" ? ' data-movcues-checklist-role="items"' : ` data-movcues-checklist-view="${cell.checklistRole}"` : ""} data-movcues-sizing="${cell.sizing.mode}"${cell.responsiveStack ? ' data-movcues-responsive-stack="true"' : ""}>${children}</div>`;
}
function renderBlock(block, css, survey, checklist) {
  const selector = `.movcues-widget [data-movcues-block-id="${block.id}"]`;
  const align = block.align ?? "left";
  if (block.type === "checklist_task" || block.type === "checklist_text" || block.type === "checklist_control" || block.type === "checklist_progress") {
    if (!checklist) throw new Error("Checklist component needs canonical context.");
    const item = block;
    css.push(`${selector}{font-size:${item.fontSize}px;text-align:${align};${item.color ? `color:${item.color};` : ""}}`);
    const attrs = `class="movcues-block" data-movcues-block-id="${block.id}"`;
    if (item.type === "checklist_task") {
      const task = checklist.items.find((value) => value.id === item.itemId);
      return `<button type="button" class="movcues-block movcues-checklist__item" data-movcues-block-id="${item.id}" data-movcues-checklist-role="item" data-movcues-checklist-item-id="${escapeChecklist(task.id)}"><span data-movcues-checklist-item-role="state">${ICONS[item.indicator]}</span><span class="movcues-checklist__copy"><span data-movcues-checklist-item-role="title">${escapeChecklist(task.title)}</span><span data-movcues-checklist-item-role="description">${escapeChecklist(task.description ?? "")}</span></span></button>`;
    }
    if (item.type === "checklist_text") return `<div ${attrs} data-movcues-checklist-role="${item.role}">${escapeChecklist(item.role === "launcher-label" && item.text !== void 0 ? item.text : checklistCopy(checklist)[item.role])}</div>`;
    if (item.type === "checklist_control") return `<button type="button" class="movcues-block movcues-checklist-control" data-movcues-block-id="${item.id}" data-movcues-checklist-role="${item.role}" aria-label="${item.role === "collapse" ? "Collapse checklist" : item.role === "dismiss" ? "Dismiss checklist" : "Acknowledge completion"}">${escapeChecklist(item.role === "collapse" ? "−" : item.role === "dismiss" ? "×" : checklist.completionMessage.acknowledgeLabel)}</button>`;
    return `<div ${attrs}><div data-movcues-checklist-role="progress"></div><div class="movcues-checklist-progress-track"><span class="movcues-checklist-progress-fill"></span></div></div>`;
  }
  if (block.type === "question") {
    css.push(`${selector}{font:${block.fontSize === 14 ? "var(--movcues-survey-body-size,14px)" : `${block.fontSize}px`}/1.5 var(--movcues-font-body,ui-sans-serif,system-ui,sans-serif);text-align:${align};${block.color ? `color:${block.color};` : ""}}`);
    return surveyQuestionMarkup(survey.questions.find((question) => question.id === block.questionId), block.id);
  }
  if (block.type === "survey_controls") return surveyControlsMarkup(block.id, (survey == null ? void 0 : survey.submitLabel) ?? "Submit");
  if (block.type === "heading") {
    css.push(`${selector}{font:${block.inheritTypography ? `var(--movcues-font-heading-weight,${block.weight}) var(--movcues-font-heading-size,${block.fontSize}px)/var(--movcues-font-heading-line-height,${block.lineHeight ?? 1.25})` : `${block.weight} ${block.fontSize}px/${block.lineHeight ?? 1.25}`} var(--movcues-font-heading,ui-sans-serif,system-ui,sans-serif);text-align:${align};${block.color ? `color:${block.color};` : ""}}`);
    return `<h${block.level} class="movcues-block movcues-heading" data-movcues-block-id="${block.id}" data-movcues-content="heading">${sanitizeRichText(block.html)}</h${block.level}>`;
  }
  if (block.type === "text") {
    css.push(`${selector}{font:${block.inheritTypography ? `var(--movcues-font-body-weight,${block.weight}) var(--movcues-font-body-size,${block.fontSize}px)/var(--movcues-font-body-line-height,${block.lineHeight ?? 1.5})` : `${block.weight} ${block.fontSize}px/${block.lineHeight ?? 1.5}`} var(--movcues-font-body,ui-sans-serif,system-ui,sans-serif);text-align:${align};white-space:pre-wrap;${block.color ? `color:${block.color};` : ""}}`);
    return `<div class="movcues-block movcues-text" data-movcues-block-id="${block.id}" data-movcues-content="body">${sanitizeRichText(block.html)}</div>`;
  }
  if (block.type === "button") {
    css.push(`${selector}{align-self:${align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center"};padding:${block.paddingY}px ${block.paddingX}px;border-radius:${block.inheritRadius ? `var(--movcues-${block.variant === "primary" ? "primary" : "secondary"}-radius,var(--movcues-button-radius,${block.radius}px))` : `${block.radius}px`};${block.width === "full" ? "width:100%;" : ""}${block.background ? `background:${block.background};` : ""}${block.color ? `color:${block.color};` : ""}}`);
    return `<button type="button" class="movcues-block movcues-button movcues-button--${block.variant}${block.width === "full" ? " movcues-block--full" : ""}" data-movcues-block-id="${block.id}" data-movcues-action-id="${block.action.id}">${escapeText(block.label)}</button>`;
  }
  if (block.type === "image") {
    css.push(`${selector}{align-self:${align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center"};width:${block.width}%;${block.height ? `height:${block.height}px;` : "height:auto;"}object-fit:${block.fit};border-radius:${block.radius}px}`);
    return `<img class="movcues-block movcues-image" data-movcues-block-id="${block.id}" src="${escapeAttribute(block.src)}" alt="${escapeAttribute(block.alt)}">`;
  }
  if (block.type === "divider") {
    css.push(`${selector}{align-self:stretch;${block.orientation === "horizontal" ? `width:100%;height:${block.thickness}px` : `width:${block.thickness}px;min-height:24px`};border:0;background:${block.color}}`);
    return `<hr class="movcues-block movcues-divider" data-movcues-block-id="${block.id}">`;
  }
  if (block.type === "spacer") {
    css.push(`${selector}{flex:0 0 ${block.size}px;width:${block.size}px;height:${block.size}px}`);
    return `<div class="movcues-block movcues-spacer" data-movcues-block-id="${block.id}" aria-hidden="true"></div>`;
  }
  css.push(`${selector}{align-self:${align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center"};font-size:${block.size}px;line-height:1;${block.color ? `color:${block.color};` : ""}}`);
  return `<span class="movcues-block movcues-icon" data-movcues-block-id="${block.id}" role="img" aria-label="${block.icon}">${ICONS[block.icon]}</span>`;
}
function validateOnsiteDocument(value) {
  const errors = [];
  if (!isOnsiteDocumentShape(value)) return { valid: false, errors: ["On-site document must use schemaVersion 2, 3 or 4 and contain one root cell."] };
  unexpectedKeys(value, ["schemaVersion", "id", "root", "checklistPresentation"], "Document", errors);
  if (value.checklistPresentation !== void 0 && (value.schemaVersion !== 4 || value.checklistPresentation !== "minimal")) {
    errors.push("The minimal Checklist presentation requires a version 4 document.");
  }
  const ids = /* @__PURE__ */ new Set();
  const seen = /* @__PURE__ */ new Set();
  let count = 0;
  const addId = (id, path) => {
    if (typeof id !== "string" || !ID_PATTERN.test(id)) errors.push(`${path} has an invalid ID.`);
    else if (ids.has(id)) errors.push(`${path} reuses ID ${id}.`);
    else ids.add(id);
  };
  const number = (input2, min, max, path) => {
    if (typeof input2 !== "number" || !Number.isFinite(input2) || input2 < min || input2 > max) errors.push(`${path} must be between ${min} and ${max}.`);
  };
  addId(value.id, "Document");
  const visit = (cell, depth, path) => {
    var _a, _b, _c, _d, _e;
    if (!cell || typeof cell !== "object") {
      errors.push(`${path} must be a cell object.`);
      return;
    }
    if (seen.has(cell)) {
      errors.push(`${path} creates a cycle or duplicate reference.`);
      return;
    }
    seen.add(cell);
    count++;
    addId(cell.id, path);
    unexpectedKeys(cell, ["type", "id", "checklistRole", "checklistWidth", "direction", "sizing", "align", "justify", "gap", "padding", "responsiveStack", "style", "children", "block"], path, errors);
    if (depth > ONSITE_LIMITS.maxDepth) errors.push(`${path} exceeds maximum nesting depth ${ONSITE_LIMITS.maxDepth}.`);
    if (!["row", "column"].includes(cell.direction)) errors.push(`${path} has an invalid direction.`);
    if (!["start", "center", "end", "stretch"].includes(cell.align)) errors.push(`${path} has an invalid alignment.`);
    if (!["start", "center", "end", "space-between"].includes(cell.justify)) errors.push(`${path} has an invalid distribution.`);
    if (cell.responsiveStack !== void 0 && typeof cell.responsiveStack !== "boolean") errors.push(`${path} responsiveStack must be a boolean.`);
    number(cell.gap, 0, 96, `${path} gap`);
    for (const side of ["top", "right", "bottom", "left"]) number((_a = cell.padding) == null ? void 0 : _a[side], 0, 128, `${path} padding ${side}`);
    if (((_b = cell.sizing) == null ? void 0 : _b.mode) === "flexible") number(cell.sizing.weight, 0.1, 20, `${path} flexible weight`);
    else if (((_c = cell.sizing) == null ? void 0 : _c.mode) === "fixed") number(cell.sizing.value, ONSITE_LIMITS.minFixedSize, ONSITE_LIMITS.maxFixedSize, `${path} fixed size`);
    else if (((_d = cell.sizing) == null ? void 0 : _d.mode) !== "hug") errors.push(`${path} has an invalid sizing mode.`);
    if (cell.sizing && typeof cell.sizing === "object") unexpectedKeys(cell.sizing, cell.sizing.mode === "flexible" ? ["mode", "weight"] : cell.sizing.mode === "fixed" ? ["mode", "value"] : ["mode"], `${path} sizing`, errors);
    if (cell.style) {
      unexpectedKeys(cell.style, ["background", "borderColor", "borderWidth", "borderRadius"], `${path} style`, errors);
      if (cell.style.background && !COLOR_PATTERN.test(cell.style.background)) errors.push(`${path} background is not supported.`);
      if (cell.style.borderColor && !COLOR_PATTERN.test(cell.style.borderColor)) errors.push(`${path} border color is not supported.`);
      if (cell.style.borderWidth !== void 0) number(cell.style.borderWidth, 0, 16, `${path} border width`);
      if (cell.style.borderRadius !== void 0) number(cell.style.borderRadius, 0, 100, `${path} border radius`);
    }
    if (cell.children && cell.block) errors.push(`${path} cannot contain both children and a block.`);
    if (cell.children) {
      if (!cell.children.length) errors.push(`${path} cannot contain an empty children list.`);
      cell.children.forEach((child, index) => visit(child, depth + 1, `${path} > cell ${index + 1}`));
    }
    if (cell.checklistWidth !== void 0 && (value.schemaVersion !== 4 || !["expanded", "launcher", "completion"].includes(cell.checklistRole ?? "") || !Number.isInteger(cell.checklistWidth) || cell.checklistWidth < 120 || cell.checklistWidth > 720)) errors.push(`${path} view width must be 120–720 pixels.`);
    if (cell.checklistRole !== void 0 && (value.schemaVersion !== 4 || !["expanded", "launcher", "completion", "items"].includes(cell.checklistRole))) errors.push(`${path} has an invalid Checklist container.`);
    if (((_e = cell.block) == null ? void 0 : _e.type.startsWith("checklist_")) && value.schemaVersion !== 4) errors.push("Checklist blocks require schemaVersion 4.");
    if (cell.block && value.schemaVersion === 2 && ["question", "survey_controls"].includes(cell.block.type)) errors.push("Survey blocks require schemaVersion 3.");
    if (cell.block) validateBlock(cell.block, `${path} block`, addId, number, errors);
  };
  try {
    visit(value.root, 1, "Root cell");
  } catch {
    errors.push("Document contains malformed cell or block values.");
  }
  if (count > ONSITE_LIMITS.maxNodes) errors.push(`Document has ${count} cells; maximum is ${ONSITE_LIMITS.maxNodes}.`);
  try {
    if (new TextEncoder().encode(JSON.stringify(value)).byteLength > ONSITE_LIMITS.maxSerializedBytes) errors.push(`Document exceeds ${ONSITE_LIMITS.maxSerializedBytes} serialized bytes.`);
  } catch {
    errors.push("Document cannot be serialized.");
  }
  return { valid: errors.length === 0, errors };
}
function validateBlock(block, path, addId, number, errors) {
  var _a, _b;
  addId(block.id, path);
  const base = ["id", "type", "align"];
  const keys = { checklist_task: [...base, "itemId", "fontSize", "color", "indicator"], checklist_text: [...base, "role", "fontSize", "color", "text"], checklist_control: [...base, "role", "fontSize", "color"], checklist_progress: [...base, "fontSize", "color"], question: [...base, "questionId", "fontSize", "color"], survey_controls: base, heading: [...base, "html", "level", "fontSize", "weight", "color", "lineHeight", "inheritTypography"], text: [...base, "html", "fontSize", "weight", "color", "lineHeight", "inheritTypography"], button: [...base, "label", "action", "variant", "background", "color", "radius", "inheritRadius", "paddingX", "paddingY", "width"], image: [...base, "src", "alt", "fit", "width", "height", "radius"], divider: [...base, "orientation", "thickness", "color"], spacer: [...base, "size"], icon: [...base, "icon", "size", "color"] };
  if (!Object.prototype.hasOwnProperty.call(keys, block.type)) {
    errors.push(`${path} has an unsupported block type.`);
    return;
  }
  unexpectedKeys(block, keys[block.type], path, errors);
  if (block.align !== void 0 && !["left", "center", "right"].includes(block.align)) errors.push(`${path} has an invalid alignment.`);
  if (block.type === "checklist_task" || block.type === "checklist_text" || block.type === "checklist_control" || block.type === "checklist_progress") {
    const item = block;
    number(item.fontSize, 10, 48, `${path} font size`);
    if (item.type === "checklist_task" && (typeof item.itemId !== "string" || !/^[A-Za-z0-9_-]{1,64}$/.test(item.itemId) || !(item.indicator in ICONS))) errors.push(`${path} has an invalid task reference or indicator.`);
    if (item.type === "checklist_text" && (!["title", "description", "launcher-label", "remaining-count", "completion-title", "completion-description"].includes(item.role) || item.text !== void 0 && (item.role !== "launcher-label" || typeof item.text !== "string" || !item.text.trim() || item.text.length > 200))) errors.push(`${path} has an invalid Checklist text role.`);
    if (item.type === "checklist_control" && !["collapse", "dismiss", "completion-acknowledge"].includes(item.role)) errors.push(`${path} has an invalid Checklist control.`);
  } else if (block.type === "question") {
    if (typeof block.questionId !== "string" || !block.questionId.trim() || block.questionId.length > 64) errors.push(`${path} must reference a stable question ID.`);
    number(block.fontSize, 10, 36, `${path} font size`);
  } else if (block.type === "heading" || block.type === "text") {
    if (block.inheritTypography !== void 0 && typeof block.inheritTypography !== "boolean") errors.push(`${path} has an invalid typography inheritance flag.`);
    if (typeof block.html !== "string" || block.html.length > ONSITE_LIMITS.maxRichText || sanitizeRichText(block.html) !== block.html) errors.push(`${path} contains unsupported or unsafe rich text.`);
    number(block.fontSize, 10, 72, `${path} font size`);
    number(block.lineHeight ?? 1.4, 0.9, 3, `${path} line height`);
    if (![400, 500, 600, 700].includes(block.weight)) errors.push(`${path} has an invalid font weight.`);
    if (block.type === "heading" && ![1, 2, 3, 4].includes(block.level)) errors.push(`${path} has an invalid heading level.`);
  } else if (block.type === "button") {
    if (block.inheritRadius !== void 0 && typeof block.inheritRadius !== "boolean") errors.push(`${path} has an invalid radius inheritance flag.`);
    if (!((_a = block.label) == null ? void 0 : _a.trim()) || block.label.length > 80) errors.push(`${path} label must contain 1–80 characters.`);
    addId((_b = block.action) == null ? void 0 : _b.id, `${path} action`);
    if (!block.action || !["next_step", "previous_step", "dismiss", "open_url", "track_event"].includes(block.action.type)) errors.push(`${path} has an invalid action.`);
    else {
      unexpectedKeys(block.action, block.action.type === "open_url" ? ["id", "type", "url"] : block.action.type === "track_event" ? ["id", "type", "eventName"] : ["id", "type"], `${path} action`, errors);
      errors.push(...ordinaryButtonActionErrors(block.action, "guide").map((error) => `${path}: ${error}`));
    }
    if (!["primary", "secondary", "outline"].includes(block.variant)) errors.push(`${path} has an invalid variant.`);
    if (!["hug", "full"].includes(block.width)) errors.push(`${path} has an invalid width behavior.`);
    number(block.radius, 0, 48, `${path} radius`);
    number(block.paddingX, 4, 48, `${path} horizontal padding`);
    number(block.paddingY, 4, 32, `${path} vertical padding`);
  } else if (block.type === "image") {
    if (!onsiteImageSourceIsSafe(block.src)) errors.push(`${path} image must use a safe URL (up to 2,000 characters) or a small PNG, JPEG, WebP or GIF image (up to 64 KB encoded).`);
    if (block.alt.length > 500) errors.push(`${path} alt text exceeds 500 characters.`);
    if (!["contain", "cover"].includes(block.fit)) errors.push(`${path} has an invalid image fit.`);
    number(block.width, 1, 100, `${path} width`);
    if (block.height !== void 0) number(block.height, 24, 1200, `${path} height`);
    number(block.radius, 0, 100, `${path} radius`);
  } else if (block.type === "divider") {
    if (!["horizontal", "vertical"].includes(block.orientation)) errors.push(`${path} has an invalid divider orientation.`);
    number(block.thickness, 1, 16, `${path} thickness`);
  } else if (block.type === "spacer") number(block.size, 4, 240, `${path} size`);
  else if (block.type === "icon") {
    if (!(block.icon in ICONS)) errors.push(`${path} icon is not supported.`);
    number(block.size, 12, 96, `${path} size`);
  }
  if ("color" in block && block.color && !COLOR_PATTERN.test(block.color)) errors.push(`${path} color is not supported.`);
}
function onsiteImageSourceIsSafe(src) {
  if (typeof src !== "string") return false;
  if (!/^data:/i.test(src)) return src.length <= ONSITE_LIMITS.maxImageUrl && builderImageUrlIsSafe(src);
  if (src.length > ONSITE_LIMITS.maxInlineImage) return false;
  const match = /^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(src);
  if (!match || match[2].length % 4 !== 0) return false;
  try {
    const bytes = atob(match[2]);
    switch (match[1].toLowerCase()) {
      case "png":
        return bytes.startsWith("PNG\r\n\n");
      case "jpeg":
        return bytes.startsWith("ÿØÿ");
      case "webp":
        return bytes.startsWith("RIFF") && bytes.slice(8, 12) === "WEBP";
      case "gif":
        return bytes.startsWith("GIF87a") || bytes.startsWith("GIF89a");
    }
  } catch {
  }
  return false;
}
function unexpectedKeys(value, allowed, path, errors) {
  const extra = Object.keys(value).filter((key) => !allowed.includes(key));
  if (extra.length) errors.push(`${path} contains unsupported fields: ${extra.join(", ")}.`);
}
function findCell(document2, id) {
  let found = null;
  walkCells(document2.root, (cell) => {
    if (cell.id === id) found = cell;
  });
  return found;
}
function findBlock(document2, id) {
  let found = null;
  walkCells(document2.root, (cell) => {
    var _a;
    if (((_a = cell.block) == null ? void 0 : _a.id) === id) found = cell.block;
  });
  return found;
}
function parentCell(document2, id) {
  let found = null;
  walkCells(document2.root, (cell) => {
    var _a;
    if ((_a = cell.children) == null ? void 0 : _a.some((child) => child.id === id)) found = cell;
  });
  return found;
}
function cellForBlock(document2, id) {
  let found = null;
  walkCells(document2.root, (cell) => {
    var _a;
    if (((_a = cell.block) == null ? void 0 : _a.id) === id) found = cell;
  });
  return found;
}
function listBlocks(cell) {
  const blocks = [];
  walkCells(cell, (item) => {
    if (item.block) blocks.push(item.block);
  });
  return blocks;
}
function walkCells(cell, visit) {
  var _a;
  visit(cell);
  (_a = cell.children) == null ? void 0 : _a.forEach((child) => walkCells(child, visit));
}
function splitCell(document2, cellId, direction) {
  const cell = findCell(document2, cellId);
  if (!cell || cell.children) return null;
  const preserved = emptyCell(cell.block);
  const added = emptyCell();
  delete cell.block;
  cell.children = [preserved, added];
  cell.direction = direction;
  cell.responsiveStack = direction === "row";
  return added.id;
}
function insertEdgeCell(document2, edge) {
  const wanted = edge === "left" || edge === "right" ? "row" : "column";
  const added = emptyCell();
  if (document2.root.children && document2.root.direction === wanted && !document2.root.block) document2.root.children[edge === "top" || edge === "left" ? "unshift" : "push"](added);
  else {
    const old = structuredCloneSafe(document2.root);
    old.id = onsiteId("cell");
    document2.root = { ...emptyCell(), id: document2.root.id, direction: wanted, responsiveStack: wanted === "row", children: edge === "top" || edge === "left" ? [added, old] : [old, added] };
  }
  return added.id;
}
function insertAdjacentCell(document2, cellId, edge) {
  const cell = findCell(document2, cellId);
  if (!cell) return null;
  if (cell === document2.root) return insertEdgeCell(document2, edge);
  const parent = parentCell(document2, cellId);
  if (!(parent == null ? void 0 : parent.children)) return null;
  const direction = edge === "left" || edge === "right" ? "row" : "column";
  const before = edge === "top" || edge === "left";
  const index = parent.children.indexOf(cell);
  const added = emptyCell();
  if (parent.direction === direction) parent.children.splice(index + (before ? 0 : 1), 0, added);
  else {
    const group = { ...emptyCell(), direction, sizing: cloneOnsite(cell.sizing), gap: parent.gap, responsiveStack: direction === "row", children: before ? [added, cell] : [cell, added] };
    cell.sizing = { mode: "flexible", weight: 1 };
    parent.children.splice(index, 1, group);
  }
  return added.id;
}
function removeCell(document2, id) {
  const parent = parentCell(document2, id);
  if (!(parent == null ? void 0 : parent.children) || parent.children.length <= 1) {
    const cell = findCell(document2, id);
    if (!cell || cell === document2.root) return false;
    delete cell.block;
    return true;
  }
  parent.children = parent.children.filter((child) => child.id !== id);
  if (parent.children.length === 1) collapseSingleChild(parent);
  return true;
}
function moveCell(document2, id, delta) {
  const parent = parentCell(document2, id);
  if (!(parent == null ? void 0 : parent.children)) return false;
  const index = parent.children.findIndex((child) => child.id === id);
  const next = index + delta;
  if (index < 0 || next < 0 || next >= parent.children.length) return false;
  [parent.children[index], parent.children[next]] = [parent.children[next], parent.children[index]];
  return true;
}
function resizeSiblings(document2, firstId, secondId, firstWeight) {
  const parent = parentCell(document2, firstId);
  if (!(parent == null ? void 0 : parent.children) || parent !== parentCell(document2, secondId)) return false;
  const a = parent.children.find((child) => child.id === firstId);
  const b = parent.children.find((child) => child.id === secondId);
  if (!a || !b) return false;
  const bounded = Math.max(0.1, Math.min(1.9, Math.round(firstWeight * 20) / 20));
  a.sizing = { mode: "flexible", weight: bounded };
  b.sizing = { mode: "flexible", weight: 2 - bounded };
  return true;
}
function duplicateCell(document2, id) {
  const source = findCell(document2, id);
  const parent = parentCell(document2, id);
  if (!source || !(parent == null ? void 0 : parent.children)) return null;
  const copy = structuredCloneSafe(source);
  regenerateIds(copy);
  const index = parent.children.findIndex((child) => child.id === id);
  parent.children.splice(index + 1, 0, copy);
  return copy.id;
}
function regenerateIds(cell) {
  var _a;
  cell.id = onsiteId("cell");
  if (cell.block) {
    cell.block.id = onsiteId("block");
    if (cell.block.type === "button") cell.block.action.id = onsiteId("action");
  }
  (_a = cell.children) == null ? void 0 : _a.forEach(regenerateIds);
}
function collapseSingleChild(cell) {
  var _a;
  if (cell.checklistRole) return;
  const child = (_a = cell.children) == null ? void 0 : _a[0];
  if (!child) return;
  const id = cell.id;
  Object.assign(cell, child, { id });
}
function duplicateDocument(document2) {
  const copy = structuredCloneSafe(document2);
  copy.id = onsiteId("document");
  regenerateIds(copy.root);
  return copy;
}
function cloneOnsite(value) {
  return structuredCloneSafe(value);
}
function structuredCloneSafe(value) {
  return typeof structuredClone === "function" ? structuredClone(value) : JSON.parse(JSON.stringify(value));
}
function migrateV1Builder(builder, content, widgetType, guide = false) {
  var _a;
  if (onsiteDocumentFromBuilder(builder)) return onsiteDocumentFromBuilder(builder);
  if (typeof document === "undefined") return null;
  const template = document.createElement("template");
  template.innerHTML = builder.html;
  const root2 = template.content.querySelector(".movcues-widget");
  if (!root2) return null;
  const known = root2.querySelectorAll("[data-movcues-content],[data-movcues-action-id],img");
  if (!known.length || root2.querySelector("[data-movcues-question-id],[data-movcues-checklist-role]")) return null;
  const compatibility = root2.cloneNode(true);
  compatibility.querySelectorAll("[data-movcues-content],[data-movcues-action-id],img").forEach((element) => element.remove());
  compatibility.querySelectorAll("*").forEach((element) => {
    var _a2;
    if (!((_a2 = element.textContent) == null ? void 0 : _a2.trim()) && !element.children.length) element.remove();
  });
  if (((_a = compatibility.textContent) == null ? void 0 : _a.trim()) || compatibility.children.length) return null;
  const cells = [];
  const alignment = (element) => element.classList.contains("movcues-align-center") ? "center" : element.classList.contains("movcues-align-right") ? "right" : element.classList.contains("movcues-align-left") ? "left" : void 0;
  const heading = root2.querySelector('[data-movcues-content="heading"]');
  if (heading) {
    const block = createBlock("heading", guide);
    block.html = sanitizeRichText(heading.innerHTML);
    block.align = alignment(heading);
    cells.push(emptyCell(block));
  }
  const body = root2.querySelector('[data-movcues-content="body"]');
  if (body) {
    const block = createBlock("text", guide);
    block.html = sanitizeRichText(body.innerHTML);
    block.align = alignment(body);
    cells.push(emptyCell(block));
  }
  root2.querySelectorAll("img").forEach((image) => {
    const block = createBlock("image", guide);
    block.src = image.getAttribute("src") ?? "";
    block.alt = image.getAttribute("alt") ?? "";
    cells.push(emptyCell(block));
  });
  for (const [marker, fallback] of [["secondary", content.secondaryAction], ["primary", content.primaryAction]]) {
    const button = root2.querySelector(`[data-movcues-action-id="${marker}"]`);
    if (!button || !fallback) continue;
    const block = createBlock("button", guide);
    block.label = fallback.label;
    block.variant = marker === "primary" ? "primary" : "secondary";
    block.action = { id: onsiteId("action"), ...fallback.type === "open_url" && fallback.url ? { type: "open_url", url: fallback.url } : fallback.type === "track_event" && fallback.eventName ? { type: "track_event", eventName: fallback.eventName } : { type: fallback.type === "next_step" ? "next_step" : "dismiss" } };
    cells.push(emptyCell(block));
  }
  if (!cells.length) return null;
  const migrated = { schemaVersion: 2, id: onsiteId("document"), root: { ...emptyCell(), direction: "column", gap: 12, padding: { top: 20, right: 20, bottom: 20, left: 20 }, children: cells } };
  applyOnsiteDocument(builder, migrated, widgetType);
  return migrated;
}
function sanitizeRichText(input2) {
  if (typeof document === "undefined") return sanitizeRichTextWithoutDom(input2);
  const template = document.createElement("template");
  template.innerHTML = input2;
  for (const element of Array.from(template.content.querySelectorAll("*"))) {
    if (!SAFE_INLINE_TAGS.has(element.tagName)) {
      element.replaceWith(...Array.from(element.childNodes));
      continue;
    }
    for (const attribute of Array.from(element.attributes)) if (!(element.tagName === "A" && ["href", "target", "rel"].includes(attribute.name))) element.removeAttribute(attribute.name);
    if (element.tagName === "A") {
      const href = element.getAttribute("href") ?? "";
      if (!builderLinkUrlIsSafe(href)) element.removeAttribute("href");
      const target = element.getAttribute("target");
      if (target && !["_blank", "_self"].includes(target)) element.removeAttribute("target");
      if (target === "_blank") element.setAttribute("rel", "noopener noreferrer");
    }
  }
  return template.innerHTML;
}
function sanitizeRichTextWithoutDom(input2) {
  return input2.replace(/<(?!\/?(?:br|strong|em|u|a|ul|ol|li)(?:\s|>|\/))/gi, "&lt;").replace(/\son[a-z]+\s*=\s*(["']).*?\1/gi, "").replace(/javascript\s*:/gi, "");
}
function richTextToPlain(input2) {
  if (typeof document === "undefined") return input2.replace(/<br\s*\/?>/gi, "\n").replace(/<\/li>/gi, "\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
  const template = document.createElement("template");
  template.innerHTML = input2;
  const read = (node2) => {
    if (node2.nodeType === 3) return node2.textContent ?? "";
    let value = "";
    for (const child of Array.from(node2.childNodes)) {
      if (child instanceof HTMLElement && child.tagName === "BR") value += "\n";
      else {
        value += read(child);
        if (child instanceof HTMLElement && child.tagName === "LI") value += "\n";
      }
    }
    return value;
  };
  return read(template.content).trim();
}
function isOnsiteDocument(value) {
  return isOnsiteDocumentShape(value) && validateOnsiteDocument(value).valid;
}
function isOnsiteDocumentShape(value) {
  return !!value && typeof value === "object" && [2, 3, 4].includes(value.schemaVersion) && !!value.root && value.root.type === "cell";
}
function asRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function escapeText(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escapeAttribute(value) {
  return escapeText(value).replace(/"/g, "&quot;");
}
function round(value) {
  return String(Math.round(value * 100) / 100);
}
function remapWidgetStyle(css, original, copy) {
  if (!css) return;
  const ids = /* @__PURE__ */ new Map();
  function pair(from, to) {
    var _a;
    ids.set(from.id, to.id);
    if (from.block && to.block) ids.set(from.block.id, to.block.id);
    (_a = from.children) == null ? void 0 : _a.forEach((child, index) => {
      var _a2;
      const next = (_a2 = to.children) == null ? void 0 : _a2[index];
      if (next) pair(child, next);
    });
  }
  pair(original.root, copy.root);
  return css.replace(
    /(\[data-movcues-(?:node|block)-id\s*=\s*)(["']?)([\w-]+)\2(?=\s*\])/g,
    (originalSelector, prefix, quote, id) => ids.has(id) ? prefix + quote + ids.get(id) + quote : originalSelector
  );
}
function newSurveyQuestion(type) {
  const base = { id: onsiteId("question"), label: "Your question", required: false };
  if (type === "single_choice" || type === "multiple_choice") return { ...base, type, options: [{ id: onsiteId("option"), label: "Yes" }, { id: onsiteId("option"), label: "No" }] };
  if (type === "short_text" || type === "long_text") return { ...base, type, placeholder: "", maxLength: type === "short_text" ? 200 : 2e3 };
  if (type === "rating") return { ...base, type, min: 1, max: 5 };
  return { ...base, type: "nps" };
}
function newSurveyStep(submitLabel) {
  const step = { id: onsiteId("step"), content: { heading: "New Survey step", body: "" }, questions: [], builder: { version: 1, html: "", css: "", projectData: {} } };
  step.content = applyOnsiteDocument(step.builder, createOnsiteSurveyDocument(step.questions, step.content), "survey", { questions: step.questions, submitLabel }).content;
  return step;
}
function duplicateSurveyStep(source, submitLabel) {
  var _a;
  const copy = cloneOnsite(source);
  copy.id = onsiteId("step");
  const questions = /* @__PURE__ */ new Map(), options = /* @__PURE__ */ new Map();
  copy.questions.forEach((question) => {
    const old = question.id;
    question.id = onsiteId("question");
    questions.set(old, question.id);
    if ("options" in question) question.options.forEach((option) => {
      const old2 = option.id;
      option.id = onsiteId("option");
      options.set(`${question.id}:${old2}`, option.id);
    });
  });
  (_a = copy.branching) == null ? void 0 : _a.rules.forEach((rule2) => {
    rule2.questionId = questions.get(rule2.questionId);
    const key = `${rule2.questionId}:${rule2.value}`;
    if (typeof rule2.value === "string" && options.has(key)) rule2.value = options.get(key);
  });
  const document2 = onsiteDocumentFromBuilder(copy.builder);
  if (!document2 || !copy.builder) throw new Error("This Survey step is not an on-site document.");
  const duplicated = duplicateDocument(document2);
  listBlocks(duplicated.root).forEach((block) => {
    if (block.type === "question") block.questionId = questions.get(block.questionId);
  });
  if (isSourceAuthored(copy.builder)) {
    const template = globalThis.document.createElement("template");
    template.innerHTML = copy.builder.html;
    template.content.querySelectorAll("[data-movcues-question-id]").forEach((node2) => {
      const id = questions.get(node2.dataset.movcuesQuestionId);
      node2.dataset.movcuesQuestionId = id;
      node2.querySelectorAll("[data-movcues-option-id]").forEach((option) => {
        option.dataset.movcuesOptionId = options.get(`${id}:${option.dataset.movcuesOptionId}`) ?? option.dataset.movcuesOptionId;
      });
    });
    copy.builder.html = template.innerHTML;
    const css = postcss$1.parse(copy.builder.css);
    const optionIds = /* @__PURE__ */ new Map();
    for (const [key, id] of options) optionIds.set(key.slice(key.indexOf(":") + 1), id);
    css.walkRules((rule2) => {
      rule2.selector = remapSourceSelector(remapSourceSelector(rule2.selector, "data-movcues-question-id", questions), "data-movcues-option-id", optionIds);
    });
    copy.builder.css = css.toString();
    const metadata = copy.builder.projectData.movcues;
    metadata.onsiteDocument = duplicated;
    return copy;
  }
  copy.content = applyOnsiteDocument(copy.builder, duplicated, "survey", { questions: copy.questions, submitLabel }).content;
  return copy;
}
export {
  validateOnsiteChecklistDocument as A,
  cellForBlock as B,
  insertAdjacentCell as C,
  duplicateCell as D,
  splitCell as E,
  insertEdgeCell as F,
  duplicateChecklistCell as G,
  duplicateSurveyCell as H,
  removeCell as I,
  moveCell as J,
  newSurveyQuestion as K,
  surveyQuestionErrors as L,
  aiDocumentContext as M,
  duplicateDocument as N,
  ONSITE_LIMITS as O,
  remapWidgetStyle as P,
  QUESTION_TYPES as Q,
  createOnsiteDocument as R,
  SourceStyles as S,
  newSurveyStep as T,
  duplicateSurveyStep as U,
  createOnsiteSurveyDocument as V,
  sanitizeRichText as a,
  applyOnsiteDocument as b,
  cloneOnsite as c,
  validateSourceMarkup as d,
  applySourceMarkup as e,
  checklistCopy as f,
  parentCell as g,
  sourceComponentKind as h,
  isSourceAuthored as i,
  sourceElement as j,
  findCell as k,
  listBlocks as l,
  onsiteId as m,
  compileOnsiteDocument as n,
  onsiteDocumentFromBuilder as o,
  postcss$1 as p,
  emptyCell as q,
  createBlock as r,
  sourceContext as s,
  remapSourceSelector as t,
  onsiteImageSourceIsSafe as u,
  validateOnsiteDocument as v,
  findBlock as w,
  resizeSiblings as x,
  migrateV1Builder as y,
  validateOnsiteSurveyDocument as z
};
//# sourceMappingURL=SurveyEditing-S7T4PNmo.js.map

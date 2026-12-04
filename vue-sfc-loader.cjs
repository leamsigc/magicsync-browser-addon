"use strict";
// Fallback Vue SFC -> JS compiler for Extension.js/Rspack. The bundled
// vue-loader setup drops <template> blocks and emits self-referential re-export
// modules for SFCs imported from .ts files (=> "too much recursion" in Firefox,
// "Uncaught InternalError" in Chrome). This loader, placed first in the rule
// list, compiles both blocks with @vue/compiler-sfc into a single self-contained
// module with a real render function.

const {parse, compileScript, compileTemplate} = require("@vue/compiler-sfc");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

// TypeScript 7's JS API does not expose transpileModule; fall back to the
// co-installed TypeScript 5.x (`typescript5` alias) when the project uses the
// native 7.x release.
let ts;
for (const name of ["typescript5", "typescript"]) {
  try {
    const candidate = require(name);
    if (candidate && candidate.transpileModule) {
      ts = candidate;
      break;
    }
  } catch {}
}
if (!ts) {
  try {
    const base = path.resolve(__dirname, "node_modules/.pnpm");
    const dir = fs.readdirSync(base).find((name) => name.startsWith("typescript@5."));
    if (dir) ts = require(path.join(base, dir, "node_modules/typescript"));
  } catch {}
}
if (!ts) throw new Error("[vue-sfc-loader] TypeScript transpiler unavailable");

function stripTypes(code) {
  return ts.transpileModule(code, {
    compilerOptions: {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.ESNext,
      verbatimModuleSyntax: false,
    },
  }).outputText;
}

function compile(filename, source) {
  const id = crypto.createHash("sha256").update(filename).digest("hex").slice(0, 8);
  const {descriptor, errors} = parse(source, {filename});
  if (errors.length) throw new Error(errors[0].message);
  let scriptCode = "const __ms_sfc_script = {};";
  let bindings;
  if (descriptor.script || descriptor.scriptSetup) {
    const result = compileScript(descriptor, {id, inlineTemplate: false});
    scriptCode = stripTypes(result.content).replace(/export\s+default\s+/, "const __ms_sfc_script = ");
    bindings = result.bindings;
  }
  let renderCode = "const render = () => null;";
  if (descriptor.template) {
    const result = compileTemplate({
      source: descriptor.template.content,
      filename,
      id,
      compilerOptions: {bindingMetadata: bindings},
    });
    if (result.errors.length) throw new Error(String(result.errors[0]));
    renderCode = stripTypes(result.code);
  }
  return `${scriptCode}\n${renderCode}\nexport default { ...__ms_sfc_script, render };\n`;
}

module.exports = function () {
  return compile(this.resourcePath, fs.readFileSync(this.resourcePath, 'utf8'));
};

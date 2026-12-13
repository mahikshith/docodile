// Module hook: when a site module asks for ./libs.js (the browser loader), hand
// it ./node-libs.mjs instead. Registered once by engines.mjs, before any site
// module is imported. Nothing else is changed.
let target, browserLibs;

export async function initialize(data) {
  target = data.target;
  browserLibs = data.browserLibs;
}

export async function resolve(specifier, context, next) {
  const found = await next(specifier, context);
  return found.url === browserLibs ? { ...found, url: target, shortCircuit: true } : found;
}

import { registerHooks } from "node:module";

export async function loadColumnContent() {
  // Next resolves this TypeScript import without an extension. Node needs one.
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "./columns-legacy" && context.parentURL?.endsWith("/content/columns.ts")) {
        return nextResolve("./columns-legacy.ts", context);
      }
      return nextResolve(specifier, context);
    },
  });
  try {
    return await import("../content/columns.ts");
  } finally {
    hooks.deregister();
  }
}

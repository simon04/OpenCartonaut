import { type Plugin, defineConfig, createFilter } from "vite-plus";
import _peggy from "peggy";

export default defineConfig({
  staged: {
    "*": "vp check --fix",
  },
  fmt: {},
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true, typeCheck: true },
  },
  build: {
    sourcemap: true,
  },
  plugins: [peggy(), contentSecurityPolicy()],
});

/** GitHub Pages cannot send headers, so add a meta tag. Build only: the dev server injects inline styles. */
function contentSecurityPolicy(): Plugin {
  // Overpass and tile servers are user-defined, incl. local instances
  const servers = "'self' https: http://localhost:* http://127.0.0.1:*";
  const content = [
    "default-src 'self'",
    `connect-src ${servers}`,
    `img-src ${servers} data:`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
  return {
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml: () => [
      {
        tag: "meta",
        attrs: { "http-equiv": "Content-Security-Policy", content },
        injectTo: "head-prepend",
      },
    ],
  };
}

function peggy(options: _peggy.ParserBuildOptions = {}): Plugin {
  return {
    name: "peggy",
    transform(grammar, id) {
      const { include = ["*.pegjs", "**/*.pegjs"], exclude } = options;
      const filter = createFilter(include, exclude);
      if (!filter(id)) return null;
      const code = _peggy.generate(grammar, { output: "source", cache: true, ...options });
      return {
        code: `export default ${code};`,
        map: { mappings: "" },
      };
    },
  };
}

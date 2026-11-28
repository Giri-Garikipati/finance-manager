// Metro is the tool that bundles the app's code, for the phone and for the browser preview.
// These two additions let the preview run real SQLite inside the browser (from expo-sqlite's
// own setup notes). They don't change anything on the phone.
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// 1. The browser version of SQLite is a WebAssembly (.wasm) file, so Metro must serve it.
if (!config.resolver.assetExts.includes("wasm")) {
  config.resolver.assetExts.push("wasm");
}

// 2. Browser SQLite needs SharedArrayBuffer, which browsers only allow on pages sent
//    with these two security headers.
const enhanceMiddleware = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, metroServer) => {
  const enhancedMiddleware = enhanceMiddleware ? enhanceMiddleware(middleware, metroServer) : middleware;
  return (req, res, next) => {
    res.setHeader("Cross-Origin-Embedder-Policy", "credentialless");
    res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
    return enhancedMiddleware(req, res, next);
  };
};

module.exports = config;

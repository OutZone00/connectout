import { createRequire } from "node:module";

const value = process.argv[2];
if (!value) {
  console.error("Usage: node scripts/print-qr.mjs <url>");
  process.exitCode = 1;
} else {
  const require = createRequire(import.meta.url);
  const qr = require("qrcode-terminal");
  qr.generate(value, { small: true });
}

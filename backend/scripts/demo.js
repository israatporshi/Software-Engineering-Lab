import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { startLocalDatabase } from "./localDatabase.js";
import { hashPassword } from "../src/utils/password.util.js";

const { prisma, close } = await startLocalDatabase();
const { default: app } = await import("../src/app.js");
const { prepareAnalysis } = await import("../src/analysis/routing.js");
const { prepareSpeech } = await import("../src/services/banglaSpeech.js");
const role = await prisma.role.findUniqueOrThrow({ where: { roleName: "CITIZEN" } });
await prisma.user.create({
  data: {
    fullName: "Demo Citizen",
    phone: "01000000000",
    roleId: role.roleId,
    passwordHash: await hashPassword("BanglaDemo01"),
  },
});

console.log("Loading the Bangla speech, multilingual embedding and routing models…");
await Promise.all([prepareAnalysis(), prepareSpeech()]);
const api = app.listen(0, "127.0.0.1");
await new Promise((resolve) => api.once("listening", resolve));
process.env.VITE_API_BASE_URL = "/api";
const web = await createServer({
  root: fileURLToPath(new URL("../../", import.meta.url)),
  server: {
    host: "127.0.0.1",
    port: 5174,
    open: process.env.OPEN_DEMO === "1" ? "/login" : false,
    fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/backend/**"] },
    proxy: { "/api": `http://127.0.0.1:${api.address().port}` },
  },
});
await web.listen();
web.printUrls();
console.log("Open " + new URL("/login", web.resolvedUrls.local[0]).href);
console.log("Demo citizen: 01000000000 / BanglaDemo01");

async function stop() {
  await web.close();
  api.close();
  await close();
}
process.once("SIGINT", stop);
process.once("SIGTERM", stop);

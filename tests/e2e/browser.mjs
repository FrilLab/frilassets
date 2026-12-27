import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const CANDIDATES = [
  process.env.CHROME_BIN,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
];

/** Minimal Chrome DevTools client, so browser checks need no extra dependency. */
export async function launchBrowser(profile) {
  const binary = CANDIDATES.find((candidate) => candidate && fs.existsSync(candidate));
  if (!binary) throw new Error("Chrome was not found. Set CHROME_BIN.");
  const child = spawn(binary, [
    "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
    // The test certificate authority is deliberately not installed on this computer.
    "--ignore-certificate-errors", "--enable-unsafe-swiftshader", "--use-angle=swiftshader", ...(process.env.CI ? ["--no-sandbox"] : []), "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  let log = "";
  child.stderr.on("data", (data) => (log = (log + data).slice(-4000)));
  process.once("exit", () => child.kill());
  const portFile = path.join(profile, "DevToolsActivePort");
  // A cold start on a shared CI machine can take well over ten seconds.
  let address = [];
  for (const end = Date.now() + 45_000; address.length < 2; ) {
    if (child.exitCode !== null || Date.now() > end) {
      child.kill();
      throw new Error(`Chrome did not start (exit code ${child.exitCode}):\n${log}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
    if (fs.existsSync(portFile)) address = fs.readFileSync(portFile, "utf8").split("\n");
  }
  const [port, endpoint] = address;
  const socket = new WebSocket(`ws://127.0.0.1:${port}${endpoint}`);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let nextId = 0;
  const pending = new Map();
  const sessions = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    } else sessions.get(message.sessionId)?.(message);
  };
  const command = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      nextId += 1;
      pending.set(nextId, { resolve, reject });
      socket.send(JSON.stringify({ id: nextId, method, params, sessionId }));
    });

  async function openPage() {
    const { targetId } = await command("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await command("Target.attachToTarget", { targetId, flatten: true });
    const cdp = (method, params) => command(method, params, sessionId);
    const errors = [];
    const requests = [];
    sessions.set(sessionId, ({ method, params }) => {
      if (method === "Runtime.exceptionThrown") errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
      if (method === "Log.entryAdded" && params.entry.level === "error") errors.push(`${params.entry.text} ${params.entry.url ?? ""}`);
      if (method === "Network.requestWillBeSent") requests.push(params.request.url);
    });
    await Promise.all(["Page", "Runtime", "Log", "Network", "DOM", "Accessibility"].map((domain) => cdp(`${domain}.enable`)));
    const evaluate = async (expression) => {
      const { result, exceptionDetails } = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    };
    const waitFor = async (expression, timeout = 8000) => {
      for (const end = Date.now() + timeout; Date.now() < end; ) {
        const value = await evaluate(expression).catch(() => null);
        if (value) return value;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      throw new Error(`Timed out: ${expression}\n${await evaluate("location.href")}\n${await evaluate("document.body.innerText.slice(0, 1500)")}\n${requests.slice(-6).join("\n")}\n${errors.join("\n")}`);
    };
    const hasText = (text) => `document.body.innerText.includes(${JSON.stringify(text)})`;
    /** Finds a control by its accessible name, the way a visitor would. */
    const control = (name) => `[...document.querySelectorAll("a,button,summary,label,input,select,textarea")].find((element) =>
      element.offsetParent !== null && !element.disabled && ((element.getAttribute("aria-label") ?? element.placeholder ?? "").startsWith(${JSON.stringify(name)}) || element.innerText?.trim().startsWith(${JSON.stringify(name)})))`;
    return {
      cdp, evaluate, waitFor, errors, requests,
      goto: async (url) => {
        await cdp("Page.navigate", { url });
        await waitFor(`location.href === ${JSON.stringify(url)} && document.readyState === "complete"`);
      },
      see: (text) => waitFor(hasText(text)),
      click: async (name) => {
        await waitFor(`!!${control(name)}`);
        await evaluate(`${control(name)}.click()`);
      },
      type: async (name, text) => {
        await waitFor(`!!${control(name)}`);
        // A label focuses the field it contains.
        await evaluate(`(() => { const found = ${control(name)}; const field = found.control ?? found; field.focus(); field.select?.(); })()`);
        await cdp("Input.insertText", { text });
      },
      choose: async (name, value) => {
        await waitFor(`!!${control(name)}`);
        await evaluate(`(() => { const found = ${control(name)}; const field = found.control ?? found;
          Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(field, ${JSON.stringify(value)});
          field.dispatchEvent(new Event("change", { bubbles: true })); })()`);
      },
      attach: async (selector, files) => {
        const { root } = await cdp("DOM.getDocument");
        const { nodeId } = await cdp("DOM.querySelector", { nodeId: root.nodeId, selector });
        await cdp("DOM.setFileInputFiles", { nodeId, files });
      },
      key: async (key) => {
        const code = { Tab: 9, Enter: 13, Escape: 27 }[key];
        const event = { key, code: key, windowsVirtualKeyCode: code, ...(key === "Enter" ? { text: "\r" } : {}) };
        await cdp("Input.dispatchKeyEvent", { type: "keyDown", ...event });
        await cdp("Input.dispatchKeyEvent", { type: "keyUp", ...event });
      },
      viewport: (width, height, mobile = false) => cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile }),
      theme: (value) => cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value }] }),
      screenshot: async (file, full = false) => {
        const { data } = await cdp("Page.captureScreenshot", { captureBeyondViewport: full, ...(full ? { clip: await evaluate("({ x: 0, y: 0, width: innerWidth, height: document.documentElement.scrollHeight, scale: 1 })") } : {}) });
        fs.writeFileSync(file, Buffer.from(data, "base64"));
      },
    };
  }
  return { openPage, close: () => command("Browser.close").catch(() => undefined) };
}

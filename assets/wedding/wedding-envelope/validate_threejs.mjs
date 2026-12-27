/**
 * Load a GLB in headless Chrome with three.js and check it as a consumer would.
 * Defaults to the package file; pass an installed copy to test that instead.
 *
 *   npm install --prefix <dir> three@0.186.1
 *   THREE_ROOT=<dir>/node_modules/three node validate_threejs.mjs [model.glb] [output-dir]
 *
 * CHROME overrides the browser executable. No other dependency is needed.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";

const glb = resolve(process.argv[2] ?? join(import.meta.dirname, "model.glb"));
const output = resolve(process.argv[3] ?? join(import.meta.dirname, "../../../.work/wedding-envelope"));
const three = resolve(process.env.THREE_ROOT ?? "node_modules/three");
const chrome = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

async function page() {
  const THREE = await import("three");
  const { GLTFLoader } = await import("three/addons/loaders/GLTFLoader.js");
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(960, 720);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#8d8a86");
  scene.add(new THREE.HemisphereLight("#ffffff", "#b8b0a6", 2));
  const sun = new THREE.DirectionalLight("#ffffff", 2);
  sun.position.set(0.4, 0.6, 0.8);
  scene.add(sun);
  const { scene: model } = await new GLTFLoader().loadAsync("/model.glb");
  scene.add(model);
  const [body, flap, card] = ["Envelope_Body", "Envelope_Flap", "Letter_Card"]
    .map((name) => model.getObjectByName(name));
  const camera = new THREE.PerspectiveCamera(30, 4 / 3, 0.01, 5);

  const images = {};
  const shoot = (name, position = [0.16, 0.16, 0.5]) => {
    camera.position.set(...position);
    camera.lookAt(0, 0.095, 0);
    renderer.render(scene, camera);
    return (images[name] = renderer.domElement.toDataURL());
  };
  const probe = (x, y, z) => { // rendered sRGB color at a world position
    const point = new THREE.Vector3(x, y, z).project(camera);
    const pixel = new Uint8Array(4);
    const gl = renderer.getContext();
    gl.readPixels(Math.round((point.x + 1) * 480), Math.round((point.y + 1) * 360), 1, 1,
      gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    return [...pixel.slice(0, 3)];
  };

  const bounds = new THREE.Box3().setFromObject(model, true).getSize(new THREE.Vector3()).toArray();
  const result = {
    meshes: [body, flap, card].map((part) => part.isMesh),
    materials: [body, flap, card].map((part) => part.material.name),
    pivot: flap.position.toArray(),
    rotation: THREE.MathUtils.radToDeg(flap.rotation.x),
    bounds,
  };
  const rest = shoot("rest");
  result.triangles = renderer.info.render.triangles;

  flap.rotation.x = THREE.MathUtils.degToRad(-60);
  card.position.y += 0.05;
  result.opened = shoot("opened") !== rest;

  // Consumer-supplied front artwork: four flat quadrants reveal orientation.
  const canvas = Object.assign(document.createElement("canvas"), { width: 64, height: 32 });
  const context = canvas.getContext("2d");
  for (const [color, x, y] of [["#ff0000", 0, 0], ["#00ff00", 32, 0], ["#0000ff", 0, 16], ["#ffff00", 32, 16]]) {
    context.fillStyle = color;
    context.fillRect(x, y, 32, 16);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.flipY = false;
  map.colorSpace = THREE.SRGBColorSpace;
  const cardMaterial = card.material;
  card.material = new THREE.MeshBasicMaterial({ map });
  card.position.y += 0.05;
  shoot("artwork-front", [0, 0.15, 0.6]);
  const top = card.position.y + 0.03;
  result.front = [probe(-0.05, top, 0), probe(0.05, top, 0)];
  flap.visible = false;
  shoot("artwork-back", [0, 0.15, -0.6]);
  result.back = [probe(-0.05, top, 0), probe(0.05, top, 0)];
  flap.visible = true;
  card.material = cardMaterial;
  card.position.y -= 0.1;
  flap.rotation.x = THREE.MathUtils.degToRad(-11.5);

  // Per-instance recoloring: clone the shared body/flap material.
  const other = model.clone();
  const paper = body.material;
  body.material = flap.material = paper.clone();
  body.material.color.set("#2f5d8a");
  result.recolored = shoot("recolored") !== rest;
  result.isolated = other.getObjectByName("Envelope_Body").material.color.getHexString() === "ffffff";
  body.material = flap.material = paper;
  result.restored = shoot("rest") === rest;
  await fetch("/result", { method: "POST", body: JSON.stringify({ result, images }) });
}

const html = `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js",
"three/addons/":"/three/examples/jsm/"}}</script><script type="module">
(${page})().catch((error) => fetch("/result", {method:"POST", body:JSON.stringify({error:String(error?.stack ?? error)})}));
</script>`;

const requests = new Set();
let finish;
const finished = new Promise((done) => { finish = done; });
const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, "http://localhost");
  requests.add(pathname);
  if (pathname === "/result") {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    response.end();
    return finish(JSON.parse(Buffer.concat(chunks)));
  }
  const file = pathname === "/model.glb" ? glb : resolve(three, `.${pathname.replace(/^\/three/, "")}`);
  if (pathname === "/") return response.setHeader("content-type", "text/html").end(html);
  if (file !== glb && !file.startsWith(three + sep)) return response.writeHead(404).end();
  try {
    const bytes = readFileSync(file);
    response.setHeader("content-type", file === glb ? "model/gltf-binary" : "text/javascript").end(bytes);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));

const profile = mkdtempSync(join(tmpdir(), "envelope-chrome-"));
const browser = spawn(chrome, [
  "--headless=new", `--user-data-dir=${profile}`, "--no-first-run", "--disable-background-networking",
  "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
  "--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1",
  `http://127.0.0.1:${server.address().port}/`,
], { stdio: "ignore" });
const exited = new Promise((done) => browser.once("close", done));
const failed = new Promise((_, reject) => {
  browser.once("error", reject);
  setTimeout(() => reject(new Error("Timed out waiting for the browser")), 60_000).unref();
});

try {
  const { result, images, error } = await Promise.race([finished, failed]);
  assert.equal(error, undefined);
  mkdirSync(output, { recursive: true });
  for (const [name, data] of Object.entries(images)) {
    writeFileSync(join(output, `${name}.png`), Buffer.from(data.split(",")[1], "base64"));
  }
  const near = (actual, expected, tolerance) => actual.forEach((value, index) =>
    assert.ok(Math.abs(value - expected[index]) <= tolerance, `${actual} is not close to ${expected}`));
  assert.deepEqual(result.meshes, [true, true, true]);
  assert.deepEqual(result.materials, ["Mat_Envelope", "Mat_Envelope", "Mat_Letter_Card"]);
  assert.equal(result.triangles, 2134);
  near(result.bounds, [0.22, 0.179, 0.0178], 0.0001);
  near(result.pivot, [0, 0.11039, -0.00245], 1e-6);
  near([result.rotation], [-11.5], 0.01);
  near(result.front.flat(), [255, 0, 0, 0, 255, 0], 2);
  // One material and one UV layout cover both faces, so the back shows the same artwork mirrored.
  near(result.back.flat(), [255, 0, 0, 0, 255, 0], 2);
  for (const key of ["opened", "recolored", "isolated", "restored"]) assert.equal(result[key], true, key);
  const other = [...requests].filter((path) =>
    !["/", "/model.glb", "/result", "/favicon.ico"].includes(path) && !path.startsWith("/three/"));
  assert.deepEqual(other, [], "The model requested an extra resource");
  console.log(JSON.stringify(result));
  console.log(`PASS  ${glb}\nImages: ${output}`);
} finally {
  browser.kill();
  await exited;
  server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

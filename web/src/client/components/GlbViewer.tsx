import { RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Button } from "./ui/button";

interface GlbViewerProps {
  glbUrl: string;
  assetName: string;
}

export function GlbViewer({ glbUrl, assetName }: GlbViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [errorText, setErrorText] = useState<string | null>(null);
  const [meshStats, setMeshStats] = useState<{ meshes: number; triangles: number } | null>(null);
  const [resetCounter, setResetCounter] = useState(0);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let animationId = 0;

    setStatus("loading");
    setErrorText(null);

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf1f5f9);

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.01, 500);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch (err) {
      setStatus("error");
      setErrorText(err instanceof Error ? err.message : "WebGL context unavailable");
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;

    const hemi = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 1.35);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfffbeb, 1.8);
    key.position.set(4, 7, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xe0f2fe, 0.9);
    rim.position.set(-5, 3, -4);
    scene.add(rim);

    const grid = new THREE.GridHelper(4, 16, 0xcbd5e1, 0xe2e8f0);
    scene.add(grid);

    const loader = new GLTFLoader();
    let loadedRoot: THREE.Object3D | null = null;

    loader.load(
      glbUrl,
      (gltf) => {
        if (disposed) return;
        loadedRoot = gltf.scene;
        scene.add(loadedRoot);

        const box = new THREE.Box3().setFromObject(loadedRoot);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z, 0.05);
        grid.scale.setScalar(Math.max(1, maxDim * 0.8));
        grid.position.y = box.min.y;

        const distance = maxDim * 1.85;
        camera.position.set(center.x + distance * 0.75, center.y + distance * 0.45, center.z + distance * 0.95);
        camera.near = Math.max(0.001, maxDim * 0.005);
        camera.far = Math.max(100, maxDim * 50);
        camera.updateProjectionMatrix();
        controls.target.copy(center);
        controls.update();

        let meshes = 0;
        let triangles = 0;
        loadedRoot.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            meshes += 1;
            const geom = (obj as THREE.Mesh).geometry;
            if (geom.index) {
              triangles += Math.floor(geom.index.count / 3);
            } else if (geom.attributes.position) {
              triangles += Math.floor(geom.attributes.position.count / 3);
            }
          }
        });
        setMeshStats({ meshes, triangles });
        setStatus("ready");
      },
      undefined,
      (err) => {
        if (disposed) return;
        setStatus("error");
        setErrorText(err instanceof Error ? err.message : "Failed to load GLB binary");
      }
    );

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 420;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", handleResize);

    const renderLoop = () => {
      if (disposed) return;
      animationId = requestAnimationFrame(renderLoop);
      controls.update();
      renderer.render(scene, camera);
    };
    renderLoop();

    return () => {
      disposed = true;
      cancelAnimationFrame(animationId);
      window.removeEventListener("resize", handleResize);
      controls.dispose();
      if (loadedRoot) {
        loadedRoot.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.geometry?.dispose();
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const mat of mats) {
              mat?.dispose();
            }
          }
        });
      }
      renderer.dispose();
      container.innerHTML = "";
    };
  }, [glbUrl, resetCounter]);

  return (
    <div className="space-y-2">
      <div className="relative h-[400px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
        <div
          ref={containerRef}
          className="h-full w-full"
          aria-label={`Interactive 3D preview of ${assetName}`}
        />
        {status === "loading" && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-100/80 text-sm text-slate-600">
            Loading 3D GLB model…
          </div>
        )}
        {status === "error" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-100 p-4 text-center text-sm text-red-700">
            <p className="font-medium">Unable to render interactive 3D preview</p>
            <p className="mt-1 text-xs text-slate-600">{errorText}</p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
        <span>
          Drag to orbit · Scroll to zoom · Right-drag to pan
          {meshStats ? ` · ${meshStats.meshes} meshes · ${meshStats.triangles.toLocaleString("en-US")} triangles` : ""}
        </span>
        <Button type="button" variant="outline" size="sm" onClick={() => setResetCounter((c) => c + 1)}>
          <RotateCcw className="h-3.5 w-3.5" />
          Reset view
        </Button>
      </div>
    </div>
  );
}

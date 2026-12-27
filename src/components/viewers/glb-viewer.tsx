"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Button } from "@/components/ui/button";
import { format } from "@/lib/i18n";
import { useMessages } from "@/lib/i18n/client";

function disposeTree(root: THREE.Object3D) {
  root.traverse((object) => {
    if (object instanceof THREE.SkinnedMesh) object.skeleton.dispose();
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points)) return;
    (object.geometry as THREE.BufferGeometry).dispose();
    for (const material of [object.material].flat() as THREE.Material[]) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) {
          value.dispose();
          if (value.image instanceof ImageBitmap) value.image.close();
        }
      }
      material.dispose();
    }
  });
}

interface GlbViewerProps {
  url: string;
  name: string;
  poster: ReactNode;
  onError: () => void;
}

export default function GlbViewer({ url, name, poster, onError }: GlbViewerProps) {
  const { t } = useMessages();
  const container = useRef<HTMLDivElement>(null);
  const reset = useRef<() => void>(undefined);
  const fail = useRef(onError);
  useEffect(() => {
    fail.current = onError;
  }, [onError]);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const host = container.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      fail.current();
      return;
    }
    const abort = new AbortController();
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100);
    const controls = new OrbitControls(camera, renderer.domElement);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.toneMapping = THREE.NeutralToneMapping;
    const generator = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const environment = generator.fromScene(room, 0.04);
    room.dispose();
    generator.dispose();
    scene.environment = environment.texture;
    // Softer surroundings and one key light keep the shape of pale models visible.
    scene.environmentIntensity = 0.55;
    const light = new THREE.DirectionalLight(0xffffff, 1.4);
    light.position.set(-1, 1.5, 1);
    scene.add(light);

    // Draw only when something changes, so an idle viewer costs nothing.
    let frame = 0;
    const draw = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        renderer.render(scene, camera);
      });
    };
    controls.addEventListener("change", draw);
    controls.listenToKeyEvents(host);
    const resize = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = host;
      if (!clientWidth || !clientHeight) return;
      renderer.setSize(clientWidth, clientHeight);
      camera.aspect = clientWidth / clientHeight;
      camera.updateProjectionMatrix();
      draw();
    });

    const load = async () => {
      const response = await fetch(url, { signal: abort.signal });
      if (!response.ok) throw new Error(`Model request failed: ${response.status}`);
      const gltf = await new GLTFLoader().parseAsync(await response.arrayBuffer(), new URL(".", new URL(url, location.href)).href);
      if (abort.signal.aborted) {
        disposeTree(gltf.scene);
        return;
      }
      scene.add(gltf.scene);
      const sphere = new THREE.Box3().setFromObject(gltf.scene).getBoundingSphere(new THREE.Sphere());
      const radius = sphere.radius || 1;
      const distance = (radius * 1.1) / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2));
      camera.near = radius / 100;
      camera.far = distance * 20;
      controls.minDistance = radius / 10;
      controls.maxDistance = distance * 5;
      reset.current = () => {
        controls.target.copy(sphere.center);
        camera.position.set(0.5, 0.4, 1).normalize().multiplyScalar(distance).add(sphere.center);
        camera.updateProjectionMatrix();
        controls.update();
        draw();
      };
      host.appendChild(renderer.domElement);
      resize.observe(host);
      reset.current();
      setIsReady(true);
    };
    load().catch((error: unknown) => {
      if (abort.signal.aborted) return;
      console.error(error);
      fail.current();
    });

    return () => {
      abort.abort();
      cancelAnimationFrame(frame);
      resize.disconnect();
      controls.dispose();
      disposeTree(scene);
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [url]);

  return (
    <>
      <div
        ref={container}
        role="img"
        // The keyboard rotates the model, so the view needs focus.
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        aria-label={format(t.viewer.help3d, { name })}
        className="absolute inset-0"
      />
      {isReady ? (
        <Button variant="outline" size="sm" className="absolute right-3 bottom-3" onClick={() => reset.current?.()}>
          {t.viewer.reset}
        </Button>
      ) : (
        <>
          {poster}
          <p role="status" className="absolute right-3 bottom-3 rounded-md bg-background px-3 py-2.5 text-sm">
            {t.viewer.loading3d}
          </p>
        </>
      )}
    </>
  );
}

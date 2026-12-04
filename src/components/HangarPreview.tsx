import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { getAircraftSpec, getPaintScheme } from '../game/aircraftData';
import { buildJetModel, JetRig, updateJetAnimation } from '../game/models/jetBuilder';
import { AircraftId, PaintId } from '../game/types';
import {
  createRadialShadowTexture,
  createStudioEnvironment,
  detectSoftwareWebGL,
  scheduleSoftwareFrame,
} from '../game/webglUtils';

interface HangarPreviewProps {
  jetId: AircraftId;
  paintId: PaintId;
  gearDown: boolean;
}

export function HangarPreview({ jetId, paintId, gearDown }: HangarPreviewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const gearRef = useRef(gearDown);
  gearRef.current = gearDown;

  const sceneRef = useRef<{
    scene: THREE.Scene;
    renderer: THREE.WebGLRenderer;
    rig: JetRig | null;
    maxAnisotropy: number;
    isSoftwareGl: boolean;
  } | null>(null);

  const yawOffsetRef = useRef(0.55);
  const pitchOffsetRef = useRef(0.18);
  const draggingRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 450);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090E17');
    scene.fog = new THREE.FogExp2('#090E17', 0.018);

    const envTex = createStudioEnvironment(renderer, scene);
    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 800) / Math.max(1, container.clientHeight || 450),
      0.2,
      200
    );

    // Hangar studio lighting rig
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4de, 2.2);
    keyLight.position.set(10, 14, 10);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.35);
    rimLight.position.set(-12, 8, -12);
    scene.add(rimLight);

    // Hangar floor & circular turntable pad
    const floorGeo = new THREE.PlaneGeometry(140, 140);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.48,
      metalness: 0.35,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -1.35;
    floor.receiveShadow = true;
    scene.add(floor);

    const padGeo = new THREE.CylinderGeometry(8.2, 8.6, 0.24, 48);
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.35,
      metalness: 0.65,
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.y = -1.24;
    pad.receiveShadow = true;
    scene.add(pad);

    const ringGeo = new THREE.RingGeometry(7.6, 7.85, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = -1.11;
    scene.add(ring);

    const shadowTex = createRadialShadowTexture();
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 14),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.09;
    scene.add(shadowPlane);

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    sceneRef.current = {
      scene,
      renderer,
      rig: null,
      maxAnisotropy,
      isSoftwareGl,
    };

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      if (!draggingRef.current) {
        yawOffsetRef.current += dt * 0.28;
      }

      const rig = sceneRef.current?.rig;
      if (rig) {
        updateJetAnimation(rig, 0.35, 0, 0, gearRef.current, elapsed, dt);
        rig.root.position.y = THREE.MathUtils.damp(
          rig.root.position.y,
          gearRef.current ? 0.28 : 0.75 + Math.sin(elapsed * 1.4) * 0.12,
          5,
          dt
        );
      }

      const dist = 17.5;
      const cx = Math.sin(yawOffsetRef.current) * Math.cos(pitchOffsetRef.current) * dist;
      const cy = Math.sin(pitchOffsetRef.current) * dist + 1.2;
      const cz = Math.cos(yawOffsetRef.current) * Math.cos(pitchOffsetRef.current) * dist;
      camera.position.set(cx, cy, cz);
      camera.lookAt(0, 0.25, 0);

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        scheduleSoftwareFrame(renderer, tick, (id) => {
          timerId = id;
        });
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      window.removeEventListener('resize', handleResize);
      if (sceneRef.current?.rig) {
        scene.remove(sceneRef.current.rig.root);
        sceneRef.current.rig.dispose();
      }
      floorGeo.dispose();
      floorMat.dispose();
      padGeo.dispose();
      padMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      shadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
    };
  }, []);

  // Swap 3D jet model smoothly when selection or paint changes
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;
    if (ctx.rig) {
      ctx.scene.remove(ctx.rig.root);
      ctx.rig.dispose();
      ctx.rig = null;
    }
    const spec = getAircraftSpec(jetId);
    const paint = getPaintScheme(paintId);
    const rig = buildJetModel(spec, paint, ctx.maxAnisotropy, !ctx.isSoftwareGl);
    rig.gearProgress = gearRef.current ? 1 : 0;
    rig.root.position.y = gearRef.current ? 0.28 : 0.75;
    ctx.scene.add(rig.root);
    ctx.rig = rig;
  }, [jetId, paintId]);

  return (
    <div
      ref={mountRef}
      className="h-full w-full cursor-grab active:cursor-grabbing"
      onPointerDown={(e) => {
        draggingRef.current = true;
        lastPointerRef.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        const dx = e.clientX - lastPointerRef.current.x;
        const dy = e.clientY - lastPointerRef.current.y;
        lastPointerRef.current = { x: e.clientX, y: e.clientY };
        yawOffsetRef.current -= dx * 0.008;
        pitchOffsetRef.current = THREE.MathUtils.clamp(pitchOffsetRef.current + dy * 0.005, 0.04, 0.75);
      }}
      onPointerUp={() => {
        draggingRef.current = false;
      }}
      onPointerLeave={() => {
        draggingRef.current = false;
      }}
    />
  );
}

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface TicketScene3DProps {
  showTitle: string;
  showDateLabel: string;
  showTimeLabel: string;
  priceLabel: string;
}

function createPaperGrainTexture(baseHex: string, noiseStrength = 10): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  const img = ctx.getImageData(0, 0, 256, 256);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const grain = (Math.random() - 0.5) * noiseStrength;
    d[i] = Math.max(0, Math.min(255, d[i] + grain));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + grain));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + grain));
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBumpTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  const img = ctx.getImageData(0, 0, 256, 256);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = 120 + Math.floor(Math.random() * 24);
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createFrontFaceTexture(
  showTitle: string,
  showDateLabel: string,
  showTimeLabel: string,
  priceLabel: string,
): THREE.CanvasTexture {
  const w = 1024;
  const h = 480;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Rich charcoal-obsidian matte linen front for dramatic figure-ground contrast on ivory
  ctx.fillStyle = '#181613';
  ctx.fillRect(0, 0, w, h);

  // Crisp ivory right stub panel
  ctx.fillStyle = '#F3EFE6';
  ctx.fillRect(728, 0, w - 728, h);

  // Subtle linen grain across dark body
  for (let i = 0; i < 3600; i++) {
    const x = Math.random() * 728;
    const y = Math.random() * h;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(184,155,114,0.03)';
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  // Subtle champagne-bronze inner architectural border on main body
  ctx.strokeStyle = 'rgba(184, 155, 114, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(28, 28, 672, h - 56);

  // Top metallic foil strip
  ctx.fillStyle = '#B89B72';
  ctx.fillRect(28, 28, 672, 5);

  // Eyebrow
  ctx.fillStyle = '#C8AE85';
  ctx.font = '600 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('MINI CINEMA   ·   ADMIT ONE', 62, 86);

  // Main show title
  ctx.fillStyle = '#F7F5F0';
  ctx.font = '500 58px "Cormorant Garamond", Georgia, serif';
  const safeTitle = (showTitle || 'Evening Screening').slice(0, 24);
  ctx.fillText(safeTitle, 62, 168);

  // Tagline
  ctx.fillStyle = '#B0A99D';
  ctx.font = '400 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('A little escape from the everyday.', 62, 212);

  // Horizontal rule
  ctx.strokeStyle = 'rgba(184, 155, 114, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(62, 256);
  ctx.lineTo(668, 256);
  ctx.stroke();

  // Compact non-overlapping date label
  const compactDate = showDateLabel.replace(/^[A-Za-z]+,\s*/, '').replace(/,\s*/, ' ');
  const cols = [
    { label: 'SEATING', value: 'Premium Bed', x: 62 },
    { label: 'DATE', value: compactDate || 'Tonight', x: 242 },
    { label: 'SHOWTIME', value: showTimeLabel || '9:00 PM', x: 422 },
    { label: 'PRICE', value: priceLabel || '₹50', x: 576 },
  ];
  cols.forEach((col) => {
    ctx.fillStyle = '#C8AE85';
    ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(col.label, col.x, 298);
    ctx.fillStyle = '#F7F5F0';
    ctx.font = '500 21px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(col.value, col.x, 332);
  });

  // Footer micro-serial
  ctx.fillStyle = '#9C9589';
  ctx.font = '400 15px "IBM Plex Mono", monospace';
  ctx.fillText('HOSTEL LOUNGE   ·   BED 01   ·   VERIFIED AT ENTRY', 62, 412);

  // Perforation line divider
  ctx.save();
  ctx.strokeStyle = '#9E9382';
  ctx.lineWidth = 2;
  ctx.setLineDash([7, 9]);
  ctx.beginPath();
  ctx.moveTo(728, 24);
  ctx.lineTo(728, h - 24);
  ctx.stroke();
  ctx.restore();

  // Right stub section — high-contrast ivory pass stub with crisp dark QR grid
  ctx.strokeStyle = '#D5CCBC';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(752, 28, w - 780, h - 56);

  ctx.fillStyle = '#7A603B';
  ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('DIGITAL PASS', 876, 86);

  const qx = 796;
  const qy = 114;
  const size = 160;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(qx - 10, qy - 10, size + 20, size + 20);
  ctx.strokeStyle = '#141311';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(qx - 10, qy - 10, size + 20, size + 20);

  const cells = 11;
  const cell = size / cells;
  ctx.fillStyle = '#141311';
  const isFinder = (r: number, c: number) =>
    (r < 3 && c < 3) || (r < 3 && c >= cells - 3) || (r >= cells - 3 && c < 3);

  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      if (isFinder(r, c)) {
        const localR = r >= cells - 3 ? r - (cells - 3) : r;
        const localC = c >= cells - 3 ? c - (cells - 3) : c;
        if (localR === 0 || localR === 2 || localC === 0 || localC === 2 || (localR === 1 && localC === 1)) {
          ctx.fillRect(qx + c * cell, qy + r * cell, cell - 1, cell - 1);
        }
      } else if ((r * 7 + c * 13 + (r ^ c) * 3) % 3 === 0) {
        ctx.fillRect(qx + c * cell, qy + r * cell, cell - 1, cell - 1);
      }
    }
  }

  ctx.fillStyle = '#141311';
  ctx.font = '500 15px "IBM Plex Mono", monospace';
  ctx.fillText('TKT-2026-0001', 876, 330);
  ctx.fillStyle = '#63605A';
  ctx.font = '400 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Scan on arrival', 876, 360);

  // Subtle bronze barcode strip below stub
  const bx = 796;
  for (let i = 0; i < 29; i++) {
    const bw = (i * 3 + 1) % 3 === 0 ? 3 : 1.5;
    ctx.fillStyle = i % 5 === 0 ? '#8C6F47' : '#141311';
    ctx.fillRect(bx + i * 5.6, 386, bw, 28);
  }
  ctx.textAlign = 'left';

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBackFaceTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 480;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#181714';
  ctx.fillRect(0, 0, w, h);

  // Subtle grain
  for (let i = 0; i < 2800; i++) {
    ctx.fillStyle = 'rgba(255,255,255,0.02)';
    ctx.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5);
  }

  ctx.strokeStyle = 'rgba(140, 111, 71, 0.55)';
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, w - 64, h - 64);

  ctx.fillStyle = '#B89B72';
  ctx.font = '500 18px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOUSE SCREENING  ·  MINI CINEMA', w / 2, 165);

  ctx.fillStyle = '#F7F5F0';
  ctx.font = '400 54px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('Your Night. Your Screen.', w / 2, 240);

  ctx.fillStyle = '#9C968C';
  ctx.font = '400 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Present the front QR pass at the lounge entrance. Valid for single admission.', w / 2, 315);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 120);
  grad.addColorStop(0, 'rgba(20, 19, 17, 0.22)');
  grad.addColorStop(0.55, 'rgba(20, 19, 17, 0.08)');
  grad.addColorStop(1, 'rgba(20, 19, 17, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

function createTicketShape(width: number, height: number, notchRadius: number): THREE.Shape {
  const hw = width / 2;
  const hh = height / 2;
  const r = 0.08;
  const shape = new THREE.Shape();

  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  // Right semi-circular ticket notch
  shape.lineTo(hw, -notchRadius);
  shape.absarc(hw, 0, notchRadius, -Math.PI / 2, Math.PI / 2, true);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  // Left semi-circular ticket notch
  shape.lineTo(-hw, notchRadius);
  shape.absarc(-hw, 0, notchRadius, Math.PI / 2, -Math.PI / 2, true);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  return shape;
}

export function TicketScene3D({
  showTitle,
  showDateLabel,
  showTimeLabel,
  priceLabel,
}: TicketScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const propsRef = useRef({ showTitle, showDateLabel, showTimeLabel, priceLabel });
  propsRef.current = { showTitle, showDateLabel, showTimeLabel, priceLabel };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 300);
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0, 0.35, 7.6);
    camera.lookAt(0, 0, 0);

    // Studio environment map for brushed bronze reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    // Balanced warm/cool lighting rig
    const hemi = new THREE.HemisphereLight(0xf6f1e6, 0x8f8577, 0.72);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.35);
    keyLight.position.set(4.5, 5.5, 6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -4;
      keyLight.shadow.camera.right = 4;
      keyLight.shadow.camera.top = 4;
      keyLight.shadow.camera.bottom = -4;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xdce3ed, 0.85);
    rimLight.position.set(-4.5, 2.5, -5);
    scene.add(rimLight);

    // Composite 3D Cinema Ticket Group
    const ticketGroup = new THREE.Group();
    scene.add(ticketGroup);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const paperTex = createPaperGrainTexture('#F5F1E8', 8);
    paperTex.anisotropy = maxAniso;
    const bumpTex = createBumpTexture();

    const frontTex = createFrontFaceTexture(
      propsRef.current.showTitle,
      propsRef.current.showDateLabel,
      propsRef.current.showTimeLabel,
      propsRef.current.priceLabel,
    );
    frontTex.anisotropy = maxAniso;

    const backTex = createBackFaceTexture();
    backTex.anisotropy = maxAniso;

    const ticketW = 4.6;
    const ticketH = 2.15;
    const ticketDepth = 0.065;

    // 1. Primary silhouette: Extruded archival card stock body with semi-circular notches
    const bodyShape = createTicketShape(ticketW, ticketH, 0.2);
    const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
      depth: ticketDepth,
      bevelEnabled: true,
      bevelThickness: 0.018,
      bevelSize: 0.014,
      bevelSegments: 2,
      curveSegments: 20,
    });
    bodyGeo.center();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x26231e,
      bumpMap: bumpTex,
      bumpScale: 0.005,
      roughness: 0.68,
      metalness: 0.12,
    });
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.castShadow = !isSoftwareGl;
    bodyMesh.receiveShadow = !isSoftwareGl;
    ticketGroup.add(bodyMesh);

    // 2. Printed front archival face plate
    const faceGeo = new THREE.PlaneGeometry(ticketW - 0.14, ticketH - 0.08);
    const frontMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: frontTex,
      bumpMap: bumpTex,
      bumpScale: 0.004,
      roughness: 0.72,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const frontMesh = new THREE.Mesh(faceGeo, frontMat);
    frontMesh.position.z = ticketDepth / 2 + 0.021;
    ticketGroup.add(frontMesh);

    // 3. Printed back charcoal linen face plate
    const backMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: backTex,
      roughness: 0.78,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const backMesh = new THREE.Mesh(faceGeo, backMat);
    backMesh.rotation.y = Math.PI;
    backMesh.position.z = -(ticketDepth / 2 + 0.021);
    ticketGroup.add(backMesh);

    // 4. Brushed champagne-bronze metallic spine trim bar (accent detail)
    const bronzeMat = new THREE.MeshPhysicalMaterial({
      color: 0xb19063,
      metalness: 0.92,
      roughness: 0.24,
      clearcoat: 0.35,
      clearcoatRoughness: 0.25,
    });

    const topTrimGeo = new THREE.BoxGeometry(ticketW - 0.18, 0.032, 0.105);
    const topTrim = new THREE.Mesh(topTrimGeo, bronzeMat);
    topTrim.position.set(0, ticketH / 2 + 0.008, 0);
    ticketGroup.add(topTrim);

    // 5. Metallic foil corner pins & perforation bar
    const perfGeo = new THREE.BoxGeometry(0.016, ticketH - 0.28, 0.102);
    const perfBar = new THREE.Mesh(perfGeo, bronzeMat);
    perfBar.position.set(ticketW * 0.214, 0, 0);
    ticketGroup.add(perfBar);

    // 6. Soft grounded architectural contact shadow beneath ticket
    const shadowTex = createContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(5.6, 2.2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
    });
    const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.set(0, -1.62, 0);
    scene.add(shadowDisc);

    // Initial poised resting angle
    ticketGroup.rotation.set(0.09, -0.34, 0.035);

    // Interactive state (pointer parallax, drag flip, scroll tilt)
    let pointerX = 0;
    let pointerY = 0;
    let dragOffsetY = 0;
    let isDragging = false;
    let lastClientX = 0;
    let scrollFactor = 0;
    const startMs = performance.now();
    let prevMs = startMs;

    const onPointerMove = (e: PointerEvent) => {
      if (isDragging) {
        const dx = e.clientX - lastClientX;
        lastClientX = e.clientX;
        dragOffsetY += dx * 0.0085;
        if (isSoftwareGl) requestOnDemandRender();
        return;
      }
      const rect = container.getBoundingClientRect();
      pointerX = ((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 2;
      pointerY = ((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 2;
    };

    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastClientX = e.clientX;
    };

    const onPointerUp = () => {
      isDragging = false;
    };

    const onScroll = () => {
      scrollFactor = Math.min(1, Math.max(0, window.scrollY / 650));
    };

    const onResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 300);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (isSoftwareGl || prefersReducedMotion) requestOnDemandRender();
    };

    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let disposed = false;

    const updatePose = (dt: number, elapsed: number) => {
      const floatY = prefersReducedMotion ? 0 : Math.sin(elapsed * 0.85) * 0.08;
      const idleRotY = prefersReducedMotion ? -0.3 : -0.28 + Math.sin(elapsed * 0.35) * 0.16;

      const targetRotY = idleRotY + dragOffsetY + pointerX * 0.16 + scrollFactor * 0.45;
      const targetRotX = 0.08 + pointerY * 0.1 + scrollFactor * 0.12;
      const targetRotZ = 0.025 - pointerX * 0.025;

      const lambda = 4.2;
      ticketGroup.position.y = THREE.MathUtils.damp(ticketGroup.position.y, floatY + scrollFactor * 0.25, lambda, dt);
      ticketGroup.rotation.y = THREE.MathUtils.damp(ticketGroup.rotation.y, targetRotY, lambda, dt);
      ticketGroup.rotation.x = THREE.MathUtils.damp(ticketGroup.rotation.x, targetRotX, lambda, dt);
      ticketGroup.rotation.z = THREE.MathUtils.damp(ticketGroup.rotation.z, targetRotZ, lambda, dt);

      shadowDisc.scale.setScalar(1 - floatY * 0.35);
      shadowMat.opacity = 0.65 - floatY * 0.5;
    };

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 90);
        }
      };
      frameId = window.setTimeout(poll, 8);
    }

    function requestOnDemandRender() {
      if (disposed) return;
      updatePose(0.16, 0);
      renderer.render(scene, camera);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    if (prefersReducedMotion || isSoftwareGl) {
      renderer.render(scene, camera);
    } else {
      const tick = () => {
        if (disposed) return;
        const now = performance.now();
        const dt = Math.min((now - prevMs) / 1000, 0.05);
        prevMs = now;
        const elapsed = (now - startMs) / 1000;
        updatePose(dt, elapsed);
        renderer.render(scene, camera);
        frameId = requestAnimationFrame(tick);
      };
      frameId = requestAnimationFrame(tick);
    }

    // Also allow gentle periodic software-GL update only when user interacts
    const onPointerEnter = () => {
      if (isSoftwareGl && !prefersReducedMotion) {
        afterDraw(() => {
          if (!disposed) {
            updatePose(0.2, 0.5);
            renderer.render(scene, camera);
          }
        });
      }
    };
    container.addEventListener('pointerenter', onPointerEnter);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerdown', onPointerDown);
      container.removeEventListener('pointerenter', onPointerEnter);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);

      bodyGeo.dispose();
      faceGeo.dispose();
      topTrimGeo.dispose();
      perfGeo.dispose();
      shadowGeo.dispose();
      bodyMat.dispose();
      frontMat.dispose();
      backMat.dispose();
      bronzeMat.dispose();
      shadowMat.dispose();
      paperTex.dispose();
      bumpTex.dispose();
      frontTex.dispose();
      backTex.dispose();
      shadowTex.dispose();
      envTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  if (webglFailed) {
    return (
      <div className="w-full h-full flex items-center justify-center px-4">
        <div className="ticket-paper border border-[#DFD9CE] p-8 max-w-md w-full shadow-[0_20px_50px_rgba(20,19,17,0.08)]">
          <p className="text-[11px] tracking-[0.2em] uppercase text-[#8C6F47] mb-3">
            Mini Cinema · Admit One
          </p>
          <p className="font-display text-3xl text-[#141311] mb-2">{showTitle}</p>
          <p className="text-sm text-[#63605A] mb-6">
            {showDateLabel} · {showTimeLabel} · {priceLabel}
          </p>
          <div className="border-t border-dashed border-[#C9C0B0] pt-4 flex items-center justify-between text-xs font-mono text-[#63605A]">
            <span>PREMIUM BED</span>
            <span>DIGITAL PASS</span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      data-testid="cinema-ticket-3d"
      className="w-full h-full min-h-[320px] sm:min-h-[380px] lg:min-h-[440px] cursor-grab active:cursor-grabbing select-none"
      aria-label="Interactive 3D Mini Cinema Admission Ticket. Drag horizontally to inspect front and back."
      role="img"
    />
  );
}

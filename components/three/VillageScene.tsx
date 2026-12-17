'use client';

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { ThemeMode } from '@/components/PreferencesProvider';
import { EscalationBridge } from '@/components/three/EscalationBridge';
import {
  createSoftGlowTexture,
  getScenePalette,
  getStreamCenterZ,
  getTerrainHeight,
  type ScenePalette,
} from '@/components/three/terrain';
import {
  CivicHall,
  ElectricityInfrastructure,
  PalmTree,
  SchoolBuilding,
  SolarStreetLamp,
  StoneFootbridge,
  VillageHome,
  VillageTree,
  WaterTank,
} from '@/components/three/VillageModels';

interface VillageSceneProps {
  theme: ThemeMode;
}

function SkyAtmosphere({ palette }: { palette: ScenePalette }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uTop: { value: new THREE.Color(palette.skyTop) },
          uHorizon: { value: new THREE.Color(palette.skyHorizon) },
          uBottom: { value: new THREE.Color(palette.skyBottom) },
        },
        vertexShader: `
          varying vec3 vWorldPos;
          void main() {
            vec4 worldPosition = modelMatrix * vec4(position, 1.0);
            vWorldPos = worldPosition.xyz;
            gl_Position = projectionMatrix * viewMatrix * worldPosition;
          }
        `,
        fragmentShader: `
          uniform vec3 uTop;
          uniform vec3 uHorizon;
          uniform vec3 uBottom;
          varying vec3 vWorldPos;
          void main() {
            float h = normalize(vWorldPos).y;
            vec3 col = mix(uHorizon, uTop, smoothstep(0.0, 0.55, max(h, 0.0)));
            col = mix(col, uBottom, smoothstep(0.0, 0.3, max(-h, 0.0)));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    [palette.skyBottom, palette.skyHorizon, palette.skyTop],
  );

  useEffect(() => {
    return () => material.dispose();
  }, [material]);

  return (
    <mesh material={material}>
      <sphereGeometry args={[48, 24, 16]} />
    </mesh>
  );
}

function CelestialOrb({
  palette,
  glowTexture,
}: {
  palette: ScenePalette;
  glowTexture: THREE.Texture;
}) {
  return (
    <group position={[11.5, 8.2, -22]}>
      <mesh>
        <sphereGeometry args={[1.15, 20, 20]} />
        <meshBasicMaterial color={palette.celestialColor} />
      </mesh>
      <sprite scale={[9.5, 9.5, 1]}>
        <spriteMaterial
          map={glowTexture}
          color={palette.celestialColor}
          transparent
          opacity={0.55}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </sprite>
    </group>
  );
}

function DistantMountainRange({
  zPos,
  heightScale,
  seedOffset,
  color,
}: {
  zPos: number;
  heightScale: number;
  seedOffset: number;
  color: string;
}) {
  const geometry = useMemo(() => {
    const width = 58;
    const segments = 48;
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2, -6);
    for (let i = 0; i <= segments; i++) {
      const x = -width / 2 + (i / segments) * width;
      const y =
        Math.sin(x * 0.16 + seedOffset) * heightScale * 0.7 +
        Math.cos(x * 0.35 - seedOffset) * heightScale * 0.35 +
        heightScale * 0.55;
      shape.lineTo(x, y);
    }
    shape.lineTo(width / 2, -6);
    shape.closePath();
    return new THREE.ShapeGeometry(shape);
  }, [heightScale, seedOffset]);

  useEffect(() => {
    return () => geometry.dispose();
  }, [geometry]);

  return (
    <mesh geometry={geometry} position={[0, -1.6, zPos]}>
      <meshBasicMaterial color={color} />
    </mesh>
  );
}

function SculptedTerrain({ palette }: { palette: ScenePalette }) {
  const geometry = useMemo(() => {
    const geo = new THREE.PlaneGeometry(38, 28, 72, 54);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    if (!pos) return geo;

    const colors = new Float32Array(pos.count * 3);
    const tempColor = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = getTerrainHeight(x, z);
      pos.setY(i, y);

      const distStream = Math.abs(z - getStreamCenterZ(x));
      if (distStream < 0.72) {
        const bankMix = THREE.MathUtils.clamp(distStream / 0.72, 0, 1);
        tempColor.copy(palette.earthBank).lerp(palette.grassLow, bankMix);
      } else if (y > -0.5) {
        const ridgeMix = THREE.MathUtils.clamp((y + 0.5) / 1.4, 0, 1);
        tempColor.copy(palette.grassMid).lerp(palette.hillHigh, ridgeMix);
      } else {
        const valleyMix = THREE.MathUtils.clamp((y + 1.85) / 1.35, 0, 1);
        tempColor.copy(palette.grassLow).lerp(palette.grassMid, valleyMix);
      }

      colors[i * 3] = tempColor.r;
      colors[i * 3 + 1] = tempColor.g;
      colors[i * 3 + 2] = tempColor.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, [palette.earthBank, palette.grassLow, palette.grassMid, palette.hillHigh]);

  useEffect(() => {
    return () => geometry.dispose();
  }, [geometry]);

  return (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial vertexColors flatShading roughness={0.94} metalness={0.02} />
    </mesh>
  );
}

function buildTerrainRibbon(
  points: THREE.Vector3[],
  halfWidth: number,
  yOffset: number,
  segments = 48,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const vertices: number[] = [];
  const indices: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t).setY(0).normalize();
    const side = new THREE.Vector3().crossVectors(tangent, up).normalize();

    const left = p.clone().addScaledVector(side, -halfWidth);
    const right = p.clone().addScaledVector(side, halfWidth);
    left.y = getTerrainHeight(left.x, left.z) + yOffset;
    right.y = getTerrainHeight(right.x, right.z) + yOffset;

    vertices.push(left.x, left.y, left.z, right.x, right.y, right.z);

    if (i < segments) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function VillageRoad({ palette }: { palette: ScenePalette }) {
  const { roadGeo, vergeGeo } = useMemo(() => {
    const waypoints = [
      new THREE.Vector3(-8.5, 0, 2.2),
      new THREE.Vector3(-5.0, 0, 1.55),
      new THREE.Vector3(-1.8, 0, 1.45),
      new THREE.Vector3(1.6, 0, 1.65),
      new THREE.Vector3(5.2, 0, 1.15),
      new THREE.Vector3(8.5, 0, 0.4),
    ];
    return {
      roadGeo: buildTerrainRibbon(waypoints, 0.46, 0.04, 56),
      vergeGeo: buildTerrainRibbon(waypoints, 0.58, 0.025, 56),
    };
  }, []);

  useEffect(() => {
    return () => {
      roadGeo.dispose();
      vergeGeo.dispose();
    };
  }, [roadGeo, vergeGeo]);

  return (
    <group>
      <mesh geometry={vergeGeo} receiveShadow>
        <meshStandardMaterial color="#94a3b8" roughness={0.95} />
      </mesh>
      <mesh geometry={roadGeo} receiveShadow>
        <meshStandardMaterial color={palette.roadColor} roughness={0.86} />
      </mesh>
    </group>
  );
}

function VillageStream({ palette }: { palette: ScenePalette }) {
  const waterRef = useRef<THREE.MeshStandardMaterial>(null);

  const waterGeo = useMemo(() => {
    const vertices: number[] = [];
    const indices: number[] = [];
    const segments = 48;
    const xStart = -15;
    const xEnd = 15;
    const halfWidth = 0.68;

    for (let i = 0; i <= segments; i++) {
      const x = THREE.MathUtils.lerp(xStart, xEnd, i / segments);
      const cz = getStreamCenterZ(x);
      vertices.push(x, -1.78, cz - halfWidth, x, -1.78, cz + halfWidth);
      if (i < segments) {
        const base = i * 2;
        indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }, []);

  useEffect(() => {
    return () => waterGeo.dispose();
  }, [waterGeo]);

  useFrame((state) => {
    if (!waterRef.current) return;
    waterRef.current.emissiveIntensity =
      (palette.windowIntensity > 1 ? 0.32 : 0.14) + Math.sin(state.clock.elapsedTime * 1.4) * 0.05;
  });

  return (
    <mesh geometry={waterGeo} receiveShadow>
      <meshStandardMaterial
        ref={waterRef}
        color={palette.waterColor}
        emissive={palette.waterEmissive}
        emissiveIntensity={0.2}
        roughness={0.16}
        metalness={0.55}
        transparent
        opacity={0.86}
      />
    </mesh>
  );
}

function SoftFireflies({
  palette,
  glowTexture,
}: {
  palette: ScenePalette;
  glowTexture: THREE.Texture;
}) {
  const count = 64;
  const pointsRef = useRef<THREE.Points>(null);

  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const seed1 = Math.sin(i * 12.9898) * 43758.5453;
      const seed2 = Math.sin(i * 78.233) * 43758.5453;
      const seed3 = Math.sin(i * 39.425) * 43758.5453;
      arr[i * 3] = (seed1 - Math.floor(seed1) - 0.5) * 20;
      arr[i * 3 + 1] = (seed2 - Math.floor(seed2)) * 4.4 - 0.8;
      arr[i * 3 + 2] = (seed3 - Math.floor(seed3) - 0.5) * 14;
    }
    return arr;
  }, []);

  useFrame((state) => {
    if (!pointsRef.current) return;
    pointsRef.current.rotation.y = state.clock.elapsedTime * 0.025;
    pointsRef.current.position.y = Math.sin(state.clock.elapsedTime * 0.55) * 0.14;
  });

  return (
    <points ref={pointsRef}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          count={count}
          array={positions}
          itemSize={3}
        />
      </bufferGeometry>
      <pointsMaterial
        map={glowTexture}
        size={palette.windowIntensity > 1 ? 0.28 : 0.22}
        color={palette.fireflyColor}
        transparent
        opacity={palette.windowIntensity > 1 ? 0.85 : 0.58}
        blending={THREE.AdditiveBlending}
        depthWrite={false}
        sizeAttenuation
      />
    </points>
  );
}

function VillageWorld({ theme }: { theme: ThemeMode }) {
  const palette = useMemo(() => getScenePalette(theme), [theme]);
  const glowTexture = useMemo(() => createSoftGlowTexture(64), []);
  const scrollRatioRef = useRef(0);
  const lookTargetRef = useRef(new THREE.Vector3(0, -0.35, -1.5));
  const { camera } = useThree();

  useEffect(() => {
    return () => glowTexture.dispose();
  }, [glowTexture]);

  useEffect(() => {
    const onScroll = () => {
      const maxScroll = Math.max(1, document.body.scrollHeight - window.innerHeight);
      scrollRatioRef.current = Math.min(1, window.scrollY / maxScroll);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useFrame((state, delta) => {
    const damp = 1 - Math.exp(-3.5 * Math.min(delta, 0.08));
    const scroll = scrollRatioRef.current;

    const targetCamX = state.pointer.x * 0.85 + scroll * 0.7;
    const targetCamY = 2.75 - scroll * 0.45 + state.pointer.y * 0.22;
    const targetCamZ = 10.2 - scroll * 2.1;

    camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetCamX, damp);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetCamY, damp);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetCamZ, damp);

    lookTargetRef.current.set(
      THREE.MathUtils.lerp(lookTargetRef.current.x, state.pointer.x * 0.35 + scroll * 0.65, damp),
      THREE.MathUtils.lerp(lookTargetRef.current.y, -0.3 + scroll * 0.45, damp),
      THREE.MathUtils.lerp(lookTargetRef.current.z, -1.4 - scroll * 1.4, damp),
    );
    camera.lookAt(lookTargetRef.current);
  });

  // Grounded placements computed directly from terrain heightmap
  const at = (x: number, z: number, offsetY = 0): [number, number, number] => [
    x,
    getTerrainHeight(x, z) + offsetY,
    z,
  ];

  const bridgeX = -0.35;
  const bridgeZ = getStreamCenterZ(bridgeX);

  return (
    <>
      <fogExp2 attach="fog" args={[palette.fogColor, palette.fogDensity]} />
      <SkyAtmosphere palette={palette} />
      <CelestialOrb palette={palette} glowTexture={glowTexture} />

      {/* Three-point architectural lighting with real directional ground shadows */}
      <ambientLight color={palette.ambientColor} intensity={palette.ambientIntensity} />
      <hemisphereLight
        color={palette.hemiSky}
        groundColor={palette.hemiGround}
        intensity={palette.hemiIntensity}
      />
      <directionalLight
        castShadow
        position={[9, 13, 8]}
        intensity={palette.sunIntensity}
        color={palette.sunColor}
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
        shadow-bias={-0.0005}
        shadow-camera-near={2}
        shadow-camera-far={34}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
      />
      <directionalLight
        position={[-9, 6, -10]}
        intensity={palette.rimIntensity}
        color={palette.rimColor}
      />
      {/* Warm uplight illuminating the Civic Hall colonnade */}
      <pointLight
        position={[2.2, getTerrainHeight(2.2, -5.2) + 1.8, -4.1]}
        intensity={theme === 'dark' ? 3.2 : 1.4}
        color="#f59e0b"
        distance={10}
      />

      {/* Layered mountain horizons */}
      <DistantMountainRange
        zPos={-19}
        heightScale={3.4}
        seedOffset={0.6}
        color={palette.ridgeFar}
      />
      <DistantMountainRange
        zPos={-13}
        heightScale={2.2}
        seedOffset={2.4}
        color={palette.ridgeNear}
      />

      {/* Sculpted ground, winding village road & shimmering stream */}
      <SculptedTerrain palette={palette} />
      <VillageRoad palette={palette} />
      <VillageStream palette={palette} />
      <StoneFootbridge position={[bridgeX, -1.9, bridgeZ]} rotationY={0.12} palette={palette} />

      {/* Village cottages sitting cleanly on stone plinths */}
      <VillageHome
        position={at(-4.5, 0.25)}
        rotationY={0.32}
        roofColor="#b45309"
        wallColor="#f7efe2"
        accentColor="#9a3412"
        palette={palette}
      />
      <VillageHome
        position={at(-3.1, 2.55)}
        rotationY={2.75}
        roofColor="#9a3412"
        wallColor="#fef3c7"
        accentColor="#78350f"
        scale={0.94}
        palette={palette}
      />
      <VillageHome
        position={at(3.15, 2.6)}
        rotationY={-2.55}
        roofColor="#c2410c"
        wallColor="#f1f5f9"
        accentColor="#0f766e"
        scale={0.96}
        palette={palette}
      />
      <VillageHome
        position={at(4.9, 0.05)}
        rotationY={-0.48}
        roofColor="#b45309"
        wallColor="#f5ebe0"
        accentColor="#7c2d12"
        scale={1.06}
        palette={palette}
      />

      {/* Village civic & utility infrastructure */}
      <SchoolBuilding position={at(-3.65, -2.05)} rotationY={0.28} palette={palette} />
      <WaterTank position={at(-6.15, -1.25)} palette={palette} />
      <ElectricityInfrastructure
        poles={[
          [-5.2, 2.15],
          [-1.5, 2.05],
          [2.2, 2.15],
          [5.6, 1.55],
        ]}
        palette={palette}
      />

      {/* Solar streetlamps along the village road */}
      <SolarStreetLamp position={at(-2.7, 1.0)} rotationY={0.1} palette={palette} />
      <SolarStreetLamp position={at(0.55, 1.1)} rotationY={-0.15} palette={palette} />
      <SolarStreetLamp position={at(3.9, 0.9)} rotationY={-0.3} palette={palette} />

      {/* Organic Neem/Banyan groves & riverside palms */}
      <VillageTree position={at(-6.4, 2.4)} scale={1.15} variant="banyan" palette={palette} />
      <VillageTree position={at(-1.8, -1.6)} scale={0.95} variant="neem" palette={palette} />
      <VillageTree position={at(4.35, -1.85)} scale={1.2} variant="banyan" palette={palette} />
      <VillageTree position={at(6.1, 2.45)} scale={1.05} variant="gold" palette={palette} />
      <VillageTree position={at(-5.2, -3.5)} scale={1.3} variant="neem" palette={palette} />

      <PalmTree
        position={at(-2.05, getStreamCenterZ(-2.05) + 0.85)}
        rotationY={0.5}
        scale={0.95}
        palette={palette}
      />
      <PalmTree
        position={at(1.25, getStreamCenterZ(1.25) - 0.9)}
        rotationY={-0.8}
        scale={1.05}
        palette={palette}
      />
      <PalmTree
        position={at(4.5, getStreamCenterZ(4.5) + 0.9)}
        rotationY={1.1}
        scale={0.9}
        palette={palette}
      />

      {/* Ascending GramSetu Escalation Light Bridge & Civic Hall */}
      <EscalationBridge palette={palette} />
      <CivicHall position={at(2.2, -5.2)} rotationY={-0.25} palette={palette} />

      {/* Soft circular firefly / dawn motes */}
      <SoftFireflies palette={palette} glowTexture={glowTexture} />
    </>
  );
}

export function VillageScene({ theme }: VillageSceneProps) {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const handleVisibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  return (
    <Canvas
      shadows
      dpr={[1, 1.5]}
      camera={{ position: [0, 2.75, 10.2], fov: 42, near: 0.2, far: 80 }}
      frameloop={hidden ? 'never' : 'always'}
      gl={{
        antialias: true,
        powerPreference: 'low-power',
        alpha: true,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.05,
      }}
      className="h-full w-full"
    >
      <VillageWorld theme={theme} />
    </Canvas>
  );
}

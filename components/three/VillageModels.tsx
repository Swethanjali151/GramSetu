'use client';

import { useMemo } from 'react';
import * as THREE from 'three';
import type { ScenePalette } from '@/components/three/terrain';
import { getTerrainHeight } from '@/components/three/terrain';

interface HouseProps {
  position: [number, number, number];
  rotationY?: number;
  roofColor: string;
  wallColor: string;
  accentColor?: string;
  scale?: number;
  palette: ScenePalette;
}

export function VillageHome({
  position,
  rotationY = 0,
  roofColor,
  wallColor,
  accentColor = '#8c5a3c',
  scale = 1,
  palette,
}: HouseProps) {
  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {/* Deep stone foundation plinth to anchor cleanly on slopes */}
      <mesh position={[0, -0.05, 0.06]} castShadow receiveShadow>
        <boxGeometry args={[1.38, 0.36, 1.32]} />
        <meshStandardMaterial color="#78716c" roughness={0.92} />
      </mesh>

      {/* Main stucco residence */}
      <mesh position={[0, 0.42, -0.06]} castShadow receiveShadow>
        <boxGeometry args={[1.18, 0.62, 0.96]} />
        <meshStandardMaterial color={wallColor} roughness={0.86} />
      </mesh>

      {/* Plinth dado band */}
      <mesh position={[0, 0.16, -0.06]} receiveShadow>
        <boxGeometry args={[1.21, 0.12, 0.99]} />
        <meshStandardMaterial color={accentColor} roughness={0.9} />
      </mesh>

      {/* Shaded veranda porch floor & steps */}
      <mesh position={[0, 0.11, 0.56]} castShadow receiveShadow>
        <boxGeometry args={[1.16, 0.12, 0.38]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.01, 0.78]} receiveShadow>
        <boxGeometry args={[0.52, 0.08, 0.14]} />
        <meshStandardMaterial color="#64748b" roughness={0.92} />
      </mesh>

      {/* Timber veranda posts */}
      {[-0.48, 0.48].map((px, idx) => (
        <mesh key={idx} position={[px, 0.42, 0.66]} castShadow>
          <cylinderGeometry args={[0.032, 0.038, 0.56, 8]} />
          <meshStandardMaterial color="#5c3a21" roughness={0.85} />
        </mesh>
      ))}

      {/* Overhanging pitched roof: dual slopes + ridge + veranda eaves */}
      <mesh position={[0, 0.9, -0.06]} rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
        <coneGeometry args={[1.02, 0.54, 4]} />
        <meshStandardMaterial color={roofColor} flatShading roughness={0.78} />
      </mesh>
      {/* Extended veranda awning */}
      <mesh position={[0, 0.67, 0.56]} rotation={[0.24, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.28, 0.05, 0.44]} />
        <meshStandardMaterial color={roofColor} roughness={0.8} />
      </mesh>

      {/* Wooden front door with stone lintel */}
      <mesh position={[-0.16, 0.36, 0.425]} castShadow>
        <boxGeometry args={[0.24, 0.44, 0.04]} />
        <meshStandardMaterial color="#5c3a21" roughness={0.82} />
      </mesh>

      {/* Framed glowing window */}
      <group position={[0.28, 0.43, 0.425]}>
        <mesh>
          <boxGeometry args={[0.28, 0.24, 0.035]} />
          <meshStandardMaterial color="#3f2e21" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0, 0.014]}>
          <planeGeometry args={[0.2, 0.16]} />
          <meshStandardMaterial
            color={palette.windowGlow}
            emissive={palette.windowGlow}
            emissiveIntensity={palette.windowIntensity}
          />
        </mesh>
      </group>

      {/* Side window */}
      <group position={[0.595, 0.44, -0.06]} rotation={[0, Math.PI / 2, 0]}>
        <mesh>
          <boxGeometry args={[0.26, 0.22, 0.03]} />
          <meshStandardMaterial color="#3f2e21" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0, 0.012]}>
          <planeGeometry args={[0.18, 0.15]} />
          <meshStandardMaterial
            color={palette.windowGlow}
            emissive={palette.windowGlow}
            emissiveIntensity={palette.windowIntensity * 0.85}
          />
        </mesh>
      </group>

      {/* Clay courtyard water pot */}
      <mesh position={[0.42, 0.22, 0.62]} castShadow>
        <sphereGeometry args={[0.065, 10, 8]} />
        <meshStandardMaterial color="#b45309" roughness={0.85} />
      </mesh>
    </group>
  );
}

export function SchoolBuilding({
  position,
  rotationY = 0.22,
  palette,
}: {
  position: [number, number, number];
  rotationY?: number;
  palette: ScenePalette;
}) {
  const pillars = [-0.88, -0.32, 0.32, 0.88];
  const windowOffsets = [-0.62, 0.62];

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Foundation terrace */}
      <mesh position={[0, -0.04, 0.08]} castShadow receiveShadow>
        <boxGeometry args={[2.35, 0.38, 1.45]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.9} />
      </mesh>
      {/* Front entry steps */}
      <mesh position={[0, 0.03, 0.84]} receiveShadow>
        <boxGeometry args={[0.72, 0.1, 0.2]} />
        <meshStandardMaterial color="#64748b" roughness={0.9} />
      </mesh>

      {/* Main school hall */}
      <mesh position={[0, 0.54, -0.1]} castShadow receiveShadow>
        <boxGeometry args={[2.08, 0.82, 0.96]} />
        <meshStandardMaterial color="#f5ebd6" roughness={0.85} />
      </mesh>

      {/* Terracotta base trim */}
      <mesh position={[0, 0.22, -0.1]} receiveShadow>
        <boxGeometry args={[2.11, 0.18, 0.99]} />
        <meshStandardMaterial color="#c2410c" roughness={0.88} />
      </mesh>

      {/* Colonnade veranda overhang + columns */}
      {pillars.map((px, idx) => (
        <mesh key={idx} position={[px, 0.54, 0.6]} castShadow receiveShadow>
          <boxGeometry args={[0.1, 0.78, 0.1]} />
          <meshStandardMaterial color="#e2e8f0" roughness={0.82} />
        </mesh>
      ))}
      <mesh position={[0, 0.94, 0.54]} castShadow receiveShadow>
        <boxGeometry args={[2.18, 0.1, 0.44]} />
        <meshStandardMaterial color="#b45309" roughness={0.8} />
      </mesh>

      {/* Main pitched hip roof + cornice */}
      <mesh position={[0, 1.01, -0.1]} castShadow receiveShadow>
        <boxGeometry args={[2.24, 0.1, 1.12]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.78} />
      </mesh>
      <mesh position={[0, 1.24, -0.1]} rotation={[0, Math.PI / 4, 0]} castShadow receiveShadow>
        <coneGeometry args={[1.45, 0.42, 4]} />
        <meshStandardMaterial color="#b45309" flatShading roughness={0.8} />
      </mesh>

      {/* Central gable clock / bell medallion */}
      <mesh position={[0, 1.04, 0.64]} castShadow>
        <boxGeometry args={[0.42, 0.26, 0.16]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.75} />
      </mesh>
      <mesh position={[0, 1.05, 0.725]}>
        <circleGeometry args={[0.075, 16]} />
        <meshStandardMaterial
          color="#fef3c7"
          emissive="#f59e0b"
          emissiveIntensity={palette.windowIntensity * 0.7}
        />
      </mesh>

      {/* Framed classroom windows */}
      {windowOffsets.map((wx, idx) => (
        <group key={idx} position={[wx, 0.56, 0.385]}>
          <mesh>
            <boxGeometry args={[0.44, 0.32, 0.04]} />
            <meshStandardMaterial color="#475569" roughness={0.8} />
          </mesh>
          <mesh position={[0, 0, 0.018]}>
            <planeGeometry args={[0.36, 0.24]} />
            <meshStandardMaterial
              color={palette.windowGlow}
              emissive={palette.windowGlow}
              emissiveIntensity={palette.windowIntensity * 0.9}
            />
          </mesh>
        </group>
      ))}

      {/* Double doorway */}
      <mesh position={[0, 0.44, 0.385]}>
        <boxGeometry args={[0.34, 0.54, 0.04]} />
        <meshStandardMaterial color="#5c3a21" roughness={0.8} />
      </mesh>
    </group>
  );
}

export function WaterTank({
  position,
  palette,
}: {
  position: [number, number, number];
  palette: ScenePalette;
}) {
  const angles = [0, 1, 2, 3, 4, 5].map((i) => (i * Math.PI) / 3);
  const legRadius = 0.34;

  return (
    <group position={position}>
      {/* Concrete pad */}
      <mesh position={[0, -0.04, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.56, 0.62, 0.34, 12]} />
        <meshStandardMaterial color="#64748b" roughness={0.92} />
      </mesh>

      {/* 6 braced support columns */}
      {angles.map((a, idx) => (
        <mesh
          key={idx}
          position={[Math.cos(a) * legRadius, 0.88, Math.sin(a) * legRadius]}
          castShadow
        >
          <cylinderGeometry args={[0.036, 0.048, 1.55, 8]} />
          <meshStandardMaterial color="#94a3b8" roughness={0.75} />
        </mesh>
      ))}

      {/* Horizontal tie-ring beams */}
      {[0.65, 1.18].map((ry, idx) => (
        <mesh key={idx} position={[0, ry, 0]} rotation={[Math.PI / 2, 0, 0]} castShadow>
          <torusGeometry args={[legRadius, 0.024, 8, 18]} />
          <meshStandardMaterial color="#64748b" roughness={0.8} />
        </mesh>
      ))}

      {/* Central riser pipe */}
      <mesh position={[0, 0.86, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.07, 1.55, 10]} />
        <meshStandardMaterial color="#475569" roughness={0.65} metalness={0.25} />
      </mesh>

      {/* Lower balcony collar */}
      <mesh position={[0, 1.63, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.56, 0.52, 0.1, 16]} />
        <meshStandardMaterial color="#64748b" roughness={0.85} />
      </mesh>

      {/* Main tank drum */}
      <mesh position={[0, 2.02, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.5, 0.5, 0.72, 18]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.48} />
      </mesh>

      {/* Teal / Blue water civic stripe */}
      <mesh position={[0, 2.02, 0]}>
        <cylinderGeometry args={[0.506, 0.506, 0.24, 18]} />
        <meshStandardMaterial
          color="#0284c7"
          emissive="#0284c7"
          emissiveIntensity={palette.windowIntensity * 0.22}
          roughness={0.4}
        />
      </mesh>

      {/* Conical roof cap + safety beacon */}
      <mesh position={[0, 2.48, 0]} castShadow>
        <coneGeometry args={[0.53, 0.24, 18]} />
        <meshStandardMaterial color="#0f766e" roughness={0.6} />
      </mesh>
      <mesh position={[0, 2.63, 0]}>
        <sphereGeometry args={[0.04, 8, 8]} />
        <meshStandardMaterial color="#fbbf24" emissive="#f59e0b" emissiveIntensity={1.2} />
      </mesh>
    </group>
  );
}

export function ElectricityInfrastructure({
  poles,
  palette,
}: {
  poles: Array<[number, number]>;
  palette: ScenePalette;
}) {
  const cableGeometries = useMemo(() => {
    const geos: THREE.TubeGeometry[] = [];
    for (let i = 0; i < poles.length - 1; i++) {
      const a = poles[i];
      const b = poles[i + 1];
      if (!a || !b) continue;
      const ay = getTerrainHeight(a[0], a[1]);
      const by = getTerrainHeight(b[0], b[1]);

      [-0.24, 0.24].forEach((offsetX) => {
        const start = new THREE.Vector3(a[0] + offsetX, ay + 1.84, a[1]);
        const end = new THREE.Vector3(b[0] + offsetX, by + 1.84, b[1]);
        const mid = start.clone().lerp(end, 0.5);
        mid.y -= 0.22;
        const curve = new THREE.CatmullRomCurve3([start, mid, end]);
        geos.push(new THREE.TubeGeometry(curve, 14, 0.011, 5, false));
      });
    }
    return geos;
  }, [poles]);

  return (
    <group>
      {poles.map(([px, pz], idx) => {
        const py = getTerrainHeight(px, pz);
        return (
          <group key={idx} position={[px, py, pz]}>
            <mesh position={[0, 0.92, 0]} castShadow>
              <cylinderGeometry args={[0.042, 0.068, 2.05, 8]} />
              <meshStandardMaterial color="#64748b" roughness={0.82} />
            </mesh>
            <mesh position={[0, 1.8, 0]} castShadow>
              <boxGeometry args={[0.68, 0.055, 0.055]} />
              <meshStandardMaterial color="#475569" roughness={0.75} />
            </mesh>
            {/* Ceramic insulators */}
            {[-0.24, 0.24].map((ix, j) => (
              <mesh key={j} position={[ix, 1.86, 0]}>
                <cylinderGeometry args={[0.024, 0.028, 0.08, 8]} />
                <meshStandardMaterial color="#cbd5e1" roughness={0.35} />
              </mesh>
            ))}
            {/* Transformer box on the first pole */}
            {idx === 0 && (
              <group position={[0.14, 1.28, 0]}>
                <mesh castShadow>
                  <boxGeometry args={[0.24, 0.3, 0.2]} />
                  <meshStandardMaterial color="#334155" roughness={0.65} metalness={0.3} />
                </mesh>
                <mesh position={[0.125, 0.05, 0]}>
                  <sphereGeometry args={[0.022, 6, 6]} />
                  <meshStandardMaterial
                    color="#fbbf24"
                    emissive="#f59e0b"
                    emissiveIntensity={palette.windowIntensity}
                  />
                </mesh>
              </group>
            )}
          </group>
        );
      })}

      {/* Overhead catenary power lines */}
      {cableGeometries.map((geo, idx) => (
        <mesh key={idx} geometry={geo}>
          <meshStandardMaterial color="#1e293b" roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

export function SolarStreetLamp({
  position,
  rotationY = 0,
  palette,
}: {
  position: [number, number, number];
  rotationY?: number;
  palette: ScenePalette;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <mesh position={[0, 0.56, 0]} castShadow>
        <cylinderGeometry args={[0.022, 0.036, 1.24, 8]} />
        <meshStandardMaterial color="#475569" roughness={0.7} metalness={0.3} />
      </mesh>
      {/* Solar panel */}
      <mesh position={[0, 1.2, 0]} rotation={[0.4, 0, 0]}>
        <boxGeometry args={[0.22, 0.02, 0.16]} />
        <meshStandardMaterial color="#1e3a8a" roughness={0.25} metalness={0.5} />
      </mesh>
      {/* Arm & warm glowing lantern */}
      <mesh position={[0, 1.06, 0.12]} rotation={[0.35, 0, 0]}>
        <boxGeometry args={[0.028, 0.028, 0.28]} />
        <meshStandardMaterial color="#64748b" />
      </mesh>
      <mesh position={[0, 1.01, 0.22]}>
        <sphereGeometry args={[0.052, 8, 8]} />
        <meshStandardMaterial
          color="#fef08a"
          emissive="#f59e0b"
          emissiveIntensity={palette.windowIntensity * 1.4}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

export function VillageTree({
  position,
  scale = 1,
  variant = 'neem',
  palette,
}: {
  position: [number, number, number];
  scale?: number;
  variant?: 'neem' | 'banyan' | 'gold';
  palette: ScenePalette;
}) {
  const leafColors = useMemo(() => {
    if (variant === 'gold') {
      return palette.windowIntensity > 1
        ? ['#78350f', '#b45309', '#d97706']
        : ['#ca8a04', '#eab308', '#f59e0b'];
    }
    if (palette.windowIntensity > 1) {
      return ['#143d2f', '#1c5340', '#25674f'];
    }
    return variant === 'banyan'
      ? ['#2c6b48', '#398358', '#4a9868']
      : ['#387551', '#488d62', '#5aa474'];
  }, [palette.windowIntensity, variant]);

  const c0 = leafColors[0] ?? '#2c6b48';
  const c1 = leafColors[1] ?? '#398358';
  const c2 = leafColors[2] ?? '#4a9868';

  return (
    <group position={position} scale={scale}>
      {/* Tapered organic trunk */}
      <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.065, 0.13, 0.72, 7]} />
        <meshStandardMaterial color="#5c3d28" roughness={0.92} />
      </mesh>
      {/* Multi-cluster rounded foliage */}
      <mesh position={[0, 0.78, 0]} castShadow receiveShadow>
        <icosahedronGeometry args={[0.42, 1]} />
        <meshStandardMaterial color={c0} flatShading roughness={0.86} />
      </mesh>
      <mesh position={[-0.24, 0.68, 0.14]} castShadow receiveShadow>
        <icosahedronGeometry args={[0.28, 1]} />
        <meshStandardMaterial color={c1} flatShading roughness={0.86} />
      </mesh>
      <mesh position={[0.23, 0.72, -0.12]} castShadow receiveShadow>
        <icosahedronGeometry args={[0.27, 1]} />
        <meshStandardMaterial color={c2} flatShading roughness={0.86} />
      </mesh>
      <mesh position={[0.04, 1.05, 0.04]} castShadow>
        <icosahedronGeometry args={[0.25, 1]} />
        <meshStandardMaterial color={c2} flatShading roughness={0.86} />
      </mesh>
    </group>
  );
}

export function PalmTree({
  position,
  rotationY = 0,
  scale = 1,
  palette,
}: {
  position: [number, number, number];
  rotationY?: number;
  scale?: number;
  palette: ScenePalette;
}) {
  const leafColor = palette.windowIntensity > 1 ? '#1e5842' : '#4a8f5e';
  const fronds = [0, 1, 2, 3, 4].map((i) => (i * Math.PI * 2) / 5);

  return (
    <group position={position} rotation={[0, rotationY, 0]} scale={scale}>
      {/* Gently curving 3-segment trunk */}
      <mesh position={[0, 0.25, 0]} rotation={[0.06, 0, 0.04]} castShadow>
        <cylinderGeometry args={[0.055, 0.085, 0.6, 6]} />
        <meshStandardMaterial color="#6b4b33" roughness={0.92} />
      </mesh>
      <mesh position={[0.03, 0.76, 0.04]} rotation={[0.1, 0, 0.08]} castShadow>
        <cylinderGeometry args={[0.042, 0.055, 0.52, 6]} />
        <meshStandardMaterial color="#78553b" roughness={0.92} />
      </mesh>
      <mesh position={[0.08, 1.2, 0.09]} rotation={[0.14, 0, 0.1]} castShadow>
        <cylinderGeometry args={[0.032, 0.042, 0.44, 6]} />
        <meshStandardMaterial color="#836146" roughness={0.92} />
      </mesh>

      {/* Arched palm fronds */}
      <group position={[0.11, 1.4, 0.12]}>
        {fronds.map((angle, idx) => (
          <group key={idx} rotation={[0, angle, 0]}>
            <mesh position={[0.26, -0.04, 0]} rotation={[0, 0, -0.38]} castShadow>
              <boxGeometry args={[0.56, 0.025, 0.16]} />
              <meshStandardMaterial color={leafColor} roughness={0.8} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

export function StoneFootbridge({
  position,
  rotationY = 0,
  palette,
}: {
  position: [number, number, number];
  rotationY?: number;
  palette: ScenePalette;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Bridge deck */}
      <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.12, 1.68]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.88} />
      </mesh>
      {/* Stone abutments */}
      {[-0.72, 0.72].map((pz, idx) => (
        <mesh key={idx} position={[0, 0.02, pz]} castShadow receiveShadow>
          <boxGeometry args={[0.96, 0.42, 0.26]} />
          <meshStandardMaterial color="#64748b" roughness={0.92} />
        </mesh>
      ))}
      {/* Low parapets & lantern bollards */}
      {[-0.4, 0.4].map((px, idx) => (
        <group key={idx}>
          <mesh position={[px, 0.36, 0]} castShadow>
            <boxGeometry args={[0.08, 0.18, 1.62]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.85} />
          </mesh>
          <mesh position={[px, 0.5, 0.72]}>
            <sphereGeometry args={[0.045, 8, 8]} />
            <meshStandardMaterial
              color="#fde68a"
              emissive="#f59e0b"
              emissiveIntensity={palette.windowIntensity * 1.1}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

export function CivicHall({
  position,
  rotationY = -0.22,
  palette,
}: {
  position: [number, number, number];
  rotationY?: number;
  palette: ScenePalette;
}) {
  const columns = [-0.95, -0.57, -0.19, 0.19, 0.57, 0.95];

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Deep three-tier travertine plinth anchored into the crest */}
      <mesh position={[0, -0.16, 0.12]} receiveShadow castShadow>
        <boxGeometry args={[3.45, 0.48, 2.25]} />
        <meshStandardMaterial color="#94a3b8" roughness={0.88} />
      </mesh>
      <mesh position={[0, 0.12, 0.1]} receiveShadow castShadow>
        <boxGeometry args={[3.05, 0.14, 1.92]} />
        <meshStandardMaterial color="#cbd5e1" roughness={0.82} />
      </mesh>
      <mesh position={[0, 0.24, 0.08]} receiveShadow castShadow>
        <boxGeometry args={[2.72, 0.12, 1.64]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.78} />
      </mesh>

      {/* Main architectural facade & flanking wings */}
      <mesh position={[0, 0.86, -0.18]} castShadow receiveShadow>
        <boxGeometry args={[2.46, 1.14, 1.1]} />
        <meshStandardMaterial color="#f8fafc" roughness={0.72} />
      </mesh>

      {/* Recessed luminous civic portico sanctuary */}
      <mesh position={[0, 0.72, 0.375]}>
        <planeGeometry args={[0.68, 0.78]} />
        <meshStandardMaterial
          color="#fef3c7"
          emissive={palette.bridgeGlow}
          emissiveIntensity={palette.windowIntensity * 0.95}
        />
      </mesh>

      {/* Symmetrical flank window bays */}
      {[-0.86, -0.56, 0.56, 0.86].map((wx, idx) => (
        <mesh key={idx} position={[wx, 0.82, 0.375]}>
          <planeGeometry args={[0.16, 0.44]} />
          <meshStandardMaterial
            color={palette.windowGlow}
            emissive={palette.windowGlow}
            emissiveIntensity={palette.windowIntensity * 0.75}
          />
        </mesh>
      ))}

      {/* Classical colonnade portico */}
      {columns.map((cx, idx) => (
        <group key={idx} position={[cx, 0.82, 0.58]}>
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.055, 0.072, 1.04, 10]} />
            <meshStandardMaterial color="#f1f5f9" roughness={0.68} />
          </mesh>
          <mesh position={[0, -0.5, 0]}>
            <boxGeometry args={[0.18, 0.08, 0.18]} />
            <meshStandardMaterial color="#cbd5e1" roughness={0.75} />
          </mesh>
          <mesh position={[0, 0.51, 0]}>
            <boxGeometry args={[0.18, 0.07, 0.18]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.75} />
          </mesh>
        </group>
      ))}

      {/* Entablature cornice & overhang */}
      <mesh position={[0, 1.44, 0.12]} castShadow receiveShadow>
        <boxGeometry args={[2.68, 0.18, 1.38]} />
        <meshStandardMaterial color="#e2e8f0" roughness={0.72} />
      </mesh>
      <mesh position={[0, 1.56, 0.12]} castShadow receiveShadow>
        <boxGeometry args={[2.8, 0.08, 1.48]} />
        <meshStandardMaterial color="#0f766e" roughness={0.6} />
      </mesh>

      {/* Civic lantern drum & sleek faceted dome */}
      <mesh position={[0, 1.78, -0.1]} castShadow receiveShadow>
        <cylinderGeometry args={[0.62, 0.68, 0.36, 16]} />
        <meshStandardMaterial color="#f1f5f9" roughness={0.65} />
      </mesh>
      {/* Illuminated clerestory ring */}
      <mesh position={[0, 1.82, -0.1]}>
        <cylinderGeometry args={[0.635, 0.635, 0.12, 16]} />
        <meshStandardMaterial
          color="#fef3c7"
          emissive={palette.bridgeGlow}
          emissiveIntensity={palette.windowIntensity * 1.1}
        />
      </mesh>
      <mesh position={[0, 2.08, -0.1]} castShadow>
        <sphereGeometry args={[0.58, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color="#0f766e" roughness={0.42} metalness={0.2} />
      </mesh>
      {/* Finial spire (generic architectural lantern) */}
      <mesh position={[0, 2.74, -0.1]}>
        <cylinderGeometry args={[0.018, 0.04, 0.24, 8]} />
        <meshStandardMaterial color="#f59e0b" roughness={0.3} metalness={0.65} />
      </mesh>
    </group>
  );
}

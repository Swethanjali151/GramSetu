'use client';

import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { ScenePalette } from '@/components/three/terrain';
import { getTerrainHeight } from '@/components/three/terrain';

interface EscalationBridgeProps {
  palette: ScenePalette;
}

interface StepPose {
  position: THREE.Vector3;
  yaw: number;
  pitch: number;
}

export function EscalationBridge({ palette }: EscalationBridgeProps) {
  const pulseRefs = useRef<Array<THREE.Mesh | null>>([]);

  const { mainCurve, leftRailGeo, rightRailGeo, centerRibbonGeo, steps } = useMemo(() => {
    const startY = getTerrainHeight(-1.8, 1.35) + 0.2;
    const endY = getTerrainHeight(2.2, -5.2) + 0.28;

    const p0 = new THREE.Vector3(-1.8, startY, 1.35);
    const p1 = new THREE.Vector3(-0.9, startY + 0.45, 0.2);
    const p2 = new THREE.Vector3(0.25, (startY + endY) * 0.5 + 0.35, -1.35);
    const p3 = new THREE.Vector3(1.25, endY - 0.12, -2.75);
    const p4 = new THREE.Vector3(1.9, endY, -3.85);

    const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3, p4]);

    const makeOffsetCurve = (lateralOffset: number) => {
      const pts: THREE.Vector3[] = [];
      const segments = 24;
      const up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i <= segments; i++) {
        const t = i / segments;
        const pos = curve.getPointAt(t);
        const tangent = curve.getTangentAt(t).normalize();
        const side = new THREE.Vector3().crossVectors(tangent, up).normalize();
        pts.push(
          pos
            .clone()
            .addScaledVector(side, lateralOffset)
            .add(new THREE.Vector3(0, 0.08, 0)),
        );
      }
      return new THREE.CatmullRomCurve3(pts);
    };

    const leftGeo = new THREE.TubeGeometry(makeOffsetCurve(-0.34), 36, 0.022, 8, false);
    const rightGeo = new THREE.TubeGeometry(makeOffsetCurve(0.34), 36, 0.022, 8, false);
    const centerGeo = new THREE.TubeGeometry(curve, 36, 0.035, 8, false);

    const stepPoses: StepPose[] = Array.from({ length: 7 }, (_, i) => {
      const t = 0.06 + (i / 6) * 0.88;
      const position = curve.getPointAt(t);
      const tangent = curve.getTangentAt(t).normalize();
      const yaw = Math.atan2(tangent.x, tangent.z);
      const pitch = -Math.asin(THREE.MathUtils.clamp(tangent.y, -0.8, 0.8));
      return { position, yaw, pitch };
    });

    return {
      mainCurve: curve,
      leftRailGeo: leftGeo,
      rightRailGeo: rightGeo,
      centerRibbonGeo: centerGeo,
      steps: stepPoses,
    };
  }, []);

  const packetOffsets = useMemo(() => [0, 0.2, 0.4, 0.6, 0.8], []);

  useFrame((state) => {
    const elapsed = state.clock.elapsedTime;
    packetOffsets.forEach((offset, idx) => {
      const mesh = pulseRefs.current[idx];
      if (!mesh) return;
      const t = (elapsed * 0.14 + offset) % 1;
      const pos = mainCurve.getPointAt(t);
      mesh.position.set(pos.x, pos.y + 0.14, pos.z);
      const pulseScale = 0.85 + Math.sin(elapsed * 4 + idx) * 0.2;
      mesh.scale.setScalar(pulseScale);
    });
  });

  return (
    <group>
      {/* Twin translucent glowing handrail arcs */}
      <mesh geometry={leftRailGeo}>
        <meshStandardMaterial
          color={palette.bridgeRail}
          emissive={palette.bridgeGlow}
          emissiveIntensity={1.25}
          toneMapped={false}
          roughness={0.25}
        />
      </mesh>
      <mesh geometry={rightRailGeo}>
        <meshStandardMaterial
          color={palette.bridgeRail}
          emissive={palette.bridgeGlow}
          emissiveIntensity={1.25}
          toneMapped={false}
          roughness={0.25}
        />
      </mesh>

      {/* Core ascending energy spine */}
      <mesh geometry={centerRibbonGeo}>
        <meshStandardMaterial
          color={palette.bridgeGlow}
          emissive={palette.bridgeGlow}
          emissiveIntensity={0.85}
          transparent
          opacity={0.7}
          toneMapped={false}
        />
      </mesh>

      {/* 7 architectural escalation milestone platforms */}
      {steps.map((step, idx) => (
        <group
          key={idx}
          position={[step.position.x, step.position.y, step.position.z]}
          rotation={[step.pitch * 0.35, step.yaw, 0]}
        >
          {/* Base stone/metal deck */}
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.72, 0.08, 0.36]} />
            <meshStandardMaterial color="#e2e8f0" roughness={0.55} metalness={0.18} />
          </mesh>
          {/* Glowing milestone inlay strip */}
          <mesh position={[0, 0.046, 0]}>
            <boxGeometry args={[0.56, 0.022, 0.16]} />
            <meshStandardMaterial
              color={palette.bridgeRail}
              emissive={palette.bridgeGlow}
              emissiveIntensity={1.35 + idx * 0.08}
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}

      {/* Animated luminous signal packets ascending from village to Civic Hall */}
      {packetOffsets.map((_, idx) => (
        <mesh
          key={idx}
          ref={(el) => {
            pulseRefs.current[idx] = el;
          }}
        >
          <sphereGeometry args={[0.075, 10, 10]} />
          <meshStandardMaterial
            color="#ffffff"
            emissive={palette.bridgeRail}
            emissiveIntensity={2.2}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  );
}

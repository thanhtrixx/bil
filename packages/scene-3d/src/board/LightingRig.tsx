export function LightingRig({
  shadows,
  shadowMapSize,
}: {
  shadows: boolean;
  shadowMapSize: number;
}) {
  return (
    <>
      <color attach="background" args={['#17120f']} />
      <fog attach="fog" args={['#17120f', 23, 44]} />

      <hemisphereLight args={['#fff4d6', '#2c221b', 0.92]} />

      <directionalLight
        position={[9, 14, 10]}
        intensity={1.65}
        color="#ffefd6"
        castShadow={shadows}
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-camera-near={1}
        shadow-camera-far={35}
        shadow-camera-left={-8.5}
        shadow-camera-right={8.5}
        shadow-camera-top={8.5}
        shadow-camera-bottom={-8.5}
        shadow-bias={-0.0005}
      />

      <directionalLight position={[-10, 8, -8]} intensity={0.42} color="#a7f3d0" />
    </>
  );
}

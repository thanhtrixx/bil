import type { MapId } from '@bil/engine';
import { TabletopLightingRig } from '../tabletop/tabletopLighting';

/** Studio lighting rig with map-tuned atmosphere, procedural PMREM IBL, and high-tier center spotlight pool. */
export function LightingRig({
  shadows,
  shadowMapSize,
  mapId,
  enableIbl,
  enableAtmosphere,
}: {
  shadows: boolean;
  shadowMapSize: number;
  mapId: MapId;
  enableIbl: boolean;
  enableAtmosphere: boolean;
}) {
  return (
    <TabletopLightingRig
      shadows={shadows}
      shadowMapSize={shadowMapSize}
      theme={mapId}
      enableIbl={enableIbl}
      enableAtmosphere={enableAtmosphere}
      shadowExtent={8.5}
    />
  );
}

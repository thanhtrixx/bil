export { detectRecommendedQuality } from '../quality/qualityConfig';
export {
  type BauCuaMascotKey,
  BauCuaStage3D,
  type BauCuaStage3DProps,
} from './BauCuaStage3D';
export {
  AnimatedCardFlights3D,
  type AnimatedCardFlights3DProps,
  type CardDimensionsProps,
  type CardFlightItem,
  type CardInstancePose,
  createInstancedCardAtlasMaterial,
  createSingleAtlasCardGeometry,
  InstancedCardBatch3D,
  type InstancedCardBatch3DProps,
  InstancedCardDeck3D,
  type InstancedCardDeck3DProps,
  InstancedOpponentFans3D,
  type InstancedOpponentFans3DProps,
  type OpponentCardFanSpec,
} from './Card3D';
export { ChipStack3D, type ChipStack3DProps, type ChipStackEntry } from './ChipStack3D';
export {
  CARD_HEIGHT,
  CARD_THICKNESS,
  CARD_WIDTH,
  type CardPose3D,
  computeCardDealArcPose,
  computeCardFlipRevealPose,
  computeCardSlamPose,
  computeDeckStackPoses,
  computeDiscardJitterPose,
  computeOpponentFanPoses,
  computeSeatArcAnchors,
  type SeatArcAnchor,
} from './cardMotion';
export {
  type CardAtlasBundle,
  type CardBackTheme,
  type CardRankKey,
  type CardSuitKey,
  type CardUvRect,
  createStandardCardAtlas,
  createUnoCardAtlas,
  formatStandardCardFaceKey,
  formatUnoCardFaceKey,
  type UnoColorKey,
  type UnoValueKey,
} from './cardTextures';
export { Dice3D, type Dice3DMotionSnapshot, type Dice3DProps } from './Dice3D';
export { DirectionRing3D, type DirectionRing3DProps } from './DirectionRing3D';
export {
  computeDiePose,
  DIE_ATLAS_FACE_ORDER,
  DIE_FACE_ROTATIONS,
  type DicePoseInput,
  type DiceRollPose,
  separateDicePositions,
} from './diceMotion';
export {
  createAtlasBeveledDieGeometry,
  createDiceAtlasMaterialFromDrawer,
  createPipDiceAtlasMaterial,
  type DiceFaceDrawer,
  type DiceMaterialBundle,
} from './diceTextures';
export { createMonopolyGlowMaterial, createTileGlowMaterial } from './glowShaders';
export { LoToStage3D, type LoToStage3DProps } from './LoToStage3D';
export {
  computeLoToDrumSpinAngle,
  computeLoToHeroBallPose,
  computeLoToInnerBallPose,
  computeLoToRailSlotPosition,
  getLoToBallBandIndex,
  getLoToBallPalette,
  LO_TO_BALL_BAND_PALETTES,
  LO_TO_DRUM_LENGTH,
  LO_TO_DRUM_RADIUS,
  LO_TO_INNER_BALL_RADIUS,
  type LoToBallBandPalette,
  type LoToBallPose,
} from './loToMotion';
export { createLoToBallTexture, type LoToBallTextureBundle } from './loToTextures';
export {
  computeResponsiveTableFraming,
  ResponsiveTableCameraRig,
  type ResponsiveTableCameraRigProps,
  type ResponsiveTableFraming,
  type ResponsiveTableFramingInput,
  type TableCameraShakeState,
} from './ResponsiveTableCameraRig';
export {
  type TabletopCameraSpec,
  type TabletopPerfStats,
  TabletopStage,
  type TabletopStageProps,
} from './TabletopStage';
export { TabletopSurface, type TabletopSurfaceProps } from './TabletopSurface';
export {
  type TabletopBurstRingSpec,
  type TabletopCoinArcSpec,
  type TabletopConfettiSpec,
  TabletopVfx,
  type TabletopVfxProps,
  type TabletopVfxSnapshot,
} from './TabletopVfx';
export {
  TienLenStage3D,
  type TienLenStage3DProps,
  type TienLenStageCardRef,
  type TienLenStageSeat,
} from './TienLenStage3D';
export {
  TABLETOP_LIGHTING_PALETTES,
  type TabletopLightingPalette,
  TabletopLightingRig,
  type TabletopThemeId,
} from './tabletopLighting';
export {
  type BurstRingTransform,
  type CoinArcInstancePose,
  type ConfettiInstancePose,
  computeBurstRingTransform,
  computeCoinArcInstance,
  computeConfettiInstance,
} from './tabletopVfxMath';
export {
  UnoStage3D,
  type UnoStage3DProps,
  type UnoStageCardRef,
  type UnoStageSeat,
} from './UnoStage3D';
export {
  XiDachStage3D,
  type XiDachStage3DProps,
  type XiDachStageCardRef,
  type XiDachStageSeat,
} from './XiDachStage3D';

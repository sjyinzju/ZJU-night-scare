import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { RoomKind } from "./buildRoom";
import { assetUrl } from "../assetPath";
import { buildInteriorCollisionMap, type InteriorCollisionMap } from "./InteriorCollisionMap";
import {
  THEATER_MAIN_DOOR_VISUAL_NAME,
  THEATER_BACKSTAGE_DOOR_VISUAL_NAME,
  THEATER_BACKSTAGE_REAR_DOOR_VISUAL_NAME,
  theaterFloorHeightAt,
  type TheaterGameplayMeta,
} from "./theaterData";
import { prepareTheaterDoorVisual, removeTheaterAudienceRows } from "./theaterGeometry";

export interface InteriorAssetMeta {
  assetVersion: number;
  buildingId: string;
  roomKind: RoomKind;
  model: string;
  additionalModels?: string[];
  lodModel?: string;
  qualityProfile?: string;
  sourceAssets?: string[];
  assetStats?: Record<string, unknown>;
  spawn?: { x: number; y: number; z: number; yaw?: number };
  bounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
  redLights?: Array<{ x: number; y: number; z: number; color?: number; intensity?: number; distance?: number }>;
  flickerLights?: Array<{
    name?: string;
    x?: number;
    y: number;
    z?: number;
    color?: number;
    intensity?: number;
    distance?: number;
    speed?: number;
    phase?: number;
    followPickupId?: string;
  }>;
  pickupVisuals?: Record<string, string[]>;
  storyVisuals?: Record<string, string[]>;
  phaseVisuals?: Array<{ names: string[]; activeSceneIds: string[] }>;
  storySpots?: Record<string, { x: number; y: number; z: number; radius?: number }>;
  storySpotCandidates?: Record<string, Array<{ x: number; y: number; z: number; radius?: number }>>;
  pickupSpots?: Record<string, Array<{ x: number; y?: number; z: number; radius?: number }>>;
  fallReveal?: {
    triggerSceneId: string;
    fallenName: string;
    streetlampName: string;
    lamp: { x: number; y: number; z: number };
    body: { x: number; y: number; z: number };
    triggerDistance?: number;
    approachMinX?: number;
    mapBounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
  };
  exitSegment?: { minX: number; maxX: number; z: number };
  navigationClearZones?: Array<{
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    kind?: "wall" | "shelf" | "furniture";
  }>;
  /** Authored repairs for exterior walls missing from the source Baisha GLB. */
  baishaBoundaryWalls?: Array<{
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    baseY: number;
    topY: number;
    /** False when the source GLB already supplies the visible wall. */
    visible?: boolean;
  }>;
  baishaLighting?: {
    revealAhead?: number;
    fixtures: Array<{
      id: string;
      x: number;
      y: number;
      z: number;
      axis: "x" | "z";
      zone: "room" | "balcony" | "corridor";
    }>;
    lightning?: {
      x: number;
      y: number;
      z: number;
      targetX: number;
      targetY: number;
      targetZ: number;
    };
  };
  baishaCorridorWindow?: {
    x: number;
    y: number;
    z: number;
    width: number;
    height: number;
    visualCutNames: string[];
  };
  baishaRaisedCeiling?: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    baseY: number;
    raisedY: number;
    visualCutNames: string[];
  };
  baishaGameplay?: {
    photo: { x: number; y: number; z: number; radius: number };
    balcony: { x: number; y: number; z: number; radius: number };
    computer: {
      x: number;
      y: number;
      z: number;
      radius: number;
      visualNames?: string[];
    };
    door: {
      visualNames: string[];
      collisionBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    };
    chasePrep?: {
      ghost: { x: number; y: number; z: number };
      exitThresholdZ: number;
      fleeDirectionX: number;
      fleeDirectionZ: number;
      fleeDistance: number;
      viewDistance: number;
    };
    chase?: {
      ghostVisualName: string;
      ghostYawOffset?: number;
      fullSpeed: number;
      captureDistance: number;
      encounterDistance: number;
      jumpscareDuration: number;
      openingHoldSeconds: number;
      openingHalfSpeedSeconds: number;
      encounterGraceSeconds: number;
      encounterHalfSpeedSeconds: number;
      repathSeconds?: number;
      navigation: {
        nodes: Array<{ id: string; x: number; z: number }>;
        edges: Array<{
          from: string;
          to: string;
          requiresExitOpen?: boolean;
          targetable?: boolean;
        }>;
        /** Mandatory opening route: tail the player, enter the white-marked door, then traverse the shortcut. */
        shortcutNodeIds: string[];
      };
      triangle: { x: number; z: number; radius: number };
      trueExit: {
        visualNames: string[];
        clearZones: Array<{
          minX: number;
          maxX: number;
          minZ: number;
          maxZ: number;
          kind?: "wall" | "shelf" | "furniture";
        }>;
        trigger: { x: number; z: number; radius: number };
        unlockZone?: { minX: number; maxX: number; minZ: number; maxZ: number };
      };
      checkpoint: { x: number; y: number; z: number; yaw: number };
    };
    minimap?: {
      paths: Array<Array<{ x: number; z: number }>>;
      falseExitSegment: { minX: number; maxX: number; z: number };
      trueExitSegment: { minX: number; maxX: number; z: number };
    };
  };
  medicalSegmentSpawns?: Partial<Record<MedicalInteriorSegment, {
    x: number;
    y: number;
    z: number;
    yaw?: number;
  }>>;
  medicalTopGameplay?: MedicalTopGameplayMeta;
  medicalGarageGameplay?: MedicalGarageGameplayMeta;
  medicalBasementGameplay?: MedicalBasementGameplayMeta;
  theaterGameplay?: TheaterGameplayMeta;
  notes?: string[];
}

export type MedicalTopRoomId = "601" | "603" | "605";

export interface MedicalTopGameplayMeta {
  spawn: { x: number; y: number; z: number; yaw: number };
  noticeBoard: { x: number; y: number; z: number; radius: number; visualName: string };
  /** Source shell meshes that need the three authored doorway apertures. */
  portalWallVisualNames: string[];
  corridor: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    safeStripWidth: number;
  };
  bed: {
    model: string;
    objectName: string;
    positions: Array<{ x: number; y: number; z: number }>;
    size: { x: number; y: number; z: number };
  };
  rooms: Record<MedicalTopRoomId, {
    model: string;
    doorVisualName: string;
    door: { x: number; y: number; z: number; radius: number };
    roomBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
    clueSpots: Array<{ id: string; x: number; y: number; z: number; radius: number }>;
  }>;
  fixtureNames: string[];
  elevator: { x: number; y: number; z: number; radius: number };
  checkpoints: {
    bed: { x: number; y: number; z: number; yaw: number };
    escape: { x: number; y: number; z: number; yaw: number };
  };
}

export interface MedicalGarageGameplayMeta {
  propsModel: string;
  ghostObjectName: string;
  candleObjectName: string;
  spawn: { x: number; y: number; z: number; yaw: number };
  nodes: Array<{ id: string; label: string; x: number; y: number; z: number; radius: number }>;
  candle: { x: number; y: number; z: number; radius: number };
  sealCenter: { x: number; y: number; z: number };
  stairs: { x: number; y: number; z: number; radius: number; label: string };
}

export interface MedicalBasementGameplayMeta {
  propsModel: string;
  featherObjectName: string;
  notebookObjectName: string;
  outerDoor: {
    leftVisualName: string;
    rightVisualName: string;
    x: number;
    z: number;
    openingDistance: number;
    openRadians: number;
    clearZone: { minX: number; maxX: number; minZ: number; maxZ: number };
  };
  apparition: {
    image: string;
    x: number;
    y: number;
    z: number;
    width: number;
    height: number;
    fadeStartDistance: number;
    vanishDistance: number;
  };
  feather: { x: number; y: number; z: number; radius: number };
  notebook: { x: number; y: number; z: number; radius: number };
  anatomyDoor: {
    visualNames: string[];
    x: number;
    z: number;
    radius: number;
    clearZone: { minX: number; maxX: number; minZ: number; maxZ: number };
    collisionBounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  };
}

type BaishaChaseConfig = NonNullable<NonNullable<InteriorAssetMeta["baishaGameplay"]>["chase"]>;

export interface InteriorAssetHandle {
  root: THREE.Group;
  meta?: InteriorAssetMeta;
  bounds: THREE.Box3;
  collisionMap: InteriorCollisionMap;
  viewpoint?: {
    position: THREE.Vector3;
    yaw: number;
    pitch: number;
  };
  dispose: () => void;
}

export interface InteriorAssetRequest {
  buildingId: string;
  roomKind: RoomKind;
  isMobile: boolean;
  /** Medical-school level requested by the future black-screen transition. */
  medicalSegment?: MedicalInteriorSegment;
}

export type MedicalInteriorSegment = "top" | "garage" | "basement";

export interface MedicalTopAuxiliaryHandle {
  root: THREE.Group;
  bounds: THREE.Box3;
  collisionMap: InteriorCollisionMap;
  dispose: () => void;
}

interface InteriorAssetSource {
  rootPath: string;
  model: string;
  /** Bump whenever any file in this authored scene changes. */
  cacheVersion?: string;
  lodModel?: string;
  additionalModels?: string[];
  metaFile?: string;
  viewpointName?: string;
  previewViewpoint?: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch?: number;
  };
  /** Runtime translation applied before bounds and collision projection. */
  offset?: { x: number; y: number; z: number };
  /** Large vertically stacked interiors can stream one level at a time. */
  segmentModels?: Record<MedicalInteriorSegment, string>;
  /** Rebase each isolated floor onto runtime ground level after segmentation. */
  segmentOffsets?: Record<MedicalInteriorSegment, { x: number; y: number; z: number }>;
}

/** Resolve Blender/GLB source names after GLTFLoader removes track-reserved characters. */
export function getInteriorAssetObject(root: THREE.Object3D, authoredName: string): THREE.Object3D | undefined {
  return root.getObjectByName(authoredName)
    ?? root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(authoredName));
}

const ASSET_SOURCES: Record<string, InteriorAssetSource> = {
  // This pass intentionally swaps only the authored visual. The procedural
  // room remains the collision/interaction authority, so future story spots,
  // props and phase visuals can be mapped through metadata without coupling
  // them to the GLB itself.
  "medical-library:library": {
    rootPath: "models/interiors/library",
    model: "library.glb",
    cacheVersion: "library-scene01-v2",
    additionalModels: ["library-scene01-props.glb"],
    metaFile: "scene01.meta.json",
    viewpointName: "新页面",
    previewViewpoint: { x: 8.62, y: 1.6, z: 10.53, yaw: Math.PI / 4, pitch: -0.3 },
  },
  "medical-college:medical": {
    rootPath: "models/interiors/medical-school",
    model: "medical-top.glb",
    cacheVersion: "medical-school-v17-basement-door-wall",
    metaFile: "top-gameplay.meta.json",
    segmentModels: {
      top: "medical-top.glb",
      garage: "medical-garage.glb",
      basement: "medical-basement.glb",
    },
    segmentOffsets: {
      top: { x: -312.58, y: -0.5, z: 207.34 },
      garage: { x: -312.58, y: 4, z: 207.34 },
      basement: { x: -312.58, y: 10, z: 207.34 },
    },
    // The authored top teaching floor is centred around (312.58, 0, -207.34).
    // Move it to the runtime origin so camera and lighting stay numerically
    // stable while the multi-level collision/navigation pass is still pending.
    // The teaching floor's walking surface sits at authored Z = 0.5, not 0:
    // without the -0.5 Y shift the floor plane falls inside the collision
    // slice (0.16..1.45) and the whole corridor rasterises into obstacles.
    // With the shift the floor lands at runtime Y = 0, matching both the
    // collision slice assumption and the flat floorHeightAt() baseline.
    offset: { x: -312.58, y: -0.5, z: 207.34 },
    // The model uses a Blender Z-up coordinate system. After applying the
    // source offset this point lands inside the top-floor central corridor,
    // looking west along its full length instead of into the nearby divider.
    previewViewpoint: { x: 13.42, y: 1.6, z: 0.34, yaw: Math.PI / 2 },
  },
  "dorm-baisha:dorm": {
    rootPath: "models/interiors/baisha",
    model: "baisha.glb",
    cacheVersion: "baisha-scene01-v2",
    additionalModels: ["baisha-dorm-props.glb", "baisha-corridor-props.glb", "baisha-chase-props.glb"],
    metaFile: "scene01.meta.json",
  },
  "little-theater:hall": {
    rootPath: "models/interiors/theater",
    model: "theater.glb",
    cacheVersion: "theater-final-v9-seat-mesh-fade",
    additionalModels: ["theater-gameplay-props.glb"],
    metaFile: "theater-gameplay.meta.json",
  },
};

let loader: import("three/examples/jsm/loaders/GLTFLoader.js").GLTFLoader | undefined;
const binaryAssetPromises = new Map<string, Promise<ArrayBuffer>>();
const metaAssetPromises = new Map<string, Promise<InteriorAssetMeta | undefined>>();
const ASSET_REQUEST_TIMEOUT_MS = 180_000;
const META_REQUEST_TIMEOUT_MS = 30_000;
const ASSET_REQUEST_ATTEMPTS = 2;

async function getLoader(): Promise<import("three/examples/jsm/loaders/GLTFLoader.js").GLTFLoader> {
  if (!loader) {
    const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
    loader = new GLTFLoader();
  }
  return loader;
}

function assetKey(req: InteriorAssetRequest): string {
  return `${req.buildingId}:${req.roomKind}`;
}

function sourceAssetUrl(source: InteriorAssetSource, file: string): string {
  return assetUrl(`${source.rootPath}/${file}`, source.cacheVersion);
}

async function requestBinaryAsset(url: string): Promise<ArrayBuffer> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= ASSET_REQUEST_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), ASSET_REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`Failed to preload ${url}: HTTP ${response.status}`);
      return await response.arrayBuffer();
    } catch (error) {
      lastError = error;
      if (attempt < ASSET_REQUEST_ATTEMPTS) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, attempt * 650));
      }
    } finally {
      window.clearTimeout(timeout);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`Failed to preload ${url}`);
}

function fetchBinaryAsset(url: string): Promise<ArrayBuffer> {
  const cached = binaryAssetPromises.get(url);
  if (cached) return cached;

  const request = requestBinaryAsset(url)
    .catch((error) => {
      binaryAssetPromises.delete(url);
      throw error;
    });
  binaryAssetPromises.set(url, request);
  return request;
}

async function requestMetaAsset(url: string): Promise<InteriorAssetMeta> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= ASSET_REQUEST_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), META_REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`Failed to load ${url}: HTTP ${response.status}`);
      return (await response.json()) as InteriorAssetMeta;
    } catch (error) {
      lastError = error;
      if (attempt < ASSET_REQUEST_ATTEMPTS) {
        await new Promise<void>((resolve) => window.setTimeout(resolve, attempt * 450));
      }
    } finally {
      window.clearTimeout(timeout);
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`Failed to load ${url}`);
}

function loadMeta(source: InteriorAssetSource): Promise<InteriorAssetMeta | undefined> {
  if (!source.metaFile) return Promise.resolve(undefined);
  const url = sourceAssetUrl(source, source.metaFile);
  const cached = metaAssetPromises.get(url);
  if (cached) return cached;

  const request = requestMetaAsset(url)
    .catch((error) => {
      metaAssetPromises.delete(url);
      throw error;
    });
  metaAssetPromises.set(url, request);
  return request;
}

function resolveModelFiles(
  req: InteriorAssetRequest,
  source: InteriorAssetSource,
  meta?: InteriorAssetMeta,
): string[] {
  const segmentedModel = source.segmentModels?.[req.medicalSegment ?? "top"];
  const preferredModel = req.isMobile
    ? (source.lodModel ?? meta?.lodModel ?? segmentedModel ?? source.model)
    : (segmentedModel ?? meta?.model ?? source.model);
  const extraModels = meta?.additionalModels ?? source.additionalModels ?? [];
  return [preferredModel, ...extraModels];
}

/**
 * Download the next interior while the player is still on the campus map.
 * ArrayBuffers are cached at module scope and consumed by loadInteriorAsset,
 * so this never starts a second request when the building is entered.
 */
export async function preloadInteriorAsset(req: InteriorAssetRequest): Promise<void> {
  const source = ASSET_SOURCES[assetKey(req)];
  if (!source) return;

  const knownFiles = resolveModelFiles(req, source);
  const metaPromise = loadMeta(source);
  await Promise.all([
    getLoader(),
    ...knownFiles.map((file) => fetchBinaryAsset(sourceAssetUrl(source, file))),
  ]);
  const meta = await metaPromise;
  const resolvedFiles = resolveModelFiles(req, source, meta);
  const runtimeModels = req.buildingId === "little-theater" && meta?.theaterGameplay
    ? [meta.theaterGameplay.ghost.model, meta.theaterGameplay.photoFrame.model]
    : [];
  await Promise.all([
    ...resolvedFiles.map((file) => fetchBinaryAsset(sourceAssetUrl(source, file))),
    ...runtimeModels.map(preloadInteriorRuntimeAsset),
  ]);
}

const MEDICAL_SEGMENT_ORDER: MedicalInteriorSegment[] = ["top", "garage", "basement"];

/**
 * Resolve the level owned by the current story phase. The actual black-screen
 * scene transition will consume this mapping later; keeping it here ensures
 * loading and preloading use one source of truth.
 */
export function getMedicalInteriorSegment(sceneId?: string): MedicalInteriorSegment {
  if (sceneId === "medical_garage") return "garage";
  if (sceneId === "medical_vault" || sceneId === "ghost_choice" || sceneId === "stand_ground") {
    return "basement";
  }
  return "top";
}

/** Download only the segment immediately after the one currently displayed. */
export async function preloadNextMedicalInteriorSegment(
  req: Omit<InteriorAssetRequest, "medicalSegment">,
  current: MedicalInteriorSegment,
): Promise<void> {
  const currentIndex = MEDICAL_SEGMENT_ORDER.indexOf(current);
  const next = MEDICAL_SEGMENT_ORDER[currentIndex + 1];
  if (!next) return;
  await preloadMedicalInteriorSegment(req, next);
}

const MEDICAL_TOP_ROOT = "models/interiors/medical-school";
const MEDICAL_TOP_CACHE_VERSION = "medical-gameplay-v17-basement-door-wall";

function medicalTopAuxiliaryUrl(file: string): string {
  return assetUrl(`${MEDICAL_TOP_ROOT}/${file}`, MEDICAL_TOP_CACHE_VERSION);
}

/** Preload one independently streamed top-floor room/prop package. */
export async function preloadMedicalTopAuxiliary(file: string): Promise<void> {
  await Promise.all([getLoader(), fetchBinaryAsset(medicalTopAuxiliaryUrl(file))]);
}

function medicalSegmentAuxiliaryModels(
  meta: InteriorAssetMeta | undefined,
  segment: MedicalInteriorSegment,
): string[] {
  if (segment === "top" && meta?.medicalTopGameplay) {
    return [
      meta.medicalTopGameplay.bed.model,
      ...Object.values(meta.medicalTopGameplay.rooms).map((room) => room.model),
    ];
  }
  if (segment === "garage" && meta?.medicalGarageGameplay) {
    return [meta.medicalGarageGameplay.propsModel];
  }
  if (segment === "basement" && meta?.medicalBasementGameplay) {
    return [meta.medicalBasementGameplay.propsModel];
  }
  return [];
}

/** Preload one medical floor plus every GLB that its setup path awaits. */
export async function preloadMedicalInteriorSegment(
  req: Omit<InteriorAssetRequest, "medicalSegment">,
  segment: MedicalInteriorSegment,
): Promise<void> {
  const source = ASSET_SOURCES[assetKey(req)];
  if (!source) return;
  const metaPromise = loadMeta(source);
  await preloadInteriorAsset({ ...req, medicalSegment: segment });
  const meta = await metaPromise;
  await Promise.all(medicalSegmentAuxiliaryModels(meta, segment).map(preloadMedicalTopAuxiliary));
}

/**
 * Warm all authored medical floors while the player is still in the previous
 * chapter. Sequential floor downloads avoid starving the currently visible
 * scene while still filling the shared ArrayBuffer cache well before a lift or
 * stair transition.
 */
export async function preloadAllMedicalInteriorAssets(
  req: Omit<InteriorAssetRequest, "medicalSegment">,
): Promise<void> {
  for (const segment of MEDICAL_SEGMENT_ORDER) {
    await preloadMedicalInteriorSegment(req, segment);
  }
}

/** Download a cross-scene prop model without parsing it yet. */
export async function preloadInteriorRuntimeAsset(relativePath: string): Promise<void> {
  await Promise.all([getLoader(), fetchBinaryAsset(assetUrl(relativePath))]);
}

/**
 * Parse an independently streamed top-floor room/prop package. These GLBs are
 * exported in runtime coordinates, so unlike the stacked source they require
 * no medical-segment rebase.
 */
export async function loadMedicalTopAuxiliary(file: string): Promise<MedicalTopAuxiliaryHandle> {
  const gltfLoader = await getLoader();
  const url = medicalTopAuxiliaryUrl(file);
  const buffer = await fetchBinaryAsset(url);
  let parsed: Awaited<ReturnType<typeof gltfLoader.parseAsync>>;
  try {
    parsed = await gltfLoader.parseAsync(buffer, assetUrl(`${MEDICAL_TOP_ROOT}/`));
  } finally {
    binaryAssetPromises.delete(url);
  }
  const root = parsed.scene as THREE.Group;
  tuneLoadedScene(root);
  const bounds = new THREE.Box3().setFromObject(root);
  const collisionMap = buildInteriorCollisionMap(root, bounds);
  return {
    root,
    bounds,
    collisionMap,
    dispose: () => disposeLoadedScene(root),
  };
}

/** Load a reusable authored object without coupling it to the current interior's root path. */
export async function loadInteriorRuntimeAsset(relativePath: string): Promise<MedicalTopAuxiliaryHandle> {
  const gltfLoader = await getLoader();
  const url = assetUrl(relativePath);
  const buffer = await fetchBinaryAsset(url);
  const slash = relativePath.lastIndexOf("/");
  const basePath = slash >= 0 ? relativePath.slice(0, slash + 1) : "";
  let parsed: Awaited<ReturnType<typeof gltfLoader.parseAsync>>;
  try {
    parsed = await gltfLoader.parseAsync(buffer, assetUrl(basePath));
  } finally {
    binaryAssetPromises.delete(url);
  }
  const root = parsed.scene as THREE.Group;
  tuneLoadedScene(root);
  const bounds = new THREE.Box3().setFromObject(root);
  const collisionMap = buildInteriorCollisionMap(root, bounds);
  return {
    root,
    bounds,
    collisionMap,
    dispose: () => disposeLoadedScene(root),
  };
}

function getAuthoredViewpoint(root: THREE.Group, name?: string): InteriorAssetHandle["viewpoint"] {
  if (!name) return undefined;
  root.updateMatrixWorld(true);
  const node = getInteriorAssetObject(root, name);
  if (!node) return undefined;

  const position = node.getWorldPosition(new THREE.Vector3());
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(node.getWorldQuaternion(new THREE.Quaternion()));
  const yaw = Math.atan2(-forward.x, -forward.z);
  const pitch = Math.asin(THREE.MathUtils.clamp(forward.y, -1, 1));
  return { position, yaw, pitch };
}

function getPreviewViewpoint(
  source: InteriorAssetSource,
  root: THREE.Group,
  meta?: InteriorAssetMeta,
  medicalSegment?: MedicalInteriorSegment,
): InteriorAssetHandle["viewpoint"] {
  if (source.previewViewpoint && (!source.segmentModels || medicalSegment === undefined || medicalSegment === "top")) {
    const view = source.previewViewpoint;
    return {
      position: new THREE.Vector3(view.x, view.y, view.z),
      yaw: view.yaw,
      pitch: view.pitch ?? 0,
    };
  }
  const segmentSpawn = medicalSegment ? meta?.medicalSegmentSpawns?.[medicalSegment] : undefined;
  if (segmentSpawn) {
    return {
      position: new THREE.Vector3(segmentSpawn.x, segmentSpawn.y, segmentSpawn.z),
      yaw: segmentSpawn.yaw ?? 0,
      pitch: 0,
    };
  }
  if (meta?.spawn) {
    return {
      position: new THREE.Vector3(meta.spawn.x, meta.spawn.y, meta.spawn.z),
      yaw: meta.spawn.yaw ?? 0,
      pitch: 0,
    };
  }
  return getAuthoredViewpoint(root, source.viewpointName);
}

function tuneLoadedScene(root: THREE.Group, skipOpaqueJpegAlphaTest = false): void {
  root.name = "medical-library-asset";
  const tunedMaterials = new Set<THREE.Material>();
  const tunedTextures = new Set<THREE.Texture>();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of materials) {
      if (tunedMaterials.has(mat)) continue;
      tunedMaterials.add(mat);
      const standard = mat as THREE.MeshStandardMaterial;
      // The library export marks its opaque JPEGs as alpha masks. Dropping
      // the no-op cutoff also lets their flashlight shadows skip texture reads.
      if (skipOpaqueJpegAlphaTest && standard.map?.userData.mimeType === "image/jpeg"
        && standard.alphaTest > 0 && standard.opacity >= standard.alphaTest
        && !standard.transparent && !standard.alphaMap && !standard.vertexColors && !standard.alphaToCoverage) {
        standard.alphaTest = 0;
      }
      for (const texture of [standard.map, standard.normalMap, standard.roughnessMap, standard.metalnessMap]) {
        if (!texture || tunedTextures.has(texture)) continue;
        tunedTextures.add(texture);
        texture.anisotropy = Math.max(texture.anisotropy, 4);
      }
      standard.needsUpdate = true;
    }
  });
}

function applySourceOffset(
  root: THREE.Group,
  source: InteriorAssetSource,
  medicalSegment?: MedicalInteriorSegment,
): void {
  const offset = medicalSegment ? source.segmentOffsets?.[medicalSegment] ?? source.offset : source.offset;
  if (!offset) return;
  root.position.add(new THREE.Vector3(offset.x, offset.y, offset.z));
  root.updateMatrixWorld(true);
}

function applyBaishaWindowCutout(
  root: THREE.Group,
  windowConfig?: InteriorAssetMeta["baishaCorridorWindow"],
): void {
  if (!windowConfig) return;
  const { x, y, z, width, height } = windowConfig;
  const minY = y - height * 0.5;
  const maxY = y + height * 0.5;
  const minZ = z - width * 0.5;
  const maxZ = z + width * 0.5;
  const patchMaterial = (source: THREE.Material): THREE.Material => {
    const material = source.clone();
    const cacheKey = `baisha-window-${x}-${y}-${z}-${width}-${height}`;
    material.customProgramCacheKey = () => cacheKey;
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vBaishaWindowWorld;")
        .replace(
          "#include <worldpos_vertex>",
          "#include <worldpos_vertex>\nvBaishaWindowWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vBaishaWindowWorld;")
        .replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>\nif (vBaishaWindowWorld.x > ${(x - 0.42).toFixed(5)} && vBaishaWindowWorld.x < ${(x + 0.42).toFixed(5)} && vBaishaWindowWorld.y > ${minY.toFixed(5)} && vBaishaWindowWorld.y < ${maxY.toFixed(5)} && vBaishaWindowWorld.z > ${minZ.toFixed(5)} && vBaishaWindowWorld.z < ${maxZ.toFixed(5)}) discard;`,
        );
    };
    material.needsUpdate = true;
    return material;
  };

  for (const name of windowConfig.visualCutNames) {
    const object = getInteriorAssetObject(root, name);
    object?.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map(patchMaterial)
        : patchMaterial(mesh.material);
    });
  }
}

/** Cut only the low shortcut ceiling; Interior3D supplies its raised replacement. */
function applyBaishaRaisedCeilingCutout(
  root: THREE.Group,
  ceiling?: InteriorAssetMeta["baishaRaisedCeiling"],
): void {
  if (!ceiling) return;
  const { minX, maxX, minZ, maxZ, baseY } = ceiling;
  const patchMaterial = (source: THREE.Material): THREE.Material => {
    const material = source.clone();
    const priorCompile = source.onBeforeCompile;
    const priorCacheKey = source.customProgramCacheKey();
    material.customProgramCacheKey = () => `${priorCacheKey}|baisha-raised-ceiling-${minX}-${maxX}-${minZ}-${maxZ}-${baseY}`;
    material.onBeforeCompile = (shader, renderer) => {
      priorCompile.call(source, shader, renderer);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vBaishaCeilingWorld;")
        .replace(
          "#include <worldpos_vertex>",
          "#include <worldpos_vertex>\nvBaishaCeilingWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vBaishaCeilingWorld;")
        .replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>\nif (vBaishaCeilingWorld.x > ${minX.toFixed(5)} && vBaishaCeilingWorld.x < ${maxX.toFixed(5)} && vBaishaCeilingWorld.z > ${minZ.toFixed(5)} && vBaishaCeilingWorld.z < ${maxZ.toFixed(5)} && vBaishaCeilingWorld.y > ${(baseY - 0.08).toFixed(5)} && vBaishaCeilingWorld.y < ${(baseY + 0.08).toFixed(5)}) discard;`,
        );
    };
    material.needsUpdate = true;
    return material;
  };

  for (const name of ceiling.visualCutNames) {
    const object = getInteriorAssetObject(root, name);
    object?.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = Array.isArray(mesh.material)
        ? mesh.material.map(patchMaterial)
        : patchMaterial(mesh.material);
    });
  }
}

/**
 * SketchUp exported most Baisha nodes with the same raw GLB name (`Geom3D`).
 * Blender invents numbered suffixes while importing those duplicates, but
 * GLTFLoader cannot reproduce those names. Resolve the two authored exit doors
 * by their gameplay clear zones before static batching, then give each door a
 * stable semantic group that the chase state can hide later.
 */
function prepareBaishaTrueExitVisuals(
  root: THREE.Group,
  trueExit?: BaishaChaseConfig["trueExit"],
): void {
  if (!trueExit) return;
  root.updateMatrixWorld(true);

  trueExit.clearZones.forEach((zone, index) => {
    const semanticName = trueExit.visualNames[index];
    if (!semanticName || getInteriorAssetObject(root, semanticName)) return;

    const candidates: THREE.Mesh[] = [];
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh) return;
      const box = new THREE.Box3().setFromObject(mesh);
      if (box.isEmpty()) return;
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const centerInsideZone = center.x >= zone.minX && center.x <= zone.maxX
        && center.z >= zone.minZ && center.z <= zone.maxZ;
      const isDoorScalePart = size.x <= 2.5 && size.y <= 3.5 && size.z <= 0.75;
      if (centerInsideZone && isDoorScalePart) candidates.push(mesh);
    });

    if (candidates.length === 0) return;
    const group = new THREE.Group();
    group.name = semanticName;
    root.add(group);
    for (const mesh of candidates) group.attach(mesh);
  });
}

/**
 * Flatten transforms and merge compatible static meshes that use the exact
 * same material. Large scenes can opt into spatial cells so batching keeps
 * useful frustum culling while still removing redundant colour/shadow submits.
 * Named gameplay visuals and incompatible animated/multi-material subtrees are
 * retained verbatim.
 */
function batchStaticScene(
  root: THREE.Group,
  preserveNames: string[] = [],
  options: { name?: string; spatialCellSize?: number } = {},
): THREE.Group {
  root.updateMatrixWorld(true);
  const preservedObjects = preserveNames
    .map((name) => getInteriorAssetObject(root, name))
    .filter((object): object is THREE.Object3D => Boolean(object));
  const preservedMeshes = new Set<THREE.Object3D>();
  for (const object of preservedObjects) object.traverse((child) => preservedMeshes.add(child));
  const incompatibleRoots = new Set<THREE.Object3D>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || preservedMeshes.has(mesh)) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    if (
      materials.length !== 1
      || mesh.geometry.groups.length > 1
      || (mesh as THREE.SkinnedMesh).isSkinnedMesh
      || Object.keys(mesh.morphTargetDictionary ?? {}).length > 0
    ) incompatibleRoots.add(mesh);
  });
  const incompatibleObjects = new Set<THREE.Object3D>();
  for (const object of incompatibleRoots) object.traverse((child) => incompatibleObjects.add(child));
  const retainedGeometries = new Set<THREE.BufferGeometry>();
  for (const object of [...preservedMeshes, ...incompatibleObjects]) {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh) retainedGeometries.add(mesh.geometry);
  }
  const batches = new Map<string, { material: THREE.Material; geometries: THREE.BufferGeometry[] }>();
  const sourceGeometries = new Set<THREE.BufferGeometry>();

  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (preservedMeshes.has(mesh) || incompatibleObjects.has(mesh)) return;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const material = materials[0];
    // Grouping uses the exact material object and geometry layout. For large
    // models, the spatial key retains useful frustum culling boundaries.
    const geometry = mesh.geometry.clone();
    geometry.applyMatrix4(mesh.matrixWorld);
    geometry.computeBoundingBox();
    const center = geometry.boundingBox?.getCenter(new THREE.Vector3()) ?? new THREE.Vector3();
    const cellSize = options.spatialCellSize;
    const spatialKey = cellSize
      ? `${Math.floor(center.x / cellSize)}:${Math.floor(center.z / cellSize)}`
      : "all";
    const attributeKey = Object.entries(geometry.attributes)
      .map(([name, attribute]) => `${name}:${attribute.itemSize}:${attribute.normalized}:${attribute.array.constructor.name}`)
      .sort()
      .join(",");
    const batchKey = `${material.uuid}|${spatialKey}|${geometry.index ? "indexed" : "plain"}|${attributeKey}`;
    const batch = batches.get(batchKey) ?? { material, geometries: [] };
    batch.geometries.push(geometry);
    batches.set(batchKey, batch);
    sourceGeometries.add(mesh.geometry);
  });

  if (batches.size === 0) {
    for (const batch of batches.values()) for (const geometry of batch.geometries) geometry.dispose();
    return root;
  }

  const batchedRoot = new THREE.Group();
  batchedRoot.name = options.name ?? "static-batches";
  let index = 0;
  for (const { material, geometries } of batches.values()) {
    const merged = mergeGeometries(geometries, false);
    for (const geometry of geometries) geometry.dispose();
    if (!merged) {
      for (const child of batchedRoot.children) (child as THREE.Mesh).geometry.dispose();
      return root;
    }
    const mesh = new THREE.Mesh(merged, material);
    mesh.name = `${batchedRoot.name}_${index++}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    merged.computeBoundingBox();
    merged.computeBoundingSphere();
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    batchedRoot.add(mesh);
  }

  const retainedCandidates = [...new Set([...preservedObjects, ...incompatibleRoots])];
  const retainedRoots = retainedCandidates.filter((object) => {
    let parent = object.parent;
    while (parent) {
      if (retainedCandidates.includes(parent)) return false;
      parent = parent.parent;
    }
    return true;
  });
  for (const geometry of sourceGeometries) {
    if (!retainedGeometries.has(geometry)) geometry.dispose();
  }
  root.clear();
  for (const object of retainedRoots) batchedRoot.attach(object);
  batchedRoot.matrixAutoUpdate = false;
  batchedRoot.updateMatrix();
  return batchedRoot;
}

function disposeLoadedScene(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      materials.add(mat);
      const standard = mat as THREE.MeshStandardMaterial;
      for (const texture of [standard.map, standard.normalMap, standard.roughnessMap, standard.metalnessMap]) {
        if (texture) textures.add(texture);
      }
    }
  });

  for (const texture of textures) texture.dispose();
  for (const material of materials) material.dispose();
  for (const geometry of geometries) geometry.dispose();
}

export async function loadInteriorAsset(req: InteriorAssetRequest): Promise<InteriorAssetHandle | null> {
  const source = ASSET_SOURCES[assetKey(req)];
  if (!source) return null;

  const [meta, gltfLoader] = await Promise.all([loadMeta(source), getLoader()]);
  const modelFiles = resolveModelFiles(req, source, meta);
  const modelUrls = modelFiles.map((file) => sourceAssetUrl(source, file));
  const buffers = await Promise.all(modelUrls.map(fetchBinaryAsset));
  let parsedModels: Awaited<ReturnType<typeof gltfLoader.parseAsync>>[];
  try {
    parsedModels = await Promise.all(
      buffers.map((buffer) => gltfLoader.parseAsync(buffer, assetUrl(`${source.rootPath}/`))),
    );
  } finally {
    // Parsed geometry and textures own their runtime memory now. Release the
    // large transport buffers instead of retaining an extra ~82 MB for Baisha.
    for (const url of modelUrls) binaryAssetPromises.delete(url);
  }
  const [gltf, ...extras] = parsedModels;
  const authoredBaseRoot = gltf.scene as THREE.Group;
  const isLibrary = req.buildingId === "medical-library" && req.roomKind === "library";
  tuneLoadedScene(authoredBaseRoot, isLibrary);
  applySourceOffset(authoredBaseRoot, source, req.medicalSegment);
  const bounds = new THREE.Box3().setFromObject(authoredBaseRoot);
  const theaterMeta = meta?.theaterGameplay;
  const theaterDoors: THREE.Object3D[] = [];
  if (req.buildingId === "little-theater" && theaterMeta) {
    theaterDoors.push(
      prepareTheaterDoorVisual(authoredBaseRoot, theaterMeta.mainDoor, THEATER_MAIN_DOOR_VISUAL_NAME),
      prepareTheaterDoorVisual(authoredBaseRoot, theaterMeta.backstageDoor, THEATER_BACKSTAGE_DOOR_VISUAL_NAME),
      prepareTheaterDoorVisual(authoredBaseRoot, theaterMeta.backstageRearDoor, THEATER_BACKSTAGE_REAR_DOOR_VISUAL_NAME),
    );
    removeTheaterAudienceRows(authoredBaseRoot, theaterMeta.removedAudienceRows);
    for (const section of theaterMeta.removedAudienceSections ?? []) {
      removeTheaterAudienceRows(authoredBaseRoot, section);
    }
  }
  // Collision is projected from the original object granularity. Rendering
  // batches must never change obstacle classification or navigation gaps.
  // The theater venue stands on a raised foyer platform with terraced
  // auditorium seating, so its slice follows the local floor height and lifts
  // the cutoff past the 18 cm step risers.
  const collisionMap = req.buildingId === "little-theater"
    ? buildInteriorCollisionMap(authoredBaseRoot, bounds, {
      floorHeightAt: (x, z) => theaterFloorHeightAt(x, z, theaterMeta?.walkableSurfaces),
      floorCutoff: 0.2,
      excludeObjects: theaterDoors,
    })
    : buildInteriorCollisionMap(authoredBaseRoot, bounds);
  if (req.buildingId === "dorm-baisha" && req.roomKind === "dorm") {
    prepareBaishaTrueExitVisuals(authoredBaseRoot, meta?.baishaGameplay?.chase?.trueExit);
    applyBaishaWindowCutout(authoredBaseRoot, meta?.baishaCorridorWindow);
    applyBaishaRaisedCeilingCutout(authoredBaseRoot, meta?.baishaRaisedCeiling);
  }
  const baishaPreserveNames = [
    ...(meta?.baishaGameplay?.door.visualNames ?? []),
    ...(meta?.baishaGameplay?.computer.visualNames ?? []),
    ...(meta?.baishaGameplay?.chase?.trueExit.visualNames ?? []),
  ];
  const libraryPreserveNames = [
    meta?.fallReveal?.fallenName,
    meta?.fallReveal?.streetlampName,
  ].filter((name): name is string => Boolean(name));
  authoredBaseRoot.traverse((object) => {
    if (/^legacy_crimson_fluorescent_\d+_tube$/.test(object.name)) {
      libraryPreserveNames.push(object.name);
    }
  });
  const baseRoot = req.buildingId === "dorm-baisha" && req.roomKind === "dorm"
    ? batchStaticScene(authoredBaseRoot, baishaPreserveNames, { name: "baisha-static-batches" })
    : isLibrary
      ? batchStaticScene(authoredBaseRoot, libraryPreserveNames, {
          name: "library-static-batches",
          spatialCellSize: 10,
        })
      : req.buildingId === "little-theater" && req.roomKind === "hall"
        ? batchStaticScene(authoredBaseRoot, [
            THEATER_MAIN_DOOR_VISUAL_NAME,
            THEATER_BACKSTAGE_DOOR_VISUAL_NAME,
            THEATER_BACKSTAGE_REAR_DOOR_VISUAL_NAME,
          ], {
            name: "theater-static-batches",
            spatialCellSize: 8,
          })
      : authoredBaseRoot;
  const root = new THREE.Group();
  root.name = "medical-library-asset";
  root.add(baseRoot);
  for (const extra of extras) {
    const extraRoot = extra.scene as THREE.Group;
    tuneLoadedScene(extraRoot);
    applySourceOffset(extraRoot, source, req.medicalSegment);
    root.add(extraRoot);
  }
  const viewpoint = getPreviewViewpoint(source, root, meta, req.medicalSegment);

  return {
    root,
    meta,
    bounds,
    collisionMap,
    viewpoint,
    dispose: () => disposeLoadedScene(root),
  };
}

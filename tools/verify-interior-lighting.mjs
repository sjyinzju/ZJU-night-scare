import { build } from "esbuild";

// Import the real interior entry point: its lighting prerequisites must be
// ready before either a desktop or mobile renderer can draw the first frame.
const result = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      import { Interior3D } from "./src/game/interior3d/Interior3D";
      import { Scene, Group, PerspectiveCamera, PointLight } from "three";
      import sceneMeta from "./public/models/interiors/library/scene01.meta.json";
      if (typeof Interior3D.prototype.start !== "function") throw new Error("Missing interior entry point");
      for (const isMobile of [false, true]) {
        const runtime = { roomKind: "library", fallRevealed: false, isMobile, scene: new Scene() };
        Interior3D.prototype.bindLibraryFallReveal.call(runtime, { root: new Group(), meta: sceneMeta });
        const light = runtime.fallSpotlight;
        if (!light?.visible || light.intensity !== 0) throw new Error("Fall spotlight must join the initial light layout");
        if (!isMobile && (!light.castShadow || light.shadow.autoUpdate
          || (!light.shadow.map && !light.shadow.needsUpdate))) {
          throw new Error("Visible cached fall spotlight has no initial shadow map or pending update");
        }
        if (isMobile && light.castShadow) throw new Error("Mobile shadow settings changed");
      }
      const root = new Group();
      const body = new Group();
      body.name = sceneMeta.fallReveal.fallenName;
      root.add(body);
      const trigger = { sceneId: "library_fall", action: "story", glow: { visible: true }, position: sceneMeta.fallReveal.body };
      const stories = [];
      const runtime = Object.assign(Object.create(Interior3D.prototype), {
        roomKind: "library",
        fallRevealed: false,
        scene: new Scene(),
        camera: new PerspectiveCamera(),
        cameraController: { setLook() {} },
        outsideRedLight: new PointLight(),
        assetHandle: { root, meta: sceneMeta },
        room: { storyTriggers: [trigger] },
        onStoryTrigger: (sceneId) => stories.push(sceneId),
      });
      runtime.bindLibraryFallReveal(runtime.assetHandle);
      runtime.camera.position.set(5, 1.6, 29.5);
      runtime.collectStoryTriggers();
      if (trigger.triggered || body.visible) throw new Error("Fall triggered from the far side of the courtyard wall");
      runtime.camera.position.set(4.85, 1.6, 48);
      const before = runtime.camera.position.clone();
      runtime.collectStoryTriggers();
      runtime.collectStoryTriggers();
      if (stories.join(",") !== "library_fall" || !body.visible || runtime.fallSpotlight.intensity <= 0) {
        throw new Error("Fall must reveal the body, light the lamp and dispatch the story exactly once");
      }
      if (!runtime.camera.position.equals(before)) throw new Error("Fall reveal moved the player");
      console.log("interior lighting and courtyard fall trigger ok");
    `,
  },
  bundle: true,
  format: "esm",
  platform: "node",
  target: "node20",
  write: false,
  logLevel: "silent",
  define: {
    "import.meta.env": JSON.stringify({ DEV: true, BASE_URL: "/", VITE_ASSET_CDN_URL: "" }),
  },
});

try {
  await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

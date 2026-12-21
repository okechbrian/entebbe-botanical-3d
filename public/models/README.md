# Custom 3D Ranger Model (`.glb`)

Drop your rigged, textured **Tripo3D** or **Mixamo** character export right here as:

```text
public/models/ranger.glb
```

`GLBRangerModel.tsx` automatically detects `/models/ranger.glb` at startup (for both your local avatar and multiplayer remote players), normalizes its height to `1.78 m` with feet on the trail, and crossfades skeletal clips matching `idle`, `walk`, `run`, `jump`, and `slide`.

### Quick Free-Tier Workflow ($0)
1. Upload `ranger-apose-for-tripo3d.jpg` (located in the project root) to https://www.tripo3d.ai (free tier).
2. Click **Generate** → **Rig & Animate** → export `.glb` (Low/Medium poly ~10k–20k triangles for 60 FPS mobile speed).
3. Preview immediately via **Scene → Load .glb Ranger** in the app, or save directly to `public/models/ranger.glb` and commit.

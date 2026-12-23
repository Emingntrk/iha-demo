# SwarmScope

An interactive, browser-based visualization studio for a synthetic five-marker swarm scene. The interface presents a projected 3D scene, a scripted visual mission, playback controls, sample telemetry and an event log.

## Preview

Open `index.html` in a modern browser. No installation or external services are required.

For a local HTTP server, install Node.js 18 or newer and run

```sh
npm run serve
```

Visit `http://127.0.0.1:4175`.

## Controls

- Play, pause or restart the scene.
- The automatic storyboard starts with a base departure, shows three QR task scenes in order, then returns to base and depicts landing. Replay it from the automatic mission panel.
- Switch between V, line and ring visual presets.
- Change playback speed.
- Drag the scene to rotate the view and use the reset button to restore it.
- Select a visible marker to highlight its identifier.
- Select a marker and play a predefined visual clip between the two displayed stations. The task panel shows clip progress and can clear the clip.
- Enable keyboard mode, choose a marker, then use WASD or the arrow keys to visit QR A, B and C in order. Stay near each marker briefly to complete the simulated scan. Touch direction buttons are also available.

## Project structure

```text
index.html       Interface and accessible labels
styles.css       Responsive dashboard styling
app.js           Canvas projection and synthetic playback
qr-markers.js    Static QR artwork for the three scene markers
scripts/serve.mjs  Local static server
tests/           Automated interaction checks
```

## Validation

```sh
npm test
```

## Scope

The automatic sequence is a fixed screen-space storyboard. QR reads and task effects are visual cues. In optional keyboard mode, reads are simulated by proximity to displayed markers. The application does not use a camera, connect to aircraft, generate flight commands or provide real-world navigation. The displayed units are illustrative.

## GitHub Pages

Publish the project files at the repository root, then select the root of the default branch under **Settings → Pages → Deploy from a branch**. The demo works as a static site.

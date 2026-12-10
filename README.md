# Ulugbek Umarov — Portfolio

A responsive portfolio built with plain HTML, CSS, and JavaScript. The design combines a dark editorial layout, large typography, an interactive 3D lily sculpture, numbered sections, and a focused SAT Forge project feature.

## Files

- `index.html` — profile, project, skills, experience, and contact content
- `styles.css` — visual design, responsive layout, and motion preferences
- `script.js` — accessible mobile navigation, section tracking, scroll progress, subtle reveals, and Uzbekistan local time
- `stars.js` — drifting canvas stars with pointer repulsion, reduced-motion support, and hidden-tab pausing
- `flower.js` — responsive WebGL flower rendering, pointer tilt, pause control, and motion/visibility handling
- `bloom.js` — pointer sculpting, click ripples, hold-to-unravel spiral, and drifting pollen driven by the flower's render loop
- `flower-geometry.js` — off-thread point-cloud geometry adapted from the supplied lily reference
- `flower-fallback.svg` — static lily artwork shown during loading or without WebGL
- `favicon.svg` — browser icon

## Run locally

From the repository directory, run:

```sh
python3 -m http.server 4173
```

Open [localhost:4173](http://localhost:4173). No installation or build step is required.

## Manual checks

- Check desktop, tablet, and mobile layouts, including narrow screens and landscape orientation.
- Open the mobile menu with a keyboard. Check Tab and Shift+Tab stay inside it, Escape closes it and returns focus, and choosing a link closes it.
- Resize between mobile and desktop with the menu both open and closed. Desktop links should remain reachable.
- Follow each section link and check active navigation, scroll progress, contact links, and the back-to-top link.
- Enable reduced motion and check that content remains visible and decorative motion stops.
- Move the mouse near the background stars: they should drift away and gently settle back. Confirm stars remain a static background with reduced motion enabled.
- Disable JavaScript and check that profile content and section links remain usable.
- Move the pointer over the lilies: nearby points should bend around it and pollen should swirl in its wake. Click to send a ripple through the sculpture.
- Hold the primary mouse button over the flower to unravel it into a spiral, then release to reform it. Check the Unravel button produces the same sequence on phones and with the keyboard.
- Pause and resume the flower; its interaction and pollen should pause too. Unravel should be disabled while paused.
- Enable reduced motion: the flower should render a still frame and its pause button should be hidden.
- Disable WebGL or block the worker file: static lily artwork should remain visible and navigation should still work.
- Scroll the flower out of view or hide the tab: its animation should pause.
- Check the displayed clock against Uzbekistan time (UTC+5).

## Deploy to GitHub Pages

Keep the files at the repository root. In **Settings → Pages**, select **Deploy from a branch → main → /(root)**.



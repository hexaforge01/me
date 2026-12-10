# Ulugbek Umarov — Portfolio

A static portfolio for GitHub Pages. No build step or runtime dependencies.

## Preview

Run `python3 -m http.server 8000` in this directory, then open `http://localhost:8000`.

## Interactive Earth

`earth.js` renders a shaded Earth with WebGL, geographic land outlines, three projected orbits, and a Bukhara marker. Bringing the cursor near Earth dissolves its surface into thousands of actual 3D particles that scatter and swirl around the pointer. Moving away draws the particles back together and restores the solid globe. On touch devices, touch Earth or use Scatter Earth for the same effect. Drag sideways or use the left/right arrow keys to rotate; Enter or Space also triggers the dust effect. Signal view switches the surface to a luminous point grid; Find Bukhara brings Uzbekistan back into view.

Touch gestures keep vertical page scrolling and browser pinch zoom. Vertical gestures and cancelled pointers release the dust interaction. The GPU updates 26,000 particles on smaller screens or 52,000 on desktop, with no particle simulation on the main thread. Rendering pauses off screen or in hidden tabs. Motion can be paused, and reduced-motion preferences remove automatic animation and disable scattering while retaining manual rotation and view controls. A local static Earth image remains visible when JavaScript or WebGL is unavailable.

`earth-land.png` is a 2048×1024 land mask derived from Natural Earth's 1:110m land polygons. `earth-fallback.png` is a shaded orthographic projection made from the same mask. Map data is public domain: [Natural Earth terms](https://www.naturalearthdata.com/about/terms-of-use/), [source geometry](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson).

## Content and interactions

The Interests section covers code and systems, security and Linux, chess and strategy, maths and logic, learning and teaching, and creative web experiments. Native disclosure elements work with touch, keyboard, and JavaScript disabled. General interests were selected from the owner's supplied portfolio and relevant personal chat context; private conversations and identifying details are not embedded in the site.

`script.js` handles accessible mobile navigation, reveal effects, section tracking, and the Uzbekistan clock. `stars.js` supplies the background star field and pointer/tap ripples. Both respect reduced motion and hidden tabs. Contact points to `@ulugbekumarov_1`; SAT Forge remains the featured project.

## Publish

Merge the portfolio update into `main`. GitHub Pages should publish the repository root at `https://hexaforge01.github.io/me/` using the existing Pages configuration.

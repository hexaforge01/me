# Ulugbek Umarov — Portfolio

Static HTML, CSS, and JavaScript for GitHub Pages. No build step or runtime dependencies.

## Preview

Run `python3 -m http.server 8000` in this directory and open `http://localhost:8000`.

## Cosmic glass design

`cosmos.svg` is original procedural nebula artwork. `cosmos.css` adds translucent glass surfaces, icy highlights, a floating navigation bar, and responsive layouts. `stars.js` supplies moving stars that respond to pointer proximity. Motion preferences and hidden tabs are respected.

## Earth

`earth.js` starts in signal view, enlarged to fill the hero artwork. The cursor breaks a visible patch into brighter particles that fly outward and swirl, while the rest of Earth stays intact. The surface and particle shaders share the same brush center and radius. The affected surface radius is capped at 85 CSS pixels for a mouse, 50 for touch, and 32% of the globe radius. Detached particles can spread to 1.65 times that radius, so the scattering is visible beyond the original patch. When the pointer leaves Earth, the last patch reforms in place. Drag sideways or use arrow keys to rotate. Enter/Space triggers a brief local scatter. There are no on-screen instructions or pause, reset, view, or scatter buttons. Reduced-motion preferences remove automatic motion and scattering. A static local image remains available without WebGL.

`cursor.js` draws an elastic liquid ring for a fine mouse pointer. It stretches into a comet while moving, wraps around links and buttons, and restores the native pointer over text inputs. Holding the primary mouse button pulls nearby stars into an orbit; releasing pushes them out. Touch receives a short ripple without any scroll interception. Reduced motion, pointer cancellation, hidden tabs, and focus loss restore the native pointer and stop the effect.

`earth-land.png` is derived from Natural Earth's public-domain 1:110m land polygons. `earth-fallback.png` uses the same geometry. [Data terms](https://www.naturalearthdata.com/about/terms-of-use/), [source geometry](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson).

## Interactive freelance services

Services is the first section after the hero, with a highlighted navigation entry and a separate hero link. Its warm glass control dock contrasts with the cool cosmic background. `services.js` powers the project playground. Choose among website development, Telegram bots, landing pages, redesign, API integrations, automation, and bug fixes. The selected service cards connect to the preview with a brief light pulse. Name an idea, drag the glowing core, and run an illustrative browser/bot flow. The preview is a concept demonstration; it does not make external API calls or send messages.

Copy brief prepares a personalized enquiry locally. If clipboard access fails, a selectable text field appears. The Telegram link opens `@ulugbekumarov_1` for the visitor to start the conversation. No enquiry is sent automatically or stored. Pricing depends on scope. Examples include SAT Forge, ChessForge, `@sattestsbot`, and `@satforgebot`.

Interests use native disclosures. `script.js` handles accessible mobile navigation, section tracking, the clock, and reveals. Core content and contact links remain usable without JavaScript.

## Publish

Merge the update into `main`. The existing GitHub Pages configuration publishes the root at `https://hexaforge01.github.io/me/`.

# Tone Equalizer for Safelight

A port of the upstream **tone equalizer** module (see Credits): relight
a photo by exposure octave. A smoothed exposure mask is built from each
pixel's luminance with an edge-aware filter, so a face, a sky or a backlit wall
sits in one octave and moves as one; nine sliders from −8 EV to 0 EV (or the
curve on the graph, or the wheel over the image) set a gain per octave.

Requires Safelight 3.2.9 or later.

## Using it

- **Simple**: the nine bands, ±2 EV each.
- **Advanced**: the curve over the mask's histogram. Drag it, 4 EV per graph
  height around the pointer; double-click resets it. The row under the graph
  names the band under the pointer and its correction; type a value there to
  set that band. *Curve smoothing* sets
  how wide each band reaches. *Mask exposure* and *Mask contrast* (the mask's
  compensations) spread the mask over the bands; **Auto exposure** and **Auto contrast** below
  them set each from the histogram, as the upstream module's auto buttons do.
  A small triangle at the graph's top right means the brightest 5 % of the
  mask reaches 0 EV, past the last band; one at the top left means the darkest
  5 % reaches −8 EV, past the first. Bring the mask back in with *Mask
  exposure* (lower it for the right mark, raise it for the left) or by
  lowering *Mask contrast*. The graph's tooltip says the same while a mark
  shows.
- **Masking**: the luminance estimator, *Preserve details* (EIGF, the guided
  filter, their averaged variants, or no filter), filter diffusion, smoothing
  diameter and feathering (edges refinement).
- **Display exposure mask** shows the mask over the image.
- **Adjust on image**: hover to read the mask exposure under the pointer;
  scroll to brighten or darken everything at that exposure (0.25 EV, Shift 1
  EV, Alt 0.1 EV). Ctrl/⌘/Space still pan and zoom; Esc stops.
- **Presets**: the upstream module's thirteen presets, under their names.
- **In masks**: add Tone Equalizer to a mask from the Masking panel's Adjust
  tab and it runs again inside that mask only, with its own bands, curve and
  exposure mask, like a second instance of the module with a drawn mask. The
  mask's Tone Equalizer has everything but the auto buttons, Display exposure
  mask and Adjust on image, which act on the photo's own. Its graph also has
  no histogram and no overflow marks, since the panel measures only the
  photo's mask, so set its mask compensations by hand with nothing on the
  graph to show where that mask sits. It needs the current processing: on a photo edited
  in an earlier Safelight, use Update processing first. Each mask that uses it
  runs its own filter, so many such masks take a moment longer to show.

The panel measures the mask while it is expanded, after every edit and even on
an untouched photo, so collapse it when you're done.

## Languages

From 1.3.0, on Safelight 3.2.11 or newer, the panel, its presets and the graph follow Safelight's language: English, French, German, Simplified Chinese and Traditional Chinese. The translations are in `locales/`, keyed by the English text. The band labels (−8 EV … +0 EV) are numbers and read the same in every language. Undo's step names stay in English, because they are saved with the edit.

## Differences from the upstream module

The maths is the upstream module's; these are the places the port can't or
doesn't follow it.

- **No mask quantization.** A quantized guide needs four blurred moments and
  a Safelight pass carries three. Its default is 0 and no preset uses it.
- **The blur.** Upstream filters a ×4-downscaled copy (a Deriche gaussian for
  EIGF, a box for the guided filter). The port filters at full prepass
  resolution with a dilated B3 chain of the same variance and a dilated box
  chain of the same width. The EIGF chain matches the width the upstream
  Deriche blur really applies, which is 2/1.695 times its nominal σ, rather
  than the nominal σ. Measured against the upstream code on a test scene,
  with both masks clamped to the curve's −8 to 0 EV window first:

  | Filter | mean \|ΔEV\| | 99th percentile |
  |---|---|---|
  | EIGF | 0.049 | 0.33 |
  | EIGF, feathering 20 | 0.014 | 0.17 |
  | EIGF, diffusion 3, boosted | 0.028 | 0.32 |
  | averaged EIGF | 0.024 | 0.16 |
  | guided filter, feathering 500 | 0.037 | 0.57 |
  | guided filter, diffusion 3, boosted | 0.061 | 1.0 |
  | averaged guided filter | 0.026 | 0.17 |

  The numbers are measured inside the curve's −8 to 0 EV window, which is all
  the curve reads. In the two boosted cases, 37 % (EIGF) and 23 % (guided
  filter) of the test scene's pixels fall below −8 EV, so they count as zero
  difference where both masks are below −8 EV. The guided filter's high
  percentile comes from the upstream ×4 coefficient grid at strong edges.

- **Where it runs.** After Safelight's core tone block (exposure, highlights,
  shadows) and masks, before the display transform; upstream runs it right
  after exposure. The mask's norm is taken in linear Rec.2020 (upstream:
  camera RGB for raws).
- **All bands at 0 applies no gain**, aside from the Rec.2020 round trip, at
  most one half-float step. Upstream still applies its curve fit's ripple of
  up to 0.025 EV.
- **A failed fit leaves the photo alone** and draws the curve in the theme's warning colour.
- **Capped filter statistics.** The prepass is half-float, so the filter
  statistics are taken on min(M, 2⁷) and the carried mask on min(M, 2¹⁵). This
  only matters near pixels more than 7 EV above the mask's 0 EV point, at
  extreme boosts, and it keeps the GPU from ever producing NaN or Inf. If the
  prepass can't run at all (no float render targets, no free texture units, a
  pass that fails to compile), the gain still stays within a factor of 0.25
  to 4 (±2 EV), so a wrong mask can misplace the correction but never produces
  NaN or Inf.
- **On the image**, adjusting is a toggle (Safelight's wheel zooms the canvas)
  and the fine step is Alt, since Ctrl pans and zooms. The graph's wheel
  scrolls the panel.

## Development

- `npm test`: the suite, including vectors generated from the upstream C code.
- `npm run test:reference`: regenerate `test/reference/vectors.json` (needs
  gcc; see `test/reference/README.md`).
- `npm run test:gpu`: the stages on Safelight's real renderer under headless
  Chromium + SwiftShader (needs a SafeLight checkout beside this repo, or
  `SAFELIGHT_CORE`). They measured within 0.002 EV of the CPU model there, and
  about 0.004 EV on a scene with lamps far above the mask's 0 EV point.

## Credits

A port of darktable's tone equalizer module (© Aurélien Pierre and the
darktable authors), at commit `f52993027d5c13e6f6d41a96e5fd483d8f519297`; the
vendored sources under `test/reference/upstream/` are theirs.

## Licence

GPL-3.0-or-later, as the upstream module is (see Credits).

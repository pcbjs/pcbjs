---
'@pcbjs/core': minor
'@pcbjs/compile': minor
'@pcbjs/kicad': minor
'@pcbjs/export': patch
'@pcbjs/cli': patch
'@pcbjs/ui': patch
---

Require actual copper contact for connectivity and scale both board textures to fit the 3D renderer. Report part heights and their sources, keep compile logs out of inspect JSON, and check face-specific height and lead keepouts. Only height-limited keepouts depend on external model geometry. KiCad footprints can select a mounting pattern and widen silk strokes to the board minimum. Preserve copper in custom pads and resolve imported keepouts against the board stackup.

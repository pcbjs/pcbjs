---
'@pcbjs/core': minor
'@pcbjs/compile': minor
'@pcbjs/export': minor
'@pcbjs/kicad': minor
'@pcbjs/ui': minor
'@pcbjs/cli': patch
---

Mark circular plated through-hole pads that the board profile cuts with `castellated`. PCBJS checks the cut, shows the finished half-hole in board views, preserves drill and Gerber artwork, and adds the castellated-hole count and ordering instructions to fabrication packages. KiCad import carries the castellation property on through-hole pads imported as one item.

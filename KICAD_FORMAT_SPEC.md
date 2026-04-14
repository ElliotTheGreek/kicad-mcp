# KiCad File Format Specification

This document describes the critical syntax rules and constraints for generating valid KiCad files (.kicad_sch, .kicad_pcb, .kicad_pro). These rules are enforced by the kicad-mcp-server validation module.

---

## ⚠️ CRITICAL: Quick Reference - Common Mistakes

**READ THIS FIRST!** These are the most common syntax errors that will cause KiCad to fail parsing files:

| Mistake | ❌ WRONG | ✅ CORRECT |
|---------|----------|------------|
| **Comments** | `;;`, `//`, `#`, `/* */` | NO COMMENTS ALLOWED in KiCad files |
| **Text justify** | `(justify center)` | Omit for center (default), or use: `left`, `right`, `top`, `bottom`, `mirror` |
| **Board outline** | `(gr_rect ... (layer "Edge.Cuts"))` | Use 4 `gr_line` segments on Edge.Cuts |
| **fp_rect/fp_circle** | `(fp_rect ... (stroke ...))` | Must include `(fill none)` or `(fill solid)` |
| **UUID** | Missing or invalid format | Always include `(uuid "8-4-4-4-12-hex")` |

### Board Outline - ALWAYS Use gr_line, NOT gr_rect!
```lisp
;; ❌ WRONG - gr_rect does not work for board outlines
(gr_rect (start 0 0) (end 25 25) (layer "Edge.Cuts") ...)

;; ✅ CORRECT - Use 4 gr_line segments
(gr_line (start 0 0) (end 25 0) (layer "Edge.Cuts") (stroke (width 0.15) (type default)) (uuid "..."))
(gr_line (start 25 0) (end 25 25) (layer "Edge.Cuts") (stroke (width 0.15) (type default)) (uuid "..."))
(gr_line (start 25 25) (end 0 25) (layer "Edge.Cuts") (stroke (width 0.15) (type default)) (uuid "..."))
(gr_line (start 0 25) (end 0 0) (layer "Edge.Cuts") (stroke (width 0.15) (type default)) (uuid "..."))
```

### fp_rect and fp_circle - ALWAYS Include fill Parameter!
```lisp
;; ❌ WRONG - Missing fill parameter
(fp_rect (start -2.75 -3) (end 2.75 3) (layer "F.SilkS") (stroke (width 0.12) (type default)) (uuid "..."))

;; ✅ CORRECT - Include (fill none) or (fill solid)
(fp_rect (start -2.75 -3) (end 2.75 3) (layer "F.SilkS") (stroke (width 0.12) (type default)) (fill none) (uuid "..."))
```

### gr_text justify - NO "center" Value!
```lisp
;; ❌ WRONG - "center" is NOT a valid justify value
(gr_text "Title" (at 25 2) (effects (font (size 1.5 1.5)) (justify center)))

;; ✅ CORRECT - Omit justify for center alignment (it's the default)
(gr_text "Title" (at 25 2) (layer "F.SilkS") (uuid "...") (effects (font (size 1.5 1.5) (thickness 0.2))))
```

---

## Table of Contents

- [Quick Reference - Common Mistakes](#️-critical-quick-reference---common-mistakes)
- [S-Expression Syntax Rules](#s-expression-syntax-rules)
- [UUID Format](#uuid-format)
- [Text and Justification](#text-and-justification)
- [PCB-Specific Syntax Rules](#pcb-specific-syntax-rules)
- [String Quoting](#string-quoting)
- [Layer Names](#layer-names)
- [Net Naming Conventions](#net-naming-conventions)
- [Coordinate System](#coordinate-system)
- [Footprint Library Paths](#footprint-library-paths)
- [Common Patterns](#common-patterns)

---

## S-Expression Syntax Rules

### No Comments Allowed

KiCad S-expression files do **NOT** support any comment syntax. This is a critical constraint that will cause parse errors if violated.

**Invalid (will cause parse errors):**
```lisp
;; This is a resistor
// Another comment style
# Python-style comment
/* C-style block comment */
```

**Valid approach - use `comment` property in title_block:**
```lisp
(title_block
  (title "My Circuit")
  (comment 1 "Design notes go here")
  (comment 2 "Additional information")
)
```

**Valid approach - use text elements for documentation:**
```lisp
(text "Design Notes: This circuit provides 5V regulation"
  (at 50 10 0)
  (effects (font (size 1.27 1.27)))
)
```

---

## UUID Format

All UUIDs must follow the standard 8-4-4-4-12 hexadecimal format.

**Valid UUID format:**
```
xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
```

**Example:**
```lisp
(uuid "a1b2c3d4-e5f6-7890-abcd-ef1234567890")
```

**Rules:**
- Each UUID must be unique within the file
- Use lowercase hexadecimal characters (a-f, 0-9)
- Hyphens must be in the correct positions
- Total length: 36 characters including hyphens

---

## Text and Justification

### gr_text and fp_text Elements

The `justify` property only accepts these values:
- `left` - Left alignment
- `right` - Right alignment
- `top` - Top alignment
- `bottom` - Bottom alignment
- `mirror` - Mirrored text

**CRITICAL: `center` is NOT a valid justify value and will cause parse errors.**

**Invalid (causes parse error):**
```lisp
(gr_text "Title" (at 25 2) (layer "F.SilkS")
  (effects (font (size 1.5 1.5)) (justify center))
)
```

**Valid - omit justify for default (left) alignment:**
```lisp
(gr_text "Title" (at 25 2) (layer "F.SilkS")
  (effects (font (size 1.5 1.5) (thickness 0.2)))
)
```

**Valid - explicit left alignment:**
```lisp
(gr_text "Title" (at 25 2) (layer "F.SilkS")
  (effects (font (size 1.5 1.5)) (justify left))
)
```

**Valid - right alignment:**
```lisp
(gr_text "Title" (at 25 2) (layer "F.SilkS")
  (effects (font (size 1.5 1.5)) (justify right))
)
```

### Font Effects Structure

```lisp
(effects
  (font
    (size <height> <width>)    ; in mm, typically 1.0-2.0
    (thickness <value>)         ; stroke thickness in mm
    (bold)                      ; optional
    (italic)                    ; optional
  )
  (justify <left|right|top|bottom|mirror>)  ; optional
  (hide)                        ; optional, hides the text
)
```

---

## PCB-Specific Syntax Rules

### Board Outline (Edge.Cuts Layer)

**CRITICAL: Do NOT use `gr_rect` for board outlines.** KiCad requires individual `gr_line` segments for the board outline on the Edge.Cuts layer.

**Invalid (will not define board properly):**
```lisp
;; gr_rect does NOT work for board outlines!
(gr_rect (start 0 0) (end 25 25) (layer "Edge.Cuts") (stroke (width 0.15) (type default)))
```

**Valid - Use four gr_line segments:**
```lisp
(gr_line (start 0 0) (end 25 0) (layer "Edge.Cuts") (stroke (width 0.15) (type default)) (uuid "..."))
(gr_line (start 25 0) (end 25 25) (layer "Edge.Cuts") (stroke (width 0.15) (type default)) (uuid "..."))
(gr_line (start 25 25) (end 0 25) (layer "Edge.Cuts") (stroke (width 0.15) (type default)) (uuid "..."))
(gr_line (start 0 25) (end 0 0) (layer "Edge.Cuts") (stroke (width 0.15) (type default)) (uuid "..."))
```

**Why:** The Edge.Cuts layer defines the physical board boundary for manufacturing. KiCad's board outline algorithm expects continuous line segments, not rectangles.

### Footprint Rectangles and Circles (fp_rect, fp_circle)

**All `fp_rect` and `fp_circle` elements MUST include a `fill` parameter.** Omitting it causes parse errors.

**Invalid (missing fill parameter):**
```lisp
(fp_rect (start -2.75 -3) (end 2.75 3) (layer "F.SilkS") (stroke (width 0.12) (type default)) (uuid "..."))
(fp_circle (center -2.2 -2.5) (end -2.0 -2.5) (layer "F.SilkS") (stroke (width 0.12) (type default)) (uuid "..."))
```

**Valid - Include (fill none) or (fill solid):**
```lisp
(fp_rect (start -2.75 -3) (end 2.75 3) (layer "F.SilkS") (stroke (width 0.12) (type default)) (fill none) (uuid "..."))
(fp_circle (center -2.2 -2.5) (end -2.0 -2.5) (layer "F.SilkS") (stroke (width 0.12) (type default)) (fill none) (uuid "..."))
```

**Fill options:**
- `(fill none)` - Outline only (most common for silkscreen)
- `(fill solid)` - Filled shape

---

## String Quoting

### When to Quote Strings

Strings must be quoted with double quotes when they contain:
- Spaces
- Special characters
- Are property values

**Examples:**
```lisp
; Layer names with dots need quotes
(layer "F.SilkS")
(layer "F.Cu")
(layer "Edge.Cuts")

; Net names with special characters
(net 1 "+5V")
(net 2 "GND")
(net 3 "Net-(R1-Pad1)")

; Property values
(property "Reference" "R1")
(property "Value" "10k")
(property "Footprint" "Resistor_SMD:R_0805_2012Metric")
```

### Escaping Characters

Within quoted strings, escape these characters:
- `\` → `\\`
- `"` → `\"`

```lisp
(property "Description" "1/4W resistor \"precision\"")
```

---

## Layer Names

### Copper Layers

| Layer | Description |
|-------|-------------|
| `"F.Cu"` | Front copper |
| `"B.Cu"` | Back copper |
| `"In1.Cu"` | Inner layer 1 |
| `"In2.Cu"` | Inner layer 2 |
| `"In3.Cu"` - `"In30.Cu"` | Additional inner layers |

### Silkscreen Layers

| Layer | Description |
|-------|-------------|
| `"F.SilkS"` | Front silkscreen |
| `"B.SilkS"` | Back silkscreen |

### Mask Layers

| Layer | Description |
|-------|-------------|
| `"F.Mask"` | Front solder mask |
| `"B.Mask"` | Back solder mask |
| `"F.Paste"` | Front solder paste |
| `"B.Paste"` | Back solder paste |

### Mechanical Layers

| Layer | Description |
|-------|-------------|
| `"Edge.Cuts"` | Board outline |
| `"Margin"` | Board margin |
| `"F.CrtYd"` | Front courtyard |
| `"B.CrtYd"` | Back courtyard |
| `"F.Fab"` | Front fabrication |
| `"B.Fab"` | Back fabrication |

### User Layers

| Layer | Description |
|-------|-------------|
| `"Dwgs.User"` | User drawings |
| `"Cmts.User"` | User comments |
| `"Eco1.User"` | Eco layer 1 |
| `"Eco2.User"` | Eco layer 2 |

### Adhesive Layers

| Layer | Description |
|-------|-------------|
| `"F.Adhes"` | Front adhesive |
| `"B.Adhes"` | Back adhesive |

---

## Net Naming Conventions

### Valid Net Name Characters

- Letters: `A-Z`, `a-z`
- Numbers: `0-9`
- Underscores: `_`
- Hyphens: `-`
- Plus/Minus: `+`, `-` (for power nets)
- Forward slash: `/` (for hierarchical nets)

### Power Net Conventions

| Net Name | Description |
|----------|-------------|
| `+5V` | Positive 5V supply |
| `+3V3` | Positive 3.3V supply |
| `+12V` | Positive 12V supply |
| `-12V` | Negative 12V supply |
| `GND` | Ground |
| `GNDA` | Analog ground |
| `GNDPWR` | Power ground |
| `VCC` | Generic positive supply |
| `VDD` | Digital positive supply |
| `VSS` | Digital ground/negative |

### Auto-Generated Net Names

KiCad auto-generates net names in this format:
```
Net-(ComponentRef-PadNumber)
```

**Examples:**
```lisp
(net 5 "Net-(R1-Pad1)")
(net 6 "Net-(U1-Pad3)")
```

---

## Coordinate System

### Units

- All coordinates are in **millimeters (mm)**
- KiCad uses mm internally for all measurements

### Origin

- **Schematic:** Origin (0,0) is at top-left corner
- **PCB:** Origin (0,0) is at top-left by default, but can be set with auxiliary origin

### Y-Axis Direction

- **Schematic:** Y increases downward (screen coordinates)
- **PCB:** Y increases downward (screen coordinates)

### Rotation

- Angles are in degrees
- Positive rotation is **counter-clockwise**
- Valid angles: 0, 90, 180, 270 (and any float value)

### Example Coordinates

```lisp
; Symbol at position (100mm, 50mm), rotated 90 degrees CCW
(symbol (lib_id "Device:R")
  (at 100 50 90)
  ...
)

; Component on PCB at (25.4mm, 12.7mm)
(footprint "Resistor_SMD:R_0805_2012Metric"
  (at 25.4 12.7)
  ...
)
```

---

## Footprint Library Paths

### Standard KiCad Libraries

Footprints use the format: `LibraryName:FootprintName`

**Common Libraries:**

| Library | Description | Example |
|---------|-------------|---------|
| `Resistor_SMD` | SMD resistors | `Resistor_SMD:R_0805_2012Metric` |
| `Resistor_THT` | Through-hole resistors | `Resistor_THT:R_Axial_DIN0207_L6.3mm_D2.5mm_P7.62mm_Horizontal` |
| `Capacitor_SMD` | SMD capacitors | `Capacitor_SMD:C_0805_2012Metric` |
| `Capacitor_THT` | Through-hole capacitors | `Capacitor_THT:C_Disc_D3.0mm_W1.6mm_P2.50mm` |
| `Package_DIP` | DIP packages | `Package_DIP:DIP-8_W7.62mm` |
| `Package_SO` | SOIC packages | `Package_SO:SOIC-8_3.9x4.9mm_P1.27mm` |
| `Package_QFP` | QFP packages | `Package_QFP:TQFP-32_7x7mm_P0.8mm` |
| `Connector_PinHeader` | Pin headers | `Connector_PinHeader_2.54mm:PinHeader_1x04_P2.54mm_Vertical` |
| `LED_SMD` | SMD LEDs | `LED_SMD:LED_0805_2012Metric` |
| `LED_THT` | Through-hole LEDs | `LED_THT:LED_D3.0mm` |
| `Crystal` | Crystals | `Crystal:Crystal_HC49-4H_Vertical` |

### Symbol Libraries

Symbols use the format: `LibraryName:SymbolName`

**Common Libraries:**

| Library | Description | Example |
|---------|-------------|---------|
| `Device` | Generic devices | `Device:R`, `Device:C`, `Device:LED` |
| `power` | Power symbols | `power:GND`, `power:+5V`, `power:VCC` |
| `Connector` | Connectors | `Connector:Conn_01x04_Pin` |
| `Amplifier_Operational` | Op-amps | `Amplifier_Operational:LM358` |
| `Regulator_Linear` | Linear regulators | `Regulator_Linear:L7805` |
| `MCU_Microchip_ATmega` | ATmega MCUs | `MCU_Microchip_ATmega:ATmega328P-AU` |

---

## Common Patterns

### Minimal Valid Schematic

```lisp
(kicad_sch (version 20231120) (generator "kicad-mcp-server")
  (uuid "a1b2c3d4-e5f6-7890-abcd-ef1234567890")
  (paper "A4")
  (lib_symbols)
  (symbol_instances)
)
```

### Minimal Valid PCB

```lisp
(kicad_pcb (version 20231014) (generator "kicad-mcp-server")
  (general
    (thickness 1.6)
  )
  (paper "A4")
  (layers
    (0 "F.Cu" signal)
    (31 "B.Cu" signal)
    (36 "B.SilkS" user "B.Silkscreen")
    (37 "F.SilkS" user "F.Silkscreen")
    (44 "Edge.Cuts" user)
  )
  (setup
    (pad_to_mask_clearance 0)
  )
  (net 0 "")
)
```

### Symbol Instance

```lisp
(symbol (lib_id "Device:R")
  (at 100 50 0)
  (unit 1)
  (uuid "b2c3d4e5-f6a7-8901-bcde-f23456789012")
  (property "Reference" "R1"
    (at 100 47 0)
    (effects (font (size 1.27 1.27)))
  )
  (property "Value" "10k"
    (at 100 53 0)
    (effects (font (size 1.27 1.27)))
  )
  (property "Footprint" "Resistor_SMD:R_0805_2012Metric"
    (at 100 50 0)
    (effects (font (size 1.27 1.27)) hide)
  )
  (property "Datasheet" ""
    (at 100 50 0)
    (effects (font (size 1.27 1.27)) hide)
  )
)
```

### Wire Connection

```lisp
(wire (pts
    (xy 100 50)
    (xy 125 50)
  )
  (stroke (width 0) (type default))
  (uuid "c3d4e5f6-a7b8-9012-cdef-345678901234")
)
```

### PCB Track

```lisp
(segment
  (start 100 50)
  (end 125 50)
  (width 0.25)
  (layer "F.Cu")
  (net 1)
  (uuid "d4e5f6a7-b8c9-0123-def0-456789012345")
)
```

### PCB Via

```lisp
(via
  (at 112.5 50)
  (size 0.8)
  (drill 0.4)
  (layers "F.Cu" "B.Cu")
  (net 1)
  (uuid "e5f6a7b8-c9d0-1234-ef01-567890123456")
)
```

---

## Validation Checklist

Before writing a KiCad file, verify:

### General Rules
- [ ] No comment syntax (;;, //, #, /* */)
- [ ] All UUIDs are valid 8-4-4-4-12 format
- [ ] All UUIDs are unique within the file
- [ ] No `center` in justify properties (use left, right, top, bottom, mirror, or omit)
- [ ] Layer names are properly quoted
- [ ] Layer names match valid KiCad layers
- [ ] Net names with special characters are quoted
- [ ] All string properties are properly escaped
- [ ] Coordinates are in millimeters
- [ ] Version number matches KiCad 7+ format

### PCB-Specific Rules
- [ ] Board outline uses `gr_line` segments on Edge.Cuts (NOT `gr_rect`)
- [ ] All `fp_rect` elements include `(fill none)` or `(fill solid)`
- [ ] All `fp_circle` elements include `(fill none)` or `(fill solid)`
- [ ] Graphical elements on Edge.Cuts form a closed shape

---

## Version History

- **2024-01**: Initial specification based on KiCad 7.x/8.x/9.x formats
- Generated by kicad-mcp-server validation module

// Draws the extension icons. Run from the project root: swift scripts/make-icons.swift
import AppKit

/// Sizes are fractions of the icon's width.
struct Glyph {
    let screen: NSRect
    let lineWidth: CGFloat
    let arrowTip: CGFloat
    let arrowBase: CGFloat
    let arrowHalfHeight: CGFloat
}

/// Sits on the blue square, shown in Safari's settings.
let appGlyph = Glyph(screen: NSRect(x: 0.12, y: 0.34, width: 0.76, height: 0.32),
                     lineWidth: 0.05, arrowTip: 0.29, arrowBase: 0.14, arrowHalfHeight: 0.09)
/// Fills the whole icon, because toolbar icons are tiny.
let toolbarGlyph = Glyph(screen: NSRect(x: 0.05, y: 0.21, width: 0.9, height: 0.58),
                         lineWidth: 0.08, arrowTip: 0.34, arrowBase: 0.12, arrowHalfHeight: 0.15)

func draw(_ glyph: Glyph, color: NSColor, size: CGFloat) {
    color.set()
    let rect = NSRect(x: glyph.screen.minX * size, y: glyph.screen.minY * size,
                      width: glyph.screen.width * size, height: glyph.screen.height * size)
    let screen = NSBezierPath(roundedRect: rect, xRadius: size * 0.07, yRadius: size * 0.07)
    screen.lineWidth = glyph.lineWidth * size
    screen.stroke()
    for direction in [CGFloat(-1), 1] {
        let arrow = NSBezierPath()
        arrow.move(to: NSPoint(x: size * (0.5 + direction * glyph.arrowTip), y: size * 0.5))
        arrow.line(to: NSPoint(x: size * (0.5 + direction * glyph.arrowBase), y: size * (0.5 + glyph.arrowHalfHeight)))
        arrow.line(to: NSPoint(x: size * (0.5 + direction * glyph.arrowBase), y: size * (0.5 - glyph.arrowHalfHeight)))
        arrow.close()
        arrow.fill()
    }
}

func writeIcon(named name: String, size: Int, drawing: (CGFloat) -> Void) throws {
    guard let rep = NSBitmapImageRep(
        bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8,
        samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
        colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0
    ) else { fatalError("Could not create a \(size)px bitmap") }
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    drawing(CGFloat(size))
    guard let png = rep.representation(using: .png, properties: [:]) else { fatalError("Could not encode \(name)") }
    try png.write(to: URL(fileURLWithPath: "extension/icons/\(name)-\(size).png"))
}

for size in [48, 96, 128, 256, 512] {
    try writeIcon(named: "icon", size: size) { side in
        NSColor(red: 0.04, green: 0.4, blue: 0.85, alpha: 1).setFill()
        NSBezierPath(roundedRect: NSRect(x: 0, y: 0, width: side, height: side),
                     xRadius: side * 0.22, yRadius: side * 0.22).fill()
        draw(appGlyph, color: .white, size: side)
    }
}

// Plain black on transparent: Safari recolours it for light and dark mode, and tints it with
// the accent colour while the extension is active on a page. That tint cannot be turned off here.
for size in [16, 32, 48, 96] {
    try writeIcon(named: "toolbar", size: size) { side in
        draw(toolbarGlyph, color: .black, size: side)
    }
}

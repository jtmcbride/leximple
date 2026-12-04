// Composes App Store slides (1320x2868, 6.9" iPhone) and a wide header banner from raw simulator
// screenshots. Usage: swift compose.swift <rawDir> <outDir> <iconPath>
import AppKit

let args = CommandLine.arguments
let rawDir = args[1], outDir = args[2], iconPath = args[3]

func color(_ hex: UInt32, _ a: CGFloat = 1) -> NSColor {
  NSColor(srgbRed: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255,
          blue: CGFloat(hex & 0xFF) / 255, alpha: a)
}
let blue = color(0x245BD6), deep = color(0x163A8C), cream = color(0xF7F7F2), ink = color(0x202A36)

func canvas(_ w: Int, _ h: Int, _ draw: (CGContext) -> Void) -> NSBitmapImageRep {
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: w, pixelsHigh: h, bitsPerSample: 8,
                             samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
                             bytesPerRow: 0, bitsPerPixel: 0)!
  rep.size = NSSize(width: w, height: h)
  NSGraphicsContext.saveGraphicsState()
  let ctx = NSGraphicsContext(bitmapImageRep: rep)!
  NSGraphicsContext.current = ctx
  draw(ctx.cgContext)
  NSGraphicsContext.restoreGraphicsState()
  return rep
}

func save(_ rep: NSBitmapImageRep, _ name: String) {
  // App Store rejects alpha in screenshots: flatten to opaque RGB.
  let flat = canvas(rep.pixelsWide, rep.pixelsHigh) { _ in
    NSColor.white.setFill(); NSRect(x: 0, y: 0, width: rep.pixelsWide, height: rep.pixelsHigh).fill()
    rep.draw(in: NSRect(x: 0, y: 0, width: rep.pixelsWide, height: rep.pixelsHigh))
  }
  let jpg = flat.representation(using: .jpeg, properties: [.compressionFactor: 0.92])!
  try! jpg.write(to: URL(fileURLWithPath: "\(outDir)/\(name).jpg"))
}

func gradient(_ rect: NSRect, _ top: NSColor, _ bottom: NSColor) {
  NSGradient(starting: bottom, ending: top)!.draw(in: rect, angle: 90)
}

/// Draws text centered horizontally in `rect`, top-aligned. Returns the height used.
@discardableResult
func text(_ s: String, in rect: NSRect, size: CGFloat, weight: NSFont.Weight, color c: NSColor,
          align: NSTextAlignment = .center, lineHeight: CGFloat = 1.05) -> CGFloat {
  let p = NSMutableParagraphStyle()
  p.alignment = align
  p.lineHeightMultiple = lineHeight
  let font = NSFont.systemFont(ofSize: size, weight: weight)
  let rounded = font.fontDescriptor.withDesign(.rounded).flatMap { NSFont(descriptor: $0, size: size) } ?? font
  let attr = NSAttributedString(string: s, attributes: [.font: rounded, .foregroundColor: c, .paragraphStyle: p,
                                                       .kern: -size * 0.01])
  let bounds = attr.boundingRect(with: NSSize(width: rect.width, height: 10_000),
                                 options: [.usesLineFragmentOrigin, .usesFontLeading])
  attr.draw(with: NSRect(x: rect.minX, y: rect.maxY - bounds.height, width: rect.width, height: bounds.height),
            options: [.usesLineFragmentOrigin, .usesFontLeading])
  return bounds.height
}

/// A phone: the screenshot clipped to rounded corners inside a dark bezel, with a soft shadow.
func phone(_ shot: NSImage, in r: NSRect, _ ctx: CGContext) {
  let bezel = r.width * 0.035
  let outer = NSBezierPath(roundedRect: r, xRadius: r.width * 0.15, yRadius: r.width * 0.15)
  ctx.saveGState()
  let shadow = NSShadow()
  shadow.shadowColor = NSColor.black.withAlphaComponent(0.35)
  shadow.shadowBlurRadius = r.width * 0.06
  shadow.shadowOffset = NSSize(width: 0, height: -r.width * 0.02)
  shadow.set()
  color(0x0E1116).setFill()
  outer.fill()
  ctx.restoreGState()
  let screen = r.insetBy(dx: bezel, dy: bezel)
  let inner = NSBezierPath(roundedRect: screen, xRadius: screen.width * 0.125, yRadius: screen.width * 0.125)
  ctx.saveGState()
  inner.addClip()
  shot.draw(in: screen)
  ctx.restoreGState()
}

func load(_ name: String) -> NSImage { NSImage(contentsOfFile: "\(rawDir)/\(name).png")! }

// Slides: raw screenshot name, headline, subhead.
let slides: [(String, String, String)] = [
  ("home", "Build a vocabulary\nthat sticks", "Daily goals, streaks and progress you can see"),
  ("review", "Review at the\nperfect moment", "FSRS, the scheduler behind Anki"),
  ("learn", "Learn new words\nin context", "Sentences where you know every word but one"),
  ("read", "Read real Spanish\nfrom day one", "Tap any word for its meaning, then add it"),
  ("chat", "Practice with\nan AI tutor", "Conversations built from the words you know"),
  ("progress", "Watch your\nprogress grow", "Streaks, retention and weekly stats"),
]

let W = 1320, H = 2868
for (i, (name, title, sub)) in slides.enumerated() {
  guard FileManager.default.fileExists(atPath: "\(rawDir)/\(name).png") else { continue }
  let shot = load(name)
  let rep = canvas(W, H) { ctx in
    let full = NSRect(x: 0, y: 0, width: W, height: H)
    if i % 2 == 0 { gradient(full, blue, deep) } else { gradient(full, color(0x2D67E8), blue) }
    let margin: CGFloat = 90
    var y = CGFloat(H) - 210
    let th = text(title, in: NSRect(x: margin, y: 0, width: CGFloat(W) - 2 * margin, height: y),
                  size: 118, weight: .heavy, color: .white)
    y -= th + 36
    let sh = text(sub, in: NSRect(x: margin + 40, y: 0, width: CGFloat(W) - 2 * margin - 80, height: y),
                  size: 52, weight: .medium, color: NSColor.white.withAlphaComponent(0.82), lineHeight: 1.15)
    y -= sh + 110
    // The whole phone fits between the caption and the bottom edge, so nothing on screen is cropped.
    let aspect = shot.size.height / shot.size.width + 0.07
    let pw = min(1060, (y - 90) / aspect)
    let ph = pw * aspect
    phone(shot, in: NSRect(x: (CGFloat(W) - pw) / 2, y: y - ph, width: pw, height: ph), ctx)
  }
  save(rep, String(format: "%02d-%@", i + 1, name))
}

// Header banner: wide hero with the app icon, name and three phones.
let BW = 3000, BH = 1200
let banner = canvas(BW, BH) { ctx in
  let full = NSRect(x: 0, y: 0, width: BW, height: BH)
  gradient(full, blue, deep)
  // Soft highlight behind the phones.
  let glow = NSGradient(colors: [NSColor.white.withAlphaComponent(0.16), NSColor.white.withAlphaComponent(0)])!
  glow.draw(in: full, relativeCenterPosition: NSPoint(x: 0.45, y: -0.3))

  if let icon = NSImage(contentsOfFile: iconPath) {
    let r = NSRect(x: 160, y: 730, width: 190, height: 190)
    ctx.saveGState()
    NSBezierPath(roundedRect: r, xRadius: 44, yRadius: 44).addClip()
    icon.draw(in: r)
    ctx.restoreGState()
  }
  text("Leximple", in: NSRect(x: 390, y: 0, width: 1100, height: 905), size: 150, weight: .heavy, color: .white,
       align: .left)
  text("Learn the words that matter.\nRemember them for good.", in: NSRect(x: 160, y: 0, width: 1350, height: 650),
       size: 74, weight: .bold, color: .white, align: .left, lineHeight: 1.1)
  text("Spaced repetition · Reading · AI tutor", in: NSRect(x: 160, y: 0, width: 1350, height: 400), size: 46,
       weight: .medium, color: NSColor.white.withAlphaComponent(0.78), align: .left)

  let names = ["review", "home", "read"]
  let pw: CGFloat = 560
  // Side phones first so the center one overlaps them.
  for j in [0, 2, 1] {
    let n = names[j]
    guard FileManager.default.fileExists(atPath: "\(rawDir)/\(n).png") else { continue }
    let shot = load(n)
    let ph = pw * shot.size.height / shot.size.width + pw * 0.07
    let center = j == 1
    let x: CGFloat = 1560 + CGFloat(j) * 420
    let y: CGFloat = center ? -ph * 0.3 : -ph * 0.42
    phone(shot, in: NSRect(x: x, y: y, width: pw, height: ph), ctx)
  }
}
save(banner, "00-header-banner")
print("done")

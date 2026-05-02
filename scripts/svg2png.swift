#!/usr/bin/env swift
import AppKit

let args = CommandLine.arguments
guard args.count == 4, let size = Int(args[2]) else {
    print("Usage: svg2png.swift <input.svg> <size> <output.png>")
    exit(1)
}

let url = URL(fileURLWithPath: args[1])
guard let src = NSImage(contentsOf: url) else { fatalError("Failed to load \(args[1])") }

let bmp = NSBitmapImageRep(
    bitmapDataPlanes: nil,
    pixelsWide: size,
    pixelsHigh: size,
    bitsPerSample: 8,
    samplesPerPixel: 4,
    hasAlpha: true,
    isPlanar: false,
    colorSpaceName: .deviceRGB,
    bytesPerRow: 0,
    bitsPerPixel: 0
)!
bmp.size = NSSize(width: size, height: size)

NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bmp)
NSGraphicsContext.current?.imageInterpolation = .high
src.draw(in: NSRect(origin: .zero, size: NSSize(width: size, height: size)))
NSGraphicsContext.restoreGraphicsState()

guard let png = bmp.representation(using: .png, properties: [:]) else { fatalError("PNG export failed") }
try! png.write(to: URL(fileURLWithPath: args[3]))
print("Wrote \(args[3])")

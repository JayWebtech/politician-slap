// Removes the background from a photo using macOS's built-in subject lifting (Vision).
// Usage: swift tools/cutout.swift <input image> <output.png>
import Foundation
import Vision
import CoreImage
import ImageIO
import UniformTypeIdentifiers

let args = CommandLine.arguments
guard args.count == 3 else { print("usage: cutout <in> <out.png>"); exit(2) }
let input = URL(fileURLWithPath: args[1]), output = URL(fileURLWithPath: args[2])

guard let src = CGImageSourceCreateWithURL(input as CFURL, nil),
      let cg = CGImageSourceCreateImageAtIndex(src, 0, nil) else { print("cannot read \(args[1])"); exit(1) }

let request = VNGenerateForegroundInstanceMaskRequest()
let handler = VNImageRequestHandler(cgImage: cg)
do { try handler.perform([request]) } catch { print("vision failed: \(error)"); exit(1) }
guard let obs = request.results?.first else { print("no subject found in \(args[1])"); exit(3) }

// keep only the largest subject (the president), drop small extras like flags or mics
var keep = obs.allInstances
if keep.count > 1 {
    var best = keep.first!, bestArea = -1.0
    for i in keep {
        guard let m = try? obs.generateScaledMaskForImage(forInstances: IndexSet(integer: i), from: handler) else { continue }
        let ci = CIImage(cvPixelBuffer: m)
        let area = ci.applyingFilter("CIAreaAverage", parameters: [kCIInputExtentKey: CIVector(cgRect: ci.extent)])
        var px = [Float](repeating: 0, count: 4)
        CIContext().render(area, toBitmap: &px, rowBytes: 16, bounds: CGRect(x: 0, y: 0, width: 1, height: 1), format: .RGBAf, colorSpace: nil)
        if Double(px[0]) > bestArea { bestArea = Double(px[0]); best = i }
    }
    keep = IndexSet(integer: best)
}

do {
    let buf = try obs.generateMaskedImage(ofInstances: keep, from: handler, croppedToInstancesExtent: true)
    let ci = CIImage(cvPixelBuffer: buf)
    let ctx = CIContext()
    guard let out = ctx.createCGImage(ci, from: ci.extent),
          let dest = CGImageDestinationCreateWithURL(output as CFURL, UTType.png.identifier as CFString, 1, nil) else { exit(1) }
    CGImageDestinationAddImage(dest, out, nil)
    CGImageDestinationFinalize(dest)
} catch { print("mask failed: \(error)"); exit(1) }

import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:image/image.dart' as img;
import 'package:tesseract_ocr/ocr_engine_config.dart';
import 'package:tesseract_ocr/tesseract_ocr.dart';

import 'ocr_provider.dart';

/// Arguments passed to the isolate preprocessing function.
class _PreprocessArgs {
  const _PreprocessArgs({
    required this.inputPath,
    required this.outputPath,
    required this.targetMaxDimension,
  });

  final String inputPath;
  final String outputPath;
  final int targetMaxDimension;
}

/// Top-level isolate worker: decodes, resizes, grayscales, enhances contrast,
/// and binarizes a receipt image to improve Tesseract (`ben+eng`) accuracy
/// without blocking the UI thread.
Future<String> _preprocessImageIsolate(_PreprocessArgs args) async {
  final bytes = await File(args.inputPath).readAsBytes();
  final decoded = img.decodeImage(bytes);
  if (decoded == null) {
    return args.inputPath;
  }

  // Normalize orientation from EXIF if present.
  var working = img.bakeOrientation(decoded);

  // Resize to a sensible receipt resolution (max 1600px on longest side;
  // upscale tiny crops to at least 1000px for crisp glyph edges).
  final longest = working.width > working.height ? working.width : working.height;
  if (longest > args.targetMaxDimension) {
    if (working.width >= working.height) {
      working = img.copyResize(working, width: args.targetMaxDimension);
    } else {
      working = img.copyResize(working, height: args.targetMaxDimension);
    }
  } else if (longest < 1000) {
    final scale = 1000 / longest;
    working = img.copyResize(
      working,
      width: (working.width * scale).round(),
      height: (working.height * scale).round(),
      interpolation: img.Interpolation.cubic,
    );
  }

  // Convert to grayscale and boost contrast for thermal/ink receipts.
  working = img.grayscale(working);
  working = img.contrast(working, contrast: 135);

  // Adaptive-style global luminance threshold (Otsu-like midpoint fallback)
  // to suppress paper background noise while keeping Bengali matra strokes.
  int sum = 0;
  final totalPixels = working.width * working.height;
  for (final pixel in working) {
    sum += pixel.r.toInt();
  }
  final mean = totalPixels > 0 ? (sum / totalPixels) : 128.0;
  final threshold = (mean * 0.85).clamp(70.0, 200.0);

  for (final pixel in working) {
    final v = pixel.r.toDouble() < threshold ? 0 : 255;
    pixel
      ..r = v
      ..g = v
      ..b = v;
  }

  final outBytes = img.encodePng(working);
  await File(args.outputPath).writeAsBytes(outBytes, flush: true);
  return args.outputPath;
}

/// On-device OCR provider backed by Tesseract (`ben+eng`) with isolate-based
/// image preprocessing and receipt-tuned Page Segmentation Mode (PSM 6).
class TesseractOcrProvider implements OcrProvider {
  const TesseractOcrProvider({
    this.language = 'ben+eng',
    this.targetMaxDimension = 1600,
  });

  final String language;
  final int targetMaxDimension;

  @override
  Future<OcrResult> recognize(OcrRequest request) async {
    final tempPreprocessedPath = '${request.image.path}_tess.png';
    String ocrInputPath = request.image.path;

    try {
      ocrInputPath = await compute(
        _preprocessImageIsolate,
        _PreprocessArgs(
          inputPath: request.image.path,
          outputPath: tempPreprocessedPath,
          targetMaxDimension: targetMaxDimension,
        ),
      );

      final config = OCRConfig(
        language: language,
        engine: OCREngine.tesseract,
        options: {
          // PSM 6 (single uniform block of text) works best for receipts.
          TesseractConfig.pageSegMode: PageSegmentationMode.singleBlock,
          TesseractConfig.preserveInterwordSpaces: '1',
        },
      );

      final rawText = await TesseractOcr.extractText(
        ocrInputPath,
        config: config,
      );

      final lines = rawText
          .split(RegExp(r'\r?\n'))
          .map((l) => l.trim())
          .where((l) => l.isNotEmpty)
          .toList();

      return OcrResult(
        fullText: rawText.trim(),
        lines: lines,
        avgConfidence: null,
        engine: 'tesseract_$language',
      );
    } finally {
      // Always clean up preprocessed temporary image.
      final preprocessedFile = File(tempPreprocessedPath);
      if (await preprocessedFile.exists()) {
        await preprocessedFile.delete().catchError((_) => preprocessedFile);
      }
    }
  }
}

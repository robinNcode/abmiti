import 'dart:io';

/// Language hint passed from the web layer when requesting a bill scan.
enum OcrLanguageHint {
  auto,
  en,
  bn;

  /// Parses a string hint from the JS bridge, defaulting to [auto].
  static OcrLanguageHint fromWire(String? value) {
    switch (value) {
      case 'en':
        return OcrLanguageHint.en;
      case 'bn':
        return OcrLanguageHint.bn;
      default:
        return OcrLanguageHint.auto;
    }
  }
}

/// Input to an [OcrProvider].
class OcrRequest {
  const OcrRequest({
    required this.image,
    this.hint = OcrLanguageHint.auto,
  });

  /// Temporary image file on disk. Caller owns lifecycle and deletion.
  final File image;

  /// Optional language hint from the user or UI.
  final OcrLanguageHint hint;
}

/// Output produced by an [OcrProvider].
class OcrResult {
  const OcrResult({
    required this.fullText,
    required this.lines,
    required this.engine,
    this.avgConfidence,
  });

  /// Full recognized text.
  final String fullText;

  /// Individual non-empty lines in reading order.
  final List<String> lines;

  /// Average recognition confidence in `[0.0, 1.0]` when available.
  final double? avgConfidence;

  /// Engine identifier (e.g., `'mlkit_latin'`, `'tesseract_ben_eng'`).
  final String engine;
}

/// Interface for on-device (or future server-side) OCR providers.
///
/// Extension point: to add a future server-side OCR provider (e.g. Cloud Vision),
/// implement [OcrProvider] and inject it into [FallbackOcrProvider] or
/// [BillScanController] without modifying callers.
abstract class OcrProvider {
  Future<OcrResult> recognize(OcrRequest request);
}

/// Configurable thresholds used by [shouldFallback] to decide when ML Kit Latin
/// output is insufficient and Tesseract (`ben+eng`) should run.
class OcrFallbackConfig {
  const OcrFallbackConfig({
    this.minConfidence = 0.55,
    this.minRecognizableWords = 3,
    this.minTotalChars = 12,
  });

  /// Minimum average confidence required to accept ML Kit output without fallback.
  final double minConfidence;

  /// Minimum number of recognizable alphanumeric/Bengali words.
  final int minRecognizableWords;

  /// Minimum total non-whitespace characters.
  final int minTotalChars;
}

/// Pure function deciding whether to fall back from the primary (ML Kit Latin)
/// engine to the secondary (Tesseract `ben+eng`) engine.
///
/// Triggers fallback when:
/// 1. [hint] is explicitly [OcrLanguageHint.bn] (ML Kit v2 does not support Bengali).
/// 2. [result.fullText] is empty or shorter than [config.minTotalChars].
/// 3. [result.avgConfidence] is reported and below [config.minConfidence].
/// 4. The text looks like garbage: fewer than [config.minRecognizableWords]
///    recognizable words (length >= 2) AND no plausible amount candidates.
bool shouldFallback(
  OcrResult result, {
  OcrLanguageHint hint = OcrLanguageHint.auto,
  OcrFallbackConfig config = const OcrFallbackConfig(),
}) {
  if (hint == OcrLanguageHint.bn) {
    return true;
  }

  final trimmed = result.fullText.trim();
  if (trimmed.isEmpty) {
    return true;
  }

  final nonWsLength = trimmed.replaceAll(RegExp(r'\s+'), '').length;
  if (nonWsLength < config.minTotalChars) {
    return true;
  }

  if (result.avgConfidence != null &&
      result.avgConfidence! < config.minConfidence) {
    return true;
  }

  // Count recognizable words (>= 2 letter/digit chars, Latin or Bengali).
  final wordMatches =
      RegExp(r'[A-Za-z0-9\u0980-\u09FF]{2,}').allMatches(trimmed).length;
  // Plausible amount candidate (e.g. 120, 1,250.00, ৳500, ১২৫০).
  final hasAmountCandidate =
      RegExp(r'(?:\d[\d,]*\.?\d*|[\u09E6-\u09EF]+)').hasMatch(trimmed);

  if (wordMatches < config.minRecognizableWords && !hasAmountCandidate) {
    return true;
  }

  return false;
}

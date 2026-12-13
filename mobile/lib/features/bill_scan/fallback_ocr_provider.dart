import 'ocr_provider.dart';

/// Composite [OcrProvider] that runs the fast Latin engine (ML Kit) first
/// and falls back to the bilingual engine (Tesseract `ben+eng`) when
/// [shouldFallback] indicates Bengali, empty, low-confidence, or noisy output.
class FallbackOcrProvider implements OcrProvider {
  const FallbackOcrProvider({
    required this.primary,
    required this.fallback,
    this.config = const OcrFallbackConfig(),
  });

  final OcrProvider primary;
  final OcrProvider fallback;
  final OcrFallbackConfig config;

  @override
  Future<OcrResult> recognize(OcrRequest request) async {
    if (request.hint == OcrLanguageHint.bn) {
      return fallback.recognize(request);
    }

    final primaryResult = await primary.recognize(request);
    if (!shouldFallback(primaryResult, hint: request.hint, config: config)) {
      return primaryResult;
    }

    final fallbackResult = await fallback.recognize(request);
    // If fallback also came up empty but primary had something, return primary.
    if (fallbackResult.fullText.trim().isEmpty &&
        primaryResult.fullText.trim().isNotEmpty) {
      return primaryResult;
    }
    return fallbackResult;
  }
}

import 'package:google_mlkit_text_recognition/google_mlkit_text_recognition.dart';

import 'ocr_provider.dart';

/// On-device OCR provider backed by Google ML Kit Text Recognition (Latin).
///
/// Fast (~200-500ms) for English/Latin receipts. Does not support Bengali
/// script; pair with [FallbackOcrProvider] and [TesseractOcrProvider].
class MlKitLatinOcrProvider implements OcrProvider {
  MlKitLatinOcrProvider({TextRecognizer? recognizer})
      : _recognizer = recognizer ??
            TextRecognizer(script: TextRecognitionScript.latin);

  final TextRecognizer _recognizer;

  @override
  Future<OcrResult> recognize(OcrRequest request) async {
    final inputImage = InputImage.fromFilePath(request.image.path);
    final recognized = await _recognizer.processImage(inputImage);

    final lines = <String>[];
    double confidenceSum = 0.0;
    int confidenceCount = 0;

    for (final block in recognized.blocks) {
      for (final line in block.lines) {
        final text = line.text.trim();
        if (text.isNotEmpty) {
          lines.add(text);
        }
        if (line.confidence != null) {
          confidenceSum += line.confidence!;
          confidenceCount += 1;
        }
      }
    }

    final avgConfidence =
        confidenceCount > 0 ? confidenceSum / confidenceCount : null;

    return OcrResult(
      fullText: recognized.text.trim(),
      lines: lines,
      avgConfidence: avgConfidence,
      engine: 'mlkit_latin',
    );
  }

  /// Releases native ML Kit resources when no longer needed.
  Future<void> dispose() => _recognizer.close();
}

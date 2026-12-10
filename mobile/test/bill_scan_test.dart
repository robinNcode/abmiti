import 'dart:convert';
import 'dart:io';

import 'package:abmiti/features/bill_scan/bill_scan_controller.dart';
import 'package:abmiti/features/bill_scan/fallback_ocr_provider.dart';
import 'package:abmiti/features/bill_scan/ocr_provider.dart';
import 'package:flutter_test/flutter_test.dart';

class _StubOcrProvider implements OcrProvider {
  _StubOcrProvider(this.result);

  final OcrResult result;
  int callCount = 0;

  @override
  Future<OcrResult> recognize(OcrRequest request) async {
    callCount += 1;
    return result;
  }
}

void main() {
  group('shouldFallback', () {
    test('returns true when language hint is bn', () {
      const result = OcrResult(
        fullText: 'DESCO Bill Total Tk 1250.00',
        lines: ['DESCO Bill Total Tk 1250.00'],
        avgConfidence: 0.95,
        engine: 'mlkit_latin',
      );
      expect(
        shouldFallback(result, hint: OcrLanguageHint.bn),
        isTrue,
      );
    });

    test('returns true when text is empty or too short', () {
      const emptyResult = OcrResult(
        fullText: '   ',
        lines: [],
        avgConfidence: 0.9,
        engine: 'mlkit_latin',
      );
      expect(shouldFallback(emptyResult), isTrue);

      const shortResult = OcrResult(
        fullText: 'Tk 50',
        lines: ['Tk 50'],
        avgConfidence: 0.9,
        engine: 'mlkit_latin',
      );
      expect(shouldFallback(shortResult), isTrue);
    });

    test('returns true when confidence is below threshold', () {
      const lowConf = OcrResult(
        fullText: 'Grand Total 1250.00 BDT',
        lines: ['Grand Total 1250.00 BDT'],
        avgConfidence: 0.40,
        engine: 'mlkit_latin',
      );
      expect(shouldFallback(lowConf), isTrue);
    });

    test('returns true for garbage text without words or amounts', () {
      const garbage = OcrResult(
        fullText: '--- === *** ### @@@ !!!',
        lines: ['--- === *** ### @@@ !!!'],
        avgConfidence: 0.85,
        engine: 'mlkit_latin',
      );
      expect(shouldFallback(garbage), isTrue);
    });

    test('returns false for clean English receipt', () {
      const clean = OcrResult(
        fullText: 'Shwapno Super Shop\nGrand Total: 1,250.00',
        lines: ['Shwapno Super Shop', 'Grand Total: 1,250.00'],
        avgConfidence: 0.88,
        engine: 'mlkit_latin',
      );
      expect(shouldFallback(clean), isFalse);
    });
  });

  group('FallbackOcrProvider', () {
    final dummyFile = File('/tmp/nonexistent_receipt.jpg');

    test('skips ML Kit when hint is bn', () async {
      final primary = _StubOcrProvider(
        const OcrResult(
          fullText: 'Primary text should be skipped',
          lines: ['Primary text should be skipped'],
          avgConfidence: 0.9,
          engine: 'mlkit_latin',
        ),
      );
      final fallback = _StubOcrProvider(
        const OcrResult(
          fullText: 'মোট টাকা ১২৫০',
          lines: ['মোট টাকা ১২৫০'],
          engine: 'tesseract_ben+eng',
        ),
      );

      final composite = FallbackOcrProvider(primary: primary, fallback: fallback);
      final result = await composite.recognize(
        OcrRequest(image: dummyFile, hint: OcrLanguageHint.bn),
      );

      expect(primary.callCount, 0);
      expect(fallback.callCount, 1);
      expect(result.engine, 'tesseract_ben+eng');
    });

    test('uses ML Kit alone when output is clean', () async {
      final primary = _StubOcrProvider(
        const OcrResult(
          fullText: 'Agora Superstore\nTotal Payable: Tk 840.00',
          lines: ['Agora Superstore', 'Total Payable: Tk 840.00'],
          avgConfidence: 0.92,
          engine: 'mlkit_latin',
        ),
      );
      final fallback = _StubOcrProvider(
        const OcrResult(fullText: '', lines: [], engine: 'tesseract_ben+eng'),
      );

      final composite = FallbackOcrProvider(primary: primary, fallback: fallback);
      final result = await composite.recognize(
        OcrRequest(image: dummyFile, hint: OcrLanguageHint.auto),
      );

      expect(primary.callCount, 1);
      expect(fallback.callCount, 0);
      expect(result.engine, 'mlkit_latin');
    });

    test('falls back to Tesseract when ML Kit returns garbage', () async {
      final primary = _StubOcrProvider(
        const OcrResult(
          fullText: '... --- ### ... ---',
          lines: ['... --- ### ... ---'],
          avgConfidence: 0.30,
          engine: 'mlkit_latin',
        ),
      );
      final fallback = _StubOcrProvider(
        const OcrResult(
          fullText: 'মোট বিল ৫৫০ টাকা',
          lines: ['মোট বিল ৫৫০ টাকা'],
          engine: 'tesseract_ben+eng',
        ),
      );

      final composite = FallbackOcrProvider(primary: primary, fallback: fallback);
      final result = await composite.recognize(
        OcrRequest(image: dummyFile, hint: OcrLanguageHint.auto),
      );

      expect(primary.callCount, 1);
      expect(fallback.callCount, 1);
      expect(result.engine, 'tesseract_ben+eng');
    });
  });

  group('BillScanBridgePayload', () {
    test('safely JSON-encodes quotes, newlines, and Bengali text', () {
      const ocr = OcrResult(
        fullText: 'He said "Pay"\nমোট: ৳১,২৫০/-',
        lines: ['He said "Pay"', 'মোট: ৳১,২৫০/-'],
        avgConfidence: 0.82,
        engine: 'tesseract_ben+eng',
      );
      final payload = BillScanBridgePayload.success(ocr);
      final js = payload.toDispatchJavaScript();

      expect(js, startsWith('window.dispatchEvent(new CustomEvent("abmiti:ocr-result", { detail: '));
      expect(js, endsWith(' }));'));

      // Extract the JSON literal and verify it round-trips cleanly.
      const prefix = 'window.dispatchEvent(new CustomEvent("abmiti:ocr-result", { detail: ';
      const suffix = ' }));';
      final jsonPart = js.substring(prefix.length, js.length - suffix.length);
      final decoded = jsonDecode(jsonPart) as Map<String, dynamic>;

      expect(decoded['ok'], isTrue);
      expect(decoded['fullText'], 'He said "Pay"\nমোট: ৳১,২৫০/-');
      expect(decoded['lines'], ['He said "Pay"', 'মোট: ৳১,২৫০/-']);
      expect(decoded['engine'], 'tesseract_ben+eng');
    });

    test('encodes failure payloads accurately', () {
      final payload = BillScanBridgePayload.failure('permission_denied');
      expect(payload.toJson(), {'ok': false, 'error': 'permission_denied'});
    });
  });
}

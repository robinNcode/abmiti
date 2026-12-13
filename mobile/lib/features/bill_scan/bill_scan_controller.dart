import 'dart:convert';
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';

import 'ocr_provider.dart';

/// Image source requested by the web layer.
enum BillScanSource {
  camera,
  gallery;

  static BillScanSource fromWire(String? value) {
    return value == 'gallery' ? BillScanSource.gallery : BillScanSource.camera;
  }
}

/// Typed bridge response sent back to the WebView via `abmiti:ocr-result`.
class BillScanBridgePayload {
  const BillScanBridgePayload._({
    required this.ok,
    this.fullText,
    this.lines,
    this.avgConfidence,
    this.engine,
    this.error,
  });

  factory BillScanBridgePayload.success(OcrResult result) {
    return BillScanBridgePayload._(
      ok: true,
      fullText: result.fullText,
      lines: result.lines,
      avgConfidence: result.avgConfidence,
      engine: result.engine,
    );
  }

  factory BillScanBridgePayload.failure(String error) {
    assert(
      error == 'cancelled' ||
          error == 'permission_denied' ||
          error == 'no_text' ||
          error == 'failed',
    );
    return BillScanBridgePayload._(ok: false, error: error);
  }

  final bool ok;
  final String? fullText;
  final List<String>? lines;
  final double? avgConfidence;
  final String? engine;
  final String? error;

  Map<String, dynamic> toJson() {
    if (ok) {
      return <String, dynamic>{
        'ok': true,
        'fullText': fullText ?? '',
        'lines': lines ?? const <String>[],
        'avgConfidence': avgConfidence,
        'engine': engine ?? '',
      };
    }
    return <String, dynamic>{
      'ok': false,
      'error': error ?? 'failed',
    };
  }

  /// Encodes a safe JS snippet that dispatches `abmiti:ocr-result` using
  /// `jsonEncode` as a JSON literal (never raw string concatenation).
  String toDispatchJavaScript() {
    final encodedDetail = jsonEncode(toJson());
    return 'window.dispatchEvent(new CustomEvent("abmiti:ocr-result", { detail: $encodedDetail }));';
  }
}

/// Orchestrates image capture/picking, on-device OCR, and temporary file cleanup.
///
/// Never makes network calls, never logs OCR text, and never decides
/// subscription entitlement (the web layer gates before invoking the bridge).
class BillScanController {
  BillScanController({
    required OcrProvider ocrProvider,
    ImagePicker? imagePicker,
  })  : _ocrProvider = ocrProvider,
        _imagePicker = imagePicker ?? ImagePicker();

  final OcrProvider _ocrProvider;
  final ImagePicker _imagePicker;
  bool _isScanning = false;

  /// Whether a scan is currently in progress (prevents duplicate concurrent scans).
  bool get isScanning => _isScanning;

  Future<BillScanBridgePayload> scan({
    required BillScanSource source,
    required OcrLanguageHint hint,
  }) async {
    if (_isScanning) {
      return BillScanBridgePayload.failure('failed');
    }

    _isScanning = true;
    File? tempImageFile;

    try {
      final XFile? picked = await _imagePicker.pickImage(
        source: source == BillScanSource.camera
            ? ImageSource.camera
            : ImageSource.gallery,
        imageQuality: 90,
      );

      if (picked == null) {
        return BillScanBridgePayload.failure('cancelled');
      }

      tempImageFile = File(picked.path);
      final result = await _ocrProvider.recognize(
        OcrRequest(image: tempImageFile, hint: hint),
      );

      if (result.fullText.trim().isEmpty && result.lines.isEmpty) {
        return BillScanBridgePayload.failure('no_text');
      }

      return BillScanBridgePayload.success(result);
    } on PlatformException catch (e) {
      final code = e.code.toLowerCase();
      if (code.contains('camera_access_denied') ||
          code.contains('photo_access_denied') ||
          code.contains('permission')) {
        return BillScanBridgePayload.failure('permission_denied');
      }
      return BillScanBridgePayload.failure('failed');
    } catch (_) {
      return BillScanBridgePayload.failure('failed');
    } finally {
      _isScanning = false;
      if (tempImageFile != null && await tempImageFile.exists()) {
        await tempImageFile.delete().catchError((_) => tempImageFile!);
      }
    }
  }
}

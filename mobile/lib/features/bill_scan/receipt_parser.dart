/// Confidence level of an extracted receipt field.
enum ConfidenceLevel { high, medium, low }

/// An extracted field value with its confidence level.
class ParsedField<T> {
  const ParsedField(this.value, this.confidence);
  final T value;
  final ConfidenceLevel confidence;
}

/// Optional numeric breakdown extracted from a receipt.
class ReceiptBreakdown {
  const ReceiptBreakdown({
    this.subtotal,
    this.discount,
    this.vat,
  });

  final double? subtotal;
  final double? discount;
  final double? vat;
}

/// Parsed receipt result produced from OCR lines or pasted bill text.
class ParsedReceipt {
  const ParsedReceipt({
    this.amount,
    this.date,
    this.merchant,
    this.categoryId,
    this.paymentSource,
    this.breakdown = const ReceiptBreakdown(),
    this.note = '',
    this.rawText = '',
  });

  final ParsedField<double>? amount;
  final ParsedField<DateTime>? date;
  final ParsedField<String>? merchant;
  final ParsedField<String>? categoryId;
  final ParsedField<String>? paymentSource;
  final ReceiptBreakdown breakdown;
  final String note;
  final String rawText;

  bool get hasAnyField =>
      amount != null ||
      date != null ||
      merchant != null ||
      categoryId != null ||
      paymentSource != null;
}

/// Pure, offline receipt text parser supporting English and Bengali receipts.
class ReceiptParser {
  static const _bnDigits = '০১২৩৪৫৬৭৮৯';

  static String normalize(String raw) {
    final cleaned = raw.replaceAll(RegExp(r'[\u200B-\u200D\uFEFF]'), '');
    final buf = StringBuffer();
    for (var i = 0; i < cleaned.length; i++) {
      final ch = cleaned[i];
      final idx = _bnDigits.indexOf(ch);
      buf.write(idx >= 0 ? idx.toString() : ch);
    }
    return buf.toString();
  }

  static ParsedReceipt parse(
    List<String> rawLines,
    List<Map<String, dynamic>> categories,
  ) {
    final lines = rawLines
        .map((l) => normalize(l).trim())
        .where((l) => l.isNotEmpty)
        .toList();
    final rawText = lines.join('\n');
    if (lines.isEmpty) {
      return const ParsedReceipt();
    }

    final amount = _extractAmount(lines);
    final date = _extractDate(lines);
    final merchant = _extractMerchant(lines);
    final paymentSource = _extractPaymentSource(rawText);
    final breakdown = _extractBreakdown(lines);
    final categoryId = _matchCategory(rawText, merchant?.value, categories);

    final noteParts = <String>[];
    if (merchant != null) noteParts.add(merchant.value);
    if (breakdown.discount != null && breakdown.discount! > 0) {
      noteParts.add('Discount: ৳${breakdown.discount!.toStringAsFixed(0)}');
    }

    return ParsedReceipt(
      amount: amount,
      date: date,
      merchant: merchant,
      categoryId: categoryId,
      paymentSource: paymentSource,
      breakdown: breakdown,
      note: noteParts.join(' — '),
      rawText: rawText,
    );
  }

  static ParsedField<double>? _extractAmount(List<String> lines) {
    final strongTotal = RegExp(
      r'\b(grand\s*total|net\s*total|net\s*payable|total\s*payable|amount\s*due|total\s*amount|total|bill\s*amount|payable)\b|সর্বমোট|মোট\s*বিল|মোট',
      caseSensitive: false,
    );
    final penalty = RegExp(
      r'\b(sub\s*total|subtotal|vat|tax|gst|discount|savings|change|cash\s*received|tendered|paid|qty|item|items)\b|উপমোট|ভ্যাট|ছাড়',
      caseSensitive: false,
    );
    final numRegex = RegExp(
      r'(?:৳|tk\.?|bdt|taka)?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?',
      caseSensitive: false,
    );

    double? bestValue;
    var bestScore = -9999;

    for (var i = 0; i < lines.length; i++) {
      final line = lines[i];
      final lower = line.toLowerCase();
      final isStrong = strongTotal.hasMatch(lower);
      final isPenalized = penalty.hasMatch(lower) && !isStrong;
      final hasCurrency =
          RegExp(r'৳|tk\.?|bdt|taka', caseSensitive: false).hasMatch(lower);

      for (final match in numRegex.allMatches(line)) {
        final intPart = match.group(1)!.replaceAll(',', '');
        final decPart = match.group(2);
        final val = double.tryParse(decPart != null ? '$intPart.$decPart' : intPart);
        if (val == null || val <= 0 || val > 10000000) continue;
        // Skip likely phone numbers or years without currency/total keywords
        if (!hasCurrency && !isStrong && val >= 1900 && val <= 2100 && decPart == null) {
          continue;
        }
        if (intPart.length >= 9 && !hasCurrency) continue;

        var score = 0;
        if (isStrong) score += 100;
        if (hasCurrency) score += 35;
        if (decPart != null) score += 15;
        if (isPenalized) score -= 60;
        // Totals usually appear in the lower half of a receipt
        if (i >= (lines.length * 0.45).floor()) score += 15;

        if (score > bestScore || (score == bestScore && (bestValue == null || val > bestValue))) {
          bestScore = score;
          bestValue = val;
        }
      }
    }

    if (bestValue == null) return null;
    final conf = bestScore >= 100
        ? ConfidenceLevel.high
        : bestScore >= 40
            ? ConfidenceLevel.medium
            : ConfidenceLevel.low;
    return ParsedField(bestValue, conf);
  }

  static ParsedField<DateTime>? _extractDate(List<String> lines) {
    final isoRegex = RegExp(r'\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b');
    final dmyRegex = RegExp(r'\b(\d{1,2})[-/.](\d{1,2})[-/.](20\d{2}|\d{2})\b');

    for (final line in lines) {
      final iso = isoRegex.firstMatch(line);
      if (iso != null) {
        final y = int.parse(iso.group(1)!);
        final m = int.parse(iso.group(2)!);
        final d = int.parse(iso.group(3)!);
        final dt = _safeDate(y, m, d);
        if (dt != null) return ParsedField(dt, ConfidenceLevel.high);
      }

      final dmy = dmyRegex.firstMatch(line);
      if (dmy != null) {
        final d = int.parse(dmy.group(1)!);
        final m = int.parse(dmy.group(2)!);
        var y = int.parse(dmy.group(3)!);
        if (y < 100) y += 2000;
        final dt = _safeDate(y, m, d);
        if (dt != null) return ParsedField(dt, ConfidenceLevel.medium);
      }
    }
    return null;
  }

  static DateTime? _safeDate(int year, int month, int day) {
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    if (year < 2015 || year > DateTime.now().year + 2) return null;
    final dt = DateTime(year, month, day);
    if (dt.month != month || dt.day != day) return null;
    return dt;
  }

  static ParsedField<String>? _extractMerchant(List<String> lines) {
    const knownMerchants = <String, String>{
      'shwapno': 'Shwapno',
      'agora': 'Agora',
      'meena bazar': 'Meena Bazar',
      'unimart': 'Unimart',
      'aarong': 'Aarong',
      'chaldal': 'Chaldal',
      'foodpanda': 'Foodpanda',
      'pathao': 'Pathao',
      'uber': 'Uber',
      'star kabab': 'Star Kabab',
      "sultan's dine": "Sultan's Dine",
      'kacchi bhai': 'Kacchi Bhai',
      'lazz pharma': 'Lazz Pharma',
      'daraz': 'Daraz',
      'desco': 'DESCO',
      'dpdc': 'DPDC',
      'wasa': 'WASA',
      'titas': 'Titas Gas',
    };

    final joinedLower = lines.join(' ').toLowerCase();
    for (final entry in knownMerchants.entries) {
      if (joinedLower.contains(entry.key)) {
        return ParsedField(entry.value, ConfidenceLevel.high);
      }
    }

    final noise = RegExp(
      r'^(invoice|receipt|bill|cash\s*memo|date|time|tel|phone|mob|bin|vat|tin|www\.|http)',
      caseSensitive: false,
    );
    for (final line in lines.take(5)) {
      if (line.length < 3 || line.length > 48) continue;
      if (noise.hasMatch(line)) continue;
      if (RegExp(r'^[\d\W]+$').hasMatch(line)) continue;
      return ParsedField(line, ConfidenceLevel.medium);
    }
    return null;
  }

  static ParsedField<String>? _extractPaymentSource(String text) {
    final lower = text.toLowerCase();
    if (lower.contains('bkash') || lower.contains('বিকাশ')) {
      return const ParsedField('bkash', ConfidenceLevel.high);
    }
    if (lower.contains('nagad') || lower.contains('নগদ')) {
      return const ParsedField('nagad', ConfidenceLevel.high);
    }
    if (lower.contains('rocket') || lower.contains('রকেট')) {
      return const ParsedField('rocket', ConfidenceLevel.high);
    }
    if (RegExp(r'\b(visa|mastercard|amex|card|pos)\b').hasMatch(lower)) {
      return const ParsedField('card', ConfidenceLevel.medium);
    }
    if (RegExp(r'\b(bank|eft|npsb|beftn)\b').hasMatch(lower)) {
      return const ParsedField('bank', ConfidenceLevel.medium);
    }
    if (RegExp(r'\b(cash)\b|নগদ টাকা').hasMatch(lower)) {
      return const ParsedField('cash', ConfidenceLevel.medium);
    }
    return null;
  }

  static ReceiptBreakdown _extractBreakdown(List<String> lines) {
    double? subtotal;
    double? discount;
    double? vat;

    final numRegex = RegExp(r'(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?');

    double? firstNum(String line) {
      final m = numRegex.firstMatch(line);
      if (m == null) return null;
      final intPart = m.group(1)!.replaceAll(',', '');
      final decPart = m.group(2);
      return double.tryParse(decPart != null ? '$intPart.$decPart' : intPart);
    }

    for (final line in lines) {
      final lower = line.toLowerCase();
      if (subtotal == null &&
          RegExp(r'\bsub\s*total\b|\bsubtotal\b|উপমোট').hasMatch(lower)) {
        subtotal = firstNum(line);
      } else if (discount == null &&
          RegExp(r'\bdiscount\b|ছাড়').hasMatch(lower)) {
        discount = firstNum(line);
      } else if (vat == null &&
          RegExp(r'\b(vat|tax|gst)\b|ভ্যাট').hasMatch(lower)) {
        vat = firstNum(line);
      }
    }

    return ReceiptBreakdown(subtotal: subtotal, discount: discount, vat: vat);
  }

  static ParsedField<String>? _matchCategory(
    String rawText,
    String? merchant,
    List<Map<String, dynamic>> categories,
  ) {
    if (categories.isEmpty) return null;
    final haystack = '${merchant ?? ''} $rawText'.toLowerCase();

    for (final cat in categories) {
      final id = cat['_id']?.toString();
      final name = cat['name']?.toString().trim().toLowerCase() ?? '';
      if (id == null || name.isEmpty) continue;
      if (haystack.contains(name)) {
        return ParsedField(id, ConfidenceLevel.high);
      }
    }

    const synonyms = <String, List<String>>{
      'grocery': ['shwapno', 'agora', 'meena', 'unimart', 'chaldal', 'supermarket', 'grocery', 'বাজার'],
      'food': ['restaurant', 'cafe', 'kabab', 'kacchi', 'dine', 'foodpanda', 'coffee', 'খাবার'],
      'transport': ['uber', 'pathao', 'cng', 'bus', 'train', 'ticket', 'fuel', 'petrol', 'ভাড়া'],
      'health': ['pharma', 'pharmacy', 'hospital', 'clinic', 'medicine', 'doctor', 'ওষুধ'],
      'utility': ['desco', 'dpdc', 'wasa', 'titas', 'electricity', 'gas', 'water', 'internet', 'বিল'],
      'shopping': ['aarong', 'daraz', 'fashion', 'clothing', 'store', 'শপিং'],
    };

    for (final entry in synonyms.entries) {
      final matchedKeyword = entry.value.any((kw) => haystack.contains(kw));
      if (!matchedKeyword) continue;
      for (final cat in categories) {
        final id = cat['_id']?.toString();
        final name = cat['name']?.toString().toLowerCase() ?? '';
        if (id != null &&
            (name.contains(entry.key) ||
                entry.value.any((kw) => name.contains(kw)))) {
          return ParsedField(id, ConfidenceLevel.medium);
        }
      }
    }
    return null;
  }
}

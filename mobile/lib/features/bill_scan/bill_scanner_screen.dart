import 'package:flutter/material.dart';

import '../../core/constants/app_colors.dart';
import '../../core/localization/app_locale.dart';
import '../../shared/data/api_client.dart';
import '../../shared/data/finance_repository.dart';
import 'bill_scan_controller.dart';
import 'fallback_ocr_provider.dart';
import 'mlkit_latin_ocr_provider.dart';
import 'ocr_provider.dart';
import 'receipt_parser.dart';
import 'tesseract_ocr_provider.dart';

/// Dedicated native Bill Scanner screen for capturing or pasting receipts,
/// extracting expense fields on-device, and saving to the ledger.
class BillScannerScreen extends StatefulWidget {
  const BillScannerScreen({
    super.key,
    required this.financeRepo,
    this.onEntryCreated,
  });

  final FinanceRepository financeRepo;
  final VoidCallback? onEntryCreated;

  @override
  State<BillScannerScreen> createState() => _BillScannerScreenState();
}

class _BillScannerScreenState extends State<BillScannerScreen> {
  static const _paymentSources = <String>[
    'cash',
    'bank',
    'bkash',
    'nagad',
    'card',
    'other',
  ];

  late final MlKitLatinOcrProvider _mlKitProvider;
  late final BillScanController _scanController;

  final _amountController = TextEditingController();
  final _noteController = TextEditingController();
  final _pasteController = TextEditingController();

  OcrLanguageHint _langHint = OcrLanguageHint.auto;
  bool _scanning = false;
  bool _saving = false;
  bool _showPaste = false;
  bool _showRawText = false;

  DateTime _date = DateTime.now();
  String _source = 'cash';
  String? _selectedCategoryId;
  String? _selectedAccountId;

  List<Map<String, dynamic>> _categories = [];
  List<Map<String, dynamic>> _accounts = [];
  ParsedReceipt? _parsed;

  @override
  void initState() {
    super.initState();
    _mlKitProvider = MlKitLatinOcrProvider();
    _scanController = BillScanController(
      ocrProvider: FallbackOcrProvider(
        primary: _mlKitProvider,
        fallback: const TesseractOcrProvider(),
      ),
    );
    _loadMetadata();
  }

  @override
  void dispose() {
    _mlKitProvider.dispose();
    _amountController.dispose();
    _noteController.dispose();
    _pasteController.dispose();
    super.dispose();
  }

  Future<void> _loadMetadata() async {
    try {
      final results = await Future.wait([
        widget.financeRepo.fetchCategories(type: 'expense'),
        widget.financeRepo.fetchAccounts(),
      ]);
      if (!mounted) return;
      final cats = results[0];
      final accs = results[1];
      setState(() {
        _categories = cats;
        _accounts = accs;
        if (_selectedCategoryId == null && cats.isNotEmpty) {
          _selectedCategoryId = cats.first['_id']?.toString();
        }
      });
    } catch (_) {
      // Non-fatal; user can still fill amount/note and retry.
    }
  }

  Future<void> _startScan(BillScanSource source) async {
    if (_scanning) return;
    final loc = context.appLocale;
    setState(() => _scanning = true);

    try {
      final payload = await _scanController.scan(
        source: source,
        hint: _langHint,
      );
      if (!mounted) return;

      if (!payload.ok) {
        if (payload.error != 'cancelled') {
          final msg = switch (payload.error) {
            'permission_denied' => loc.tr('scan_permission_denied'),
            'no_text' => loc.tr('scan_no_text'),
            _ => loc.tr('scan_failed'),
          };
          _showSnack(msg);
        }
        return;
      }

      final lines = payload.lines ?? const <String>[];
      _applyParsedLines(lines);
    } finally {
      if (mounted) setState(() => _scanning = false);
    }
  }

  void _parsePastedText() {
    final loc = context.appLocale;
    final lines = _pasteController.text
        .split(RegExp(r'\r?\n'))
        .map((l) => l.trim())
        .where((l) => l.isNotEmpty)
        .toList();
    if (lines.isEmpty) {
      _showSnack(loc.tr('paste_bill_empty'));
      return;
    }
    _applyParsedLines(lines);
    setState(() => _showPaste = false);
  }

  void _applyParsedLines(List<String> lines) {
    final loc = context.appLocale;
    final parsed = ReceiptParser.parse(lines, _categories);

    if (!parsed.hasAnyField) {
      setState(() => _parsed = parsed);
      _showSnack(loc.tr('scan_nothing_parsed'));
      return;
    }

    setState(() {
      _parsed = parsed;
      _showRawText = false;
      if (parsed.amount != null) {
        _amountController.text = parsed.amount!.value.toStringAsFixed(
          parsed.amount!.value == parsed.amount!.value.roundToDouble() ? 0 : 2,
        );
      }
      if (parsed.date != null) {
        _date = parsed.date!.value;
      }
      if (parsed.categoryId != null) {
        _selectedCategoryId = parsed.categoryId!.value;
      }
      if (parsed.paymentSource != null &&
          _paymentSources.contains(parsed.paymentSource!.value)) {
        _source = parsed.paymentSource!.value;
      }
      if (parsed.note.isNotEmpty) {
        _noteController.text = parsed.note;
      }
    });
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _date,
      firstDate: DateTime(2015, 1, 1),
      lastDate: DateTime(DateTime.now().year + 5, 12, 31),
    );
    if (picked != null && mounted) {
      setState(() => _date = picked);
    }
  }

  Future<void> _saveExpense() async {
    final loc = context.appLocale;
    final amount = double.tryParse(_amountController.text.trim());
    if (amount == null || amount <= 0) {
      _showSnack(loc.tr('amount_invalid'));
      return;
    }
    if (_selectedCategoryId == null && _categories.isNotEmpty) {
      _selectedCategoryId = _categories.first['_id']?.toString();
    }
    if (_selectedCategoryId == null) {
      _showSnack(loc.tr('category_required'));
      return;
    }

    setState(() => _saving = true);
    try {
      await widget.financeRepo.createEntry({
        'type': 'expense',
        'amount': amount,
        'categoryId': _selectedCategoryId,
        'source': _source,
        'date': _date.toIso8601String(),
        'note': _noteController.text.trim(),
        if (_selectedAccountId != null) 'accountId': _selectedAccountId,
      });

      if (!mounted) return;
      _showSnack(loc.tr('expense_saved'));
      widget.onEntryCreated?.call();
      _resetForm();
    } catch (e) {
      if (mounted) _showSnack(ApiClient.messageFrom(e));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  void _resetForm() {
    setState(() {
      _parsed = null;
      _showRawText = false;
      _amountController.clear();
      _noteController.clear();
      _pasteController.clear();
      _date = DateTime.now();
      _source = 'cash';
    });
  }

  void _showSnack(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(message)),
    );
  }

  String _formatDate(DateTime dt) => '${dt.day}/${dt.month}/${dt.year}';

  @override
  Widget build(BuildContext context) {
    final loc = context.appLocale;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final cardColor = isDark ? AppColors.darkElevated : Colors.white;
    final borderColor = isDark ? AppColors.darkBorder : AppColors.paperMist2;

    return Scaffold(
      appBar: AppBar(
        title: Text(
          loc.tr('bill_scanner_title'),
          style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 20),
        ),
        actions: [
          if (_parsed != null || _amountController.text.isNotEmpty)
            IconButton(
              icon: const Icon(Icons.refresh_rounded),
              tooltip: loc.tr('scan_another'),
              onPressed: _resetForm,
            ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 28),
        children: [
          // ── Scan Source Card ───────────────────────────────────────
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: cardColor,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: borderColor),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  loc.tr('bill_scanner_subtitle'),
                  style: TextStyle(
                    fontSize: 12,
                    color: isDark ? AppColors.darkMuted : AppColors.inkLight,
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Text(
                      loc.tr('scan_language'),
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const Spacer(),
                    SegmentedButton<OcrLanguageHint>(
                      showSelectedIcon: false,
                      style: SegmentedButton.styleFrom(
                        visualDensity: VisualDensity.compact,
                        textStyle: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      segments: [
                        ButtonSegment(
                          value: OcrLanguageHint.auto,
                          label: Text(loc.tr('scan_lang_auto')),
                        ),
                        ButtonSegment(
                          value: OcrLanguageHint.en,
                          label: Text(loc.tr('scan_lang_en')),
                        ),
                        ButtonSegment(
                          value: OcrLanguageHint.bn,
                          label: Text(loc.tr('scan_lang_bn')),
                        ),
                      ],
                      selected: {_langHint},
                      onSelectionChanged: (s) =>
                          setState(() => _langHint = s.first),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    Expanded(
                      child: FilledButton.icon(
                        onPressed: _scanning
                            ? null
                            : () => _startScan(BillScanSource.camera),
                        icon: _scanning
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : const Icon(Icons.camera_alt_rounded, size: 18),
                        label: Text(
                          _scanning
                              ? loc.tr('scanning_receipt')
                              : loc.tr('scan_camera'),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: _scanning
                            ? null
                            : () => _startScan(BillScanSource.gallery),
                        icon: const Icon(Icons.photo_library_rounded, size: 18),
                        label: Text(loc.tr('scan_gallery')),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Center(
                  child: TextButton.icon(
                    onPressed: () => setState(() => _showPaste = !_showPaste),
                    icon: Icon(
                      _showPaste
                          ? Icons.expand_less_rounded
                          : Icons.text_snippet_outlined,
                      size: 16,
                    ),
                    label: Text(loc.tr('paste_bill_text')),
                  ),
                ),
                if (_showPaste) ...[
                  const SizedBox(height: 6),
                  TextField(
                    controller: _pasteController,
                    maxLines: 4,
                    decoration: InputDecoration(
                      hintText: loc.tr('paste_bill_hint'),
                      border: const OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 8),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton.tonalIcon(
                      onPressed: _parsePastedText,
                      icon: const Icon(Icons.auto_fix_high_rounded, size: 18),
                      label: Text(loc.tr('parse_bill_text')),
                    ),
                  ),
                ],
              ],
            ),
          ),

          // ── Parsed Receipt Banner ──────────────────────────────────
          if (_parsed != null) ...[
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: AppColors.mustard.withAlpha(30),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: AppColors.mustard.withAlpha(110)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(Icons.verified_outlined,
                          size: 16, color: AppColors.terra),
                      const SizedBox(width: 6),
                      Expanded(
                        child: Text(
                          loc.tr('review_before_saving'),
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                      if (_parsed!.rawText.isNotEmpty)
                        TextButton(
                          onPressed: () =>
                              setState(() => _showRawText = !_showRawText),
                          child: Text(
                            _showRawText
                                ? loc.tr('hide_raw_text')
                                : loc.tr('view_raw_text'),
                          ),
                        ),
                    ],
                  ),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    children: [
                      if (_parsed!.merchant != null)
                        _MetaChip(label: _parsed!.merchant!.value),
                      if (_parsed!.breakdown.subtotal != null)
                        _MetaChip(
                          label:
                              'Subtotal: ৳${_parsed!.breakdown.subtotal!.toStringAsFixed(0)}',
                        ),
                      if (_parsed!.breakdown.discount != null &&
                          _parsed!.breakdown.discount! > 0)
                        _MetaChip(
                          label:
                              'Discount: -৳${_parsed!.breakdown.discount!.toStringAsFixed(0)}',
                        ),
                      if (_parsed!.breakdown.vat != null &&
                          _parsed!.breakdown.vat! > 0)
                        _MetaChip(
                          label:
                              'VAT: ৳${_parsed!.breakdown.vat!.toStringAsFixed(0)}',
                        ),
                    ],
                  ),
                  if (_showRawText && _parsed!.rawText.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: isDark ? AppColors.darkSurface : Colors.white,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(
                        _parsed!.rawText,
                        style: const TextStyle(
                          fontSize: 11,
                          fontFamily: 'monospace',
                        ),
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],

          // ── Expense Form Card ──────────────────────────────────────
          const SizedBox(height: 14),
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: cardColor,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: borderColor),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                TextField(
                  controller: _amountController,
                  keyboardType:
                      const TextInputType.numberWithOptions(decimal: true),
                  decoration: InputDecoration(
                    labelText: '${loc.tr('amount')} (৳)',
                    prefixText: '৳ ',
                  ),
                ),
                const SizedBox(height: 14),
                if (_categories.isNotEmpty)
                  DropdownButtonFormField<String>(
                    initialValue: _categories.any(
                            (c) => c['_id']?.toString() == _selectedCategoryId)
                        ? _selectedCategoryId
                        : _categories.first['_id']?.toString(),
                    decoration: InputDecoration(labelText: loc.tr('category')),
                    items: _categories
                        .map(
                          (c) => DropdownMenuItem<String>(
                            value: c['_id']?.toString(),
                            child: Text(c['name']?.toString() ?? 'Category'),
                          ),
                        )
                        .toList(),
                    onChanged: (val) =>
                        setState(() => _selectedCategoryId = val),
                  ),
                const SizedBox(height: 14),
                InkWell(
                  onTap: _pickDate,
                  borderRadius: BorderRadius.circular(12),
                  child: InputDecorator(
                    decoration: InputDecoration(
                      labelText: loc.tr('date'),
                      suffixIcon:
                          const Icon(Icons.calendar_today_rounded, size: 18),
                    ),
                    child: Text(_formatDate(_date)),
                  ),
                ),
                const SizedBox(height: 14),
                DropdownButtonFormField<String>(
                  initialValue: _source,
                  decoration:
                      InputDecoration(labelText: loc.tr('payment_source')),
                  items: _paymentSources
                      .map(
                        (s) => DropdownMenuItem<String>(
                          value: s,
                          child: Text(s.toUpperCase()),
                        ),
                      )
                      .toList(),
                  onChanged: (val) {
                    if (val != null) setState(() => _source = val);
                  },
                ),
                if (_accounts.isNotEmpty) ...[
                  const SizedBox(height: 14),
                  DropdownButtonFormField<String?>(
                    initialValue: _selectedAccountId,
                    decoration:
                        InputDecoration(labelText: loc.tr('account_optional')),
                    items: [
                      DropdownMenuItem<String?>(
                        value: null,
                        child: Text(loc.tr('no_account')),
                      ),
                      ..._accounts.map(
                        (a) => DropdownMenuItem<String?>(
                          value: a['_id']?.toString(),
                          child: Text(a['name']?.toString() ?? 'Account'),
                        ),
                      ),
                    ],
                    onChanged: (val) =>
                        setState(() => _selectedAccountId = val),
                  ),
                ],
                const SizedBox(height: 14),
                TextField(
                  controller: _noteController,
                  maxLines: 2,
                  decoration: InputDecoration(
                    labelText: loc.tr('note'),
                  ),
                ),
                const SizedBox(height: 18),
                FilledButton.icon(
                  onPressed: _saving ? null : _saveExpense,
                  icon: _saving
                      ? const SizedBox(
                          width: 16,
                          height: 16,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : const Icon(Icons.check_rounded, size: 18),
                  label: Text(loc.tr('save_expense')),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _MetaChip extends StatelessWidget {
  const _MetaChip({required this.label});
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: Colors.white.withAlpha(200),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        label,
        style: const TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w600,
          color: AppColors.ink,
        ),
      ),
    );
  }
}

import 'package:flutter/material.dart';

import '../../core/constants/app_colors.dart';
import '../../core/localization/app_locale.dart';
import '../../shared/data/finance_repository.dart';
import '../../shared/services/sms_suggestions_store.dart';
import '../../shared/widgets/empty_state.dart';
import 'sms_suggestion_tile.dart';

/// Dedicated screen listing every SMS-detected transaction grouped by date,
/// with an optional date-range filter.
///
/// Each item can be logged as a ledger entry or ignored, mirroring the
/// dashboard section but with the full retained history instead of today only.
class SmsEntryScreen extends StatefulWidget {
  const SmsEntryScreen({super.key, required this.financeRepo});

  final FinanceRepository financeRepo;

  @override
  State<SmsEntryScreen> createState() => _SmsEntryScreenState();
}

class _SmsEntryScreenState extends State<SmsEntryScreen> {
  final SmsSuggestionsStore _store = SmsSuggestionsStore.instance;
  DateTime? _startDate;
  DateTime? _endDate;

  bool get _hasDateRange => _startDate != null && _endDate != null;

  @override
  void initState() {
    super.initState();
    _store.refresh();
  }

  Future<void> _pickDateRange() async {
    final now = DateTime.now();
    final initialStart =
        _startDate ?? now.subtract(const Duration(days: 6));
    final initialEnd = _endDate ?? now;
    final range = await showDateRangePicker(
      context: context,
      firstDate: DateTime(2015),
      lastDate: DateTime(now.year + 5, 12, 31),
      initialDateRange: DateTimeRange(start: initialStart, end: initialEnd),
    );
    if (range == null || !mounted) return;
    setState(() {
      _startDate =
          DateTime(range.start.year, range.start.month, range.start.day);
      _endDate = DateTime(range.end.year, range.end.month, range.end.day);
    });
  }

  void _clearDateRange() {
    setState(() {
      _startDate = null;
      _endDate = null;
    });
  }

  String _formatDate(DateTime date) =>
      '${date.day}/${date.month}/${date.year}';

  Future<void> _ignoreAll(BuildContext context) async {
    final loc = context.appLocale;
    final messenger = ScaffoldMessenger.of(context);
    await _store.ignoreAll(startDate: _startDate, endDate: _endDate);
    messenger.showSnackBar(
      SnackBar(content: Text(loc.tr('sms_entry_ignored_all'))),
    );
  }

  String _dayLabel(AppLocale loc, DateTime day) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final diff = today.difference(day).inDays;
    if (diff == 0) return loc.tr('sms_entry_today');
    if (diff == 1) return loc.tr('sms_entry_yesterday');
    return '${day.day} ${loc.monthShort(day.month)} ${day.year}';
  }

  @override
  Widget build(BuildContext context) {
    final loc = context.appLocale;
    final isDark = Theme.of(context).brightness == Brightness.dark;

    return Scaffold(
      appBar: AppBar(
        title: Text(
          loc.tr('sms_entry_title'),
          style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 20),
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.date_range_rounded),
            tooltip: loc.tr('date_range'),
            onPressed: _pickDateRange,
          ),
          ListenableBuilder(
            listenable: _store,
            builder: (context, _) {
              final groups = _store.groupedByDay(
                startDate: _startDate,
                endDate: _endDate,
              );
              if (groups.isEmpty) return const SizedBox.shrink();
              return TextButton(
                onPressed: () => _ignoreAll(context),
                child: Text(loc.tr('sms_entry_ignore_all')),
              );
            },
          ),
        ],
      ),
      body: !_store.isSupported
          ? EmptyState(
              icon: Icons.phonelink_erase_rounded,
              title: loc.tr('sms_entry_unsupported'),
            )
          : Column(
              children: [
                // ── Date Range Filter Bar ────────────────────────────
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 4),
                  child: InkWell(
                    onTap: _pickDateRange,
                    borderRadius: BorderRadius.circular(14),
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 14, vertical: 10),
                      decoration: BoxDecoration(
                        color: isDark
                            ? AppColors.darkElevated
                            : AppColors.paperCard,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(
                          color: _hasDateRange
                              ? AppColors.terra.withAlpha(140)
                              : (isDark
                                  ? AppColors.darkBorder
                                  : AppColors.paperMist2),
                        ),
                      ),
                      child: Row(
                        children: [
                          Icon(
                            Icons.calendar_today_rounded,
                            size: 16,
                            color: _hasDateRange
                                ? AppColors.terra
                                : (isDark
                                    ? AppColors.darkMuted
                                    : AppColors.inkLight),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              _hasDateRange
                                  ? '${_formatDate(_startDate!)} — ${_formatDate(_endDate!)}'
                                  : loc.tr('sms_entry_all_dates'),
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: _hasDateRange
                                    ? FontWeight.w700
                                    : FontWeight.w500,
                                color: _hasDateRange
                                    ? (isDark ? Colors.white : AppColors.ink)
                                    : (isDark
                                        ? AppColors.darkMuted
                                        : AppColors.inkLight),
                              ),
                            ),
                          ),
                          if (_hasDateRange)
                            GestureDetector(
                              onTap: _clearDateRange,
                              child: Padding(
                                padding: const EdgeInsets.only(left: 8),
                                child: Icon(
                                  Icons.close_rounded,
                                  size: 18,
                                  color: isDark
                                      ? AppColors.darkMuted
                                      : AppColors.inkLight,
                                ),
                              ),
                            )
                          else
                            Text(
                              loc.tr('date_range'),
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: AppColors.terra,
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                ),

                // ── Grouped Suggestions List ─────────────────────────
                Expanded(
                  child: ListenableBuilder(
                    listenable: _store,
                    builder: (context, _) {
                      final groups = _store.groupedByDay(
                        startDate: _startDate,
                        endDate: _endDate,
                      );
                      if (groups.isEmpty) {
                        return EmptyState(
                          icon: Icons.sms_outlined,
                          title: _hasDateRange
                              ? loc.tr('sms_entry_empty_range_title')
                              : loc.tr('sms_entry_empty_title'),
                          subtitle: _hasDateRange
                              ? loc.tr('sms_entry_empty_range_hint')
                              : loc.tr('sms_entry_empty_hint'),
                        );
                      }

                      final days = groups.keys.toList()
                        ..sort((a, b) => b.compareTo(a));

                      return ListView(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 20, vertical: 12),
                        children: [
                          Text(
                            loc.tr('sms_entry_hint'),
                            style: TextStyle(
                              fontSize: 12,
                              color: isDark
                                  ? AppColors.darkMuted
                                  : AppColors.inkLight,
                            ),
                          ),
                          const SizedBox(height: 8),
                          for (final day in days) ...[
                            _DateHeader(label: _dayLabel(loc, day)),
                            ...groups[day]!.map(
                              (item) => SmsSuggestionTile(
                                item: item,
                                financeRepo: widget.financeRepo,
                                onEntryCreated: () {},
                              ),
                            ),
                          ],
                        ],
                      );
                    },
                  ),
                ),
              ],
            ),
    );
  }
}

class _DateHeader extends StatelessWidget {
  const _DateHeader({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Padding(
      padding: const EdgeInsets.only(top: 8, bottom: 10),
      child: Row(
        children: [
          Container(
            width: 6,
            height: 6,
            decoration: const BoxDecoration(
              color: AppColors.terra,
              shape: BoxShape.circle,
            ),
          ),
          const SizedBox(width: 8),
          Text(
            label,
            style: TextStyle(
              fontSize: 13,
              fontWeight: FontWeight.w800,
              letterSpacing: 0.2,
              color: isDark ? Colors.white70 : AppColors.ink,
            ),
          ),
          const SizedBox(width: 10),
          Expanded(
            child: Divider(
              color: isDark ? AppColors.darkBorder : AppColors.paperMist,
            ),
          ),
        ],
      ),
    );
  }
}

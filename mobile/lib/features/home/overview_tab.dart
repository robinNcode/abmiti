import 'package:flutter/material.dart';

import '../../core/constants/app_colors.dart';
import '../../core/constants/entry_types.dart';
import '../../core/localization/app_locale.dart';
import '../../shared/data/auth_repository.dart';
import '../../shared/data/finance_repository.dart';
import '../../shared/widgets/empty_state.dart';
import '../../shared/widgets/error_state.dart';
import '../../shared/widgets/glossy_card.dart';
import '../../shared/widgets/progress_ring.dart';
import '../../shared/widgets/section_header.dart';
import '../../shared/widgets/shimmer_loading.dart';
import '../../shared/widgets/stat_chip.dart';
import 'entry_form.dart';
import 'sms_suggestions_section.dart';
import '../bill_scan/bill_scanner_screen.dart';

/// Overview Dashboard Tab with glossy hero card, pastel stat chips,
/// budget utilization progress, and recent entries.
class OverviewTab extends StatefulWidget {
  const OverviewTab({
    super.key,
    required this.financeRepo,
    required this.auth,
    required this.onNavigateToLedger,
    required this.onNavigateToBudgets,
    this.onNavigateToPayables,
    this.onNavigateToReceivables,
  });

  final FinanceRepository financeRepo;
  final AuthRepository auth;
  final VoidCallback onNavigateToLedger;
  final VoidCallback onNavigateToBudgets;
  final VoidCallback? onNavigateToPayables;
  final VoidCallback? onNavigateToReceivables;

  @override
  State<OverviewTab> createState() => _OverviewTabState();
}

class _OverviewTabState extends State<OverviewTab> {
  bool _loading = true;
  String? _error;

  Map<String, dynamic> _summary = {};
  List<Map<String, dynamic>> _categories = [];
  List<Map<String, dynamic>> _recentEntries = [];
  Map<String, dynamic>? _budgetSummary;
  Map<String, dynamic>? _netPosition;
  List<Map<String, dynamic>> _quickExpenses = [];

  final DateTime _currentDate = DateTime.now();

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final month = _currentDate.month;
      final year = _currentDate.year;

      final summaryFuture = widget.financeRepo.fetchMonthlySummary(month, year);
      final categoriesFuture =
          widget.financeRepo.fetchCategoryBreakdown(month, year);
      final entriesFuture = widget.financeRepo.fetchEntries(
        limit: 5,
        month: month,
        year: year,
      );
      final budgetFuture = widget.financeRepo.fetchBudget(month, year);
      final netPosFuture = widget.financeRepo.fetchNetPosition();
      final quickExpensesFuture =
          widget.financeRepo.fetchQuickExpenses(month, year);

      final results = await Future.wait([
        summaryFuture,
        categoriesFuture,
        entriesFuture,
        budgetFuture,
        netPosFuture,
        quickExpensesFuture,
      ]);

      final budget = results[3] as Map<String, dynamic>?;
      Map<String, dynamic>? budgetSum;
      if (budget != null && budget['_id'] != null) {
        budgetSum = await widget.financeRepo
            .fetchBudgetSummary(budget['_id'].toString());
      }

      if (mounted) {
        setState(() {
          _summary = results[0] as Map<String, dynamic>;
          _categories = results[1] as List<Map<String, dynamic>>;
          final entriesRes = results[2] as Map<String, dynamic>;
          _recentEntries = entriesRes['data'] is List
              ? (entriesRes['data'] as List)
                  .map((e) => Map<String, dynamic>.from(e as Map))
                  .toList()
              : [];
          _budgetSummary = budgetSum;
          _netPosition = results[4] as Map<String, dynamic>?;
          _quickExpenses = results[5] as List<Map<String, dynamic>>;
          _loading = false;
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = context.appLocale.tr('dashboard_load_error');
          _loading = false;
        });
      }
    }
  }

  String _formatCurrency(num value) {
    return '৳${value.toStringAsFixed(0)}';
  }

  void _openQuickEntry(Map<String, dynamic> item) {
    EntryFormModal.show(
      context,
      financeRepo: widget.financeRepo,
      onEntryCreated: _loadData,
      initialBudgetLineId: item['budgetLineId']?.toString(),
      initialAmount:
          item['expectedAmount'] is num ? item['expectedAmount'] as num : null,
      initialNote: item['label']?.toString(),
      initialCategoryId: item['categoryId']?.toString(),
    );
  }

  @override
  Widget build(BuildContext context) {
    final loc = context.appLocale;
    if (_loading) {
      return const SingleChildScrollView(
        padding: EdgeInsets.all(20),
        child: ShimmerLoading(count: 4),
      );
    }

    if (_error != null) {
      return ErrorState(
        message: _error!,
        onRetry: _loadData,
      );
    }

    final income = (_summary['income'] as num?) ?? 0;
    final expense = (_summary['expense'] as num?) ?? 0;
    final savings = (_summary['savings'] as num?) ?? 0;
    final netBalance = income - expense;

    // Budget utilization
    final totalPlanned = (_budgetSummary?['totalPlanned'] as num?) ?? 0;
    final totalActual = (_budgetSummary?['totalActual'] as num?) ?? expense;
    final budgetPercent = totalPlanned > 0
        ? (totalActual / totalPlanned)
        : (income > 0 ? (expense / income) : 0.0);

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
        children: [
          // ── Net Position Card (Mirroring Web UI/UX) ───────────────
          if (_netPosition != null && _netPosition!.isNotEmpty) ...[
            Container(
              margin: const EdgeInsets.only(bottom: 16),
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                color: Theme.of(context).brightness == Brightness.dark
                    ? AppColors.darkElevated
                    : Colors.white,
                borderRadius: BorderRadius.circular(20),
                border: Border.all(
                  color: AppColors.mustard.withAlpha(
                      Theme.of(context).brightness == Brightness.dark
                          ? 80
                          : 120),
                  width: 1.2,
                ),
                boxShadow: [
                  BoxShadow(
                    color: AppColors.mustard.withAlpha(12),
                    blurRadius: 12,
                    offset: const Offset(0, 4),
                  ),
                ],
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        loc.tr('net_position'),
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          letterSpacing: 0.2,
                          color: Theme.of(context).brightness == Brightness.dark
                              ? Colors.white70
                              : AppColors.inkLight,
                        ),
                      ),
                      Tooltip(
                        message: 'Formula: Liquid + Receivables - Payables',
                        child: Container(
                          padding: const EdgeInsets.all(4),
                          decoration: BoxDecoration(
                            color:
                                Theme.of(context).brightness == Brightness.dark
                                    ? AppColors.darkSurface
                                    : AppColors.paperMist,
                            shape: BoxShape.circle,
                          ),
                          child: Icon(
                            Icons.info_outline_rounded,
                            size: 14,
                            color:
                                Theme.of(context).brightness == Brightness.dark
                                    ? Colors.white60
                                    : AppColors.inkLight,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    _formatCurrency(
                        (_netPosition!['netPosition'] as num?) ?? 0),
                    style: TextStyle(
                      fontSize: 28,
                      fontWeight: FontWeight.w900,
                      color: ((_netPosition!['netPosition'] as num?) ?? 0) >= 0
                          ? (Theme.of(context).brightness == Brightness.dark
                              ? Colors.white
                              : AppColors.ink)
                          : AppColors.terra,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Wrap(
                    spacing: 12,
                    runSpacing: 6,
                    children: [
                      Text(
                        '${loc.tr('liquid')}: ${_formatCurrency((_netPosition!['liquid'] as num?) ?? 0)}',
                        style: TextStyle(
                          fontSize: 11,
                          color: Theme.of(context).brightness == Brightness.dark
                              ? Colors.white60
                              : AppColors.inkLight,
                        ),
                      ),
                      InkWell(
                        onTap: widget.onNavigateToReceivables,
                        child: Text(
                          '${loc.tr('receivables')}: ${_formatCurrency((_netPosition!['receivableOpen'] as num?) ?? 0)}',
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: AppColors.sage,
                            decoration: TextDecoration.underline,
                          ),
                        ),
                      ),
                      InkWell(
                        onTap: widget.onNavigateToPayables,
                        child: Text(
                          '${loc.tr('payables')}: ${_formatCurrency((_netPosition!['payableOpen'] as num?) ?? 0)}',
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: AppColors.terra,
                            decoration: TextDecoration.underline,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
          // ── Professional Total Balance Dashboard Card ─────────────
          Builder(
            builder: (context) {
              final isDark = Theme.of(context).brightness == Brightness.dark;
              final primaryCardColor =
                  isDark ? AppColors.darkElevated : Colors.white;
              final borderStrokeColor =
                  isDark ? AppColors.darkBorder : AppColors.paperMist;

              return Container(
                decoration: BoxDecoration(
                  color: primaryCardColor,
                  borderRadius: BorderRadius.circular(24),
                  border: Border.all(color: borderStrokeColor, width: 1.0),
                  boxShadow: [
                    BoxShadow(
                      color: isDark
                          ? Colors.black.withAlpha(50)
                          : AppColors.ink.withAlpha(12),
                      blurRadius: 18,
                      offset: const Offset(0, 6),
                    ),
                  ],
                ),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(24),
                  child: Stack(
                    children: [
                      // Subtle brand corner accent glow
                      Positioned(
                        top: -40,
                        right: -40,
                        child: Container(
                          width: 140,
                          height: 140,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            gradient: RadialGradient(
                              colors: [
                                (isDark
                                        ? AppColors.terraLight
                                        : AppColors.terra)
                                    .withAlpha(isDark ? 30 : 20),
                                Colors.transparent,
                              ],
                            ),
                          ),
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.all(22),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            // Top Row: Label badge + Quick Add Entry action
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Row(
                                  children: [
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                          horizontal: 10, vertical: 5),
                                      decoration: BoxDecoration(
                                        color: isDark
                                            ? AppColors.darkSurface
                                            : AppColors.paperMist
                                                .withAlpha(150),
                                        borderRadius: BorderRadius.circular(10),
                                      ),
                                      child: Row(
                                        mainAxisSize: MainAxisSize.min,
                                        children: [
                                          Icon(
                                            Icons
                                                .account_balance_wallet_rounded,
                                            size: 14,
                                            color: isDark
                                                ? AppColors.terraLight
                                                : AppColors.terra,
                                          ),
                                          const SizedBox(width: 6),
                                          Text(
                                            loc.tr('total_balance'),
                                            style: TextStyle(
                                              color: isDark
                                                  ? Colors.white.withAlpha(220)
                                                  : AppColors.inkLight,
                                              fontSize: 12,
                                              fontWeight: FontWeight.w700,
                                              letterSpacing: 0.2,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ],
                                ),
                                Material(
                                  color: Colors.transparent,
                                  child: InkWell(
                                    borderRadius: BorderRadius.circular(12),
                                    onTap: () {
                                      EntryFormModal.show(
                                        context,
                                        financeRepo: widget.financeRepo,
                                        onEntryCreated: _loadData,
                                      );
                                    },
                                    child: Container(
                                      padding: const EdgeInsets.symmetric(
                                          horizontal: 12, vertical: 7),
                                      decoration: BoxDecoration(
                                        color: isDark
                                            ? AppColors.terra.withAlpha(50)
                                            : AppColors.terra.withAlpha(25),
                                        borderRadius: BorderRadius.circular(12),
                                        border: Border.all(
                                          color: AppColors.terra.withAlpha(70),
                                          width: 1,
                                        ),
                                      ),
                                      child: Row(
                                        mainAxisSize: MainAxisSize.min,
                                        children: [
                                          const Icon(
                                            Icons.add_rounded,
                                            size: 16,
                                            color: AppColors.terra,
                                          ),
                                          const SizedBox(width: 4),
                                          Text(
                                            loc.tr('add_entry'),
                                            style: const TextStyle(
                                              color: AppColors.terra,
                                              fontSize: 12,
                                              fontWeight: FontWeight.w700,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 16),

                            // Balance amount hero display
                            FittedBox(
                              fit: BoxFit.scaleDown,
                              alignment: Alignment.centerLeft,
                              child: Text(
                                _formatCurrency(netBalance),
                                style: TextStyle(
                                  color: isDark ? Colors.white : AppColors.ink,
                                  fontSize: 36,
                                  fontWeight: FontWeight.w900,
                                  letterSpacing: -0.8,
                                  height: 1.1,
                                ),
                              ),
                            ),
                            const SizedBox(height: 20),

                            // Supporting metrics row: Income & Expense in clean container
                            Container(
                              padding: const EdgeInsets.symmetric(
                                  horizontal: 16, vertical: 12),
                              decoration: BoxDecoration(
                                color: isDark
                                    ? AppColors.darkSurface
                                    : AppColors.paper,
                                borderRadius: BorderRadius.circular(16),
                                border: Border.all(
                                  color: isDark
                                      ? AppColors.darkBorder
                                      : AppColors.paperMist,
                                  width: 0.8,
                                ),
                              ),
                              child: Row(
                                children: [
                                  Expanded(
                                    child: _FinancialMetricItem(
                                      label: loc.tr('income'),
                                      amount: _formatCurrency(income),
                                      icon: Icons.arrow_downward_rounded,
                                      accentColor: AppColors.success,
                                      isDark: isDark,
                                    ),
                                  ),
                                  Container(
                                    height: 32,
                                    width: 1,
                                    color: isDark
                                        ? AppColors.darkBorder
                                        : AppColors.paperMist,
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: _FinancialMetricItem(
                                      label: loc.tr('expenses'),
                                      amount: _formatCurrency(expense),
                                      icon: Icons.arrow_upward_rounded,
                                      accentColor: AppColors.danger,
                                      isDark: isDark,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
          const SizedBox(height: 16),

          // ── Quick Bill Scanner Action ──────────────────────────────
          SizedBox(
            width: double.infinity,
            child: OutlinedButton.icon(
              onPressed: () => Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (_) => BillScannerScreen(
                    financeRepo: widget.financeRepo,
                    onEntryCreated: _loadData,
                  ),
                ),
              ),
              style: OutlinedButton.styleFrom(
                padding: const EdgeInsets.symmetric(vertical: 12),
                side: BorderSide(color: AppColors.terra.withAlpha(90)),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                ),
              ),
              icon: const Icon(Icons.document_scanner_outlined,
                  size: 18, color: AppColors.terra),
              label: Text(
                loc.tr('scan_bill'),
                style: const TextStyle(
                  fontWeight: FontWeight.w700,
                  color: AppColors.terra,
                ),
              ),
            ),
          ),
          const SizedBox(height: 14),

          // ── SMS Transaction Suggestions ────────────────────────────
          SmsSuggestionsSection(
            financeRepo: widget.financeRepo,
            onEntryCreated: _loadData,
          ),

          // ── Pastel Quick Metric Chips ──────────────────────────────
          Row(
            children: [
              Expanded(
                child: StatChip(
                  label: loc.tr('savings'),
                  amount: _formatCurrency(savings),
                  icon: Icons.payments_outlined,
                  color: AppColors.sage,
                  backgroundColor: AppColors.pastelIce.withAlpha(140),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: StatChip(
                  label: loc.tr('expense_ratio'),
                  amount: income > 0
                      ? '${((expense / income) * 100).toStringAsFixed(0)}%'
                      : '0%',
                  icon: Icons.pie_chart_outline_rounded,
                  color: AppColors.terra,
                  backgroundColor: AppColors.pastelPeach.withAlpha(140),
                ),
              ),
            ],
          ),
          const SizedBox(height: 22),

          // ── Budget Utilization Ring Card ───────────────────────────
          GlossyCard(
            onTap: widget.onNavigateToBudgets,
            child: Row(
              children: [
                ProgressRing(
                  percentage: budgetPercent.toDouble(),
                  size: 92,
                  strokeWidth: 8,
                ),
                const SizedBox(width: 18),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Text(
                            loc.tr('monthly_budget'),
                            style: Theme.of(context)
                                .textTheme
                                .titleMedium
                                ?.copyWith(fontWeight: FontWeight.w800),
                          ),
                          const Spacer(),
                          const Icon(Icons.arrow_forward_ios_rounded,
                              size: 14, color: AppColors.terra),
                        ],
                      ),
                      const SizedBox(height: 6),
                      Text(
                        totalPlanned > 0
                            ? '${_formatCurrency(totalActual)} ${loc.tr('budget_spent_of')} ${_formatCurrency(totalPlanned)}'
                            : loc.tr('budget_setup_hint'),
                        style: TextStyle(
                          fontSize: 12,
                          color: Theme.of(context).brightness == Brightness.dark
                              ? AppColors.darkMuted
                              : AppColors.inkLight,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),

          // ── Category Breakdown ─────────────────────────────────────
          if (_categories.isNotEmpty) ...[
            SectionHeader(
              title: loc.tr('top_categories'),
              action: loc.tr('view_all'),
              onAction: widget.onNavigateToLedger,
            ),
            SizedBox(
              height: 76,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: _categories.length,
                separatorBuilder: (_, __) => const SizedBox(width: 10),
                itemBuilder: (context, index) {
                  final cat = _categories[index];
                  final name = cat['categoryName'] ?? 'General';
                  final amount = (cat['total'] as num?) ?? 0;
                  return Container(
                    padding: const EdgeInsets.symmetric(
                        horizontal: 14, vertical: 10),
                    decoration: BoxDecoration(
                      color: Theme.of(context).brightness == Brightness.dark
                          ? AppColors.darkElevated
                          : AppColors.pastelApricot.withAlpha(90),
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(
                        color: AppColors.pastelPeach.withAlpha(120),
                        width: 0.8,
                      ),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Text(
                          name.toString(),
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          _formatCurrency(amount),
                          style: const TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w900,
                            color: AppColors.terra,
                          ),
                        ),
                      ],
                    ),
                  );
                },
              ),
            ),
            const SizedBox(height: 24),
          ],

          // ── Quick Expenses ─────────────────────────────────────────
          SectionHeader(
            title: loc.tr('quick_expenses'),
          ),
          if (_quickExpenses.isEmpty)
            Text(
              loc.tr('no_quick_expenses'),
              style: TextStyle(
                fontSize: 12,
                color: Theme.of(context).brightness == Brightness.dark
                    ? AppColors.darkMuted
                    : AppColors.inkLight,
              ),
            )
          else
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: _quickExpenses.map((item) {
                final label = item['label']?.toString() ?? '';
                final logged = item['logged'] == true;
                final amount = item['expectedAmount'];
                return _QuickExpenseChip(
                  icon: item['icon']?.toString() ?? '💸',
                  label: logged ? '$label ✓' : label,
                  subtitle: amount is num && amount > 0
                      ? _formatCurrency(amount)
                      : null,
                  logged: logged,
                  onTap: logged ? null : () => _openQuickEntry(item),
                );
              }).toList(),
            ),
          const SizedBox(height: 24),

          // ── Recent Activity ────────────────────────────────────────
          SectionHeader(
            title: loc.tr('recent_transactions'),
            action: loc.tr('view_ledger'),
            onAction: widget.onNavigateToLedger,
          ),
          if (_recentEntries.isEmpty)
            EmptyState(
              icon: Icons.receipt_long_rounded,
              title: loc.tr('no_transactions'),
              subtitle: loc.tr('no_transactions_hint'),
            )
          else
            ..._recentEntries.map((e) {
              final type = e['type']?.toString() ?? 'expense';
              final typeColor = EntryTypes.colorOf(type);
              final isCredit = EntryTypes.isCredit(type);
              final amount = (e['amount'] as num?) ?? 0;
              final note = e['note']?.toString();
              final cat = e['category'] is Map ? e['category']['name'] : null;
              final title = (note != null && note.isNotEmpty)
                  ? note
                  : (cat ?? loc.tr('filter_$type'));

              return Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding:
                    const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                decoration: BoxDecoration(
                  color: Theme.of(context).brightness == Brightness.dark
                      ? AppColors.darkElevated
                      : AppColors.paperCard,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(
                    color: Theme.of(context).brightness == Brightness.dark
                        ? AppColors.darkBorder
                        : AppColors.paperMist,
                  ),
                ),
                child: Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: typeColor.withAlpha(25),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Icon(
                        EntryTypes.iconOf(type),
                        color: typeColor,
                        size: 18,
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            title,
                            style: const TextStyle(
                              fontWeight: FontWeight.w700,
                              fontSize: 14,
                            ),
                          ),
                          if (cat != null && title != cat)
                            Text(
                              cat.toString(),
                              style: TextStyle(
                                fontSize: 11,
                                color: Theme.of(context).brightness ==
                                        Brightness.dark
                                    ? AppColors.darkMuted
                                    : AppColors.inkLight,
                              ),
                            ),
                        ],
                      ),
                    ),
                    Text(
                      '${isCredit ? '+' : '-'}${_formatCurrency(amount)}',
                      style: TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 15,
                        color: typeColor,
                      ),
                    ),
                  ],
                ),
              );
            }),
        ],
      ),
    );
  }
}

class _FinancialMetricItem extends StatelessWidget {
  const _FinancialMetricItem({
    required this.label,
    required this.amount,
    required this.icon,
    required this.accentColor,
    required this.isDark,
  });

  final String label;
  final String amount;
  final IconData icon;
  final Color accentColor;
  final bool isDark;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Container(
          width: 32,
          height: 32,
          decoration: BoxDecoration(
            color: accentColor.withAlpha(isDark ? 35 : 20),
            shape: BoxShape.circle,
          ),
          child: Icon(
            icon,
            size: 16,
            color: accentColor,
          ),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: TextStyle(
                  color: isDark ? AppColors.darkMuted : AppColors.inkLight,
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                ),
              ),
              const SizedBox(height: 1),
              FittedBox(
                fit: BoxFit.scaleDown,
                alignment: Alignment.centerLeft,
                child: Text(
                  amount,
                  style: TextStyle(
                    color: isDark ? Colors.white : AppColors.ink,
                    fontSize: 14,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _QuickExpenseChip extends StatelessWidget {
  const _QuickExpenseChip({
    required this.icon,
    required this.label,
    this.subtitle,
    this.logged = false,
    required this.onTap,
  });

  final String icon;
  final String label;
  final String? subtitle;
  final bool logged;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Padding(
      padding: const EdgeInsets.only(right: 8),
      child: Material(
        color: Colors.transparent,
        child: InkWell(
          borderRadius: BorderRadius.circular(12),
          onTap: onTap,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: logged
                  ? AppColors.sage.withAlpha(isDark ? 35 : 18)
                  : (isDark ? AppColors.darkElevated : AppColors.paperCard),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(
                color: logged
                    ? AppColors.sage.withAlpha(100)
                    : (isDark ? AppColors.darkBorder : AppColors.paperMist),
              ),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(icon, style: const TextStyle(fontSize: 14)),
                const SizedBox(width: 6),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      label,
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: logged ? AppColors.sage : null,
                      ),
                    ),
                    if (subtitle != null)
                      Text(
                        subtitle!,
                        style: TextStyle(
                          fontSize: 10,
                          color:
                              isDark ? AppColors.darkMuted : AppColors.inkLight,
                        ),
                      ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

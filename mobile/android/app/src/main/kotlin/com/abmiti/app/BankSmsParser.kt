package com.robinncode.abmiti

import java.security.MessageDigest
import java.util.Locale

internal data class BankSmsCandidate(
    val id: String,
    val provider: String,
    val amount: Double,
    val type: String,
    val receivedAt: Long,
    val note: String,
) {
    fun toMap(): Map<String, Any> = mapOf(
        "id" to id,
        "provider" to provider,
        "amount" to amount,
        "type" to type,
        "receivedAt" to receivedAt,
        "note" to note,
    )
}

internal object BankSmsParser {
    private val providers = listOf(
        "BKASH" to "bKash",
        "NAGAD" to "Nagad",
        "ROCKET" to "Rocket",
        "SURECASH" to "SureCash",
        "OKWALLET" to "OK Wallet",
        "MCASH" to "mCash",
        "CELLFIN" to "CellFin",
        "NEXUSPAY" to "NexusPay",
        "UPAY" to "upay",
        "TRUSTAXIATA" to "tap",
        "DBBL" to "Dutch-Bangla Bank",
        "DUTCHBANGLA" to "Dutch-Bangla Bank",
        "BANKASIA" to "Bank Asia",
        "BRACBANK" to "BRAC Bank",
        "CITYBANK" to "City Bank",
        "EASTERNBANK" to "Eastern Bank",
        "EBL" to "Eastern Bank",
        "ISLAMIBANK" to "Islami Bank",
        "IBBL" to "Islami Bank",
        "STANDARDCHARTERED" to "Standard Chartered",
        "SCB" to "Standard Chartered",
        "HSBC" to "HSBC",
        "IFICBANK" to "IFIC Bank",
        "IFIC" to "IFIC Bank",
        "ONEBANK" to "ONE Bank",
        "ABBANK" to "AB Bank",
        "PREMIERBANK" to "Premier Bank",
        "PREMIER" to "Premier Bank",
        "SOUTHEASTBANK" to "Southeast Bank",
        "SEBL" to "Southeast Bank",
        "TRUSTBANK" to "Trust Bank",
        "MUTUALTRUST" to "Mutual Trust Bank",
        "MTB" to "Mutual Trust Bank",
        "PRIMEBANK" to "Prime Bank",
        "UTTARABANK" to "Uttara Bank",
        "MERCANTILE" to "Mercantile Bank",
        "JAMUNABANK" to "Jamuna Bank",
        "NRBBANK" to "NRB Bank",
        "NRBC" to "NRBC Bank",
        "MODHUMOTI" to "Modhumoti Bank",
        "PUBALIBANK" to "Pubali Bank",
        "SONALIBANK" to "Sonali Bank",
        "JANATABANK" to "Janata Bank",
        "AGRANIBANK" to "Agrani Bank",
        "RUPALIBANK" to "Rupali Bank",
        "SHAHJALAL" to "Shahjalal Islami Bank",
        "SJIBL" to "Shahjalal Islami Bank",
        "EXIMBANK" to "EXIM Bank",
        "ALARAFAH" to "Al-Arafah Islami Bank",
        "AIBL" to "Al-Arafah Islami Bank",
        "SOCIALISLAMI" to "Social Islami Bank",
        "SIBL" to "Social Islami Bank",
        "UCBL" to "UCB",
        "UCB" to "UCB",
        "NCCBANK" to "NCC Bank",
        "DHAKABANK" to "Dhaka Bank",
        "MEGHNABANK" to "Meghna Bank",
        "MIDLANDBANK" to "Midland Bank",
    )

    // Ignore OTPs, failed/declined attempts, and promotional offers without a real transaction.
    private val otpPattern = Regex(
        """\b(otp|one[\s-]*time[\s-]*(?:password|pin|code)|verification\s*code|secret\s*code|cvv)\b|ওটিপি|গোপন\s*নম্বর""",
        RegexOption.IGNORE_CASE,
    )
    private val failedPattern = Regex(
        """\b(failed|declined|unsuccessful|rejected|cancelled|canceled|insufficient\s*balance|could\s*not\s*be\s*completed|not\s*successful)\b|ব্যর্থ|বাতিল""",
        RegexOption.IGNORE_CASE,
    )
    private val promoPattern = Regex(
        """\b(up\s*to\s*\d+%|promo\s*code|offer\s*valid|win\s+up\s*to|enjoy\s+\d+%\s*(?:discount|cashback)|subscribe\s*now)\b""",
        RegexOption.IGNORE_CASE,
    )

    private val incomingPattern = Regex(
        """\b(received|credited|credit|deposited|deposit|cash[\s-]*in|added|refund|refunded|reverted|reversed|cashback|salary|disbursed|transferred\s*from|remittance)\b|প্রাপ্ত|জমা|ক্রেডিট|ক্যাশ\s*ইন|পেয়েছেন|ফেরত""",
        RegexOption.IGNORE_CASE,
    )
    private val outgoingPattern = Regex(
        """\b(sent|send\s*money|debited|debit|paid|payment|make\s*payment|bill\s*(?:successfully\s*)?paid|withdrawn|withdraw|withdrawal|cash[\s-]*out|purchase|purchased|recharge|recharged|top[\s-]*up|transferred\s*to|transfer\s*to|transferred\s*out|emi\s*paid)\b|খরচ|ডেবিট|প্রদান|পেমেন্ট|ক্যাশ\s*আউট|পাঠানো|উত্তোলন|পরিশোধ|রিচার্জ""",
        RegexOption.IGNORE_CASE,
    )

    // Deposit schemes (DPS/FDR and friends) are tracked as savings rather than
    // plain income/expense, mirroring the ledger's savings entry type.
    private val savingsPattern = Regex(
        """\b(dps|fdr|fixed\s*deposit|recurring\s*deposit|sanchayapatra|savings\s*certificate|pigmy|deposit\s*pension\s*scheme|pension\s*savings)\b|ডিপিএস|এফডিআর|সঞ্চয়পত্র""",
        RegexOption.IGNORE_CASE,
    )
    private val investmentPattern = Regex(
        """\b(investment|mutual\s*fund|stock|bond|treasury\s*bill|ipo\s*allotment|bo\s*account)\b""",
        RegexOption.IGNORE_CASE,
    )

    private val amountPattern = Regex(
        """(?:BDT|Tk\.?|Taka|৳|টাকা)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)|([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:BDT|Tk\.?|Taka|৳|টাকা)""",
        RegexOption.IGNORE_CASE,
    )
    private val excludedAmountBefore =
        Regex("""\b(balance|bal|avail\.?\s*bal|fee|charge|vat|tax|commission)\b|ব্যালেন্স|ফি|চার্জ|ভ্যাট""", RegexOption.IGNORE_CASE)
    private val excludedAmountAfter =
        Regex("""^\s*(?:for\s+)?\b(fee|charge|vat|tax|commission|balance)\b""", RegexOption.IGNORE_CASE)
    private val preferredAmountBefore =
        Regex("""\b(amount|amt|transfer\s*amount|bill\s*amount|paid|debited|credited|received|sent|withdrawn)\b[:\s]*$""", RegexOption.IGNORE_CASE)

    private const val BENGALI_DIGITS = "০১২৩৪৫৬৭৮৯"

    private fun normalizeDigits(input: String): String {
        val sb = StringBuilder(input.length)
        for (ch in input) {
            val idx = BENGALI_DIGITS.indexOf(ch)
            sb.append(if (idx >= 0) ('0' + idx) else ch)
        }
        return sb.toString()
    }

    private fun detectProvider(sender: String, body: String): String? {
        val normalizedSender = sender.uppercase(Locale.ROOT).filter(Char::isLetterOrDigit)
        providers.firstOrNull { normalizedSender.contains(it.first) }?.let { return it.second }
        if (normalizedSender.contains("BANK")) return sender.trim()

        // Fallback: check body for known bank/MFS names when sender is a numeric shortcode (e.g. 16216, 247).
        val normalizedBody = body.uppercase(Locale.ROOT).filter(Char::isLetterOrDigit)
        return providers.firstOrNull { normalizedBody.contains(it.first) }?.second
    }

    fun parse(
        sender: String?,
        body: String?,
        receivedAt: Long,
    ): BankSmsCandidate? {
        if (sender.isNullOrBlank() || body.isNullOrBlank()) return null

        val normalizedBody = normalizeDigits(body)
        if (otpPattern.containsMatchIn(normalizedBody)) return null
        if (failedPattern.containsMatchIn(normalizedBody)) return null

        val provider = detectProvider(sender, normalizedBody) ?: return null

        val directionMatches = listOfNotNull(
            incomingPattern.find(normalizedBody)?.let { it.range.first to "income" },
            outgoingPattern.find(normalizedBody)?.let { it.range.first to "expense" },
        )
        if (promoPattern.containsMatchIn(normalizedBody) && directionMatches.isEmpty()) {
            return null
        }

        val type = when {
            savingsPattern.containsMatchIn(normalizedBody) -> "savings"
            investmentPattern.containsMatchIn(normalizedBody) -> "investment"
            else -> directionMatches.minByOrNull { it.first }?.second ?: return null
        }

        var bestAmount: Double? = null
        var bestScore = Int.MIN_VALUE
        for (match in amountPattern.findAll(normalizedBody)) {
            val before = normalizedBody.substring(0, match.range.first).takeLast(32)
            val after = normalizedBody.substring(match.range.last + 1).take(24)
            if (excludedAmountBefore.containsMatchIn(before)) continue
            if (excludedAmountAfter.containsMatchIn(after)) continue

            val rawAmount = match.groups[1]?.value ?: match.groups[2]?.value
            val value = rawAmount?.replace(",", "")?.toDoubleOrNull()?.takeIf { it > 0 } ?: continue

            var score = 0
            if (preferredAmountBefore.containsMatchIn(before)) score += 10
            if (bestAmount == null || score > bestScore) {
                bestScore = score
                bestAmount = value
            }
        }

        val amount = bestAmount ?: return null

        val digest = MessageDigest.getInstance("SHA-256")
            .digest("$receivedAt|$sender|$amount|$type".toByteArray())
            .joinToString("") { "%02x".format(it) }
        return BankSmsCandidate(
            id = digest,
            provider = provider,
            amount = amount,
            type = type,
            receivedAt = receivedAt,
            note = "$provider SMS transaction",
        )
    }
}

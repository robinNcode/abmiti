import mongoose, { Schema } from 'mongoose';

const ledgerAccountSchema = new Schema(
  {
    _id:        { type: String, required: true },
    userId:     { type: String, required: true, index: true },
    code:       { type: String, required: true },
    name:       { type: String, required: true },
    type:       { type: String, enum: ['ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE'], required: true },
    parentId:   { type: String, default: null },
    normalSide: { type: String, enum: ['DEBIT', 'CREDIT'], required: true },
    isSystem:   { type: Boolean, default: false },
    isActive:   { type: Boolean, default: true },
    currency:   { type: String, default: 'BDT' },
    meta:       { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, _id: false },
);
ledgerAccountSchema.index({ userId: 1, code: 1 }, { unique: true });
ledgerAccountSchema.index({ userId: 1, type: 1, isActive: 1 });

const journalEntrySchema = new Schema(
  {
    _id:             { type: String, required: true },
    userId:          { type: String, required: true, index: true },
    entryDate:       { type: String, required: true },
    postedAt:        { type: Date, required: true },
    description:     { type: String, required: true },
    status:          { type: String, enum: ['POSTED', 'VOID'], default: 'POSTED' },
    sourceType:      { type: String, enum: ['MANUAL', 'SMS', 'SCREENSHOT', 'IMPORT', 'MIGRATION', 'SYSTEM'], required: true },
    sourceEventId:   { type: String, default: null },
    reversesEntryId: { type: String, default: null },
    transferGroupId: { type: String, default: null },
    idempotencyKey:  { type: String, required: true },
    periodId:        { type: String, default: null },
    createdBy:       { type: String, required: true },
  },
  { _id: false },
);
journalEntrySchema.index({ userId: 1, idempotencyKey: 1 }, { unique: true });
journalEntrySchema.index({ userId: 1, entryDate: 1, status: 1 });
journalEntrySchema.index({ userId: 1, transferGroupId: 1 });
journalEntrySchema.index({ userId: 1, reversesEntryId: 1 });

const journalLineSchema = new Schema(
  {
    _id:       { type: String, required: true },
    entryId:   { type: String, required: true, index: true },
    userId:    { type: String, required: true },
    accountId: { type: String, required: true },
    entryDate: { type: String, required: true },
    debit:     { type: Schema.Types.Decimal128, required: true },
    credit:    { type: Schema.Types.Decimal128, required: true },
    memo:      { type: String, default: '' },
  },
  { _id: false },
);
journalLineSchema.index({ userId: 1, accountId: 1, entryDate: 1 });

const sourceEventSchema = new Schema(
  {
    _id:            { type: String, required: true },
    userId:         { type: String, required: true },
    channel:        { type: String, enum: ['SMS', 'SCREENSHOT', 'IMPORT'], required: true },
    sender:         { type: String, required: true },
    rawPayload:     { type: String, required: true },
    payloadHash:    { type: String, required: true },
    parsedJson:     { type: Schema.Types.Mixed, default: null },
    parseStatus:    { type: String, enum: ['PARSED', 'NEEDS_REVIEW', 'IGNORED', 'FAILED_REVERSED'], required: true },
    confidence:     { type: String, enum: ['high', 'medium', 'low'], default: 'medium' },
    linkedEntryIds: { type: [String], default: [] },
    eventTimestamp: { type: Date, required: true },
  },
  { timestamps: true, _id: false },
);
sourceEventSchema.index({ userId: 1, payloadHash: 1 }, { unique: true });
sourceEventSchema.index({ userId: 1, parseStatus: 1 });
sourceEventSchema.index({ userId: 1, eventTimestamp: 1 });

const periodSchema = new Schema(
  {
    _id:           { type: String, required: true },
    userId:        { type: String, required: true },
    mode:          { type: String, enum: ['CALENDAR', 'SALARY_CYCLE'], required: true },
    label:         { type: String, required: true },
    startDate:     { type: String, required: true },
    endDate:       { type: String, required: true },
    status:        { type: String, enum: ['OPEN', 'LOCKED'], default: 'OPEN' },
    salaryEntryId: { type: String, default: null },
  },
  { timestamps: true, _id: false },
);
periodSchema.index({ userId: 1, mode: 1, label: 1 }, { unique: true });
periodSchema.index({ userId: 1, mode: 1, startDate: 1, endDate: 1 });

const recurringIncomeRuleSchema = new Schema(
  {
    _id:                 { type: String, required: true },
    userId:              { type: String, required: true, index: true },
    accountId:           { type: String, required: true },
    incomeAccountId:     { type: String, required: true },
    label:               { type: String, required: true },
    expectedAmount:      { type: Schema.Types.Decimal128, default: null },
    tolerancePct:        { type: Number, default: 15 },
    windowStartDay:      { type: Number, default: 1 },
    windowEndDay:        { type: Number, default: 15 },
    detectionMode:       { type: String, enum: ['LARGEST_CREDIT_IN_WINDOW', 'AMOUNT_TOLERANCE', 'BOTH'], default: 'LARGEST_CREDIT_IN_WINDOW' },
    isActive:            { type: Boolean, default: true },
  },
  { timestamps: true, _id: false },
);

export const LedgerAccountModel = mongoose.model('LedgerAccount', ledgerAccountSchema);
export const JournalEntryModel = mongoose.model('JournalEntry', journalEntrySchema);
export const JournalLineModel = mongoose.model('JournalLine', journalLineSchema);
export const SourceEventModel = mongoose.model('SourceEvent', sourceEventSchema);
export const PeriodModel = mongoose.model('Period', periodSchema);
export const RecurringIncomeRuleModel = mongoose.model('RecurringIncomeRule', recurringIncomeRuleSchema);

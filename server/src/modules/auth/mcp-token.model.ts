import mongoose, { Schema, Types } from 'mongoose';

export interface IMcpTokenDoc extends mongoose.Document {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  name: string;
  tokenPrefix: string;
  tokenHash: string;
  lastUsedAt?: Date | null;
  revokedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const mcpTokenSchema = new Schema<IMcpTokenDoc>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: true, trim: true },
    tokenPrefix: { type: String, required: true },
    tokenHash: { type: String, required: true, unique: true },
    lastUsedAt: { type: Date, default: null },
    revokedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

mcpTokenSchema.index({ user: 1, revokedAt: 1 });

export const McpToken = mongoose.model<IMcpTokenDoc>('McpToken', mcpTokenSchema);

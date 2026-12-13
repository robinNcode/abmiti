import { Types } from 'mongoose';
import { McpToken } from '../../../modules/auth/mcp-token.model';
import { IMcpToken, IMcpTokenCreateInput } from '../../../shared/types';
import { IMcpTokenRepository } from '../../../shared/types/repositories';
import { transformUserData } from '../../../shared/utils/userDataEncryption';

const toMcpToken = (source: any): IMcpToken => {
  const userId = String(source.user);
  const doc = transformUserData(userId, source.toObject(), false);
  return {
    _id: doc._id.toString(),
    userId,
    name: doc.name,
    tokenPrefix: doc.tokenPrefix,
    tokenHash: doc.tokenHash,
    lastUsedAt: doc.lastUsedAt ?? null,
    revokedAt: doc.revokedAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
};

export class MongoMcpTokenRepository implements IMcpTokenRepository {
  async create(data: IMcpTokenCreateInput): Promise<IMcpToken> {
    const encrypted = transformUserData(data.userId, data, true);
    const doc = await McpToken.create({
      user: new Types.ObjectId(data.userId),
      name: encrypted.name,
      tokenPrefix: data.tokenPrefix,
      tokenHash: data.tokenHash,
    });
    return toMcpToken(doc);
  }

  async findByUser(userId: string): Promise<IMcpToken[]> {
    const docs = await McpToken.find({
      user: new Types.ObjectId(userId),
      revokedAt: null,
    }).sort({ createdAt: -1 });
    return docs.map(toMcpToken);
  }

  async findActiveByHash(tokenHash: string): Promise<IMcpToken | null> {
    const doc = await McpToken.findOne({ tokenHash, revokedAt: null });
    return doc ? toMcpToken(doc) : null;
  }

  async touchLastUsed(id: string): Promise<void> {
    await McpToken.updateOne({ _id: id }, { $set: { lastUsedAt: new Date() } });
  }

  async revoke(id: string, userId: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(id)) return false;
    const res = await McpToken.updateOne(
      { _id: id, user: new Types.ObjectId(userId), revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
    return res.modifiedCount > 0;
  }
}

import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { ConflictError, UnauthorizedError } from '../../shared/utils/errors';
import { AuthTokens, JwtPayload, IUser } from '../../shared/types';
import { container } from '../../container';
import { entryService } from '../entry/entry.service';
import { budgetService } from '../budget/budget.service';
import { quickExpenseService } from '../quick-expense/quick-expense.service';
import { adminService } from '../admin/admin.service';
import bcrypt from 'bcryptjs';

export interface UserEntitlements {
  billScan: boolean;
  mcp: boolean;
  doubleAccounting: boolean;
  autoRenew: boolean;
  plan: string | null;
  status: 'active' | 'expired' | 'none';
  expiresAt: string | null;
}

interface RegisterDto { name: string; email: string; password: string; }
interface LoginDto { email: string; password: string; }
interface UpdateProfileDto { budget?: number; name?: string; avatar?: string; }

export const signTokensForUser = (user: IUser): AuthTokens => {
  const payload: Omit<JwtPayload, 'iat' | 'exp'> = {
    userId: String(user._id),
    email: user.email,
    userType: user.userType ?? 'user',
  };
  return {
    accessToken: jwt.sign(payload, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN } as jwt.SignOptions),
    refreshToken: jwt.sign(payload, env.JWT_REFRESH_SECRET, { expiresIn: env.JWT_REFRESH_EXPIRES_IN } as jwt.SignOptions),
  };
};

export const authService = {
  signTokensForUser,

  async register(dto: RegisterDto): Promise<{ user: IUser; tokens: AuthTokens }> {
    const exists = await container.userRepo.findByEmail(dto.email);
    if (exists) throw new ConflictError('Email already registered');
    const user = await container.userRepo.create({ name: dto.name, email: dto.email, password: dto.password });
    const now = new Date();
    await entryService.seedUserDefaults(String(user._id));
    await budgetService.seedDefaultBudget(String(user._id), now.getMonth() + 1, now.getFullYear());
    await quickExpenseService.seedDefaults(String(user._id), now.getMonth() + 1, now.getFullYear());
    return { user, tokens: signTokensForUser(user) };
  },

  async login(dto: LoginDto): Promise<{ user: IUser; tokens: AuthTokens }> {
    const user = await container.userRepo.findByEmail(dto.email, true);
    if (!user || !(await user.comparePassword(dto.password))) {
      throw new UnauthorizedError('Invalid email or password');
    }
    return { user, tokens: signTokensForUser(user) };
  },

  async refresh(refreshToken: string): Promise<AuthTokens> {
    let payload: JwtPayload;
    try {
      const decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET);
      if (typeof decoded !== 'object' || decoded === null || Array.isArray(decoded)) {
        throw new UnauthorizedError('Invalid refresh token');
      }
      payload = decoded as JwtPayload;
    } catch {
      throw new UnauthorizedError('Invalid refresh token');
    }
    const user = await container.userRepo.findById(payload.userId);
    if (!user) throw new UnauthorizedError('User not found');
    return signTokensForUser(user);
  },

  async getMe(userId: string): Promise<IUser> {
    const user = await container.userRepo.findById(userId);
    if (!user) throw new UnauthorizedError('User not found');
    return user;
  },

  async getEntitlements(userId: string): Promise<UserEntitlements> {
    const rows = (await adminService.subscriptions(userId)) as Array<Record<string, unknown>>;
    if (!Array.isArray(rows) || rows.length === 0) {
      return {
        billScan: false,
        mcp: false,
        doubleAccounting: false,
        autoRenew: false,
        plan: null,
        status: 'none',
        expiresAt: null,
      };
    }

    const now = Date.now();
    const parsed = rows
      .map((row) => {
        const rawExp = row.expiresAt ?? row.expires_at;
        const expDate = rawExp ? new Date(String(rawExp)) : null;
        const rawAutoRenew = row.autoRenew ?? row.auto_renew;
        return {
          plan: typeof row.plan === 'string' ? row.plan : null,
          status: typeof row.status === 'string' ? row.status : '',
          autoRenew: rawAutoRenew === undefined || rawAutoRenew === null ? true : Boolean(rawAutoRenew),
          expMs: expDate && !Number.isNaN(expDate.getTime()) ? expDate.getTime() : 0,
        };
      })
      .sort((a, b) => b.expMs - a.expMs);

    const active = parsed.find((s) => s.status === 'active' && s.expMs >= now);
    if (active) {
      return {
        billScan: true,
        mcp: true,
        doubleAccounting: true,
        autoRenew: active.autoRenew,
        plan: active.plan,
        status: 'active',
        expiresAt: new Date(active.expMs).toISOString(),
      };
    }

    const latest = parsed[0];
    return {
      billScan: false,
      mcp: false,
      doubleAccounting: false,
      autoRenew: false,
      plan: latest.plan,
      status: 'expired',
      expiresAt: latest.expMs > 0 ? new Date(latest.expMs).toISOString() : null,
    };
  },

  async updateMe(userId: string, dto: UpdateProfileDto): Promise<IUser> {
    if (dto.budget !== undefined) {
      const updated = await container.userRepo.updateBudget(userId, dto.budget);
      if (!updated) throw new UnauthorizedError('User not found');
      return updated;
    }
    if (dto.name !== undefined || dto.avatar !== undefined) {
      const updated = await container.userRepo.updateProfile(userId, {
        name: dto.name,
        avatar: dto.avatar,
      });
      if (!updated) throw new UnauthorizedError('User not found');
      return updated;
    }
    const user = await container.userRepo.findById(userId);
    if (!user) throw new UnauthorizedError('User not found');
    return user;
  },
};


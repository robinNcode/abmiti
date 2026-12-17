import { Router } from 'express';
import { authController } from './auth.controller';
import { registerValidator, loginValidator, refreshValidator, updateProfileValidator, createMcpTokenValidator } from './auth.validators';
import { authenticate, requireSubscription, validate } from '../../shared/middleware';

const router = Router();

router.post('/register', registerValidator, validate, authController.register);
router.post('/login',    loginValidator,    validate, authController.login);
router.post('/refresh',  refreshValidator,  validate, authController.refresh);
router.get('/me',        authenticate,               authController.me);
router.patch('/me',      authenticate, updateProfileValidator, validate, authController.updateMe);

// MCP Personal Access Tokens
router.post('/mcp-tokens',       authenticate, requireSubscription, createMcpTokenValidator, validate, authController.createMcpToken);
router.get('/mcp-tokens',        authenticate, authController.listMcpTokens);
router.delete('/mcp-tokens/:id', authenticate, authController.revokeMcpToken);

// Google OAuth
router.get('/google', authController.googleAuth);
router.get('/google/callback', authController.googleCallback);

export default router;

import { Router } from 'express';
import { accountController } from './account.controller';
import { authenticate, requireSubscription, requireUser } from '../../shared/middleware';

const router = Router();
router.use(authenticate);
router.use(requireUser);

router.post('/', requireSubscription, accountController.create);
router.get('/', accountController.getAll);
router.get('/:id', accountController.getById);
router.put('/:id', requireSubscription, accountController.update);
router.delete('/:id', requireSubscription, accountController.delete);

export default router;

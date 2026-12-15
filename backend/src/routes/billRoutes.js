import { Router } from 'express';
import {
  createBillHandler,
  getBillById,
  listBills,
  returnBillHandler,
} from '../controllers/billController.js';

const router = Router();

router.get('/', listBills);
router.post('/', createBillHandler);
router.get('/:id', getBillById);
router.patch('/:id/return', returnBillHandler);

export default router;

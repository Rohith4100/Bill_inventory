import { Router } from 'express';
import {
  createProduct,
  listProducts,
  updateProduct,
} from '../controllers/productController.js';

const router = Router();

router.get('/', listProducts);
router.post('/', createProduct);
router.patch('/:id', updateProduct);

export default router;

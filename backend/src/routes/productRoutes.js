import { Router } from 'express';
import multer from 'multer';
import {
  createProduct,
  deleteProduct,
  listProducts,
  restoreProduct,
  updateProduct,
  uploadProductImage,
} from '../controllers/productController.js';
import { ValidationError } from '../utils/errors.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      return cb(new ValidationError('Only image files (PNG, JPG, WebP) are allowed'));
    }
    cb(null, true);
  },
});

const router = Router();

router.get('/', listProducts);
router.post('/', createProduct);
router.post('/upload-image', upload.single('image'), uploadProductImage);
router.patch('/:id', updateProduct);
router.patch('/:id/restore', restoreProduct);
router.delete('/:id', deleteProduct);

export default router;

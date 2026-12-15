import mongoose from 'mongoose';
import { Bill } from '../models/Bill.js';
import { createBill, returnBill } from '../services/billingService.js';
import { NotFoundError, ValidationError } from '../utils/errors.js';
import { parseISTDateBoundary } from '../utils/timezone.js';

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function listBills(req, res, next) {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = req.query.status;
    const startDate = parseISTDateBoundary(req.query.startDate, false);
    const endDate = parseISTDateBoundary(req.query.endDate, true);
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const skip = (page - 1) * limit;

    const query = { docType: 'BILL' };

    if (search) {
      const regex = { $regex: escapeRegex(search), $options: 'i' };
      query.$or = [{ billNumber: regex }, { customerName: regex }];
    }

    if (status === 'COMPLETED' || status === 'RETURNED') {
      query.status = status;
    }

    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = startDate;
      if (endDate) query.createdAt.$lte = endDate;
    }

    const [bills, total] = await Promise.all([
      Bill.find(query).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
      Bill.countDocuments(query),
    ]);

    res.json({
      success: true,
      data: bills,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getBillById(req, res, next) {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      throw new ValidationError('Invalid bill ID');
    }

    const bill = await Bill.findOne({ _id: id, docType: 'BILL' }).lean();
    if (!bill) {
      throw new NotFoundError('Bill not found');
    }

    res.json({
      success: true,
      data: bill,
    });
  } catch (err) {
    next(err);
  }
}

export async function createBillHandler(req, res, next) {
  try {
    const { bill, idempotent } = await createBill(req.body);
    res.status(idempotent ? 200 : 201).json({
      success: true,
      data: bill,
      idempotent,
    });
  } catch (err) {
    next(err);
  }
}

export async function returnBillHandler(req, res, next) {
  try {
    const updatedBill = await returnBill(req.params.id);
    res.json({
      success: true,
      data: updatedBill,
    });
  } catch (err) {
    next(err);
  }
}

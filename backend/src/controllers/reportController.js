import { Bill } from '../models/Bill.js';
import { Product } from '../models/Product.js';
import { roundToThree, roundToTwo } from '../utils/money.js';
import {
  getISTMonthRange,
  getISTTodayRange,
  parseISTDateBoundary,
} from '../utils/timezone.js';

export async function getReports(req, res, next) {
  try {
    const now = new Date();
    const todayRange = getISTTodayRange(now);
    const monthRange = getISTMonthRange(now);

    const customStart = parseISTDateBoundary(req.query.startDate, false);
    const customEnd = parseISTDateBoundary(req.query.endDate, true);
    const overviewStart = customStart || monthRange.start;
    const overviewEnd = customEnd || monthRange.end;

    const sortBy = req.query.sortBy === 'quantity' ? 'quantitySold' : 'revenue';

    const [
      todayAgg,
      monthAgg,
      returnedTotalCount,
      productSummaryAgg,
      overviewAgg,
      dailyTrendAgg,
      bestSellersAgg,
    ] = await Promise.all([
      Bill.aggregate([
        {
          $match: {
            docType: 'BILL',
            status: 'COMPLETED',
            createdAt: { $gte: todayRange.start, $lte: todayRange.end },
          },
        },
        {
          $group: {
            _id: null,
            todaySales: { $sum: '$grandTotal' },
            billsToday: { $sum: 1 },
          },
        },
      ]),
      Bill.aggregate([
        {
          $match: {
            docType: 'BILL',
            status: 'COMPLETED',
            createdAt: { $gte: monthRange.start, $lte: monthRange.end },
          },
        },
        {
          $group: {
            _id: null,
            monthlySales: { $sum: '$grandTotal' },
          },
        },
      ]),
      Bill.countDocuments({ docType: 'BILL', status: 'RETURNED' }),
      Product.aggregate([
        {
          $group: {
            _id: null,
            totalProducts: { $sum: 1 },
            inStockProducts: {
              $sum: { $cond: [{ $gte: ['$currentStock', 10] }, 1, 0] },
            },
            lowStockProducts: {
              $sum: {
                $cond: [
                  { $and: [{ $gt: ['$currentStock', 0] }, { $lt: ['$currentStock', 10] }] },
                  1,
                  0,
                ],
              },
            },
            outOfStockProducts: {
              $sum: { $cond: [{ $eq: ['$currentStock', 0] }, 1, 0] },
            },
          },
        },
      ]),
      Bill.aggregate([
        {
          $match: {
            docType: 'BILL',
            createdAt: { $gte: overviewStart, $lte: overviewEnd },
          },
        },
        {
          $group: {
            _id: null,
            totalSales: {
              $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, '$grandTotal', 0] },
            },
            gstCollected: {
              $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, '$gstAmount', 0] },
            },
            completedBills: {
              $sum: { $cond: [{ $eq: ['$status', 'COMPLETED'] }, 1, 0] },
            },
            returnedBills: {
              $sum: { $cond: [{ $eq: ['$status', 'RETURNED'] }, 1, 0] },
            },
          },
        },
      ]),
      Bill.aggregate([
        {
          $match: {
            docType: 'BILL',
            status: 'COMPLETED',
            createdAt: { $gte: overviewStart, $lte: overviewEnd },
          },
        },
        {
          $group: {
            _id: {
              $dateToString: {
                format: '%Y-%m-%d',
                date: '$createdAt',
                timezone: 'Asia/Kolkata',
              },
            },
            sales: { $sum: '$grandTotal' },
            gst: { $sum: '$gstAmount' },
            bills: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Bill.aggregate([
        {
          $match: {
            docType: 'BILL',
            status: 'COMPLETED',
            createdAt: { $gte: monthRange.start, $lte: monthRange.end },
          },
        },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.productId',
            productName: { $first: '$items.productName' },
            unit: { $first: '$items.unit' },
            quantitySold: { $sum: '$items.quantity' },
            revenue: { $sum: '$items.lineTotal' },
          },
        },
        {
          $sort: {
            [sortBy]: -1,
            productName: 1,
          },
        },
        { $limit: 20 },
      ]),
    ]);

    const todayStats = todayAgg[0] || { todaySales: 0, billsToday: 0 };
    const monthStats = monthAgg[0] || { monthlySales: 0 };
    const productStats = productSummaryAgg[0] || {
      totalProducts: 0,
      inStockProducts: 0,
      lowStockProducts: 0,
      outOfStockProducts: 0,
    };
    const overviewStats = overviewAgg[0] || {
      totalSales: 0,
      gstCollected: 0,
      completedBills: 0,
      returnedBills: 0,
    };

    const dailyTrend = dailyTrendAgg.map((d) => ({
      date: d._id,
      sales: roundToTwo(d.sales),
      gst: roundToTwo(d.gst),
      bills: d.bills,
    }));

    const bestSellers = bestSellersAgg.map((item, idx) => ({
      rank: idx + 1,
      productId: item._id,
      productName: item.productName,
      unit: item.unit,
      quantitySold: roundToThree(item.quantitySold),
      revenue: roundToTwo(item.revenue),
    }));

    res.json({
      success: true,
      data: {
        summary: {
          todaySales: roundToTwo(todayStats.todaySales),
          billsToday: todayStats.billsToday,
          monthlySales: roundToTwo(monthStats.monthlySales),
          returnedBills: returnedTotalCount,
          totalProducts: productStats.totalProducts,
          inStockProducts: productStats.inStockProducts,
          lowStockProducts: productStats.lowStockProducts,
          outOfStockProducts: productStats.outOfStockProducts,
        },
        salesOverview: {
          totalSales: roundToTwo(overviewStats.totalSales),
          gstCollected: roundToTwo(overviewStats.gstCollected),
          completedBills: overviewStats.completedBills,
          returnedBills: overviewStats.returnedBills,
          dailyTrend,
        },
        bestSellers,
      },
    });
  } catch (err) {
    next(err);
  }
}

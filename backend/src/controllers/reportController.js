import { Bill } from '../models/Bill.js';
import { Product } from '../models/Product.js';
import { roundToThree, roundToTwo } from '../utils/money.js';
import {
  getISTMonthRange,
  getISTTodayRange,
  parseISTDateBoundary,
} from '../utils/timezone.js';

function getISTWeekRange(now = new Date()) {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const day = ist.getUTCDay(); // 0=Sun, 1=Mon...
  const diffToMonday = day === 0 ? 6 : day - 1;
  const startIst = new Date(
    Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() - diffToMonday, 0, 0, 0, 0)
  );
  const start = new Date(startIst.getTime() - IST_OFFSET_MS);
  const end = getISTTodayRange(now).end;
  return { start, end };
}

export async function getReports(req, res, next) {
  try {
    const now = new Date();
    const todayRange = getISTTodayRange(now);
    const weekRange = getISTWeekRange(now);
    const monthRange = getISTMonthRange(now);

    const period = req.query.period;
    const customStart = parseISTDateBoundary(req.query.startDate, false);
    const customEnd = parseISTDateBoundary(req.query.endDate, true);

    let overviewStart = monthRange.start;
    let overviewEnd = monthRange.end;

    if (period === 'today') {
      overviewStart = todayRange.start;
      overviewEnd = todayRange.end;
    } else if (period === 'week') {
      overviewStart = weekRange.start;
      overviewEnd = weekRange.end;
    } else if (period === 'month') {
      overviewStart = monthRange.start;
      overviewEnd = monthRange.end;
    }

    if (customStart) overviewStart = customStart;
    if (customEnd) overviewEnd = customEnd;

    const sortBy = req.query.sortBy === 'quantity' ? 'quantitySold' : 'revenue';

    const [
      todayAgg,
      monthAgg,
      returnedTotalCount,
      productSummaryAgg,
      overviewAgg,
      dailyTrendAgg,
      bestSellersAgg,
      paymentBreakdownAgg,
      counterPerformanceAgg,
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
        { $match: { isActive: { $ne: false } } },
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
            _id: { $ifNull: ['$payment.method', 'NOT_RECORDED'] },
            totalSales: { $sum: '$grandTotal' },
            transactionCount: { $sum: 1 },
          },
        },
        { $sort: { totalSales: -1 } },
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
              counterId: { $ifNull: ['$counterId', 'LEGACY'] },
              counterName: { $ifNull: ['$counterName', 'Not Recorded'] },
            },
            totalSales: { $sum: '$grandTotal' },
            billCount: { $sum: 1 },
          },
        },
        { $sort: { '_id.counterName': 1 } },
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

    const paymentBreakdown = paymentBreakdownAgg.map((p) => ({
      method: p._id,
      totalSales: roundToTwo(p.totalSales),
      transactionCount: p.transactionCount,
    }));

    const counterPerformance = counterPerformanceAgg.map((c) => ({
      counterId: c._id.counterId,
      counterName: c._id.counterName,
      totalSales: roundToTwo(c.totalSales),
      billCount: c.billCount,
      averageBillValue: c.billCount > 0 ? roundToTwo(c.totalSales / c.billCount) : 0,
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
          paymentBreakdown,
          counterPerformance,
        },
        bestSellers,
      },
    });
  } catch (err) {
    next(err);
  }
}

import { Router } from 'express';
import Razorpay from 'razorpay';
import crypto from 'crypto';
import { authMiddleware } from '../middleware/auth.js';
import { User } from '../models/User.js';

const router = Router();

router.get('/balance', authMiddleware, async (req, res) => {
  const user = await User.findById(req.user.sub).lean();
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ walletBalancePaise: user.walletBalancePaise });
});

router.post('/demo-load', authMiddleware, async (req, res) => {
  if (process.env.ALLOW_DEMO_WALLET_LOAD !== 'true') {
    return res.status(403).json({ error: 'Demo load disabled' });
  }
  const amountPaise = Number(req.body?.amountPaise);
  if (!Number.isFinite(amountPaise) || amountPaise <= 0 || amountPaise > 500_000_00) {
    return res.status(400).json({ error: 'Invalid amount (max ₹500000)' });
  }
  const user = await User.findById(req.user.sub);
  if (!user) return res.status(404).json({ error: 'User not found' });
  user.walletBalancePaise += Math.floor(amountPaise);
  await user.save();
  res.json({ walletBalancePaise: user.walletBalancePaise });
});

router.post('/razorpay/create-order', authMiddleware, async (req, res) => {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    return res.status(503).json({ error: 'Razorpay not configured. Use demo load or set keys in .env' });
  }
  const amountPaise = Number(req.body?.amountPaise);
  if (!Number.isFinite(amountPaise) || amountPaise < 100) {
    return res.status(400).json({ error: 'Minimum ₹1 (100 paise)' });
  }
  const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
  const order = await razorpay.orders.create({
    amount: Math.floor(amountPaise),
    currency: 'INR',
    receipt: `pp_${req.user.sub}_${Date.now()}`,
    notes: { userId: req.user.sub },
  });
  res.json({
    orderId: order.id,
    amountPaise: order.amount,
    currency: order.currency,
    keyId,
  });
});

router.post('/razorpay/verify', authMiddleware, async (req, res) => {
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) return res.status(503).json({ error: 'Razorpay not configured' });
  const { orderId, paymentId, signature } = req.body;
  if (!orderId || !paymentId || !signature) {
    return res.status(400).json({ error: 'orderId, paymentId, signature required' });
  }
  const body = `${orderId}|${paymentId}`;
  const expected = crypto.createHmac('sha256', keySecret).update(body).digest('hex');
  if (expected !== signature) return res.status(400).json({ error: 'Invalid payment signature' });

  const razorpay = new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID,
    key_secret: keySecret,
  });
  let payment;
  try {
    payment = await razorpay.payments.fetch(paymentId);
  } catch {
    return res.status(400).json({ error: 'Could not fetch payment' });
  }
  if (payment.order_id !== orderId) return res.status(400).json({ error: 'Order mismatch' });
  const okStatus = ['captured', 'authorized'];
  if (!okStatus.includes(String(payment.status))) {
    return res.status(400).json({ error: `Payment not completed: ${payment.status}` });
  }

  const amountPaise = Number(payment.amount);
  const user = await User.findById(req.user.sub);
  if (!user) return res.status(404).json({ error: 'User not found' });
  user.walletBalancePaise += amountPaise;
  await user.save();
  res.json({ walletBalancePaise: user.walletBalancePaise });
});

export default router;

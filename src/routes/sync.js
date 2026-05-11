import { Router } from 'express';
import mongoose from 'mongoose';
import { authMiddleware } from '../middleware/auth.js';
import { User } from '../models/User.js';
import { ProcessedTx } from '../models/ProcessedTx.js';
import { verifyTxSignature } from '../utils/cryptoVerify.js';

const router = Router();

/**
 * Client sends offline transaction records they participated in (as sender or receiver).
 * Server applies unique txs atomically and returns authoritative balances.
 */
router.post('/transactions', authMiddleware, async (req, res) => {
  const list = req.body?.transactions;
  if (!Array.isArray(list) || list.length === 0) {
    return res.status(400).json({ error: 'transactions array required' });
  }
  const myId = req.user.sub;

  const session = await mongoose.startSession();
  const results = [];
  let lastError = null;

  try {
    await session.withTransaction(async () => {
      const sorted = [...list].sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0));

      for (const item of sorted) {
        const tr = item.transaction;
        const sig = item.signature;
        if (!tr || !sig) {
          lastError = 'Each item needs transaction + signature';
          throw new Error('validation');
        }
        const {
          transactionId,
          senderId,
          receiverId,
          amountPaise,
          timestamp,
          senderPublicKey,
        } = tr;
        if (!transactionId || !senderId || !receiverId || amountPaise == null || !timestamp) {
          lastError = 'Invalid transaction shape';
          throw new Error('validation');
        }
        if (senderId !== myId && receiverId !== myId) {
          lastError = 'Transaction does not involve this user';
          throw new Error('validation');
        }

        const exists = await ProcessedTx.findOne({ transactionId }).session(session);
        if (exists) {
          results.push({ transactionId, status: 'duplicate' });
          continue;
        }

        const sender = await User.findById(senderId).session(session);
        const receiver = await User.findById(receiverId).session(session);
        if (!sender || !receiver) {
          lastError = 'Unknown sender or receiver';
          throw new Error('validation');
        }
        if (sender.publicKey !== senderPublicKey) {
          lastError = 'Sender public key mismatch';
          throw new Error('validation');
        }
        if (!verifyTxSignature(tr, sig)) {
          lastError = 'Invalid signature';
          throw new Error('validation');
        }

        const amt = Math.floor(Number(amountPaise));
        if (amt <= 0) {
          lastError = 'Invalid amount';
          throw new Error('validation');
        }
        if (sender.walletBalancePaise < amt) {
          results.push({ transactionId, status: 'insufficient_funds' });
          continue;
        }

        sender.walletBalancePaise -= amt;
        receiver.walletBalancePaise += amt;
        await sender.save({ session });
        await receiver.save({ session });
        await ProcessedTx.create(
          [{ transactionId, senderId, receiverId, amountPaise: amt, timestamp }],
          { session }
        );
        results.push({ transactionId, status: 'applied' });
      }
    });
  } catch (e) {
    if (e.message === 'validation') {
      return res.status(400).json({ error: lastError || 'Validation failed' });
    }
    console.error(e);
    return res.status(500).json({ error: 'Sync failed' });
  } finally {
    session.endSession();
  }

  const me = await User.findById(myId).lean();
  res.json({ results, walletBalancePaise: me?.walletBalancePaise ?? 0 });
});

export default router;

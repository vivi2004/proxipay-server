import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import authRoutes from './routes/auth.js';
import walletRoutes from './routes/wallet.js';
import syncRoutes from './routes/sync.js';
import dotenv from "dotenv";
dotenv.config();

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/health', (_req, res) => res.json({ ok: true }));

app.use('/auth', authRoutes);
app.use('/wallet', walletRoutes);
app.use('/sync', syncRoutes);

const port = Number(process.env.PORT) || 4000;
const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/proxipay';

mongoose
  .connect(uri, { serverSelectionTimeoutMS: 5000 })
  .then(() => {
    // Bind to all network interfaces so physical phones can reach the API via LAN IP.
    app.listen(port, '0.0.0.0', () => {
      console.log(`ProxiPay API listening on 0.0.0.0:${port}`);
    });
  })
  .catch((err) => {
    console.error('MongoDB connection error:', err);
    process.exit(1);
  });

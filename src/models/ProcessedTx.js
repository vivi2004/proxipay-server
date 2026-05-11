import mongoose from 'mongoose';

const processedTxSchema = new mongoose.Schema(
  {
    transactionId: { type: String, required: true, unique: true },
    senderId: { type: String, required: true },
    receiverId: { type: String, required: true },
    amountPaise: { type: Number, required: true },
    timestamp: { type: Number, required: true },
  },
  { timestamps: true }
);

export const ProcessedTx = mongoose.model('ProcessedTx', processedTxSchema);

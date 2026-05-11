import mongoose from 'mongoose';

const userSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    publicKey: { type: String, required: true },
    walletBalancePaise: { type: Number, required: true, default: 0, min: 0 },
  },
  { timestamps: true }
);

export const User = mongoose.model('User', userSchema);

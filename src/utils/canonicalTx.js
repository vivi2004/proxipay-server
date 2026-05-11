/** Must match mobile `canonicalTxString` byte-for-byte for signature verification. */
export function canonicalTxString(tr) {
  const { transactionId, senderId, receiverId, amountPaise, timestamp, senderPublicKey } = tr;
  return JSON.stringify({
    transactionId,
    senderId,
    receiverId,
    amountPaise,
    timestamp,
    senderPublicKey,
  });
}

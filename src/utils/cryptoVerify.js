import nacl from 'tweetnacl';
import naclUtil from 'tweetnacl-util';
import { canonicalTxString } from './canonicalTx.js';

const { decodeUTF8, decodeBase64 } = naclUtil;

export function verifyTxSignature(tr, signatureBase64) {
  const msg = decodeUTF8(canonicalTxString(tr));
  const sig = decodeBase64(signatureBase64);
  const pub = decodeBase64(tr.senderPublicKey);
  return nacl.sign.detached.verify(msg, sig, pub);
}

export function verifyAckSignature(ack, signatureBase64, receiverPublicKeyBase64) {
  const body = JSON.stringify({
    transactionId: ack.transactionId,
    receiverId: ack.receiverId,
    timestamp: ack.timestamp,
  });
  const msg = decodeUTF8(body);
  const sig = decodeBase64(signatureBase64);
  const pub = decodeBase64(receiverPublicKeyBase64);
  return nacl.sign.detached.verify(msg, sig, pub);
}

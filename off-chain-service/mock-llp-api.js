// Mock LLP API (ethers v6). Fail-closed: valid LLP address required;
// /api/deposit additionally requires LLP_OPERATOR_PRIVATE_KEY env (never commit it).
const express = require("express");
const crypto = require("crypto");
const { Server } = require("socket.io");
const http = require("http");
const { ethers } = require("ethers");
const RPC_URL = process.env.RPC_URL || "http://127.0.0.1:8545";
const LLP_ADDRESS = process.env.LLP_CONTRACT_ADDRESS || "";
const PORT = Number(process.env.PORT || 3001);
if (!ethers.isAddress(LLP_ADDRESS)) { console.error("LLP_CONTRACT_ADDRESS env must be valid"); process.exit(1); }
const app = express(); app.use(express.json({ limit: "64kb" }));
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: false } });
// In-memory mock ledger only; not persistent, not a bank record.
const payouts = new Map(); const payoutTx = new Set(); let nextPayoutId = 1;
const deposits = new Map();
function requireApiToken(req,res,next){
  const expected=process.env.LLP_API_TOKEN;
  if(!expected) return res.status(503).json({error:"LLP_API_TOKEN not configured"});
  const got=String(req.get("authorization")||"").replace(/^Bearer\s+/i,"");
  const a=Buffer.from(got), b=Buffer.from(expected);
  if(a.length!==b.length || !crypto.timingSafeEqual(a,b)) return res.status(401).json({error:"Unauthorized"});
  next();
}
const provider = new ethers.JsonRpcProvider(RPC_URL);
function llpContract() {
  const key = process.env.LLP_OPERATOR_PRIVATE_KEY;
  if (!key) return null;
  return new ethers.Contract(LLP_ADDRESS, ["function mintFromFiat(address user, uint256 amount) external"],
    new ethers.Wallet(key, provider));
}
app.post("/api/deposit", requireApiToken, async (req, res) => {
  const { user, amount, fiat } = req.body || {};
  if (!ethers.isAddress(user) || !amount || !fiat) return res.status(400).json({ error: "Invalid payload" });
  const idem = req.get("idempotency-key");
  if (!idem) return res.status(400).json({ error: "Idempotency-Key required" });
  const fingerprint = `${user}:${amount}:${fiat}`;
  if (deposits.has(idem)) {
    const prior = deposits.get(idem);
    if (prior.fingerprint !== fingerprint) return res.status(409).json({ error: "Idempotency-Key conflict" });
    return res.json(prior.result);
  }
  const llp = llpContract();
  if (!llp) return res.status(503).json({ error: "Operator key not configured" });
  try {
    const amountWei = ethers.parseUnits(String(amount), 18);
    if (amountWei <= 0n) return res.status(400).json({ error: "Amount must be positive" });
    const receipt = await (await llp.mintFromFiat(user, amountWei)).wait();

    const result={ txHash: receipt.hash, status: "confirmed" };
    deposits.set(idem,{fingerprint,result});
    res.json(result);
  } catch (err) { res.status(500).json({ error: err.message }); }
});
app.post("/api/payout", requireApiToken, (req, res) => {
  const { user, fiat, amountWei, txHash } = req.body || {};
  if (!ethers.isAddress(user) || !/^[A-Z]{3}$/.test(fiat || "") ||
      !/^[0-9]+$/.test(String(amountWei || "")) || BigInt(amountWei || 0) <= 0n ||
      !/^0x[0-9a-fA-F]{64}$/.test(txHash || ""))
    return res.status(400).json({ error: "Invalid payout event payload" });
  try {
    if (payoutTx.has(txHash)) throw new Error("duplicate");
    const id = nextPayoutId++; payoutTx.add(txHash);
    payouts.set(id, { user, fiat, amountWei: String(amountWei), status: "pending", txHash });
    io.emit("payoutStatus", { id, status: "pending", user, fiat });
    res.json({ payoutId: id, status: "pending" });
  } catch (err) { res.status(409).json({ error: "Duplicate or invalid payout" }); }
});
app.post("/api/payout/:id/confirm", requireApiToken, (req, res) => {
  const rec = payouts.get(Number(req.params.id));
  if (!rec || rec.status !== "pending") return res.status(404).json({ error: "Payout not found or already processed" });
  rec.status = "sent";
  io.emit("payoutStatus", { id: Number(req.params.id), status: "sent" });
  res.json({ status: "sent", id: Number(req.params.id) });
});
if (require.main === module) server.listen(PORT, () => console.log(`Mock LLP API on http://localhost:${PORT}`));
module.exports = { app, server };

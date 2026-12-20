// Ethers v6 FiatPayout monitor. Fail-closed on missing/invalid config.
const { ethers } = require("ethers");
const axios = require("axios");
const RPC_URL = process.env.RPC_URL || "http://127.0.0.1:8545";
const LLP_CONTRACT_ADDRESS = process.env.LLP_CONTRACT_ADDRESS || "";
const LLP_API_URL = process.env.LLP_API_URL || "http://localhost:3001/api/payout";
if (!ethers.isAddress(LLP_CONTRACT_ADDRESS)) {
  console.error("LLP_CONTRACT_ADDRESS env must be a valid deployed LLP address");
  process.exit(1);
}
const provider = new ethers.JsonRpcProvider(RPC_URL);
const llp = new ethers.Contract(LLP_CONTRACT_ADDRESS,
  ["event FiatPayout(address indexed user, string fiat, uint256 amount)"], provider);
console.log(`Monitoring LLP ${LLP_CONTRACT_ADDRESS} via ${RPC_URL}`);
llp.on("FiatPayout", async (user, fiat, amountWei, event) => {
  const txHash = event?.log?.transactionHash || event?.transactionHash;
  try {
    const r = await axios.post(LLP_API_URL, { user, fiat, amountWei: amountWei.toString(), txHash }, { timeout: 10000 });
    console.log(`Payout ${r.data.payoutId} created (${ethers.formatUnits(amountWei, 18)} ${fiat})`);
  } catch (e) { console.error("LLP API trigger failed:", e.message); }
});

// Local/testnet only. Refuses mainnet (chainId 1). No keys in code.
const { ethers, network } = require("hardhat");
async function deploy(name, args) {
  const c = await (await ethers.getContractFactory(name)).deploy(...args);
  await c.waitForDeployment();
  console.log(`${name}: ${await c.getAddress()}`);
  return c;
}
async function main() {
  const { chainId } = await ethers.provider.getNetwork();
  if (chainId === 1n) throw new Error("Refusing mainnet deploy");
  const signers = await ethers.getSigners();
  if (!signers.length) throw new Error("No deployer signer configured");
  let owners;
  if (process.env.DAO_OWNERS) {
    owners = process.env.DAO_OWNERS.split(",").map(s => s.trim()).filter(Boolean);
  } else if (network.name === "hardhat" || network.name === "localhost") {
    if (signers.length < 4) throw new Error("Local deploy needs 4 signers");
    owners = signers.slice(1, 4).map(s => s.address);
  } else {
    throw new Error("DAO_OWNERS env (3 comma-separated addresses) required off local network");
  }
  if (owners.length !== 3 || owners.some(a => !ethers.isAddress(a)) || new Set(owners.map(a=>a.toLowerCase())).size !== 3)
    throw new Error("DAO_OWNERS must be 3 distinct valid addresses");
  const multiSig = await deploy("MultiSigWallet", [owners, 2]);
  const glx = await deploy("ERC20Mock", ["GLX USD Settlement", "GLX", ethers.parseEther("1000000")]);
  const controller = await deploy("Controller", [await glx.getAddress(), await multiSig.getAddress()]);
  const llp = await deploy("LLP", [await glx.getAddress(), await multiSig.getAddress(), await controller.getAddress()]);
  const dpos = await deploy("DPoSValidator", [await glx.getAddress(), await multiSig.getAddress()]);
  // LLP authorization + token ownership: setAuthorizedMinter is multisig-only after
  // ownership transfer, so authorize via a multisig transaction in production.
  // For local MVP the deployer is not multisig owner; log the required follow-ups.
  await (await glx.transferOwnership(await controller.getAddress())).wait();
  console.log("Required multisig follow-up: Controller.setAuthorizedMinter(LLP,true); LLP.setOperator(operator,true)");
  console.log(JSON.stringify({network: network.name, chainId: chainId.toString(),
    multiSig: await multiSig.getAddress(), glx: await glx.getAddress(),
    controller: await controller.getAddress(), llp: await llp.getAddress(), dpos: await dpos.getAddress()}, null, 2));
}
main().catch(e => { console.error(e); process.exit(1); });

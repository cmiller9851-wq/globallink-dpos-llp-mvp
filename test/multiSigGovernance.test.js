const { expect } = require("chai");
describe("MultiSigWallet", function () {
  it("executes once and rejects re-execution", async function () {
    const [deployer,o1,o2,o3] = await ethers.getSigners();
    const target = await (await ethers.getContractFactory("TargetContract")).deploy();
    const multisig = await (await ethers.getContractFactory("MultiSigWallet")).deploy([o1.address,o2.address,o3.address],2);
    await deployer.sendTransaction({to: await multisig.getAddress(), value: ethers.parseEther("1")});
    await multisig.connect(o1).submitTransaction(await target.getAddress(), ethers.parseEther("1"), "0x");
    await multisig.connect(o2).confirmTransaction(0);
    await multisig.connect(o3).executeTransaction(0);
    expect(await ethers.provider.getBalance(await target.getAddress())).to.equal(ethers.parseEther("1"));
    await expect(multisig.connect(o3).executeTransaction(0)).to.be.revertedWith("MultiSig: Transaction already executed");
  });
});

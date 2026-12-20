const { expect } = require("chai");
describe("DPoSValidator + LLP + Controller", function () {
  let deployer, o1, o2, o3, user, glx, multisig, controller, llp, dpos;
  beforeEach(async function () {
    [deployer, o1, o2, o3, user] = await ethers.getSigners();
    multisig = await (await ethers.getContractFactory("MultiSigWallet")).deploy([o1.address,o2.address,o3.address],2);
    glx = await (await ethers.getContractFactory("ERC20Mock")).deploy("GLX USD Settlement","GLX",ethers.parseEther("1000000"));
    controller = await (await ethers.getContractFactory("Controller")).deploy(await glx.getAddress(), deployer.address);
    llp = await (await ethers.getContractFactory("LLP")).deploy(await glx.getAddress(), deployer.address, await controller.getAddress());
    dpos = await (await ethers.getContractFactory("DPoSValidator")).deploy(await glx.getAddress(), await multisig.getAddress());
    await controller.setAuthorizedMinter(await llp.getAddress(), true);
    await glx.transferOwnership(await controller.getAddress());
  });
  it("stakes, tracks producer, unstakes own stake only", async function () {
    await glx.transfer(user.address, ethers.parseEther("100"));
    await glx.connect(user).approve(await dpos.getAddress(), ethers.parseEther("100"));
    await dpos.connect(user).stake(ethers.parseEther("40"), o1.address);
    expect(await dpos.currentProducer()).to.equal(o1.address);
    await expect(dpos.connect(user).unstake(ethers.parseEther("41"))).to.be.reverted;
    await dpos.connect(user).unstake(ethers.parseEther("40"));
    expect(await glx.balanceOf(user.address)).to.equal(ethers.parseEther("100"));
  });
  it("LLP mintFromFiat is operator-gated; swapToFiat emits FiatPayout", async function () {
    await expect(llp.connect(user).mintFromFiat(user.address, 1000n)).to.be.revertedWith("LLP: not operator");
    await llp.mintFromFiat(user.address, ethers.parseEther("10"));
    await glx.connect(user).approve(await llp.getAddress(), ethers.parseEther("10"));
    await expect(llp.connect(user).swapToFiat(ethers.parseEther("10"), "USD"))
      .to.emit(llp, "FiatPayout").withArgs(user.address, "USD", ethers.parseEther("10"));
  });
  it("Controller rejects unauthorized minters", async function () {
    await expect(controller.connect(user).mint(user.address, 1n)).to.be.revertedWith("Controller: not authorized");
  });
});

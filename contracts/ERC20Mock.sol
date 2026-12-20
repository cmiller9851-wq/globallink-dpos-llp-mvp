// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.20;
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
/// @notice Test/MVP token. Minting is owner-only; deploy transfers ownership to Controller.
contract ERC20Mock is ERC20, Ownable {
    constructor(string memory name_, string memory symbol_, uint256 initialSupply)
        ERC20(name_, symbol_) Ownable(msg.sender) {
        require(initialSupply > 0, "ERC20Mock: supply required");
        _mint(msg.sender, initialSupply);
    }
    function mint(address to, uint256 amount) external onlyOwner {
        require(to != address(0), "ERC20Mock: invalid recipient");
        require(amount > 0, "ERC20Mock: amount required");
        _mint(to, amount);
    }
}

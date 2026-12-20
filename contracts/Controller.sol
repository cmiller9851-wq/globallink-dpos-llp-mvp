// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.20;
import "@openzeppelin/contracts/access/Ownable.sol";
interface IMintableToken { function mint(address to, uint256 amount) external; }
/// @notice Mint gate. Owner is the multisig admin; LLP must be explicitly authorized.
contract Controller is Ownable {
    IMintableToken public immutable token;
    mapping(address => bool) public authorizedMinters;
    event MinterUpdated(address indexed minter, bool authorized);
    event Minted(address indexed to, uint256 amount, address indexed caller);
    constructor(address token_, address admin) Ownable(admin) {
        require(token_ != address(0), "Controller: invalid token");
        require(admin != address(0), "Controller: invalid admin");
        token = IMintableToken(token_);
    }
    function setAuthorizedMinter(address minter, bool authorized) external onlyOwner {
        require(minter != address(0), "Controller: invalid minter");
        authorizedMinters[minter] = authorized;
        emit MinterUpdated(minter, authorized);
    }
    function mint(address to, uint256 amount) external {
        require(msg.sender == owner() || authorizedMinters[msg.sender], "Controller: not authorized");
        require(to != address(0), "Controller: invalid recipient");
        require(amount > 0, "Controller: amount required");
        token.mint(to, amount);
        emit Minted(to, amount, msg.sender);
    }
}

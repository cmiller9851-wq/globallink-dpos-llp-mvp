// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.20;
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
interface IController { function mint(address to, uint256 amount) external; }
/// @notice Local Liquidity Provider bridge (MVP, testnet/local only until audited).
/// mintFromFiat is operator/admin-only and mints through Controller.
/// swapToFiat escrows tokens in this contract and emits FiatPayout for off-chain processing;
/// the event alone is not proof any fiat was paid.
contract LLP is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;
    IERC20 public immutable token;
    IController public controller;
    mapping(address => bool) public operators;
    event FiatPayout(address indexed user, string fiat, uint256 amount);
    event FiatDeposit(address indexed user, uint256 amount);
    event OperatorUpdated(address indexed operator, bool authorized);
    event ControllerUpdated(address indexed controller);
    constructor(address token_, address admin, address controller_) Ownable(admin) {
        require(controller_ != address(0), "LLP: invalid controller");
        controller = IController(controller_);
        require(token_ != address(0), "LLP: invalid token");
        require(admin != address(0), "LLP: invalid admin");
        token = IERC20(token_);
    }
    function setController(address controller_) external onlyOwner {
        require(controller_ != address(0), "LLP: invalid controller");
        controller = IController(controller_);
        emit ControllerUpdated(controller_);
    }
    function setOperator(address operator, bool authorized) external onlyOwner {
        require(operator != address(0), "LLP: invalid operator");
        operators[operator] = authorized;
        emit OperatorUpdated(operator, authorized);
    }
    function mintFromFiat(address user, uint256 amount) external nonReentrant {
        require(msg.sender == owner() || operators[msg.sender], "LLP: not operator");
        require(address(controller) != address(0), "LLP: controller not set");
        require(user != address(0), "LLP: invalid user");
        require(amount > 0, "LLP: amount required");
        controller.mint(user, amount);
        emit FiatDeposit(user, amount);
    }
    function swapToFiat(uint256 amount, string calldata fiat) external nonReentrant {
        require(amount > 0, "LLP: amount required");
        require(bytes(fiat).length > 0 && bytes(fiat).length <= 8, "LLP: invalid fiat code");
        token.safeTransferFrom(msg.sender, address(this), amount);
        emit FiatPayout(msg.sender, fiat, amount);
    }
}

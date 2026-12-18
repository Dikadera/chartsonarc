// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/// @title ChartsOnArc Pro Access
/// @notice USDC subscriptions for ChartsOnArc's full SMC overlays and trade setups.
/// @dev Payments go directly from the buyer to the treasury. Prices are raw token
/// units; seeded prices assume a USDC token with six decimals. No administrator
/// function can change a user's expiry. Unsolicited token transfers are not handled.
contract ChartsAccess is Ownable2Step, Pausable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    /// @notice Subscription duration, raw USDC price, and purchase availability.
    struct Plan {
        uint64 duration;
        uint128 price;
        bool active;
    }

    /// @notice Payment token, fixed at deployment and never hardcoded to a chain.
    IERC20 public immutable usdc;

    /// @notice Recipient of subscription payments.
    address public treasury;

    /// @notice Plans indexed by sequential identifiers starting at zero.
    mapping(uint256 planId => Plan) public plans;

    /// @notice Number of created plans, including inactive plans.
    uint256 public planCount;

    mapping(address user => uint64 expiry) private _accessExpiries;

    error ZeroAddress();
    error InvalidTreasury(address treasury);
    error InvalidPlanId(uint256 planId);
    error InvalidDuration();
    error InvalidPrice();
    error InactivePlan(uint256 planId);
    error PriceExceedsMaximum(uint256 price, uint256 maxPrice);
    error ExpiryOverflow();
    error RenounceDisabled();
    error DurationBelowMinimum(uint256 duration, uint256 minDuration);

    event AccessPurchased(
        address indexed user,
        uint256 indexed planId,
        uint256 price,
        uint64 expiry
    );
    event PlanUpdated(uint256 indexed planId, uint64 duration, uint128 price, bool active);
    event TreasuryUpdated(address indexed previousTreasury, address indexed newTreasury);

    /// @param usdc_ Six-decimal USDC ERC-20 address (nonzero).
    /// @param initialOwner Initial administrator; ownership changes use two steps.
    /// @param initialTreasury Initial direct recipient of subscription payments.
    constructor(address usdc_, address initialOwner, address initialTreasury)
        Ownable(initialOwner)
    {
        if (usdc_ == address(0)) revert ZeroAddress();
        _setTreasury(initialTreasury);
        usdc = IERC20(usdc_);
        _setPlan(0, uint64(7 days), 2_000_000, true);
        _setPlan(1, uint64(30 days), 5_000_000, true);
    }

    /// @notice Buy Pro access for yourself, extending any unexpired subscription.
    /// @dev The buyer must approve this contract to spend the plan price first.
    /// Expiry updates and payment both revert if the token transfer fails.
    /// @param planId Active plan to purchase.
    /// @param maxPrice Highest acceptable price in raw USDC units.
    /// @param minDuration Shortest acceptable subscription duration in seconds.
    function purchase(uint256 planId, uint256 maxPrice, uint256 minDuration)
        external
        nonReentrant
        whenNotPaused
    {
        if (planId >= planCount) revert InvalidPlanId(planId);
        Plan memory plan = plans[planId];
        if (!plan.active) revert InactivePlan(planId);
        if (plan.price > maxPrice) revert PriceExceedsMaximum(plan.price, maxPrice);
        if (plan.duration < minDuration) revert DurationBelowMinimum(plan.duration, minDuration);

        uint256 currentExpiry = _accessExpiries[msg.sender];
        uint256 start = currentExpiry > block.timestamp ? currentExpiry : block.timestamp;
        // Check before addition and before narrowing to uint64.
        if (start > uint256(type(uint64).max) - plan.duration) revert ExpiryOverflow();
        uint64 expiry = uint64(start + plan.duration);
        _accessExpiries[msg.sender] = expiry;

        usdc.safeTransferFrom(msg.sender, treasury, plan.price);
        emit AccessPurchased(msg.sender, planId, plan.price, expiry);
    }

    /// @notice Whether the user's Pro subscription is currently valid.
    /// @dev Pausing stops purchases, not existing access.
    function hasAccess(address user) external view returns (bool) {
        return _accessExpiries[user] > block.timestamp;
    }

    /// @notice Unix timestamp when a user's subscription expires; zero if never purchased.
    function accessExpiry(address user) external view returns (uint64) {
        return _accessExpiries[user];
    }

    /// @notice Update an existing plan or append one at planCount.
    /// @dev Changes affect future purchases only, never existing user expiries.
    function setPlan(uint256 planId, uint64 duration, uint128 price, bool active)
        external
        onlyOwner
    {
        _setPlan(planId, duration, price, active);
    }

    /// @notice Change the direct recipient of future payments.
    /// @dev This contract cannot be its own treasury, keeping purchases non-custodial.
    function setTreasury(address newTreasury) external onlyOwner {
        _setTreasury(newTreasury);
    }

    /// @notice Stop new purchases without invalidating existing access.
    function pause() external onlyOwner {
        _pause();
    }

    /// @notice Resume purchases.
    function unpause() external onlyOwner {
        _unpause();
    }

    function renounceOwnership() public pure override {
        revert RenounceDisabled();
    }

    function _setPlan(uint256 planId, uint64 duration, uint128 price, bool active) private {
        if (planId > planCount) revert InvalidPlanId(planId);
        if (duration == 0) revert InvalidDuration();
        if (price == 0) revert InvalidPrice();
        if (planId == planCount) ++planCount;
        plans[planId] = Plan({duration: duration, price: price, active: active});
        emit PlanUpdated(planId, duration, price, active);
    }

    function _setTreasury(address newTreasury) private {
        if (newTreasury == address(0)) revert ZeroAddress();
        if (newTreasury == address(this)) revert InvalidTreasury(newTreasury);
        address previousTreasury = treasury;
        treasury = newTreasury;
        emit TreasuryUpdated(previousTreasury, newTreasury);
    }
}

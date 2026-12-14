// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title AIAccountEscrow
 * @notice Production-ready non-custodial USDT escrow for ClaudeHub (BSC / Polygon).
 *         - Uses OpenZeppelin SafeERC20 & ReentrancyGuard
 *         - Arbitrator can ONLY resolve orders explicitly marked Disputed by the buyer
 *         - Launch Month Promo: 0% platform fee (configurable up to 5% max cap)
 *         - Automatic payout on completion or 60-minute timeout
 */
contract AIAccountEscrow is ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum OrderStatus {
        Funded,      // Buyer locked USDT in contract
        Delivered,   // Seller delivered credentials; 60-minute verification countdown active
        Completed,   // Funds released (95% seller, 5% platform)
        Disputed,    // Buyer raised dispute with video proof; frozen for arbitrator
        Refunded     // Arbitrator refunded 100% to buyer
    }

    struct Order {
        uint256 id;
        address buyer;
        address seller;
        uint256 amount;
        string listingId;
        OrderStatus status;
        uint256 createdAt;
        uint256 deliveredAt;
        string disputeEvidenceUrl;
    }

    IERC20 public immutable usdt;
    address public arbitrator;
    address public feeRecipient;
    uint256 public feeBps = 0; // 0% during Launch Month Promo
    uint256 public constant MAX_FEE_BPS = 500; // Hard cap: 5.00% max
    uint256 public constant VERIFY_WINDOW = 60 minutes;
    uint256 public constant DELIVERY_TIMEOUT = 24 hours;

    uint256 public nextOrderId = 1;
    mapping(uint256 => Order) public orders;

    modifier onlyArbitrator() {
        require(msg.sender == arbitrator, "Only arbitrator");
        _;
    }

    event OrderCreated(uint256 indexed orderId, address indexed buyer, address indexed seller, uint256 amount, string listingId);
    event OrderDelivered(uint256 indexed orderId, uint256 deliveredAt);
    event OrderCompleted(uint256 indexed orderId, uint256 sellerPayout, uint256 platformFee);
    event OrderDisputed(uint256 indexed orderId, address indexed buyer, string evidenceUrl);
    event OrderRefunded(uint256 indexed orderId, address indexed buyer, uint256 amount);
    event OrderCancelled(uint256 indexed orderId, address indexed buyer, uint256 amount);

    constructor(address _usdt, address _feeRecipient) {
        require(_usdt != address(0) && _feeRecipient != address(0), "Invalid address");
        usdt = IERC20(_usdt);
        arbitrator = msg.sender;
        feeRecipient = _feeRecipient;
    }

    function createOrder(address _seller, uint256 _amount, string calldata _listingId)
        external
        nonReentrant
        returns (uint256 orderId)
    {
        require(_seller != address(0) && _seller != msg.sender, "Invalid seller");
        require(_amount > 0, "Amount must be > 0");

        usdt.safeTransferFrom(msg.sender, address(this), _amount);

        orderId = nextOrderId++;
        orders[orderId] = Order({
            id: orderId,
            buyer: msg.sender,
            seller: _seller,
            amount: _amount,
            listingId: _listingId,
            status: OrderStatus.Funded,
            createdAt: block.timestamp,
            deliveredAt: 0,
            disputeEvidenceUrl: ""
        });

        emit OrderCreated(orderId, msg.sender, _seller, _amount, _listingId);
    }

    function markDelivered(uint256 _orderId) external {
        Order storage order = orders[_orderId];
        require(order.id != 0, "Order not found");
        require(msg.sender == order.seller, "Only seller");
        require(order.status == OrderStatus.Funded, "Invalid status");

        order.status = OrderStatus.Delivered;
        order.deliveredAt = block.timestamp;

        emit OrderDelivered(_orderId, block.timestamp);
    }

    function confirmDelivery(uint256 _orderId) external nonReentrant {
        Order storage order = orders[_orderId];
        require(order.id != 0, "Order not found");
        require(
            order.status == OrderStatus.Delivered || order.status == OrderStatus.Funded,
            "Cannot confirm in current status"
        );

        bool isBuyer = msg.sender == order.buyer;
        bool isTimeout = order.status == OrderStatus.Delivered &&
            block.timestamp >= order.deliveredAt + VERIFY_WINDOW;

        require(isBuyer || isTimeout, "Only buyer or after 60m timeout");

        _releaseFunds(order);
    }

    function raiseDispute(uint256 _orderId, string calldata _evidenceUrl) external {
        Order storage order = orders[_orderId];
        require(order.id != 0, "Order not found");
        require(msg.sender == order.buyer, "Only buyer");
        require(
            order.status == OrderStatus.Funded || order.status == OrderStatus.Delivered,
            "Cannot dispute in current status"
        );
        if (order.status == OrderStatus.Delivered) {
            require(block.timestamp < order.deliveredAt + VERIFY_WINDOW, "Verification window expired");
        }
        require(bytes(_evidenceUrl).length > 0, "Evidence URL required");

        order.status = OrderStatus.Disputed;
        order.disputeEvidenceUrl = _evidenceUrl;

        emit OrderDisputed(_orderId, msg.sender, _evidenceUrl);
    }

    /**
     * @notice Buyer can self-refund 100% if seller fails to deliver within 24 hours.
     *         Prevents funds from ever getting permanently stuck in the contract.
     */
    function cancelUnfulfilledOrder(uint256 _orderId) external nonReentrant {
        Order storage order = orders[_orderId];
        require(order.id != 0, "Order not found");
        require(msg.sender == order.buyer, "Only buyer");
        require(order.status == OrderStatus.Funded, "Order already delivered or closed");
        require(block.timestamp >= order.createdAt + DELIVERY_TIMEOUT, "Delivery window not expired");

        order.status = OrderStatus.Refunded;
        usdt.safeTransfer(order.buyer, order.amount);

        emit OrderCancelled(_orderId, order.buyer, order.amount);
    }

    function resolveDispute(uint256 _orderId, bool _refundToBuyer) external onlyArbitrator nonReentrant {
        Order storage order = orders[_orderId];
        require(order.id != 0, "Order not found");
        require(order.status == OrderStatus.Disputed, "Order not disputed");

        if (_refundToBuyer) {
            order.status = OrderStatus.Refunded;
            usdt.safeTransfer(order.buyer, order.amount);
            emit OrderRefunded(_orderId, order.buyer, order.amount);
        } else {
            _releaseFunds(order);
        }
    }

    function _releaseFunds(Order storage order) internal {
        order.status = OrderStatus.Completed;
        uint256 fee = (order.amount * feeBps) / 10000;
        uint256 sellerPayout = order.amount - fee;

        usdt.safeTransfer(order.seller, sellerPayout);
        if (fee > 0) {
            usdt.safeTransfer(feeRecipient, fee);
        }

        emit OrderCompleted(order.id, sellerPayout, fee);
    }

    function updateArbitrator(address _newArbitrator) external onlyArbitrator {
        require(_newArbitrator != address(0), "Invalid address");
        arbitrator = _newArbitrator;
    }

    function updateFeeRecipient(address _newRecipient) external onlyArbitrator {
        require(_newRecipient != address(0), "Invalid address");
        feeRecipient = _newRecipient;
    }

    function updateFeeBps(uint256 _newFeeBps) external onlyArbitrator {
        require(_newFeeBps <= MAX_FEE_BPS, "Exceeds 5% hard cap");
        feeBps = _newFeeBps;
    }
}

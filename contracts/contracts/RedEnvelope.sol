// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

contract RedEnvelope {
    struct Envelope {
        address creator;
        uint256 totalAmount;
        uint256 remainingAmount;
        uint256 totalShares;
        uint256 claimedShares;
        uint256 expiresAt;
        bool canceled;
    }

    uint256 public nextEnvelopeId;
    mapping(uint256 => Envelope) public envelopes;
    mapping(uint256 => mapping(address => bool)) public claimed;

    event EnvelopeCreated(
        uint256 indexed id,
        address indexed creator,
        uint256 totalAmount,
        uint256 totalShares,
        uint256 expiresAt
    );

    event EnvelopeClaimed(
        uint256 indexed id,
        address indexed claimer,
        uint256 amount,
        uint256 claimedShares,
        uint256 remainingAmount
    );

    event EnvelopeFinished(uint256 indexed id);

    event EnvelopeRefunded(
        uint256 indexed id,
        address indexed creator,
        uint256 amount
    );

    error AlreadyClaimed();
    error NoSharesLeft();
    error EnvelopeExpired();
    error NotCreator();
    error NothingToRefund();
    error EnvelopeCanceled();
    error InvalidParams();

    /// @notice 创建红包
    /// @param totalShares 总份数
    /// @param duration 有效期（秒）
    function createEnvelope(
        uint256 totalShares,
        uint256 duration
    ) external payable returns (uint256 id) {
        if (msg.value == 0 || totalShares == 0 || duration == 0) {
            revert InvalidParams();
        }

        id = nextEnvelopeId++;
        uint256 expiresAt = block.timestamp + duration;

        envelopes[id] = Envelope({
            creator: msg.sender,
            totalAmount: msg.value,
            remainingAmount: msg.value,
            totalShares: totalShares,
            claimedShares: 0,
            expiresAt: expiresAt,
            canceled: false
        });

        emit EnvelopeCreated(id, msg.sender, msg.value, totalShares, expiresAt);
    }

    /// @notice 抢红包
    function claim(uint256 id) external {
        Envelope storage env = envelopes[id];

        if (env.creator == address(0)) revert InvalidParams();
        if (env.canceled) revert EnvelopeCanceled();
        if (block.timestamp > env.expiresAt) revert EnvelopeExpired();
        if (env.claimedShares >= env.totalShares || env.remainingAmount == 0) {
            // 红包已经被抢完
            revert NoSharesLeft();
        }
        if (claimed[id][msg.sender]) revert AlreadyClaimed();

        claimed[id][msg.sender] = true;

        // 固定金额：平均值
        uint256 amount;
        // 最后一份：拿走全部剩余，避免残值
        if (env.claimedShares + 1 == env.totalShares) {
            amount = env.remainingAmount;
        } else {
            amount = env.totalAmount / env.totalShares;
        }

        // 防止除法导致 amount 为 0（极端情况）
        if (amount == 0 || amount > env.remainingAmount) {
            revert InvalidParams();
        }

        env.claimedShares += 1;
        env.remainingAmount -= amount;

        // 状态更新完成后再转账，防重入
        (bool ok, ) = msg.sender.call{value: amount}("");
        require(ok, "Transfer failed");

        emit EnvelopeClaimed(
            id,
            msg.sender,
            amount,
            env.claimedShares,
            env.remainingAmount
        );

        if (env.claimedShares == env.totalShares || env.remainingAmount == 0) {
            emit EnvelopeFinished(id);
        }
    }

    /// @notice 过期后退回剩余金额，避免合约里卡钱
    function refund(uint256 id) external {
        Envelope storage env = envelopes[id];

        if (env.creator == address(0)) revert InvalidParams();
        if (msg.sender != env.creator) revert NotCreator();
        if (env.canceled) revert EnvelopeCanceled();
        if (block.timestamp <= env.expiresAt) revert EnvelopeExpired();

        uint256 amount = env.remainingAmount;
        if (amount == 0) revert NothingToRefund();

        env.remainingAmount = 0;
        env.canceled = true;

        (bool ok, ) = msg.sender.call{value: amount}("");
        require(ok, "Refund failed");

        emit EnvelopeRefunded(id, msg.sender, amount);
    }

    /// @notice 简单的状态查询，前端可以用来判断文案
    function hasClaimed(uint256 id, address user) external view returns (bool) {
        return claimed[id][user];
    }

    function getEnvelope(uint256 id) external view returns (Envelope memory) {
        return envelopes[id];
    }
}

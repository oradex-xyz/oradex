// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// @title OradexRecorder
/// @notice Public, permissionless log of what a lending market's price oracle said, next to a Uniswap v3 pool's time-weighted
///         average and a Chainlink-style reference feed, all read in the same transaction.
/// @dev No owner, no admin, no fee, no pause, no upgrade. Nothing is stored but a timestamp per source set and two counters:
///      the readings themselves are events. A market is a Morpho Blue market id; its oracle comes from Morpho itself
///      (idToMarketParams), never from the caller. The caller chooses which pool and which feed to compare against; the pool must be
///      a canonical pool of the configured Uniswap v3 factory that holds the market's collateral token. Because the rate limit is
///      kept per (market, pool, feed), a reading against an odd feed cannot hold back a reading against another one.
contract OradexRecorder {
    // ------------------------------------------------------------------------------------------------------------------------
    // Configuration (constructor, immutable)
    // ------------------------------------------------------------------------------------------------------------------------

    /// @notice Morpho Blue singleton whose markets are read.
    address public immutable MORPHO;
    /// @notice Uniswap v3 factory; a pool is accepted only when this factory names it for its own token0, token1 and fee.
    address public immutable V3_FACTORY;
    /// @notice Contract answering arbBlockNumber() (ArbSys at 0x64 on Robinhood Chain). Zero means block.number is used.
    address public immutable BLOCK_SOURCE;
    /// @notice Seconds of the pool average (observe([window, 0])).
    uint32 public immutable TWAP_WINDOW;
    /// @notice Minimum seconds between two readings of the same (market, pool, feed).
    uint32 public immutable MIN_GAP;
    /// @notice Gas forwarded to each outside read (oracle, pool, feed). A reading is refused when less than this is available,
    ///         so a caller can never starve a read to make it look failed.
    uint32 public immutable READ_GAS;

    // ------------------------------------------------------------------------------------------------------------------------
    // State
    // ------------------------------------------------------------------------------------------------------------------------

    /// @notice Last reading time per source key = keccak256(abi.encode(marketId, pool, feed)).
    mapping(bytes32 => uint64) public lastReadingAt;
    /// @notice Readings per market id.
    mapping(bytes32 => uint32) public readingsOf;
    /// @notice All readings ever recorded.
    uint64 public totalReadings;

    // ------------------------------------------------------------------------------------------------------------------------
    // Types, events, errors
    // ------------------------------------------------------------------------------------------------------------------------

    uint8 internal constant ORACLE_OK = 1;
    uint8 internal constant TWAP_OK = 2;
    uint8 internal constant FEED_OK = 4;

    struct Snapshot {
        address oracle;
        address collateral;
        address loan;
        uint256 oraclePrice;
        int24 twapTick;
        uint128 harmonicLiquidity;
        int256 feedAnswer;
        uint256 feedUpdatedAt;
        uint8 feedDecimals;
        uint8 flags;
        uint64 l2Block;
    }

    /// @notice One reading. flags: 1 = oracle answered, 2 = pool average answered, 4 = feed answered. A field whose flag is
    ///         off is zero. time is the block timestamp. twapTick is the arithmetic mean tick of the pool over TWAP_WINDOW (price of token0 in token1 is
    ///         1.0001^tick, before decimals). harmonicLiquidity is the pool's harmonic mean in-range liquidity over the same window.
    event Reading(
        bytes32 indexed marketId,
        bytes32 indexed sourceKey,
        address indexed oracle,
        uint256 oraclePrice,
        address pool,
        int24 twapTick,
        uint128 harmonicLiquidity,
        address feed,
        int256 feedAnswer,
        uint256 feedUpdatedAt,
        uint8 feedDecimals,
        uint8 flags,
        uint64 l2Block,
        uint64 time
    );

    error UnknownMarket(bytes32 marketId);
    error PoolNotCanonical(address pool);
    error PoolWithoutCollateral(address pool, address collateral);
    error FeedHasNoCode(address feed);
    error TooSoon(bytes32 sourceKey, uint64 nextAt);
    error NotEnoughGas();
    error LengthMismatch();
    error BadConfig();

    constructor(address morpho, address v3Factory, address blockSource, uint32 twapWindow, uint32 minGap, uint32 readGas) {
        if (morpho.code.length == 0 || v3Factory.code.length == 0) revert BadConfig();
        if (twapWindow < 60 || twapWindow > 1 days || minGap < 60 || minGap > 1 days) revert BadConfig();
        if (readGas < 50_000 || readGas > 2_000_000) revert BadConfig();
        MORPHO = morpho;
        V3_FACTORY = v3Factory;
        BLOCK_SOURCE = blockSource;
        TWAP_WINDOW = twapWindow;
        MIN_GAP = minGap;
        READ_GAS = readGas;
    }

    // ------------------------------------------------------------------------------------------------------------------------
    // Writes
    // ------------------------------------------------------------------------------------------------------------------------

    /// @notice Records one reading of `marketId` against `pool` (zero for none) and `feed` (zero for none). Anyone may call.
    function record(bytes32 marketId, address pool, address feed) external returns (bytes32 sourceKey) {
        sourceKey = keyOf(marketId, pool, feed);
        uint64 last = lastReadingAt[sourceKey];
        if (last != 0 && block.timestamp < uint256(last) + MIN_GAP) revert TooSoon(sourceKey, last + MIN_GAP);
        Snapshot memory s = _snapshot(marketId, pool, feed);
        _store(marketId, sourceKey, pool, feed, s);
    }

    /// @notice Records several readings; an entry that is too soon is skipped instead of reverting the batch. Other refusals
    ///         (unknown market, wrong pool, missing gas) revert, because they mean the batch itself is wrong.
    /// @return recorded how many readings were stored.
    function recordMany(bytes32[] calldata marketIds, address[] calldata pools, address[] calldata feeds) external returns (uint256 recorded) {
        uint256 n = marketIds.length;
        if (pools.length != n || feeds.length != n) revert LengthMismatch();
        for (uint256 i; i < n; ++i) {
            bytes32 sourceKey = keyOf(marketIds[i], pools[i], feeds[i]);
            uint64 last = lastReadingAt[sourceKey];
            if (last != 0 && block.timestamp < uint256(last) + MIN_GAP) continue;
            Snapshot memory s = _snapshot(marketIds[i], pools[i], feeds[i]);
            _store(marketIds[i], sourceKey, pools[i], feeds[i], s);
            ++recorded;
        }
    }

    // ------------------------------------------------------------------------------------------------------------------------
    // Views
    // ------------------------------------------------------------------------------------------------------------------------

    /// @notice What record() would store right now, without storing it and without the time gap.
    function read(bytes32 marketId, address pool, address feed) external view returns (Snapshot memory) {
        return _snapshot(marketId, pool, feed);
    }

    /// @notice Source key of a (market, pool, feed) set.
    function keyOf(bytes32 marketId, address pool, address feed) public pure returns (bytes32) {
        return keccak256(abi.encode(marketId, pool, feed));
    }

    /// @notice Earliest time record() accepts this set again (0 = now).
    function nextReadingAt(bytes32 marketId, address pool, address feed) external view returns (uint64) {
        uint64 last = lastReadingAt[keyOf(marketId, pool, feed)];
        if (last == 0) return 0;
        uint64 next = last + MIN_GAP;
        return block.timestamp >= next ? 0 : next;
    }

    // ------------------------------------------------------------------------------------------------------------------------
    // Internals
    // ------------------------------------------------------------------------------------------------------------------------

    function _store(bytes32 marketId, bytes32 sourceKey, address pool, address feed, Snapshot memory s) internal {
        lastReadingAt[sourceKey] = uint64(block.timestamp);
        unchecked {
            readingsOf[marketId] += 1;
            totalReadings += 1;
        }
        emit Reading(
            marketId, sourceKey, s.oracle, s.oraclePrice, pool, s.twapTick, s.harmonicLiquidity, feed, s.feedAnswer, s.feedUpdatedAt, s.feedDecimals, s.flags, s.l2Block, uint64(block.timestamp)
        );
    }

    function _snapshot(bytes32 marketId, address pool, address feed) internal view returns (Snapshot memory s) {
        (s.loan, s.collateral, s.oracle) = _market(marketId);
        if (pool != address(0)) _checkPool(pool, s.collateral);
        if (feed != address(0) && feed.code.length == 0) revert FeedHasNoCode(feed);

        // 1. Oracle price (Morpho scale: collateral priced in loan token, 1e36 adjusted for decimals).
        (bool ok, bytes memory ret) = _read(s.oracle, abi.encodeWithSelector(0xa035b1fe), 32);
        if (ok && ret.length >= 32) {
            s.oraclePrice = abi.decode(ret, (uint256));
            s.flags |= ORACLE_OK;
        }

        // 2. Pool average over TWAP_WINDOW.
        if (pool != address(0)) {
            uint32[] memory ago = new uint32[](2);
            ago[0] = TWAP_WINDOW;
            (ok, ret) = _read(pool, abi.encodeWithSelector(0x883bdbfd, ago), 256);
            if (ok && ret.length == 256) {
                (int56[] memory ticks, uint160[] memory spl) = abi.decode(ret, (int56[], uint160[]));
                if (ticks.length == 2 && spl.length == 2) {
                    int56 delta = ticks[1] - ticks[0];
                    int56 w = int56(uint56(TWAP_WINDOW));
                    int24 mean = int24(delta / w);
                    if (delta < 0 && (delta % w != 0)) mean--;
                    s.twapTick = mean;
                    uint160 splDelta = spl[1] - spl[0];
                    if (splDelta != 0) {
                        uint256 h = (uint256(TWAP_WINDOW) * type(uint160).max) / (uint256(splDelta) << 32);
                        s.harmonicLiquidity = h > type(uint128).max ? type(uint128).max : uint128(h);
                    }
                    s.flags |= TWAP_OK;
                }
            }
        }

        // 3. Reference feed: latestRoundData() and decimals().
        if (feed != address(0)) {
            (ok, ret) = _read(feed, abi.encodeWithSelector(0xfeaf968c), 160);
            (bool okD, bytes memory retD) = _read(feed, abi.encodeWithSelector(0x313ce567), 32);
            if (ok && ret.length == 160 && okD && retD.length >= 32) {
                (, int256 answer,, uint256 updatedAt,) = abi.decode(ret, (uint80, int256, uint256, uint256, uint80));
                uint256 dec = abi.decode(retD, (uint256));
                if (dec <= 36) {
                    s.feedAnswer = answer;
                    s.feedUpdatedAt = updatedAt;
                    s.feedDecimals = uint8(dec);
                    s.flags |= FEED_OK;
                }
            }
        }

        s.l2Block = _blockNumber();
    }

    /// Market params from Morpho; reverts for an id Morpho never created.
    function _market(bytes32 marketId) internal view returns (address loan, address collateral, address oracle) {
        (bool ok, bytes memory ret) = MORPHO.staticcall(abi.encodeWithSelector(0x2c3c9157, marketId));
        if (!ok || ret.length < 160) revert UnknownMarket(marketId);
        uint256 lltv;
        (loan, collateral, oracle,, lltv) = abi.decode(ret, (address, address, address, address, uint256));
        if (oracle == address(0) && loan == address(0) && collateral == address(0) && lltv == 0) revert UnknownMarket(marketId);
    }

    /// The pool must be the factory's own pool for its token0/token1/fee, and hold the collateral token.
    function _checkPool(address pool, address collateral) internal view {
        if (pool.code.length == 0) revert PoolNotCanonical(pool);
        (bool ok0, bytes memory r0) = _read(pool, abi.encodeWithSelector(0x0dfe1681), 32); // token0()
        (bool ok1, bytes memory r1) = _read(pool, abi.encodeWithSelector(0xd21220a7), 32); // token1()
        (bool okF, bytes memory rF) = _read(pool, abi.encodeWithSelector(0xddca3f43), 32); // fee()
        if (!ok0 || !ok1 || !okF || r0.length < 32 || r1.length < 32 || rF.length < 32) revert PoolNotCanonical(pool);
        uint256 t0w = abi.decode(r0, (uint256));
        uint256 t1w = abi.decode(r1, (uint256));
        uint256 feeW = abi.decode(rF, (uint256));
        if (t0w >> 160 != 0 || t1w >> 160 != 0 || feeW >> 24 != 0) revert PoolNotCanonical(pool);
        address t0 = address(uint160(t0w));
        address t1 = address(uint160(t1w));
        (bool okP, bytes memory rP) = _read(V3_FACTORY, abi.encodeWithSelector(0x1698ee82, t0, t1, uint24(feeW)), 32); // getPool
        if (!okP || rP.length < 32 || abi.decode(rP, (address)) != pool) revert PoolNotCanonical(pool);
        if (t0 != collateral && t1 != collateral) revert PoolWithoutCollateral(pool, collateral);
    }

    /// staticcall with a fixed gas allowance and at most `maxOut` bytes of answer copied. Refuses to run when the transaction
    /// cannot give the read its full allowance (EIP-150 keeps 1/64 back), so a failed read always means the target failed.
    function _read(address target, bytes memory data, uint256 maxOut) internal view returns (bool ok, bytes memory out) {
        uint256 g = READ_GAS;
        if (gasleft() < g + (g / 63) + 10_000) revert NotEnoughGas();
        uint256 size;
        assembly ("memory-safe") {
            ok := staticcall(g, target, add(data, 0x20), mload(data), 0, 0)
            size := returndatasize()
        }
        if (size > maxOut) size = maxOut;
        out = new bytes(size);
        assembly ("memory-safe") {
            returndatacopy(add(out, 0x20), 0, size)
        }
    }

    function _blockNumber() internal view returns (uint64) {
        if (BLOCK_SOURCE == address(0)) return uint64(block.number);
        // capped: a block source that misbehaves (or a fork where the precompile reads as INVALID) cannot eat the transaction
        (bool ok, bytes memory ret) = BLOCK_SOURCE.staticcall{gas: 50_000}(abi.encodeWithSelector(0xa3b1b31d)); // arbBlockNumber()
        if (!ok || ret.length < 32) return uint64(block.number);
        return uint64(abi.decode(ret, (uint256)));
    }
}

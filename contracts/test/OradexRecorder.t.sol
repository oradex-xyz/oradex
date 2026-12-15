// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {OradexRecorder} from "../src/OradexRecorder.sol";
import "./Mocks.sol";

contract OradexBase is Test {
    OradexRecorder rec;
    MockMorpho morpho;
    MockFactory factory;
    MockPool pool;
    MockOracle oracle;
    MockFeed feed;
    MockArbSys arb;
    address constant LOAN = address(0x1001);
    address constant COLL = address(0x2002);
    address constant OTHER = address(0x3003);
    bytes32 constant ID = keccak256("market-1");
    uint32 constant WINDOW = 1800;
    uint32 constant GAP = 3000;
    uint32 constant READ_GAS = 250_000;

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

    function setUp() public virtual {
        vm.warp(1_765_000_000);
        morpho = new MockMorpho();
        factory = new MockFactory();
        arb = new MockArbSys();
        arb.setOffset(1_000_000);
        // COLL sorts after LOAN, so token0 = LOAN, token1 = COLL
        pool = new MockPool(LOAN, COLL, 500);
        factory.register(LOAN, COLL, 500, address(pool));
        pool.setCumulatives(0, int56(int256(uint256(WINDOW))) * 12_000, 1 << 100, (1 << 100) + (uint160(WINDOW) << 128) / 5e18);
        oracle = new MockOracle(126e24);
        feed = new MockFeed(128_14570839, block.timestamp - 60, 8);
        morpho.set(ID, LOAN, COLL, address(oracle), 0.77e18);
        rec = new OradexRecorder(address(morpho), address(factory), address(arb), WINDOW, GAP, READ_GAS);
    }
}

contract OradexRecorderTest is OradexBase {
    function test_selectorsMatchInterfaces() public pure {
        assertEq(bytes4(keccak256("idToMarketParams(bytes32)")), bytes4(0x2c3c9157));
        assertEq(bytes4(keccak256("observe(uint32[])")), bytes4(0x883bdbfd));
        assertEq(bytes4(keccak256("getPool(address,address,uint24)")), bytes4(0x1698ee82));
        assertEq(bytes4(keccak256("latestRoundData()")), bytes4(0xfeaf968c));
        assertEq(bytes4(keccak256("arbBlockNumber()")), bytes4(0xa3b1b31d));
        assertEq(bytes4(keccak256("price()")), bytes4(0xa035b1fe));
    }

    function test_constructorRefusesBadConfig() public {
        vm.expectRevert(OradexRecorder.BadConfig.selector);
        new OradexRecorder(address(0x1234), address(factory), address(0), WINDOW, GAP, READ_GAS);
        vm.expectRevert(OradexRecorder.BadConfig.selector);
        new OradexRecorder(address(morpho), address(factory), address(0), 10, GAP, READ_GAS);
        vm.expectRevert(OradexRecorder.BadConfig.selector);
        new OradexRecorder(address(morpho), address(factory), address(0), WINDOW, 2 days, READ_GAS);
        vm.expectRevert(OradexRecorder.BadConfig.selector);
        new OradexRecorder(address(morpho), address(factory), address(0), WINDOW, GAP, 10_000);
    }

    function test_recordAllThreeSources() public {
        bytes32 key = rec.keyOf(ID, address(pool), address(feed));
        uint128 h = rec.read(ID, address(pool), address(0)).harmonicLiquidity;
        vm.expectEmit(true, true, true, true);
        emit Reading(ID, key, address(oracle), 126e24, address(pool), 12_000, h, address(feed), 128_14570839, block.timestamp - 60, 8, 7, uint64(block.number + 1_000_000), uint64(block.timestamp));
        rec.record(ID, address(pool), address(feed));
        assertEq(rec.totalReadings(), 1);
        assertEq(rec.readingsOf(ID), 1);
        assertEq(rec.lastReadingAt(key), block.timestamp);
    }

    function test_readMatchesRecordWithoutStoring() public view {
        OradexRecorder.Snapshot memory s = rec.read(ID, address(pool), address(feed));
        assertEq(s.oracle, address(oracle));
        assertEq(s.collateral, COLL);
        assertEq(s.loan, LOAN);
        assertEq(s.oraclePrice, 126e24);
        assertEq(s.twapTick, 12_000);
        assertApproxEqRel(uint256(s.harmonicLiquidity), 5e18, 1e12);
        assertEq(s.feedAnswer, 128_14570839);
        assertEq(s.feedDecimals, 8);
        assertEq(s.flags, 7);
        assertEq(rec.totalReadings(), 0);
    }

    function test_oracleOnly() public {
        rec.record(ID, address(0), address(0));
        OradexRecorder.Snapshot memory s = rec.read(ID, address(0), address(0));
        assertEq(s.flags, 1);
        assertEq(s.twapTick, 0);
        assertEq(s.feedAnswer, 0);
    }

    function test_tooSoonSameSources() public {
        rec.record(ID, address(pool), address(feed));
        bytes32 key = rec.keyOf(ID, address(pool), address(feed));
        vm.warp(block.timestamp + GAP - 1);
        vm.expectRevert(abi.encodeWithSelector(OradexRecorder.TooSoon.selector, key, uint64(block.timestamp + 1)));
        rec.record(ID, address(pool), address(feed));
        assertEq(rec.nextReadingAt(ID, address(pool), address(feed)), block.timestamp + 1);
        vm.warp(block.timestamp + 1);
        assertEq(rec.nextReadingAt(ID, address(pool), address(feed)), 0);
        rec.record(ID, address(pool), address(feed));
        assertEq(rec.readingsOf(ID), 2);
    }

    /// A reading against an odd feed must never hold back the reading against the real feed (no squatting).
    function test_otherSourcesAreNotBlocked() public {
        MockFeed odd = new MockFeed(1, 1, 8);
        rec.record(ID, address(0), address(odd));
        rec.record(ID, address(pool), address(feed));
        rec.record(ID, address(0), address(0));
        assertEq(rec.readingsOf(ID), 3);
    }

    function test_unknownMarket() public {
        bytes32 nope = keccak256("nope");
        vm.expectRevert(abi.encodeWithSelector(OradexRecorder.UnknownMarket.selector, nope));
        rec.record(nope, address(0), address(0));
    }

    function test_recordManySkipsTooSoon() public {
        bytes32 id2 = keccak256("market-2");
        morpho.set(id2, LOAN, COLL, address(oracle), 0.5e18);
        rec.record(ID, address(pool), address(feed));
        bytes32[] memory ids = new bytes32[](2);
        address[] memory pools = new address[](2);
        address[] memory feeds = new address[](2);
        ids[0] = ID;
        ids[1] = id2;
        pools[0] = address(pool);
        pools[1] = address(pool);
        feeds[0] = address(feed);
        feeds[1] = address(feed);
        uint256 n = rec.recordMany(ids, pools, feeds);
        assertEq(n, 1);
        assertEq(rec.totalReadings(), 2);
        vm.warp(block.timestamp + GAP);
        assertEq(rec.recordMany(ids, pools, feeds), 2);
    }

    function test_recordManyLengthMismatch() public {
        vm.expectRevert(OradexRecorder.LengthMismatch.selector);
        rec.recordMany(new bytes32[](2), new address[](1), new address[](2));
    }

    function test_blockSourceZeroUsesBlockNumber() public {
        OradexRecorder r2 = new OradexRecorder(address(morpho), address(factory), address(0), WINDOW, GAP, READ_GAS);
        OradexRecorder.Snapshot memory s = r2.read(ID, address(0), address(0));
        assertEq(s.l2Block, block.number);
    }

    function test_negativeTickRoundsDown() public {
        // delta = -1 over the window: the mean is -1 (floor), not 0
        pool.setCumulatives(0, -1, 1, 2);
        OradexRecorder.Snapshot memory s = rec.read(ID, address(pool), address(0));
        assertEq(s.twapTick, -1);
        pool.setCumulatives(0, -int56(int256(uint256(WINDOW))) * 3, 1, 2);
        s = rec.read(ID, address(pool), address(0));
        assertEq(s.twapTick, -3);
    }
}

/// Inputs an attacker controls: the oracle (markets are permissionless), the pool and the feed (caller-chosen).
contract OradexHostileTest is OradexBase {
    function test_fakePoolRefused() public {
        FakePool fake = new FakePool(LOAN, COLL, 500);
        vm.expectRevert(abi.encodeWithSelector(OradexRecorder.PoolNotCanonical.selector, address(fake)));
        rec.record(ID, address(fake), address(feed));
    }

    function test_poolWithoutCollateralRefused() public {
        MockPool p2 = new MockPool(LOAN, OTHER, 3000);
        factory.register(LOAN, OTHER, 3000, address(p2));
        vm.expectRevert(abi.encodeWithSelector(OradexRecorder.PoolWithoutCollateral.selector, address(p2), COLL));
        rec.record(ID, address(p2), address(feed));
    }

    function test_eoaPoolRefused() public {
        vm.expectRevert(abi.encodeWithSelector(OradexRecorder.PoolNotCanonical.selector, address(0xdead)));
        rec.record(ID, address(0xdead), address(0));
    }

    function test_eoaFeedRefused() public {
        vm.expectRevert(abi.encodeWithSelector(OradexRecorder.FeedHasNoCode.selector, address(0xfeed)));
        rec.record(ID, address(0), address(0xfeed));
    }

    function test_revertingOracleIsRecordedAsFailed() public {
        RevertingOracle bad = new RevertingOracle();
        morpho.set(ID, LOAN, COLL, address(bad), 0.77e18);
        rec.record(ID, address(pool), address(feed));
        OradexRecorder.Snapshot memory s = rec.read(ID, address(pool), address(feed));
        assertEq(s.flags, 6);
        assertEq(s.oraclePrice, 0);
    }

    function test_gasBurningOracleCannotEatTheTransaction() public {
        GasBurnOracle burn = new GasBurnOracle();
        morpho.set(ID, LOAN, COLL, address(burn), 0.77e18);
        uint256 g = gasleft();
        rec.record(ID, address(pool), address(feed));
        assertLt(g - gasleft(), uint256(READ_GAS) + 400_000);
        assertEq(rec.read(ID, address(pool), address(feed)).flags, 6);
    }

    function test_returnBombIsCapped() public {
        BombOracle bomb = new BombOracle();
        morpho.set(ID, LOAN, COLL, address(bomb), 0.77e18);
        uint256 g = gasleft();
        rec.record(ID, address(0), address(0));
        // copying 100 kB would cost far more than this; only 32 bytes are copied
        assertLt(g - gasleft(), 200_000);
    }

    /// A caller sending too little gas gets NotEnoughGas instead of a reading that looks like a failed oracle.
    function test_starvedCallReverts() public {
        GasBurnOracle burn = new GasBurnOracle();
        morpho.set(ID, LOAN, COLL, address(burn), 0.77e18);
        (bool ok, bytes memory ret) = address(rec).call{gas: 200_000}(abi.encodeCall(rec.record, (ID, address(0), address(0))));
        assertFalse(ok);
        assertEq(bytes4(ret), OradexRecorder.NotEnoughGas.selector);
        assertEq(rec.totalReadings(), 0);
    }

    function test_brokenPoolAverageIsRecordedAsFailed() public {
        pool.setBroken(true);
        rec.record(ID, address(pool), address(feed));
        OradexRecorder.Snapshot memory s = rec.read(ID, address(pool), address(feed));
        assertEq(s.flags, 5);
        assertEq(s.twapTick, 0);
    }

    function test_feedWithAbsurdDecimalsIsIgnored() public {
        MockFeed weird = new MockFeed(5, 5, 200);
        OradexRecorder.Snapshot memory s = rec.read(ID, address(0), address(weird));
        assertEq(s.flags, 1);
        assertEq(s.feedAnswer, 0);
    }

    function test_feedWithoutDecimalsIsIgnored() public {
        // an oracle contract has code but no latestRoundData/decimals
        OradexRecorder.Snapshot memory s = rec.read(ID, address(0), address(oracle));
        assertEq(s.flags, 1);
    }

    function test_noAdminSurface() public view {
        // the only state-changing entry points are record and recordMany
        (bool ok,) = address(rec).staticcall(abi.encodeWithSignature("owner()"));
        assertFalse(ok);
    }
}

contract OradexFuzzTest is OradexBase {
    function testFuzz_meanTickIsFloor(int56 start, int32 meanTimesW) public {
        int56 delta = int56(meanTimesW);
        start = int56(bound(int256(start), -1e15, 1e15));
        pool.setCumulatives(start, start + delta, 1, 2);
        OradexRecorder.Snapshot memory s = rec.read(ID, address(pool), address(0));
        int56 w = int56(uint56(WINDOW));
        int56 expect = delta / w;
        if (delta < 0 && delta % w != 0) expect--;
        assertEq(int256(s.twapTick), int256(expect));
    }

    function testFuzz_harmonicLiquidity(uint128 liquidity) public {
        liquidity = uint128(bound(liquidity, 1e6, 1e30));
        uint160 delta = uint160((uint256(WINDOW) << 128) / liquidity);
        vm.assume(delta > 0);
        pool.setCumulatives(0, 0, 7, 7 + delta);
        OradexRecorder.Snapshot memory s = rec.read(ID, address(pool), address(0));
        uint256 expect = (uint256(WINDOW) * type(uint160).max) / (uint256(delta) << 32);
        assertEq(uint256(s.harmonicLiquidity), expect);
        // within 0.1% of the liquidity that produced the cumulative (rounding of the delta)
        assertApproxEqRel(uint256(s.harmonicLiquidity), liquidity, 1e15);
    }

    function testFuzz_gapIsExact(uint32 dt) public {
        dt = uint32(bound(dt, 0, 3 * GAP));
        rec.record(ID, address(0), address(0));
        vm.warp(block.timestamp + dt);
        if (dt < GAP) {
            vm.expectRevert();
            rec.record(ID, address(0), address(0));
        } else {
            rec.record(ID, address(0), address(0));
            assertEq(rec.readingsOf(ID), 2);
        }
    }
}

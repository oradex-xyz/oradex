// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test, console2} from "forge-std/Test.sol";
import {OradexRecorder} from "../src/OradexRecorder.sol";
import {MockArbSys} from "./Mocks.sol";

/// Runs against a Robinhood Chain mainnet fork (bash scripts/fork-test.sh). Every address below was read from the chain on
/// 15 Dec 2026 (referensi/REVIEW.txt).
contract OradexForkTest is Test {
    address constant MORPHO = 0x9D53d5E3bd5E8d4Cbfa6DB1ca238AEA02E651010;
    address constant V3_FACTORY = 0x1f7d7550B1b028f7571E69A784071F0205FD2EfA;
    address constant ARBSYS = 0x0000000000000000000000000000000000000064;

    // NVDA collateral, USDG loan, TWAP oracle (pool + 1800 s window read from the oracle)
    bytes32 constant NVDA_TWAP = 0xbe3a53552a5600381ca1d858cc425a2601becbd77c43c753698890a22adbbb0d;
    address constant NVDA_USDG_500 = 0xd4EB21209C4D6093f80B5b84f5C45cc093EA14a3;
    address constant NVDA_FEED = 0x379EC4f7C378F34a1B47E4F3cbeBCbAC3E8E9F15;
    // SPCX collateral, custom oracle (no feed getter)
    bytes32 constant SPCX_CUSTOM = 0x9b4b47cdf7e295341c6c6cdfd3efb9805c4a5b3d580dba0c0c39d3a4232b297b;
    address constant SPCX_USDG_500 = 0xc61284332117c3FB23A2A56cceFFD07F7aF60029;
    address constant SPCX_FEED = 0xB265810950ba6c5C0Ff821c9963014a56fD8Bffb;
    // QQQ collateral, oracle from the Morpho Chainlink oracle factory
    bytes32 constant QQQ_FACTORY = 0x7508bd22c3b5623163666c34ef911c0bc36e36b4fce1a9093b7f22237e9016b0;
    address constant QQQ_USDG_500 = 0xD60A5d14dB690B7Afad71F76B108071D7175597d;
    address constant QQQ_FEED = 0x80901d846d5D7B030F26B480776EE3b29374C2ae;
    // AAPL / USDG pool, used to prove a pool without the market's collateral is refused
    address constant AAPL_USDG_500 = 0xAae0d815EE56e4092a5E5C2911E676Fea50B2d6D;

    OradexRecorder rec;

    function setUp() public {
        // A fork serves the ArbSys precompile as INVALID code; put a stand-in there that answers arbBlockNumber() like the node.
        vm.etch(ARBSYS, address(new MockArbSys()).code);
        uint256 g = gasleft();
        rec = new OradexRecorder(MORPHO, V3_FACTORY, ARBSYS, 1800, 3000, 250_000);
        console2.log("deploy gas (approx, in-test)", g - gasleft());
    }

    function test_fork_twapMarketAllThree() public {
        uint256 g = gasleft();
        rec.record(NVDA_TWAP, NVDA_USDG_500, NVDA_FEED);
        console2.log("record gas NVDA twap market", g - gasleft());
        OradexRecorder.Snapshot memory s = rec.read(NVDA_TWAP, NVDA_USDG_500, NVDA_FEED);
        assertEq(s.flags, 7, "oracle, pool and feed all answer");
        assertGt(s.oraclePrice, 0);
        assertGt(s.feedAnswer, 0);
        assertGt(s.harmonicLiquidity, 0);
        assertEq(s.l2Block, block.number, "block from the block source");
        console2.log("oraclePrice", s.oraclePrice);
        console2.logInt(s.twapTick);
        console2.logInt(s.feedAnswer);
        // NVDA is 18 decimals, USDG 6: oracle price / 1e24 = USDG per NVDA. Compare with the feed (8 decimals) within 20%.
        uint256 oracleUsd8 = s.oraclePrice / 1e16;
        uint256 feed8 = uint256(s.feedAnswer);
        assertApproxEqRel(oracleUsd8, feed8, 0.2e18);
    }

    function test_fork_customOracleMarket() public {
        uint256 g = gasleft();
        rec.record(SPCX_CUSTOM, SPCX_USDG_500, SPCX_FEED);
        console2.log("record gas SPCX custom", g - gasleft());
        OradexRecorder.Snapshot memory s = rec.read(SPCX_CUSTOM, SPCX_USDG_500, SPCX_FEED);
        assertEq(s.flags & 5, 5, "oracle and feed answer");
        console2.log("flags", s.flags);
    }

    function test_fork_factoryOracleMarket() public {
        uint256 g = gasleft();
        rec.record(QQQ_FACTORY, QQQ_USDG_500, QQQ_FEED);
        console2.log("record gas QQQ factory", g - gasleft());
        OradexRecorder.Snapshot memory s = rec.read(QQQ_FACTORY, QQQ_USDG_500, QQQ_FEED);
        assertEq(s.flags & 5, 5);
        assertApproxEqRel(s.oraclePrice / 1e16, uint256(s.feedAnswer), 0.2e18);
    }

    function test_fork_oracleOnlyGas() public {
        uint256 g = gasleft();
        rec.record(QQQ_FACTORY, address(0), address(0));
        console2.log("record gas oracle only", g - gasleft());
    }

    function test_fork_poolWithoutCollateralRefused() public {
        vm.expectRevert();
        rec.record(NVDA_TWAP, AAPL_USDG_500, NVDA_FEED);
    }

    function test_fork_unknownMarketRefused() public {
        vm.expectRevert();
        rec.record(keccak256("not a market"), address(0), address(0));
    }

    function test_fork_recordManyThree() public {
        bytes32[] memory ids = new bytes32[](3);
        address[] memory pools = new address[](3);
        address[] memory feeds = new address[](3);
        (ids[0], pools[0], feeds[0]) = (NVDA_TWAP, NVDA_USDG_500, NVDA_FEED);
        (ids[1], pools[1], feeds[1]) = (SPCX_CUSTOM, SPCX_USDG_500, SPCX_FEED);
        (ids[2], pools[2], feeds[2]) = (QQQ_FACTORY, QQQ_USDG_500, QQQ_FEED);
        uint256 g = gasleft();
        assertEq(rec.recordMany(ids, pools, feeds), 3);
        console2.log("recordMany(3) gas", g - gasleft());
        assertEq(rec.totalReadings(), 3);
        // a second call inside the gap stores nothing and does not revert
        assertEq(rec.recordMany(ids, pools, feeds), 0);
    }
}

/// Same recorder with the precompile left as the fork serves it: the capped block-source call falls back to block.number and
/// the reading still lands.
contract OradexForkPrecompileTest is Test {
    function test_fork_blockSourceFallbackIsCheap() public {
        OradexRecorder rec = new OradexRecorder(0x9D53d5E3bd5E8d4Cbfa6DB1ca238AEA02E651010, 0x1f7d7550B1b028f7571E69A784071F0205FD2EfA, address(0x64), 1800, 3000, 250_000);
        uint256 g = gasleft();
        rec.record(0x7508bd22c3b5623163666c34ef911c0bc36e36b4fce1a9093b7f22237e9016b0, address(0), address(0));
        assertLt(g - gasleft(), 200_000);
    }
}

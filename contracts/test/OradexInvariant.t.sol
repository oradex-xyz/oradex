// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

import {Test} from "forge-std/Test.sol";
import {OradexRecorder} from "../src/OradexRecorder.sol";
import "./Mocks.sol";

/// Random callers record random (market, pool, feed) sets over random time steps.
contract OradexHandler is Test {
    OradexRecorder public rec;
    bytes32[] public ids;
    address[] public pools;
    address[] public feeds;
    uint256 public stored;
    mapping(bytes32 => uint256) public perMarket;
    mapping(bytes32 => uint64) public lastSeen;
    bool public gapBroken;

    constructor(OradexRecorder r, bytes32[] memory i, address[] memory p, address[] memory f) {
        rec = r;
        ids = i;
        pools = p;
        feeds = f;
    }

    function record(uint256 a, uint256 b, uint256 c, uint32 dt) external {
        vm.warp(block.timestamp + (dt % 4000));
        bytes32 id = ids[a % ids.length];
        address pool = pools[b % pools.length];
        address feed = feeds[c % feeds.length];
        bytes32 key = rec.keyOf(id, pool, feed);
        uint64 before = rec.lastReadingAt(key);
        try rec.record(id, pool, feed) {
            stored++;
            perMarket[id]++;
            if (before != 0 && block.timestamp < uint256(before) + rec.MIN_GAP()) gapBroken = true;
            lastSeen[key] = uint64(block.timestamp);
        } catch {}
    }

    function idCount() external view returns (uint256) {
        return ids.length;
    }
}

contract OradexInvariantTest is Test {
    OradexRecorder rec;
    OradexHandler h;
    bytes32[] ids;

    function setUp() public {
        vm.warp(1_765_000_000);
        MockMorpho morpho = new MockMorpho();
        MockFactory factory = new MockFactory();
        address loan = address(0x1001);
        address coll = address(0x2002);
        MockPool pool = new MockPool(loan, coll, 500);
        factory.register(loan, coll, 500, address(pool));
        pool.setCumulatives(0, 1800 * 50, 1, 1 + (uint160(1800) << 128) / 1e18);
        MockOracle o = new MockOracle(1e36);
        RevertingOracle bad = new RevertingOracle();
        ids.push(keccak256("a"));
        ids.push(keccak256("b"));
        ids.push(keccak256("unknown"));
        morpho.set(ids[0], loan, coll, address(o), 0.8e18);
        morpho.set(ids[1], loan, coll, address(bad), 0.8e18);
        rec = new OradexRecorder(address(morpho), address(factory), address(0), 1800, 3000, 250_000);
        address[] memory pools = new address[](3);
        pools[0] = address(0);
        pools[1] = address(pool);
        pools[2] = address(new FakePool(loan, coll, 500));
        address[] memory feeds = new address[](3);
        feeds[0] = address(0);
        feeds[1] = address(new MockFeed(1e8, block.timestamp, 8));
        feeds[2] = address(0xfeed);
        h = new OradexHandler(rec, ids, pools, feeds);
        targetContract(address(h));
    }

    function invariant_totalEqualsStored() public view {
        assertEq(rec.totalReadings(), h.stored());
    }

    function invariant_perMarketSums() public view {
        uint256 sum;
        for (uint256 i; i < ids.length; i++) {
            assertEq(rec.readingsOf(ids[i]), h.perMarket(ids[i]));
            sum += rec.readingsOf(ids[i]);
        }
        assertEq(sum, rec.totalReadings());
    }

    function invariant_gapNeverBroken() public view {
        assertFalse(h.gapBroken());
    }

    function invariant_unknownMarketNeverRecorded() public view {
        assertEq(rec.readingsOf(keccak256("unknown")), 0);
    }
}

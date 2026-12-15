// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// Minimal stand-ins for Morpho Blue, a Uniswap v3 factory/pool, oracles and feeds. Test-only.

contract MockMorpho {
    struct Params {
        address loan;
        address collateral;
        address oracle;
        address irm;
        uint256 lltv;
    }

    mapping(bytes32 => Params) public params;

    function set(bytes32 id, address loan, address collateral, address oracle, uint256 lltv) external {
        params[id] = Params(loan, collateral, oracle, address(0xbeef), lltv);
    }

    function idToMarketParams(bytes32 id) external view returns (address, address, address, address, uint256) {
        Params memory p = params[id];
        return (p.loan, p.collateral, p.oracle, p.irm, p.lltv);
    }
}

contract MockFactory {
    mapping(bytes32 => address) internal pools;

    function register(address t0, address t1, uint24 fee, address pool) external {
        pools[keccak256(abi.encode(t0, t1, fee))] = pool;
        pools[keccak256(abi.encode(t1, t0, fee))] = pool;
    }

    function getPool(address a, address b, uint24 fee) external view returns (address) {
        return pools[keccak256(abi.encode(a, b, fee))];
    }
}

contract MockPool {
    address public token0;
    address public token1;
    uint24 public fee;
    int56 public tick0;
    int56 public tick1;
    uint160 public spl0;
    uint160 public spl1;
    bool public broken;

    constructor(address t0, address t1, uint24 f) {
        token0 = t0;
        token1 = t1;
        fee = f;
    }

    function setCumulatives(int56 a, int56 b, uint160 s0, uint160 s1) external {
        tick0 = a;
        tick1 = b;
        spl0 = s0;
        spl1 = s1;
    }

    function setBroken(bool b) external {
        broken = b;
    }

    function observe(uint32[] calldata) external view returns (int56[] memory t, uint160[] memory s) {
        require(!broken, "OLD");
        t = new int56[](2);
        s = new uint160[](2);
        t[0] = tick0;
        t[1] = tick1;
        s[0] = spl0;
        s[1] = spl1;
    }
}

contract MockOracle {
    uint256 public p;

    constructor(uint256 v) {
        p = v;
    }

    function set(uint256 v) external {
        p = v;
    }

    function price() external view returns (uint256) {
        return p;
    }
}

contract RevertingOracle {
    function price() external pure returns (uint256) {
        revert("stale");
    }
}

/// Burns every unit of gas it is given.
contract GasBurnOracle {
    function price() external view returns (uint256) {
        uint256 x;
        while (gasleft() > 0) x++;
        return x;
    }
}

/// Answers with a huge blob (return-data bomb).
contract BombOracle {
    function price() external pure returns (uint256) {
        assembly {
            return(0, 100000)
        }
    }
}

contract MockFeed {
    int256 public answer;
    uint256 public updatedAt;
    uint8 public decimals;

    constructor(int256 a, uint256 u, uint8 d) {
        answer = a;
        updatedAt = u;
        decimals = d;
    }

    function set(int256 a, uint256 u) external {
        answer = a;
        updatedAt = u;
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        return (7, answer, updatedAt, updatedAt, 7);
    }
}

/// Pretends to be a pool but is not the factory's pool for its tokens.
contract FakePool {
    address public token0;
    address public token1;
    uint24 public fee;

    constructor(address t0, address t1, uint24 f) {
        token0 = t0;
        token1 = t1;
        fee = f;
    }

    function observe(uint32[] calldata) external pure returns (int56[] memory t, uint160[] memory s) {
        t = new int56[](2);
        s = new uint160[](2);
        t[1] = 1;
    }
}

/// arbBlockNumber() stand-in for local chains: answers block.number + offset.
contract MockArbSys {
    uint256 public offset;

    function setOffset(uint256 o) external {
        offset = o;
    }

    function arbBlockNumber() external view returns (uint256) {
        return block.number + offset;
    }
}

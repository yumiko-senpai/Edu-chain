pragma solidity ^0.8.0;

contract DocumentRegistry {
    struct Record {
        address submitter;
        uint256 timestamp;
    }

    mapping(bytes32 => Record) private records;

    event DocumentStored(bytes32 indexed docHash, address indexed submitter, uint256 timestamp);

    function storeHash(bytes32 docHash) external {
        require(records[docHash].timestamp == 0, "Hash already registered");
        records[docHash] = Record(msg.sender, block.timestamp);
        emit DocumentStored(docHash, msg.sender, block.timestamp);
    }

    function verifyHash(bytes32 docHash) external view returns (
        bool exists,
        address submitter,
        uint256 timestamp
    ) {
        Record memory r = records[docHash];
        exists = r.timestamp != 0;
        submitter = r.submitter;
        timestamp = r.timestamp;
    }
}
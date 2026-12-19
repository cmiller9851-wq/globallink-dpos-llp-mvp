// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.20;

/// @title MultiSigWallet
/// @notice Minimal m-of-n multisig: owners submit, confirm, and execute
///         transactions. Submission counts as the submitter's confirmation,
///         so a 2-of-3 wallet needs one further confirmation before execution.
contract MultiSigWallet {
    struct Transaction {
        address destination;
        uint256 value;
        bytes data;
        uint256 confirmations;
    }

    address[] public owners;
    mapping(address => bool) public isOwner;
    uint256 public requiredConfirmations;

    Transaction[] public transactions;
    // Mapping to track if a transaction has been executed
    mapping(uint256 => bool) public isExecuted;
    mapping(uint256 => mapping(address => bool)) public hasConfirmed;

    event Submission(uint256 indexed txIndex);
    event Confirmation(uint256 indexed txIndex, address indexed owner);
    event Execution(uint256 indexed txIndex);
    event Deposit(address indexed sender, uint256 value);

    modifier onlyOwner() {
        require(isOwner[msg.sender], "MultiSig: Caller is not an owner");
        _;
    }

    modifier txExists(uint256 txIndex) {
        require(txIndex < transactions.length, "MultiSig: Transaction does not exist");
        _;
    }

    modifier onlyConfirmed(uint256 txIndex) {
        require(
            transactions[txIndex].confirmations >= requiredConfirmations,
            "MultiSig: Transaction not confirmed"
        );
        _;
    }

    constructor(address[] memory _owners, uint256 _requiredConfirmations) {
        require(_owners.length > 0, "MultiSig: Owners required");
        require(
            _requiredConfirmations > 0 && _requiredConfirmations <= _owners.length,
            "MultiSig: Invalid number of required confirmations"
        );

        for (uint256 i = 0; i < _owners.length; i++) {
            address owner = _owners[i];
            require(owner != address(0), "MultiSig: Invalid owner");
            require(!isOwner[owner], "MultiSig: Owner not unique");
            isOwner[owner] = true;
            owners.push(owner);
        }
        requiredConfirmations = _requiredConfirmations;
    }

    receive() external payable {
        emit Deposit(msg.sender, msg.value);
    }

    /// @notice Submit a transaction; counts as the submitter's confirmation.
    function submitTransaction(
        address destination,
        uint256 value,
        bytes calldata data
    ) public onlyOwner returns (uint256 txIndex) {
        txIndex = transactions.length;
        transactions.push(
            Transaction({destination: destination, value: value, data: data, confirmations: 1})
        );
        hasConfirmed[txIndex][msg.sender] = true;

        emit Submission(txIndex);
        emit Confirmation(txIndex, msg.sender);
    }

    function confirmTransaction(uint256 txIndex) public onlyOwner txExists(txIndex) {
        require(!isExecuted[txIndex], "MultiSig: Transaction already executed");
        require(!hasConfirmed[txIndex][msg.sender], "MultiSig: Transaction already confirmed");

        hasConfirmed[txIndex][msg.sender] = true;
        transactions[txIndex].confirmations += 1;

        emit Confirmation(txIndex, msg.sender);
    }

    // Function to execute a confirmed transaction
    function executeTransaction(uint256 txIndex)
        public
        onlyOwner
        txExists(txIndex)
        onlyConfirmed(txIndex)
    {
        Transaction storage tx = transactions[txIndex];

        // Check 1: Ensure transaction hasn't been executed
        require(!isExecuted[txIndex], "MultiSig: Transaction already executed");

        // Check 2: Ensure transaction is confirmed (handled by onlyConfirmed modifier)

        // ---------------------------------------------------------------------
        // SECURITY HARDENING: Checks-Effects-Interactions
        //
        // Effect: Update contract state (mark as executed) BEFORE the external call.
        // This prevents reentrancy via the low-level call.
        // ---------------------------------------------------------------------
        isExecuted[txIndex] = true; // <-- THE CRITICAL SECURITY STEP

        // Interaction: Perform the external call
        (bool success, ) = tx.destination.call{value: tx.value}(tx.data);

        // After the interaction, check for success. A failed call reverts the
        // whole transaction, rolling back isExecuted so it can be retried.
        require(success, "MultiSig: Transaction failed during external call");

        emit Execution(txIndex);
    }

    function getOwners() public view returns (address[] memory) {
        return owners;
    }

    function getTransactionCount() public view returns (uint256) {
        return transactions.length;
    }
}

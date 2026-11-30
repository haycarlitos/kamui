//! Class hashes of the verifier classes the account class ships with. They are constants, like
//! the registry address, so the constructor and therefore the account address do not change
//! when a kind is added. New kinds enter through the timelocked registry instead.
//!
//! Each value is the class hash of the contract of the same name in `src/signer/`, compiled
//! with the toolchain in `.tool-versions`. `tests/test_signers.cairo` declares each class and
//! checks it against these constants, so a change to a verifier that is not reflected here
//! fails the tests. Declare the three classes on a network before declaring the account.

pub const STARK_VERIFIER_CLASS: felt252 =
    0x17a31b2522ac66acdd5604e9ef4e37a46d983a4fcd65a2867d82dfb1dd321d2;
pub const WEBAUTHN_P256_VERIFIER_CLASS: felt252 =
    0x2cb92cde8eaa9a4caa6d801d73f92cc5d6f1c5f02067e6a768bf77e29301c6f;
pub const STARK_SNIP12_VERIFIER_CLASS: felt252 =
    0x643ba0e962cea0db1e933a03590f9bd66397a212257969d96e5c816831a4871;

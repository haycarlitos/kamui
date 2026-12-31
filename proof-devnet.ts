import { Account, RpcProvider, ec, json, num, typedData as snip12, type Call } from 'starknet';
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { keccak_256 } from '@noble/hashes/sha3.js';
import * as K from './src';
const RPC='http://127.0.0.1:5051', A='../contracts/target/dev';
const rpc=async(method:string,params:any)=>{const b:any=await(await fetch(RPC,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})})).json(); if(b.error)throw Error(JSON.stringify(b.error)); return b.result};
const provider=new RpcProvider({nodeUrl:RPC}); const chainId=await provider.getChainId();
const [f]=await rpc('devnet_getPredeployedAccounts',{}); const relayer=new Account({provider,address:f.address,signer:f.private_key});
const art=async(n:string)=>{const b=`${A}/kamui_${n}`; if(await Bun.file(`${b}.contract_class.json`).exists())return{contract:json.parse(await Bun.file(`${b}.contract_class.json`).text()),casm:json.parse(await Bun.file(`${b}.compiled_contract_class.json`).text())}; const t=`${A}/kamui_tests_${n}.test.contract_class.json`; const c=Bun.spawnSync(['universal-sierra-compiler','compile-contract','--sierra-path',t]); return{contract:json.parse(await Bun.file(t).text()),casm:json.parse(c.stdout.toString())}};
const declare=async(n:string)=>{const r=await relayer.declareIfNot(await art(n)); if(r.transaction_hash)await provider.waitForTransaction(r.transaction_hash); return r.class_hash};
for(const v of ['StarkSnip12Verifier','EIP191Secp256k1Verifier','WebAuthnP256Verifier'])await declare(v);
const owner=K.newKeyPair(); const d=await relayer.deployContract({classHash:await declare('DevAccount'),constructorCalldata:[owner.publicKey],salt:'0x77'}); await provider.waitForTransaction(d.transaction_hash); const account=d.contract_address; const reader=new K.KamuiReader(provider,account);
const now=async()=>Number(((await provider.getBlock('latest')) as any).timestamp);
const relay=async(c:Call)=>{const{transaction_hash}=await relayer.execute(c);const r:any=await provider.waitForTransaction(transaction_hash);if(r.execution_status!=='SUCCEEDED')throw Error(r.revert_reason);return r};
const own=async(calls:Call[])=>relay(K.ownerOutsideExecution({chainId,account,calls,ownerPrivateKey:owner.privateKey,window:{executeBefore:await now()+3600}}));
const text=(e:any)=>{const s=JSON.stringify(e.baseError??'')+e.message; const m=s.match(/Guardians: [a-z ]+/); if(m)return m[0]; for(const h of s.match(/0x[0-9a-f]{20,62}/g)??[]){const x=Buffer.from(h.slice(2).padStart(h.length%2?h.length-1:h.length-2,'0'),'hex').toString(); if(/^Guardians/.test(x))return x} return 'other: '+s.slice(-200)};
// what the page would do with one answer: a call, never sent
const check=async(k:string,e:number,ap:any[])=>provider.callContract(K.initiateGuardianRecoveryCall(account,K.OWNER_KINDS.STARK,[k],e,ap)).then(()=>'would start',text);
const starkGuardian=(addr:string)=>{const w=K.newKeyPair();return{key:w,signer:K.walletOwnerSigner({account,chainId,starkPublicKey:w.publicKey,walletAddress:addr,signTypedData:async x=>{const{r,s}=ec.starkCurve.sign(snip12.getMessageHash(x,addr),w.privateKey);return[num.toHex(r),num.toHex(s)]}})}};
const evm=()=>{const sk=secp256k1.utils.randomSecretKey();const pub=secp256k1.getPublicKey(sk,false).slice(1);const address='0x'+Buffer.from(keccak_256(pub)).toString('hex').slice(-40);let prompts=0;const s=K.evmOwnerSigner({address,provider:{request:async({params}:any)=>{prompts++;const sig=secp256k1.sign(K.eip191Digest(params[0]),sk,{prehash:false,format:'recovered'});const b=Buffer.from(sig);return'0x'+b.subarray(1).toString('hex')+(27+b[0]!).toString(16)}}});return{signer:s,prompts:()=>prompts}};
const g1=starkGuardian('0x9abc'), g2=evm(), g3=starkGuardian('0x9abd'), stranger=starkGuardian('0x9abe'); await g2.signer.sign(account);
const list=[g1.signer,g2.signer,g3.signer]; const ops:string[]=[];
for(const g of list){const r=await own([K.proposeAddGuardianCall(account,g.kind,g.pubkey,1)]);ops.push(K.proposedOps(account,r)[0]!.opId)}
await rpc('devnet_increaseTime',{time:172801}); for(let i=0;i<3;i++)await relay(K.executeAddGuardianCall(account,ops[i]!,list[i]!.kind,list[i]!.pubkey,1));
const t=await own([K.proposeGuardianThresholdCall(account,2)]); await rpc('devnet_increaseTime',{time:172801}); await relay(K.executeGuardianThresholdCall(account,K.proposedOps(account,t)[0]!.opId,2));
console.log('guardians',(await reader.guardians()).map(g=>g.id+':'+num.toHex(g.kind)).length,'threshold',await reader.guardianThreshold());
// device A makes the key; B and C sign apart, each reading the hash itself
const dev=K.newKeyPair(); const e=await now()+86400-600; const hashFor=()=>new K.KamuiReader(provider,account).guardianRecoveryHash(K.OWNER_KINDS.STARK,[dev.publicKey],e);
const h=await hashFor(); const a1={guardianId:0,signature:await g1.signer.sign(await hashFor())}; const p0=g2.prompts();
const fresh=g2; const a2={guardianId:1,signature:await fresh.signer.sign(await hashFor())}; console.log('ethereum prompts for the approval',g2.prompts()-p0,'signature felts',a1.signature.length,a2.signature.length);
console.log('one good answer        :',await check(dev.publicKey,e,[a1]));
console.log('the other good answer  :',await check(dev.publicKey,e,[a2]));
console.log('a stranger as guardian 0:',await check(dev.publicKey,e,[{guardianId:0,signature:await stranger.signer.sign(h)}]));
console.log('good answer, other key :',await check(K.newKeyPair().publicKey,e,[a1]));
console.log('good answer, other time:',await check(dev.publicKey,e-1,[a1]));
console.log('garbled signature      :',await check(dev.publicKey,e,[{guardianId:1,signature:['0x1']}]));
console.log('same guardian twice    :',await check(dev.publicKey,e,[a1,a1]));
console.log('empty guardian slot    :',await check(dev.publicKey,e,[{guardianId:7,signature:['0x1','0x2']}]));
console.log('too far ahead          :',await check(dev.publicKey,await now()+90000,[a1]));
console.log('both answers           :',await check(dev.publicKey,e,[a2,a1]));
await rpc('devnet_increaseTime',{time:20*3600}); console.log('both, 20 hours later   :',await check(dev.publicKey,e,[a1,a2]));
await relay(K.initiateGuardianRecoveryCall(account,K.OWNER_KINDS.STARK,[dev.publicKey],e,[a1,a2])); let q=await reader.pendingGuardianRecovery(); console.log('started, days to wait',(q.readyAt-await now())/86400);
console.log('hash after the start changed',h!==await hashFor(),'| again:',await check(dev.publicKey,e,[a1,a2]));
await rpc('devnet_increaseTime',{time:604801}); await relay(K.finalizeGuardianRecoveryCall(account,K.OWNER_KINDS.STARK,[dev.publicKey])); console.log('new key is an owner',await reader.isOwner(dev.publicKey));
// a removed owner / guardian change voids approvals: shown by the hash alone
const h3=await reader.guardianRecoveryHash(K.OWNER_KINDS.STARK,['0x1234'],await now()+100); void h3;
// a request and an answer as bytes
const b32=33, request=1+1+32+32+5, answer=1+1+8+1+(5*32); console.log('link payload, base64url chars: request',Math.ceil(request*4/3),'answer, at most',Math.ceil(answer*4/3));

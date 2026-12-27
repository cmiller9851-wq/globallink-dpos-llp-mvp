const {expect}=require("chai");
process.env.LLP_CONTRACT_ADDRESS="0x0000000000000000000000000000000000000001";
process.env.LLP_API_TOKEN="test-token-only"; delete process.env.LLP_OPERATOR_PRIVATE_KEY;
const {server}=require("../off-chain-service/mock-llp-api");
describe("mock LLP API auth",function(){
 let base;
 before(async function(){ await new Promise(r=>server.listen(0,"127.0.0.1",r)); base=`http://127.0.0.1:${server.address().port}`; });
 after(async function(){ await new Promise(r=>server.close(r)); });
 const post=(path,body,headers={})=>fetch(base+path,{method:"POST",headers:{"content-type":"application/json",...headers},body:JSON.stringify(body)});
 const auth={authorization:"Bearer test-token-only"};
 it("unauthenticated deposit cannot mint; authenticated without operator key fails closed",async function(){
  const body={user:"0x0000000000000000000000000000000000000002",amount:"1",fiat:"USD"};
  expect((await post("/api/deposit",body,{"idempotency-key":"k1"})).status).to.equal(401);
  expect((await post("/api/deposit",body,auth)).status).to.equal(400);
  expect((await post("/api/deposit",body,{...auth,"idempotency-key":"k1"})).status).to.equal(503);
 });
 it("payout and confirm require auth",async function(){
  const body={user:"0x0000000000000000000000000000000000000002",fiat:"USD",amountWei:"100",txHash:"0x"+"11".repeat(32)};
  expect((await post("/api/payout",body)).status).to.equal(401);
  const ok=await post("/api/payout",body,auth); expect(ok.status).to.equal(200);
  const {payoutId}=await ok.json();
  expect((await post(`/api/payout/${payoutId}/confirm`,{})).status).to.equal(401);
  expect((await post(`/api/payout/${payoutId}/confirm`,{},auth)).status).to.equal(200);
 });
});

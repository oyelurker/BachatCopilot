import assert from "node:assert/strict";
import test from "node:test";
import {changeSettlement,trackShares} from "./share-state.mjs";

const draft={
  id:"draft-1",expenseId:"expense-1",label:"Lunch",payer:0,
  people:[{name:"Me",amount_paise:18000},{name:"Aanya",amount_paise:18000},{name:"Ravi",amount_paise:0}],
};

test("tracking excludes the payer and zero shares and deduplicates repeat clicks",()=>{
  const splits=trackShares([],draft);
  assert.deepEqual(splits[0].shares.map(share=>share.name),["Aanya"]);
  assert.equal(trackShares(splits,draft),splits);
  assert.equal(trackShares(splits,{...draft,id:"draft-2"}),splits);
  const custom={...draft,expenseId:null};
  const customSplits=trackShares([],custom);
  assert.equal(trackShares(customSplits,custom),customSplits);
});

test("repeat settlement and stale Undo preserve the current state",()=>{
  const original=trackShares([],draft);
  const settled=changeSettlement(original,"draft-1","1",null,"first");
  assert.equal(changeSettlement(settled,"draft-1","1",null,"second"),settled);
  const undone=changeSettlement(settled,"draft-1","1","first",null);
  assert.deepEqual(undone,original);
  const settledAgain=changeSettlement(undone,"draft-1","1",null,"second");
  assert.equal(changeSettlement(settledAgain,"draft-1","1","first",null),settledAgain);
});

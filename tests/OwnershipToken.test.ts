import { describe, it, expect, beforeEach } from "vitest";
import { stringUtf8CV, uintCV, principalCV, noneCV, someCV, tupleCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_SITE_ID = 101;
const ERR_INVALID_AMOUNT = 102;
const ERR_TOKEN_ALREADY_EXISTS = 103;
const ERR_NO_TOKEN_EXISTS = 104;
const ERR_INVALID_RECEIVER = 105;
const ERR_INSUFFICIENT_BALANCE = 106;
const ERR_AUTHORITY_NOT_SET = 108;
const ERR_INVALID_METADATA = 109;
const ERR_TRANSFER_LOCKED = 110;

interface TokenMetadata {
  siteId: number;
  totalSupply: number;
  name: string;
  symbol: string;
  decimals: number;
  uri: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class OwnershipTokenMock {
  state: {
    authorityContract: string | null;
    totalTokens: number;
    tokenLockHeight: number;
    tokenMetadata: Map<number, TokenMetadata>;
    balances: Map<string, number>;
    allowances: Map<string, number>;
  } = {
    authorityContract: null,
    totalTokens: 0,
    tokenLockHeight: 0,
    tokenMetadata: new Map(),
    balances: new Map(),
    allowances: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";

  reset() {
    this.state = {
      authorityContract: null,
      totalTokens: 0,
      tokenLockHeight: 0,
      tokenMetadata: new Map(),
      balances: new Map(),
      allowances: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") return { ok: false, value: false };
    if (this.state.authorityContract !== null) return { ok: false, value: false };
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setTokenLockHeight(height: number): Result<boolean> {
    if (!this.state.authorityContract || this.caller !== this.state.authorityContract) return { ok: false, value: false };
    this.state.tokenLockHeight = height;
    return { ok: true, value: true };
  }

  createToken(siteId: number, totalSupply: number, name: string, symbol: string, decimals: number, uri: string): Result<number> {
    if (siteId <= 0) return { ok: false, value: ERR_INVALID_SITE_ID };
    if (totalSupply <= 0) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (!name || !symbol || uri.length > 256) return { ok: false, value: ERR_INVALID_METADATA };
    if (this.state.tokenMetadata.has(siteId)) return { ok: false, value: ERR_TOKEN_ALREADY_EXISTS };
    if (!this.state.authorityContract || this.caller !== this.state.authorityContract) return { ok: false, value: ERR_AUTHORITY_NOT_SET };
    this.state.tokenMetadata.set(siteId, { siteId, totalSupply, name, symbol, decimals, uri });
    this.state.balances.set(`${this.caller}-${siteId}`, totalSupply);
    this.state.totalTokens++;
    return { ok: true, value: siteId };
  }

  getBalance(owner: string, siteId: number): number {
    return this.state.balances.get(`${owner}-${siteId}`) || 0;
  }

  getTotalSupply(siteId: number): Result<number> {
    const metadata = this.state.tokenMetadata.get(siteId);
    if (!metadata) return { ok: false, value: ERR_NO_TOKEN_EXISTS };
    return { ok: true, value: metadata.totalSupply };
  }

  getName(siteId: number): Result<string> {
    const metadata = this.state.tokenMetadata.get(siteId);
    if (!metadata) return { ok: false, value: ERR_NO_TOKEN_EXISTS };
    return { ok: true, value: metadata.name };
  }

  getSymbol(siteId: number): Result<string> {
    const metadata = this.state.tokenMetadata.get(siteId);
    if (!metadata) return { ok: false, value: ERR_NO_TOKEN_EXISTS };
    return { ok: true, value: metadata.symbol };
  }

  getDecimals(siteId: number): Result<number> {
    const metadata = this.state.tokenMetadata.get(siteId);
    if (!metadata) return { ok: false, value: ERR_NO_TOKEN_EXISTS };
    return { ok: true, value: metadata.decimals };
  }

  getTokenUri(siteId: number): Result<string | null> {
    const metadata = this.state.tokenMetadata.get(siteId);
    if (!metadata) return { ok: false, value: ERR_NO_TOKEN_EXISTS };
    return { ok: true, value: metadata.uri };
  }

  getAllowance(owner: string, spender: string, siteId: number): number {
    return this.state.allowances.get(`${owner}-${spender}-${siteId}`) || 0;
  }

  isLocked(): boolean {
    return this.blockHeight > this.state.tokenLockHeight;
  }

  transfer(amount: number, sender: string, receiver: string, siteId: number): Result<boolean> {
    if (amount <= 0) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (receiver === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_INVALID_RECEIVER };
    if (!this.state.tokenMetadata.has(siteId)) return { ok: false, value: ERR_NO_TOKEN_EXISTS };
    if (this.caller !== sender) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (this.getBalance(sender, siteId) < amount) return { ok: false, value: ERR_INSUFFICIENT_BALANCE };
    if (this.isLocked()) return { ok: false, value: ERR_TRANSFER_LOCKED };
    this.state.balances.set(`${sender}-${siteId}`, this.getBalance(sender, siteId) - amount);
    this.state.balances.set(`${receiver}-${siteId}`, this.getBalance(receiver, siteId) + amount);
    return { ok: true, value: true };
  }

  approve(spender: string, amount: number, siteId: number): Result<boolean> {
    if (amount <= 0) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (spender === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_INVALID_RECEIVER };
    if (!this.state.tokenMetadata.has(siteId)) return { ok: false, value: ERR_NO_TOKEN_EXISTS };
    this.state.allowances.set(`${this.caller}-${spender}-${siteId}`, amount);
    return { ok: true, value: true };
  }

  transferFrom(owner: string, receiver: string, amount: number, siteId: number): Result<boolean> {
    if (amount <= 0) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (receiver === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_INVALID_RECEIVER };
    if (!this.state.tokenMetadata.has(siteId)) return { ok: false, value: ERR_NO_TOKEN_EXISTS };
    if (this.getAllowance(owner, this.caller, siteId) < amount) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (this.getBalance(owner, siteId) < amount) return { ok: false, value: ERR_INSUFFICIENT_BALANCE };
    if (this.isLocked()) return { ok: false, value: ERR_TRANSFER_LOCKED };
    this.state.balances.set(`${owner}-${siteId}`, this.getBalance(owner, siteId) - amount);
    this.state.balances.set(`${receiver}-${siteId}`, this.getBalance(receiver, siteId) + amount);
    this.state.allowances.set(`${owner}-${this.caller}-${siteId}`, this.getAllowance(owner, this.caller, siteId) - amount);
    return { ok: true, value: true };
  }

  mint(amount: number, receiver: string, siteId: number): Result<boolean> {
    if (amount <= 0) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (receiver === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_INVALID_RECEIVER };
    if (!this.state.tokenMetadata.has(siteId)) return { ok: false, value: ERR_NO_TOKEN_EXISTS };
    if (!this.state.authorityContract || this.caller !== this.state.authorityContract) return { ok: false, value: ERR_NOT_AUTHORIZED };
    this.state.balances.set(`${receiver}-${siteId}`, this.getBalance(receiver, siteId) + amount);
    const metadata = this.state.tokenMetadata.get(siteId)!;
    this.state.tokenMetadata.set(siteId, { ...metadata, totalSupply: metadata.totalSupply + amount });
    return { ok: true, value: true };
  }

  burn(amount: number, owner: string, siteId: number): Result<boolean> {
    if (amount <= 0) return { ok: false, value: ERR_INVALID_AMOUNT };
    if (!this.state.tokenMetadata.has(siteId)) return { ok: false, value: ERR_NO_TOKEN_EXISTS };
    if (this.caller !== owner) return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (this.getBalance(owner, siteId) < amount) return { ok: false, value: ERR_INSUFFICIENT_BALANCE };
    this.state.balances.set(`${owner}-${siteId}`, this.getBalance(owner, siteId) - amount);
    const metadata = this.state.tokenMetadata.get(siteId)!;
    this.state.tokenMetadata.set(siteId, { ...metadata, totalSupply: metadata.totalSupply - amount });
    return { ok: true, value: true };
  }
}

describe("OwnershipToken", () => {
  let contract: OwnershipTokenMock;

  beforeEach(() => {
    contract = new OwnershipTokenMock();
    contract.reset();
  });

  it("creates token successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    const result = contract.createToken(1, 1000, "SiteToken", "STK", 6, "https://site.com");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(1);
    expect(contract.getBalance("ST2TEST", 1)).toBe(1000);
    expect(contract.getTotalSupply(1)).toEqual({ ok: true, value: 1000 });
    expect(contract.getName(1)).toEqual({ ok: true, value: "SiteToken" });
    expect(contract.getSymbol(1)).toEqual({ ok: true, value: "STK" });
    expect(contract.getDecimals(1)).toEqual({ ok: true, value: 6 });
    expect(contract.getTokenUri(1)).toEqual({ ok: true, value: "https://site.com" });
  });

  it("rejects token creation with invalid site ID", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    const result = contract.createToken(0, 1000, "SiteToken", "STK", 6, "https://site.com");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_SITE_ID);
  });

  it("rejects token creation with invalid amount", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    const result = contract.createToken(1, 0, "SiteToken", "STK", 6, "https://site.com");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_AMOUNT);
  });

  it("rejects token creation with invalid metadata", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    const result = contract.createToken(1, 1000, "", "STK", 6, "https://site.com");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_METADATA);
  });

  it("transfers tokens successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.createToken(1, 1000, "SiteToken", "STK", 6, "https://site.com");
    contract.caller = "ST2TEST";
    const result = contract.transfer(500, "ST2TEST", "ST3TEST", 1);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.getBalance("ST2TEST", 1)).toBe(500);
    expect(contract.getBalance("ST3TEST", 1)).toBe(500);
  });

  it("rejects transfer with insufficient balance", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.createToken(1, 1000, "SiteToken", "STK", 6, "https://site.com");
    const result = contract.transfer(1500, "ST2TEST", "ST3TEST", 1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INSUFFICIENT_BALANCE);
  });

  it("rejects transfer when locked", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.createToken(1, 1000, "SiteToken", "STK", 6, "https://site.com");
    contract.setTokenLockHeight(10);
    contract.blockHeight = 20;
    const result = contract.transfer(500, "ST2TEST", "ST3TEST", 1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_TRANSFER_LOCKED);
  });

  it("approves and transfers from successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.createToken(1, 1000, "SiteToken", "STK", 6, "https://site.com");
    contract.caller = "ST2TEST";
    contract.approve("ST3TEST", 500, 1);
    contract.caller = "ST3TEST";
    const result = contract.transferFrom("ST2TEST", "ST4TEST", 300, 1);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.getBalance("ST2TEST", 1)).toBe(700);
    expect(contract.getBalance("ST4TEST", 1)).toBe(300);
    expect(contract.getAllowance("ST2TEST", "ST3TEST", 1)).toBe(200);
  });

  it("mints tokens successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.createToken(1, 1000, "SiteToken", "STK", 6, "https://site.com");
    contract.caller = "ST2TEST";
    const result = contract.mint(500, "ST3TEST", 1);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.getBalance("ST3TEST", 1)).toBe(500);
    expect(contract.getTotalSupply(1)).toEqual({ ok: true, value: 1500 });
  });

  it("burns tokens successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.caller = "ST2TEST";
    contract.createToken(1, 1000, "SiteToken", "STK", 6, "https://site.com");
    contract.caller = "ST2TEST";
  const result = contract.burn(300, "ST2TEST", 1);
  expect(result.ok).toBe(true);
  expect(result.value).toBe(true);
    expect(contract.getBalance("ST2TEST", 1)).toBe(700);
    expect(contract.getTotalSupply(1)).toEqual({ ok: true, value: 700 });
  });
});